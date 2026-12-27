import { HttpError, dbError, handle, json, readJson } from "@/lib/server/http";
import { requireAdmin } from "@/lib/server/guard";
import { isTestPayment } from "@/lib/admin/format";
import { int, str } from "@/lib/server/model";
import { loadSettings, notifyOrderRefunded } from "@/lib/server/orders";
import { credentialsFrom, credentialsReady } from "@/lib/server/payments";
import { refundPayment } from "@/lib/server/razorpay";

export const dynamic = "force-dynamic";

/** Everything the money maths needs; the newer columns are optional for pre-migration databases. */
const COLS = "number, shipping, delivery_charge, discount, payment_mode, payment_id, payment_status, payment_refunded, order_items(price, qty)";
const COLS_LEGACY = "number, shipping, payment_mode, payment_id, payment_status, payment_refunded, order_items(price, qty)";
const COLS_OLDER = "number, shipping, payment_status, payment_refunded, payment_id, order_items(price, qty)";

interface RefundOrder {
  number: number;
  shipping: number;
  delivery_charge?: number | null;
  discount?: number | null;
  payment_mode?: string | null;
  payment_id?: string | null;
  payment_status: string;
  payment_refunded: number | null;
  order_items: { price: number; qty: number }[] | null;
}

/**
 * Refunds an order (full or partial) and emails the customer.
 *
 * Money that arrived through Razorpay is sent back through Razorpay before anything is recorded, so
 * the panel can't claim a refund that never left the shop. Cash on delivery, manually added orders and
 * test-mode payments have nothing at the gateway, so those are recorded here only.
 */
export const POST = handle(async (req) => {
  const { client } = await requireAdmin(req);
  const body = await readJson(req);
  const orderNumber = int(body.orderNumber, "Order", 1, Number.MAX_SAFE_INTEGER);
  const amount = int(body.amount, "Refund amount", 1, 10_000_000);
  const reason = str(body.reason, "Reason", 200, { required: true });
  const note = str(body.note, "Note", 500);

  const select = (cols: string) => client.from("orders").select(cols).eq("number", orderNumber).maybeSingle();
  let res = await select(COLS);
  for (const cols of [COLS_LEGACY, COLS_OLDER]) {
    if (!res.error || !["42703", "PGRST204"].includes(res.error.code ?? "")) break;
    res = await select(cols);
  }
  if (res.error) throw dbError(res.error);
  const o = res.data as unknown as RefundOrder | null;
  if (!o) throw new HttpError(404, "That order no longer exists.");
  if (o.payment_status === "pending") throw new HttpError(409, "This payment is still pending. There is nothing to refund yet.");

  // The same maths as the Admin Panel invoice: items + shipping + delivery charge − discount.
  const total = Math.max(
    0,
    (o.order_items ?? []).reduce((s, i) => s + i.price * i.qty, 0) + o.shipping + (o.delivery_charge ?? 0) - (o.discount ?? 0),
  );
  const previous = o.payment_refunded ?? 0;
  const max = total - previous;
  if (max <= 0) throw new HttpError(409, "This order has already been refunded in full.");
  if (amount > max) throw new HttpError(400, `You can refund at most ₹${max} on this order.`);

  const paymentId = String(o.payment_id ?? "");
  const throughGateway = (o.payment_mode ?? "online") === "online" && paymentId.length > 0 && !isTestPayment(paymentId);
  const settings = await loadSettings(client);
  const credentials = credentialsFrom(settings);
  if (throughGateway && !credentialsReady(credentials)) {
    throw new HttpError(
      503,
      "Razorpay isn't set up in Settings, so the money can't be sent back from here. Refund it in the Razorpay dashboard, then record it here.",
      "payments_not_configured",
    );
  }

  const refunded = previous + amount;
  // Compare-and-set on the previous refunded amount so a double click can't refund twice.
  // Use `.is(..., null)` when the stored value is NULL because SQL `NULL = 0` is false.
  let cas = client
    .from("orders")
    .update({ payment_refunded: refunded, payment_status: refunded >= total ? "refunded" : "partial_refund" })
    .eq("number", orderNumber);
  cas = o.payment_refunded == null ? cas.is("payment_refunded", null) : cas.eq("payment_refunded", o.payment_refunded);
  const { data: upd, error: upErr } = await cas.select("number");
  if (upErr) throw dbError(upErr);
  if (!upd?.length) throw new HttpError(409, "This order was just refunded by someone else. Refresh and check.");

  const undo = () =>
    client.from("orders").update({ payment_refunded: previous, payment_status: o.payment_status }).eq("number", orderNumber);

  let gatewayRefundId = "";
  try {
    if (throughGateway) {
      const refund = await refundPayment(credentials, paymentId, amount * 100, {
        order: `#${orderNumber}`,
        reason: reason.slice(0, 200),
      });
      gatewayRefundId = refund.id;
    }
    const { error: rErr } = await client.from("refunds").insert({ order_number: orderNumber, amount, reason, note });
    if (rErr) throw dbError(rErr);
  } catch (e) {
    // Nothing was refunded (or it couldn't be recorded): put the order back exactly as it was.
    await undo();
    throw e;
  }

  await client.from("order_events").insert({
    order_number: orderNumber,
    label: "Refund issued",
    note: `₹${amount} · ${reason}${gatewayRefundId ? ` · ${gatewayRefundId}` : ""}`,
  });
  // The refund is already recorded: a broken inbox must never undo it.
  await notifyOrderRefunded(client, { number: orderNumber, amount, reason, refundedTotal: refunded });
  return json({ ok: true, amount, gateway: gatewayRefundId ? "razorpay" : "recorded", refundId: gatewayRefundId }, 201);
});
