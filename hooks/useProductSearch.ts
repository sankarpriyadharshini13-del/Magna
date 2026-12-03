import { useMemo } from "react";
import { useProducts } from "@/context/ProductsContext";
import { sellsOnline } from "@/lib/channels";
import { searchProducts } from "@/lib/searchProducts";

/**
 * Type-ahead results for the header search: the shop catalogue only (export and distributor-only items
 * are enquiry-only), best match first. The rules live in lib/searchProducts.
 */
export function useProductSearch(query: string) {
  const { products } = useProducts();
  const catalogue = useMemo(() => products.filter(sellsOnline), [products]);
  return useMemo(() => searchProducts(catalogue, query), [catalogue, query]);
}
