import type { Metadata } from "next";
import Image from "next/image";
import type { SVGProps } from "react";
import SiteShell from "@/components/layout/SiteShell";
import ProductCategorySections from "@/components/product/ProductCategorySections";
import TradeRequestForms from "@/components/enquiry/TradeRequestForms";
import Reveal from "@/components/home/Reveal";
import SectionHeading from "@/components/home/SectionHeading";
import { ArrowIcon, GlobeIcon, MailIcon, PinIcon } from "@/components/ui/Icons";
import { site } from "@/data/site";
import { productPages } from "@/lib/channels";
import { getExportBrochure } from "@/lib/server/exportBrochure";
import { getPageVisibility } from "@/lib/server/pageVisibility";
import { getPublicProducts } from "@/lib/server/publicProducts";

export const metadata: Metadata = {
  title: "Global Exports | Magna Eco Bites",
  description: "Certified exporter of GI-tagged spices, cold-pressed oils, superfoods and wholesome grains from Chennai, India.",
};

const exportIconBase: SVGProps<SVGSVGElement> = {
  viewBox: "0 0 48 48",
  fill: "none",
  "aria-hidden": true,
  focusable: false,
};

const ConsolidatedCargoIcon = (props: SVGProps<SVGSVGElement>) => (
  <svg {...exportIconBase} {...props}>
    <path d="M7 35h34M11 39h26" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
    <path d="M10 20h12v13H10zM24 13h14v20H24z" fill="currentColor" />
    <path d="M13 24h6M27 18h8M27 23h8M27 28h8" stroke="#F2C66D" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

const ShippingContainerIcon = (props: SVGProps<SVGSVGElement>) => (
  <svg {...exportIconBase} {...props}>
    <path d="M6 12h36v24H6z" fill="currentColor" />
    <path d="M12 15v18M19 15v18M26 15v18M33 15v18M39 15v18" stroke="#F2C66D" strokeWidth="2" />
    <path d="M5 39h38" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
    <circle cx="13" cy="40" r="2" fill="#F2C66D" />
    <circle cx="35" cy="40" r="2" fill="#F2C66D" />
  </svg>
);

const logistics = [
  {
    Icon: ConsolidatedCargoIcon,
    title: "LCL (Less than Container Load)",
    body: "Consolidated, cost-effective palletised shipments ideal for medium-sized orders, multi-product trial consignments, and speciality retailers.",
  },
  {
    Icon: ShippingContainerIcon,
    title: "FCL (Full Container Load)",
    body: "Dedicated 20ft and 40ft container shipments engineered for bulk importers, wholesalers, and institutional buyers seeking maximum freight efficiency.",
  },
];

const trust = [
  "Direct Farm-to-Port Traceability: We procure directly from trusted farmers and FPOs across Tamil Nadu and India, eliminating unnecessary middlemen and ensuring consistent crop quality.",
  "100% Natural Integrity: Zero synthetic colours, zero chemical preservatives, and zero adulteration. Every batch undergoes strict moisture, purity, and grading checks prior to stuffing.",
  "Strategic Port Connectivity: Located in Chennai, offering rapid access to major international sea ports and air cargo terminals for timely global dispatch.",
  "Dedicated Export Desk: End-to-end documentation support and responsive communication from sample approval to final delivery.",
];

type Certification = {
  title: string;
  body: string;
  logoSrc: string;
  logoAlt: string;
};

const certifications: Certification[] = [
  {
    title: "Health Certificate",
    body: "Officially issued food safety and hygiene certification validating suitability for international human consumption.",
    logoSrc: "/images/certifications/health-certificate-logo.png",
    logoAlt: "Health Certificate seal",
  },
  {
    title: "IEC (Import Export Code)",
    body: "Directorate General of Foreign Trade (DGFT), Government of India.",
    logoSrc: "/images/certifications/iec-logo.png",
    logoAlt: "IEC Import Export Code official logo",
  },
  {
    title: "APEDA Registration",
    body: "Agricultural and Processed Food Products Export Development Authority.",
    logoSrc: "/images/certifications/apeda-logo.png",
    logoAlt: "APEDA official logo",
  },
  {
    title: "FSSAI Central License",
    body: "Food Safety and Standards Authority of India.",
    logoSrc: "/images/fssai-logo.png",
    logoAlt: "FSSAI official logo",
  },
  {
    title: "MSME Udyam Certified",
    body: "Ministry of Micro, Small & Medium Enterprises.",
    logoSrc: "/images/certifications/msme-logo.png",
    logoAlt: "MSME Udyam official logo",
  },
  {
    title: "Phytosanitary, Fumigation & Certificate of Origin (CoO)",
    body: "Issued per consignment as required by importing destination authorities.",
    logoSrc: "/images/certifications/phytosanitary-logo.png",
    logoAlt: "Phytosanitary and Certificate of Origin seal",
  },
];

export default async function ExportPage() {
  const [allProducts, visibility, brochure] = await Promise.all([
    getPublicProducts(),
    getPageVisibility(),
    getExportBrochure(),
  ]);
  const catalogueOpen = visibility.export !== false;
  const exportItems = catalogueOpen ? allProducts.filter((p) => productPages(p).includes("export")) : [];
  const enquiryProducts = exportItems.map(({ id, name, packSize, packSizes }) => ({ id, name, packSize, packSizes }));
  const brochureName = brochure.fileName || "magna-eco-bites-export-brochure.pdf";

  return (
    <SiteShell>
      <div className="relative z-10">
      {/* Hero: Global Maritime Trade Banner */}
      <section className="relative overflow-hidden bg-cream/35 py-16 sm:py-20 md:py-24">
        <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-20 h-96 w-96 rounded-full bg-honey/20 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -left-20 bottom-0 h-96 w-96 rounded-full bg-leaf/10 blur-3xl" />

        <div className="relative mx-auto grid max-w-7xl items-stretch gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8">
          <div className="lg:col-span-7">
            <Reveal>
              <span className="inline-flex items-center gap-2 rounded-full border border-leaf/30 bg-white/60 px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-leaf shadow-sm backdrop-blur">
                <span className="h-2 w-2 rounded-full bg-leaf" aria-hidden="true" />
                Global Exports
              </span>

              <h1 className="type-page-title mt-6 text-forest">
                Delivering India&apos;s finest <span className="italic text-clay">GI-tagged and natural agricultural treasures</span> to the world
              </h1>
            </Reveal>
          </div>

          <div className="lg:col-span-5">
            <Reveal delay={100} className="h-full">
              <div className="relative mx-auto aspect-[4/3] w-full max-w-md overflow-hidden rounded-[2rem] bg-sand/40 shadow-lift ring-1 ring-forest/10 lg:aspect-auto lg:h-full lg:max-w-none">
                <Image
                  src="/images/export-port-hero.jpg"
                  alt="Ocean cargo container ship berthed at a sunlit international seaport terminal with stacked shipping containers and gantry cranes"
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

      <section className="bg-sand/20 py-14 sm:py-16 md:py-20">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8">
          <div className="lg:col-span-5">
            <Reveal>
              <div className="relative mx-auto aspect-[4/3] w-full max-w-md overflow-hidden rounded-[2rem] bg-sand/40 shadow-lift ring-1 ring-forest/10 lg:max-w-none">
                <Image
                  src="/images/export-agro-hero.jpg"
                  alt="Indian GI-tagged spices, cold-pressed oil bottles, wholesome grains, and kraft export packaging"
                  fill
                  quality={78}
                  sizes="(min-width: 1024px) 40vw, 92vw"
                  className="object-cover"
                />
              </div>
            </Reveal>
          </div>
          <div className="lg:col-span-7">
            <Reveal delay={80}>
              <p className="text-base leading-relaxed text-ink/75 sm:text-lg sm:leading-relaxed">
                At <strong>Magna Eco Bites</strong>, we bridge the gap between India&apos;s richest agricultural heartlands and international markets. Based in Chennai, Tamil Nadu, one of India&apos;s premier maritime trade hubs, we are a trusted, certified exporter of authentic Geographical Indication (GI) products, cold-pressed oils, traditional spices, superfoods, and wholesome grains.
              </p>
              <p className="mt-4 text-base leading-relaxed text-ink/75 sm:text-lg sm:leading-relaxed">
                Every shipment reflects our unwavering commitment to purity, farm-level traceability, and international quality standards. Our products are 100% natural, unrefined, and packed to preserve peak freshness across global transit.
              </p>
              {brochure.url && (
                <div className="mt-8 flex flex-wrap items-center gap-3">
                  <a
                    href={brochure.url}
                    target="_blank"
                    rel="noreferrer"
                    className="focus-ring inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-forest px-7 py-3 text-[15px] font-semibold text-cream shadow-soft transition-all duration-200 hover:-translate-y-0.5 hover:bg-leaf hover:shadow-lift active:translate-y-0"
                  >
                    Browse Brochure
                  </a>
                  <a
                    href={`${brochure.url}?download=${encodeURIComponent(brochureName)}`}
                    download={brochureName}
                    className="btn-primary"
                  >
                    Download Brochure
                  </a>
                </div>
              )}
            </Reveal>
          </div>
        </div>
      </section>

      <section id="catalogue" className="bg-cream/35 pb-16 pt-14 md:pb-24 md:pt-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <SectionHeading
                title={<>Products ready to <span className="italic text-clay">ship</span></>}
              />
            </div>
          </Reveal>
          {!catalogueOpen ? (
            <p className="mt-8 rounded-[1.5rem] bg-sand/60 p-8 text-center text-ink/65">
              Our export catalogue is being updated. Please contact us for the current range.
            </p>
          ) : exportItems.length === 0 ? (
            <p className="mt-8 rounded-[1.5rem] bg-sand/60 p-8 text-center text-ink/65">
              No export products are listed right now. Please check back soon.
            </p>
          ) : (
            <>
              <ProductCategorySections products={exportItems} page="export" groupByCategory={false} />
              <div className="mt-10 flex justify-center">
                <a href="#enquire" className="btn-primary">
                  Request a Quote / Sample
                  <ArrowIcon width={16} height={16} />
                </a>
              </div>
            </>
          )}
        </div>
      </section>

      <section aria-labelledby="quick-export-specifications" className="bg-white/45 py-14 sm:py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <SectionHeading
              align="center"
              eyebrow="At a glance"
              id="quick-export-specifications"
              title={<>Quick export <span className="italic text-clay">specifications</span></>}
              lead="Current packaging and quotation details from our export range. Confirm product-specific options with the export team."
            />
          </Reveal>
          <div className="mt-8 overflow-x-auto rounded-2xl border border-forest/10 bg-cream shadow-soft">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead className="bg-forest text-cream">
                <tr>
                  <th scope="col" className="px-5 py-4 font-semibold sm:px-6">Specification</th>
                  <th scope="col" className="px-5 py-4 font-semibold sm:px-6">Current details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-forest/10">
                <tr>
                  <th scope="row" className="px-5 py-4 font-semibold text-forest sm:px-6">Retail packaging</th>
                  <td className="px-5 py-4 leading-relaxed text-ink/75 sm:px-6">
                    Retail-ready pouches or jars may be available. Contact us to confirm pack sizes.
                  </td>
                </tr>
                <tr>
                  <th scope="row" className="px-5 py-4 font-semibold text-forest sm:px-6">Oil packaging</th>
                  <td className="px-5 py-4 leading-relaxed text-ink/75 sm:px-6">
                    Ask us about food-grade drums or jerrycans and available sizes.
                  </td>
                </tr>
                <tr>
                  <th scope="row" className="px-5 py-4 font-semibold text-forest sm:px-6">Bulk packaging</th>
                  <td className="px-5 py-4 leading-relaxed text-ink/75 sm:px-6">
                    Food-service sacks are available in 25 kg and 50 kg formats.
                  </td>
                </tr>
                <tr>
                  <th scope="row" className="px-5 py-4 font-semibold text-forest sm:px-6">Private label</th>
                  <td className="px-5 py-4 leading-relaxed text-ink/75 sm:px-6">
                    Custom packaging and private labelling can be discussed with our export team. Contact us to confirm available formats and specifications.
                  </td>
                </tr>
                <tr>
                  <th scope="row" className="px-5 py-4 font-semibold text-forest sm:px-6">Shipping terms</th>
                  <td className="px-5 py-4 leading-relaxed text-ink/75 sm:px-6">
                    FOB and CIF quotations are available on request. Terms depend on the destination and will be confirmed with your quote.
                  </td>
                </tr>
                <tr>
                  <th scope="row" className="px-5 py-4 font-semibold text-forest sm:px-6">Export enquiry</th>
                  <td className="px-5 py-4 leading-relaxed text-ink/75 sm:px-6">
                    <a href="#enquire" className="font-semibold text-forest underline underline-offset-4 hover:text-leaf">Request an export quote</a>
                    {" "}to confirm product, packaging, and destination requirements.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Logistics: Container & Freight Solutions */}
      <section className="bg-cream/35 py-16 sm:py-20 md:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <SectionHeading
              align="center"
              eyebrow="Flexible Logistics"
              title={<>LCL &amp; FCL <span className="italic text-clay">shipment solutions</span></>}
              lead="Whether you are a boutique speciality store testing new SKUs or a large-scale importer stocking regional distribution centres, we tailor our logistics to your volume requirements:"
            />
          </Reveal>
          
          <div className="mt-12 grid gap-6 md:grid-cols-2">
            {logistics.map((l, i) => (
              <Reveal key={l.title} delay={i * 90} className="h-full">
                <article className="group flex h-full flex-col rounded-[2rem] border border-forest/10 bg-white p-7 shadow-soft transition-all duration-300 hover:-translate-y-1.5 hover:shadow-lift sm:p-8">
                  <div className="flex items-center">
                    <span className="grid h-14 w-14 place-items-center rounded-2xl bg-forest text-cream shadow-sm transition-transform duration-300 group-hover:scale-105">
                      <l.Icon width={24} height={24} />
                    </span>
                  </div>

                  <h3 className="type-card-title mt-5 text-forest">{l.title}</h3>
                  <p className="mt-3 text-sm leading-relaxed text-ink/70 sm:text-[15px]">{l.body}</p>
                </article>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Certified Quality & Regulatory Compliance */}
      <section className="relative overflow-hidden bg-sand/20 py-16 sm:py-20 md:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <SectionHeading
              align="center"
              eyebrow="Registrations and consignment documents"
              title={<>Certified Quality &amp; <span className="italic text-clay">Regulatory Compliance</span></>}
              lead="Global trade demands complete transparency and strict adherence to statutory standards. Magna Eco Bites operates with full regulatory compliance to ensure smooth customs clearance at destination ports worldwide:"
            />
          </Reveal>
          <Reveal>
            <ul className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 sm:gap-6">
              {certifications.map(({ title, body, logoSrc, logoAlt }) => (
                <li key={title} className="h-full">
                  <article className="group flex h-full flex-col rounded-[1.75rem] border border-forest/10 bg-white p-6 shadow-soft transition-all duration-300 hover:-translate-y-1 hover:border-leaf/30 hover:shadow-lift">
                    <div className="flex h-28 w-full items-center justify-center overflow-hidden rounded-2xl border border-forest/[0.07] bg-cream/40 p-4">
                      <Image
                        src={logoSrc}
                        alt={logoAlt}
                        width={240}
                        height={110}
                        className="max-h-20 w-auto max-w-full rounded-lg object-contain transition-transform duration-300 group-hover:scale-105"
                      />
                    </div>
                    <div className="mt-5 flex flex-1 flex-col text-center">
                      <h3 className="font-display text-base font-semibold leading-snug text-forest sm:text-lg">
                        {title}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-ink/70">
                        {body}
                      </p>
                    </div>
                  </article>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </section>

      {/* Why Global Importers Trust Us */}
      <section className="bg-cream/35 py-16 sm:py-20 md:py-24">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <SectionHeading
              align="center"
              eyebrow="Export partnerships"
              title={<>Why Global Importers Trust <span className="italic text-clay">Magna Eco Bites</span></>}
            />
          </Reveal>
          
          <div className="mt-12 grid gap-6 sm:grid-cols-2">
            {trust.map((t, i) => (
              <Reveal key={t} delay={i * 80} className="h-full">
                <div className="flex h-full items-start gap-4 rounded-[1.75rem] border border-forest/10 bg-white p-6 shadow-soft transition-all duration-300 hover:-translate-y-1 hover:shadow-lift sm:p-7">
                  <span className="mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-forest/10 font-display text-xs font-bold text-forest">
                    0{i + 1}
                  </span>
                  <p className="text-sm leading-relaxed text-ink/75 sm:text-[15px]">{t}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section id="enquire" className="relative overflow-hidden bg-sand/20 py-16 sm:py-20 md:py-24">
        <div aria-hidden="true" className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-honey/15 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 -left-32 h-96 w-96 rounded-full bg-leaf/15 blur-3xl" />

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <SectionHeading
              align="center"
              eyebrow="Export enquiry"
              title={<>Request a <span className="italic text-clay">Quote or Sample</span></>}
              lead="Choose the request that suits you. Our export team will follow up with product, packaging, and shipping details."
            />
          </Reveal>

          <Reveal>
            <TradeRequestForms channel="export" products={enquiryProducts} />
          </Reveal>

          <div className="mt-10 flex flex-wrap items-center justify-center gap-3 text-xs text-ink/70 sm:text-sm">
            <a href="mailto:export.magna@gmail.com" className="focus-ring inline-flex items-center gap-2 rounded-full border border-forest/10 bg-white/70 px-4 py-2 transition-all duration-200 hover:-translate-y-0.5 hover:border-leaf/30 hover:bg-white hover:text-leaf hover:shadow-sm active:translate-y-0 active:scale-[0.98]">
              <MailIcon width={16} height={16} className="text-leaf" />
              <span>export.magna@gmail.com</span>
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
