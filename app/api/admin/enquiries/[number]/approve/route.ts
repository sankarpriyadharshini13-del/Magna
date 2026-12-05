import { HttpError, handle, json, readJson } from "@/lib/server/http";
import { requireAdmin } from "@/lib/server/guard";
import { orderLabel } from "@/lib/admin/format";
import { enquiryVars, itemsPlain, orderVars, sendTemplate } from "@/lib/server/email";
import { loadEmailOrder, loadSettings } from "@/lib/server/orders";
import { serviceClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

/**
 * "Send quote" on an enquiry. Emails the customer the quoted products plus whatever the admin typed in
 * the Enquiries panel and logs it on the enquiry's timeline, so the next person can see what was quoted.
 * The email also carries the full order details (items table, totals, address, signed invoice link),
 * so a distributor or export buyer gets the same figures the Admin Panel shows.
 */
export const POST = handle<{ params: { number: string } }>(async (req, { params }) => {
  await requireAdmin(req);
  const number = Number(params.number);
  if (!Number.isInteger(number) || number <= 0) throw new HttpError(400, "Invalid enquiry number.");
  const body = await readJson<{ message?: unknown }>(req, 6000);
  const message = typeof body.message === "string" ? body.message.trim().slice(0, 1200) : "";

  const sb = serviceClient();
  const settings = await loadSettings(sb);
  const order = await loadEmailOrder(sb, number);
  if (!order) throw new HttpError(404, "That enquiry no longer exists.");
  if (!order.email) throw new HttpError(400, "This enquiry has no email address.");

  const details = enquiryVars({
    number: orderLabel(order.number, settings.invoice.numberFormat),
    name: order.shipName,
    email: order.email,
    phone: order.shipPhone,
    products: itemsPlain(order),
    message: order.note ?? "",
    reply: message || "Thank you for your enquiry — we can supply the products above. Reply to this email to confirm quantities and we'll send a proforma invoice.",
  });

  const result = await sendTemplate(settings, {
    key: "enquiryApproved",
    to: order.email,
    name: order.shipName,
    // An admin pressing the button always sends, even if the template is switched off.
    force: true,
    // Order details first, then the enquiry-specific wording on top.
    vars: { ...orderVars(order, settings), ...details },
  });
  if (!result.ok) throw new HttpError(502, result.error ?? "The quote couldn't be emailed.", "email_failed");

  const { error } = await sb.from("order_events").insert({
    order_number: number,
    label: "Quote sent",
    note: message ? message.slice(0, 200) : "Quotation emailed to the customer",
  });
  if (error) throw new HttpError(500, "The quote was emailed but the timeline update failed.", "event_failed");
  return json({ ok: true, to: order.email });
});
