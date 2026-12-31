import type { Product, ProductPage } from "@/types";

type ProductLike = Pick<Product, "channel" | "channels">;

/**
 * Pages a product is shown on. Products saved before the per-page switches only have `channel`:
 * ecommerce products fed the shop + distributor page, export products fed /export.
 */
export function productPages(product: ProductLike): ProductPage[] {
  if (Array.isArray(product.channels)) return product.channels;
  return product.channel === "export" ? ["export"] : ["ecommerce", "distributors"];
}

/** True when the product can be bought online (shop, cart, search). */
export const sellsOnline = (product: ProductLike) => productPages(product).includes("ecommerce");

/** Where a product card, or a search result, sends the visitor. Distribution and export items open the enquiry view. */
export function productHref(slug: string, page?: ProductPage): string {
  if (page === "distributors") return `/products/${slug}?channel=distributors`;
  if (page === "export") return `/products/${slug}?channel=export`;
  return `/products/${slug}`;
}

/**
 * What the header search looks through: the catalogue of the page the visitor is on, so the box on
 * /export offers export products and the box on /distributors offers distributor products.
 * `all` = every page (about, account, a product page), where there is no page catalogue to narrow to.
 */
export type SearchScope = ProductPage | "all";

/**
 * The search scope for a pathname. The home page lists the same range as /shop, so both search that
 * range; /distributors and /export search their own ranges. Paths are compared without a trailing
 * slash, and the segment must match exactly so /export-guide would not be mistaken for /export.
 */
export function searchScopeForPath(pathname: string | null | undefined): SearchScope {
  const segment = (pathname ?? "/").split("?")[0].split("#")[0].replace(/\/+$/, "").split("/")[1] ?? "";
  if (segment === "") return "ecommerce"; // the home page
  if (segment === "shop") return "ecommerce";
  if (segment === "distributors") return "distributors";
  if (segment === "export") return "export";
  return "all";
}

/** True when this product is one of the products the page lists. */
export function inSearchScope(product: ProductLike, scope: SearchScope): boolean {
  return scope === "all" || productPages(product).includes(scope);
}
