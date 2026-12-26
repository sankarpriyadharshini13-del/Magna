"use client";

import { useMemo } from "react";
import { useProducts } from "@/context/ProductsContext";
import { sellsOnline } from "@/lib/channels";

export default function ShopHeroCounts() {
  const { products } = useProducts();
  const shopProducts = useMemo(() => products.filter(sellsOnline), [products]);
  const comboCount = useMemo(
    () => shopProducts.filter((p) => (p.offerItems?.length ?? 0) > 0).length,
    [shopProducts],
  );

  if (shopProducts.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <a
        href="#all-products"
        className="focus-ring rounded-full border border-forest/15 bg-white/80 px-4 py-2 text-xs font-semibold text-forest shadow-sm transition-colors hover:border-forest"
      >
        {shopProducts.length} {shopProducts.length === 1 ? "Product" : "Products"}
      </a>
      {comboCount > 0 && (
        <a
          href="#combos"
          className="focus-ring rounded-full border border-honey/40 bg-honey/15 px-4 py-2 text-xs font-semibold text-forest transition-colors hover:bg-honey/25"
        >
          {comboCount} Starter {comboCount === 1 ? "Combo" : "Combos"}
        </a>
      )}
    </div>
  );
}
