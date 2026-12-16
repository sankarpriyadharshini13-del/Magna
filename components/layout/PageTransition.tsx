"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** Subtle route-change entrance animation shared across every storefront page. */
export default function PageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <div key={pathname} className="animate-page-enter">
      {children}
    </div>
  );
}
