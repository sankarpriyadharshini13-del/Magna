import { HttpError, dbError, handle, json } from "@/lib/server/http";
import { requireAdmin } from "@/lib/server/guard";
import { mergeSettings } from "@/lib/server/model";
import { credentialsFrom, credentialsReady } from "@/lib/server/payments";
import { fetchPayment } from "@/lib/server/razorpay";

export const dynamic = "force-dynamic";

/**
 * Fetches live payment details directly from Razorpay (exact timestamp, bank / VPA / card issuer,
 * real fee + GST, bank/UPI transaction reference, refund total) for Admin → Payments & Refunds.
 */
export const GET = handle<{ params: { paymentId: string } }>(async (req, { params }) => {
  const { client } = await requireAdmin(req);
  const paymentId = decodeURIComponent(params.paymentId ?? "").trim();
  if (!/^pay_[A-Za-z0-9]+$/.test(paymentId)) {
    throw new HttpError(400, "Invalid Razorpay payment ID.");
  }

  const { data: settingsRow, error } = await client.from("app_settings").select("data").eq("id", 1).maybeSingle();
  if (error) throw dbError(error);
  const settings = mergeSettings(settingsRow?.data);
  const credentials = credentialsFrom(settings);
  if (!credentialsReady(credentials)) {
    throw new HttpError(503, "Razorpay API keys aren't configured in Admin → Settings → Payments.");
  }

  const p = await fetchPayment(credentials, paymentId);
  const transactionRef =
    p.acquirer_data?.upi_transaction_id ||
    p.acquirer_data?.bank_transaction_id ||
    p.acquirer_data?.rrn ||
    p.acquirer_data?.auth_code ||
    null;

  return json({
    id: p.id,
    orderId: p.order_id,
    amount: (p.amount ?? 0) / 100,
    amountRefunded: (p.amount_refunded ?? 0) / 100,
    fee: p.fee != null ? p.fee / 100 : null,
    tax: p.tax != null ? p.tax / 100 : null,
    status: p.status,
    method: p.method,
    bank: p.bank ?? null,
    vpa: p.vpa ?? null,
    wallet: p.wallet ?? null,
    card: p.card ?? null,
    transactionRef,
    email: p.email ?? null,
    contact: p.contact ?? null,
    paidAt: p.created_at ? new Date(p.created_at * 1000).toISOString() : null,
    mode: credentials.keyId.startsWith("rzp_live_") ? "live" : "test",
    payoutAccount: settings.razorpay.payoutAccount || null,
    recipientName: settings.store.name || "Magna Eco Bites",
  });
});
