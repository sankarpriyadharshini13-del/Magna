import { orderLabel } from "@/lib/admin/format";
import { HttpError, dbError, handle, json, readJson } from "@/lib/server/http";
import { requireUser } from "@/lib/server/guard";
import { loadSettings, notifyOrderPlaced } from "@/lib/server/orders";
import { revalidateStorefrontProducts } from "@/lib/server/revalidateStorefront";
import { credentialsFrom, credentialsReady, providerFor } from "@/lib/server/payments";
import { capturePayment, fetchPayment, mapMethod, verifyPaymentSignature } from "@/lib/server/razorpay";
import { serviceClient, serviceConfigured } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

/**
 * Step 2 of checkout (Razorpay's success callback): verify the signature, confirm the payment with
 * Razorpay itself, then save the order and send the emails.
 */
export const POST = handle(async (req) => {
  if (!serviceConfigured) throw new HttpError(404, "Not found.");
  const sb = serviceClient();
  const settings = await loadSettings(sb);
  const credentials = credentialsFrom(settings);
  if (providerFor(settings) !== "razorpay" || !credentialsReady(credentials)) throw new HttpError(404, "Not found.");
  const { user } = await requireUser(req);
  const body = await readJson<Record<string, unknown>>(req, 4000);
  const orderId = typeof body.razorpay_order_id === "string" ? body.razorpay_order_id : "";
  const paymentId = typeof body.razorpay_payment_id === "string" ? body.razorpay_payment_id : "";
  const signature = typeof body.razorpay_signature === "string" ? body.razorpay_signature : "";
  if (!orderId || !paymentId || !signature) throw new HttpError(400, "Missing payment details.");
  if (!verifyPaymentSignature(credentials, orderId, paymentId, signature)) throw new HttpError(400, "The payment couldn't be verified.");

  const { data: pending, error } = await sb.from("pending_checkouts").select("user_id, amount, order_number").eq("razorpay_order_id", orderId).maybeSingle();
  if (error) throw dbError(error);
  if (!pending) throw new HttpError(404, "We couldn't find this checkout. If you were charged, contact us with your payment ID.");
  if (pending.user_id !== user.id) throw new HttpError(403, "This payment belongs to a different account.");

  let payment = await fetchPayment(credentials, paymentId);
  if (payment.order_id !== orderId || payment.amount !== Math.round(pending.amount * 100) || payment.currency !== "INR") {
    throw new HttpError(400, "The payment doesn't match this order. Contact us with your payment ID.");
  }
  if (payment.status === "authorized") payment = await capturePayment(credentials, paymentId, payment.amount);
  if (payment.status !== "captured") throw new HttpError(402, "The payment hasn't completed. You haven't been charged for this order.");

  const { data: result, error: fErr } = await sb.rpc("finalize_checkout", {
    p_razorpay_order_id: orderId,
    p_payment_id: paymentId,
    p_method: mapMethod(payment.method),
    p_gateway: "Razorpay",
  });
  if (fErr) throw dbError(fErr, "Your payment went through but the order couldn't be saved. Contact us with your payment ID.");
  const orderNumber = Number((result as { order_number: number }).order_number);
  if ((result as { created: boolean }).created) {
    const countryRes = await sb.from("pending_checkouts").select("country").eq("razorpay_order_id", orderId).maybeSingle();
    const country = !countryRes.error && typeof (countryRes.data as { country?: unknown } | null)?.country === "string"
      ? (countryRes.data as { country: string }).country.trim()
      : "";
    if (country) {
      await sb.from("orders").update({ ship_country: country }).eq("number", orderNumber);
    }
    revalidateStorefrontProducts();
    await notifyOrderPlaced(sb, orderNumber);
  }

  return json({ orderNumber, label: orderLabel(orderNumber, settings.invoice.numberFormat) });
});
