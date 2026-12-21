import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { agendaAssistantSchema } from "@/features/booking/agenda-assistant";

export const suggestAgendaAdjustments = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => agendaAssistantSchema.parse(input))
  .handler(async ({ data, context }) => {
    setResponseHeader("Cache-Control", "no-store");
    const { analyzeAgenda } = await import("./agenda-assistant.server");
    return analyzeAgenda(context.supabase, context.userId, data);
  });