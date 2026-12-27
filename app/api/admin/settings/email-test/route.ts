import { HttpError, handle, json, readJson } from "@/lib/server/http";
import { requireAdmin } from "@/lib/server/guard";
import { emailDocument } from "@/lib/admin/emailTemplates";
import { loadSettings } from "@/lib/server/orders";
import { serviceClient } from "@/lib/server/supabase";
import { emailNotConfigured, emailReady, sendEmail } from "@/lib/server/notify";

export const dynamic = "force-dynamic";

const ROWS = [
  ["Provider", "Resend"],
  ["From email", "Admin → Settings → Emails"],
  ["Sender name", "Admin → Settings → Emails"],
  ["API key", "Admin → Settings → Emails"],
];

/**
 * "Send test email" in Admin → Settings → Emails. Goes through the same Resend API call as a real
 * notification, so a success here means order emails will arrive too.
 */
export const POST = handle(async (req) => {
  const { email } = await requireAdmin(req);
  const body = await readJson<{ to?: unknown }>(req, 1000);
  const to = (typeof body.to === "string" ? body.to.trim() : "") || email;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) throw new HttpError(400, "Enter a valid email address.");

  const settings = await loadSettings(serviceClient());
  const testable = { ...settings, email: { ...settings.email, enabled: true } };
  if (!emailReady(testable)) throw new HttpError(400, emailNotConfigured, "email_not_configured");

  const html = emailDocument(
    settings,
    `<p class="meb-p">This is a test email from <strong>${settings.store.name || "your shop"}</strong> via Resend.</p>
<p class="meb-p">If you're reading it, order confirmations, dispatch updates and review reminders will reach your customers.</p>
<table class="meb-table" role="presentation" cellpadding="0" cellspacing="0"><tbody>
${ROWS.map(([label, path]) => `<tr><td>${label}</td><td class="num">${path}</td></tr>`).join("")}
</tbody></table>
<p class="meb-muted">Sent ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST.</p>`,
  );
  const result = await sendEmail(testable, {
    to,
    name: settings.store.name,
    subject: `Test email · ${settings.store.name || "Magna Eco Bites"}`,
    html,
  });
  if (!result.ok) throw new HttpError(502, result.error ?? "Resend refused the message.", "email_failed");
  return json({ ok: true, to });
});
