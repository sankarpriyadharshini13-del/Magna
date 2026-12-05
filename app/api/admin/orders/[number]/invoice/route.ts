import { HttpError, handle, json } from "@/lib/server/http";
import { requireAdmin } from "@/lib/server/guard";
import { orderVars, sendTemplate } from "@/lib/server/email";
import { loadEmailOrder, loadSettings } from "@/lib/server/orders";
import { serviceClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

/**
 * "Email invoice" in Admin → Orders.
 *
 * Sends the invoice the panel prints: the same items, quantities, prices, discount, delivery charge
 * and final total, plus a signed link to that exact invoice page. The wording comes from the
 * "Invoice for an order" template, so the admin can change it in Admin → Settings.
 *
 * This is a manual send, so it ignores the template's on/off switch and `email_log` — a copy is
 * exactly what the admin asked for — and it is recorded on the order's timeline.
 */
export const POST = handle<{ params: { number: string } }>(async (req, { params }) => {
  await requireAdmin(req);
  const number = Number(params.number);
  if (!Number.isInteger(number) || number <= 0) throw new HttpError(400, "Invalid order number.");

  const sb = serviceClient();
  const settings = await loadSettings(sb);
  const order = await loadEmailOrder(sb, number);
  if (!order) throw new HttpError(404, "That order no longer exists.");
  const to = order.email.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    throw new HttpError(400, "This order has no valid email address. Add one to send the invoice.");
  }

  const result = await sendTemplate(settings, {
    key: "invoice",
    to,
    name: order.shipName,
    force: true,
    vars: orderVars(order, settings),
  });
  if (!result.ok) throw new HttpError(502, result.error ?? "The invoice couldn't be emailed.", "email_failed");

  await sb.from("order_events").insert({ order_number: number, label: "Invoice emailed", note: `Invoice sent to ${to}` });
  return json({ ok: true, to });
});
