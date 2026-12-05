import { handle, json } from "@/lib/server/http";
import { requireUser } from "@/lib/server/guard";
import { loadSettings } from "@/lib/server/orders";
import { sendTemplate } from "@/lib/server/email";
import { serviceClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

/** Only accounts this fresh get the welcome email — see the note below. */
const WELCOME_WINDOW_MS = 14 * 86_400_000;

/**
 * The welcome email, sent once when a customer creates an account.
 *
 * The sign-up form calls this straight after Supabase returns a session. When Supabase asks the
 * customer to confirm their email there is no session yet, so the sign-in form calls it as well — the
 * `email_log` row makes a repeated call harmless, and the 14-day window means an older customer who
 * simply signs in again never gets a surprise welcome.
 */
export const POST = handle(async (req) => {
  const { user } = await requireUser(req);
  const sb = serviceClient();
  const settings = await loadSettings(sb);
  if (!settings.email.enabled || !user.email) return json({ ok: true, skipped: true });
  const created = Date.parse(user.created_at ?? "");
  if (Number.isFinite(created) && Date.now() - created > WELCOME_WINDOW_MS) return json({ ok: true, skipped: true });
  const name = String(user.user_metadata?.full_name ?? user.user_metadata?.name ?? "").trim();
  const result = await sendTemplate(settings, {
    key: "welcome",
    to: user.email,
    name: name || user.email,
    ref: `user:${user.id}`,
    vars: { customer_name: name || "there" },
  });
  return json({ ok: result.ok, skipped: result.skipped ?? false, error: result.error });
});
