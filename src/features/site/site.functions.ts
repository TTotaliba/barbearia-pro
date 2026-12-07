import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import { buildSiteData, collectImagePaths, type SiteData, type SiteHours, type SiteService } from "./model";
import { parseSiteContent } from "./schemas";

interface PublicShopRow {
  name: string;
  slug: string;
  address: string | null;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  logo_url: string | null;
  primary_color: string;
  secondary_color: string;
  timezone: string | null;
  site: unknown;
  hours: SiteHours[];
  services: SiteService[];
  online_booking: boolean;
}

/** Public, read-only: published site of an active barbershop (never the owner's draft). */
export const getPublicSite = createServerFn({ method: "GET" })
  .validator((input: unknown) => z.object({ slug: z.string().min(1).max(60) }).parse(input))
  .handler(async ({ data }): Promise<SiteData | null> => {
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

    const { data: shop, error } = await sb.rpc("public_barbershop", { _slug: data.slug.toLowerCase() });
    if (error) {
      console.error("[getPublicSite]", error);
      throw new Error("Não foi possível carregar a barbearia.");
    }
    if (!shop) return null;
    const row = shop as unknown as PublicShopRow;
    const content = parseSiteContent(row.site);

    const paths = collectImagePaths(content, row.logo_url);
    const urls: Record<string, string> = {};
    if (paths.length) {
      // Short-lived public links limit exposure after a shop is suspended.
      const { data: signed, error: signErr } = await sb.storage.from("barbershop-logos").createSignedUrls(paths, 5 * 60);
      if (signErr) console.error("[getPublicSite] sign", signErr);
      for (const s of signed ?? []) if (s.path && s.signedUrl) urls[s.path] = s.signedUrl;
    }
    return buildSiteData(row, content, urls);
  });
