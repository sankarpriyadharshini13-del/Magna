import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Settings } from "@/lib/admin/types";
import { EMAIL_TEMPLATE_KEYS } from "@/lib/admin/emailTemplates";
import { orderLabel } from "@/lib/admin/format";
import { cartVars, enquiryVars, itemsPlain, orderVars, refundVars, sendTemplate, type EmailLine } from "./email";
import { HttpError } from "./http";
import { loadEmailOrder } from "./orders";

/**
 * RETRYING A FAILED EMAIL.
 *
 * `email_log` keeps every automated send, including the failures. Pressing "Retry" re-renders the same
 * template from the current database row and sends it to the same address — nothing is stored twice,
 * and the retry is logged like any other send (its reference ends in `:retry`).
 *
 * Some emails can't be rebuilt safely (a low-stock alert is a snapshot of stock at that moment, an
 * abandoned cart may have been cleared). Those return a readable error instead of guessing.
 */

export interface LoggedEmailRow {
  kind: string;
  ref: string;
  recipient: string;
}

export async function retryLoggedEmail(client: SupabaseClient, settings: Settings, row: LoggedEmailRow) {
  const key = EMAIL_TEMPLATE_KEYS.find((k) => k === row.kind);
  if (!key) throw new HttpError(400, `"${row.kind}" isn't an email this shop sends.`);
  const to = row.recipient.trim();
  if (!to) throw new HttpError(400, "That log entry has no recipient address.");
  // `force` because the admin explicitly asked for this retry; the ref keeps the retry itself once-only.
  const base = { key, to, name: to, force: true, ref: `${row.ref}:retry`.slice(0, 120) };

  if (key === "welcome") {
    return sendTemplate(settings, { ...base, vars: { customer_name: to.split("@")[0] || "there" } });
  }

  if (key === "abandonedCart") {
    const userId = String(row.ref).split(":")[0];
    const { data } = await client.from("cart_snapshots").select("email, name, items").eq("user_id", userId).maybeSingle();
    const items = (Array.isArray(data?.items) ? data?.items : []) as EmailLine[];
    if (!data || !items.length) {
      throw new HttpError(409, "That cart has been cleared, so there is no reminder left to send.");
    }
    return sendTemplate(settings, { ...base, name: data.name ?? to, vars: cartVars(items, data.name ?? "") });
  }

  if (key === "lowStock") {
    throw new HttpError(409, "Low-stock alerts are built from live stock figures, so they can't be replayed. They are sent again after the next sale.");
  }

  // Every other template is about one order (or enquiry) — the reference starts with its number.
  const number = Number(String(row.ref).split(":")[0]);
  if (!Number.isInteger(number) || number <= 0) {
    throw new HttpError(409, "This email isn't linked to an order, so it can't be rebuilt safely.");
  }
  const order = await loadEmailOrder(client, number);
  if (!order) throw new HttpError(404, "That order no longer exists, so the email can't be rebuilt.");

  if (key === "enquiryReceived" || key === "adminEnquiry" || key === "enquiryApproved") {
    return sendTemplate(settings, {
      ...base,
      name: order.shipName,
      vars: {
        ...orderVars(order, settings),
        ...enquiryVars({
          number: orderLabel(order.number, settings.invoice.numberFormat),
          name: order.shipName,
          email: order.email,
          phone: order.shipPhone,
          products: itemsPlain(order),
          message: order.note ?? "",
          reply: order.note ?? "",
        }),
      },
    });
  }

  if (key === "refunded") {
    const { data: refund } = await client
      .from("refunds")
      .select("amount, reason")
      .eq("order_number", number)
      .order("at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!refund) throw new HttpError(409, "That order has no refund recorded, so the email can't be rebuilt.");
    const amount = Number(refund.amount ?? 0);
    return sendTemplate(settings, {
      ...base,
      name: order.shipName,
      vars: { ...orderVars(order, settings), ...refundVars(order, amount, String(refund.reason ?? ""), order.refunded || amount) },
    });
  }

  if (key === "reviewReminder") {
    return sendTemplate(settings, {
      ...base,
      name: order.shipName,
      vars: { ...orderVars(order, settings), review_reminder_days: String(settings.email.reviewReminderDays) },
    });
  }

  return sendTemplate(settings, { ...base, name: order.shipName, vars: orderVars(order, settings) });
}
