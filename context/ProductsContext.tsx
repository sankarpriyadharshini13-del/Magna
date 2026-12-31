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
 * The catalogue is already read on the server for every page, so back-to-back client fetches are
 * skipped; a short 3s window ensures returning from /admin or switching tabs picks up product edits
 * and visibility changes right away.
 */
const MIN_REFRESH_MS = 30_000;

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
  const prevPathname = useRef(pathname);
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  // Keep client state in sync if the server re-renders RootLayout with a newer catalogue.
  useEffect(() => {
    const next = JSON.stringify(initial);
    if (next === known.current) return;
    known.current = next;
    lastRead.current = Date.now();
    setProducts(initial);
  }, [initial]);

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

  // Re-read on client-side navigation: refresh immediately when leaving /admin, or after MIN_REFRESH_MS.
  useEffect(() => {
    const wasAdmin = prevPathname.current.startsWith("/admin");
    prevPathname.current = pathname;
    if (wasAdmin && !pathname.startsWith("/admin")) {
      void refresh();
      return;
    }
    if (Date.now() - lastRead.current >= MIN_REFRESH_MS) void refresh();
  }, [pathname, refresh]);

  // Tab focus, admin mutation events, and a slow poll keep open tabs in step with the admin panel.
  useEffect(() => {
    const onChanged = () => void refresh();
    const check = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastRead.current < MIN_REFRESH_MS) return;
      void refresh();
    };
    window.addEventListener("magna-products-changed", onChanged);
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    const timer = setInterval(check, POLL_MS);
    return () => {
      window.removeEventListener("magna-products-changed", onChanged);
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
