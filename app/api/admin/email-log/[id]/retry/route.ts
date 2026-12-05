import { HttpError, dbError, handle, json } from "@/lib/server/http";
import { requireAdmin } from "@/lib/server/guard";
import { loadSettings } from "@/lib/server/orders";
import { retryLoggedEmail } from "@/lib/server/emailRetry";
import { serviceClient, serviceConfigured } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Retries one failed email from the activity log.
 *
 * The template is re-rendered from the current order (or cart / account) and sent to the address the
 * log recorded, so the admin never has to rebuild the email by hand. The retry is logged like any
 * other send, and a second click on the same entry is de-duplicated.
 */
export const POST = handle<{ params: { id: string } }>(async (req, { params }) => {
  await requireAdmin(req);
  if (!UUID.test(params.id)) throw new HttpError(400, "Unknown email log entry.");
  if (!serviceConfigured) throw new HttpError(503, "The server's Supabase service key isn't set up.");

  const db = serviceClient();
  const { data: row, error } = await db
    .from("email_log")
    .select("id, kind, ref, recipient, status")
    .eq("id", params.id)
    .maybeSingle();
  if (error) throw dbError(error);
  if (!row) throw new HttpError(404, "That email is no longer in the log.");

  const settings = await loadSettings(db);
  const result = await retryLoggedEmail(db, settings, {
    kind: String(row.kind ?? ""),
    ref: String(row.ref ?? ""),
    recipient: String(row.recipient ?? ""),
  });
  if (!result.ok && !result.skipped) throw new HttpError(502, result.error ?? "The email couldn't be sent.", "email_failed");
  // `skipped` without an error means it was already sent for this reference; with an error it means
  // nothing could be attempted (EmailJS not configured, no address) — say so instead of "already sent".
  if (result.skipped && result.error) throw new HttpError(502, result.error, "email_failed");
  return json({ ok: true, skipped: Boolean(result.skipped), to: String(row.recipient ?? "") });
});
