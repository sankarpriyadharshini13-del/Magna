"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import Dialog from "@/components/ui/Dialog";
import { SearchIcon } from "@/components/ui/Icons";
import { useUI } from "@/context/UIContext";
import { useProductSearch } from "@/hooks/useProductSearch";
import { productHref, searchScopeForPath, type SearchScope } from "@/lib/channels";
import { searchHints } from "@/lib/searchProducts";

/** Ids let the arrow keys walk the results without leaving the search box. */
const resultId = (index: number) => `search-result-${index}`;

/** The page whose catalogue is being searched, said the way the page itself says it. */
const SCOPE_COPY: Record<SearchScope, { title: string; place: string }> = {
  ecommerce: { title: "Search the shop", place: "in the shop" },
  distributors: { title: "Search distributor products", place: "on the distributor page" },
  export: { title: "Search export products", place: "on the export page" },
  all: { title: "Search products", place: "in the catalogue" },
};

export default function SearchDialog() {
  const { panel, close } = useUI();
  const router = useRouter();
  const pathname = usePathname();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  // The search follows the page: /export offers export products, /distributors offers distributor ones.
  const scope = useMemo(() => searchScopeForPath(pathname), [pathname]);
  const { catalogue, results } = useProductSearch(query, scope);
  const open = panel === "search";

  // A new page or a new query starts unhighlighted, so Enter never opens something not on screen.
  useEffect(() => {
    setQuery("");
  }, [scope]);
  useEffect(() => {
    setActive(-1);
  }, [query, scope]);

  const handleClose = () => {
    setQuery("");
    close();
  };

  const openProduct = (index: number) => {
    const product = results[index];
    if (!product) return;
    handleClose();
    router.push(productHref(product.slug, scope === "all" ? undefined : scope));
  };

  /** ↑ ↓ highlight a product while the caret stays in the box; Enter opens the highlighted one. */
  const onInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((current) => Math.min(current + 1, results.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((current) => Math.max(current - 1, -1));
    } else if (event.key === "Enter" && active >= 0) {
      event.preventDefault();
      openProduct(active);
    }
  };

  const { title, place } = SCOPE_COPY[scope];
  const typed = query.trim();
  const total = results.length;
  const status =
    total === 0
      ? typed
        ? `No product ${place} matches “${typed}”.`
        : `No products are listed ${place} yet.`
      : typed
        ? `${total} ${total === 1 ? "product" : "products"} found ${place}`
        : `All ${total} ${total === 1 ? "product" : "products"} ${place} — type to narrow the list`;
  // Examples come from this page's own products, so a hint always returns something.
  const hints = useMemo(() => searchHints(catalogue), [catalogue]);
  const placeholder =
    hints.length > 1
      ? `Try ${hints.slice(0, -1).map((h) => `“${h}”`).join(", ")} or “${hints[hints.length - 1]}”`
      : hints.length === 1
        ? `Try “${hints[0]}”`
        : "Type a product name";

  return (
    <Dialog open={open} onClose={handleClose} variant="top" title={title} initialFocus={() => inputRef.current}>
      <form role="search" onSubmit={(e) => e.preventDefault()}>
        <label htmlFor="site-search" className="sr-only">Search the products on this page</label>
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-forest/60" />
          <input
            id="site-search"
            ref={inputRef}
            type="search"
            role="combobox"
            aria-expanded={results.length > 0}
            aria-autocomplete="list"
            aria-activedescendant={active >= 0 ? resultId(active) : undefined}
            autoComplete="off"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onInputKeyDown}
            placeholder={placeholder}
            aria-describedby="search-status"
            aria-controls="search-results"
            className="w-full rounded-full border border-leaf/20 bg-white/70 py-3.5 pl-12 pr-4 text-base text-ink outline-none placeholder:text-ink/40 focus:border-forest focus:ring-4 focus:ring-leaf/15"
          />
        </div>
      </form>
      <p id="search-status" className="mt-4 text-sm text-ink/60" role="status" aria-live="polite">
        {status}
      </p>
      {/* Names only: the price and the pack size depend on the pack chosen on the product page, so a
          price in the results would only be a guess. */}
      <ul id="search-results" role="listbox" aria-label="Products" className="mt-1 divide-y divide-leaf/10">
        {results.map((p, i) => (
          <li key={p.id} role="none">
            <Link
              id={resultId(i)}
              role="option"
              aria-selected={i === active}
              href={productHref(p.slug, scope === "all" ? undefined : scope)}
              onClick={handleClose}
              onMouseEnter={() => setActive(i)}
              className={`focus-ring block rounded-lg px-2 py-3 font-display text-lg leading-snug text-forest transition-colors ${
                i === active ? "bg-sand/70" : "hover:bg-sand/60"
              }`}
            >
              {p.name}
            </Link>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
