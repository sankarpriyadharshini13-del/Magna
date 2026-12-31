"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { DOC_CSS } from "@/lib/admin/print";
import { LOW_STOCK, attentionCount, customerStats, paymentView } from "@/lib/admin/logic";
import { startOfDay } from "@/lib/admin/format";
import { availableStock } from "@/lib/stock";
import { useAdmin } from "@/lib/admin/store";
import { useAuth } from "@/context/AuthContext";
import AdminLogin from "./AdminLogin";
import CustomersScreen from "./screens/CustomersScreen";
import DashboardScreen from "./screens/DashboardScreen";
import OrdersScreen from "./screens/OrdersScreen";
import PaymentsScreen from "./screens/PaymentsScreen";
import ProductsScreen from "./screens/ProductsScreen";
import ReviewsScreen from "./screens/ReviewsScreen";
import SettingsScreen from "./screens/SettingsScreen";

function normalizeAdminPath(path: string | null | undefined): string {
  const clean = (path ?? "/admin").split("?")[0].split("#")[0].replace(/\/+$/, "");
  if (clean.startsWith("/admin/orders")) return "/admin/orders";
  if (clean.startsWith("/admin/products")) return "/admin/products";
  if (clean.startsWith("/admin/customers")) return "/admin/customers";
  if (clean.startsWith("/admin/reviews")) return "/admin/reviews";
  if (clean.startsWith("/admin/payments")) return "/admin/payments";
  if (clean.startsWith("/admin/settings")) return "/admin/settings";
  return "/admin";
}

function AdminActiveScreen({ href }: { href: string }) {
  switch (href) {
    case "/admin/orders": return <OrdersScreen />;
    case "/admin/products": return <ProductsScreen />;
    case "/admin/customers": return <CustomersScreen />;
    case "/admin/reviews": return <ReviewsScreen />;
    case "/admin/payments": return <PaymentsScreen />;
    case "/admin/settings": return <SettingsScreen />;
    default: return <DashboardScreen />;
  }
}

const NAV: { group?: string; items: { href: string; label: string }[] }[] = [
  {
    items: [
      { href: "/admin", label: "Dashboard" },
      { href: "/admin/orders", label: "Orders" },
      { href: "/admin/products", label: "Products & Stock" },
      { href: "/admin/customers", label: "Customers" },
      { href: "/admin/reviews", label: "Reviews" },
    ],
  },
  { group: "INSIGHTS", items: [{ href: "/admin/payments", label: "Payments & Refunds" }] },
  { group: "SETUP", items: [{ href: "/admin/settings", label: "Settings" }] },
];

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="adm-loading" style={{ padding: 24 }}>
      <div className="adm-card" style={{ maxWidth: 440, textAlign: "center" }}>
        <h1 className="adm-title" style={{ fontSize: 20, marginBottom: 8 }}>{title}</h1>
        <div className="adm-muted" style={{ fontSize: 13.5, lineHeight: 1.6 }}>{children}</div>
      </div>
    </div>
  );
}

/**
 * Front-end guard for the admin area. It only decides what to *show*: every byte of admin data comes
 * from /api/admin/*, which re-checks the session and the admin role on the server.
 */
export default function AdminShell({ children }: { children: React.ReactNode }) {
  void children;
  const pathname = usePathname();
  const router = useRouter();
  const { status, errorMessage, sectionErrorMessage, retry, data, now, toasts, dismissToast } = useAdmin();
  const { user, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [activeHref, setActiveHref] = useState(() => normalizeAdminPath(pathname));

  /** Sync tab state when Next.js router navigates (e.g. router.push("/admin/orders?order=1032")). */
  useEffect(() => {
    setActiveHref(normalizeAdminPath(pathname));
    setOpen(false);
  }, [pathname]);

  /** Keep browser Back / Forward buttons in sync with instant client-side tab switches. */
  useEffect(() => {
    const onPopState = () => {
      setActiveHref(normalizeAdminPath(window.location.pathname));
      setOpen(false);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  /** Switch admin tabs instantly in-memory and update the URL without a Next.js route roundtrip. */
  const navigateTab = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    const target = normalizeAdminPath(href);
    setActiveHref(target);
    setOpen(false);
    if (window.location.pathname !== target || window.location.search) {
      window.history.pushState(null, "", target);
    }
    window.scrollTo({ top: 0 });
  };

  /** Sidebar "Sign out": end the session, then leave the admin area for the home page. */
  const signOutToHome = async () => {
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      router.replace("/");
    }
  };

  const toastLayer = (
    <div className="adm-toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`adm-toast ${t.tone}`} onClick={() => dismissToast(t.id)}>
          {t.message}
        </div>
      ))}
    </div>
  );

  // Shown while signing out so the admin sign-in screen doesn't flash before the redirect.
  if (signingOut) {
    return (
      <div className="adm">
        <div className="adm-loading">Signing out…</div>
      </div>
    );
  }

  if (status !== "ready" || !data) {
    return (
      <div className="adm">
        {status === "loading" && <div className="adm-loading">Loading…</div>}
        {status === "signed-out" && <AdminLogin />}
        {status === "forbidden" && (
          <Notice title="No admin access">
            <p>{user?.email ? <>You&apos;re signed in as <b>{user.email}</b>, which isn&apos;t an admin account.</> : "This account isn't authorised to use the admin panel."}</p>
            <div style={{ display: "flex", gap: 8, justifyContent: "center", marginTop: 14, flexWrap: "wrap" }}>
              <button type="button" className="adm-btn pri" onClick={() => signOut()}>Sign in with another account</button>
              <Link href="/" className="adm-btn">Back to the shop</Link>
            </div>
          </Notice>
        )}
        {status === "error" && (
          <Notice title="Couldn't load the admin panel">
            <p>{errorMessage}</p>
            <button type="button" className="adm-btn pri" style={{ marginTop: 14 }} onClick={retry}>Try again</button>
          </Notice>
        )}
        {toastLayer}
      </div>
    );
  }

  const badge = attentionCount(data.orders);
  // Products on the shop that are running low or have sold out (shown on the Products & Stock link).
  // Export / distributor-only items are enquiry-only, so their stock never raises a shop alert.
  const stockAlerts = data.products.filter((p) => {
    const stock = availableStock(p) ?? 0;
    return p.visible && p.channels.includes("ecommerce") && stock <= LOW_STOCK;
  });
  const soldOut = stockAlerts.filter((p) => (availableStock(p) ?? 0) <= 0).length;
  const custStats = customerStats(data);
  const newCustomers = data.customers.filter((c) => !c.team && custStats.get(c.id)?.tag === "New").length;
  const pendingReviews = data.reviews.filter((r) => !r.published).length;
  const today = startOfDay(now);
  const pendingSettlementCount = data.orders.filter((o) => {
    if (o.source === "enquiry" || o.payment.status !== "captured") return false;
    const v = paymentView(o, now);
    return Boolean(v.payout && v.payout >= today);
  }).length;
  const storeName = data.settings.store.name || "Magna Eco Bites";

  return (
    <div className="adm">
      <style dangerouslySetInnerHTML={{ __html: DOC_CSS }} />
      <div className={`adm-scrim${open ? " open" : ""}`} onClick={() => setOpen(false)} aria-hidden="true" />
      <aside className={`adm-sb${open ? " open" : ""}`} aria-label="Admin navigation">
        <div className="adm-brand">
          <div className="adm-logo" aria-hidden="true" style={data.settings.invoice.logo ? { background: `#fff url(${data.settings.invoice.logo}) center / contain no-repeat`, color: "transparent" } : undefined}>
            {storeName.charAt(0).toUpperCase()}
          </div>
          <div>
            <b>{storeName}</b>
            <span>Admin Console</span>
          </div>
        </div>
        <Link href="/" prefetch className="adm-home-link">
          <span aria-hidden="true">←</span> Home
        </Link>
        <nav className="adm-nav">
          {NAV.map((g, gi) => (
            <div key={gi} style={{ display: "contents" }}>
              {g.group && <div className="adm-nav-label">{g.group}</div>}
              {g.items.map((it) => {
                const active = activeHref === it.href;
                return (
                  <Link
                    key={it.href}
                    href={it.href}
                    prefetch={false}
                    onClick={(e) => navigateTab(e, it.href)}
                    className={`adm-nav-item${active ? " active" : ""}`}
                    aria-current={active ? "page" : undefined}
                  >
                    {it.label}
                    {it.href === "/admin/orders" && badge > 0 && <span className="adm-badge-n">{badge}</span>}
                    {it.href === "/admin/products" && stockAlerts.length > 0 && (
                      <span
                        className={`adm-badge-n ${soldOut ? "" : "warn"}`}
                        title={`${stockAlerts.length} product${stockAlerts.length === 1 ? "" : "s"} low or out of stock`}
                        aria-label={`${stockAlerts.length} stock alert${stockAlerts.length === 1 ? "" : "s"}`}
                      >
                        {stockAlerts.length}
                      </span>
                    )}
                    {it.href === "/admin/customers" && newCustomers > 0 && (
                      <span
                        className="adm-badge-n"
                        title={`${newCustomers} new customer${newCustomers === 1 ? "" : "s"}`}
                        aria-label={`${newCustomers} new customer${newCustomers === 1 ? "" : "s"}`}
                      >
                        {newCustomers}
                      </span>
                    )}
                    {it.href === "/admin/reviews" && pendingReviews > 0 && (
                      <span
                        className="adm-badge-n"
                        title={`${pendingReviews} new review${pendingReviews === 1 ? "" : "s"} awaiting approval`}
                        aria-label={`${pendingReviews} pending review${pendingReviews === 1 ? "" : "s"}`}
                      >
                        {pendingReviews}
                      </span>
                    )}
                    {it.href === "/admin/payments" && pendingSettlementCount > 0 && (
                      <span
                        className="adm-badge-n warn"
                        title={`${pendingSettlementCount} payment${pendingSettlementCount === 1 ? "" : "s"} awaiting settlement`}
                        aria-label={`${pendingSettlementCount} payment${pendingSettlementCount === 1 ? "" : "s"} pending settlement`}
                      >
                        {pendingSettlementCount}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="adm-sb-foot">
          <div className="adm-sb-card">
            <b>{data.me.name || data.me.email.split("@")[0]}</b>
            <span style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis" }}>{data.me.email}</span>
            <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={signOutToHome}
                style={{ border: "1px solid rgba(255,255,255,.2)", background: "transparent", color: "#fff", borderRadius: 8, padding: "5px 10px", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
              >
                Sign out
              </button>
            </div>
          </div>
        </div>
      </aside>

      <main className="adm-main">
        <button type="button" className="adm-menu-btn" onClick={() => setOpen(true)} aria-label="Open navigation">☰</button>
        {sectionErrorMessage && (
          <div className="adm-note" role="alert" style={{ marginBottom: 16, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <span>Couldn&apos;t refresh this section: {sectionErrorMessage}</span>
            <button type="button" className="adm-btn sm" onClick={retry}>Try again</button>
          </div>
        )}
        <AdminActiveScreen href={activeHref} />
      </main>
      {toastLayer}
    </div>
  );
}
