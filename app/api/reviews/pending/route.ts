import { dbError, handle, json } from "@/lib/server/http";
import { requireUser } from "@/lib/server/guard";
import { loadSettings } from "@/lib/server/orders";
import { pendingReviewItems, type DeliveredOrderRow, type ReviewKeyRow } from "@/lib/server/pendingReviews";
import { serviceClient, serviceConfigured } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Codes that mean the reviews / product_id columns aren't there yet — then nobody has reviewed anything. */
const REVIEWS_MISSING = ["PGRST205", "PGRST200", "42P01", "42703", "PGRST204"];

/**
 * The signed-in customer's delivered products they haven't rated yet — the "Rate the products you
 * bought" list on the home page and the count behind My orders.
 *
 * Read with the customer's own session, so row-level security (orders_own_read, reviews_own_read)
 * limits everything to their own delivered orders. A product bought in two orders appears twice,
 * because a review is one per product per order (reviews_order_product_key).
 */
export const GET = handle(async (req) => {
  const { client } = await requireUser(req);
  const { data, error } = await client
    .from("orders")
    .select("number, delivered_at, order_items(product_id, name, pack_size)")
    .eq("status", "Delivered")
    .order("number", { ascending: false })
    .limit(50);
  if (error) throw dbError(error);

  const orders = (data ?? []) as unknown as DeliveredOrderRow[];
  const numbers = orders.map((o) => Number(o.number));

  // Which products (per order) already have a review.
  let reviews: ReviewKeyRow[] = [];
  if (numbers.length) {
    const { data: rows, error: reviewError } = await client
      .from("reviews")
      .select("order_number, product_id")
      .in("order_number", numbers);
    if (reviewError) {
      if (!REVIEWS_MISSING.includes(reviewError.code ?? "")) throw dbError(reviewError);
    } else {
      reviews = (rows ?? []) as unknown as ReviewKeyRow[];
    }
  }

  // Order numbers follow the store's invoice format (Settings is admin-only, so read it on the server).
  const format = serviceConfigured ? (await loadSettings(serviceClient())).invoice.numberFormat : "MEB-0000";
  return json({ items: pendingReviewItems(orders, reviews, format) });
});
