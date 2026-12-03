/**
 * The product a review is about, as the customer knew it.
 *
 * `reviews.product_name` is filled by the database when the review is saved and never changes, so
 * renaming or deleting the product later can't rewrite an old review. Only reviews saved before that
 * column existed fall back to the joined catalogue name, and finally to a neutral label.
 */
export const REMOVED_PRODUCT_LABEL = "Removed product";

export interface ReviewProductRow {
  /** Frozen name stored on the review itself (empty on rows from before the column existed). */
  product_name?: string | null;
  /** Current catalogue name joined from products(name); null once the product is deleted. */
  products?: { name?: string | null } | null;
}

export function reviewProductName(row: ReviewProductRow): string {
  const frozen = (row.product_name ?? "").trim();
  if (frozen) return frozen;
  const current = (row.products?.name ?? "").trim();
  return current || REMOVED_PRODUCT_LABEL;
}
