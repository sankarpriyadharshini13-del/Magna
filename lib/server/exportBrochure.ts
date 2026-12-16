import { unstable_cache } from "next/cache";
import { cache } from "react";
import "server-only";
import type { Settings } from "@/lib/admin/types";
import { mergeSettings } from "./model";
import { anonClient, serviceConfigured, serviceReadClient, supabaseConfigured } from "./supabase";

export type ExportBrochure = Settings["exportBrochure"];

const EMPTY_BROCHURE: ExportBrochure = { url: null, fileName: "", uploadedAt: null };

const brochureFrom = (settings: unknown): ExportBrochure =>
  mergeSettings(settings as Record<string, unknown> | null | undefined).exportBrochure;

/**
 * The export brochure PDF uploaded in Admin -> Settings.
 * Uses the public SQL helper (`public_export_brochure`) first and falls back to the service-role
 * read when available. Revalidated via the `public-settings` cache tag when Settings are saved.
 */
const fetchExportBrochure = unstable_cache(
  async (): Promise<ExportBrochure> => {
    if (!supabaseConfigured) return EMPTY_BROCHURE;
    try {
      const { data, error } = await anonClient().rpc("public_export_brochure");
      if (!error && data && typeof data === "object") {
        return brochureFrom({ exportBrochure: data });
      }
    } catch {
      // Fall through to the service-role read.
    }
    if (serviceConfigured) {
      try {
        const { data } = await serviceReadClient().from("app_settings").select("data").eq("id", 1).maybeSingle();
        return brochureFrom(data?.data);
      } catch {
        // Ignore — the export page hides the brochure buttons until one is available.
      }
    }
    return EMPTY_BROCHURE;
  },
  ["public-export-brochure"],
  { revalidate: 60, tags: ["public-settings"] },
);

export const getExportBrochure = cache(fetchExportBrochure);
