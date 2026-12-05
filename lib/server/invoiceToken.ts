import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Signed links for the public invoice page.
 *
 * `/invoice/<number>?t=<token>` renders one invoice without a login — safe to put in an email, and
 * useless to anyone who guesses an order number because the token is an HMAC over it. The secret is
 * the service-role key when nothing else is configured, so links keep working out of the box.
 */

function secret(): string {
  return (
    process.env.INVOICE_TOKEN_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    "magna-eco-bites-invoice-links"
  );
}

export function invoiceToken(number: number | string): string {
  return createHmac("sha256", secret()).update(`invoice:${number}`).digest("hex").slice(0, 32);
}

export function validInvoiceToken(number: number | string, token: string | null | undefined): boolean {
  if (!token || token.length !== 32) return false;
  const expected = Buffer.from(invoiceToken(number));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** The site's public origin, used for links inside emails and invoice pages. */
export function siteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim() || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL.trim()}` : "");
  return (configured || "http://localhost:3000").replace(/\/+$/, "");
}

/** The signed URL for one invoice. */
export const invoiceLink = (number: number | string) => `${siteUrl()}/invoice/${number}?t=${invoiceToken(number)}`;
