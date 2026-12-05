import "server-only";
import { timingSafeEqual } from "node:crypto";
import { bearer, requireAdmin } from "./guard";
import { HttpError } from "./http";

/** Constant-time comparison so a wrong secret can't be guessed one character at a time. */
function sameSecret(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Guards the /api/cron/* endpoints.
 *
 * A scheduler (Vercel Cron, GitHub Actions, cron-job.org) sends `Authorization: Bearer $CRON_SECRET`.
 * When CRON_SECRET isn't configured the endpoints accept an admin session instead, so the owner can run
 * them by hand — and they stay closed to everyone else either way.
 */
export async function requireCron(req: Request): Promise<void> {
  const expected = process.env.CRON_SECRET?.trim();
  if (!expected) {
    await requireAdmin(req);
    return;
  }
  const given = bearer(req) ?? req.headers.get("x-cron-secret")?.trim() ?? "";
  if (!given || !sameSecret(given, expected)) throw new HttpError(401, "Invalid cron secret.");
}
