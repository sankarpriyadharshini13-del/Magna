import Image from "next/image";
import Link from "next/link";
import { ArrowIcon, MailIcon, PhoneIcon, PinIcon, WhatsAppIcon } from "@/components/ui/Icons";
import { site } from "@/data/site";

/* Social marks are drawn inline (stroke-matched to the icon set in ui/Icons)
   so the footer doesn't rely on emoji glyphs that render differently per OS. */
const socialBase = {
  width: 17,
  height: 17,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
  focusable: false,
};

const InstagramMark = () => (
  <svg {...socialBase}>
    <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
    <circle cx="12" cy="12" r="3.6" />
    <circle cx="16.9" cy="7.1" r="0.9" fill="currentColor" stroke="none" />
  </svg>
);

const FacebookMark = () => (
  <svg {...socialBase} fill="currentColor" stroke="none">
    <path d="M13.6 21v-7.4h2.5l.4-2.9h-2.9V8.8c0-.8.2-1.4 1.5-1.4h1.5V4.8c-.3 0-1.2-.1-2.2-.1-2.3 0-3.9 1.4-3.9 4v1.9H8v2.9h2.5V21h3.1Z" />
  </svg>
);

const WhatsAppMark = () => <WhatsAppIcon width={17} height={17} />;

const YouTubeMark = () => (
  <svg {...socialBase}>
    <rect x="2.5" y="5.5" width="19" height="13" rx="4" />
    <path d="m10 9.5 5 2.5-5 2.5v-5Z" fill="currentColor" stroke="none" />
  </svg>
);

const LinkedInMark = () => (
  <svg {...socialBase} fill="currentColor" stroke="none">
    <path d="M6.94 8.5H4.1V18h2.84V8.5Zm.18-2.64a1.64 1.64 0 1 0-3.28 0 1.64 1.64 0 0 0 3.28 0ZM19.9 12.66c0-2.8-1.5-4.32-3.7-4.32-1.7 0-2.46.94-2.88 1.6V8.5h-2.83c.04.8 0 9.5 0 9.5h2.83v-5.3c0-.28.02-.57.1-.77.23-.57.74-1.15 1.6-1.15 1.13 0 1.58.86 1.58 2.13V18h2.83l.47-5.34Z" />
  </svg>
);

const socialLinks = [
  { name: "Instagram", href: "", Icon: InstagramMark },
  { name: "Facebook", href: "", Icon: FacebookMark },
  { name: "YouTube", href: "", Icon: YouTubeMark },
  { name: "LinkedIn", href: "", Icon: LinkedInMark },
  { name: "WhatsApp", href: `https://wa.me/91${site.phone}?text=${encodeURIComponent("Hello Magna Eco Bites")}`, Icon: WhatsAppMark },
];

const exploreLinks = [...site.nav, { href: "/#contact", label: "Contact" }];

const policies = [
  { href: "/privacy", label: "Privacy Policy" },
  { href: "/terms", label: "Terms of Service" },
  { href: "/shipping", label: "Shipping Policy" },
  { href: "/refund", label: "Refund Policy" },
];

const headingClass = "text-[11px] font-bold uppercase tracking-[0.24em] text-honey";

export default function Footer() {
  return (
    <footer className="relative z-10 overflow-hidden bg-gradient-to-b from-forest to-forest-deep text-cream/70">
      {/* Honey hairline along the top edge, echoing the accents used across sections */}
      <div aria-hidden="true" className="h-px bg-gradient-to-r from-transparent via-honey/60 to-transparent" />

      {/* Decorative pattern */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[0.05]">
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: `radial-gradient(circle at 2px 2px, white 1px, transparent 0)`,
            backgroundSize: "32px 32px",
          }}
        />
      </div>
      <div aria-hidden="true" className="pointer-events-none absolute -right-32 -top-24 h-72 w-72 rounded-full bg-honey/10 blur-3xl" />

      <div className="relative mx-auto max-w-7xl px-4 pb-8 pt-12 sm:px-6 sm:pt-14 lg:px-8 lg:pt-16">
        <div className="grid grid-cols-1 items-start gap-10 sm:grid-cols-2 lg:grid-cols-12 lg:gap-x-8 xl:gap-x-10">
          {/* Brand */}
          <div className="flex flex-col items-center text-center sm:col-span-2 lg:col-span-3">
            <Link
              href="/"
              aria-label="Magna Eco Bites — Pure Nature. Powerful You., home"
              className="focus-ring inline-block rounded-2xl"
            >
              <Image
                src="/images/footer-logo.png"
                alt="Magna Eco Bites — Pure Nature. Powerful You."
                width={749}
                height={900}
                quality={95}
                sizes="(min-width: 1280px) 208px, (min-width: 1024px) 192px, (min-width: 640px) 208px, 192px"
                className="h-auto w-48 object-contain sm:w-52 lg:w-48 xl:w-52"
              />
            </Link>
            <p className="mt-3 text-xs leading-relaxed text-cream/70 sm:text-[13px] lg:whitespace-nowrap">
              Carefully prepared and packed in Chennai.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {socialLinks.map((social) =>
                social.href ? (
                  <a
                    key={social.name}
                    href={social.href}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={social.name}
                    className="focus-ring grid h-9 w-9 place-items-center rounded-full border border-cream/15 bg-cream/[0.04] text-cream/70 transition-all duration-200 hover:-translate-y-0.5 hover:border-honey/50 hover:bg-honey/10 hover:text-honey active:translate-y-0 active:scale-95"
                  >
                    <social.Icon />
                  </a>
                ) : (
                  <span
                    key={social.name}
                    aria-label={social.name}
                    className="grid h-9 w-9 place-items-center rounded-full border border-cream/15 bg-cream/[0.04] text-cream/70"
                  >
                    <social.Icon />
                  </span>
                )
              )}
            </div>
          </div>

          {/* Explore — row links with a trailing arrow, the reference footer's signature move */}
          <nav aria-label="Explore" className="sm:col-span-1 lg:col-span-3">
            <h2 className={headingClass}>Explore</h2>
            <ul className="mt-4 border-t border-cream/10">
              {exploreLinks.map((l) => (
                <li key={`${l.href}-${l.label}`}>
                  <Link
                    href={l.href}
                    className="focus-ring group flex items-center justify-between gap-3 border-b border-cream/10 py-3 text-[15px] font-medium text-cream/85 transition-colors duration-200 hover:text-honey"
                  >
                    <span>{l.label}</span>
                    <span
                      aria-hidden="true"
                      className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-cream/15 text-cream/45 transition-all duration-200 group-hover:border-honey/50 group-hover:bg-honey/10 group-hover:text-honey"
                    >
                      <ArrowIcon width={13} height={13} className="transition-transform duration-200 group-hover:translate-x-0.5" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* Policies */}
          <nav aria-label="Policies" className="sm:col-span-1 lg:col-span-2">
            <h2 className={headingClass}>Policies</h2>
            <ul className="mt-4 border-t border-cream/10">
              {policies.map((p) => (
                <li key={p.href}>
                  <Link
                    href={p.href}
                    className="focus-ring flex items-center border-b border-cream/10 py-[15.5px] text-[15px] font-medium leading-tight text-cream/80 transition-colors duration-200 hover:text-honey"
                  >
                    {p.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* Reach us — the reference footer's rounded info panel */}
          <div className="sm:col-span-2 lg:col-span-4">
            <h2 className={headingClass}>Reach us</h2>
            <div className="mt-4 rounded-2xl border border-cream/10 bg-cream/[0.04] p-5">
              <ul className="space-y-4">
                <li className="flex items-start gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-honey/12 text-honey ring-1 ring-inset ring-honey/25">
                    <PinIcon width={18} height={18} />
                  </span>
                  <a
                    href={`https://maps.google.com/?q=${encodeURIComponent(site.address)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="focus-ring min-w-0 rounded break-words text-[13px] font-semibold text-cream transition-colors duration-200 hover:text-honey"
                  >
                    {site.address}
                  </a>
                </li>
                <li className="flex items-start gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-honey/12 text-honey ring-1 ring-inset ring-honey/25">
                    <MailIcon width={18} height={18} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold text-cream">Email us</span>
                    <a
                      href={`mailto:${site.email}`}
                      className="focus-ring mt-0.5 block break-words rounded text-xs text-cream/75 transition-colors duration-200 hover:text-honey"
                    >
                      {site.email}
                    </a>
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-honey/12 text-honey ring-1 ring-inset ring-honey/25">
                    <PhoneIcon width={18} height={18} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold text-cream">Phone</span>
                    <a
                      href={`tel:+91${site.phone}`}
                      className="focus-ring mt-0.5 block rounded text-xs text-cream/65 transition-colors duration-200 hover:text-honey"
                    >
                      +91 {site.phone}
                    </a>
                  </span>
                </li>
              </ul>
              <a
                href={`https://maps.google.com/?q=${encodeURIComponent(site.address)}`}
                target="_blank"
                rel="noreferrer"
                className="focus-ring group mt-5 flex items-center justify-between gap-2 rounded border-t border-cream/10 pt-4 text-xs font-semibold text-cream/65 transition-all duration-200 hover:-translate-y-0.5 hover:text-honey active:translate-y-0 active:scale-[0.98]"
              >
                Open in Maps
                <ArrowIcon width={14} height={14} className="transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </a>
            </div>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="mt-12 flex flex-col gap-4 border-t border-cream/10 pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-cream/55">
            © {new Date().getFullYear()} Magna Eco Bites. All rights reserved.
          </p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3 text-xs">
            <a
              href="#top"
              className="focus-ring group inline-flex items-center gap-2 rounded-full font-semibold text-cream/65 transition-colors duration-200 hover:text-honey"
            >
              Back to top
              <span
                aria-hidden="true"
                className="grid h-7 w-7 place-items-center rounded-full border border-cream/15 transition-all duration-200 group-hover:border-honey/50 group-hover:bg-honey/10"
              >
                <ArrowIcon width={13} height={13} className="-rotate-90" />
              </span>
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
