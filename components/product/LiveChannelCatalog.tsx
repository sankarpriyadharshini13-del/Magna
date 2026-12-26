"use client";

import { useMemo } from "react";
import ProductCategorySections from "@/components/product/ProductCategorySections";
import { ArrowIcon } from "@/components/ui/Icons";
import { useProducts } from "@/context/ProductsContext";
import { productPages } from "@/lib/channels";
import type { ProductPage } from "@/types";

export default function LiveChannelCatalog({
  page,
  emptyMessage,
  ctaLabel,
}: {
  page: Extract<ProductPage, "distributors" | "export">;
  emptyMessage: string;
  ctaLabel: string;
}) {
  const { products } = useProducts();
  const items = useMemo(
    () => products.filter((p) => productPages(p).includes(page)),
    [products, page],
  );

  if (items.length === 0) {
    return (
      <p className="mt-8 rounded-[1.5rem] bg-sand/60 p-8 text-center text-ink/65">
        {emptyMessage}
      </p>
    );
  }

  return (
    <>
      <ProductCategorySections products={items} page={page} groupByCategory={false} />
      <div className="mt-10 flex justify-center">
        <a href="#enquire" className="btn-primary">
          {ctaLabel}
          <ArrowIcon width={16} height={16} />
        </a>
      </div>
    </>
  );
}
