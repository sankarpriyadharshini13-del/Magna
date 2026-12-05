import { HttpError, handle, json, readJson } from "@/lib/server/http";
import { requireAdmin } from "@/lib/server/guard";
import type { EmailTemplateKey } from "@/lib/admin/types";
import { orderVars, refundVars, sendTemplate } from "@/lib/server/email";
import { loadEmailOrder, loadSettings } from "@/lib/server/orders";
import { serviceClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

/** Every order-related template the Orders page can send by hand. */
const ALLOWED: EmailTemplateKey[] = [
  "orderPlaced",
  "invoice",
  "orderUpdated",
  "packed",
  "dispatched",
  "delivered",
  "cancelled",
  "refunded",
  "reviewReminder",
];

/**
 * "Email customer" in the Orders panel. Resends any order email by hand — no de-duplication, because a
 * repeated send is exactly what the admin asked for, and a switched-off template still goes out.
 */
export const POST = handle<{ params: { number: string } }>(async (req, { params }) => {
  await requireAdmin(req);
  const number = Number(params.number);
  if (!Number.isInteger(number) || number <= 0) throw new HttpError(400, "Invalid order number.");
  const body = await readJson<{ key?: unknown; to?: unknown }>(req, 1000);
  const key = ALLOWED.find((k) => k === body.key);
  if (!key) throw new HttpError(400, "Choose which email to send.");

  const sb = serviceClient();
  const settings = await loadSettings(sb);
  const order = await loadEmailOrder(sb, number);
  if (!order) throw new HttpError(404, "That order no longer exists.");
  const to = (typeof body.to === "string" ? body.to.trim() : "") || order.email;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) throw new HttpError(400, "This order has no valid email address. Add one to send.");

  let vars = orderVars(order, settings);
  if (key === "refunded") {
    // The refund email needs the amount and reason, so read them back from the order's refunds.
    const { data: refund } = await sb
      .from("refunds")
      .select("amount, reason")
      .eq("order_number", number)
      .order("at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!refund) throw new HttpError(409, "No refund has been recorded on this order yet.");
    const amount = Number(refund.amount ?? 0);
    vars = { ...vars, ...refundVars(order, amount, String(refund.reason ?? ""), order.refunded || amount) };
  }

  const result = await sendTemplate(settings, {
    key,
    to,
    name: order.shipName,
    force: true,
    vars,
  });
  if (!result.ok) throw new HttpError(502, result.error ?? "The email couldn't be sent.", "email_failed");
  return json({ ok: true, to, key });
});
