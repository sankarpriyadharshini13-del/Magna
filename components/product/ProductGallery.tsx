"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import type { Product } from "@/types";
import { ChevronIcon, CloseIcon, ExpandIcon } from "@/components/ui/Icons";
import ProductImage from "./ProductImage";

type Slide =
  | { type: "image"; src: string }
  | { type: "video"; src: string };

/** Shared look for the round carousel buttons shown under the photo. */
const navButton =
  "focus-ring grid h-9 w-9 shrink-0 place-items-center rounded-full border border-forest/15 bg-white text-forest shadow-soft transition hover:border-forest/30 hover:bg-cream";

/**
 * Product-page media slider. The order is exactly what the admin set in Products & Stock
 * (photo 1, photo 2, video 3 …), and images are shown whole with object-contain so nothing is cropped.
 *
 * The navigation controls sit *below* the photo instead of floating on top of it. Product artwork
 * (pack renders, benefit infographics, "how to use" panels) fills the frame edge to edge, so the
 * old overlay arrows and counter pill covered the very text customers need to read on small
 * screens. Tapping the photo opens a full-screen viewer so dense infographics stay legible.
 */
export default function ProductGallery({ product }: { product: Product }) {
  const media = product.media?.length
    ? product.media
    : [
        ...(product.images ?? []).map((url) => ({ type: "image" as const, url })),
        ...(product.video ? [{ type: "video" as const, url: product.video }] : []),
      ];
  const slides: Slide[] = media.map((item) => ({ type: item.type, src: item.url }));
  const photos = slides.filter((slide) => slide.type === "image").map((slide) => slide.src);
  const poster = photos[0] ?? product.image ?? null;
  const [active, setActive] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const current = slides[active] ?? null;
  const many = slides.length > 1;

  const go = useCallback(
    (offset: number) => {
      if (!slides.length) return;
      setActive((index) => (index + offset + slides.length) % slides.length);
    },
    [slides.length],
  );

  // Full-screen viewer: lock page scroll, close on Escape, browse with the arrow keys.
  useEffect(() => {
    if (!zoomed) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setZoomed(false);
      else if (event.key === "ArrowLeft") go(-1);
      else if (event.key === "ArrowRight") go(1);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [zoomed, go]);

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label="Product photos and videos"
      className="mx-auto w-full max-w-[30rem] lg:max-w-none"
    >
      <div className="group relative aspect-square overflow-hidden rounded-[1.75rem] bg-white shadow-lift ring-1 ring-forest/10 sm:rounded-[2rem]">
        {current?.type === "video" ? (
          <video
            key={current.src}
            src={current.src}
            poster={poster ?? undefined}
            controls
            playsInline
            preload="metadata"
            className="h-full w-full bg-black object-contain"
          >
            Your browser can&apos;t play this product video.
          </video>
        ) : (
          <button
            type="button"
            onClick={() => setZoomed(true)}
            aria-label="View photo full screen"
            className="focus-ring relative block h-full w-full cursor-zoom-in"
          >
            {current?.type === "image" ? (
              <ProductImage
                product={{ ...product, image: current.src }}
                sizes="(min-width:1024px) 45vw, 92vw"
                priority
                fit="contain"
              />
            ) : (
              <ProductImage product={product} sizes="(min-width:1024px) 45vw, 92vw" priority fit="contain" />
            )}
          </button>
        )}

        {current?.type === "video" && (
          <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-forest/90 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-cream shadow-soft">
            Video
          </span>
        )}
      </div>

      {many && (
        <div className="mt-3 flex items-center gap-2">
          <button type="button" onClick={() => go(-1)} aria-label="Show previous photo or video" className={navButton}>
            <ChevronIcon width={18} height={18} className="rotate-90" />
          </button>
          <button
            type="button"
            onClick={() => setZoomed(true)}
            aria-label="View photo full screen"
            className={navButton}
          >
            <ExpandIcon width={17} height={17} />
          </button>

          <div className="flex flex-1 items-center justify-center gap-2">
            <span className="flex items-center gap-1.5" aria-label="Choose photo or video">
              {slides.map((slide, i) => (
                <button
                  key={`dot-${slide.type}-${slide.src}`}
                  type="button"
                  aria-label={slide.type === "video" ? `Show product video ${slides.slice(0, i + 1).filter((item) => item.type === "video").length}` : `Show photo ${i + 1}`}
                  aria-pressed={i === active}
                  onClick={() => setActive(i)}
                  className={`focus-ring h-2 rounded-full transition-all ${i === active ? "w-6 bg-forest" : "w-2 bg-forest/30 hover:bg-forest/55"}`}
                />
              ))}
            </span>
            <span className="text-xs font-semibold tabular-nums text-ink/50">
              {active + 1} / {slides.length}
            </span>
          </div>

          <button type="button" onClick={() => go(1)} aria-label="Show next photo or video" className={navButton}>
            <ChevronIcon width={18} height={18} className="-rotate-90" />
          </button>
        </div>
      )}

      {many && (
        <ul className="-mx-1 mt-2 flex gap-3 overflow-x-auto px-1 py-1" aria-label="Product photos and videos">
          {slides.map((slide, i) => (
            <li key={`${slide.type}-${slide.src}`} className="shrink-0">
              <button
                type="button"
                onClick={() => setActive(i)}
                aria-label={slide.type === "video" ? `Show product video ${slides.slice(0, i + 1).filter((item) => item.type === "video").length}` : `Show photo ${i + 1}`}
                aria-pressed={i === active}
                className={`focus-ring relative block h-16 w-16 overflow-hidden rounded-xl border-2 bg-white transition sm:h-24 sm:w-24 ${i === active ? "border-leaf" : "border-forest/10 opacity-75 hover:opacity-100"}`}
              >
                {slide.type === "image" ? (
                  <Image src={slide.src} alt="" fill sizes="96px" className="object-contain" />
                ) : poster ? (
                  <Image src={poster} alt="" fill sizes="96px" className="object-contain" />
                ) : (
                  <span className="grid h-full w-full place-items-center bg-forest/10 text-forest" aria-hidden="true">▶</span>
                )}
                {slide.type === "video" && (
                  <span className="absolute inset-0 grid place-items-center bg-black/35 text-lg text-white" aria-hidden="true">▶</span>
                )}
                <span className="absolute bottom-1 left-1 rounded-full bg-forest/80 px-1.5 py-0.5 text-[9px] font-bold text-cream">{i + 1}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {zoomed && current && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Product photo viewer"
          className="fixed inset-0 z-[80] flex flex-col bg-forest-deep/95 backdrop-blur-sm"
          onClick={() => setZoomed(false)}
        >
          <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-[max(1rem,env(safe-area-inset-top))]">
            <span className="rounded-full bg-cream/10 px-3 py-1 text-xs font-semibold tabular-nums text-cream">
              {active + 1} / {slides.length}
            </span>
            <button
              type="button"
              autoFocus
              onClick={() => setZoomed(false)}
              aria-label="Close full screen photo"
              className="focus-ring grid h-10 w-10 place-items-center rounded-full bg-cream/10 text-cream transition hover:bg-cream/20"
            >
              <CloseIcon width={18} height={18} />
            </button>
          </div>

          <div className="relative min-h-0 flex-1 px-2" onClick={(event) => event.stopPropagation()}>
            {current.type === "image" ? (
              <Image src={current.src} alt={product.imageAlt} fill sizes="100vw" priority className="object-contain" />
            ) : (
              <video
                key={current.src}
                src={current.src}
                poster={poster ?? undefined}
                controls
                autoPlay
                playsInline
                className="h-full w-full object-contain"
              >
                Your browser can&apos;t play this product video.
              </video>
            )}
          </div>

          <div className="flex items-center justify-center gap-4 px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3" onClick={(event) => event.stopPropagation()}>
            {many && (
              <button
                type="button"
                onClick={() => go(-1)}
                aria-label="Show previous photo or video"
                className="focus-ring grid h-10 w-10 place-items-center rounded-full bg-cream/10 text-cream transition hover:bg-cream/20"
              >
                <ChevronIcon width={20} height={20} className="rotate-90" />
              </button>
            )}
            <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-cream/60">
              Tap outside or press Esc to close
            </span>
            {many && (
              <button
                type="button"
                onClick={() => go(1)}
                aria-label="Show next photo or video"
                className="focus-ring grid h-10 w-10 place-items-center rounded-full bg-cream/10 text-cream transition hover:bg-cream/20"
              >
                <ChevronIcon width={20} height={20} className="-rotate-90" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
