import type { Metadata } from "next";
import ScrollSequenceBg from "@/components/layout/ScrollSequenceBg";
import SiteShell from "@/components/layout/SiteShell";
import ProductCategorySections from "@/components/product/ProductCategorySections";
import ProductCard from "@/components/product/ProductCard";
import { sellsOnline } from "@/lib/channels";
import { getPageVisibility } from "@/lib/server/pageVisibility";
import { getPublicProducts } from "@/lib/server/publicProducts";

export const metadata: Metadata = { title: "Shop | Magna Eco Bites", description: "Browse Magna Eco Bites products, starter packs and curated combos, including traditional podis, cold-pressed oils and kitchen staples packed in Chennai." };

export default async function ShopPage() {
  const [allProducts, visibility] = await Promise.all([getPublicProducts(), getPageVisibility()]);
  const open = visibility.ecommerce !== false;
  const products = open ? allProducts.filter(sellsOnline) : [];
  const offers = products.filter((product) => (product.offerItems?.length ?? 0) > 0);
  const individualProducts = products.filter((product) => (product.offerItems?.length ?? 0) === 0);
  return (
    <SiteShell>
      <ScrollSequenceBg variant="shop" />
      <section className="relative z-10 mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-14 md:py-20 lg:px-8">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-leaf sm:text-xs">Shop</p>
        <h1 className="type-page-title mt-2 text-forest sm:mt-3">All <span className="italic text-leaf">products</span></h1>
        {!open ? (
          <p className="mt-8 rounded-[1.5rem] bg-sand/60 p-8 text-center text-ink/65 sm:mt-12">Our shop is being updated right now. Please check back soon.</p>
        ) : products.length === 0 ? (
          <p className="mt-8 rounded-[1.5rem] bg-sand/60 p-8 text-center text-ink/65 sm:mt-12">Our new batch is being packed. Check back very soon.</p>
        ) : (
          <>
            {offers.length > 0 && (
              <section aria-labelledby="starter-combo-title" className="mt-10 sm:mt-14">
                <div className="max-w-2xl">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-leaf sm:text-xs">Curated bundles</p>
                  <h2 id="starter-combo-title" className="type-content-title mt-2 text-forest">Starter &amp; Combo Packs</h2>
                  <p className="mt-3 text-sm leading-relaxed text-ink/65 sm:text-base">
                    Explore curated bundles from our product range. Open a pack to see what’s included and choose an available pack size.
                  </p>
                </div>
                <ul className="mt-6 grid gap-5 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
                  {offers.map((product) => (
                    <li key={product.id}>
                      <ProductCard product={product} page="ecommerce" />
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {individualProducts.length > 0 && (
              <section aria-label="Individual products" className={offers.length > 0 ? "mt-14" : ""}>
                {offers.length > 0 && (
                  <h2 className="type-section-title mb-6 text-forest">Shop individual products</h2>
                )}
                <ProductCategorySections products={individualProducts} page="ecommerce" groupByCategory={false} />
              </section>
            )}
          </>
        )}
      </section>
    </SiteShell>
  );
}
