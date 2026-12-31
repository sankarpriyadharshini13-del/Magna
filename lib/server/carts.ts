import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { LOW_STOCK } from "@/lib/admin/logic";
import { cartVars, sendTemplate, type CartLowStockItem, type EmailLine } from "./email";
import { loadSettings } from "./orders";

/**
 * ABANDONED CARTS.
 *
 * The cart itself lives in the browser (localStorage), so the only way to email about it is to keep a
 * copy server-side. `CartContext` posts a snapshot whenever a signed-in customer's cart changes
 * (`/api/cart/track`); a cron job then mails whoever left items behind and never checked out.
 *
 * One row per customer (`user_id` is the primary key), so the snapshot is small and the reminder can
 * only fire once per abandoned cart (`reminded_at`).
 */

export interface CartSnapshot {
  user_id: string;
  email: string | null;
  name: string | null;
  items: EmailLine[];
  subtotal: number;
  updated_at: string;
  reminded_at: string | null;
}

/** Stores (or clears) the signed-in customer's cart. Fail-soft: tracking must never break the shop. */
export async function saveCartSnapshot(client: SupabaseClient, userId: string, email: string, name: string, items: EmailLine[]) {
  try {
    if (!items.length) {
      await client.from("cart_snapshots").delete().eq("user_id", userId);
      return;
    }
    const subtotal = items.reduce((sum, i) => sum + i.price * i.qty, 0);
    await client
      .from("cart_snapshots")
      .upsert(
        {
          user_id: userId,
          email: email.toLowerCase(),
          name,
          items,
          subtotal,
          updated_at: new Date().toISOString(),
          // A changed cart is a fresh abandonment: allow a future reminder again.
          reminded_at: null,
        },
        { onConflict: "user_id" },
      );
  } catch (e) {
    console.warn("[cart] snapshot failed", (e as Error).message);
  }
}

/**
 * Emails every cart that has been sitting untouched for `settings.email.abandonedCartHours` hours.
 * Returns how many reminders went out; already-reminded carts are skipped, and an order placed in the
 * meantime simply removed the snapshot.
 */
export async function notifyAbandonedCarts(client: SupabaseClient, limit = 25) {
  try {
    const settings = await loadSettings(client);
    if (!settings.notifications.abandonedCart) return { sent: 0, switchedOff: true };
    const hours = Math.max(1, Math.min(72, settings.email.abandonedCartHours));
    const cutoff = new Date(Date.now() - hours * 3_600_000).toISOString();
    const { data, error } = await client
      .from("cart_snapshots")
      .select("user_id,email,name,items,subtotal,updated_at,reminded_at")
      .is("reminded_at", null)
      .lte("updated_at", cutoff)
      .order("updated_at", { ascending: true })
      .limit(limit);
    // A missing migration just means nothing to do.
    if (error) return { sent: 0, skipped: true, error: error.message };
    const carts = (data ?? []) as CartSnapshot[];
    // Fetch live stock once for every product appearing in these abandoned carts.
    const productNames = Array.from(
      new Set(carts.flatMap((cart) => (Array.isArray(cart.items) ? cart.items.map((i) => i.name.trim()).filter(Boolean) : []))),
    );
    const stockByName = new Map<string, { stock: number; packStock: Record<string, number> }>();
    if (productNames.length) {
      const { data: prodRows } = await client
        .from("products")
        .select("name,stock,pack_stock")
        .in("name", productNames);
      for (const row of prodRows ?? []) {
        const key = String(row.name ?? "").trim().toLowerCase();
        if (!key) continue;
        const ps =
          row.pack_stock && typeof row.pack_stock === "object" && !Array.isArray(row.pack_stock)
            ? (row.pack_stock as Record<string, number>)
            : {};
        stockByName.set(key, { stock: Number(row.stock ?? 0), packStock: ps });
      }
    }

    let sent = 0;
    for (const cart of carts) {
      if (!cart.email) continue;
      const items = Array.isArray(cart.items) ? cart.items : [];
      if (!items.length) continue;

      const lowStockItems: CartLowStockItem[] = [];
      for (const item of items) {
        const found = stockByName.get(item.name.trim().toLowerCase());
        if (!found) continue;
        const hasPack = item.packSize && Object.prototype.hasOwnProperty.call(found.packStock, item.packSize);
        const remaining = hasPack ? Number(found.packStock[item.packSize]) : found.stock;
        if (Number.isFinite(remaining) && remaining <= LOW_STOCK) {
          lowStockItems.push({ name: item.name, packSize: item.packSize, stock: Math.max(0, remaining) });
        }
      }

      const result = await sendTemplate(settings, {
        key: "abandonedCart",
        to: cart.email,
        name: cart.name ?? undefined,
        vars: cartVars(items, cart.name ?? "", lowStockItems),
        // One reminder per cart snapshot: the reference changes whenever the cart changes.
        ref: `${cart.user_id}:${cart.updated_at}`,
      });
      if (!result.ok && !result.skipped) continue;
      await client.from("cart_snapshots").update({ reminded_at: new Date().toISOString() }).eq("user_id", cart.user_id);
      if (result.ok && !result.skipped) sent += 1;
    }
    return { sent, considered: carts.length };
  } catch (e) {
    console.error("[cart] abandoned-cart reminders failed", (e as Error).message);
    return { sent: 0, error: (e as Error).message };
  }
}
