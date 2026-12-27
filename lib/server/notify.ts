import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Settings } from "@/lib/admin/types";
import { serviceClient, serviceConfigured } from "./supabase";

/**
 * EMAIL TRANSPORT — Resend over HTTPS.
 *
 * Sends rendered HTML emails straight through Resend's REST API (`POST https://api.resend.com/emails`).
 * Credentials come from Admin → Settings → Emails (`settings.email.resend`), with optional fallback
 * to `RESEND_API_KEY` and `EMAIL_FROM` environment variables.
 */

const ENDPOINT = "https://api.resend.com/emails";
/** Light spacing between sequential sends to stay comfortably under Resend's per-second rate limit. */
const MIN_GAP_MS = 250;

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

function resolveApiKey(settings: Settings | null | undefined): string {
  return (settings?.email?.resend?.apiKey || process.env.RESEND_API_KEY || "").trim();
}

function resolveFrom(settings: Settings | null | undefined): string {
  const fromEmail = (settings?.email?.resend?.fromEmail || "").trim();
  const fromName = (settings?.email?.resend?.fromName || settings?.store?.name || "Magna Eco Bites").trim();
  if (fromEmail) {
    const cleanName = fromName.replace(/[<>"]/g, "").trim();
    return cleanName ? `${cleanName} <${fromEmail}>` : fromEmail;
  }
  return (process.env.EMAIL_FROM || "").trim();
}

/** Resend is usable when the master switch is on, an API key exists, and a sender address is configured. */
export function emailReady(settings: Settings | null | undefined): boolean {
  if (!settings?.email?.enabled) return false;
  return Boolean(resolveApiKey(settings) && resolveFrom(settings));
}

export const emailNotConfigured =
  "Resend isn't set up yet. Paste your Resend API key and verified sender email in Admin → Settings → Emails, then click Save changes.";

/* --------------------------------------------------------------- rate-limited queue */

let lastSentAt = 0;
let queue: Promise<unknown> = Promise.resolve();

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
  queue = run.catch(() => undefined);
  return run;
}

/* ------------------------------------------------------------------------- sending */

async function post(settings: Settings, message: OutgoingEmail): Promise<SendResult> {
  const apiKey = resolveApiKey(settings);
  const from = resolveFrom(settings);
  const payload = {
    from,
    to: [message.to.trim()],
    subject: message.subject,
    html: message.html,
    ...(settings.store.email ? { reply_to: settings.store.email.trim() } : {}),
  };

  try {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    if (res.ok) return { ok: true };
    const text = (await res.text().catch(() => "")).slice(0, 400);
    return { ok: false, error: describeFailure(res.status, text) };
  } catch (error) {
    const timedOut = error instanceof DOMException && error.name === "TimeoutError";
    return {
      ok: false,
      error: timedOut
        ? "Resend timed out. Please try again."
        : "Couldn't reach Resend. Check the server's internet connection.",
    };
  }
}

function describeFailure(status: number, text: string): string {
  let detail = text;
  try {
    const parsed = JSON.parse(text) as { message?: string; error?: string };
    detail = parsed.message || parsed.error || text;
  } catch {
    // Plain text response.
  }
  if (status === 401 || status === 403) {
    return detail
      ? `Resend rejected the API key or sender domain: ${detail}`
      : "Resend rejected the API key. Check your Resend API key in Admin → Settings.";
  }
  if (status === 422) {
    return detail
      ? `Resend validation error: ${detail}`
      : "Resend couldn't send from that email address. Make sure the sender domain is verified in Resend.";
  }
  if (status === 429) {
    return "Resend rate limit reached. Please try again shortly.";
  }
  return detail ? `Resend error ${status}: ${detail}` : `Resend error ${status}.`;
}

/* --------------------------------------------------------------- public sending API */

/**
 * Sends one email straight through Resend. No de-duplication — used for manual admin sends and the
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

function logClient(): SupabaseClient | null {
  try {
    return serviceConfigured ? serviceClient() : null;
  } catch {
    return null;
  }
}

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
    if (!error && (data?.length ?? 0) > 0) return { ok: true, skipped: true };
  }
  const result = await sendEmail(settings, { ...message, to: recipient });
  if (db) record(db, message, recipient, result);
  if (!result.ok && !result.skipped) console.warn(`[email] ${message.kind} → ${recipient}: ${result.error}`);
  return result;
}
