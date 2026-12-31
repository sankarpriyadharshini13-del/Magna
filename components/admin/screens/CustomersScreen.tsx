"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { downloadXlsx } from "@/lib/admin/excel";
import { fmtCsvDate, fmtDate, fmtDateTime, fmtMonthYear, initials, maskEmail, maskPhone } from "@/lib/admin/format";
import { customerCity, customerStats, orderTone, orderTotal } from "@/lib/admin/logic";
import { useAdminData } from "@/lib/admin/store";
import type { OrderChannel } from "@/lib/admin/types";
import { formatInr } from "@/lib/format";
import { Badge, PromptModal, Topbar } from "../ui";
import SelectDropdown from "@/components/ui/SelectDropdown";

const tagTone = { VIP: "yellow", Repeat: "green", New: "blue" } as const;
const PAGE = 10;

function pageList(cur: number, total: number): (number | "…")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  if (cur <= 4) return [1, 2, 3, 4, 5, "…", total];
  if (cur >= total - 3) return [1, "…", total - 4, total - 3, total - 2, total - 1, total];
  return [1, "…", cur - 1, cur, cur + 1, "…", total];
}

type TagFilter = "All" | "Repeat" | "VIP" | "New";
const TAG_FILTERS: TagFilter[] = ["All", "Repeat", "VIP", "New"];

type OrdersFilter = "all" | "0" | "1" | "2+" | "5+";
const ORDERS_FILTERS: { id: OrdersFilter; label: string }[] = [
  { id: "all", label: "Any order count" },
  { id: "0", label: "No orders (0)" },
  { id: "1", label: "1 order" },
  { id: "2+", label: "2+ orders (Repeat)" },
  { id: "5+", label: "5+ orders" },
];

type SortBy = "recent" | "spent" | "orders" | "name";
const SORT_OPTIONS: { id: SortBy; label: string }[] = [
  { id: "recent", label: "Last order (newest)" },
  { id: "spent", label: "Total spent (high to low)" },
  { id: "orders", label: "Most orders" },
  { id: "name", label: "Name (A–Z)" },
];

const CHANNELS: { id: OrderChannel; label: string }[] = [
  { id: "ecommerce", label: "Ecommerce" },
  { id: "distributors", label: "Distributors" },
  { id: "export", label: "Export" },
];

const matchesTagFilter = (orders: number, tag: "VIP" | "Repeat" | "New", filter: TagFilter) => {
  if (filter === "All") return true;
  if (filter === "Repeat") return orders >= 2;
  if (filter === "VIP") return tag === "VIP";
  return tag === "New";
};

const matchesOrdersFilter = (orders: number, filter: OrdersFilter) => {
  if (filter === "all") return true;
  if (filter === "0") return orders === 0;
  if (filter === "1") return orders === 1;
  if (filter === "2+") return orders >= 2;
  return orders >= 5;
};

export default function CustomersScreen() {
  const router = useRouter();
  const { data, mutate, now, label } = useAdminData();
  const [query, setQuery] = useState("");
  const [channel, setChannel] = useState<"all" | OrderChannel>("all");
  const [tagFilter, setTagFilter] = useState<TagFilter>("All");
  const [ordersFilter, setOrdersFilter] = useState<OrdersFilter>("all");
  const [locationQuery, setLocationQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortBy>("recent");
  const [filterOpen, setFilterOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  const [page, setPage] = useState(1);

  const stats = useMemo(() => customerStats(data), [data]);
  // Registered customers only: the owner, invited admins and invitees are excluded.
  const shoppers = useMemo(() => data.customers.filter((c) => !c.team), [data.customers]);

  /** Which channels each customer has ordered or enquired through. */
  const channelsByCustomer = useMemo(() => {
    const m = new Map<string, Set<OrderChannel>>();
    for (const o of data.orders) {
      const set = m.get(o.customerId) ?? new Set<OrderChannel>();
      set.add(o.channel);
      m.set(o.customerId, set);
    }
    return m;
  }, [data.orders]);

  /** Customers scoped to the selected channel (or everyone when no box is active). */
  const scoped = useMemo(
    () => (channel === "all" ? shoppers : shoppers.filter((c) => channelsByCustomer.get(c.id)?.has(channel))),
    [shoppers, channelsByCustomer, channel],
  );

  const channelCounts = useMemo(() => {
    const c = { ecommerce: 0, distributors: 0, export: 0 } as Record<OrderChannel, number>;
    for (const s of channelsByCustomer.values()) {
      if (s.has("ecommerce")) c.ecommerce += 1;
      if (s.has("distributors")) c.distributors += 1;
      if (s.has("export")) c.export += 1;
    }
    return c;
  }, [channelsByCustomer]);

  const sorted = useMemo(() => {
    const copy = [...scoped];
    copy.sort((a, b) => {
      const sa = stats.get(a.id);
      const sb = stats.get(b.id);
      if (sortBy === "spent") return (sb?.spent ?? 0) - (sa?.spent ?? 0);
      if (sortBy === "orders") return (sb?.orders ?? 0) - (sa?.orders ?? 0);
      if (sortBy === "name") return a.name.localeCompare(b.name);
      return (sb?.last ?? "").localeCompare(sa?.last ?? "");
    });
    return copy;
  }, [scoped, stats, sortBy]);

  const searched = useMemo(() => {
    const q = query.trim().toLowerCase();
    const location = locationQuery.trim().toLowerCase();
    const rawWords = q ? q.split(/\s+/) : [];
    const words = rawWords.filter((w) => w !== "customer" && w !== "customers");
    return sorted.filter((c) => {
      const s = stats.get(c.id)!;
      if (!matchesOrdersFilter(s.orders, ordersFilter)) return false;
      if (location) {
        const place = [c.area, c.city, c.state].filter(Boolean).join(" ").toLowerCase();
        if (!place.includes(location)) return false;
      }
      if (!words.length) return true;
      const chLabels = CHANNELS.filter((ch) => channelsByCustomer.get(c.id)?.has(ch.id)).map((ch) => ch.label);
      const isRepeat = s.orders >= 2;
      const haystack = [
        c.name,
        c.email,
        c.phone,
        c.phone.replace(/\D/g, ""),
        c.area,
        c.city,
        c.state,
        customerCity(c),
        s.tag,
        isRepeat ? "repeat repeated returning regular buyer" : "",
        s.tag === "VIP" ? "vip top loyal" : "",
        s.tag === "New" ? "new first time" : "",
        String(s.orders),
        String(s.spent),
        ...chLabels,
        ...c.notes.map((n) => n.text),
      ]
        .filter(Boolean)
        .join(" \n ")
        .toLowerCase();
      return words.every((word) => {
        if (haystack.includes(word)) return true;
        const digits = word.replace(/\D/g, "");
        return digits.length >= 3 && c.phone.replace(/\D/g, "").includes(digits);
      });
    });
  }, [sorted, stats, query, locationQuery, ordersFilter, channelsByCustomer]);

  const tagCounts = useMemo(() => {
    const counts = { All: searched.length, Repeat: 0, VIP: 0, New: 0 } as Record<TagFilter, number>;
    for (const c of searched) {
      const s = stats.get(c.id)!;
      if (s.orders >= 2) counts.Repeat += 1;
      if (s.tag === "VIP") counts.VIP += 1;
      if (s.tag === "New") counts.New += 1;
    }
    return counts;
  }, [searched, stats]);

  const list = useMemo(
    () => searched.filter((c) => {
      const s = stats.get(c.id)!;
      return matchesTagFilter(s.orders, s.tag, tagFilter);
    }),
    [searched, stats, tagFilter],
  );

  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const curPage = Math.min(page, pages);
  const pageRows = list.slice((curPage - 1) * PAGE, curPage * PAGE);

  const activeFilters =
    (tagFilter !== "All" ? 1 : 0) +
    (channel !== "all" ? 1 : 0) +
    (ordersFilter !== "all" ? 1 : 0) +
    (locationQuery.trim() ? 1 : 0) +
    (sortBy !== "recent" ? 1 : 0);

  const clearFilters = () => {
    setTagFilter("All");
    setChannel("all");
    setOrdersFilter("all");
    setLocationQuery("");
    setSortBy("recent");
    setQuery("");
    setPage(1);
  };

  // Details stay hidden until a customer is ticked or clicked; the same checkbox (or the × in the
  // panel) clears the selection again, and the details card is not rendered at all while nothing is
  // selected — so there is no empty box taking up half the page.
  const toggleSelected = (id: string) => setSelectedId((cur) => (cur === id ? null : id));
  const active = scoped.find((c) => c.id === selectedId) ?? null;
  const st = active ? stats.get(active.id) : undefined;
  const history = useMemo(
    () => (active ? data.orders.filter((o) => o.customerId === active.id) : []),
    [active, data.orders],
  );

  const favourite = useMemo(() => {
    const units = new Map<string, number>();
    for (const o of history) for (const i of o.items) units.set(i.name, (units.get(i.name) ?? 0) + i.qty);
    return [...units.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "—";
  }, [history]);

  /* summary cards */
  const total = scoped.length;
  const repeat = scoped.filter((c) => (stats.get(c.id)?.orders ?? 0) >= 2).length;
  const totalSpent = scoped.reduce((s, c) => s + (stats.get(c.id)?.spent ?? 0), 0);
  const totalOrders = scoped.reduce((s, c) => s + (stats.get(c.id)?.orders ?? 0), 0);
  const newThisMonth = scoped.filter((c) => {
    const d = new Date(c.since);
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  }).length;
  const cityCount = new Map<string, number>();
  for (const c of scoped) if (c.city) cityCount.set(c.city, (cityCount.get(c.city) ?? 0) + 1);
  const topCity = [...cityCount.entries()].sort((a, b) => b[1] - a[1])[0];

  const exportExcel = () => {
    const channelsOf = (id: string) =>
      CHANNELS.filter((c) => channelsByCustomer.get(id)?.has(c.id))
        .map((c) => c.label)
        .join(" · ");
    downloadXlsx(
      "customers",
      "Customers",
      [
        ["Name", "Phone", "Email", "Area", "City", "State", "Orders", "Total spent (INR)", "Last order", "Customer since", "Tag", "Channels", "Notes"],
        ...list.map((c) => {
          const s = stats.get(c.id)!;
          return [
            c.name,
            c.phone,
            c.email,
            c.area ?? "",
            c.city,
            c.state,
            s.orders,
            s.spent,
            s.last ? fmtCsvDate(s.last) : "",
            fmtCsvDate(c.since),
            s.tag,
            channelsOf(c.id),
            c.notes.map((n) => n.text.replace(/\\?\r?\n+/g, " ").trim()).join(" · "),
          ];
        }),
      ],
      { wrapCols: [12] },
    );
  };

  return (
    <>
      <Topbar title="Customers" subtitle="Who is buying, how often, and from where">
        <input
          className="adm-search"
          placeholder="Search name, phone, city, repeat, VIP..."
          aria-label="Search customers"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setPage(1); }}
        />
        <button
          type="button"
          className={`adm-btn lg${activeFilters ? " pri" : ""}`}
          aria-expanded={filterOpen}
          aria-controls="customer-filters"
          onClick={() => setFilterOpen((open) => !open)}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M4 6h16M7 12h10M10 18h4" strokeLinecap="round" />
          </svg>
          Filters
          {activeFilters > 0 && (
            <span
              style={{
                display: "inline-grid", placeItems: "center", minWidth: 18, height: 18, padding: "0 5px",
                borderRadius: 99, background: "rgba(255,255,255,.25)", color: "#fff", fontSize: 11, fontWeight: 700,
              }}
            >
              {activeFilters}
            </span>
          )}
        </button>
        <button type="button" className="adm-btn lg" onClick={exportExcel} disabled={!list.length}>Export Excel</button>
      </Topbar>

      {filterOpen && (
        <section id="customer-filters" className="adm-card" style={{ marginBottom: 14 }} aria-label="Customer filters">
          <div className="adm-card-h" style={{ marginBottom: 10 }}>
            <h2>Filter customers</h2>
            <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span className="adm-muted">{list.length} of {shoppers.length} customers</span>
              <button type="button" className="adm-btn sm" onClick={clearFilters} disabled={!activeFilters && !query.trim()}>Clear filters</button>
            </span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(165px, 1fr))", gap: 12 }}>
            <div className="adm-fg" style={{ marginBottom: 0 }}>
              <label className="adm-fl" htmlFor="cf-tag">Customer type</label>
              <SelectDropdown
                id="cf-tag"
                variant="admin"
                value={tagFilter}
                options={TAG_FILTERS.map((t) => ({ value: t, label: t === "All" ? "All customers" : t === "Repeat" ? "Repeated" : t }))}
                onChange={(v) => setTagFilter(v as TagFilter)}
              />
            </div>
            <div className="adm-fg" style={{ marginBottom: 0 }}>
              <label className="adm-fl" htmlFor="cf-channel">Channel</label>
              <SelectDropdown
                id="cf-channel"
                variant="admin"
                value={channel}
                options={[{ value: "all", label: "All channels" }, ...CHANNELS.map((c) => ({ value: c.id, label: c.label }))]}
                onChange={(v) => setChannel(v as "all" | OrderChannel)}
              />
            </div>
            <div className="adm-fg" style={{ marginBottom: 0 }}>
              <label className="adm-fl" htmlFor="cf-orders">Orders</label>
              <SelectDropdown
                id="cf-orders"
                variant="admin"
                value={ordersFilter}
                options={ORDERS_FILTERS.map((o) => ({ value: o.id, label: o.label }))}
                onChange={(v) => setOrdersFilter(v as OrdersFilter)}
              />
            </div>
            <div className="adm-fg" style={{ marginBottom: 0 }}>
              <label className="adm-fl" htmlFor="cf-location">City / State / Area</label>
              <input
                id="cf-location"
                className="adm-in"
                placeholder="e.g. Chennai, Tamil Nadu"
                value={locationQuery}
                onChange={(e) => setLocationQuery(e.target.value)}
              />
            </div>
            <div className="adm-fg" style={{ marginBottom: 0 }}>
              <label className="adm-fl" htmlFor="cf-sort">Sort by</label>
              <SelectDropdown
                id="cf-sort"
                variant="admin"
                value={sortBy}
                options={SORT_OPTIONS.map((o) => ({ value: o.id, label: o.label }))}
                onChange={(v) => setSortBy(v as SortBy)}
              />
            </div>
          </div>
          <p className="adm-muted" style={{ marginTop: 10 }}>
            Search by name, phone, email, city, area, notes, or type keywords like “repeated customers”, “VIP”, or “new”.
          </p>
        </section>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12, marginBottom: 14 }}>
        {CHANNELS.map((c) => {
          const active = channel === c.id;
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={active}
              onClick={() => setChannel(active ? "all" : c.id)}
              style={{
                textAlign: "left", padding: "14px 16px", borderRadius: 14, cursor: "pointer",
                border: `1.5px solid ${active ? "var(--forest, #3b5a3a)" : "rgba(59,90,58,.16)"}`,
                background: active ? "rgba(59,90,58,.07)" : "var(--card, #fff)",
              }}
            >
              <span style={{ display: "block", fontSize: 15, fontWeight: 700, color: "var(--ink)" }}>{c.label}</span>
              <span style={{ display: "block", fontSize: 22, fontWeight: 700, color: active ? "var(--forest, #3b5a3a)" : "var(--ink)" }}>{channelCounts[c.id]}</span>
            </button>
          );
        })}
      </div>

      <div className="adm-kpis p-kpis">
        <div className="adm-kpi">
          <div className="l">Total customers</div><div className="v">{total}</div>
          <div className="d">{newThisMonth ? `▲ ${newThisMonth} this month` : "No new customers this month"}</div>
        </div>
        <div className="adm-kpi">
          <div className="l">Repeat customers</div><div className="v">{total ? Math.round((repeat / total) * 100) : 0}%</div>
          <div className="d">{repeat} bought again</div>
        </div>
        <div className="adm-kpi">
          <div className="l">Avg. lifetime value</div><div className="v">{formatInr(total ? Math.round(totalSpent / total) : 0)}</div>
          <div className="d">{total ? (totalOrders / total).toFixed(1) : "0"} orders each</div>
        </div>
        <div className="adm-kpi">
          <div className="l">Top city</div><div className="v">{topCity?.[0] ?? "—"}</div>
          <div className="d">{topCity ? `${Math.round((topCity[1] / total) * 100)}% of customers` : ""}</div>
        </div>
      </div>

      <div className="adm-chips" role="tablist" aria-label="Filter customers by type">
        {TAG_FILTERS.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tagFilter === t}
            className={`adm-chip${tagFilter === t ? " on" : ""}`}
            onClick={() => { setTagFilter(t); setPage(1); }}
          >
            {t} <em>{tagCounts[t]}</em>
          </button>
        ))}
        {(activeFilters > 0 || query.trim()) && (
          <button type="button" className="adm-btn sm" style={{ marginLeft: "auto" }} onClick={clearFilters}>
            Clear filters
          </button>
        )}
      </div>

      <div className={`c-wrap ${active ? "open" : "closed"}`}>
        <section className="adm-card">
          <div className="adm-scroll">
            <table className="adm-table adm-table-readable">
              <thead>
                <tr>
                  <th style={{ width: 30 }} aria-label="Select customer" />
                  <th>Customer</th><th className="c-city">City</th><th>Orders</th><th>Total spent</th><th>Last order</th><th>Tag</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((c) => {
                  const s = stats.get(c.id)!;
                  return (
                    <tr key={c.id} className={`click${active?.id === c.id ? " sel" : ""}`} style={{ height: 49 }} onClick={() => setSelectedId(c.id)}>
                      <td onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          className="adm-cb"
                          aria-label={`${active?.id === c.id ? "Hide" : "Show"} details for ${c.name}`}
                          checked={active?.id === c.id}
                          onChange={() => toggleSelected(c.id)}
                        />
                      </td>
                      <td><div className="p-cell"><div className="c-av">{initials(c.name)}</div><b style={{ fontWeight: 600 }}>{c.name}</b></div></td>
                      <td className="c-city" style={{ color: "#4a4f46" }}>{customerCity(c) || "—"}</td>
                      <td>{s.orders}</td>
                      <td className="b">{formatInr(s.spent)}</td>
                      <td style={{ color: "var(--muted)" }}>{s.last ? fmtDate(s.last) : "—"}</td>
                      <td><Badge tone={tagTone[s.tag]}>{s.tag}</Badge></td>
                    </tr>
                  );
                })}
                {!list.length && (
                  <tr>
                    <td colSpan={7}>
                      <div className="adm-empty">
                        {query.trim() ? `No customers match “${query}”.` : "No customers match these filters."}
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="o-page">
            <span>
              {list.length
                ? `Showing ${(curPage - 1) * PAGE + 1} to ${Math.min(curPage * PAGE, list.length)} of ${list.length} customers`
                : "Showing 0 customers"}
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

        {active && st && (
          <aside className="adm-card" aria-label="Customer details" style={{ display: "flex", flexDirection: "column" }}>
            <div className="c-head">
              <div className="c-av lg">{initials(active.name)}</div>
              <div style={{ minWidth: 0 }}>
                <h2>{active.name}</h2>
                <div className="adm-muted">{customerCity(active) ? `${customerCity(active)} · ` : ""}customer since {fmtMonthYear(active.since)}</div>
              </div>
              <span style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 6 }}><Badge tone={tagTone[st.tag]}>{st.tag}</Badge><button type="button" className="adm-x" aria-label="Close customer details" title="Close" onClick={() => setSelectedId(null)}>×</button></span>
            </div>
            <div className="adm-row2 adm-fg">
              <div><div className="adm-fl">Phone</div><input className="adm-in" readOnly aria-label="Phone" value={maskPhone(active.phone)} /></div>
              <div><div className="adm-fl">Email</div><input className="adm-in" readOnly aria-label="Email" value={maskEmail(active.email)} /></div>
            </div>
            <div className="adm-row2 adm-fg">
              <div className="c-stat"><div className="l">Lifetime value</div><div className="v">{formatInr(st.spent)}</div></div>
              <div className="c-stat"><div className="l">Favourite</div><div className="v" style={{ fontSize: 16, lineHeight: "28px" }}>{favourite}</div></div>
            </div>

            <div className="adm-card-h" style={{ marginBottom: 4 }}><h2>Order history</h2><span>{history.length} order{history.length === 1 ? "" : "s"}</span></div>
            <div className="c-hist">
              {history.map((o) => (
                <div className="c-hist-r" key={o.number} onClick={() => router.push(`/admin/orders?order=${o.number}`)} role="link" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && router.push(`/admin/orders?order=${o.number}`)}>
                  <span><b>#{label(o.number)}</b> · {fmtDate(o.placedAt)}</span>
                  <span><b style={{ fontWeight: 600 }}>{formatInr(orderTotal(o))}</b> · <Badge tone={orderTone(o.status)}>{o.status}</Badge></span>
                </div>
              ))}
              {!history.length && <div className="adm-empty" style={{ padding: "12px 0" }}>No orders yet.</div>}
            </div>

            {active.notes.length > 0 && (
              <div style={{ marginTop: 10 }}>
                <div className="adm-fl">Notes</div>
                {active.notes.map((n) => (
                  <div className="c-note" key={n.id}>{n.text}<small>{fmtDateTime(n.at)}</small></div>
                ))}
              </div>
            )}

            <div className="p-btns" style={{ marginTop: "auto", paddingTop: 16 }}>
              <button className="adm-btn pri lg" onClick={() => router.push(`/admin/orders?q=${encodeURIComponent(active.name)}`)}>View all orders</button>
              <button className="adm-btn lg" onClick={() => setNoteOpen(true)}>Add note</button>
            </div>
          </aside>
        )}
      </div>

      {noteOpen && active && (
        <PromptModal
          title={`Add note · ${active.name}`}
          label="Note"
          multiline
          placeholder="e.g. Prefers delivery after 6 PM"
          confirmLabel="Save note"
          validate={(v) => (v.trim() ? null : "Write a note first.")}
          onSubmit={(v) => mutate(`/api/admin/customers/${active.id}/notes`, "POST", { text: v }, "Note added.")}
          onClose={() => setNoteOpen(false)}
        />
      )}
    </>
  );
}
