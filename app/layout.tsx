import type { Metadata, Viewport } from "next";
import { Fraunces, Manrope } from "next/font/google";
import Providers from "@/context/Providers";
import { getPublicProducts } from "@/lib/server/publicProducts";
import "@/styles/tokens.css";
import "./globals.css";

const fraunces = Fraunces({ subsets: ["latin"], style: ["normal", "italic"], variable: "--font-display", display: "swap" });
const manrope = Manrope({ subsets: ["latin"], variable: "--font-body", display: "swap" });
// The brand lockup ("MAGNA ECO BITES") is set in Fraunces (--font-display), the
// site's display serif — no extra wordmark webfont is loaded for it.

export const metadata: Metadata = {
  title: "Magna Eco Bites | A Little Tradition.",
  description: "Traditional podis, cold-pressed oils and kitchen staples — carefully prepared and packed in Chennai.",
};
export const viewport: Viewport = { themeColor: "#1b3d2a", width: "device-width", initialScale: 1 };

// Storefront pages are served as static HTML and refreshed in the background instead of being
// re-rendered (and re-read from the database) on every request. The catalogue, reviews and settings
// already live in the Data Cache (see lib/server/*), and Admin → Products & Stock revalidates their
// tags, so a change still shows up right away.
export const revalidate = 60;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const products = await getPublicProducts();
  return (
    <html lang="en" className={`${fraunces.variable} ${manrope.variable}`}>
      <body className="font-body"><Providers initialProducts={products}>{children}</Providers></body>
    </html>
  );
}
