import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";

export interface PublicBarbershop {
  name: string;
  slug: string;
  address: string | null;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  logo_url: string | null;
  logoSignedUrl: string | null;
  primary_color: string;
  secondary_color: string;
  hours: { weekday: number; opens_at: string | null; closes_at: string | null; closed: boolean }[];
  services: { name: string; description: string | null; price_cents: number; duration_min: number }[];
}

/** Public, read-only: returns only safe fields of an active barbershop. */
export const getPublicBarbershop = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => z.object({ slug: z.string().min(1).max(60) }).parse(input))
  .handler(async ({ data }): Promise<PublicBarbershop | null> => {
    const url = process.env["SUPABASE_URL"]!;
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
    const sb = createClient<Database>(url, key, {
      auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (input, init) => {
          const h = new Headers(init?.headers);
          if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization");
          h.set("apikey", key);
          return fetch(input, { ...init, headers: h });
        },
      },
    });

    const { data: shop, error } = await sb.rpc("public_barbershop", { _slug: data.slug });
    if (error) {
      console.error("[getPublicBarbershop]", error);
      throw new Error("Não foi possível carregar a barbearia.");
    }
    if (!shop) return null;
    const s = shop as unknown as Omit<PublicBarbershop, "logoSignedUrl">;

    let logoSignedUrl: string | null = null;
    if (s.logo_url) {
      const { data: signed } = await sb.storage.from("barbershop-logos").createSignedUrl(s.logo_url, 60 * 60 * 24);
      logoSignedUrl = signed?.signedUrl ?? null;
    }
    return { ...s, logoSignedUrl };
  });
