"use client";

import Image from "next/image";
import { useState } from "react";
import type { Product } from "@/types";
import ProductImage from "./ProductImage";

type Slide =
  | { type: "image"; src: string }
  | { type: "video"; src: string };

/**
 * Product-page media slider. The order is exactly what the admin set in Products & Stock
 * (photo 1, photo 2, video 3 …), and images are shown whole with object-contain so nothing is cropped.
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
  const current = slides[active] ?? null;
  const many = slides.length > 1;

  const go = (offset: number) => {
    if (!slides.length) return;
    setActive((index) => (index + offset + slides.length) % slides.length);
  };

  return (
    <div role="region" aria-roledescription="carousel" aria-label="Product photos and video">
      <div className="group relative aspect-square overflow-hidden rounded-[1.75rem] bg-white shadow-lift sm:rounded-[2rem]">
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
        ) : current?.type === "image" ? (
          <ProductImage
            product={{ ...product, image: current.src }}
            sizes="(min-width:1024px) 45vw, 92vw"
            priority
            fit="contain"
          />
        ) : (
          <ProductImage product={product} sizes="(min-width:1024px) 45vw, 92vw" priority fit="contain" />
        )}

        {current?.type === "video" && (
          <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-forest/90 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-cream shadow-soft">
            Video
          </span>
        )}

        {many && (
          <>
            <button
              type="button"
              onClick={() => go(-1)}
              aria-label="Show previous photo or video"
              className="focus-ring absolute left-3 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-cream/95 text-xl font-bold leading-none text-forest shadow-soft transition hover:bg-cream"
            >
              ‹
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              aria-label="Show next photo or video"
              className="focus-ring absolute right-3 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-cream/95 text-xl font-bold leading-none text-forest shadow-soft transition hover:bg-cream"
            >
              ›
            </button>
            <span className="pointer-events-none absolute right-3 top-3 rounded-full bg-forest/80 px-2.5 py-1 text-[11px] font-semibold text-cream">
              {active + 1} / {slides.length}
            </span>
          </>
        )}
      </div>

      {many && (
        <div className="mt-3 flex items-center justify-center gap-1.5" aria-label="Choose photo or video">
          {slides.map((slide, i) => (
            <button
              key={`dot-${slide.type}-${slide.src}`}
              type="button"
              aria-label={slide.type === "video" ? "Show product video" : `Show photo ${i + 1}`}
              aria-pressed={i === active}
              onClick={() => setActive(i)}
              className={`focus-ring h-2 rounded-full transition-all ${i === active ? "w-6 bg-forest" : "w-2 bg-forest/30 hover:bg-forest/55"}`}
            />
          ))}
        </div>
      )}

      {many && (
        <ul className="mt-3 flex gap-3 overflow-x-auto pb-1" aria-label="Product photos and video">
          {slides.map((slide, i) => (
            <li key={`${slide.type}-${slide.src}`} className="shrink-0">
              <button
                type="button"
                onClick={() => setActive(i)}
                aria-label={slide.type === "video" ? "Show product video" : `Show photo ${i + 1}`}
                aria-pressed={i === active}
                className={`focus-ring relative block h-20 w-16 overflow-hidden rounded-xl bg-white ring-2 transition sm:h-24 sm:w-20 ${i === active ? "ring-clay" : "ring-forest/10 opacity-75 hover:opacity-100"}`}
              >
                {slide.type === "image" ? (
                  <Image src={slide.src} alt="" fill sizes="80px" className="object-contain" />
                ) : poster ? (
                  <Image src={poster} alt="" fill sizes="80px" className="object-contain" />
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
    </div>
  );
}
