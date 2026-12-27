import { dbError, handle, json, readJson } from "@/lib/server/http";
import { requireAdmin } from "@/lib/server/guard";
import { mergeSettings, parseSettings, redactSettings } from "@/lib/server/model";
import { revalidateStorefrontSettings } from "@/lib/server/revalidateStorefront";

export const dynamic = "force-dynamic";

/**
 * Saves Admin → Settings. Secrets (Razorpay key/webhook secrets, EmailJS private key) are never
 * sent back to the browser, so a blank field means "keep the saved value"; the response carries the
 * redacted settings so the panel can show "saved" badges without the real values.
 */
export const PUT = handle(async (req) => {
  const { client } = await requireAdmin(req);
  const { data } = await client.from("app_settings").select("data").eq("id", 1).maybeSingle();
  const current = mergeSettings(data?.data);
  const settings = parseSettings(await readJson(req, 400_000), current);
  const { error } = await client.from("app_settings").upsert({ id: 1, data: settings });
  if (error) throw dbError(error);
  revalidateStorefrontSettings();
  return json({ settings: redactSettings(settings) });
});
