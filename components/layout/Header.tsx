"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Logo from "@/components/ui/Logo";
import { ArrowIcon, BagIcon, ChevronIcon, CloseIcon, LogOutIcon, MenuIcon, PackageIcon, SearchIcon, StoreIcon, UserIcon } from "@/components/ui/Icons";
import { site } from "@/data/site";
import { useCart } from "@/context/CartContext";
import { useUI, type Panel } from "@/context/UIContext";
import { useAuth } from "@/context/AuthContext";

export default function Header() {
  const pathname = usePathname();
  const { open, close, panel } = useUI();
  const { count, hydrated, announcement } = useCart();
  const { user, signOut, isAdmin } = useAuth();
  const [scrolled, setScrolled] = useState(false);
  const [hash, setHash] = useState("");
  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);
  const accountBtnRef = useRef<HTMLButtonElement>(null);
  const menuOpen = panel === "menu";

  /** Any panel opening dismisses the signed-in account dropdown first. */
  const openPanel = (p: Exclude<Panel, null>) => {
    setAccountOpen(false);
    open(p);
  };

  useEffect(() => {
    let frame = 0;
    // Scroll events fire many times per frame; doing the state check once per animation frame keeps
    // the sticky header from adding work while the page is scrolling.
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        setScrolled(window.scrollY > 8);
      });
    };
    const onHash = () => setHash(window.location.hash);
    onScroll();
    onHash();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("hashchange", onHash);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("hashchange", onHash);
    };
  }, []);
  useEffect(() => { if (menuOpen) close(); /* close menu on navigation */ // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // The account dropdown closes on navigation and after signing out.
  useEffect(() => { setAccountOpen(false); }, [pathname, user?.id]);

  // Outside click and Escape close the signed-in account dropdown (Escape returns focus to the icon).
  useEffect(() => {
    if (!accountOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!accountRef.current?.contains(e.target as Node)) setAccountOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAccountOpen(false);
        accountBtnRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [accountOpen]);

  const isActive = (href: string) => {
    if (href.startsWith("/#")) return pathname === "/" && hash === href.slice(1);
    if (href === "/") return pathname === "/" && hash === "";
    return pathname.startsWith(href);
  };

  const navLink = (l: { href: string; label: string }, mobile = false) => (
    <Link
      key={l.href}
      href={l.href}
      aria-current={isActive(l.href) ? "page" : undefined}
      onClick={() => mobile && close()}
      className={`focus-ring whitespace-nowrap rounded-full transition-colors ${mobile ? "block px-4 py-3.5 font-display text-2xl" : "px-3 py-2 text-[15px] font-medium"} ${
        isActive(l.href) ? "bg-forest text-white" : "text-ink/75 hover:text-forest hover:bg-sand/70"
      }`}
    >
      {l.label}
    </Link>
  );

  const menuItemClass = "focus-ring flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-forest transition-colors hover:bg-sand";

  return (
    <header className={`sticky top-0 z-50 border-b transition-[background-color,border-color,box-shadow] duration-300 ${scrolled || menuOpen ? "border-leaf/10 bg-cream shadow-soft backdrop-blur-md" : "border-transparent bg-cream/70 backdrop-blur-sm"}`}>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-[70] focus:rounded-full focus:bg-forest focus:px-4 focus:py-2 focus:text-cream">
        Skip to content
      </a>
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-3 sm:gap-4 sm:px-6 sm:py-3.5 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:gap-3 lg:px-8">
        <div className="flex lg:justify-self-start">
          <Logo priority />
        </div>

        <nav
          aria-label="Primary"
          className="hidden items-center gap-0.5 lg:flex lg:justify-self-center xl:gap-1"
        >
          {site.nav.map((l) => navLink(l))}
        </nav>

        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1.5 lg:justify-self-end [&_.icon-btn]:h-9 [&_.icon-btn]:w-9 sm:[&_.icon-btn]:h-11 sm:[&_.icon-btn]:w-11">
          <button type="button" className="icon-btn" aria-label="Search products" onClick={() => openPanel("search")}>
            <SearchIcon />
          </button>
          <div ref={accountRef} className="relative">
            {/* Signed in, the trigger is one pill: the avatar plus a caret that turns to point up
                while the dropdown is open. Signed out it stays the same width as the other icon
                buttons and opens the sign-in dialog. */}
            <button
              ref={accountBtnRef}
              type="button"
              className={`focus-ring relative flex h-9 items-center rounded-full text-forest transition-colors hover:bg-sand sm:h-11 ${
                user ? "gap-1 pl-1.5 pr-1 sm:pl-2 sm:pr-1.5" : "w-9 justify-center sm:w-11"
              }`}
              aria-label={user ? `Account menu: ${user.name}` : "Sign in or create account"}
              aria-expanded={user ? accountOpen : undefined}
              aria-controls={user ? "account-menu" : undefined}
              onClick={() => {
                if (!user) return openPanel("account");
                if (panel) close(); // e.g. the mobile menu is open
                setAccountOpen((o) => !o);
              }}
            >
              <span className="relative grid place-items-center">
                <UserIcon />
                {user && <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-leaf" aria-hidden="true" />}
              </span>
              {user && (
                <ChevronIcon
                  width={14}
                  height={14}
                  className={`text-forest/55 transition-transform duration-200 ${accountOpen ? "rotate-180" : ""}`}
                />
              )}
            </button>
            {user && accountOpen && (
              <div id="account-menu" className="absolute right-0 top-full z-20 mt-2 w-60 animate-fade-in rounded-2xl border border-leaf/10 bg-white p-1.5 text-left shadow-lift">
                <div className="px-3 pb-2 pt-2">
                  <p className="truncate font-display text-lg leading-tight text-forest">{user.name}</p>
                  <p className="mt-0.5 truncate text-xs text-ink/60">{user.email}</p>
                </div>
                <div className="mx-1 mb-1 h-px bg-leaf/10" aria-hidden="true" />
                {isAdmin && (
                  <Link href="/admin" onClick={() => setAccountOpen(false)} className={menuItemClass}>
                    <StoreIcon width={18} height={18} /> Admin panel
                  </Link>
                )}
                {/* My orders is for customers; admins manage every order in the admin panel. */}
                {!isAdmin && (
                  <Link href="/orders" onClick={() => setAccountOpen(false)} className={menuItemClass}>
                    <PackageIcon width={18} height={18} /> My orders
                  </Link>
                )}
                <Link href="/account" onClick={() => setAccountOpen(false)} className={menuItemClass}>
                  <UserIcon width={18} height={18} /> Manage account
                </Link>
                <button
                  type="button"
                  className={menuItemClass}
                  onClick={async () => { setAccountOpen(false); await signOut(); }}
                >
                  <LogOutIcon width={18} height={18} /> Sign out
                </button>
              </div>
            )}
          </div>
          <button type="button" className="icon-btn relative" aria-label={`Open cart, ${hydrated ? count : 0} ${count === 1 ? "item" : "items"}`} onClick={() => openPanel("cart")}>
            <BagIcon />
            {hydrated && count > 0 && (
              <span data-testid="cart-count" className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-leaf px-1 text-[11px] font-bold text-white">
                {count}
              </span>
            )}
          </button>
          <Link href="/shop" className="focus-ring ml-1 hidden items-center gap-2 whitespace-nowrap rounded-full bg-clay px-6 py-3 text-sm font-semibold text-white shadow-soft transition-all hover:-translate-y-0.5 hover:bg-[#c9531a] hover:shadow-lift xl:inline-flex">
            Shop Now <ArrowIcon width={16} height={16} />
          </Link>
          <button type="button" className="icon-btn lg:hidden" aria-label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen} aria-controls="mobile-menu" onClick={() => (menuOpen ? close() : openPanel("menu"))}>
            {menuOpen ? <CloseIcon /> : <MenuIcon />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav id="mobile-menu" aria-label="Mobile" className="border-t border-leaf/10 bg-cream px-4 pb-8 pt-4 lg:hidden">
          {site.nav.map((l) => navLink(l, true))}
          <Link href="/shop" onClick={close} className="btn-primary mt-6 w-full">Shop Now <ArrowIcon /></Link>
        </nav>
      )}
      <p className="sr-only" role="status" aria-live="polite">{announcement}</p>
    </header>
  );
}
