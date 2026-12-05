import "server-only";
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { EmailTemplateKey, Settings } from "@/lib/admin/types";
import { LOW_STOCK } from "@/lib/admin/logic";
import { availableStock } from "@/lib/stock";
import {
  lowStockVars,
  orderTotals,
  orderVars,
  refundVars,
  sendOrderEmail,
  sendTemplateToMany,
  type EmailOrder,
} from "./email";
import { mergeSettings } from "./model";
import { serviceClient, serviceConfigured } from "./supabase";

/**
 * Notification code always runs with the service key: the admin's own token could read the orders it
 * just changed, but the Razorpay webhook has no session at all and `email_log` is service-only.
 */
function mailClient(fallback?: SupabaseClient): SupabaseClient {
  if (serviceConfigured) return serviceClient();
  if (fallback) return fallback;
  throw new Error("SUPABASE_SERVICE_ROLE_KEY is not configured");
}

/** Everything an order email can show — newest columns first, older ones dropped by `EMAIL_ORDER_COLUMNS`. */
const EMAIL_ORDER_BASE =
  "number, placed_at, email, ship_name, ship_phone, address, method, payment_id, shipping, order_items(name, pack_size, qty, price)";
const EMAIL_ORDER_COLUMNS = [
  `${EMAIL_ORDER_BASE}, note, status, source, transporter, tracking_number, tracking_url, cancel_reason, discount, delivery_charge, show_delivery_charge, amount_paid, payment_mode, payment_status, payment_refunded, channel, business_name, gst_number, ship_city, ship_state, ship_pincode, ship_country`,
  // Before the country / channel / delivery-charge migrations.
  `${EMAIL_ORDER_BASE}, note, status, source, transporter, tracking_number, tracking_url, cancel_reason, discount, amount_paid, payment_mode, payment_status, payment_refunded, business_name, gst_number, ship_city, ship_state, ship_pincode`,
  // Before the note / dispatch / cancellation columns.
  EMAIL_ORDER_BASE,
];
const MISSING_COLUMN = ["42703", "PGRST204"];
const STOCK_COLUMNS = "order_items(product_id, products(name, pack_size, pack_sizes, stock, pack_stock, visible, channel))";
const STOCK_COLUMNS_NO_CHANNEL = "order_items(product_id, products(name, pack_size, pack_sizes, stock, pack_stock, visible))";
/** Same query before the channel migration is applied (PostgREST errors on an unknown column). */
const STOCK_COLUMNS_LEGACY = "order_items(product_id, products(name, pack_size, stock, visible))";

/** Order lines plus their product's stock; newer product fields are dropped until migrations add them. */
async function stockForOrder(client: SupabaseClient, orderNumber: number) {
  const first = await client.from("orders").select(STOCK_COLUMNS).eq("number", orderNumber).maybeSingle();
  if (!first.error || (first.error.code !== "42703" && first.error.code !== "PGRST204")) return first.data;
  const withoutChannel = await client.from("orders").select(STOCK_COLUMNS_NO_CHANNEL).eq("number", orderNumber).maybeSingle();
  if (!withoutChannel.error || !["42703", "PGRST204"].includes(withoutChannel.error.code ?? "")) return withoutChannel.data;
  const legacy = await client.from("orders").select(STOCK_COLUMNS_LEGACY).eq("number", orderNumber).maybeSingle();
  return legacy.data;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export function toEmailOrder(r: any): EmailOrder {
  return {
    number: Number(r.number),
    placedAt: r.placed_at,
    email: r.email ?? "",
    shipName: r.ship_name || "there",
    shipPhone: r.ship_phone ?? "",
    address: r.address ?? "",
    city: r.ship_city ?? "",
    state: r.ship_state ?? "",
    pincode: r.ship_pincode ?? "",
    country: r.ship_country ?? "",
    method: r.method ?? "",
    paymentId: r.payment_id ?? "",
    paymentMode: r.payment_mode ?? "",
    paymentStatus: r.payment_status ?? "",
    refunded: r.payment_refunded ?? 0,
    amountPaid: r.amount_paid ?? 0,
    shipping: r.shipping ?? 0,
    discount: r.discount ?? 0,
    deliveryCharge: r.delivery_charge ?? 0,
    showDeliveryCharge: Boolean(r.show_delivery_charge),
    channel: r.channel ?? "",
    businessName: r.business_name ?? "",
    gstNumber: r.gst_number ?? "",
    items: (r.order_items ?? []).map((i: any) => ({ name: i.name, packSize: i.pack_size ?? "", qty: i.qty, price: i.price })),
    note: r.note ?? "",
    status: r.status ?? "",
    source: r.source ?? "",
    transporter: r.transporter ?? "",
    trackingNumber: r.tracking_number ?? "",
    trackingUrl: r.tracking_url ?? "",
    cancelReason: r.cancel_reason ?? "",
  };
}

/** One order with everything the emails need, or `null` when it no longer exists. */
export async function loadEmailOrder(client: SupabaseClient, orderNumber: number): Promise<EmailOrder | null> {
  for (const columns of EMAIL_ORDER_COLUMNS) {
    const res = await client.from("orders").select(columns).eq("number", orderNumber).maybeSingle();
    if (!res.error) return res.data ? toEmailOrder(res.data) : null;
    // Anything other than "this database is older than the code" means the order really isn't there.
    if (!MISSING_COLUMN.includes(res.error.code ?? "")) return null;
  }
  return null;
}

/** Several orders at once (bulk Packed / Dispatched / Delivered), skipping any that vanished. */
export async function loadEmailOrders(client: SupabaseClient, numbers: number[]): Promise<EmailOrder[]> {
  if (!numbers.length) return [];
  for (const columns of EMAIL_ORDER_COLUMNS) {
    const res = await client.from("orders").select(columns).in("number", numbers);
    if (!res.error) return (res.data ?? []).map(toEmailOrder);
    if (!MISSING_COLUMN.includes(res.error.code ?? "")) return [];
  }
  return [];
}

/**
 * Everything the customer can see in an order, flattened. Used to decide whether an edit actually
 * changed anything before sending the "Order updated" email, and to de-duplicate that email per
 * distinct version of the order (so a double-clicked save can't send twice).
 */
export function orderFingerprint(order: EmailOrder | null): string {
  if (!order) return "";
  const t = orderTotals(order);
  return [
    order.email,
    order.shipName,
    order.shipPhone,
    order.address,
    order.city ?? "",
    order.state ?? "",
    order.pincode ?? "",
    order.country ?? "",
    order.note ?? "",
    order.shipping,
    order.discount ?? 0,
    order.deliveryCharge ?? 0,
    order.showDeliveryCharge ? 1 : 0,
    t.total,
    order.items.map((i) => `${i.name}|${i.packSize}|${i.qty}|${i.price}`).join(";"),
  ].join("~");
}

/** The store's own inbox plus the owner's address — where the "store alert" emails go. */
export async function storeRecipients(client: SupabaseClient, settings: Settings): Promise<string[]> {
  const { data: owner } = await client.from("admin_members").select("email").eq("role", "owner").maybeSingle();
  return Array.from(
    new Set([settings.store.email, owner?.email].filter((e): e is string => !!e).map((e) => e.toLowerCase())),
  );
}

export async function loadSettings(client: SupabaseClient): Promise<Settings> {
  const { data } = await client.from("app_settings").select("data").eq("id", 1).maybeSingle();
  return mergeSettings(data?.data);
}

/**
 * Customer confirmation + store alert for a newly paid order, plus a low-stock warning when the
 * purchase left products at or below LOW_STOCK units (stock itself is already lowered by
 * finalize_checkout). Failures are logged, never thrown — `email_log` keeps a retried webhook from
 * sending the same confirmation twice.
 */
export async function notifyOrderPlaced(client: SupabaseClient, orderNumber: number) {
  try {
    const db = mailClient(client);
    const settings = await loadSettings(db);
    const order = await loadEmailOrder(db, orderNumber);
    if (!order) return;
    const jobs: Promise<unknown>[] = [];
    if (settings.notifications.orderEmail && order.email) {
      jobs.push(sendOrderEmail(settings, "orderPlaced", order));
    }
    const alerts = settings.notifications.newOrder || settings.notifications.lowStock;
    const store = alerts ? await storeRecipients(db, settings) : [];
    if (settings.notifications.newOrder && store.length) {
      jobs.push(
        sendTemplateToMany(
          settings,
          { key: "adminNewOrder", to: "", name: settings.store.name, vars: orderVars(order, settings), ref: `${orderNumber}:adminNewOrder` },
          store,
        ),
      );
    }
    if (settings.notifications.lowStock && store.length) {
      const stockRow = await stockForOrder(db, orderNumber);
      const seen = new Set<string>();
      const low = ((stockRow?.order_items ?? []) as any[])
        .map((i) => ({ id: i.product_id as string | null, p: Array.isArray(i.products) ? i.products[0] : i.products }))
        .filter(({ id, p }) => {
          const stock = p ? availableStock({ stock: p.stock, packStock: p.pack_stock, packSizes: p.pack_sizes }) ?? 0 : Infinity;
          return id && p && p.visible && p.channel !== "export" && stock <= LOW_STOCK && !seen.has(id) && seen.add(id);
        })
        .map(({ p }) => ({
          name: p.name as string,
          packSize: (p.pack_size as string) ?? "",
          stock: availableStock({ stock: p.stock, packStock: p.pack_stock, packSizes: p.pack_sizes }) ?? 0,
        }));
      if (low.length) {
        jobs.push(
          sendTemplateToMany(
            settings,
            { key: "lowStock", to: "", name: settings.store.name, vars: lowStockVars(low, String(order.number)), ref: `${orderNumber}:lowStock` },
            store,
          ),
        );
      }
    }
    await Promise.all(jobs);
  } catch (e) {
    console.error("[notify] order emails failed", (e as Error).message);
  }
}

/**
 * The status emails: "packed", "dispatched", "delivered" and "cancelled". Each customer gets at most
 * one of each per order, so re-running a bulk action can't spam them.
 */
export async function notifyOrderStatus(
  client: SupabaseClient,
  numbers: number[],
  key: Extract<EmailTemplateKey, "packed" | "dispatched" | "delivered" | "cancelled">,
) {
  try {
    const db = mailClient(client);
    const settings = await loadSettings(db);
    if (!settings.notifications.orderEmail) return;
    const orders = (await loadEmailOrders(db, numbers)).filter((o) => o.email);
    await Promise.all(orders.map((order) => sendOrderEmail(settings, key, order)));
  } catch (e) {
    console.error(`[notify] ${key} emails failed`, (e as Error).message);
  }
}

/** Used by the Delivered bulk action, whose route already has the order numbers. */
export const notifyDelivered = (client: SupabaseClient, numbers: number[]) => notifyOrderStatus(client, numbers, "delivered");

/**
 * "Order updated" — the amended invoice. Sent from the Edit order save when a customer-visible field
 * actually changed (`beforeFingerprint` is the order as it was before the save). The reference
 * includes a hash of the new version, so saving the same amendment twice can't email twice, while a
 * later edit does send a fresh copy.
 */
export async function notifyOrderUpdated(client: SupabaseClient, orderNumber: number, beforeFingerprint: string) {
  try {
    const db = mailClient(client);
    const settings = await loadSettings(db);
    if (!settings.notifications.orderEmail) return;
    const order = await loadEmailOrder(db, orderNumber);
    if (!order?.email) return;
    const after = orderFingerprint(order);
    if (!after || after === beforeFingerprint) return;
    const version = createHash("sha1").update(after).digest("hex").slice(0, 10);
    await sendOrderEmail(settings, "orderUpdated", order, { ref: `${order.number}:orderUpdated:${version}` });
  } catch (e) {
    console.error("[notify] order updated email failed", (e as Error).message);
  }
}

/**
 * "Refund processed". One email per refunded total, so re-clicking a refund can't send twice; a
 * second, later refund is a new event and does email the customer again.
 */
export async function notifyOrderRefunded(
  client: SupabaseClient,
  input: { number: number; amount: number; reason: string; refundedTotal: number },
) {
  try {
    const db = mailClient(client);
    const settings = await loadSettings(db);
    if (!settings.notifications.orderEmail) return;
    const order = await loadEmailOrder(db, input.number);
    if (!order?.email) return;
    await sendOrderEmail(settings, "refunded", order, {
      ref: `${order.number}:refunded:${input.refundedTotal}`,
      vars: refundVars(order, input.amount, input.reason, input.refundedTotal),
    });
  } catch (e) {
    console.error("[notify] refund email failed", (e as Error).message);
  }
}


/**
 * Review reminder for orders delivered `settings.email.reviewReminderDays` days ago. A daily cron
 * covers every order exactly once because the window is one day wide and `email_log` suppresses a
 * second reminder for the same order.
 */
export async function notifyReviewReminders(client: SupabaseClient, limit = 40) {
  try {
    const db = mailClient(client);
    const settings = await loadSettings(db);
    if (!settings.notifications.reviewReminder) return { sent: 0, switchedOff: true };
    const days = Math.max(1, Math.min(60, settings.email.reviewReminderDays));
    const day = 86_400_000;
    const newest = new Date(Date.now() - days * day).toISOString();
    const oldest = new Date(Date.now() - (days + 1) * day).toISOString();
    const { data } = await db
      .from("orders")
      .select("number")
      .eq("status", "Delivered")
      .lte("delivered_at", newest)
      .gte("delivered_at", oldest)
      .order("delivered_at", { ascending: true })
      .limit(limit);
    const numbers = (data ?? []).map((r) => Number(r.number));
    if (!numbers.length) return { sent: 0 };
    const orders = (await loadEmailOrders(db, numbers)).filter((o) => o.email);
    let sent = 0;
    for (const order of orders) {
      const result = await sendOrderEmail(settings, "reviewReminder", order, {
        ref: `${order.number}:reviewReminder`,
        vars: { review_reminder_days: String(days) },
      });
      if (result.ok && !result.skipped) sent += 1;
    }
    return { sent, considered: orders.length };
  } catch (e) {
    console.error("[notify] review reminders failed", (e as Error).message);
    return { sent: 0, error: (e as Error).message };
  }
}

