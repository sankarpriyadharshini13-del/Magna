import type { SVGProps } from "react";

/**
 * Flat, full-colour document icons for the export page's
 * "Registrations and consignment documents" grid.
 *
 * Drawn in the same style as the reference artwork from pngegg / FlatPNG
 * (gradient fills, soft outlines, layered shading) instead of the thin
 * line-art ticks the grid used before. They are self-contained SVG so they
 * stay crisp at any size and never hotlink a third-party CDN.
 *
 * The two Indian statutory marks (FSSAI, MSME) do not use these — those
 * cards show their official logo artwork, see `components/ui/CertificationMarks`.
 */

const base: SVGProps<SVGSVGElement> = {
  width: 48,
  height: 48,
  viewBox: "0 0 48 48",
  fill: "none",
  xmlns: "http://www.w3.org/2000/svg",
  "aria-hidden": true,
  focusable: false,
};
type P = SVGProps<SVGSVGElement>;

/** Health Certificate — paper certificate with a green medical badge. */
export const HealthCertificateIcon = (p: P) => (
  <svg {...base} {...p}>
    <defs>
      <linearGradient id="meb-health-doc" x1="14" y1="4" x2="36" y2="42" gradientUnits="userSpaceOnUse">
        <stop stopColor="#FFFDF8" />
        <stop offset="1" stopColor="#F3ECDD" />
      </linearGradient>
      <linearGradient id="meb-health-badge" x1="24" y1="24" x2="42" y2="43" gradientUnits="userSpaceOnUse">
        <stop stopColor="#3C744C" />
        <stop offset="1" stopColor="#1B3D2A" />
      </linearGradient>
    </defs>
    <rect x="12.5" y="4" width="27" height="38" rx="4.5" fill="url(#meb-health-doc)" stroke="#D8CBA8" strokeWidth="1.2" />
    <path d="M18 12.5h16M18 18.5h16M18 24.5h9" stroke="#C9BA96" strokeWidth="2.4" strokeLinecap="round" />
    <circle cx="33" cy="33" r="10" fill="url(#meb-health-badge)" stroke="#FFFDF8" strokeWidth="2.2" />
    <path d="M31.4 27.6h3.2v4.4h4.4v3.2h-4.4v4.8h-3.2v-4.8h-4.4v-3.2h4.4Z" fill="#FBF7EF" />
  </svg>
);

/** IEC (Import Export Code) — statutory document with a globe and trade arrows. */
export const ImportExportCodeIcon = (p: P) => (
  <svg {...base} {...p}>
    <defs>
      <linearGradient id="meb-iec-card" x1="8" y1="4" x2="42" y2="44" gradientUnits="userSpaceOnUse">
        <stop stopColor="#FFFDF8" />
        <stop offset="1" stopColor="#F3ECDD" />
      </linearGradient>
      <linearGradient id="meb-iec-header" x1="8" y1="6" x2="40" y2="16" gradientUnits="userSpaceOnUse">
        <stop stopColor="#3C744C" />
        <stop offset="1" stopColor="#1B3D2A" />
      </linearGradient>
      <linearGradient id="meb-iec-globe" x1="12" y1="20" x2="26" y2="36" gradientUnits="userSpaceOnUse">
        <stop stopColor="#5CB0D3" />
        <stop offset="1" stopColor="#1C5F80" />
      </linearGradient>
    </defs>
    <rect x="5.5" y="6.5" width="37" height="35" rx="5" fill="url(#meb-iec-card)" stroke="#D8CBA8" strokeWidth="1.2" />
    <path d="M10.5 6.5h27a5 5 0 0 1 5 5v4.5h-37V11.5a5 5 0 0 1 5-5Z" fill="url(#meb-iec-header)" />
    <circle cx="11.5" cy="11.2" r="1" fill="#FBF7EF" opacity=".75" />
    <circle cx="15" cy="11.2" r="1" fill="#FBF7EF" opacity=".75" />
    <circle cx="18.5" cy="11.2" r="1" fill="#FBF7EF" opacity=".75" />

    <circle cx="18" cy="28" r="8" fill="url(#meb-iec-globe)" stroke="#164C68" strokeWidth="1" />
    <ellipse cx="18" cy="28" rx="3.4" ry="8" stroke="#EAF6FB" strokeWidth="1.1" opacity=".65" />
    <path d="M10 28h16" stroke="#EAF6FB" strokeWidth="1.1" opacity=".65" strokeLinecap="round" />

    <path d="M29.5 23h8" stroke="#E8672A" strokeWidth="2.4" strokeLinecap="round" />
    <path d="m34.4 19.6 3.6 3.4-3.6 3.4" stroke="#E8672A" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M38 33.5h-8" stroke="#D9A441" strokeWidth="2.4" strokeLinecap="round" />
    <path d="m33.1 30.1-3.6 3.4 3.6 3.4" stroke="#D9A441" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);


/** APEDA — agricultural produce crate with a fresh sprout. */
export const AgriculturalExportIcon = (p: P) => (
  <svg {...base} {...p}>
    <defs>
      <linearGradient id="meb-apeda-crate" x1="8" y1="24" x2="40" y2="42" gradientUnits="userSpaceOnUse">
        <stop stopColor="#EFC169" />
        <stop offset="1" stopColor="#D9A441" />
      </linearGradient>
      <linearGradient id="meb-apeda-leaf-left" x1="14" y1="10" x2="24" y2="19" gradientUnits="userSpaceOnUse">
        <stop stopColor="#4A8A5C" />
        <stop offset="1" stopColor="#2F5A3C" />
      </linearGradient>
      <linearGradient id="meb-apeda-leaf-right" x1="24" y1="7" x2="33" y2="15" gradientUnits="userSpaceOnUse">
        <stop stopColor="#74B383" />
        <stop offset="1" stopColor="#3C744C" />
      </linearGradient>
    </defs>
    <path d="M9 26.5h30v13a3 3 0 0 1-3 3H12a3 3 0 0 1-3-3Z" fill="url(#meb-apeda-crate)" stroke="#B98A2E" strokeWidth="1.2" />
    <rect x="6.5" y="22.5" width="35" height="5.5" rx="2.75" fill="#F5D28F" stroke="#B98A2E" strokeWidth="1.2" />
    <path d="M17 29v12M24 29v12M31 29v12" stroke="#BC8C2D" strokeWidth="1.2" strokeLinecap="round" opacity=".55" />

    <path d="M24 23c0-5.4 0-9.4 0-14" stroke="#2F5A3C" strokeWidth="2.4" strokeLinecap="round" />
    <path d="M24 17.6c-5.4 0-8.5-2.4-9.6-6.6 5.4-.6 8.7 1.6 9.6 6.6Z" fill="url(#meb-apeda-leaf-left)" stroke="#1B3D2A" strokeWidth=".8" />
    <path d="M24 13.8c4.3 0 7.3-2.2 8.4-6-5-.6-8.1 1.4-8.4 6Z" fill="url(#meb-apeda-leaf-right)" stroke="#1B3D2A" strokeWidth=".8" />
  </svg>
);

/** Phytosanitary / fumigation / Certificate of Origin — leaf inside an official seal. */
export const PhytosanitarySealIcon = (p: P) => (
  <svg {...base} {...p}>
    <defs>
      <linearGradient id="meb-phyto-seal" x1="10" y1="10" x2="38" y2="40" gradientUnits="userSpaceOnUse">
        <stop stopColor="#EFC169" />
        <stop offset="1" stopColor="#C9922F" />
      </linearGradient>
      <linearGradient id="meb-phyto-leaf" x1="21" y1="16" x2="31" y2="29" gradientUnits="userSpaceOnUse">
        <stop stopColor="#5DA36F" />
        <stop offset="1" stopColor="#22492F" />
      </linearGradient>
    </defs>
    <circle cx="24" cy="24" r="20" fill="#D9A441" opacity=".16" />
    <circle cx="24" cy="24" r="18" stroke="#D9A441" strokeWidth="1.6" strokeDasharray="1.4 3.2" opacity=".9" />
    <circle cx="24" cy="24" r="15.4" fill="url(#meb-phyto-seal)" stroke="#B98A2E" strokeWidth="1.2" />
    <circle cx="24" cy="24" r="12.2" fill="#FFFDF8" stroke="#D9A441" strokeWidth="1.1" />
    <path
      d="M30.6 16.6c.9 6.6-3.3 11.6-10.2 12.4-.9-6.6 3.3-11.6 10.2-12.4Z"
      fill="url(#meb-phyto-leaf)"
      stroke="#1B3D2A"
      strokeWidth=".8"
    />
    <path d="M21.2 28.2c2.4-3.2 5.2-5.8 8.4-7.6" stroke="#FBF7EF" strokeWidth="1.2" strokeLinecap="round" opacity=".75" />
  </svg>
);
