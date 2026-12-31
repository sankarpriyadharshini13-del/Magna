import type { EmailTemplate, EmailTemplateKey, Settings } from "./types";

/**
 * EMAIL TEMPLATE LIBRARY — shared by the browser (Admin → Settings editor) and the server (sending).
 * No `server-only` import here on purpose.
 *
 * Every automated email is a row in `EMAIL_TEMPLATE_DEFS`: a default subject and a default **plain
 * text** message made of `{{variables}}`. The admin types the message like a normal email in
 * Admin → Settings — no HTML — and whatever they save is stored in
 * `app_settings.data.email.templates` and used instead of the default.
 *
 * Rendering:
 *   - The typed message is converted to HTML: blank lines become paragraphs, single line breaks
 *     become <br>, web addresses become links and everything typed is escaped (so a literal "<" is
 *     safe). The result is wrapped in the shared store layout by `emailDocument`.
 *   - `{{name}}` inserts a value. Plain values are escaped; the variables that already hold ready-made
 *     HTML (invoice table, delivery address, …) are inserted as-is.
 *   - Templates saved by an older version of the panel hold an HTML body instead (`html`). Those are
 *     still rendered exactly as before until the admin edits them in the plain-text editor.
 * Unknown variables render as an empty string, so a half-filled template never breaks a send.
 */

export interface EmailTemplateDef {
  key: EmailTemplateKey;
  label: string;
  /** Shown under the picker so the admin knows when this email goes out. */
  description: string;
  /** Who receives it — used for the "to" hint and the test send. */
  audience: "customer" | "store";
  /** The variables this default copy uses (the editor lists these). */
  variables: string[];
  subject: string;
  /** Default message, written as plain text. */
  text: string;
}

export const EMAIL_TEMPLATE_DEFS: EmailTemplateDef[] = [
  {
    key: "welcome",
    label: "Welcome (new account)",
    description: "Sent once, right after a customer creates an account.",
    audience: "customer",
    variables: ["customer_name", "shop_url", "store_email"],
    subject: "Welcome to {{store_name}}, {{customer_name}}!",
    text: `Hi {{customer_name}},

Welcome to {{store_name}}. Thank you for creating an account. Your orders, invoices and delivery updates now live in one place.

Start shopping: {{shop_url}}

Questions about a product or an order? Just reply to this email or write to {{store_email}}.`,
  },
  {
    key: "orderPlaced",
    label: "Order confirmed (with invoice)",
    description: "Sent to the customer the moment a paid (or COD) order is confirmed, with the full invoice.",
    audience: "customer",
    variables: ["customer_name", "order_number", "invoice_number", "order_date", "payment_line", "items_table", "tax_line", "delivery_address", "invoice_url", "order_note"],
    subject: "Order {{order_number}} confirmed: {{store_name}}",
    text: `Hi {{customer_name}},

Thank you for your order. We've received {{payment_line}} and your items are being packed with care.

Invoice {{order_number}}
Placed on {{order_date}}

{{items_table}}

{{tax_line}}

Delivering to
{{delivery_address}}

View your invoice online: {{invoice_url}}

Keep this email. It is your invoice for order {{order_number}}.`,
  },
  {
    key: "invoice",
    label: "Invoice for an order",
    description: "Sent when you press Email invoice in Admin → Orders. It is the same invoice the panel prints.",
    audience: "customer",
    variables: ["customer_name", "customer_email", "customer_phone", "business_name", "gst_number", "invoice_number", "order_number", "order_date", "payment_line", "items_table", "tax_line", "delivery_address", "invoice_url", "order_note"],
    subject: "Invoice {{invoice_number}} for order {{order_number}}",
    text: `Hi {{customer_name}},

Here is the invoice for order {{order_number}}.

Invoice {{invoice_number}}
Placed on {{order_date}}
{{payment_line}}

{{items_table}}

{{tax_line}}

Delivering to
{{delivery_address}}

Open your invoice online: {{invoice_url}}

Keep this email. It is your invoice for order {{order_number}}. Any questions, just reply.`,
  },
  {
    key: "orderUpdated",
    label: "Order updated (amended invoice)",
    description: "Sent when you change an order in Admin → Orders and save. This includes items, prices, address or notes.",
    audience: "customer",
    variables: ["customer_name", "order_number", "invoice_number", "order_status", "items_table", "tax_line", "order_total", "delivery_address", "invoice_url", "order_note"],
    subject: "Order {{order_number}} has been updated",
    text: `Hi {{customer_name}},

We've updated order {{order_number}}. This is what it looks like now:

{{items_table}}

Delivering to
{{delivery_address}}

Open your updated invoice: {{invoice_url}}

If anything here looks wrong, reply to this email and we'll fix it before dispatch.`,
  },
  {
    key: "adminNewOrder",
    label: "New order (store alert)",
    description: "Sent to the store's own inbox whenever an order comes in.",
    audience: "store",
    variables: ["order_number", "order_date", "order_total", "customer_name", "customer_contact", "order_items_plain", "items_table", "delivery_address", "payment_line", "order_note", "admin_url"],
    subject: "New order {{order_number}}: {{order_total}}",
    text: `A new order just came in.

Order {{order_number}}
{{order_date}} · {{payment_line}}

{{items_table}}

Customer
{{customer_contact}}

Deliver to
{{delivery_address}}

Open in Admin → Orders: {{admin_url}}`,
  },
  {
    key: "packed",
    label: "Order packed",
    description: "Sent when you mark an order as Packed in Admin → Orders.",
    audience: "customer",
    variables: ["customer_name", "order_number", "order_total", "order_items_plain"],
    subject: "Order {{order_number}} is packed and ready",
    text: `Hi {{customer_name}},

Good news. Order {{order_number}} is packed and waiting for the courier. We'll email you again with tracking details the moment it leaves our unit.

In this parcel
{{order_items_plain}}

Total: {{order_total}}`,
  },
  {
    key: "dispatched",
    label: "Order dispatched",
    description: "Sent when you mark an order as Dispatched, including the tracking details.",
    audience: "customer",
    variables: ["customer_name", "order_number", "tracking_line", "delivery_address", "order_items_plain"],
    subject: "Order {{order_number}} has been dispatched",
    text: `Hi {{customer_name}},

Order {{order_number}} has left our unit and is on its way to you.

Tracking
{{tracking_line}}

Shipping to
{{delivery_address}}

Items: {{order_items_plain}}`,
  },
  {
    key: "delivered",
    label: "Order delivered",
    description: "Sent when you mark an order as Delivered, with the invoice and a review link.",
    audience: "customer",
    variables: ["customer_name", "order_number", "items_table", "invoice_url", "review_url"],
    subject: "Order {{order_number}} delivered. Enjoy!",
    text: `Hi {{customer_name}},

Order {{order_number}} has been delivered. We hope everything reached you in perfect condition.

Order summary
{{items_table}}

View your invoice: {{invoice_url}}

How did we do?
It takes under a minute and helps other customers choose with confidence.

Rate the products you received: {{review_url}}`,
  },
  {
    key: "cancelled",
    label: "Order cancelled",
    description: "Sent when an order is cancelled by you or by the customer.",
    audience: "customer",
    variables: ["customer_name", "order_number", "cancel_reason", "cancel_reason_sentence", "order_total", "store_email"],
    subject: "Order {{order_number}} has been cancelled",
    text: `Hi {{customer_name}},

Order {{order_number}} has been cancelled{{cancel_reason_sentence}} and no further payment will be taken.

What happens next
If any amount was already paid, our team will refund it to the original payment method within 5 to 7 working days.

Need help? Write to {{store_email}} and quote order {{order_number}}.`,
  },
  {
    key: "refunded",
    label: "Refund processed",
    description: "Sent when you record a refund for an order in Admin → Payments & Refunds.",
    audience: "customer",
    variables: ["customer_name", "order_number", "refund_amount", "refund_reason", "refund_reason_block", "refund_total", "order_total", "invoice_url", "store_email"],
    subject: "Refund of {{refund_amount}} processed for order {{order_number}}",
    text: `Hi {{customer_name}},

We've processed a refund of {{refund_amount}} for order {{order_number}}.

Reason: {{refund_reason}}
Total refunded so far: {{refund_total}} of {{order_total}}

{{refund_reason_block}}

The money goes back to the original payment method and usually appears within 5 to 7 working days, depending on your bank.

Your invoice, with the refund shown, is here: {{invoice_url}}

Any questions? Reply to this email or write to {{store_email}}.`,
  },
  {
    key: "enquiryReceived",
    label: "Enquiry received",
    description: "Auto-acknowledgement sent to a customer or distributor who submits an enquiry.",
    audience: "customer",
    variables: ["customer_name", "order_number", "enquiry_products", "enquiry_message_block", "store_phone"],
    subject: "We've received your enquiry ({{order_number}})",
    text: `Hi {{customer_name}},

Thank you for your interest in {{store_name}}. Your enquiry {{order_number}} is with our team and we'll reply with a quote, usually within one working day.

What you asked about
{{enquiry_products}}

{{enquiry_message_block}}

For anything urgent, call or WhatsApp {{store_phone}}.`,
  },
  {
    key: "adminEnquiry",
    label: "New enquiry (store alert)",
    description: "Sent to the store when an enquiry arrives, with the customer's contact details.",
    audience: "store",
    variables: ["order_number", "customer_name", "customer_contact", "enquiry_products", "enquiry_message_block", "admin_url"],
    subject: "New enquiry {{order_number}}: {{customer_name}}",
    text: `A new enquiry just arrived through the website.

Contact
{{customer_contact}}

Products of interest
{{enquiry_products}}

{{enquiry_message_block}}

Open in Admin → Orders: {{admin_url}}`,
  },
  {
    key: "enquiryApproved",
    label: "Quote sent (enquiry approved)",
    description: "Sent when you approve an enquiry in Admin → Orders and add your quote or reply.",
    audience: "customer",
    variables: ["customer_name", "order_number", "invoice_number", "order_date", "order_total", "items_table", "tax_line", "delivery_address", "invoice_url", "quote_block", "enquiry_products", "store_phone", "store_email"],
    subject: "Your quote for enquiry {{order_number}} from {{store_name}}",
    text: `Hi {{customer_name}},

Thank you for your patience. Here is our response to enquiry {{order_number}}.

{{quote_block}}

What you enquired about
{{enquiry_products}}

Reply to this email or call {{store_phone}} to go ahead. We'll reserve stock once you confirm.`,
  },
  {
    key: "reviewReminder",
    label: "Review reminder",
    description: "Sent a few days after delivery to customers who haven't rated their products yet.",
    audience: "customer",
    variables: ["customer_name", "order_number", "order_items_plain", "review_url", "review_reminder_days"],
    subject: "How were your {{store_name}} products?",
    text: `Hi {{customer_name}},

Your order {{order_number}} was delivered {{review_reminder_days}} days ago. Would you take a minute to rate what you received?

{{order_items_plain}}

Leave a quick review: {{review_url}}

Already reviewed? Thank you, you can ignore this email.`,
  },
  {
    key: "lowStock",
    label: "Low stock (store alert)",
    description: "Sent to the store after a sale drops a product to its reorder level.",
    audience: "store",
    variables: ["low_stock_table", "low_stock_names", "order_number", "admin_url"],
    subject: "Low stock after order {{order_number}}: {{store_name}}",
    text: `These products are running low after order {{order_number}}:

{{low_stock_table}}

Restock in Admin: {{admin_url}}`,
  },
  {
    key: "abandonedCart",
    label: "Abandoned cart reminder",
    description: "Sent to a signed-in customer who left items in their cart and never checked out. Includes a low-stock warning only when a cart item is running low.",
    audience: "customer",
    variables: ["customer_name", "cart_product_names", "cart_items_table", "cart_total", "low_stock_notice", "resume_cart_url", "store_email"],
    subject: "Your {{store_name}} cart is waiting: {{cart_product_names}}",
    text: `Hi {{customer_name}},

The items below are still in your {{store_name}} cart: {{cart_product_names}}.

{{cart_items_table}}
{{low_stock_notice}}

Complete your purchase now: {{resume_cart_url}}

Changed your mind? No problem. Your cart will clear itself. Questions? Write to {{store_email}}.`,
  },
];

export const EMAIL_TEMPLATE_KEYS: EmailTemplateKey[] = EMAIL_TEMPLATE_DEFS.map((d) => d.key);

export const EMAIL_TEMPLATE_BY_KEY: Record<EmailTemplateKey, EmailTemplateDef> = Object.fromEntries(
  EMAIL_TEMPLATE_DEFS.map((d) => [d.key, d]),
) as Record<EmailTemplateKey, EmailTemplateDef>;

/** Variables offered in the editor's "insert placeholder" list (store vars first, then per-event). */
export const EMAIL_VARIABLES: { key: string; label: string }[] = [
  { key: "store_name", label: "Store name" },
  { key: "store_tagline", label: "Store tagline" },
  { key: "store_email", label: "Store email" },
  { key: "store_phone", label: "Store phone" },
  { key: "store_address", label: "Store address" },
  { key: "shop_url", label: "Shop link" },
  { key: "account_url", label: "Account link" },
  { key: "review_url", label: "Reviews page link" },
  { key: "admin_url", label: "Admin panel link" },
  { key: "customer_name", label: "Customer name" },
  { key: "customer_email", label: "Customer email" },
  { key: "customer_phone", label: "Customer phone" },
  { key: "business_name", label: "Business name (bulk / distributor)" },
  { key: "gst_number", label: "Customer GST number" },
  { key: "tax_line", label: "GST line from Settings" },
  { key: "customer_contact", label: "Customer contact (name, email, phone)" },
  { key: "order_number", label: "Order / invoice number" },
  { key: "invoice_number", label: "Invoice number (INV)" },
  { key: "order_date", label: "Order date" },
  { key: "order_status", label: "Order status" },
  { key: "order_total", label: "Order total" },
  { key: "order_subtotal", label: "Order subtotal" },
  { key: "order_discount", label: "Discount on the order" },
  { key: "delivery_charge", label: "Delivery charge" },
  { key: "amount_paid", label: "Amount received" },
  { key: "balance_due", label: "Balance due" },
  { key: "order_items_plain", label: "Items, one line each" },
  { key: "items_table", label: "Invoice table (items + total)" },
  { key: "delivery_address", label: "Delivery address (on its own line)" },
  { key: "payment_line", label: "Payment line (method + reference)" },
  { key: "tracking_line", label: "Courier + tracking link" },
  { key: "cancel_reason", label: "Cancellation reason" },
  { key: "cancel_reason_sentence", label: "Cancellation reason, as a sentence" },
  { key: "refund_amount", label: "Refunded amount" },
  { key: "refund_reason", label: "Refund reason" },
  { key: "refund_total", label: "Total refunded so far" },
  { key: "invoice_url", label: "Online invoice link" },
  { key: "order_note", label: "Order note" },
  { key: "enquiry_products", label: "Enquiry items" },
  { key: "enquiry_message_block", label: "Enquiry message" },
  { key: "quote_block", label: "Your quote reply" },
  { key: "cart_product_names", label: "Cart product names" },
  { key: "cart_items_table", label: "Cart table (items + total)" },
  { key: "low_stock_notice", label: "Low stock alert (only when low)" },
  { key: "cart_total", label: "Cart total" },
  { key: "resume_cart_url", label: "Resume cart link" },
  { key: "low_stock_table", label: "Low stock table" },
  { key: "low_stock_names", label: "Low stock product names" },
  { key: "review_reminder_days", label: "Days since delivery (reminder)" },
];

const HTML_ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => HTML_ESCAPES[c] ?? c);
}

/** The saved-or-default template for every key. */
export function defaultEmailTemplates(): Record<EmailTemplateKey, EmailTemplate> {
  return Object.fromEntries(
    EMAIL_TEMPLATE_DEFS.map((d) => [d.key, { enabled: true, subject: d.subject, text: d.text }]),
  ) as Record<EmailTemplateKey, EmailTemplate>;
}

/** The storefront origin, for links inside emails (server: env, browser: current origin). */
export function emailOrigin(): string {
  if (typeof window !== "undefined" && window.location?.origin) return window.location.origin;
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  const vercel = process.env.NEXT_PUBLIC_VERCEL_URL?.trim();
  return vercel ? `https://${vercel}` : "https://magnaecobites.in";
}

/** Store-wide variables every template can use. */
export function storeVars(settings: Pick<Settings, "store">): Record<string, string> {
  const origin = emailOrigin();
  return {
    store_name: settings.store.name || "Magna Eco Bites",
    store_tagline: "Sourced & packed in Chennai",
    store_email: settings.store.email,
    store_phone: settings.store.phone,
    store_address: settings.store.address,
    store_url: origin,
    shop_url: `${origin}/shop`,
    account_url: `${origin}/account`,
    review_url: `${origin}/reviews`,
    admin_url: `${origin}/admin/orders`,
  };
}

/**
 * Replaces `{{var}}` (HTML-escaped) and `{{{var}}}` (raw) in a template string.
 * `escape: false` is used for subject lines, where entities would show up literally.
 */
export function renderTemplate(text: string, vars: Record<string, string>, escape = true): string {
  if (!text) return "";
  return text.replace(
    /\{\{\{\s*([\w.]+)\s*\}\}\}|\{\{\s*([\w.]+)\s*\}\}/g,
    (_match, raw: string | undefined, named: string | undefined) => {
      if (raw !== undefined) return vars[raw] ?? "";
      const value = vars[named ?? ""] ?? "";
      return escape ? escapeHtml(value) : value;
    },
  );
}

/**
 * Wraps a message body in the shared store layout — the same professional frame for every email:
 * store header, the message, then the store's address in the footer. One plain string (no React email
 * library, no extra dependency).
 */
export function emailDocument(settings: Pick<Settings, "store" | "invoice">, innerHtml: string): string {
  const store = settings.store;
  const name = escapeHtml(store.name || "Magna Eco Bites");
  const footer = escapeHtml(
    settings.invoice.footer?.trim() ||
      [store.name, store.address, store.phone, store.email].filter(Boolean).join(" · "),
  );
  return `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
body{margin:0;padding:0;background:#f2efe7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#3b4038}
.meb-wrap{max-width:600px;margin:0 auto;padding:24px 12px}
.meb-card{background:#fff;border:1px solid #e3ddcf;border-radius:14px;overflow:hidden}
.meb-head{background:#1b3d2a;color:#f6f1e5;padding:22px 24px}
.meb-head h1{margin:0;font-size:19px;letter-spacing:.3px;font-family:Georgia,serif}
.meb-head p{margin:5px 0 0;font-size:11px;letter-spacing:1.6px;text-transform:uppercase;opacity:.75}
.meb-body{padding:24px}
.meb-p{margin:0 0 12px;font-size:15px;line-height:1.65;color:#3b4038}
.meb-h{font-family:Georgia,serif;font-size:17px;line-height:1.3;margin:26px 0 10px;color:#1b3d2a}
.meb-btn{display:inline-block;background:#1b3d2a;color:#f6f1e5 !important;padding:11px 20px;border-radius:999px;text-decoration:none;font-weight:600;font-size:14px}
.meb-muted{color:#7a8074;font-size:13px;line-height:1.6;margin:0 0 12px}
.meb-foot{padding:16px 24px;color:#8a8f83;font-size:12px;line-height:1.6;border-top:1px solid #eee7d8;background:#fbf9f3}
.meb-table{width:100%;border-collapse:collapse;font-size:14px;margin:8px 0 4px}
.meb-table th{text-align:left;font-size:11px;letter-spacing:.6px;text-transform:uppercase;color:#8a8f83;padding:0 0 8px;border-bottom:1px solid #e8e2d3;font-weight:600}
.meb-table td{padding:9px 0;border-bottom:1px solid #f1ece0;vertical-align:top}
.meb-table .num{text-align:right;white-space:nowrap}
.meb-totalrow td{border-bottom:none;font-weight:700;color:#1b3d2a;font-size:15px}
</style></head>
<body><div class="meb-wrap"><div class="meb-card">
<div class="meb-head"><h1>${name}</h1><p>${escapeHtml("Sourced & packed in Chennai")}</p></div>
<div class="meb-body">${innerHtml}</div>
<div class="meb-foot">${footer}</div>
</div>
<p style="text-align:center;color:#9aa093;font-size:11px;margin:14px 0 0">You are receiving this email because you ordered from ${name}.</p>
</div></body></html>`;
}

/**
 * Variables that already hold ready-made HTML (built by `lib/server/email.ts`), and how they slot into
 * the typed message: `block` sits on its own line (tables, quoted replies), `inline` continues the
 * sentence (an address with line breaks, a tracking link).
 */
const HTML_VAR_MODE: Record<string, "block" | "inline"> = {
  items_table: "block",
  cart_items_table: "block",
  low_stock_table: "block",
  low_stock_notice: "block",
  order_note: "block",
  enquiry_message_block: "block",
  quote_block: "block",
  refund_reason_block: "block",
  delivery_address: "inline",
  tracking_line: "inline",
};

const VARIABLE_RE = /\{\{\{\s*([\w.]+)\s*\}\}\}|\{\{\s*([\w.]+)\s*\}\}/g;

/** Marks where raw (already safe) HTML goes inside an escaped paragraph. NUL can't be typed. */
const RAW_SLOT = /\u0000(\d+)\u0000/g;

/** Turns web addresses in already-escaped text into clickable links. */
function linkify(escaped: string): string {
  return escaped.replace(/https?:\/\/[^\s<&]+/g, (url) => {
    // Keep a trailing full stop / comma outside the link.
    const trimmed = url.replace(/[.,;:!?)\]]+$/, "");
    if (trimmed.length < 12) return url;
    return `<a href="${trimmed}" style="color:#1b3d2a;font-weight:600">${trimmed}</a>${url.slice(trimmed.length)}`;
  });
}

/**
 * Turns the message the admin typed into email-ready HTML:
 *   - a blank line starts a new paragraph, a single line break stays a line break;
 *   - everything typed is escaped, so a "<" or "&" in the copy is harmless;
 *   - `{{name}}` is filled in (escaped), HTML-valued `{{name}}`s are dropped in as-is;
 *   - web addresses become links.
 * The result is placed inside the shared store layout by `emailDocument`.
 */
export function textToHtml(source: string, vars: Record<string, string>): string {
  if (!source.trim()) return "";
  const parts: string[] = [];
  const raw: string[] = [];
  let buffer = "";
  let cursor = 0;

  /** Escaped text → paragraphs, restoring the raw HTML snippets slotted into it. */
  const flush = () => {
    const text = buffer.replace(/\r\n?/g, "\n");
    buffer = "";
    for (const chunk of text.split(/\n{2,}/)) {
      const paragraph = chunk.trim();
      if (!paragraph) continue;
      const html = linkify(paragraph).replace(/\n/g, "<br>").replace(RAW_SLOT, (_m, i: string) => raw[Number(i)] ?? "");
      parts.push(`<p class="meb-p">${html}</p>`);
    }
  };

  for (const match of source.matchAll(VARIABLE_RE)) {
    const at = match.index ?? 0;
    buffer += escapeHtml(source.slice(cursor, at));
    cursor = at + match[0].length;
    const triple = match[1] !== undefined;
    const value = vars[(triple ? match[1] : match[2]) ?? ""] ?? "";
    if (!value) continue;
    const mode = HTML_VAR_MODE[(triple ? match[1] : match[2]) ?? ""] ?? (triple ? "inline" : "text");
    if (mode === "block") {
      flush();
      parts.push(value.trim());
    } else if (mode === "inline") {
      buffer += `\u0000${raw.push(value.trim()) - 1}\u0000`;
    } else {
      buffer += escapeHtml(value);
    }
  }
  buffer += escapeHtml(source.slice(cursor));
  flush();
  return parts.join("\n");
}

/**
 * Plain text out of a body saved by an older version of the panel (which stored HTML). Keeps the
 * `{{variables}}` intact and drops the markup, so an edited template survives the switch to the
 * plain-text editor instead of being thrown away.
 */
export function htmlToText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<li[^>]*>/gi, "\n• ")
    .replace(/<\/(p|div|h[1-6]|li|tr|table|blockquote)>/gi, "\n\n")
    .replace(/<\/(td|th)>/gi, "  ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Renders one email: the saved (or default) template for `key`, filled with `vars`, wrapped in the
 * store layout. Returns the subject and the complete HTML body.
 */
export function buildEmail(
  settings: Pick<Settings, "store" | "invoice" | "email">,
  key: EmailTemplateKey,
  vars: Record<string, string>,
): { subject: string; html: string } {
  const template = settings.email.templates[key] ?? defaultEmailTemplates()[key];
  const all = { ...storeVars(settings), ...vars };
  const subject = renderTemplate(template.subject, all, false).replace(/\s+/g, " ").trim();
  const fallbackSubject = renderTemplate(EMAIL_TEMPLATE_BY_KEY[key].subject, all, false).replace(/\s+/g, " ").trim();
  // `text` is what the admin typed. A body still holding only legacy HTML is rendered as typed HTML.
  const body = template.text?.trim()
    ? textToHtml(template.text, all)
    : template.html?.trim()
      ? renderTemplate(template.html, all)
      : textToHtml(EMAIL_TEMPLATE_BY_KEY[key].text, all);
  return { subject: subject || fallbackSubject, html: emailDocument(settings, body) };
}
