import { useMemo } from "react";
import { useProducts } from "@/context/ProductsContext";
import { inSearchScope, type SearchScope } from "@/lib/channels";
import { searchProducts } from "@/lib/searchProducts";

/**
 * Type-ahead results for the header search, over the catalogue of the page the visitor is on: the shop
 * range on the home page and /shop, the distributor range on /distributors, the export range on /export.
 * The scope itself comes from `searchScopeForPath`, and the matching rules from lib/searchProducts.
 *
 * `catalogue` is everything the page lists (the empty query returns it in order) and is what the
 * placeholder hints and the "N products" line are built from.
 */
export function useProductSearch(query: string, scope: SearchScope) {
  const { products } = useProducts();
  const catalogue = useMemo(() => products.filter((p) => inSearchScope(p, scope)), [products, scope]);
  const results = useMemo(() => searchProducts(catalogue, query), [catalogue, query]);
  return { catalogue, results };
}
