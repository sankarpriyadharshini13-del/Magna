import type { Metadata } from "next";
import SiteShell from "@/components/layout/SiteShell";
import Reveal from "@/components/home/Reveal";
import SectionHeading from "@/components/home/SectionHeading";
import { GrindingStoneIcon, LandscapeIcon, ShieldIcon } from "@/components/ui/Icons";
import { team } from "@/data/brand";

export const metadata: Metadata = {
  title: "About Us | Magna Eco Bites",
  description: "Magna Eco Bites crafts authentic, stone-ground South Indian pantry staples in small batches in Kolathur, Chennai. Pure, natural and made the traditional way.",
};

const principles = [
  {
    Icon: LandscapeIcon,
    title: "Direct Farm Sourcing",
    body: "We partner closely with trusted farmers across Tamil Nadu to procure pure, unrefined ingredients straight from the harvest.",
  },
  {
    Icon: GrindingStoneIcon,
    title: "Traditional Stone Grinding",
    body: "By slowly stone-grinding our spices and lentils, we lock in natural essential oils, rich aroma, and authentic texture without heat damage.",
  },
  {
    Icon: ShieldIcon,
    title: "100% Natural & Pure",
    body: "Zero artificial preservatives, zero synthetic colours, and zero hidden fillers. Just clean, natural ingredients.",
  },
];

export default function AboutPage() {
  return (
    <SiteShell>
      {/* Hero */}
      <section className="relative overflow-hidden bg-cream py-16 sm:py-20 md:py-24">
        <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-20 h-96 w-96 rounded-full bg-honey/20 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -left-20 bottom-0 h-80 w-80 rounded-full bg-leaf/10 blur-3xl" />

        <div className="relative mx-auto max-w-4xl px-4 text-center sm:px-6 lg:px-8">
          <Reveal>
            <span className="inline-flex items-center gap-2 rounded-full border border-leaf/30 bg-white/70 px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-leaf shadow-sm backdrop-blur">
              <span className="h-2 w-2 rounded-full bg-leaf" aria-hidden="true" />
              About Magna Eco Bites
            </span>

            <h1 className="type-page-title mt-6 text-forest">
              Pure Nature. <span className="italic text-clay">Powerful You.</span>
            </h1>

            <p className="mx-auto mt-6 max-w-3xl text-base leading-relaxed text-ink/75 sm:text-lg sm:leading-relaxed">
              At Magna Eco Bites, we believe that great food starts with patience, honesty, and respect for tradition. Rooted in Kolathur, Chennai, we craft authentic South Indian pantry staples, including stone-ground podis, unrefined sweeteners, cold-pressed oils, and wholesome grain mixes, the exact way our grandmothers made them in their own kitchens.
            </p>
          </Reveal>
        </div>
      </section>

      {/* Philosophy */}
      <section id="sourcing" className="relative bg-sand/30 py-16 sm:py-20 md:py-24">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-forest/10 to-transparent" />
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <SectionHeading
              align="center"
              eyebrow="Our Philosophy"
              title={<>Made the Slow Way, <span className="italic text-clay">On Purpose</span></>}
              lead="Modern food processing often trades flavour and nutrition for speed. We choose the opposite path. Every batch at Magna Eco Bites is prepared in small quantities under the direct supervision of our founders, ensuring freshness you can taste and trust."
            />
          </Reveal>
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {principles.map((p, i) => (
              <Reveal key={p.title} delay={i * 80} className="h-full">
                <article className="group flex h-full flex-col rounded-[2rem] border border-forest/10 bg-white p-7 shadow-soft transition-all duration-300 hover:-translate-y-1 hover:shadow-lift sm:p-8">
                  <span className="grid h-14 w-14 place-items-center rounded-2xl bg-leaf/10 text-leaf transition-colors duration-300 group-hover:bg-leaf group-hover:text-cream">
                    <p.Icon width={24} height={24} />
                  </span>
                  <h3 className="type-card-title mt-5 text-forest">{p.title}</h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-ink/70 sm:text-[15px]">{p.body}</p>
                </article>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* From our kitchen to yours + Short bio */}
      <section className="relative overflow-hidden bg-cream py-16 sm:py-20 md:py-24">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8">
          <div className="lg:col-span-6">
            <Reveal>
              <SectionHeading
                eyebrow="From Our Kitchen to Yours"
                title={<>Everyday nourishment, <span className="italic text-clay">timeless flavour</span></>}
                lead="Whether it is a spoonful of our signature Idli Podi paired with sesame oil, nutrient-rich Moringa blends, or pure country sugar for your morning filter coffee, Magna Eco Bites brings everyday nourishment and timeless South Indian flavour to homes, restaurants, and communities worldwide."
              />
            </Reveal>
          </div>

          <div className="lg:col-span-6">
            <Reveal delay={90}>
              <blockquote className="relative overflow-hidden rounded-[2rem] bg-forest p-8 text-cream shadow-lift sm:p-10 md:p-12">
                <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-honey/15 blur-2xl" />
                <div aria-hidden="true" className="pointer-events-none absolute -left-16 -bottom-16 h-48 w-48 rounded-full bg-leaf/20 blur-2xl" />
                <span aria-hidden="true" className="relative font-display text-5xl leading-none text-honey/70">“</span>
                <p className="relative mt-2 font-display text-xl leading-relaxed text-cream sm:text-2xl">
                  Magna Eco Bites brings you 100% natural, stone-ground South Indian staples crafted in small batches in Chennai. Sourced directly from Tamil Nadu farms and prepared without additives or shortcuts, we deliver pure, traditional flavours from our kitchen to yours.
                </p>
              </blockquote>
            </Reveal>
          </div>
        </div>
      </section>

      {/* Team */}
      <section className="relative bg-sand/30 py-16 sm:py-20 md:py-24">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-forest/10 to-transparent" />
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <SectionHeading
              align="center"
              eyebrow="Our team"
              title={<>The people behind <span className="italic text-clay">Magna Eco Bites</span></>}
            />
          </Reveal>
          <ul className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {team.map((m, i) => (
              <li key={m.name}>
                <Reveal delay={i * 90} className="h-full">
                  <article className="flex h-full items-center gap-4 rounded-[1.75rem] border border-forest/[0.07] bg-white p-7 shadow-soft transition-all duration-300 hover:-translate-y-1 hover:shadow-lift">
                    <span
                      className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-forest font-display text-2xl text-cream shadow-sm"
                      aria-hidden="true"
                    >
                      {m.name.charAt(0)}
                    </span>
                    <div className="min-w-0">
                      <h3 className="type-card-title text-forest">{m.name}</h3>
                      <p className="mt-1 text-[11px] font-bold uppercase tracking-[0.14em] text-leaf">{m.role}</p>
                    </div>
                  </article>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </SiteShell>
  );
}
