"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { downloadXlsx } from "@/lib/admin/excel";
import { fmtCsvDateTime, fmtDate, initials } from "@/lib/admin/format";
import { useAdminData } from "@/lib/admin/store";
import type { Review } from "@/lib/admin/types";
import { ConfirmModal, Toggle, Topbar } from "../ui";

function Stars({ value, size = 15 }: { value: number; size?: number }) {
  return (
    <span style={{ display: "inline-flex", gap: 1, color: "#d9a441", verticalAlign: "middle" }} role="img" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <svg key={n} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill={n <= value ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round">
          <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9Z" />
        </svg>
      ))}
    </span>
  );
}

type Filter = "all" | 1 | 2 | 3 | 4 | 5;
type Visibility = "all" | "live" | "hidden";
const PAGE = 10;

function pageList(cur: number, total: number): (number | "…")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  if (cur <= 4) return [1, 2, 3, 4, 5, "…", total];
  if (cur >= total - 3) return [1, "…", total - 4, total - 3, total - 2, total - 1, total];
  return [1, "…", cur - 1, cur, cur + 1, "…", total];
}

export default function ReviewsScreen() {
  const { data, mutate, patchData, label, now } = useAdminData();
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [visibility, setVisibility] = useState<Visibility>("all");
  const [page, setPage] = useState(1);
  const [removing, setRemoving] = useState<Review | null>(null);

  const reviews = data.reviews;
  const stats = useMemo(() => {
    const total = reviews.length;
    const avg = total ? reviews.reduce((s, r) => s + r.rating, 0) / total : 0;
    const dist = [5, 4, 3, 2, 1].map((n) => ({ n, count: reviews.filter((r) => r.rating === n).length }));
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    return {
      total,
      avg,
      dist,
      fiveShare: total ? Math.round((dist[0].count / total) * 100) : 0,
      thisMonth: reviews.filter((r) => new Date(r.createdAt).getTime() >= monthStart).length,
      live: reviews.filter((r) => r.published).length,
    };
  }, [reviews, now]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return reviews.filter(
      (r) =>
        (filter === "all" || r.rating === filter) &&
        (visibility === "all" || (visibility === "live") === r.published) &&
        (!q || r.customerName.toLowerCase().includes(q) || r.message.toLowerCase().includes(q) || r.products.toLowerCase().includes(q) || label(r.orderNumber).toLowerCase().includes(q)),
    );
  }, [reviews, filter, visibility, query, label]);

  const maxCount = Math.max(1, ...stats.dist.map((d) => d.count));
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const curPage = Math.min(page, pages);
  const pageRows = list.slice((curPage - 1) * PAGE, curPage * PAGE);

  const togglePublished = async (r: Review, published: boolean) => {
    const previous = r.published;
    patchData((prev) => ({
      ...prev,
      reviews: prev.reviews.map((item) => (item.id === r.id ? { ...item, published } : item)),
    }));
    const res = await mutate(
      `/api/admin/reviews/${r.id}`,
      "PUT",
      { published },
      published ? `${r.customerName}'s review is now live on the home page.` : `${r.customerName}'s review is hidden from the website.`,
    );
    if (!res.ok) {
      patchData((prev) => ({
        ...prev,
        reviews: prev.reviews.map((item) => (item.id === r.id ? { ...item, published: previous } : item)),
      }));
    }
  };

  const exportExcel = () =>
    downloadXlsx(
      "reviews",
      "Reviews",
      [
        ["Date", "Customer", "Rating", "Review", "Order", "Products", "Live on website"],
        ...list.map((r) => [
          fmtCsvDateTime(r.createdAt),
          r.customerName,
          r.rating,
          (r.message || "").replace(/\\?\r?\n+/g, " ").replace(/\s{2,}/g, " ").trim(),
          label(r.orderNumber),
          r.products,
          r.published ? "Yes" : "No",
        ]),
      ],
      { wrapCols: [3, 5] },
    );

  return (
    <>
      <Topbar title="Reviews" subtitle="Ratings customers leave on the products they received">
        <input className="adm-search" placeholder="Search customer, review, product..." aria-label="Search reviews" value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} />
        <button type="button" className="adm-btn lg" onClick={exportExcel} disabled={!list.length}>Export Excel</button>
      </Topbar>

      <div className="adm-kpis p-kpis">
        <div className="adm-kpi">
          <div className="l">Average rating</div>
          <div className="v">{stats.total ? stats.avg.toFixed(1) : "—"} {stats.total > 0 && <Stars value={Math.round(stats.avg)} size={16} />}</div>
          <div className="d">{stats.total ? `from ${stats.total} review${stats.total === 1 ? "" : "s"}` : "No reviews yet"}</div>
        </div>
        <div className="adm-kpi"><div className="l">Total reviews</div><div className="v">{stats.total}</div><div className="d">{stats.thisMonth} this month</div></div>
        <div className="adm-kpi"><div className="l">5-star reviews</div><div className="v">{stats.fiveShare}%</div><div className="d">{stats.dist[0].count} of {stats.total}</div></div>
        <div className="adm-kpi"><div className="l">Live on website</div><div className="v">{stats.live}</div><div className="d">{stats.live ? `shown on the home page` : "Switch one on to show a Reviews section"}</div></div>
      </div>

      <div className="c-wrap" style={{ gridTemplateColumns: "300px minmax(0, 1fr)" }}>
        <section className="adm-card" aria-label="Rating breakdown">
          <div className="adm-card-h"><h2>Ratings</h2><span>click to filter</span></div>
          <button
            type="button"
            className={`adm-chip${filter === "all" ? " on" : ""}`}
            style={{ marginBottom: 12 }}
            onClick={() => { setFilter("all"); setPage(1); }}
          >
            All <em>{stats.total}</em>
          </button>
          {stats.dist.map((d) => (
            <button
              key={d.n}
              type="button"
              onClick={() => { setFilter(filter === d.n ? "all" : (d.n as Filter)); setPage(1); }}
              aria-pressed={filter === d.n}
              style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", border: 0, background: filter === d.n ? "#fbf3e0" : "transparent", borderRadius: 8, padding: "7px 6px", cursor: "pointer" }}
            >
              <span style={{ width: 34, fontWeight: 700, color: "var(--ink)", fontSize: 13, textAlign: "left" }}>{d.n} ★</span>
              <span style={{ flex: 1, height: 8, borderRadius: 9, background: "#efe8d6", overflow: "hidden" }}>
                <i style={{ display: "block", height: "100%", width: `${(d.count / maxCount) * 100}%`, background: d.n >= 4 ? "#3b5a3a" : d.n === 3 ? "#d9a441" : "#c8602b", borderRadius: 9 }} />
              </span>
              <span style={{ width: 28, textAlign: "right", fontSize: 12.5, color: "var(--muted)" }}>{d.count}</span>
            </button>
          ))}
        </section>

        <section className="adm-card" aria-label="Customer reviews">
          <div className="adm-card-h">
            <h2>{filter === "all" ? "All reviews" : `${filter}-star reviews`}</h2>
            <span>{list.length} shown</span>
          </div>
          <div className="adm-chips" role="tablist" aria-label="Filter by website visibility" style={{ marginBottom: 6 }}>
            {([["all", "All", stats.total], ["live", "Live on website", stats.live], ["hidden", "Hidden", stats.total - stats.live]] as const).map(([v, text, n]) => (
              <button key={v} type="button" role="tab" aria-selected={visibility === v} className={`adm-chip${visibility === v ? " on" : ""}`} onClick={() => { setVisibility(v); setPage(1); }}>
                {text} <em>{n}</em>
              </button>
            ))}
          </div>
          {list.length === 0 ? (
            <div className="adm-empty">
              {stats.total ? "No reviews match these filters." : "No reviews yet. A customer can rate each product in a delivered order from My orders or the home page. Every new review lands here straight away. Switch one on to show it on the website."}
            </div>
          ) : (
            <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
              {pageRows.map((r) => (
                <li key={r.id} style={{ display: "flex", gap: 12, padding: "14px 0", borderTop: "1px solid var(--line-soft)" }}>
                  <div className="c-av" style={{ width: 36, height: 36, fontSize: 14 }}>{initials(r.customerName)}</div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "4px 10px" }}>
                      <b style={{ color: "var(--ink)", fontSize: 13.5 }}>{r.customerName}</b>
                      <Stars value={r.rating} />
                      <span className="adm-muted">{fmtDate(r.createdAt)}</span>
                    </div>
                    <p style={{ margin: "6px 0 0", fontSize: 13, lineHeight: 1.55, color: r.message ? "var(--text)" : "var(--muted)", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                      {r.message || "Rating only, no message."}
                    </p>
                    <p className="adm-muted" style={{ marginTop: 6 }}>
                      <Link href={`/admin/orders?order=${r.orderNumber}`} style={{ color: "var(--forest)", fontWeight: 600 }}>Order #{label(r.orderNumber)}</Link>
                      {r.products && <> · {r.products}</>}
                    </p>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 10, flexShrink: 0 }}>
                    <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, fontWeight: 600, color: r.published ? "var(--forest)" : "var(--muted)", whiteSpace: "nowrap" }}>
                      Live on website
                      <Toggle
                        checked={r.published}
                        label={`Show ${r.customerName}'s review on the website`}
                        onChange={(v) => togglePublished(r, v)}
                      />
                    </label>
                    <button type="button" className="adm-btn sm" onClick={() => setRemoving(r)}>Remove</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div className="o-page">
            <span>
              {list.length
                ? `Showing ${(curPage - 1) * PAGE + 1} to ${Math.min(curPage * PAGE, list.length)} of ${list.length} reviews`
                : "Showing 0 reviews"}
            </span>
            <div className="o-pg">
              <button type="button" disabled={curPage === 1} onClick={() => setPage(curPage - 1)}>‹ Prev</button>
              {pageList(curPage, pages).map((p, i) =>
                p === "…" ? (
                  <button key={`e${i}`} type="button" disabled>…</button>
                ) : (
                  <button key={p} type="button" className={p === curPage ? "on" : ""} onClick={() => setPage(p)}>{p}</button>
                ),
              )}
              <button type="button" disabled={curPage === pages} onClick={() => setPage(curPage + 1)}>Next ›</button>
            </div>
          </div>
        </section>
      </div>

      {removing && (
        <ConfirmModal
          title="Remove this review?"
          body={`${removing.customerName}'s ${removing.rating}-star review for order #${label(removing.orderNumber)} will be deleted. This can't be undone.`}
          confirmLabel="Remove review"
          onConfirm={() => mutate(`/api/admin/reviews/${removing.id}`, "DELETE", undefined, "Review removed.")}
          onClose={() => setRemoving(null)}
        />
      )}
    </>
  );
}
