import type { Metadata } from "next";
import Image from "next/image";
import type { SVGProps } from "react";
import SiteShell from "@/components/layout/SiteShell";
import ProductCategorySections from "@/components/product/ProductCategorySections";
import TradeRequestForms from "@/components/enquiry/TradeRequestForms";
import Reveal from "@/components/home/Reveal";
import SectionHeading from "@/components/home/SectionHeading";
import { ArrowIcon, CheckIcon, DownloadIcon, GlobeIcon, MailIcon, PinIcon } from "@/components/ui/Icons";
import { site } from "@/data/site";
import { productPages } from "@/lib/channels";
import { getPageVisibility } from "@/lib/server/pageVisibility";
import { getPublicProducts } from "@/lib/server/publicProducts";

export const metadata: Metadata = {
  title: "Distribution Partners | Magna Eco Bites",
  description: "Become a pan-India distribution partner for Magna Eco Bites' stone-ground podis, cold-pressed oils and natural pantry staples.",
};

const featureIconBase: SVGProps<SVGSVGElement> = {
  viewBox: "0 0 48 48",
  fill: "none",
  "aria-hidden": true,
  focusable: false,
};

const PurityIcon = (props: SVGProps<SVGSVGElement>) => (
  <svg {...featureIconBase} {...props}>
    <path d="m24 3.5 15 5.6v12.1c0 10-6.2 18.5-15 23.3-8.8-4.8-15-13.3-15-23.3V9.1L24 3.5Z" fill="currentColor" />
    <path d="M32.1 14.2c-8.2.7-13.8 5-14.8 11.8-.2 1.8.4 3.4 1.6 4.7 7-1.1 11.8-7 13.2-16.5Z" fill="#F2C66D" />
    <path d="M15.9 35c3-4.8 6.3-8.3 10.4-11.1" stroke="white" strokeWidth="2.3" strokeLinecap="round" />
  </svg>
);

const RepeatIcon = (props: SVGProps<SVGSVGElement>) => (
  <svg {...featureIconBase} {...props}>
    <path d="M37.7 18A14.5 14.5 0 0 0 12 12.5L9 16" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    <path d="m7.5 10.5 1 6.5 6.5-1" fill="currentColor" />
    <path d="M10.3 30A14.5 14.5 0 0 0 36 35.5L39 32" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    <path d="m40.5 37.5-1-6.5-6.5 1" fill="currentColor" />
    <path d="M24 31.5s-7.2-4.5-7.2-9.2a4.2 4.2 0 0 1 7.2-2.9 4.2 4.2 0 0 1 7.2 2.9c0 4.7-7.2 9.2-7.2 9.2Z" fill="#F2C66D" />
  </svg>
);

const MarginIcon = (props: SVGProps<SVGSVGElement>) => (
  <svg {...featureIconBase} {...props}>
    <ellipse cx="17" cy="33" rx="10" ry="4.5" fill="currentColor" />
    <path d="M7 27v6c0 2.5 4.5 4.5 10 4.5s10-2 10-4.5v-6" fill="currentColor" />
    <ellipse cx="17" cy="27" rx="10" ry="4.5" fill="#F2C66D" />
    <path d="M17 20v2M17 32v2m3-10.5c-.6-.9-1.7-1.5-3-1.5-1.7 0-3 .9-3 2s1.3 2 3 2 3 .9 3 2-1.3 2-3 2c-1.3 0-2.4-.6-3-1.5" stroke="#3B5A3A" strokeWidth="1.7" strokeLinecap="round" />
    <path d="m27 19 5-5 4 3 7-8" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M37 9h6v6" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const DeliveryIcon = (props: SVGProps<SVGSVGElement>) => (
  <svg {...featureIconBase} {...props}>
    <path d="M4 13a2 2 0 0 1 2-2h19v19H6a2 2 0 0 1-2-2V13Z" fill="currentColor" />
    <path d="M25 17h8l8 8v5H25V17Z" fill="currentColor" />
    <path d="M29 20v5h8l-5-5h-3Z" fill="#F2C66D" />
    <circle cx="13" cy="32" r="4" fill="#3B5A3A" stroke="white" strokeWidth="2" />
    <circle cx="34" cy="32" r="4" fill="#3B5A3A" stroke="white" strokeWidth="2" />
    <path d="M10 17h8M10 22h10" stroke="white" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

const whyPartner = [
  {
    Icon: PurityIcon,
    title: "Uncompromised Quality & Purity",
    bullets: [
      "100% Natural Ingredients: Zero artificial preservatives, zero synthetic colours, zero chemical additives, and zero hidden fillers.",
      "Traditional Stone-Ground Craftsmanship: Processed slowly to retain maximum natural oils, vitamins, aroma, and authentic homemade taste.",
      "Direct Farm Traceability: Ingredients sourced directly from vetted agricultural farms across Tamil Nadu and India.",
    ],
  },
  {
    Icon: RepeatIcon,
    title: "Encouraging repeat purchases and brand loyalty",
    bullets: [
      "South Indian pantry staples, especially stone-ground podis, pure country sugar, and cold-pressed oils, are everyday essentials that customers regularly repurchase for their authentic, homemade flavour.",
    ],
  },
  {
    Icon: MarginIcon,
    title: "Attractive Commercials & Distributor Margins",
    bullets: [
      "We offer competitive wholesale pricing structures and healthy profit margins designed to support sustainable growth for our trade partners, distributors, and bulk purchasers.",
    ],
  },
  {
    Icon: DeliveryIcon,
    title: "Pan-India Logistics & Supply Chain Security",
    bullets: [
      "Wherever your business is located, whether in a metro city or a Tier 1, 2, or 3 hub, our logistics partners deliver across South, North, East, West, and Central India.",
    ],
  },
];

const ShoppingCartIcon = (props: SVGProps<SVGSVGElement>) => (
  <svg {...featureIconBase} {...props}>
    <path d="M7 9h4l4.2 21.3h19.3l4.2-14.5H13" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M15.2 30.3 13 16h26l-4.3 14.3H15.2Z" stroke="currentColor" strokeWidth="2.8" strokeLinejoin="round" />
    <path d="M16 20h21M17 25h18M21 16l2 14M30 16l-1.5 14" stroke="#F2C66D" strokeWidth="2" strokeLinecap="round" />
    <circle cx="19" cy="37" r="2.7" fill="#F2C66D" />
    <circle cx="33" cy="37" r="2.7" fill="#F2C66D" />
  </svg>
);

const RestaurantUtensilsIcon = (props: SVGProps<SVGSVGElement>) => (
  <svg {...featureIconBase} {...props}>
    <circle cx="24" cy="24" r="10.5" stroke="currentColor" strokeWidth="2.6" />
    <circle cx="24" cy="24" r="6.5" stroke="#F2C66D" strokeWidth="2.2" />
    <path d="M7 9v8m4-8v8m4-8v8M7 17h8m-4 0v22M38 9c0 6-1.3 9-4 11v17" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const GiftBoxIcon = (props: SVGProps<SVGSVGElement>) => (
  <svg {...featureIconBase} {...props}>
    <path d="M10 22h28v19H10V22Z" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round" />
    <path d="M8 16h32v7H8v-7Z" fill="currentColor" />
    <path d="M21 16h6v25h-6z" fill="#F2C66D" />
    <path d="M24 16c-7 0-10-2-10-5a3 3 0 0 1 3-3c3 0 5 4 7 8Zm0 0c7 0 10-2 10-5a3 3 0 0 0-3-3c-3 0-5 4-7 8Z" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
  </svg>
);

const solutions = [
  {
    Icon: ShoppingCartIcon,
    title: "Retail Distributors & Supermarket Chains",
    body: "Expand your shelves with premium retail pouches and glass or PET bottles that stand out in the natural food and ethnic staples categories.",
    bullets: [
      "Long shelf life and secure packaging: Sealed, food-grade packs designed to preserve freshness and aroma during transit and on the shelf.",
    ],
  },
  {
    Icon: RestaurantUtensilsIcon,
    title: "HoReCa (Hotels, Restaurants, Cafés and Caterers)",
    body: "Elevate your culinary offerings with authentic traditional tastes. We supply commercial kitchens with consistent, high-yield spice powders, podis, and cold-pressed oils.",
    bullets: [],
  },
  {
    Icon: GiftBoxIcon,
    title: "Corporate Gifting & Event Supply",
    body: "Looking for wholesome, culturally rich corporate gift hampers or festive wedding packages? We curate custom natural food gift boxes featuring our best-selling podis, country sugar, and superfood mixes.",
    bullets: [],
  },
];

const flexibleOrder = [
  {
    tag: "Start small",
    title: "Low Minimum Order Quantities (MOQ)",
    body: "Begin with a trial batch sized to your region and grow the order as demand builds. There is no need to commit to a full truckload on day one.",
  },
  {
    tag: "Evaluate first",
    title: "Sample Kits Available",
    body: "Check the aroma, texture and shelf life of the range with a sample kit before you sign a bulk contract.",
  },
  {
    tag: "One point of contact",
    title: "Dedicated B2B Account Representative",
    body: "A named representative handles pricing, order placement and dispatch tracking, so reordering stays hassle-free.",
  },
];

const partnershipSteps = [
  {
    title: "Share Your Requirements",
    body: "Send us your business details, location, and product requirements.",
  },
  {
    title: "Receive a Catalogue and Price List",
    body: "Our B2B sales team will send you our wholesale catalogue and price list within 24 hours.",
  },
  {
    title: "Evaluate Quality",
    body: "Request a sample kit to assess the range before placing a bulk order.",
  },
  {
    title: "Place Your Order",
    body: "A dedicated B2B account representative supports hassle-free order placement and tracking.",
  },
];

export default async function DistributorsPage() {
  const [allProducts, visibility] = await Promise.all([getPublicProducts(), getPageVisibility()]);
  const catalogueOpen = visibility.distributors !== false;
  const range = catalogueOpen ? allProducts.filter((p) => productPages(p).includes("distributors")) : [];
  const enquiryProducts = range.map(({ id, name, packSize, packSizes }) => ({ id, name, packSize, packSizes }));

  return (
    <SiteShell>
      <div className="relative z-10">
      {/* Hero: High-Impact Editorial Banner */}
      <section className="relative overflow-hidden bg-cream/35 py-16 sm:py-20 md:py-24">
        <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-20 h-96 w-96 rounded-full bg-honey/20 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -left-20 bottom-0 h-96 w-96 rounded-full bg-leaf/10 blur-3xl" />

        <div className="relative mx-auto grid max-w-7xl items-stretch gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8">
          <div className="lg:col-span-7">
            <Reveal>
              <span className="inline-flex items-center gap-2 rounded-full border border-leaf/30 bg-white/60 px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-leaf shadow-sm backdrop-blur">
                <span className="h-2 w-2 rounded-full bg-leaf" aria-hidden="true" />
                Partner With Magna Eco Bites
              </span>

              <h1 className="type-page-title mt-6 text-forest">
                Pan-India <span className="italic text-leaf">distribution &amp; bulk supply</span>
              </h1>

              <p className="mt-6 max-w-2xl text-base leading-relaxed text-ink/75 sm:text-lg sm:leading-relaxed">
                Bring authentic, stone-ground, 100% natural South Indian pantry staples to your region. Magna Eco Bites is expanding its distribution network across India. We work with regional distributors, retail chains, natural-products retailers, and HoReCa partners (hotels, restaurants, cafés, and caterers). Our range includes stone-ground podis, cold-pressed oils, unrefined sweeteners, spices, millets, and health mixes, made in small batches in Chennai and supplied across India.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <a
                  href="/api/catalogue?channel=distributors"
                  target="_blank"
                  rel="noreferrer"
                  className="focus-ring inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-forest px-7 py-3 text-[15px] font-semibold text-cream shadow-soft transition-all duration-200 hover:-translate-y-0.5 hover:bg-leaf hover:shadow-lift active:translate-y-0"
                >
                  Browse Brochure
                </a>
                <a
                  href="/api/catalogue?channel=distributors&download=1"
                  download="magna-eco-bites-distributors-catalogue.pdf"
                  aria-label="Download Distributor Brochure"
                  title="Download Distributor Brochure"
                  className="focus-ring inline-flex h-12 w-12 items-center justify-center rounded-full bg-clay text-white shadow-soft transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#c9531a] hover:shadow-lift active:translate-y-0"
                >
                  <DownloadIcon width={18} height={18} />
                </a>
              </div>
            </Reveal>
          </div>

          <div className="lg:col-span-5">
            <Reveal delay={100} className="h-full">
              <div className="relative mx-auto aspect-[4/3] w-full max-w-md overflow-hidden rounded-[2rem] bg-sand/40 shadow-lift ring-1 ring-forest/10 lg:aspect-auto lg:h-full lg:max-w-none">
                <Image
                  src="/images/distributor-hero.jpg"
                  alt="Wholesale shipping cartons stacked on wooden pallets inside a distribution warehouse with a delivery truck at the loading bay"
                  fill
                  priority
                  quality={78}
                  sizes="(min-width: 1024px) 40vw, 92vw"
                  className="object-cover"
                />
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      <section id="catalogue" className="bg-cream/35 pb-16 md:pb-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <SectionHeading
                title={<>Products to <span className="italic text-leaf">stock &amp; sell</span></>}
              />
            </div>
          </Reveal>
          {!catalogueOpen ? (
            <p className="mt-8 rounded-[1.5rem] bg-sand/60 p-8 text-center text-ink/65">
              Our distributor catalogue is being updated. Please contact us for the current range.
            </p>
          ) : range.length === 0 ? (
            <p className="mt-8 rounded-[1.5rem] bg-sand/60 p-8 text-center text-ink/65">
              No distributor products are listed right now. Please check back soon.
            </p>
          ) : (
            <>
              <ProductCategorySections products={range} page="distributors" groupByCategory={false} />
              <div className="mt-10 flex justify-center">
                <a href="#enquire" className="btn-primary">
                  Wholesale Enquiry / Sample
                  <ArrowIcon width={16} height={16} />
                </a>
              </div>
            </>
          )}
        </div>
      </section>

      {/* Why partner: Editorial benefit list */}
      <section className="bg-sand/20 py-16 sm:py-20 md:py-24">
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <SectionHeading
              align="center"
              eyebrow="Why Partner With Magna Eco Bites?"
              title={<>Support for your <span className="italic text-leaf">wholesale business</span></>}
            />
          </Reveal>

          <div className="mx-auto mt-12 max-w-6xl overflow-hidden rounded-[2rem] border border-forest/10 bg-white shadow-soft">
            {whyPartner.map((w, i) => (
              <Reveal key={w.title} delay={i * 70}>
                <article className="grid gap-5 p-6 transition-colors duration-300 hover:bg-sand/30 sm:p-8 lg:grid-cols-[minmax(16rem,0.8fr)_minmax(0,1.2fr)] lg:items-center lg:gap-10">
                  <div className="flex items-start gap-4">
                    <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-leaf/10 to-honey/20 text-forest ring-1 ring-leaf/10">
                      <w.Icon width={28} height={28} />
                    </span>
                    <div className="min-w-0">
                      <h3 className="type-card-title mt-1 text-forest">{w.title}</h3>
                    </div>
                  </div>

                  <ul className="space-y-3">
                    {w.bullets.map((b) => (
                      <li key={b} className="flex items-start gap-3 text-sm leading-relaxed text-ink/75 sm:text-[15px]">
                        <span aria-hidden="true" className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-leaf/10 text-leaf">
                          <CheckIcon width={10} height={10} />
                        </span>
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Solutions: Channel Specific Offerings */}
      <section className="bg-cream/35 py-16 sm:py-20 md:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <SectionHeading
              align="center"
              eyebrow="Solutions tailored to your business model"
              title={<>A partner for every <span className="italic text-leaf">channel</span></>}
            />
          </Reveal>
          <div className="mt-12 grid gap-6 lg:grid-cols-3">
            {solutions.map((s, i) => (
              <Reveal key={s.title} delay={i * 90} className="h-full">
                <article className="group flex h-full flex-col rounded-[2rem] border border-forest/10 bg-white p-7 shadow-soft transition-all duration-300 hover:-translate-y-1.5 hover:shadow-lift sm:p-8">
                  <div className="flex items-center justify-between">
                    <span className="grid h-14 w-14 place-items-center rounded-2xl bg-forest text-cream shadow-sm transition-transform duration-300 group-hover:scale-105">
                      <s.Icon width={24} height={24} />
                    </span>
                  </div>
                  
                  <h3 className="type-card-title mt-5 text-forest">{s.title}</h3>
                  <p className="mt-3 text-sm leading-relaxed text-ink/70 sm:text-[15px]">{s.body}</p>
                  
                  {s.bullets.length > 0 && (
                    <ul className="mt-6 flex-1 space-y-3 border-t border-forest/[0.08] pt-5">
                      {s.bullets.map((b) => (
                        <li key={b} className="flex items-start gap-2.5 text-sm leading-relaxed text-ink/75">
                          <span aria-hidden="true" className="mt-1.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-leaf/10 text-leaf">
                            <CheckIcon width={9} height={9} />
                          </span>
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </article>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Private Labelling */}
      <section id="private-label" className="bg-sand/20 py-16 sm:py-20 md:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <div className="mx-auto max-w-3xl text-center">
              <p className="inline-flex items-center gap-2.5 rounded-full border border-leaf/30 bg-white/80 px-5 py-2 text-sm font-bold uppercase tracking-[0.2em] text-leaf shadow-sm sm:text-base">
                <span aria-hidden="true" className="h-2 w-2 rounded-full bg-leaf" />
                Private Labelling
              </p>
              <h2 className="type-section-title mt-5 text-forest">
                Your brand, <span className="italic text-leaf">our authentic recipes</span>
              </h2>
              <p className="mt-4 text-base leading-relaxed text-ink/65 sm:text-lg">
                Launch a private-label range without setting up production. We make our traditional, small-batch recipes under your brand and pack them in formats ready for your market.
              </p>
            </div>
          </Reveal>

          <div className="mx-auto mt-10 grid max-w-4xl gap-6 sm:grid-cols-2">
            {[
              {
                src: "/images/private-label-pouch.jpg",
                alt: "Kraft stand-up pouch packaging mockup with Private Label branding",
              },
              {
                src: "/images/private-label-bottle.jpg",
                alt: "Clear glass bottle packaging mockup with Private Label branding",
              },
            ].map((sample) => (
              <div key={sample.src} className="group overflow-hidden rounded-[2rem] border border-forest/10 bg-white shadow-soft transition-all duration-300 hover:-translate-y-1 hover:shadow-lift">
                <div className="relative aspect-square w-full overflow-hidden bg-[#F5F0E6]">
                  <Image
                    src={sample.src}
                    alt={sample.alt}
                    fill
                    priority
                    unoptimized
                    sizes="(min-width: 640px) 440px, 92vw"
                    className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Flexible order quantities: quiet editorial cards (no icons, numbers or rules) */}
      <section className="bg-cream/35 py-16 sm:py-20 md:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <SectionHeading
              align="center"
              eyebrow="Flexible Order Quantities & Support"
              title={<>Start small, <span className="italic text-leaf">scale with ease</span></>}
              lead="Whether you want to start with a sample test batch or place full truckload wholesale orders, we provide full support to help you introduce Magna Eco Bites to your market."
            />
          </Reveal>

          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {flexibleOrder.map(({ tag, title, body }, i) => {
              // The middle card is turned over in forest green so the row has a focal point.
              const dark = i === 1;
              return (
                <Reveal key={title} delay={i * 90} className="h-full">
                  <article
                    className={`flex h-full flex-col rounded-[1.5rem] p-7 transition-transform duration-300 hover:-translate-y-1 sm:p-8 ${
                      dark
                        ? "bg-forest shadow-lift"
                        : "border border-forest/10 bg-white shadow-soft transition-shadow hover:shadow-lift"
                    }`}
                  >
                    <p className={`text-[11px] font-bold uppercase tracking-[0.2em] ${dark ? "text-honey" : "text-leaf"}`}>
                      {tag}
                    </p>
                    <h3 className={`type-card-title mt-4 ${dark ? "text-cream" : "text-forest"}`}>
                      {title}
                    </h3>
                    <p className={`mt-4 text-sm leading-relaxed ${dark ? "text-cream/75" : "text-ink/65"}`}>{body}</p>
                  </article>
                </Reveal>
              );
            })}
          </div>

          <Reveal delay={120}>
            <p className="mx-auto mt-10 max-w-2xl text-center text-sm leading-relaxed text-ink/60">
              Every partnership begins with a conversation. Tell us your target market and we&apos;ll recommend the
              right starting quantity for your region.
            </p>
          </Reveal>
        </div>
      </section>

      <section id="partnership-process" className="bg-sand/20 py-16 sm:py-20 md:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <SectionHeading
              align="center"
              eyebrow="How to get started"
              title={<>From first enquiry to <span className="italic text-leaf">first order</span></>}
              lead="A straightforward process to help you assess the range and plan a wholesale order."
            />
          </Reveal>
          <ol className="mt-10 grid list-none gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {partnershipSteps.map((step) => (
              <li key={step.title} className="rounded-[1.5rem] border border-forest/10 bg-white p-6 shadow-soft">
                <h3 className="type-card-title text-forest">{step.title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-ink/70">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="enquire" className="relative overflow-hidden bg-sand/20 py-16 sm:py-20 md:py-24">
        <div aria-hidden="true" className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-honey/15 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 -left-32 h-96 w-96 rounded-full bg-leaf/15 blur-3xl" />

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <SectionHeading
              align="center"
              eyebrow="Wholesale enquiries"
              title={<>Become a partner or <span className="italic text-leaf">request a sample</span></>}
              lead="Choose the request that suits you. Our team will help with wholesale details or a sample kit."
            />
          </Reveal>

          <Reveal>
            <TradeRequestForms channel="distributors" products={enquiryProducts} />
          </Reveal>

          <div className="mt-10 flex flex-wrap items-center justify-center gap-3 text-xs text-ink/70 sm:text-sm">
            <a href={`mailto:${site.email}`} className="focus-ring inline-flex items-center gap-2 rounded-full border border-forest/10 bg-white/70 px-4 py-2 transition-all duration-200 hover:-translate-y-0.5 hover:border-leaf/30 hover:bg-white hover:text-leaf hover:shadow-sm active:translate-y-0 active:scale-[0.98]">
              <MailIcon width={16} height={16} className="text-leaf" />
              <span>{site.email}</span>
            </a>
            <a
              href="https://magnaecobites.com"
              target="_blank"
              rel="noreferrer"
              className="focus-ring inline-flex items-center gap-2 rounded-full border border-forest/10 bg-white/70 px-4 py-2 transition-all duration-200 hover:-translate-y-0.5 hover:border-leaf/30 hover:bg-white hover:text-leaf hover:shadow-sm active:translate-y-0 active:scale-[0.98]"
            >
              <GlobeIcon width={16} height={16} className="text-leaf" />
              <span>www.magnaecobites.com</span>
            </a>
            <div className="group inline-flex items-center gap-2 rounded-full border border-forest/10 bg-white/70 px-4 py-2 transition-all duration-200 hover:-translate-y-0.5 hover:border-leaf/30 hover:bg-white hover:text-leaf hover:shadow-sm has-[a:active]:translate-y-0 has-[a:active]:scale-[0.98] has-[a:active]:border-leaf">
              <PinIcon width={16} height={16} className="text-leaf" />
              <a
                href={`https://maps.google.com/?q=${encodeURIComponent(site.address)}`}
                target="_blank"
                rel="noreferrer"
                className="focus-ring rounded transition-colors duration-200 hover:text-leaf group-hover:text-leaf"
              >
                {site.address}
              </a>
            </div>
          </div>
        </div>
      </section>
      </div>
    </SiteShell>
  );
}
