"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { downloadXlsx } from "@/lib/admin/excel";
import { fmtCsvDateTime, fmtDate, fmtDateTime, isTestPayment, maskEmail, maskPhone } from "@/lib/admin/format";
import { customerSub, orderPaid, orderTone, orderSubtotal, orderTotal, orderUnits, paymentLabel } from "@/lib/admin/logic";
import { printInvoices } from "@/lib/admin/print";
import { useAdminData } from "@/lib/admin/store";
import type { Order, OrderChannel, OrderStatus, PaymentMode } from "@/lib/admin/types";
import { formatInr } from "@/lib/format";
import OrderFormModal from "../OrderFormModal";
import InvoiceDeliveryCard from "../InvoiceDeliveryCard";
import EmailCustomerModal from "../EmailCustomerModal";
import EnquiryQuoteModal from "../EnquiryQuoteModal";
import SelectDropdown from "@/components/ui/SelectDropdown";
import { Badge, ConfirmModal, Topbar, useQueryParam } from "../ui";

const PAGE = 9;

type Filter = "All" | OrderStatus;
const FILTERS: Filter[] = ["All", "New", "Packed", "Dispatched", "Delivered", "Cancelled"];

type PaymentFilter = "all" | PaymentMode;
const PAYMENT_FILTERS: { id: PaymentFilter; label: string }[] = [
  { id: "all", label: "Any payment" },
  { id: "online", label: "Paid on the website" },
  { id: "paid", label: "Paid (added by admin)" },
  { id: "cod", label: "Cash on delivery" },
  { id: "pending", label: "Payment pending" },
  { id: "advance", label: "Advance received" },
];

const CHANNELS: { id: OrderChannel; label: string }[] = [
  { id: "ecommerce", label: "Ecommerce" },
  { id: "distributors", label: "Distributors" },
  { id: "export", label: "Export" },
];

/** Courier the shop ships with. Bulk orders can carry their own tracking link, which wins. */
const TRACK_DELIVERY_URL = "https://theprofessionalcouriertracking.com/";

const matchesFilter = (o: Order, f: Filter) => (f === "All" ? true : o.status === f);
const isTradeSampleRequest = (order: Order) =>
  order.source === "enquiry" && order.note.startsWith("Trade sample request ·");

export default function OrdersScreen() {
  const router = useRouter();
  const { data, mutate, patchData, label } = useAdminData();

  const patchOrderStatus = (
    numbers: number[],
    canMove: (o: Order) => boolean,
    nextStatus: OrderStatus,
    extra: Partial<Order> = {},
  ) => {
    const previous = new Map(
      data.orders
        .filter((o) => numbers.includes(o.number) && canMove(o))
        .map((o) => [o.number, { status: o.status, deliveredAt: o.deliveredAt, cancelReason: o.cancelReason }]),
    );
    if (!previous.size) return () => {};
    const nowIso = new Date().toISOString();
    patchData((prev) => ({
      ...prev,
      orders: prev.orders.map((o) => {
        if (!previous.has(o.number)) return o;
        return {
          ...o,
          status: nextStatus,
          ...extra,
          timeline: [...o.timeline, { label: nextStatus, at: nowIso }],
        };
      }),
    }));
    return () => {
      patchData((prev) => ({
        ...prev,
        orders: prev.orders.map((o) => {
          const old = previous.get(o.number);
          if (!old) return o;
          return {
            ...o,
            status: old.status,
            deliveredAt: old.deliveredAt,
            cancelReason: old.cancelReason,
            timeline: o.timeline.slice(0, -1),
          };
        }),
      }));
    };
  };

  const pack = async (numbers: number[]) => {
    const rollback = patchOrderStatus(numbers, (o) => o.status === "New", "Packed");
    const res = await mutate<{ packed: number; skipped: number }>("/api/admin/orders/pack", "POST", { numbers }, (r) =>
      r.packed ? `${r.packed} order${r.packed > 1 ? "s" : ""} marked packed.${r.skipped ? ` ${r.skipped} skipped.` : ""}` : "Nothing to pack. Those orders are already packed.",
    );
    if (!res.ok) rollback();
    return res;
  };
  const deliver = async (numbers: number[]) => {
    const rollback = patchOrderStatus(numbers, (o) => o.status === "Dispatched", "Delivered", { deliveredAt: new Date().toISOString() });
    const res = await mutate<{ delivered: number; skipped: number }>("/api/admin/orders/deliver", "POST", { numbers }, (r) =>
      r.delivered
        ? `${r.delivered} order${r.delivered > 1 ? "s" : ""} marked delivered. Confirmation emailed.${r.skipped ? ` ${r.skipped} skipped (not dispatched yet).` : ""}`
        : "Only dispatched orders can be marked delivered.",
    );
    if (!res.ok) rollback();
    return res;
  };
  const dispatch = async (numbers: number[]) => {
    const rollback = patchOrderStatus(numbers, (o) => o.status === "Packed", "Dispatched");
    const res = await mutate<{ dispatched: number; skipped: number }>("/api/admin/orders/dispatch", "POST", { numbers }, (r) =>
      r.dispatched
        ? `${r.dispatched} order${r.dispatched > 1 ? "s" : ""} marked dispatched.${r.skipped ? ` ${r.skipped} skipped (not packed yet).` : ""}`
        : "Only packed orders can be marked dispatched.",
    );
    if (!res.ok) rollback();
    return res;
  };
  const cancel = async (numbers: number[], reason = "") => {
    const rollback = patchOrderStatus(
      numbers,
      (o) => o.status !== "Delivered" && o.status !== "Cancelled",
      "Cancelled",
      { cancelReason: reason },
    );
    const res = await mutate<{ cancelled: number; skipped: number }>("/api/admin/orders/cancel", "POST", { numbers, reason }, (r) =>
      r.cancelled
        ? `${r.cancelled} order${r.cancelled > 1 ? "s" : ""} cancelled. Stock returned to the shop.${r.skipped ? ` ${r.skipped} skipped (already delivered or cancelled).` : ""}`
        : "Nothing to cancel. Those orders are already delivered or cancelled.",
    );
    if (!res.ok) rollback();
    return res;
  };
  const qParam = useQueryParam("q");
  const orderParam = useQueryParam("order");

  const [filter, setFilter] = useState<Filter>("All");
  const [channel, setChannel] = useState<"all" | OrderChannel>("all");
  const [query, setQuery] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>("all");
  const [productFilter, setProductFilter] = useState("all");
  const [locationQuery, setLocationQuery] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<number[]>([]);
  const [activeNo, setActiveNo] = useState<number | null>(null);
  /** "+ Add" (new) or "Edit" (order number) popup. */
  const [form, setForm] = useState<null | "new" | number>(null);
  /** Order waiting for the "Cancel order?" confirmation. */
  const [cancelTarget, setCancelTarget] = useState<number | null>(null);
  /** Order whose "Email customer" popup is open. */
  const [emailFor, setEmailFor] = useState<number | null>(null);
  /** Enquiry whose "Send a quote" popup is open. */
  const [quoteFor, setQuoteFor] = useState<number | null>(null);
  const initialised = useRef(false);
  /** Track delivery charge changes per order. */
  const [deliveryCharges, setDeliveryCharges] = useState<Record<number, number>>({});
  /** Track which orders have unsaved delivery charge changes. */
  const [modifiedDeliveryCharges, setModifiedDeliveryCharges] = useState<Set<number>>(new Set());

  const customers = useMemo(() => new Map(data.customers.map((c) => [c.id, c])), [data.customers]);

  useEffect(() => {
    if (initialised.current || qParam === undefined || orderParam === undefined) return;
    initialised.current = true;
    if (qParam) setQuery(qParam);
    // Details open only when the admin clicks an order, or follows a link to one (?order=1009).
    const fromUrl = orderParam ? Number(orderParam.replace(/\D/g, "")) : NaN;
    const target = data.orders.find((o) => o.number === fromUrl);
    if (target) {
      setActiveNo(target.number);
      setSelected([target.number]);
      if (!qParam) setPage(Math.floor(data.orders.indexOf(target) / PAGE) + 1);
    }
  }, [qParam, orderParam, data.orders]);

  /** Every product name that appears on an order, for the product filter. */
  const productNames = useMemo(() => {
    const names = new Set<string>();
    for (const o of data.orders) for (const i of o.items) if (i.name) names.add(i.name);
    return [...names].sort((a, b) => a.localeCompare(b));
  }, [data.orders]);

  /**
   * Orders that match every filter except the status chips. The chips then show honest counts for the
   * current search + filter panel, and clicking one narrows this list instead of the whole table.
   */
  const scoped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const words = q ? q.split(/\s+/) : [];
    const location = locationQuery.trim().toLowerCase();
    const from = fromDate ? new Date(`${fromDate}T00:00:00`).getTime() : null;
    const to = toDate ? new Date(`${toDate}T23:59:59.999`).getTime() : null;
    return data.orders.filter((o) => {
      if (channel !== "all" && o.channel !== channel) return false;
      if (paymentFilter !== "all" && o.paymentMode !== paymentFilter) return false;
      if (productFilter !== "all" && !o.items.some((i) => i.name === productFilter)) return false;
      const c = customers.get(o.customerId);
      if (location) {
        const place = [
          o.location.city, o.location.state, o.location.pincode, o.location.country, o.address,
          o.shipName, c?.name, c?.area, c?.city, c?.state,
        ].filter(Boolean).join(" ").toLowerCase();
        if (!place.includes(location)) return false;
      }
      const placed = new Date(o.placedAt).getTime();
      if (from != null && placed < from) return false;
      if (to != null && placed > to) return false;
      if (!words.length) return true;
      // Search all order data: order number, customer, phone/email, address & location, business,
      // payment, status, tracking and every product line (name, pack size, quantity, price).
      const haystack = [
        label(o.number), String(o.number), `#${label(o.number)}`, `#${o.number}`,
        c?.name, c?.phone, c?.email, c?.area, c?.city, c?.state,
        o.shipName, o.shipPhone, o.email, o.businessName, o.gstNumber,
        o.address, o.location.city, o.location.state, o.location.pincode, o.location.country,
        o.note, o.cancelReason, o.status, o.paymentMode, o.payment.status, o.method,
        o.payment.id, String(o.payment.refunded), String(o.amountPaid), o.kind,
        o.source, CHANNELS.find((ch) => ch.id === o.channel)?.label,
        o.tracking.transporter, o.tracking.number, o.tracking.status, o.tracking.dispatchDate,
        paymentLabel(o),
        orderPaid(o) > 0 ? "paid" : "unpaid",
        String(orderTotal(o)), String(orderPaid(o)),
        ...o.items.flatMap((i) => [i.name, i.packSize, String(i.price), String(i.qty)]),
      ].filter(Boolean).join(" \n ").toLowerCase();
      const compact = haystack.replace(/\s+/g, "");
      return words.every((word) => {
        if (haystack.includes(word) || compact.includes(word.replace(/\s+/g, ""))) return true;
        // "#MEB-1009" and "1009" both find the same order.
        const cleaned = word.replace(/^#/, "").replace(/^meb-?/, "");
        return cleaned !== word && haystack.includes(cleaned);
      });
    });
  }, [data.orders, customers, channel, paymentFilter, productFilter, locationQuery, fromDate, toDate, query, label]);

  const counts = useMemo(() => {
    const c = {} as Record<Filter, number>;
    for (const f of FILTERS) c[f] = scoped.filter((o) => matchesFilter(o, f)).length;
    return c;
  }, [scoped]);

  const channelCounts = useMemo(() => {
    const c = { ecommerce: 0, distributors: 0, export: 0 } as Record<OrderChannel, number>;
    for (const o of data.orders) c[o.channel] += 1;
    return c;
  }, [data.orders]);

  const filtered = useMemo(() => scoped.filter((o) => matchesFilter(o, filter)), [scoped, filter]);

  const activeFilters =
    (filter !== "All" ? 1 : 0) +
    (channel !== "all" ? 1 : 0) +
    (paymentFilter !== "all" ? 1 : 0) +
    (productFilter !== "all" ? 1 : 0) +
    (locationQuery.trim() ? 1 : 0) +
    (fromDate ? 1 : 0) +
    (toDate ? 1 : 0);

  const clearFilters = () => {
    setFilter("All");
    setChannel("all");
    setPaymentFilter("all");
    setProductFilter("all");
    setLocationQuery("");
    setFromDate("");
    setToDate("");
    setPage(1);
  };

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const curPage = Math.min(page, pages);
  const rows = filtered.slice((curPage - 1) * PAGE, curPage * PAGE);

  const active = data.orders.find((o) => o.number === activeNo) ?? null;
  const activeCustomer = active ? customers.get(active.customerId) : undefined;
  /** When the order was cancelled (from its timeline), for the details panel. */
  const cancelledAt = active?.timeline.find((e) => e.label === "Cancelled")?.at ?? null;

  // Ticking a checkbox selects the order and opens its details panel; clicking the row focuses that order.
  const toggleSel = (n: number) => {
    const removing = selected.includes(n);
    const next = removing ? selected.filter((x) => x !== n) : [...selected, n];
    setSelected(next);
    if (!removing) {
      setActiveNo(n);
    } else if (activeNo === n) {
      setActiveNo(next.length ? next[next.length - 1] : null);
    }
  };
  const pickRow = (n: number) => {
    setActiveNo(n);
    setSelected([n]);
  };

  const selectedOrders = data.orders.filter((o) => selected.includes(o.number));
  const selectedNew = selectedOrders.filter((o) => o.status === "New").length;
  const selectedPacked = selectedOrders.filter((o) => o.status === "Packed").length;
  const selectedDispatched = selectedOrders.filter((o) => o.status === "Dispatched").length;
  const entries = (list: Order[]) => list.map((o) => ({ order: o, customer: customers.get(o.customerId)! }));

  const exportExcel = () =>
    downloadXlsx(
      "orders",
      "Orders",
      [
        [
          "Order", "Type", "Source", "Channel", "Placed", "Business", "GST", "Customer", "Email", "Phone",
          "Address", "City", "State", "PIN", "Country", "Items", "Units",
          "Items total (INR)", "Shipping (INR)", "Delivery charge (INR)", "Discount (INR)", "Total (INR)",
          "Paid (INR)", "Balance due (INR)", "Payment", "Payment status", "Refunded (INR)", "Status",
        ],
        ...filtered.map((o) => {
          const c = customers.get(o.customerId);
          const total = orderTotal(o);
          const paid = orderPaid(o);
          const cleanAddress = (o.address || "").replace(/\\?\r?\n+/g, ", ").replace(/\s{2,}/g, " ").trim();
          return [
            label(o.number),
            o.source === "enquiry" ? "Enquiry" : o.kind === "bulk" ? "Bulk" : "Normal",
            o.source === "online" ? "Website" : o.source === "admin" ? "Added by admin" : "Enquiry",
            CHANNELS.find((ch) => ch.id === o.channel)?.label ?? o.channel,
            fmtCsvDateTime(o.placedAt),
            o.businessName,
            o.gstNumber,
            o.shipName || c?.name || "",
            o.email || c?.email || "",
            o.shipPhone || c?.phone || "",
            cleanAddress,
            o.location.city || c?.city || "",
            o.location.state || c?.state || "",
            o.location.pincode,
            o.location.country,
            o.items.map((i) => `${i.name}${i.packSize ? ` (${i.packSize})` : ""} × ${i.qty}`).join("; "),
            orderUnits(o),
            orderSubtotal(o),
            o.shipping,
            o.deliveryCharge ?? 0,
            o.discount ?? 0,
            total,
            paid,
            Math.max(0, total - paid),
            paymentLabel(o),
            o.payment.status,
            o.payment.refunded,
            o.status,
          ];
        }),
      ],
      { wrapCols: [10, 15] },
    );

  const locationOf = (o: Order) => {
    if (o.location.city) {
      return {
        main: o.location.city,
        sub: [o.location.state, o.location.pincode, o.location.country && o.location.country !== "India" ? o.location.country : ""]
          .filter(Boolean)
          .join(" · "),
      };
    }
    const c = customers.get(o.customerId);
    return c?.city ? { main: c.city, sub: c.state } : null;
  };

  return (
    <>
      <Topbar title="Orders" subtitle="Every order from the website, with payment, dispatch and packing status">
        <input
          className="adm-search"
          placeholder="Search order, customer, product, location..."
          aria-label="Search orders"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setPage(1); }}
        />
        <button
          type="button"
          className={`adm-btn lg${activeFilters ? " pri" : ""}`}
          aria-expanded={filterOpen}
          aria-controls="order-filters"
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
        <button type="button" className="adm-btn lg" onClick={exportExcel} disabled={!filtered.length}>Export Excel</button>
        <button type="button" className="adm-btn pri lg" onClick={() => setForm("new")}>+ Add</button>
      </Topbar>

      {filterOpen && (
        <section id="order-filters" className="adm-card" style={{ marginBottom: 14 }} aria-label="Order filters">
          <div className="adm-card-h" style={{ marginBottom: 10 }}>
            <h2>Filter orders</h2>
            <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span className="adm-muted">{filtered.length} of {data.orders.length} orders</span>
              <button type="button" className="adm-btn sm" onClick={clearFilters} disabled={!activeFilters}>Clear filters</button>
            </span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(165px, 1fr))", gap: 12 }}>
            <div className="adm-fg" style={{ marginBottom: 0 }}>
              <label className="adm-fl" htmlFor="of-status">Status</label>
              <SelectDropdown
                id="of-status"
                variant="admin"
                value={filter}
                options={FILTERS.map((f) => ({ value: f, label: f === "All" ? "All statuses" : f }))}
                onChange={(v) => { setFilter(v as Filter); setPage(1); }}
              />
            </div>
            <div className="adm-fg" style={{ marginBottom: 0 }}>
              <label className="adm-fl" htmlFor="of-channel">Channel</label>
              <SelectDropdown
                id="of-channel"
                variant="admin"
                value={channel}
                options={[{ value: "all", label: "All channels" }, ...CHANNELS.map((c) => ({ value: c.id, label: c.label }))]}
                onChange={(v) => { setChannel(v as "all" | OrderChannel); setPage(1); }}
              />
            </div>
            <div className="adm-fg" style={{ marginBottom: 0 }}>
              <label className="adm-fl" htmlFor="of-payment">Payment</label>
              <SelectDropdown
                id="of-payment"
                variant="admin"
                value={paymentFilter}
                options={PAYMENT_FILTERS.map((p) => ({ value: p.id, label: p.label }))}
                onChange={(v) => { setPaymentFilter(v as PaymentFilter); setPage(1); }}
              />
            </div>
            <div className="adm-fg" style={{ marginBottom: 0 }}>
              <label className="adm-fl" htmlFor="of-product">Product</label>
              <SelectDropdown
                id="of-product"
                variant="admin"
                value={productFilter}
                options={[{ value: "all", label: "All products" }, ...productNames.map((name) => ({ value: name, label: name }))]}
                onChange={(v) => { setProductFilter(v); setPage(1); }}
              />
            </div>
            <div className="adm-fg" style={{ marginBottom: 0 }}>
              <label className="adm-fl" htmlFor="of-location">Location</label>
              <input
                id="of-location"
                className="adm-in"
                placeholder="City, state, PIN or address"
                value={locationQuery}
                onChange={(e) => { setLocationQuery(e.target.value); setPage(1); }}
              />
            </div>
            <div className="adm-fg" style={{ marginBottom: 0 }}>
              <label className="adm-fl" htmlFor="of-from">Placed from</label>
              <input id="of-from" className="adm-in" type="date" value={fromDate} onChange={(e) => { setFromDate(e.target.value); setPage(1); }} />
            </div>
            <div className="adm-fg" style={{ marginBottom: 0 }}>
              <label className="adm-fl" htmlFor="of-to">Placed to</label>
              <input id="of-to" className="adm-in" type="date" value={toDate} onChange={(e) => { setToDate(e.target.value); setPage(1); }} />
            </div>
          </div>
          <p className="adm-muted" style={{ marginTop: 10 }}>
            The search box combines with these filters. Search any order number, customer, phone, product, pack
            size, location, payment or tracking detail.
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
              onClick={() => { setChannel(active ? "all" : c.id); setPage(1); }}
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

      <div className="adm-chips" role="tablist" aria-label="Filter by status">
        {FILTERS.map((f) => (
          <button key={f} type="button" role="tab" aria-selected={filter === f} className={`adm-chip${filter === f ? " on" : ""}`} onClick={() => { setFilter(f); setPage(1); }}>
            {f} <em>{counts[f]}</em>
          </button>
        ))}
      </div>

      <div className={`o-wrap ${active ? "open" : "closed"}`}>
        <section className="adm-card o-panel">
          <div className="adm-scroll">
            <table className="adm-table adm-table-readable">
              <thead>
                <tr>
                  <th style={{ width: 30 }} aria-label="Select order" />
                  <th>Order</th><th>Customer</th><th className="o-loc">Customer location</th><th>Amount</th><th>Delivery Charge</th><th className="o-pay">Payment</th><th>Status</th><th aria-label="Edit" />
                </tr>
              </thead>
              <tbody>
                {rows.map((o) => {
                  const c = customers.get(o.customerId);
                  return (
                    <tr key={o.number} className={`click${activeNo === o.number ? " sel" : ""}`} onClick={() => pickRow(o.number)} style={{ height: 46 }}>
                      <td onClick={(e) => e.stopPropagation()}>
                        <input type="checkbox" className="adm-cb" aria-label={`Select ${label(o.number)}`} checked={selected.includes(o.number)} onChange={() => toggleSel(o.number)} />
                      </td>
                      <td style={{ lineHeight: 1.25 }}>
                        <b style={{ color: "var(--ink)" }}>#{label(o.number)}</b>{o.source === "enquiry" ? <span className="o-kind">{isTradeSampleRequest(o) ? "SAMPLE REQUEST" : "ENQUIRY"}</span> : o.kind === "bulk" && <span className="o-kind">BULK</span>}
                        <span className="sub">{fmtDateTime(o.placedAt)}</span>
                      </td>
                      <td style={{ lineHeight: 1.25 }}>
                        <b style={{ fontWeight: 600, color: "var(--ink)" }}>{o.businessName || o.shipName || c?.name}</b>
                        <span className="sub">{o.businessName ? o.shipName : c && customerSub(c)}</span>
                      </td>
                      <td className="o-loc" style={{ lineHeight: 1.25 }}>
                        {(() => {
                          const loc = locationOf(o);
                          return loc ? <><span style={{ color: "var(--ink)" }}>{loc.main}</span>{loc.sub && <span className="sub">{loc.sub}</span>}</> : <span className="adm-muted">—</span>;
                        })()}
                      </td>
                      <td style={{ lineHeight: 1.25 }}>
                        <b style={{ color: "var(--ink)" }}>{formatInr(orderTotal(o))}</b>
                        <span className="sub">{orderUnits(o)} item{orderUnits(o) === 1 ? "" : "s"}</span>
                      </td>
                      <td style={{ lineHeight: 1.25 }} onClick={(e) => e.stopPropagation()}>
                        <input
                          type="text"
                          inputMode="numeric"
                          className="adm-in"
                          style={{ width: 80, height: 28, padding: "0 8px", fontSize: 12, MozAppearance: "textfield", WebkitAppearance: "none" }}
                          aria-label={`Delivery charge for ${label(o.number)}`}
                          placeholder={String(o.deliveryCharge ?? 0)}
                          value={deliveryCharges[o.number] !== undefined ? String(deliveryCharges[o.number]) : ""}
                          onChange={(e) => {
                            const val = e.target.value.replace(/\D/g, "");
                            const numVal = val === "" ? 0 : Number(val);
                            setDeliveryCharges((prev) => ({ ...prev, [o.number]: numVal }));
                            setModifiedDeliveryCharges((prev) => {
                              const next = new Set(prev);
                              if (numVal !== (o.deliveryCharge ?? 0)) {
                                next.add(o.number);
                              } else {
                                next.delete(o.number);
                              }
                              return next;
                            });
                          }}
                        />
                      </td>
                      <td className="o-pay">{paymentLabel(o)}</td>
                      <td><Badge tone={orderTone(o.status)}>{o.status}</Badge></td>
                      <td onClick={(e) => e.stopPropagation()}>
                        {modifiedDeliveryCharges.has(o.number) ? (
                          <button
                            type="button"
                            className="adm-btn sm pri"
                            aria-label={`Update delivery charge for ${label(o.number)}`}
                            onClick={() => {
                              const newDeliveryCharge = deliveryCharges[o.number] ?? 0;
                              mutate<{ number: number }>(`/api/admin/orders/${o.number}/delivery-charge`, "PUT", { delivery_charge: newDeliveryCharge }, () => {
                                setModifiedDeliveryCharges((prev) => {
                                  const next = new Set(prev);
                                  next.delete(o.number);
                                  return next;
                                });
                                // Drop the staged value so the box shows the charge now saved on the order.
                                setDeliveryCharges((prev) => {
                                  const next = { ...prev };
                                  delete next[o.number];
                                  return next;
                                });
                                return "Delivery charge updated.";
                              });
                            }}
                          >
                            Update
                          </button>
                        ) : (
                          <button type="button" className="adm-btn sm" aria-label={`Edit order ${label(o.number)}`} onClick={() => { pickRow(o.number); setForm(o.number); }}>Edit</button>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {!rows.length && (
                  <tr><td colSpan={9}><div className="adm-empty">{data.orders.length ? "No orders match your search." : "No orders yet. Click “+ Add” to add one."}</div></td></tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="o-page">
            <span>
              {filtered.length ? `Showing ${(curPage - 1) * PAGE + 1} to ${Math.min(curPage * PAGE, filtered.length)} of ${filtered.length} orders` : "Showing 0 orders"}
            </span>
            <div className="o-pg">
              <button type="button" disabled={curPage === 1} onClick={() => setPage(curPage - 1)}>‹ Prev</button>
              {pageList(curPage, pages).map((p, i) =>
                p === "…" ? <button key={`e${i}`} type="button" disabled>…</button> : (
                  <button key={p} type="button" className={p === curPage ? "on" : ""} onClick={() => setPage(p)}>{p}</button>
                ),
              )}
              <button type="button" disabled={curPage === pages} onClick={() => setPage(curPage + 1)}>Next ›</button>
            </div>
          </div>

          <div className="o-bulk">
            <b style={{ color: "var(--ink)", marginRight: 4 }}>{selected.length} order{selected.length === 1 ? "" : "s"} selected</b>
            <button className="adm-btn sm" disabled={!selected.length} onClick={() => printInvoices(entries(selectedOrders), data.settings)}>Print invoices</button>
            <button className="adm-btn pri sm sp" disabled={!selectedNew} onClick={() => pack(selected)}>Mark packed</button>
            <button className="adm-btn sm" disabled={!selectedPacked} onClick={() => dispatch(selected)}>Mark dispatched</button>
            <button className="adm-btn sm" disabled={!selectedDispatched} onClick={() => deliver(selected)}>Mark delivered</button>
          </div>
        </section>

        {active && activeCustomer && (
        <aside className="adm-card o-panel" aria-label="Order details">
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                <h2 style={{ fontFamily: "var(--font-serif)", fontSize: 19, color: "var(--ink)" }}>Order #{label(active.number)}</h2>
                <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <Badge tone={orderTone(active.status)}>{active.status}</Badge>
                  <button type="button" className="adm-x" aria-label="Close order details" onClick={() => { setActiveNo(null); setSelected([]); }}>×</button>
                </span>
              </div>
              <p className="adm-muted" style={{ margin: "4px 0 14px" }}>
                {active.source === "admin" ? "Added by admin" : active.source === "enquiry" ? "Enquiry received" : "Placed"} {fmtDateTime(active.placedAt)} ·{" "}
                {active.source === "admin"
                  ? paymentLabel(active)
                  : active.source === "enquiry"
                    ? "No payment or stock involved"
                    : isTestPayment(active.payment.id)
                      ? `Test payment via ${active.method} (no money collected)`
                      : `${active.payment.status === "pending" ? "Payment pending" : "Paid"} via ${active.method} (Razorpay)`}
                {active.source !== "enquiry" && active.kind === "bulk" && <span className="o-kind">BULK</span>}
              </p>

              {active.source === "enquiry" && (
                <div className="adm-box plain">
                  <div className="adm-box-h">
                    {isTradeSampleRequest(active)
                      ? `Trade sample request · ${active.channel === "export" ? "Export" : "Distributors"}`
                      : "Website enquiry"}
                  </div>
                  <p>
                    {isTradeSampleRequest(active)
                      ? "Review the requested SKUs and destination, then contact the buyer to arrange the sample kit. No payment or stock was involved in this request."
                      : "This is an enquiry from the Business, Distributors or Export page. No payment was taken and no stock was reserved. Reply to the customer, then move it through Packed → Dispatched → Delivered (or cancel it) to close it."}
                  </p>
                  <div className="adm-box-a">
                    <button className="adm-btn pri sm" onClick={() => setQuoteFor(active.number)} disabled={!active.email}>
                      Send quote
                    </button>
                    {!active.email && <span className="adm-muted" style={{ fontSize: 12 }}>No email address on this enquiry.</span>}
                  </div>
                </div>
              )}
              {active.status === "New" && (
                <div className="adm-box plain">
                  <div className="adm-box-h">Ready to pack</div>
                  <p>Mark it packed once every item has been scanned and boxed.</p>
                  <div className="adm-box-a">
                    <button className="adm-btn pri sm" onClick={() => pack([active.number])}>Mark packed</button>
                  </div>
                </div>
              )}
              {active.status === "Packed" && (
                <div className="adm-box plain">
                  <div className="adm-box-h">Packed · ready to dispatch</div>
                  <p>
                    Mark it dispatched once the parcel is handed to the courier. The Delivered button unlocks after
                    dispatch.
                  </p>
                  <div className="adm-box-a">
                    <button className="adm-btn pri sm" onClick={() => dispatch([active.number])}>Mark dispatched</button>
                    <a
                      className="adm-btn sm"
                      href={active.tracking.url || TRACK_DELIVERY_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ textDecoration: "none" }}
                    >
                      Track delivery <span aria-hidden="true">↗</span>
                    </a>
                  </div>
                </div>
              )}
              {active.status === "Dispatched" && (
                <div className="adm-box plain">
                  <div className="adm-box-h">Dispatched · out for delivery</div>
                  <p>
                    {active.tracking.url
                      ? "Follow the tracking link, then mark it delivered once the customer has received it. They get a delivery confirmation email."
                      : "Track the parcel with Professional Courier, then mark it delivered once the customer has received it. They get a delivery confirmation email."}
                  </p>
                  <div className="adm-box-a">
                    <button className="adm-btn pri sm" onClick={() => deliver([active.number])}>Mark delivered</button>
                    <a
                      className="adm-btn sm"
                      href={active.tracking.url || TRACK_DELIVERY_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ textDecoration: "none" }}
                    >
                      Track delivery <span aria-hidden="true">↗</span>
                    </a>
                  </div>
                </div>
              )}

              <div className="o-sec">
                <div className="adm-fl">{active.businessName ? "Business" : "Customer"}</div>
                {active.businessName && <div className="o-name">{active.businessName}</div>}
                {active.businessName && active.gstNumber && <div className="adm-muted">GST {active.gstNumber}</div>}
                <div className={active.businessName ? "" : "o-name"} style={active.businessName ? { color: "var(--ink)", marginTop: 4 } : undefined}>
                  {active.shipName || activeCustomer.name}
                </div>
                <div className="adm-muted">
                  {isTradeSampleRequest(active)
                    ? `WhatsApp: ${active.shipPhone || activeCustomer.phone} · Email: ${active.email || activeCustomer.email}`
                    : `${maskPhone(active.shipPhone || activeCustomer.phone)} · ${maskEmail(active.email || activeCustomer.email)}`}
                </div>
              </div>
              <div className="o-sec">
                <div className="adm-fl">Delivery location</div>
                <div style={{ lineHeight: 1.5 }}>
                  {[active.address, active.location.country].filter(Boolean).join(", ") || "—"}
                </div>
                {active.deliveredAt && <div className="adm-muted" style={{ marginTop: 4 }}>Delivered {fmtDateTime(active.deliveredAt)}</div>}
                {active.status === "Cancelled" && cancelledAt && <div className="adm-muted" style={{ marginTop: 4 }}>Cancelled {fmtDateTime(cancelledAt)}</div>}
                {active.status === "Cancelled" && active.cancelReason && <div className="adm-muted" style={{ marginTop: 2 }}>Reason: {active.cancelReason}</div>}
              </div>
              <div className="o-sec">
                <div className="adm-fl">Items</div>
                {active.items.map((i, index) => (
                  <div className="o-items" key={`${i.productId || i.name}:${i.packSize}:${index}`}>
                    <span>{i.name} {i.packSize} × {i.qty}</span>
                    <span style={{ fontWeight: 600 }}>{formatInr(i.price * i.qty)}</span>
                  </div>
                ))}
                {active.shipping > 0 && (
                  <div className="o-items adm-muted"><span>{active.kind === "bulk" ? "Freight" : "Shipping"}</span><span>{formatInr(active.shipping)}</span></div>
                )}
                {active.deliveryCharge > 0 && (
                  <div className="o-items adm-muted">
                    <span>
                      Delivery charge
                      {active.channel !== "ecommerce" && !active.showDeliveryCharge ? " · hidden on invoice" : ""}
                    </span>
                    <span>{formatInr(active.deliveryCharge)}</span>
                  </div>
                )}
                {active.discount > 0 && (
                  <div className="o-items adm-muted"><span>Discount</span><span>−{formatInr(active.discount)}</span></div>
                )}
                <div className="o-total"><span>Total</span><span>{formatInr(orderTotal(active))}</span></div>
                {active.paymentMode === "advance" && (
                  <>
                    <div className="o-items adm-muted"><span>Advance received</span><span>{formatInr(active.amountPaid)}</span></div>
                    <div className="o-items" style={{ color: "var(--clay)", fontWeight: 600 }}><span>Balance due</span><span>{formatInr(Math.max(0, orderTotal(active) - active.amountPaid))}</span></div>
                  </>
                )}
                {(active.paymentMode === "pending" || active.paymentMode === "cod") && orderTotal(active) > 0 && (
                  <div className="o-items" style={{ color: "var(--clay)", fontWeight: 600 }}><span>Balance due</span><span>{formatInr(orderTotal(active))}</span></div>
                )}
              </div>
              {active.channel !== "ecommerce" && <InvoiceDeliveryCard order={active} />}
              {active.kind === "bulk" && (active.boxes != null || active.totalWeight || active.tracking.transporter || active.tracking.number) && (
                <div className="o-sec">
                  <div className="adm-fl">Shipment (entered manually)</div>
                  {(active.boxes != null || active.totalWeight) && (
                    <div className="adm-muted">{[active.boxes != null && `${active.boxes} box${active.boxes === 1 ? "" : "es"}`, active.totalWeight].filter(Boolean).join(" · ")}</div>
                  )}
                  {(active.tracking.transporter || active.tracking.number) && (
                    <div style={{ color: "var(--ink)", marginTop: 2 }}>
                      {active.tracking.transporter}{active.tracking.number && ` · ${active.tracking.number}`}
                    </div>
                  )}
                  {(active.tracking.status || active.tracking.dispatchDate) && (
                    <div className="adm-muted">
                      {[active.tracking.status, active.tracking.dispatchDate && `dispatched ${fmtDate(active.tracking.dispatchDate)}`].filter(Boolean).join(" · ")}
                    </div>
                  )}
                  {active.tracking.url && (
                    <a href={active.tracking.url} target="_blank" rel="noopener noreferrer" style={{ color: "var(--clay)", fontWeight: 600, fontSize: 12.5 }}>Open tracking link</a>
                  )}
                </div>
              )}
              {active.note && (
                <div className="o-sec">
                  <div className="adm-fl">{active.source === "enquiry" ? "Enquiry details" : "Note for packing"}</div>
                  <div style={{ lineHeight: 1.5 }}>{active.note}</div>
                </div>
              )}

              <div className="o-actions">
                <button className="adm-btn" onClick={() => setForm(active.number)}>Edit order</button>
                <button className="adm-btn" onClick={() => printInvoices(entries([active]), data.settings)}>Invoice PDF</button>
                <button
                  className="adm-btn"
                  onClick={() =>
                    mutate<{ to: string }>(`/api/admin/orders/${active.number}/invoice`, "POST", undefined, (r) =>
                      `Invoice emailed to ${r.to}.`,
                    )
                  }
                  disabled={!active.email}
                  title={active.email ? "Email the same invoice to the customer" : "This order has no email address"}
                >
                  Email invoice
                </button>
                <button className="adm-btn" onClick={() => setEmailFor(active.number)} disabled={!active.email}>Email customer</button>
                <button className="adm-btn" onClick={() => router.push(`/admin/payments?order=${active.number}`)}>Refund</button>
                {(active.status === "New" || active.status === "Packed") && (
                  <button className="adm-btn dng" style={{ marginLeft: "auto" }} onClick={() => setCancelTarget(active.number)}>Cancel order</button>
                )}
              </div>
            </>
        </aside>
        )}
      </div>

      {form !== null && (
        <OrderFormModal
          order={form === "new" ? null : data.orders.find((o) => o.number === form) ?? null}
          customer={form === "new" ? undefined : customers.get(data.orders.find((o) => o.number === form)?.customerId ?? "")}
          onClose={() => setForm(null)}
          onSaved={(n) => {
            if (form === "new") {
              setFilter("All");
              setQuery("");
              setPage(1);
            }
            setActiveNo(n);
            setSelected([n]);
          }}
        />
      )}

      {cancelTarget !== null && (() => {
        const target = data.orders.find((o) => o.number === cancelTarget);
        return target ? (
          <ConfirmModal
            title={`Cancel order #${label(target.number)}?`}
            body={`The order will show as Cancelled on the customer's My orders page and its stock goes back to the shop. Money already paid is refunded separately from Payments & Refunds.`}
            confirmLabel="Cancel order"
            input={{
              label: "Reason for cancelling (optional)",
              placeholder: "e.g. Customer asked to cancel · item out of stock · delivery not possible",
              hint: "Shown to the customer on My orders. Leave it blank to cancel without a reason.",
            }}
            onConfirm={(reason) => cancel([target.number], reason)}
            onClose={() => setCancelTarget(null)}
          />
        ) : null;
      })()}
      {emailFor !== null && (() => {
        const target = data.orders.find((o) => o.number === emailFor);
        return target ? (
          <EmailCustomerModal order={target} label={label(target.number)} onClose={() => setEmailFor(null)} />
        ) : null;
      })()}

      {quoteFor !== null && (() => {
        const target = data.orders.find((o) => o.number === quoteFor);
        return target ? (
          <EnquiryQuoteModal order={target} label={label(target.number)} onClose={() => setQuoteFor(null)} />
        ) : null;
      })()}
    </>
  );
}

function pageList(cur: number, total: number): (number | "…")[] {
  if (total <= 6) return Array.from({ length: total }, (_, i) => i + 1);
  const set = new Set([1, 2, 3, total, cur - 1, cur, cur + 1].filter((n) => n >= 1 && n <= total));
  const sorted = [...set].sort((a, b) => a - b);
  const out: (number | "…")[] = [];
  sorted.forEach((n, i) => {
    if (i && n - sorted[i - 1] > 1) out.push("…");
    out.push(n);
  });
  return out;
}
