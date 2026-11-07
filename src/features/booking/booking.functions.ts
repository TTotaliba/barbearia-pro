import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { publicSupabase } from "./public-client";
import type { BookingOptions, PublicAppointment } from "./model";

const slug = z.string().min(1).max(60).transform((s) => s.toLowerCase());
const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** Database messages raised on purpose are user-facing (pt-BR); anything else is generic. */
function friendly(error: { message?: string; code?: string } | null, fallback: string): string {
  if (error?.code === "P0001" && error.message) return error.message;
  return fallback;
}

export const getBookingOptions = createServerFn({ method: "GET" })
  .validator((input: unknown) => z.object({ slug }).parse(input))
  .handler(async ({ data }): Promise<BookingOptions | null> => {
    const { data: res, error } = await publicSupabase().rpc("public_booking_options", { _slug: data.slug });
    if (error) {
      console.error("[getBookingOptions]", error);
      throw new Error("Não foi possível carregar o agendamento.");
    }
    return (res as unknown as BookingOptions | null) ?? null;
  });

export const getAvailableSlots = createServerFn({ method: "GET" })
  .validator((input: unknown) =>
    z.object({ slug, professionalId: z.string().uuid().nullable(), from: dateKey, to: dateKey }).parse(input),
  )
  .handler(async ({ data }): Promise<string[]> => {
    const { data: rows, error } = await publicSupabase().rpc("public_available_slots", {
      _slug: data.slug,
      _professional: data.professionalId as string,
      _from: data.from,
      _to: data.to,
    });
    if (error) {
      console.error("[getAvailableSlots]", error);
      throw new Error("Não foi possível carregar os horários.");
    }
    return (rows ?? []).map((r) => new Date(r.slot_start).toISOString());
  });

export const bookAppointment = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z
      .object({
        slug,
        serviceId: z.string().uuid(),
        professionalId: z.string().uuid().nullable(),
        startsAt: z.string().datetime(),
        name: z.string().trim().min(2).max(100),
        phone: z.string().trim().min(10).max(20),
      })
      .parse(input),
  )
  .handler(async ({ data }): Promise<{ ok: true; appointment: PublicAppointment } | { ok: false; error: string }> => {
    const { data: res, error } = await publicSupabase().rpc("public_book_appointment", {
      _slug: data.slug,
      _service: data.serviceId,
      _professional: data.professionalId as string,
      _starts_at: data.startsAt,
      _name: data.name,
      _phone: data.phone,
    });
    if (error || !res) {
      if (error?.code !== "P0001") console.error("[bookAppointment]", error);
      return { ok: false, error: friendly(error, "Não foi possível concluir o agendamento. Tente novamente.") };
    }
    return { ok: true, appointment: res as unknown as PublicAppointment };
  });

export const getPublicAppointment = createServerFn({ method: "GET" })
  .validator((input: unknown) => z.object({ token: z.string().uuid() }).parse(input))
  .handler(async ({ data }): Promise<PublicAppointment | null> => {
    const { data: res, error } = await publicSupabase().rpc("public_appointment", { _token: data.token });
    if (error) {
      console.error("[getPublicAppointment]", error);
      throw new Error("Não foi possível carregar o agendamento.");
    }
    return (res as unknown as PublicAppointment | null) ?? null;
  });

export const requestCancellation = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ token: z.string().uuid() }).parse(input))
  .handler(async ({ data }): Promise<{ ok: true; appointment: PublicAppointment } | { ok: false; error: string }> => {
    const { data: res, error } = await publicSupabase().rpc("public_request_cancellation", { _token: data.token });
    if (error || !res) {
      if (error?.code !== "P0001") console.error("[requestCancellation]", error);
      return { ok: false, error: friendly(error, "Não foi possível registrar a solicitação.") };
    }
    return { ok: true, appointment: res as unknown as PublicAppointment };
  });
