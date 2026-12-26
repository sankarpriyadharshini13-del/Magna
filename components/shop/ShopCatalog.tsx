"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Reveal from "@/components/home/Reveal";
import ProductCard from "@/components/product/ProductCard";
import { CheckIcon, ChevronIcon, CloseIcon, SearchIcon } from "@/components/ui/Icons";
import { useProducts } from "@/context/ProductsContext";
import { sellsOnline } from "@/lib/channels";
import { defaultPackSize, priceForPack } from "@/lib/pack";
import type { Product } from "@/types";

type SortMode = "featured" | "price-asc" | "price-desc" | "name-asc";

const SORT_OPTIONS: { value: SortMode; label: string }[] = [
  { value: "featured", label: "Sort: Featured" },
  { value: "price-asc", label: "Price: Low to High" },
  { value: "price-desc", label: "Price: High to Low" },
  { value: "name-asc", label: "Name: A to Z" },
];

const productPrice = (product: Product): number => {
  const size = defaultPackSize(product);
  return priceForPack(product, size).price ?? Number.MAX_SAFE_INTEGER;
};

export default function ShopCatalog({ products: initialProducts }: { products: Product[] }) {
  const { products: contextProducts } = useProducts();
  const products = useMemo(
    () => (contextProducts.length || initialProducts.length === 0 ? contextProducts.filter(sellsOnline) : initialProducts),
    [contextProducts, initialProducts],
  );
  const [query, setQuery] = useState("");
  const [activeTag, setActiveTag] = useState("All");
  const [sort, setSort] = useState<SortMode>("featured");
  const [sortOpen, setSortOpen] = useState(false);
  const sortRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!sortOpen) return;
    const onDown = (e: MouseEvent) => {
      if (sortRef.current && !sortRef.current.contains(e.target as Node)) setSortOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSortOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [sortOpen]);

  const activeSortLabel = SORT_OPTIONS.find((o) => o.value === sort)?.label ?? "Sort: Featured";

  const tags = useMemo(() => {
    const seen = new Map<string, number>();
    for (const p of products) {
      const tag = p.tag?.trim();
      if (!tag) continue;
      seen.set(tag, (seen.get(tag) ?? 0) + 1);
    }
    return Array.from(seen.entries());
  }, [products]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = products.filter((p) => {
      if (activeTag !== "All" && (p.tag?.trim() ?? "") !== activeTag) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.tag ?? "").toLowerCase().includes(q) ||
        (p.description ?? "").toLowerCase().includes(q)
      );
    });

    if (sort === "featured") return list;
    return [...list].sort((a, b) => {
      if (sort === "price-asc") return productPrice(a) - productPrice(b);
      if (sort === "price-desc") return productPrice(b) - productPrice(a);
      return a.name.localeCompare(b.name);
    });
  }, [products, query, activeTag, sort]);

  const offers = useMemo(
    () => filtered.filter((p) => (p.offerItems?.length ?? 0) > 0),
    [filtered],
  );
  const individualProducts = useMemo(
    () => filtered.filter((p) => (p.offerItems?.length ?? 0) === 0),
    [filtered],
  );

  const hasFilters = query.trim().length > 0 || activeTag !== "All" || sort !== "featured";

  return (
    <div className="space-y-12">
      {/* Filter & sort bar */}
      <div className="rounded-[1.75rem] border border-forest/10 bg-white/85 p-4 shadow-soft backdrop-blur sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          {/* Search */}
          <div className="relative w-full lg:max-w-sm">
            <SearchIcon
              width={17}
              height={17}
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-forest/45"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search products…"
              aria-label="Search shop products"
              className="focus-ring w-full rounded-full border border-forest/15 bg-cream/60 py-2.5 pl-11 pr-10 text-sm text-ink placeholder:text-ink/40 transition-colors focus:border-leaf focus:bg-white"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="focus-ring absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-ink/45 transition-colors hover:bg-sand hover:text-forest"
              >
                <CloseIcon width={14} height={14} />
              </button>
            )}
          </div>

          {/* Sort + count */}
          <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-ink/50">
              Showing {filtered.length} of {products.length}
            </span>
            <div ref={sortRef} className="relative">
              <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={sortOpen}
                aria-label="Sort products"
                onClick={() => setSortOpen((v) => !v)}
                className="focus-ring inline-flex min-w-[11.5rem] items-center justify-between gap-2.5 rounded-full border border-forest/15 bg-cream/60 px-4 py-2 text-xs font-semibold text-forest transition-colors hover:border-forest/35 hover:bg-white"
              >
                <span>{activeSortLabel}</span>
                <ChevronIcon
                  width={14}
                  height={14}
                  className={`text-forest/65 transition-transform duration-200 ${sortOpen ? "rotate-180" : ""}`}
                />
              </button>

              {sortOpen && (
                <ul
                  role="listbox"
                  aria-label="Sort options"
                  className="animate-pop-in absolute right-0 z-30 mt-2 w-52 overflow-hidden rounded-2xl border border-forest/10 bg-white p-1.5 shadow-lift ring-1 ring-forest/[0.04]"
                >
                  {SORT_OPTIONS.map((option) => {
                    const selected = option.value === sort;
                    return (
                      <li key={option.value} role="option" aria-selected={selected}>
                        <button
                          type="button"
                          onClick={() => {
                            setSort(option.value);
                            setSortOpen(false);
                          }}
                          className={`focus-ring flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-semibold transition-colors ${
                            selected
                              ? "bg-forest text-cream"
                              : "text-forest hover:bg-sand/70"
                          }`}
                        >
                          <span>{option.label}</span>
                          {selected && <CheckIcon width={14} height={14} />}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>

        {/* Tag pills */}
        {tags.length > 0 && (
          <div
            role="tablist"
            aria-label="Filter products by category tag"
            className="no-scrollbar mt-4 flex gap-2 overflow-x-auto border-t border-forest/[0.07] pt-4 sm:flex-wrap"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTag === "All"}
              onClick={() => setActiveTag("All")}
              className={`focus-ring shrink-0 rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors sm:text-sm ${
                activeTag === "All"
                  ? "border-forest bg-forest text-cream"
                  : "border-forest/15 bg-cream/50 text-forest hover:border-forest"
              }`}
            >
              All <span className={activeTag === "All" ? "text-cream/65" : "text-ink/45"}>{products.length}</span>
            </button>
            {tags.map(([tag, count]) => {
              const on = activeTag === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => setActiveTag(tag)}
                  className={`focus-ring shrink-0 rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors sm:text-sm ${
                    on
                      ? "border-forest bg-forest text-cream"
                      : "border-forest/15 bg-cream/50 text-forest hover:border-forest"
                  }`}
                >
                  {tag} <span className={on ? "text-cream/65" : "text-ink/45"}>{count}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-[2rem] border border-forest/10 bg-white/75 p-10 text-center shadow-soft">
          <p className="font-display text-xl text-forest">No products match your search</p>
          <p className="mt-2 text-sm text-ink/60">Try another keyword or clear your active filters.</p>
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setActiveTag("All");
                setSort("featured");
              }}
              className="btn-primary mt-5"
            >
              Reset filters
            </button>
          )}
        </div>
      ) : (
        <>
          {offers.length > 0 && (
            <section
              id="combos"
              aria-labelledby="starter-combo-title"
              className="rounded-[2rem] border border-forest/10 bg-sand/35 p-6 shadow-soft sm:p-8 md:p-10"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                <div className="max-w-2xl">
                  <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-leaf sm:text-xs">
                    Curated bundles
                  </p>
                  <h2 id="starter-combo-title" className="type-section-title mt-2 text-forest">
                    Starter &amp; <span className="italic text-clay">Combo Packs</span>
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-ink/65 sm:text-base">
                    Curated bundles from our range. Open a pack to see what&apos;s included and choose an available pack size.
                  </p>
                </div>
                <span className="inline-flex shrink-0 self-start rounded-full border border-forest/15 bg-white/80 px-4 py-1.5 text-xs font-semibold text-forest sm:self-end">
                  {offers.length} {offers.length === 1 ? "combo" : "combos"}
                </span>
              </div>
              <ul className="mt-7 grid gap-5 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
                {offers.map((product, index) => (
                  <li key={product.id} className="h-full">
                    <Reveal delay={Math.min(index, 5) * 60} className="h-full">
                      <ProductCard product={product} page="ecommerce" />
                    </Reveal>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {individualProducts.length > 0 && (
            <section id="all-products" aria-label="Individual products">
              <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-leaf sm:text-xs">
                    {offers.length > 0 ? "Single packs" : "Our Shop"}
                  </p>
                  <h2 className="type-section-title mt-1.5 text-forest">
                    {offers.length > 0 ? (
                      <>
                        Individual <span className="italic text-clay">products</span>
                      </>
                    ) : (
                      <>
                        Straight from us, <span className="italic text-clay">to your home</span>
                      </>
                    )}
                  </h2>
                  {offers.length === 0 && (
                    <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink/65 sm:text-base">
                      Ground and packed with care in Chennai. Pick a favourite, or try the whole range.
                    </p>
                  )}
                </div>
                <span className="text-xs font-semibold text-ink/55">
                  {individualProducts.length} {individualProducts.length === 1 ? "item" : "items"}
                </span>
              </div>
              <ul
                aria-label="Individual products"
                className="grid gap-5 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3 xl:grid-cols-4"
              >
                {individualProducts.map((product, index) => (
                  <li key={product.id} className="h-full">
                    <Reveal delay={Math.min(index, 7) * 55} className="h-full">
                      <ProductCard product={product} priority={index < 4} page="ecommerce" />
                    </Reveal>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
