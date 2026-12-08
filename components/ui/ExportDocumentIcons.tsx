import type { SVGProps } from "react";

/**
 * Official-style statutory & consignment certification emblems for the Export page
 * ("Registrations and consignment documents"), sized and styled to match the FSSAI
 * and MSME registration marks in `components/ui/CertificationMarks.tsx`.
 */

const base: SVGProps<SVGSVGElement> = {
  width: 56,
  height: 56,
  viewBox: "0 0 64 64",
  fill: "none",
  xmlns: "http://www.w3.org/2000/svg",
  "aria-hidden": true,
  focusable: false,
};
type P = SVGProps<SVGSVGElement>;

/** Health Certificate — official emerald & gold food-safety health certification seal. */
export const HealthCertificateIcon = (p: P) => (
  <svg {...base} {...p}>
    <circle cx="32" cy="32" r="29" fill="#F2F8F4" stroke="#1B5E3A" strokeWidth="2.2" />
    <circle cx="32" cy="32" r="25" fill="#FFFFFF" stroke="#C99A3B" strokeWidth="1.1" strokeDasharray="2 1.8" />
    <path
      d="M32 14l12 4.6v10.2c0 8.2-5.1 15.2-12 19.2-6.9-4-12-11-12-19.2V18.6L32 14Z"
      fill="#1B5E3A"
    />
    <path
      d="M32 16.5l9.6 3.7v8.4c0 6.8-4.1 12.6-9.6 16-5.5-3.4-9.6-9.2-9.6-16v-8.4L32 16.5Z"
      fill="#267349"
    />
    <path d="M30 23.5h4v4.5h4.5v4H34v4.5h-4V32h-4.5v-4H30v-4.5Z" fill="#FFFFFF" />
    <rect x="13" y="45.5" width="38" height="9" rx="4.5" fill="#1B5E3A" stroke="#FFFFFF" strokeWidth="1.2" />
    <text
      x="32"
      y="51.6"
      textAnchor="middle"
      fill="#F7E5B7"
      fontSize="5.4"
      fontWeight="800"
      fontFamily="Arial, Helvetica, sans-serif"
      letterSpacing="0.5"
    >
      HEALTH CERT
    </text>
  </svg>
);

/** IEC (Import Export Code) — DGFT Government of India official-style blue & gold seal. */
export const ImportExportCodeIcon = (p: P) => (
  <svg {...base} {...p}>
    <circle cx="32" cy="32" r="29" fill="#EEF4FB" stroke="#123C73" strokeWidth="2.2" />
    <circle cx="32" cy="32" r="25" fill="#FFFFFF" stroke="#123C73" strokeWidth="1.1" />
    <circle cx="32" cy="27" r="12.5" fill="#184E91" />
    <ellipse cx="32" cy="27" rx="5.5" ry="12.5" stroke="#CFE2FA" strokeWidth="1.2" fill="none" />
    <path d="M19.5 27h25M21.5 21.5h21M21.5 32.5h21" stroke="#CFE2FA" strokeWidth="1.1" />
    {/* Tricolor / export ribbon */}
    <rect x="13" y="38.5" width="38" height="12.5" rx="3" fill="#123C73" stroke="#FFFFFF" strokeWidth="1.2" />
    <path d="M15 40h34v1.6H15z" fill="#E87A24" />
    <path d="M15 49.4h34V51H15z" fill="#1F7A3E" />
    <text
      x="32"
      y="47.4"
      textAnchor="middle"
      fill="#FFFFFF"
      fontSize="7"
      fontWeight="800"
      fontFamily="Arial, Helvetica, sans-serif"
      letterSpacing="0.7"
    >
      DGFT · IEC
    </text>
  </svg>
);

/** APEDA Registration — official-style green & gold agricultural export authority emblem. */
export const AgriculturalExportIcon = (p: P) => (
  <svg {...base} {...p}>
    <circle cx="32" cy="32" r="29" fill="#F2F8EE" stroke="#1E6B3B" strokeWidth="2.2" />
    <circle cx="32" cy="32" r="24.8" fill="#FFFFFF" stroke="#D19A2E" strokeWidth="1.2" />
    {/* Stylized wheat / grain & green leaf crest */}
    <path d="M32 13v22" stroke="#1E6B3B" strokeWidth="2" strokeLinecap="round" />
    <path d="M32 28c-6.5 0-11-3.4-12.5-9.2 6.6-.7 10.8 2.4 12.5 9.2Z" fill="#2B8449" />
    <path d="M32 23c6-0.2 10-3.3 11.4-8.5-6-.6-10 2.1-11.4 8.5Z" fill="#4CA364" />
    <path d="M32 18.5c-4.4 0-7.4-2.2-8.4-6 4.5-.5 7.4 1.5 8.4 6Z" fill="#D9A441" />
    <path d="M22 33.5c3 1.8 6.4 2.7 10 2.7s7-.9 10-2.7" stroke="#D19A2E" strokeWidth="1.6" strokeLinecap="round" />
    <rect x="13" y="39" width="38" height="12" rx="6" fill="#1E6B3B" stroke="#FFFFFF" strokeWidth="1.2" />
    <text
      x="32"
      y="47.3"
      textAnchor="middle"
      fill="#FFFFFF"
      fontSize="8"
      fontWeight="800"
      fontFamily="Arial, Helvetica, sans-serif"
      letterSpacing="0.9"
    >
      APEDA
    </text>
  </svg>
);

/** Phytosanitary, Fumigation & Certificate of Origin (CoO) — official gold & navy export seal. */
export const PhytosanitarySealIcon = (p: P) => (
  <svg {...base} {...p}>
    <circle cx="32" cy="32" r="29" fill="#FDF7EA" stroke="#B68222" strokeWidth="2.2" />
    <circle cx="32" cy="32" r="25" fill="#FFFFFF" stroke="#B68222" strokeWidth="1.1" strokeDasharray="2.2 1.6" />
    <circle cx="32" cy="27" r="13" fill="#FFF8E8" stroke="#1E4D36" strokeWidth="1.4" />
    <path
      d="M39.5 18.5c1.1 7.8-3.9 13.8-12 14.8-1.1-7.8 3.9-13.8 12-14.8Z"
      fill="#2A6B46"
      stroke="#1B3D2A"
      strokeWidth="0.9"
    />
    <path d="M28.2 32.2c2.8-3.8 6.2-6.8 10-9" stroke="#FBF7EF" strokeWidth="1.4" strokeLinecap="round" />
    <rect x="12" y="42" width="40" height="11" rx="5.5" fill="#1B3D2A" stroke="#D9A441" strokeWidth="1.2" />
    <text
      x="32"
      y="49.5"
      textAnchor="middle"
      fill="#F7E5B7"
      fontSize="6"
      fontWeight="800"
      fontFamily="Arial, Helvetica, sans-serif"
      letterSpacing="0.5"
    >
      PHYTO · CoO
    </text>
  </svg>
);
