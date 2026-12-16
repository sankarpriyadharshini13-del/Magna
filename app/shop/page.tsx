import type { Metadata } from "next";
import SiteShell from "@/components/layout/SiteShell";
import Reveal from "@/components/home/Reveal";
import ShopCatalog from "@/components/shop/ShopCatalog";
import { sellsOnline } from "@/lib/channels";
import { getPageVisibility } from "@/lib/server/pageVisibility";
import { getPublicProducts } from "@/lib/server/publicProducts";

export const metadata: Metadata = {
  title: "Shop | Magna Eco Bites",
  description: "Browse Magna Eco Bites products, starter packs and curated combos, carefully prepared and packed in Chennai.",
};

export default async function ShopPage() {
  const [allProducts, visibility] = await Promise.all([getPublicProducts(), getPageVisibility()]);
  const open = visibility.ecommerce !== false;
  const products = open ? allProducts.filter(sellsOnline) : [];
  const comboCount = products.filter((p) => (p.offerItems?.length ?? 0) > 0).length;

  return (
    <SiteShell>
      {/* Editorial Shop Banner */}
      <section className="relative z-10 overflow-hidden bg-cream/45 pb-10 pt-12 sm:pb-12 sm:pt-16 md:pt-20">
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-honey/20 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -left-24 bottom-0 h-72 w-72 rounded-full bg-leaf/10 blur-3xl" />

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-2xl">
                <span className="inline-flex items-center gap-2 rounded-full border border-leaf/30 bg-white/75 px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-leaf shadow-sm backdrop-blur">
                  <span className="h-2 w-2 rounded-full bg-leaf" aria-hidden="true" />
                  Shop for Home
                </span>
                <h1 className="type-page-title mt-5 text-forest">
                  100% natural <span className="italic text-clay">products</span>
                </h1>
                <p className="mt-4 text-base leading-relaxed text-ink/70 sm:text-lg">
                  Crafted in small batches in Chennai from thoughtfully selected ingredients. Pick a single pack or explore curated combos for your home.
                </p>
              </div>

              {open && products.length > 0 && (
                <div className="flex flex-wrap items-center gap-2.5">
                  <a
                    href="#all-products"
                    className="focus-ring rounded-full border border-forest/15 bg-white/80 px-4 py-2 text-xs font-semibold text-forest shadow-sm transition-colors hover:border-forest"
                  >
                    {products.length} {products.length === 1 ? "Product" : "Products"}
                  </a>
                  {comboCount > 0 && (
                    <a
                      href="#combos"
                      className="focus-ring rounded-full border border-honey/40 bg-honey/15 px-4 py-2 text-xs font-semibold text-forest transition-colors hover:bg-honey/25"
                    >
                      {comboCount} Starter {comboCount === 1 ? "Combo" : "Combos"}
                    </a>
                  )}
                </div>
              )}
            </div>
          </Reveal>
        </div>
      </section>

      {/* Catalog */}
      <section className="relative z-10 mx-auto max-w-7xl px-4 pb-16 pt-4 sm:px-6 sm:pb-20 lg:px-8">
        {!open ? (
          <p className="rounded-[2rem] border border-forest/10 bg-sand/50 p-10 text-center text-ink/65">
            Our shop is being updated right now. Please check back soon.
          </p>
        ) : products.length === 0 ? (
          <p className="rounded-[2rem] border border-forest/10 bg-sand/50 p-10 text-center text-ink/65">
            Our new batch is being packed. Check back very soon.
          </p>
        ) : (
          <ShopCatalog products={products} />
        )}
      </section>
    </SiteShell>
  );
}
