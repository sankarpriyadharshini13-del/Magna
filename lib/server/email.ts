import "server-only";
import { fmtDateYear, isTestPayment, orderLabel } from "@/lib/admin/format";
import type { EmailTemplateKey, Settings } from "@/lib/admin/types";
import { buildEmail, escapeHtml } from "@/lib/admin/emailTemplates";
import { invoiceNumber } from "@/lib/admin/print";
import { invoiceLink, siteUrl } from "./invoiceToken";
import { sendEmail, sendLoggedEmail, type SendResult } from "./notify";

/**
 * WHAT GOES IN THE EMAILS.
 *
 * This module turns database rows into the `{{variables}}` that `settings.email.templates` expects,
 * then hands the rendered email to the EmailJS transport in `notify.ts`. The copy itself lives in
 * Admin → Settings, so nothing here hard-codes a subject line or a paragraph.
 *
 * Every send is fail-soft: it returns `{ ok: false }` instead of throwing, because a broken inbox must
 * never cost the shop an order.
 */

export interface EmailLine {
  name: string;
  packSize: string;
  qty: number;
  price: number;
}

export interface EmailOrder {
  number: number;
  placedAt: string;
  email: string;
  shipName: string;
  shipPhone: string;
  address: string;
  city?: string;
  state?: string;
  pincode?: string;
  country?: string;
  method: string;
  paymentId: string;
  /** online | paid | cod | pending | advance — how the money is being collected. */
  paymentMode?: string;
  /** pending | captured | refunded | partial_refund. */
  paymentStatus?: string;
  /** Money already refunded on this order. */
  refunded?: number;
  /** Advance received on an admin order. */
  amountPaid?: number;
  shipping: number;
  /** Taken off the total: total = items + shipping + delivery charge − discount. */
  discount?: number;
  /** Distributor / export delivery charge (also counted in the total). */
  deliveryCharge?: number;
  /** Distributor / export: print the delivery charge as its own line. */
  showDeliveryCharge?: boolean;
  /** ecommerce | distributors | export. */
  channel?: string;
  businessName?: string;
  gstNumber?: string;
  items: EmailLine[];
  /** Optional extras, filled in when the caller has them (order notes, dispatch details, …). */
  note?: string;
  status?: string;
  /** online (website) | admin | enquiry. */
  source?: string;
  transporter?: string;
  trackingNumber?: string;
  trackingUrl?: string;
  cancelReason?: string;
}

export const money = (n: number) => `₹${new Intl.NumberFormat("en-IN").format(Math.round(n || 0))}`;
/** Templates use `{{{raw}}}` for HTML snippets, so callers must pre-escape user text. */
export const esc = escapeHtml;
export const orderNumberOf = (order: EmailOrder, settings: Settings) => orderLabel(order.number, settings.invoice.numberFormat);

/**
 * The subtotal, the delivery fee and the payable total — the same arithmetic the Admin Panel invoice
 * uses (`orderTotal` in lib/admin/logic.ts), so an emailed invoice always matches the printed one.
 */
export function orderTotals(order: EmailOrder) {
  const subtotal = order.items.reduce((sum, i) => sum + i.price * i.qty, 0);
  const shipping = order.shipping || 0;
  const deliveryCharge = order.deliveryCharge || 0;
  const discount = order.discount || 0;
  const isEnquiryChannel = order.channel === "distributors" || order.channel === "export";
  // Website invoices fold any delivery charge into the subtotal; distributor/export ones print it as
  // its own line only when the admin asked for that.
  const shownDelivery = isEnquiryChannel && deliveryCharge > 0 && order.showDeliveryCharge ? deliveryCharge : 0;
  const total = Math.max(0, subtotal + shipping + deliveryCharge - discount);
  return { subtotal, shipping, deliveryCharge, shownDelivery, discount, total, isEnquiryChannel };
}

/** Money actually received so far — mirrors `orderPaid` in lib/admin/logic.ts. */
export function paidAmount(order: EmailOrder) {
  const total = orderTotals(order).total;
  switch (order.paymentMode) {
    case "advance":
      return Math.min(order.amountPaid ?? 0, total);
    case "cod":
    case "pending":
      return 0;
    case "paid":
      return total;
    default:
      return order.paymentStatus === "pending" ? 0 : total;
  }
}

/** Itemised invoice table (raw HTML, inserted with `{{{items_table}}}`). */
export function itemsTable(order: EmailOrder) {
  const t = orderTotals(order);
  const rows = order.items
    .map(
      (i) =>
        `<tr><td>${esc(i.name)}${i.packSize ? `<br><span class="meb-muted">${esc(i.packSize)} × ${i.qty}</span>` : ` <span class="meb-muted">× ${i.qty}</span>`}</td><td class="num">${money(i.price * i.qty)}</td></tr>`,
    )
    .join("");
  const charged = t.isEnquiryChannel ? t.subtotal + t.shipping : t.subtotal + t.shipping + t.deliveryCharge;
  return `<table class="meb-table" role="presentation" cellpadding="0" cellspacing="0"><thead><tr><th>Item</th><th class="num">Amount</th></tr></thead><tbody>${rows}
<tr><td>Subtotal</td><td class="num">${money(charged)}</td></tr>
${t.shownDelivery ? `<tr><td>Delivery charge</td><td class="num">${money(t.shownDelivery)}</td></tr>` : ""}
${t.discount ? `<tr><td>Discount</td><td class="num">−${money(t.discount)}</td></tr>` : ""}
<tr class="meb-totalrow"><td>Total</td><td class="num">${money(t.total)}</td></tr></tbody></table>`;
}

/** The same items as plain lines, for one-paragraph emails and previews. */
export const itemsPlain = (order: EmailOrder) =>
  order.items.map((i) => `${i.name}${i.packSize ? ` (${i.packSize})` : ""} × ${i.qty}: ${money(i.price * i.qty)}`).join("\n");

const paymentLine = (order: EmailOrder) => {
  const method = order.method || "Payment";
  switch (order.paymentMode) {
    case "pending":
      return "Payment pending";
    case "cod":
      return "Cash on delivery";
    case "paid":
      return `Paid via ${method}`;
    case "advance":
      return `Advance ${money(order.amountPaid ?? 0)} received via ${method}`;
    default:
      break;
  }
  if (!order.paymentId || isTestPayment(order.paymentId)) return `${method} · test payment (no money was charged)`;
  return `${method} · ${order.paymentId}`;
};

const deliveryAddress = (order: EmailOrder) =>
  [esc(order.shipName), esc(order.shipPhone)].filter(Boolean).join(" · ") +
  (order.address ? `<br>${esc(order.address).replace(/\r?\n/g, "<br>")}` : "");

const trackingLine = (order: EmailOrder) => {
  const parts = [order.transporter, order.trackingNumber].filter(Boolean).map((p) => esc(String(p)));
  const label = parts.length ? parts.join(" · ") : "Our courier partner will share tracking details shortly.";
  return order.trackingUrl ? `${label}. <a href="${esc(order.trackingUrl)}" style="color:#1b3d2a">Track your parcel</a>` : label;
};

/** A quoted grey block for free text (order notes, quotes, enquiry messages). */
const quoteBlock = (text: string) =>
  text.trim()
    ? `<p class="meb-p" style="background:#fbf9f3;border-left:3px solid #d9a441;padding:10px 14px">${esc(text.trim()).replace(/\r?\n/g, "<br>")}</p>`
    : "";


/* ------------------------------------------------------ database rows → variables */

/** Every variable an order email can use. Callers add their own extras on top. */
export function orderVars(order: EmailOrder, settings: Settings): Record<string, string> {
  const t = orderTotals(order);
  const paid = paidAmount(order);
  const label = orderNumberOf(order, settings);
  return {
    customer_name: order.shipName || "there",
    customer_email: order.email,
    customer_phone: order.shipPhone,
    customer_contact: [order.shipName, order.email, order.shipPhone].filter(Boolean).join(" · "),
    business_name: order.businessName || "",
    gst_number: order.gstNumber || "",
    tax_line: settings.store.gstin ? `Prices include GST · GSTIN ${settings.store.gstin}` : "",
    order_number: label,
    invoice_number: invoiceNumber(label),
    order_date: order.placedAt ? fmtDateYear(order.placedAt) : "",
    order_status: order.status ?? "",
    order_total: money(t.total),
    order_subtotal: money(t.subtotal),
    order_discount: t.discount ? money(t.discount) : "",
    delivery_charge: t.deliveryCharge ? money(t.deliveryCharge) : "",
    amount_paid: money(paid),
    balance_due: money((order.refunded ?? 0) > 0 ? 0 : Math.max(0, t.total - paid)),
    order_items_plain: itemsPlain(order),
    items_table: itemsTable(order),
    delivery_address: deliveryAddress(order),
    payment_line: paymentLine(order),
    tracking_line: trackingLine(order),
    cancel_reason: order.cancelReason?.trim() || "",
    cancel_reason_sentence: order.cancelReason?.trim() ? ` (${order.cancelReason.trim().toLowerCase()})` : "",
    invoice_url: invoiceLink(order.number),
    review_url: `${siteUrl()}/reviews`,
    order_note: quoteBlock(order.note ?? ""),
  };
}

/** Extra variables for the refund email — the amount, the reason and the running total. */
export function refundVars(order: EmailOrder, amount: number, reason: string, refundedTotal: number): Record<string, string> {
  const t = orderTotals(order);
  const paid = paidAmount(order);
  return {
    refund_amount: money(amount),
    refund_reason: reason.trim(),
    refund_reason_block: quoteBlock(reason),
    refund_total: money(refundedTotal),
    order_total: money(t.total),
    amount_paid: money(paid),
    balance_due: money(refundedTotal > 0 ? 0 : Math.max(0, t.total - paid)),
  };
}

/** The cart table used by the abandoned-cart reminder (raw HTML, `{{{cart_items_table}}}`). */
export function cartTable(items: EmailLine[]): string {
  const rows = items
    .map(
      (i) =>
        `<tr><td>${esc(i.name)}${i.packSize ? `<br><span class="meb-muted">${esc(i.packSize)} × ${i.qty}</span>` : ` <span class="meb-muted">× ${i.qty}</span>`}</td><td class="num">${money(i.price * i.qty)}</td></tr>`,
    )
    .join("");
  const subtotal = items.reduce((sum, i) => sum + i.price * i.qty, 0);
  return `<table class="meb-table" role="presentation" cellpadding="0" cellspacing="0"><thead><tr><th>In your cart</th><th class="num">Amount</th></tr></thead><tbody>${rows}<tr class="meb-totalrow"><td>Cart total</td><td class="num">${money(subtotal)}</td></tr></tbody></table>`;
}

/** Variables for the abandoned-cart reminder. */
export interface CartLowStockItem {
  name: string;
  packSize: string;
  stock: number;
}

export function cartVars(items: EmailLine[], name: string, lowStockItems: CartLowStockItem[] = []): Record<string, string> {
  const subtotal = items.reduce((sum, i) => sum + i.price * i.qty, 0);
  const productNames = Array.from(new Set(items.map((i) => i.name.trim()).filter(Boolean))).join(", ");
  let lowStockNotice = "";
  if (lowStockItems.length > 0) {
    const lines = lowStockItems
      .map((item) => {
        const label = item.packSize ? `${esc(item.name)} (${esc(item.packSize)})` : esc(item.name);
        const availability = item.stock <= 0
          ? "currently out of stock"
          : `only <b>${item.stock}</b> left in stock`;
        return `<li style="margin:4px 0">${label} — ${availability}</li>`;
      })
      .join("");
    lowStockNotice = `<div style="margin:14px 0;padding:12px 14px;border-radius:8px;background:#fdf0e0;border:1px solid #f0d0a0;color:#7a4110;font-size:13.5px;line-height:1.5"><b>Hurry! Low stock alert:</b><ul style="margin:6px 0 6px 18px;padding:0">${lines}</ul>Buy soon before it sells out!</div>`;
  }
  return {
    customer_name: name || "there",
    cart_product_names: productNames || "your selected items",
    cart_items_table: cartTable(items),
    cart_total: money(subtotal),
    low_stock_notice: lowStockNotice,
    resume_cart_url: `${siteUrl()}/shop`,
  };
}

/** Variables for the low-stock alert (store only). */
export function lowStockVars(products: { name: string; packSize: string; stock: number }[], orderNumber: string) {
  const rows = products
    .map(
      (p) =>
        `<tr><td>${esc(p.name)}${p.packSize ? `<br><span class="meb-muted">${esc(p.packSize)}</span>` : ""}</td><td class="num" style="color:${p.stock <= 0 ? "#b8332b" : "#9a5a12"};font-weight:600">${p.stock <= 0 ? "Out of stock" : `${p.stock} left`}</td></tr>`,
    )
    .join("");
  return {
    order_number: orderNumber,
    low_stock_table: `<table class="meb-table" role="presentation" cellpadding="0" cellspacing="0"><thead><tr><th>Product</th><th class="num">Left</th></tr></thead><tbody>${rows}</tbody></table>`,
    low_stock_names: products.map((p) => `${p.name}${p.packSize ? ` (${p.packSize})` : ""}: ${p.stock <= 0 ? "out of stock" : `${p.stock} left`}`).join(", "),
  };
}

/** Variables for the two enquiry emails. */
export function enquiryVars(input: {
  number: string;
  name: string;
  email?: string;
  phone?: string;
  products: string;
  message?: string;
  reply?: string;
}) {
  return {
    customer_name: input.name || "there",
    customer_contact: [input.name, input.email, input.phone].filter(Boolean).join(" · "),
    order_number: input.number,
    enquiry_products: input.products,
    enquiry_message_block: quoteBlock(input.message ?? ""),
    quote_block: quoteBlock(input.reply ?? ""),
  };
}

/* ---------------------------------------------------------------- sending */

export interface TemplateSend {
  key: EmailTemplateKey;
  to: string;
  name?: string;
  vars: Record<string, string>;
  /** Order / enquiry number. Turns the send into an at-most-once email (see `notify.ts`). */
  ref?: string;
  /** Admin-initiated sends ignore the template's on/off switch. */
  force?: boolean;
}

/**
 * Renders one saved template and sends it. Automated emails pass a `ref` so a retried webhook or a
 * repeated cron run can't send the same email twice; button presses in the admin panel don't.
 */
export async function sendTemplate(settings: Settings, message: TemplateSend): Promise<SendResult> {
  const template = settings.email.templates[message.key];
  if (!message.force && template && !template.enabled) {
    return { ok: false, skipped: true, error: "This email is switched off in Admin → Settings." };
  }
  const { subject, html } = buildEmail(settings, message.key, message.vars);
  const base = { to: message.to, name: message.name, subject, html };
  return message.ref ? sendLoggedEmail(settings, { ...base, kind: message.key, ref: message.ref }) : sendEmail(settings, base);
}

/** Same as `sendTemplate`, but for a list (the store plus the owner) — EmailJS takes one recipient. */
export async function sendTemplateToMany(settings: Settings, message: TemplateSend, recipients: string[]) {
  const list = Array.from(new Set(recipients.map((r) => r.trim().toLowerCase()).filter(Boolean)));
  let last: SendResult = { ok: false, skipped: true, error: "No recipients." };
  for (const to of list) last = await sendTemplate(settings, { ...message, to });
  return last;
}

/** One order email, with the variables already filled in. */
export function sendOrderEmail(
  settings: Settings,
  key: EmailTemplateKey,
  order: EmailOrder,
  opts: { to?: string; ref?: string; force?: boolean; vars?: Record<string, string> } = {},
) {
  return sendTemplate(settings, {
    key,
    to: opts.to || order.email,
    name: order.shipName,
    // Manual sends (opts.to set by an admin) skip de-duplication so a second copy really goes out.
    ref: opts.ref ?? `${order.number}:${key}`,
    force: opts.force,
    vars: { ...orderVars(order, settings), ...opts.vars },
  });
}

