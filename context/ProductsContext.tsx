"use client";

import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Product } from "@/types";

interface ProductsValue {
  products: Product[];
  getById: (id: string) => Product | undefined;
  refresh: () => Promise<void>;
}

const ProductsContext = createContext<ProductsValue | null>(null);

const POLL_MS = 120_000;
/**
 * The catalogue is already read on the server for every page, so a client-side re-read that happens
 * moments later is wasted work: it re-downloads the whole catalogue and re-renders everything that
 * shows a price or a stock badge. Read it at most once every minute (or five, while idle).
 */
const MIN_REFRESH_MS = 60_000;

/**
 * Storefront catalogue. The layout renders it from the database on the server; this provider keeps it
 * fresh on the client (route changes, tab focus and a light poll) so edits made in the admin panel show
 * up without any code change or manual reload.
 */
export function ProductsProvider({ initial, children }: { initial: Product[]; children: React.ReactNode }) {
  const [products, setProducts] = useState<Product[]>(initial);
  const inFlight = useRef(false);
  /** JSON of what the browser already knows — a fetch that changes nothing must not re-render anything. */
  const known = useRef(JSON.stringify(initial));
  /** When the catalogue was last read (the server just read it for this render). */
  const lastRead = useRef(Date.now());
  const pathname = usePathname();
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const refresh = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    lastRead.current = Date.now();
    try {
      const res = await fetch("/api/products", { cache: "no-store" });
      if (!res.ok) return;
      const body = (await res.json()) as { products?: Product[] };
      if (!Array.isArray(body.products)) return;
      const next = JSON.stringify(body.products);
      if (next === known.current) return; // identical catalogue: keep the current array and skip the render
      known.current = next;
      setProducts(body.products);
    } catch {
      /* offline — keep showing the last known catalogue */
    } finally {
      inFlight.current = false;
    }
  }, []);

  // Re-read on client-side navigation (the initial mount already has the server's catalogue), but only
  // once the copy in the browser is old enough to be worth asking for.
  useEffect(() => {
    if (Date.now() - lastRead.current >= MIN_REFRESH_MS) refresh();
  }, [pathname, refresh]);

  // Tab focus and a slow poll keep a page that stays open for hours in step with the admin panel.
  useEffect(() => {
    const check = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastRead.current < MIN_REFRESH_MS) return;
      refresh();
    };
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    const timer = setInterval(check, POLL_MS);
    return () => {
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
      clearInterval(timer);
    };
  }, [refresh]);

  const value = useMemo<ProductsValue>(
    () => ({ products, getById: (id) => byId.get(id), refresh }),
    [products, byId, refresh],
  );
  return <ProductsContext.Provider value={value}>{children}</ProductsContext.Provider>;
}

export function useProducts() {
  const ctx = useContext(ProductsContext);
  if (!ctx) throw new Error("useProducts must be used inside <ProductsProvider>");
  return ctx;
}
