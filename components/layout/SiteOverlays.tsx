"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useUI } from "@/context/UIContext";

const CartDrawer = dynamic(() => import("@/components/cart/CartDrawer"), { ssr: false });
const SearchDialog = dynamic(() => import("@/components/search/SearchDialog"), { ssr: false });
const CheckoutDialog = dynamic(() => import("@/components/checkout/CheckoutDialog"), { ssr: false });

const OVERLAYS = ["cart", "search", "checkout"] as const;
type Overlay = (typeof OVERLAYS)[number];

const NONE: Record<Overlay, boolean> = { cart: false, search: false, checkout: false };

/**
 * The cart, search and checkout panels are the heaviest client components on the storefront, and most
 * visits never open one. Each is downloaded the first time its panel is opened instead of on every
 * page load; after that it stays mounted, so reopening is instant.
 *
 * The sign-in dialog stays mounted from the start because it also reacts to /?signin=1.
 */
export default function SiteOverlays() {
  const { panel } = useUI();
  const [opened, setOpened] = useState<Record<Overlay, boolean>>(NONE);

  useEffect(() => {
    if (!panel || panel === "menu" || panel === "account") return;
    const key = panel as Overlay;
    setOpened((o) => (o[key] ? o : { ...o, [key]: true }));
  }, [panel]);

  return (
    <>
      {opened.cart && <CartDrawer />}
      {opened.search && <SearchDialog />}
      {opened.checkout && <CheckoutDialog />}
    </>
  );
}
