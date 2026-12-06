"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useProducts } from "@/context/ProductsContext";
import { sellsOnline } from "@/lib/channels";
import type { Product } from "@/types";

/** How long each slide stays up, and crossfade duration. */
const SLIDE_MS = 5000;
/** Matches the opacity transition, so the outgoing photo is only unmounted once it's invisible. */
const FADE_MS = 750;

/** Animated product image carousel */
export default function ProductCarousel({ products }: { products: Product[] }) {
  const { products: liveProducts } = useProducts();
  const activeProducts = useMemo(() => {
    const filtered = liveProducts.filter((p) => sellsOnline(p) && (Boolean(p.image) || (p.images && p.images.length > 0)));
    return filtered.length > 0 ? filtered : products;
  }, [liveProducts, products]);

  const slides = useMemo(
    () =>
      activeProducts.map((p) => ({
        src: p.image || p.images?.[0] || "/images/hero-moringa-card.jpg",
        alt: p.imageAlt || p.name,
        name: p.name,
      })),
    [activeProducts],
  );
  const count = slides.length;
  const [index, setIndex] = useState(0);
  /** The photo that is fading out. It stays under the new one so the card is never empty mid-swap. */
  const [prevIndex, setPrevIndex] = useState<number | null>(null);
  const indexRef = useRef(index);
  indexRef.current = index;

  const goTo = useCallback(
    (to: number) => {
      if (count === 0) return;
      const next = ((to % count) + count) % count;
      if (next === indexRef.current) return;
      setPrevIndex(indexRef.current);
      setIndex(next);
    },
    [count],
  );

  // Advance on a timer, but only while the tab is actually on screen.
  useEffect(() => {
    if (count <= 1) return;
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      goTo(indexRef.current + 1);
    }, SLIDE_MS);
    return () => clearInterval(timer);
  }, [count, goTo]);

  // Drop the outgoing photo once the crossfade has finished.
  useEffect(() => {
    if (prevIndex === null) return;
    const timer = setTimeout(() => setPrevIndex(null), FADE_MS);
    return () => clearTimeout(timer);
  }, [prevIndex]);

  if (count === 0) return null;
  const current = slides[index];
  // Only the current slide and the one after it are mounted: the next photo is already decoded by the
  // time it becomes visible, and the browser never holds more than a couple of hero images at once.
  const nextIndex = count > 1 ? (index + 1) % count : null;
  const layers: number[] = [];
  for (const i of [prevIndex, index, nextIndex]) {
    if (i !== null && i < count && !layers.includes(i)) layers.push(i);
  }

  return (
    <figure className="relative mx-auto aspect-[575/720] w-full max-w-[575px] overflow-hidden rounded-[2rem] bg-forest-card shadow-lift lg:mx-0 lg:aspect-auto lg:h-full lg:rounded-[2.75rem]">
      <div className="relative h-full w-full">
        {layers.map((i) => (
          <Image
            key={`${i}-${slides[i].src}`}
            src={slides[i].src}
            alt={i === index ? slides[i].alt : ""}
            aria-hidden={i === index ? undefined : true}
            fill
            priority={i === 0}
            sizes="(min-width:1920px) 45vw, (min-width:1024px) 575px, 92vw"
            className={`object-cover transition-opacity duration-700 ease-out motion-reduce:transition-none ${
              i === index || i === prevIndex ? "opacity-100" : "opacity-0"
            }`}
            style={{ zIndex: i === index ? 2 : i === prevIndex ? 1 : 0 }}
          />
        ))}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 z-[3] h-[28%] bg-gradient-to-t from-forest-deep/75 to-transparent" />
      </div>

      <figcaption className="pointer-events-none absolute bottom-[4.5%] left-[6.5%] right-4 z-10 text-cream">
        <p className="font-display text-[1.4rem] leading-tight sm:text-[1.65rem] lg:text-[1.9rem]">Made with care <span aria-hidden="true">•</span> Packed with love</p>
        <p className="mt-1 text-[0.85rem] text-cream/70 sm:mt-1.5 sm:text-[0.95rem]">{current?.name || "Our Products"}</p>
      </figcaption>

      {/* Carousel indicators */}
      {count > 1 && (
        <div className="absolute bottom-[25%] left-1/2 z-10 flex -translate-x-1/2 gap-2">
          {slides.map((_, i) => (
            <button
              key={i}
              onClick={() => goTo(i)}
              className={`h-2 rounded-full transition-all ${
                i === index ? "w-6 bg-cream" : "w-2 bg-cream/40 hover:bg-cream/60"
              }`}
              aria-label={`Show product ${i + 1}`}
              aria-current={i === index ? "true" : undefined}
            />
          ))}
        </div>
      )}
    </figure>
  );
}

