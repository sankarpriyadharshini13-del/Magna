import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { HttpError } from "./http";
import { credentialsReady, type GatewayCredentials } from "./payments";

/**
 * Razorpay REST calls, with the credentials passed in per request so the owner's keys can be saved
 * in Admin → Settings. Every function takes the credentials first; nothing is cached at module load.
 */

export const razorpayConfigured = (credentials: GatewayCredentials) => credentialsReady(credentials);

const API = "https://api.razorpay.com/v1";
const auth = (credentials: GatewayCredentials) =>
  `Basic ${Buffer.from(`${credentials.keyId}:${credentials.keySecret}`).toString("base64")}`;

async function call<T>(
  credentials: GatewayCredentials,
  path: string,
  init: { method?: string; body?: unknown } = {},
  /** Turns Razorpay's own error description into a message worth showing (defaults to a generic one). */
  describeError?: (description: string, status: number) => string,
): Promise<T> {
  if (!credentialsReady(credentials)) throw new HttpError(503, "Online payment isn't set up yet.", "payments_not_configured");
  const res = await fetch(`${API}${path}`, {
    method: init.method ?? "GET",
    headers: { Authorization: auth(credentials), "Content-Type": "application/json" },
    body: init.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as T & { error?: { description?: string } };
  if (!res.ok) {
    const description = json?.error?.description ?? "";
    console.error("[razorpay]", path, res.status, description);
    throw new HttpError(
      502,
      describeError?.(description, res.status) ??
        (res.status === 401
          ? "Razorpay rejected the API keys. Check Key ID and Key Secret in Admin → Settings → Payments."
          : description
            ? `Payment gateway error: ${description}`
            : "The payment gateway didn't respond as expected. Please try again."),
    );
  }
  return json;
}

export interface RzpOrder {
  id: string;
  amount: number;
  currency: string;
  status: string;
}

export interface RzpPayment {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: "created" | "authorized" | "captured" | "refunded" | "failed";
  method: string;
  fee?: number;
  tax?: number;
  bank?: string | null;
  vpa?: string | null;
  wallet?: string | null;
  card?: {
    network?: string;
    last4?: string;
    type?: string;
    issuer?: string | null;
  } | null;
  acquirer_data?: {
    rrn?: string | null;
    bank_transaction_id?: string | null;
    upi_transaction_id?: string | null;
    auth_code?: string | null;
  } | null;
  email?: string | null;
  contact?: string | null;
  created_at?: number;
  amount_refunded?: number;
}

export const createOrder = (credentials: GatewayCredentials, amountPaise: number, receipt: string, notes: Record<string, string>) =>
  call<RzpOrder>(
    credentials,
    "/orders",
    { method: "POST", body: { amount: amountPaise, currency: "INR", receipt, notes } },
    (description, status) =>
      status === 401
        ? "Razorpay rejected your Key ID / Key Secret. Verify them in Admin → Settings → Payments."
        : description
          ? `Razorpay couldn't create the order: ${description}`
          : "The payment gateway didn't respond as expected. Please try again.",
  );

export const fetchPayment = (credentials: GatewayCredentials, paymentId: string) =>
  call<RzpPayment>(credentials, `/payments/${encodeURIComponent(paymentId)}`);

export const capturePayment = (credentials: GatewayCredentials, paymentId: string, amountPaise: number) =>
  call<RzpPayment>(credentials, `/payments/${encodeURIComponent(paymentId)}/capture`, {
    method: "POST",
    body: { amount: amountPaise, currency: "INR" },
  });

export interface RzpRefund {
  id: string;
  payment_id: string;
  amount: number;
  status: string;
}

/**
 * Refunds (part of) a captured payment back to the customer's UPI / card / account.
 *
 * Razorpay itself refuses to refund more than what is left on the payment, so a refund the owner
 * already issued in the Razorpay dashboard makes this call fail loudly instead of paying out twice.
 */
export const refundPayment = (credentials: GatewayCredentials, paymentId: string, amountPaise: number, notes: Record<string, string>) =>
  call<RzpRefund>(
    credentials,
    `/payments/${encodeURIComponent(paymentId)}/refund`,
    { method: "POST", body: { amount: amountPaise, speed: "normal", notes } },
    (description) =>
      description
        ? `Razorpay refused the refund: ${description}`
        : "Razorpay refused the refund. Check this payment in the Razorpay dashboard.",
  );

const safeEqual = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/** Checkout callback signature: HMAC-SHA256(order_id + "|" + payment_id, key_secret). */
export function verifyPaymentSignature(credentials: GatewayCredentials, orderId: string, paymentId: string, signature: string) {
  if (!credentials.keySecret) return false;
  const expected = createHmac("sha256", credentials.keySecret).update(`${orderId}|${paymentId}`).digest("hex");
  return safeEqual(expected, signature);
}

/** Webhook signature: HMAC-SHA256(raw body, webhook secret). */
export function verifyWebhookSignature(credentials: GatewayCredentials, rawBody: string, signature: string) {
  if (!credentials.webhookSecret) return false;
  const expected = createHmac("sha256", credentials.webhookSecret).update(rawBody).digest("hex");
  return safeEqual(expected, signature);
}

export const webhookConfigured = (credentials: GatewayCredentials) => Boolean(credentials.webhookSecret);

/** Razorpay method names → the values the admin panel shows. */
export function mapMethod(method: string) {
  switch (method) {
    case "upi": return "UPI";
    case "card": return "Card";
    case "netbanking": return "NetBanking";
    case "wallet": return "Wallet";
    default: return "Other";
  }
}
