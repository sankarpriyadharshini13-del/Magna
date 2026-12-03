import dynamic from "next/dynamic";
import SiteShell from "@/components/layout/SiteShell";
import Hero from "@/components/home/Hero";
import BrandStatement from "@/components/home/BrandStatement";
import Reviews from "@/components/home/Reviews";
import RateProducts from "@/components/home/RateProducts";
import { getPageVisibility } from "@/lib/server/pageVisibility";
import { getReviewStats, getReviewsPage } from "@/lib/server/publicReviews";

const FeaturedProducts = dynamic(() => import("@/components/home/FeaturedProducts"), { loading: () => <div className="h-96 bg-cream" /> });
const NaturalSourcing = dynamic(() => import("@/components/home/NaturalSourcing"), { loading: () => <div className="h-96 bg-cream" /> });
const FAQ = dynamic(() => import("@/components/home/FAQ"), { loading: () => <div className="h-96 bg-cream" /> });
const Contact = dynamic(() => import("@/components/home/Contact"), { loading: () => <div className="h-96 bg-cream" /> });

export default async function Home() {
  // The Reviews section appears only while at least one review is "Live on website" (Admin → Reviews).
  const [{ reviews }, reviewStats, visibility] = await Promise.all([getReviewsPage({ limit: 8 }), getReviewStats(), getPageVisibility()]);
  return (
    <SiteShell>
      <Hero />
      <BrandStatement />
      <NaturalSourcing />
      {visibility.ecommerce !== false && <FeaturedProducts />}
      {/* Only for the signed-in customer, and only while a delivered product still needs a rating. */}
      <RateProducts />
      <Reviews reviews={reviews} stats={reviewStats} />
      <FAQ />
      <Contact />
    </SiteShell>
  );
}
