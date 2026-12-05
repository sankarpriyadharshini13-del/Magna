import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Settings } from "@/lib/admin/types";
import { serviceClient, serviceConfigured } from "./supabase";

/**
 * EMAIL TRANSPORT — EmailJS over HTTPS.
 *
 * The shop keeps exactly one EmailJS template (`service_id` / `template_id` / `user_id`) that
 * forwards `{{to_email}}`, `{{to_name}}`, `{{subject}}` and `{{{content}}}`. All of the design lives
 * in Admin → Settings, so the owner can rewrite every email without touching code or EmailJS.
 *
 * Three things shape this module:
 *   1. EmailJS' free plan allows 1 request/second and 50 KB per request → sends are queued with a
 *      ~1.1 s gap and oversized bodies are refused with a readable error.
 *   2. Nothing here may ever break a payment, a status change or an enquiry save → every failure is
 *      logged and returned, never thrown.
 *   3. Automated emails are de-duplicated through the `email_log` table (unique on
 *      kind + ref + recipient where status = 'sent'), so a retried webhook can't email twice.
 */

const ENDPOINT = "https://api.emailjs.com/api/v1.0/email/send";
/** EmailJS rejects requests over 50 KB; leave headroom for the JSON envelope. */
const MAX_BODY_BYTES = 46_000;
/** One request per second on the free plan, plus a little slack. */
const MIN_GAP_MS = 1_100;

export interface OutgoingEmail {
  to: string;
  name?: string;
  subject: string;
  html: string;
}

export interface SendResult {
  ok: boolean;
  /** True when the email was deliberately not sent (already sent, switched off, no address). */
  skipped?: boolean;
  error?: string;
}

/** EmailJS is usable only when the master switch is on and all four credentials are saved. */
export function emailReady(settings: Settings | null | undefined): boolean {
  const email = settings?.email;
  if (!email?.enabled) return false;
  const j = email.emailjs;
  return Boolean(j.serviceId?.trim() && j.templateId?.trim() && j.publicKey?.trim() && j.privateKey?.trim());
}

export const emailNotConfigured = "EmailJS isn't set up yet. Add your Service ID, Template ID, public key and private key in Admin → Settings.";

/* --------------------------------------------------------------- rate-limited queue */

let lastSentAt = 0;
let queue: Promise<unknown> = Promise.resolve();

/** Runs `job` after the previous send finished and at least MIN_GAP_MS has passed. */
function enqueue<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const wait = lastSentAt + MIN_GAP_MS - Date.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    try {
      return await job();
    } finally {
      lastSentAt = Date.now();
    }
  });
  // Keep the chain alive even when a job rejects.
  queue = run.catch(() => undefined);
  return run;
}

/* ------------------------------------------------------------------------- sending */

async function post(settings: Settings, message: OutgoingEmail): Promise<SendResult> {
  const j = settings.email.emailjs;
  const payload = {
    service_id: j.serviceId.trim(),
    template_id: j.templateId.trim(),
    user_id: j.publicKey.trim(),
    accessToken: j.privateKey.trim(),
    template_params: {
      to_email: message.to,
      to_name: message.name || message.to,
      from_name: j.fromName || settings.store.name,
      subject: message.subject,
      content: message.html,
    },
  };
  const body = JSON.stringify(payload);
  if (body.length > MAX_BODY_BYTES) {
    return {
      ok: false,
      error: `This email is too big for EmailJS (${Math.round(body.length / 1024)} KB, limit ~50 KB). Shorten the template in Admin → Settings.`,
    };
  }
  try {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    if (res.ok) return { ok: true };
    const text = (await res.text().catch(() => "")).slice(0, 300);
    return { ok: false, error: describeFailure(res.status, text) };
  } catch (error) {
    const timedOut = error instanceof DOMException && error.name === "TimeoutError";
    return { ok: false, error: timedOut ? "EmailJS timed out. Please try again." : "Couldn't reach EmailJS. Check the server's internet connection." };
  }
}

/** Turns EmailJS' terse text responses into something the admin can act on. */
function describeFailure(status: number, text: string): string {
  if (status === 412 || /gmail|non-browser/i.test(text)) {
    return "EmailJS refused the request: enable \"Allow API for non-browser applications\" (Account → Security) and add this site's domain to the allowed origins.";
  }
  if (status === 401 || status === 403) return "EmailJS rejected the credentials. Check the public key, private key and service ID in Admin → Settings.";
  if (status === 429) return "EmailJS rate limit reached (200 emails/month on the free plan). Try again shortly or upgrade the plan.";
  if (status === 400 && /template/i.test(text)) return "EmailJS couldn't find that template ID — check Admin → Settings.";
  return text ? `EmailJS error ${status}: ${text}` : `EmailJS error ${status}.`;
}

/* --------------------------------------------------------------- public sending API */

/**
 * Sends one email straight through EmailJS. No de-duplication — used for manual admin sends and the
 * "send test email" button, where a second copy is exactly what the admin asked for.
 */
export async function sendEmail(settings: Settings, message: OutgoingEmail): Promise<SendResult> {
  if (!emailReady(settings)) return { ok: false, skipped: true, error: emailNotConfigured };
  if (!message.to.trim()) return { ok: false, skipped: true, error: "That record has no email address." };
  return enqueue(() => post(settings, message));
}

export interface LoggedEmail extends OutgoingEmail {
  /** What the email is about: "order-placed", "packed", "abandoned-cart", … */
  kind: string;
  /** What it is about it: the order number, user id, cart owner, … */
  ref: string;
}

/** The service-role client used for `email_log`. Missing service key = no de-duplication. */
function logClient(): SupabaseClient | null {
  try {
    return serviceConfigured ? serviceClient() : null;
  } catch {
    return null;
  }
}

/** Best-effort audit row; a missing migration or a network blip must never surface to the user. */
function record(db: SupabaseClient, message: LoggedEmail, recipient: string, result: SendResult) {
  try {
    void db
      .from("email_log")
      .insert({
        kind: message.kind,
        ref: String(message.ref),
        recipient,
        subject: message.subject.slice(0, 300),
        status: result.ok ? "sent" : "failed",
        error: result.ok ? null : (result.error ?? "").slice(0, 400),
      })
      .then(
        () => undefined,
        () => undefined,
      );
  } catch {
    // Logging is optional.
  }
}

/**
 * Sends an automated email at most once per (kind, ref, recipient). Already-sent emails come back as
 * `{ ok: true, skipped: true }` so callers can carry on as if they had sent it.
 */
export async function sendLoggedEmail(settings: Settings, message: LoggedEmail): Promise<SendResult> {
  const recipient = message.to.trim().toLowerCase();
  if (!recipient) return { ok: false, skipped: true, error: "That record has no email address." };
  if (!emailReady(settings)) return { ok: false, skipped: true, error: emailNotConfigured };
  const db = logClient();
  if (db) {
    const { data, error } = await db
      .from("email_log")
      .select("id")
      .eq("kind", message.kind)
      .eq("ref", String(message.ref))
      .eq("recipient", recipient)
      .eq("status", "sent")
      .limit(1);
    // A missing email_log table simply means no de-duplication.
    if (!error && (data?.length ?? 0) > 0) return { ok: true, skipped: true };
  }
  const result = await sendEmail(settings, { ...message, to: recipient });
  if (db) record(db, message, recipient, result);
  if (!result.ok && !result.skipped) console.warn(`[email] ${message.kind} → ${recipient}: ${result.error}`);
  return result;
}
