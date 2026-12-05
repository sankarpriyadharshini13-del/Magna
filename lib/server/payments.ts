import "server-only";
import type { Settings } from "@/lib/admin/types";

/**
 * Which payment step checkout uses.
 *   "dummy"    — simulated payment (default). Orders are saved and emailed, no money moves.
 *   "razorpay" — real payments, from Admin → Settings (or RAZORPAY_* env vars as a fallback).
 *
 * The switch lives in `settings.razorpay.enabled` so the owner can turn real payments on without a
 * redeploy. PAYMENT_PROVIDER=razorpay in the environment still forces Razorpay on.
 */
export const DUMMY_GATEWAY = "Test payment";
export const DUMMY_METHODS = ["UPI", "Card", "NetBanking"] as const;

export type PaymentProvider = "dummy" | "razorpay";

/** The Razorpay credentials a request should use. Never logged, never sent to the browser. */
export interface GatewayCredentials {
  keyId: string;
  keySecret: string;
  webhookSecret: string;
}

/** Keys saved in Admin → Settings win; environment variables are the fallback for older setups. */
export function credentialsFrom(settings: Settings | null | undefined): GatewayCredentials {
  return {
    keyId: settings?.razorpay.keyId?.trim() || process.env.RAZORPAY_KEY_ID?.trim() || "",
    keySecret: settings?.razorpay.keySecret?.trim() || process.env.RAZORPAY_KEY_SECRET?.trim() || "",
    webhookSecret: settings?.razorpay.webhookSecret?.trim() || process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || "",
  };
}

/** True when both the public and secret key are available, i.e. Razorpay calls can actually work. */
export const credentialsReady = (c: GatewayCredentials) => Boolean(c.keyId && c.keySecret);

/**
 * The provider to use for this request.
 *
 * A half-configured gateway deliberately does NOT fall back to test mode — that would hand out free
 * orders. `checkout/config` reports `ready: false` instead, and the checkout routes refuse with a 503
 * until both keys are saved.
 */
export function providerFor(settings: Settings | null | undefined): PaymentProvider {
  if (process.env.PAYMENT_PROVIDER === "razorpay") return "razorpay";
  return settings?.razorpay.enabled ? "razorpay" : "dummy";
}
