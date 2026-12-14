import ScrollSequenceBg from "@/components/layout/ScrollSequenceBg";
import SiteShell from "@/components/layout/SiteShell";
import Hero from "@/components/home/Hero";
import BrandStatement from "@/components/home/BrandStatement";
import NaturalSourcing from "@/components/home/NaturalSourcing";
import FeaturedProducts from "@/components/home/FeaturedProducts";
import Reviews from "@/components/home/Reviews";
import RateProducts from "@/components/home/RateProducts";
import FAQ from "@/components/home/FAQ";
import Contact from "@/components/home/Contact";
import { getPageVisibility } from "@/lib/server/pageVisibility";
import { getReviewStats, getReviewsPage } from "@/lib/server/publicReviews";

export default async function Home() {
  // The Reviews section appears only while at least one review is "Live on website" (Admin → Reviews).
  const [{ reviews }, reviewStats, visibility] = await Promise.all([getReviewsPage({ limit: 8 }), getReviewStats(), getPageVisibility()]);
  return (
    <SiteShell>
      <ScrollSequenceBg variant="home" />
      <div className="relative z-10">
        <Hero />
        <BrandStatement />
        <NaturalSourcing />
        {visibility.ecommerce !== false && <FeaturedProducts />}
        {/* Only for the signed-in customer, and only while a delivered product still needs a rating. */}
        <RateProducts />
        <Reviews reviews={reviews} stats={reviewStats} />
        <FAQ />
        <Contact />
      </div>
    </SiteShell>
  );
}
