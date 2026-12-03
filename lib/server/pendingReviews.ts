import { orderLabel } from "@/lib/admin/format";

/** One delivered product the customer hasn't rated yet (one review per product per order). */
export interface PendingReviewItem {
  orderNumber: number;
  orderLabel: string;
  productId: string;
  name: string;
  packSize: string;
  deliveredAt: string | null;
}

/** The columns the customer's session can read from their own delivered orders. */
export interface DeliveredOrderRow {
  number: number | string;
  delivered_at?: string | null;
  order_items?: { product_id?: string | null; name?: string; pack_size?: string | null }[] | null;
}

/** order_number + product_id of a review the customer already left. */
export interface ReviewKeyRow {
  order_number: number | string;
  product_id?: string | null;
}

/**
 * Turns the customer's delivered orders and the reviews they already left into the
 * "rate these products" list shown on the home page and counted on My orders.
 *
 * Kept pure (no database, no session) so the filtering can be tested on its own: the route does
 * the RLS-protected reading and hands the rows in.
 */
export function pendingReviewItems(
  orders: DeliveredOrderRow[],
  reviews: ReviewKeyRow[],
  numberFormat: string,
): PendingReviewItem[] {
  const reviewed = new Set(reviews.map((r) => `${Number(r.order_number)}:${r.product_id ?? ""}`));
  const seen = new Set<string>();
  const items: PendingReviewItem[] = [];
  for (const o of orders) {
    const orderNumber = Number(o.number);
    for (const i of o.order_items ?? []) {
      const productId = i.product_id;
      if (!productId) continue;
      const key = `${orderNumber}:${productId}`;
      if (seen.has(key) || reviewed.has(key)) continue;
      seen.add(key);
      items.push({
        orderNumber,
        orderLabel: orderLabel(orderNumber, numberFormat),
        productId,
        name: i.name ?? productId,
        packSize: i.pack_size ?? "",
        deliveredAt: o.delivered_at ?? null,
      });
    }
  }
  return items;
}
