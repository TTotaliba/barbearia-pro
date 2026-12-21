import type { SupabaseClient } from "@supabase/supabase-js";
import { GatewayError, streamResponse } from "@lovable.dev/ai-gateway";
import type { Database } from "@/integrations/supabase/types";
import { AGENDA_ASSISTANT_INSTRUCTIONS, agendaModelContext, requireAgendaOwner, type AnalysisProfessional } from "@/features/booking/agenda-assistant";
import { addDaysKey, zonedTimeToUtc } from "@/features/booking/model";

export async function analyzeAgenda(supabase: SupabaseClient<Database>, userId: string, input: { shopId: string; challenge: string; from: string; to: string }) {
  const permission = await supabase.rpc("has_shop_role", { _uid: userId, _shop: input.shopId, _role: "owner" });
  if (permission.error) throw new Error("Não foi possível verificar sua permissão.");
  requireAgendaOwner(permission.data);

  const [tz, team] = await Promise.all([
    supabase.rpc("shop_timezone", { _shop: input.shopId }),
    supabase.rpc("shop_professionals", { _shop: input.shopId }),
  ]);
  if (tz.error || team.error) throw new Error("Não foi possível carregar a equipe e o fuso da barbearia.");
  const timezone = tz.data || "America/Sao_Paulo";
  const professionals = (team.data ?? []).filter((p) => p.active);
  if (!professionals.length) throw new Error("Cadastre um profissional ativo antes de analisar a agenda.");
  if (professionals.length > 30) throw new Error("A análise suporta até 30 profissionais por vez.");

  // Every query uses the caller's RLS client. Refuse oversized inputs instead of analyzing partial data.
  const appointments: { barber_id: string; starts_at: string; ends_at: string; status: Database["public"]["Enums"]["appointment_status"] }[] = [];
  const start = zonedTimeToUtc(input.from, "00:00", timezone).toISOString();
  const end = zonedTimeToUtc(addDaysKey(input.to, 1), "00:00", timezone).toISOString();
  for (;;) {
    const page = await supabase.from("appointments").select("barber_id, starts_at, ends_at, status")
      .eq("barbershop_id", input.shopId).lt("starts_at", end).gt("ends_at", start)
      .order("starts_at").order("id").range(appointments.length, appointments.length + 199);
    if (page.error) throw new Error("Não foi possível carregar os agendamentos. Nenhuma análise foi enviada.");
    if (!page.data.length) break;
    appointments.push(...page.data);
    if (appointments.length > 1000) throw new Error("Há muitos agendamentos. Escolha um período menor.");
  }
  const analysisProfessionals: AnalysisProfessional[] = [];
  let slotCount = 0;
  for (const professional of professionals) {
    const slots: AnalysisProfessional["freeSlots"] = [];
    for (;;) {
      const page = await supabase.rpc("staff_free_slots", { _professional: professional.id, _from: input.from, _to: input.to })
        .order("slot_start").range(slots.length, slots.length + 199);
      if (page.error) throw new Error("Não foi possível conferir todos os horários livres. Nenhuma análise foi enviada.");
      if (!page.data.length) break;
      slots.push(...page.data);
      slotCount += page.data.length;
      if (slotCount > 3000) throw new Error("Há muitos horários. Escolha um período menor.");
    }
    analysisProfessionals.push({ id: professional.id, slot_minutes: professional.slot_minutes, accepts_bookings: professional.accepts_bookings, freeSlots: slots });
  }
  const snapshot = agendaModelContext(timezone, analysisProfessionals, appointments);
  let text = "";
  let completed = false;
  try {
    const stream = await streamResponse({
      model: "openai/gpt-6.1-sol",
      instructions: AGENDA_ASSISTANT_INSTRUCTIONS,
      input: JSON.stringify({ challenge: input.challenge, period: { from: input.from, to: input.to }, snapshot }),
    });
    for await (const event of stream) {
      if (event.type === "response.output_text.delta") text += event.delta;
      if (event.type === "response.refusal.delta") text += event.delta;
      if (event.type === "response.completed") completed = true;
    }
    if (!completed || !text.trim()) return { ok: false as const, text, error: "A análise não foi concluída. Confira o resultado parcial antes de solicitar outra análise." };
    return {
      ok: true as const, text, timezone, from: input.from, to: input.to,
      generatedAt: new Date().toISOString(), appointmentCount: appointments.length, freeSlotCount: slotCount,
      professionals: professionals.map((professional, index) => ({ label: `P${index + 1}`, name: professional.name })),
    };
  } catch (error) {
    if (error instanceof GatewayError) {
      console.error("[agenda-assistant]", { code: error.code, outcome: error.outcome, ids: error.ids });
      const message = error.code === "payment_required" ? "A IA está sem créditos. O responsável pelo aplicativo precisa repor o saldo."
        : error.code === "rate_limited" ? "A IA está ocupada. Aguarde antes de solicitar outra análise."
        : error.code === "permission_denied" ? "O uso deste modelo está bloqueado para o aplicativo. O responsável precisa revisar o acesso à IA."
        : "Não foi possível concluir a análise. Seu desafio foi preservado; não repetimos o pedido automaticamente.";
      return { ok: false as const, text, error: message };
    }
    console.error("[agenda-assistant] Falha na análise");
    return { ok: false as const, text, error: "Não foi possível concluir a análise. Seu desafio foi preservado." };
  }
}