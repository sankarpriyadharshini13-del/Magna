"use client";

import Image from "next/image";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import { ArrowIcon, CheckIcon, LeafIcon } from "@/components/ui/Icons";
import { useAuth } from "@/context/AuthContext";
import { useProducts } from "@/context/ProductsContext";
import { getAccessToken } from "@/services/auth";
import Reveal from "./Reveal";
import SectionHeading from "./SectionHeading";

/** The review form is only needed once a customer starts rating, so it loads on demand. */
const ReviewForm = dynamic(() => import("@/components/reviews/ReviewForm"), {
  ssr: false,
  loading: () => <p className="text-sm text-ink/55">Loading the rating form…</p>,
});

/** One delivered product of this customer's that still has no rating. */
interface PendingItem {
  orderNumber: number;
  orderLabel: string;
  productId: string;
  name: string;
  packSize: string;
  deliveredAt: string | null;
}

const HIDE_KEY = "magna-rate-products-hidden";
const keyOf = (i: PendingItem) => `${i.orderNumber}:${i.productId}`;

const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "";

/**
 * Home page "Rate the products you bought" band.
 *
 * Shown only to the signed-in customer, for their own delivered products that have no rating yet
 * (one review per product per order). The list comes from /api/reviews/pending, which reads with the
 * customer's session, so nobody ever sees anyone else's purchases. A review saved here goes straight
 * to Admin → Reviews, and the product drops off this list.
 */
export default function RateProducts() {
  const { user, ready, configured, isAdmin } = useAuth();
  const { getById } = useProducts();
  const [items, setItems] = useState<PendingItem[]>([]);
  const [reviewing, setReviewing] = useState<string | null>(null);
  const [thanks, setThanks] = useState(0);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    // "Not now" hides the band for this browser session only; the My orders page keeps the prompts.
    try {
      setHidden(sessionStorage.getItem(HIDE_KEY) === "1");
    } catch {
      /* storage unavailable */
    }
  }, []);

  const load = useCallback(async () => {
    const token = await getAccessToken();
    if (!token) return;
    try {
      const res = await fetch("/api/reviews/pending", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
      const body = await res.json().catch(() => ({}));
      // Not set up / signed out mid-request: simply keep the band hidden rather than nagging.
      if (!res.ok || !Array.isArray(body.items)) return;
      setItems(body.items);
    } catch {
      /* offline — the band stays as it was */
    }
  }, []);

  useEffect(() => {
    if (!configured || !user || isAdmin) {
      setItems([]);
      return;
    }
    load();
    // Coming back to the tab after an order was delivered should pick it up.
    const onFocus = () => document.visibilityState === "visible" && load();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [configured, user, isAdmin, load]);

  if (!ready || !configured || !user || isAdmin || hidden || items.length === 0) return null;

  const hide = () => {
    setHidden(true);
    try {
      sessionStorage.setItem(HIDE_KEY, "1");
    } catch {
      /* storage unavailable */
    }
  };

  return (
    <section id="rate-products" aria-labelledby="rate-products-title" className="relative overflow-hidden bg-white py-14 md:py-20">
      <div aria-hidden="true" className="pointer-events-none absolute -right-28 top-6 h-64 w-64 rounded-full bg-honey/10 blur-3xl" />
      <div className="relative mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <SectionHeading
            id="rate-products-title"
            eyebrow="Your orders"
            title={
              <>
                Rate the products <span className="italic text-leaf">you bought</span>
              </>
            }
            lead="These packs were delivered to you. A star rating — with a line or two, if you like — helps other home cooks choose."
            action={{ href: "/orders", label: "My orders" }}
          />
        </Reveal>

        {thanks > 0 && (
          <p role="status" className="mt-6 flex items-start gap-2 rounded-2xl bg-leaf/10 p-4 text-sm leading-relaxed text-forest ring-1 ring-leaf/25">
            <CheckIcon width={16} height={16} className="mt-0.5 shrink-0 text-leaf" />
            Thank you! Your review is saved and appears on our reviews wall once the shop publishes it.
          </p>
        )}

        <ul className="mt-8 space-y-3">
          {items.map((i) => {
            const p = getById(i.productId);
            const open = reviewing === keyOf(i);
            return (
              <li key={keyOf(i)} className="overflow-hidden rounded-[1.5rem] bg-cream/70 shadow-soft ring-1 ring-forest/[0.08]">
                <div className="flex flex-wrap items-center gap-4 p-4 sm:p-5">
                  <span className="relative grid h-16 w-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-sand">
                    {p?.image ? (
                      <Image src={p.image} alt="" fill sizes="56px" className="object-cover" />
                    ) : (
                      <LeafIcon width={18} height={18} className="text-leaf/60" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    {p ? (
                      <Link href={`/products/${p.slug}`} className="focus-ring rounded font-display text-lg leading-tight text-forest hover:text-leaf">
                        {i.name}
                      </Link>
                    ) : (
                      <p className="font-display text-lg leading-tight text-forest">{i.name}</p>
                    )}
                    <p className="mt-0.5 text-xs text-ink/55">
                      {i.packSize ? `${i.packSize} · ` : ""}
                      {i.deliveredAt ? `Delivered ${fmtDate(i.deliveredAt)} · ` : ""}
                      Order #{i.orderLabel}
                    </p>
                  </div>
                  {!open && (
                    <button
                      type="button"
                      onClick={() => setReviewing(keyOf(i))}
                      className="focus-ring inline-flex shrink-0 items-center gap-1.5 rounded-full bg-forest px-4 py-2 text-sm font-semibold text-cream transition-colors hover:bg-forest-deep"
                    >
                      Rate your product
                      <ArrowIcon width={15} height={15} className="rotate-90" />
                    </button>
                  )}
                </div>

                {open && (
                  <div className="border-t border-forest/[0.08] bg-white p-4 sm:p-5">
                    <ReviewForm
                      orderNumber={i.orderNumber}
                      productId={i.productId}
                      mode="inline"
                      onDone={(outcome) => {
                        setReviewing(null);
                        if (outcome !== "submitted") return;
                        setItems((list) => list.filter((x) => keyOf(x) !== keyOf(i)));
                        setThanks((n) => n + 1);
                      }}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-start gap-2 text-xs leading-relaxed text-ink/55">
            <CheckIcon width={14} height={14} className="mt-0.5 shrink-0 text-leaf" />
            Only you can see this list — it is shown to your account alone.
          </p>
          <button
            type="button"
            onClick={hide}
            className="focus-ring rounded text-xs font-semibold text-ink/55 underline-offset-4 hover:text-forest hover:underline"
          >
            Not now
          </button>
        </div>
      </div>
    </section>
  );
}
