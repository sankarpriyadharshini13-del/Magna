"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { downloadXlsx } from "@/lib/admin/excel";
import {
  addWorkingDays,
  fmtCsvDate,
  fmtCsvDateTime,
  fmtDate,
  fmtDateTime,
  fmtDay,
  isTestPayment,
  maskPaymentId,
  startOfDay,
} from "@/lib/admin/format";
import { paymentView, refundable, type PaymentView } from "@/lib/admin/logic";
import { useAdminData } from "@/lib/admin/store";
import type { Order } from "@/lib/admin/types";
import { formatInr } from "@/lib/format";
import { Badge, ConfirmModal, Topbar, useQueryParam } from "../ui";

const DAY = 86_400_000;
const PAGE = 10;

function pageList(cur: number, total: number): (number | "…")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  if (cur <= 4) return [1, 2, 3, 4, 5, "…", total];
  if (cur >= total - 3) return [1, "…", total - 4, total - 3, total - 2, total - 1, total];
  return [1, "…", cur - 1, cur, cur + 1, "…", total];
}

interface LivePaymentDetails {
  id: string;
  orderId: string;
  amount: number;
  amountRefunded: number;
  fee: number | null;
  tax: number | null;
  status: string;
  method: string;
  bank: string | null;
  vpa: string | null;
  wallet: string | null;
  card: { network?: string; last4?: string; type?: string; issuer?: string | null } | null;
  transactionRef: string | null;
  email: string | null;
  contact: string | null;
  paidAt: string | null;
  mode: "live" | "test";
  payoutAccount: string | null;
  recipientName: string;
}

const destination = (m: Order["method"]) => (m === "UPI" ? "UPI account" : m === "Card" ? "card" : "bank account");

const isRazorpayId = (id: string) => /^pay_[A-Za-z0-9]+$/.test(id);

function sourceLabel(live: LivePaymentDetails | null, order: Order): string {
  if (live) {
    if (live.bank) return `${live.bank} Bank (NetBanking)`;
    if (live.vpa) return `UPI · ${live.vpa}`;
    if (live.card) {
      const parts = [live.card.issuer, live.card.network, live.card.type, live.card.last4 ? `•••• ${live.card.last4}` : ""].filter(Boolean);
      return parts.join(" ") || "Card";
    }
    if (live.wallet) return `${live.wallet} Wallet`;
    return live.method.toUpperCase();
  }
  if (isTestPayment(order.payment.id)) return `Test payment (${order.method})`;
  if (order.paymentMode === "cod") return "Cash on delivery";
  if (order.source === "admin") return `Manual (${order.method})`;
  return order.method;
}

export default function PaymentsScreen() {
  const { data, api, mutate, now, label, toast } = useAdminData();
  const orderParam = useQueryParam("order");

  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [selectedNo, setSelectedNo] = useState<number | null>(null);
  const [type, setType] = useState<"full" | "partial">("full");
  const [partial, setPartial] = useState("");
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [confirm, setConfirm] = useState(false);

  const [liveMap, setLiveMap] = useState<Record<string, LivePaymentDetails>>({});
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveError, setLiveError] = useState("");
  const liveCacheRef = useRef<Map<string, LivePaymentDetails>>(new Map());
  const initialised = useRef(false);

  const customers = useMemo(() => new Map(data.customers.map((c) => [c.id, c])), [data.customers]);

  // Website enquiries (source 'enquiry') aren't payments — they never move money.
  const payments = useMemo(
    () => data.orders.filter((o) => o.source !== "enquiry").map((o) => ({ o, v: paymentView(o, now) })),
    [data.orders, now],
  );

  const pick = (no: number | null) => {
    setSelectedNo((cur) => (cur === no ? null : no));
    setType("full");
    setPartial("");
    setReason("");
    setNote("");
    setLiveError("");
  };

  // Keep the details panel CLOSED by default unless a specific ?order=... link opened this screen.
  useEffect(() => {
    if (initialised.current || orderParam === undefined) return;
    initialised.current = true;
    if (!orderParam) return;
    const fromUrl = Number(orderParam.replace(/\D/g, ""));
    const target = data.orders.find((o) => o.number === fromUrl);
    if (target) setSelectedNo(target.number);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderParam]);

  const sel = data.orders.find((o) => o.number === selectedNo) ?? null;
  const selView: PaymentView | null = sel ? paymentView(sel, now) : null;
  const selCustomer = sel ? customers.get(sel.customerId) : undefined;
  const selPaymentId = sel?.payment.id ?? "";
  const selLive = selPaymentId ? liveMap[selPaymentId] ?? null : null;

  // Fetch real live payment details from Razorpay when a row with a pay_... ID is opened.
  useEffect(() => {
    if (!selPaymentId || !isRazorpayId(selPaymentId)) {
      setLiveLoading(false);
      setLiveError("");
      return;
    }
    const cached = liveCacheRef.current.get(selPaymentId);
    if (cached) {
      setLiveMap((m) => (m[selPaymentId] ? m : { ...m, [selPaymentId]: cached }));
      setLiveLoading(false);
      setLiveError("");
      return;
    }
    let alive = true;
    setLiveLoading(true);
    setLiveError("");
    void api<LivePaymentDetails>(`/api/admin/payments/${encodeURIComponent(selPaymentId)}`).then((res) => {
      if (!alive) return;
      setLiveLoading(false);
      if (res.ok && res.data) {
        liveCacheRef.current.set(selPaymentId, res.data);
        setLiveMap((m) => ({ ...m, [selPaymentId]: res.data! }));
      } else {
        setLiveError(res.error ?? "Couldn't load live details from Razorpay.");
      }
    });
    return () => {
      alive = false;
    };
  }, [selPaymentId, api]);

  const feeFor = (o: Order, v: PaymentView) => {
    const live = o.payment.id ? liveMap[o.payment.id] : undefined;
    if (live?.fee != null) return live.fee;
    if (isTestPayment(o.payment.id) || o.paymentMode === "cod" || o.source === "admin") return 0;
    return v.collected ? v.fee : 0;
  };

  /* ---- summary figures ---- */
  const t = now.getTime();
  const inWindow = (iso: string, from: number, to: number) => {
    const age = (t - new Date(iso).getTime()) / DAY;
    return age >= from && age < to;
  };
  const sumCollected = (from: number, to: number) =>
    payments.filter((p) => p.v.collected && inWindow(p.o.placedAt, from, to)).reduce((s, p) => s + p.v.amount, 0);
  const collected = sumCollected(0, 30);
  const previous = sumCollected(30, 60);
  const change = previous > 0 ? Math.round(((collected - previous) / previous) * 100) : null;
  const fees = payments.filter((p) => p.v.collected && inWindow(p.o.placedAt, 0, 30)).reduce((s, p) => s + feeFor(p.o, p.v), 0);

  const today = startOfDay(now);
  const upcoming = payments.filter((p) => p.o.payment.status === "captured" && p.v.payout && p.v.payout >= today);
  const pendingSettlement = upcoming.reduce((s, p) => s + p.v.amount - feeFor(p.o, p.v), 0);
  const nextPayout = upcoming.map((p) => p.v.payout!.getTime()).sort((a, b) => a - b)[0];

  const groups = new Map<number, { n: number; sum: number }>();
  for (const p of upcoming) {
    const k = p.v.payout!.getTime();
    const g = groups.get(k) ?? { n: 0, sum: 0 };
    g.n += 1;
    g.sum += p.v.amount - feeFor(p.o, p.v);
    groups.set(k, g);
  }
  const payoutRows = [...groups.entries()].sort((a, b) => a[0] - b[0]).slice(0, 3);
  const pendingNet = payments
    .filter((p) => p.o.payment.status === "pending" && p.o.paymentMode !== "cod")
    .reduce((s, p) => s + p.v.amount - feeFor(p.o, p.v), 0);

  const recentRefunds = data.refunds.filter((r) => inWindow(r.at, 0, 30));
  const refundedTotal = recentRefunds.reduce((s, r) => s + r.amount, 0);

  const q = query.trim().toLowerCase();
  const rows = payments.filter(
    ({ o }) =>
      !q ||
      o.payment.id.toLowerCase().includes(q) ||
      maskPaymentId(o.payment.id).toLowerCase().includes(q) ||
      label(o.number).toLowerCase().includes(q) ||
      (o.shipName || "").toLowerCase().includes(q) ||
      (customers.get(o.customerId)?.name || "").toLowerCase().includes(q) ||
      (String(o.number).includes(q.replace(/^#?(meb-?)?/, "")) && /\d/.test(q)),
  );

  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const curPage = Math.min(page, pages);
  const pageRows = rows.slice((curPage - 1) * PAGE, curPage * PAGE);

  /* ---- refund panel ---- */
  const max = sel ? refundable(sel) : 0;
  const amount = type === "full" ? max : Number(partial);
  const canRefund = !!sel && sel.payment.status !== "pending" && max > 0;
  const hint = sel?.status === "Cancelled" ? " · order cancelled" : "";
  const throughGateway = !!sel && sel.paymentMode === "online" && !!sel.payment.id && !isTestPayment(sel.payment.id);
  const selFee = sel && selView ? (selLive?.fee != null ? selLive.fee : feeFor(sel, selView)) : 0;
  const selTax = selLive?.tax ?? null;
  const selNet = selView ? Math.max(0, (selLive?.amount ?? selView.amount) - selFee) : 0;
  const recipientName = selLive?.recipientName || data.settings.store.name || "Magna Eco Bites";
  const payoutAccount = selLive?.payoutAccount || data.settings.razorpay.payoutAccount || "";

  const copyText = (text: string, what: string) => {
    void navigator.clipboard?.writeText(text).then(
      () => toast(`${what} copied.`),
      () => toast(`Couldn't copy ${what.toLowerCase()}.`, "error"),
    );
  };

  const exportExcel = () =>
    downloadXlsx("payments", "Payments & Refunds", [
      ["Payment ID", "Order", "Date & Time", "Business", "Customer", "Email", "Method", "Bank / Source", "Transaction Ref", "Amount (INR)", "Fee (INR)", "Net (INR)", "Refunded (INR)", "Status", "Payout"],
      ...rows.map(({ o, v }) => {
        const c = customers.get(o.customerId);
        const live = o.payment.id ? liveMap[o.payment.id] ?? null : null;
        const fee = feeFor(o, v);
        return [
          o.payment.id,
          label(o.number),
          fmtCsvDateTime(live?.paidAt ?? o.placedAt),
          o.businessName,
          o.shipName || c?.name || "",
          o.email || c?.email || "",
          o.method,
          sourceLabel(live, o),
          live?.transactionRef ?? "",
          live?.amount ?? v.amount,
          fee,
          (live?.amount ?? v.amount) - fee,
          o.payment.refunded,
          live?.status ?? v.label,
          v.payout ? fmtCsvDate(v.payout) : "",
        ];
      }),
    ]);

  return (
    <>
      <Topbar title="Payments & Refunds" subtitle="Live payment details, banks, fees, payouts and refunds via Razorpay">
        <input className="adm-search" placeholder="Search payment ID, order or customer..." aria-label="Search payments" value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} />
        <button type="button" className="adm-btn lg" onClick={exportExcel} disabled={!rows.length}>Export Excel</button>
      </Topbar>

      <div className="adm-kpis y-kpis">
        <div className="adm-kpi">
          <div className="l">Collected (30 days)</div><div className="v">{formatInr(collected)}</div>
          <div className={`d ${change != null && change < 0 ? "bad" : ""}`}>{change == null ? "No earlier period to compare" : `${change < 0 ? "▼" : "▲"} ${Math.abs(change)}%`}</div>
        </div>
        <div className="adm-kpi">
          <div className="l">Pending settlement</div><div className="v">{formatInr(pendingSettlement)}</div>
          <div className="d">{nextPayout ? `Next payout ${fmtDay(new Date(nextPayout))}` : "Nothing pending"}</div>
        </div>
        <div className="adm-kpi">
          <div className="l">Refunded</div><div className="v">{formatInr(refundedTotal)}</div>
          <div className="d warn">{recentRefunds.length} refund{recentRefunds.length === 1 ? "" : "s"}</div>
        </div>
        <div className="adm-kpi">
          <div className="l">Gateway fees</div><div className="v">{formatInr(fees)}</div>
          <div className="d warn">{fees > 0 && collected > 0 ? `≈ ${((fees / collected) * 100).toFixed(1)}% of sales` : "0% (no gateway fees)"}</div>
        </div>
      </div>

      <div className={`y-wrap ${sel ? "open" : "closed"}`}>
        <div className="p-col">
          <section className="adm-card">
            <div className="adm-card-h">
              <h2>Payments</h2>
              <span>Razorpay · {data.settings.razorpay.mode.toLowerCase()} mode · click a row or checkbox for details</span>
            </div>
            <div className="adm-scroll y-pay">
              <table className="adm-table adm-table-readable">
                <thead>
                  <tr>
                    <th style={{ width: 30 }} aria-label="Select payment" />
                    <th>Payment ID</th>
                    <th>Order</th>
                    <th>Date &amp; Time</th>
                    <th>Method</th>
                    <th>Amount</th>
                    <th>Fee</th>
                    <th>Status</th>
                    <th>Payout</th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map(({ o, v }) => {
                    const live = o.payment.id ? liveMap[o.payment.id] : undefined;
                    const displayFee = feeFor(o, v);
                    const checked = selectedNo === o.number;
                    return (
                      <tr
                        key={o.number}
                        className={`click${checked ? " sel" : ""}`}
                        style={{ height: 46 }}
                        onClick={() => pick(o.number)}
                      >
                        <td onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            className="adm-cb"
                            aria-label={`View payment details for ${label(o.number)}`}
                            checked={checked}
                            onChange={() => pick(o.number)}
                          />
                        </td>
                        <td className="mono" style={{ color: "#4a4f46" }}>{maskPaymentId(o.payment.id)}</td>
                        <td className="b">#{o.number}</td>
                        <td style={{ color: "var(--muted)", whiteSpace: "nowrap" }}>{fmtDateTime(live?.paidAt ?? o.placedAt)}</td>
                        <td>{o.method}</td>
                        <td className="b">{formatInr(live?.amount ?? v.amount)}</td>
                        <td style={{ color: "var(--muted)" }}>{formatInr(displayFee)}</td>
                        <td><Badge tone={v.tone}>{v.label}</Badge></td>
                        <td style={{ color: "var(--muted)", whiteSpace: "nowrap" }}>{v.payout ? (v.payout >= today ? fmtDay(v.payout) : fmtDate(v.payout)) : "—"}</td>
                      </tr>
                    );
                  })}
                  {!rows.length && <tr><td colSpan={9}><div className="adm-empty">No payments match your search.</div></td></tr>}
                </tbody>
              </table>
            </div>
            <div className="o-page">
              <span>
                {rows.length
                  ? `Showing ${(curPage - 1) * PAGE + 1} to ${Math.min(curPage * PAGE, rows.length)} of ${rows.length} payments`
                  : "Showing 0 payments"}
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

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 14 }}>
            <section className="adm-card">
              <div className="adm-card-h"><h2>Upcoming payouts</h2><span>{payoutAccount ? `to ${payoutAccount}` : "set a payout account in Settings"}</span></div>
              {payoutRows.map(([k, g]) => (
                <div className="y-up" key={k}>
                  <span><b>{fmtDay(new Date(k))}</b> · {g.n} payment{g.n === 1 ? "" : "s"}</span>
                  <b>{formatInr(g.sum)}</b>
                </div>
              ))}
              {pendingNet > 0 && (
                <div className="y-up">
                  <span><b>{fmtDay(addWorkingDays(now, 3))}</b> · expected</span>
                  <span className="adm-muted">{formatInr(pendingNet)} (estimate)</span>
                </div>
              )}
              {!payoutRows.length && pendingNet <= 0 && <div className="adm-empty" style={{ padding: "10px 0" }}>No upcoming payouts.</div>}
            </section>

            <section className="adm-card">
              <div className="adm-card-h"><h2>Recent refunds</h2><span>last 30 days</span></div>
              {recentRefunds.slice(0, 5).map((r) => (
                <div className="y-up" key={r.id}>
                  <span><b>#{label(r.orderNumber)}</b> · {r.reason}</span>
                  <span><b>{formatInr(r.amount)}</b> · <Badge tone="green">Done</Badge></span>
                </div>
              ))}
              {!recentRefunds.length && <div className="adm-empty" style={{ padding: "10px 0" }}>No refunds in the last 30 days.</div>}
            </section>
          </div>
        </div>

        {sel && selView && (
          <aside className="adm-card" aria-label="Payment details and refund">
            <div className="adm-card-h">
              <h2>Payment details</h2>
              <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <Badge tone="blue">#{label(sel.number)}</Badge>
                <button type="button" className="adm-x" aria-label="Close payment details" title="Close" onClick={() => setSelectedNo(null)}>×</button>
              </span>
            </div>

            <div className="adm-box plain" style={{ marginBottom: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 10 }}>
                <b style={{ fontSize: 13, color: "var(--ink)" }}>{selCustomer?.name || sel.shipName || "Customer"}</b>
                {liveLoading ? (
                  <Badge tone="gray">Fetching live…</Badge>
                ) : selLive ? (
                  <Badge tone="green">Live · {selLive.mode}</Badge>
                ) : isTestPayment(sel.payment.id) ? (
                  <Badge tone="gray">Test payment</Badge>
                ) : (
                  <Badge tone={selView.tone}>{selView.label}</Badge>
                )}
              </div>

              {liveError && (
                <p className="adm-err" style={{ marginBottom: 10, fontSize: 12 }}>
                  {liveError} Showing stored order details below.
                </p>
              )}

              <div style={{ display: "grid", gap: 8, fontSize: 12.5 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                  <span className="adm-muted">Date &amp; Time</span>
                  <b style={{ color: "var(--ink)", textAlign: "right" }}>{fmtDateTime(selLive?.paidAt ?? sel.placedAt)}</b>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                  <span className="adm-muted">Bank / Source</span>
                  <b style={{ color: "var(--ink)", textAlign: "right" }}>{sourceLabel(selLive, sel)}</b>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                  <span className="adm-muted">Paid to (Recipient)</span>
                  <b style={{ color: "var(--ink)", textAlign: "right" }}>
                    {recipientName}{payoutAccount ? ` · ${payoutAccount}` : ""}
                  </b>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                  <span className="adm-muted">Transaction ID</span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                    <b className="mono" style={{ color: "var(--ink)", fontSize: 11.5, wordBreak: "break-all" }}>
                      {selPaymentId || "—"}
                    </b>
                    {selPaymentId && !isTestPayment(selPaymentId) && (
                      <button type="button" className="adm-btn sm" style={{ padding: "2px 6px", fontSize: 11 }} onClick={() => copyText(selPaymentId, "Transaction ID")}>
                        Copy
                      </button>
                    )}
                  </span>
                </div>
                {selLive?.transactionRef && (
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                    <span className="adm-muted">Bank / UPI Ref</span>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                      <b className="mono" style={{ color: "var(--ink)", fontSize: 11.5 }}>{selLive.transactionRef}</b>
                      <button type="button" className="adm-btn sm" style={{ padding: "2px 6px", fontSize: 11 }} onClick={() => copyText(selLive.transactionRef!, "Bank reference")}>
                        Copy
                      </button>
                    </span>
                  </div>
                )}
                <div style={{ borderTop: "1px solid var(--line-soft)", marginTop: 4, paddingTop: 8, display: "grid", gap: 6 }}>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span className="adm-muted">Amount paid</span>
                    <b style={{ color: "var(--ink)" }}>{formatInr(selLive?.amount ?? selView.amount)}</b>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span className="adm-muted">
                      Gateway fee {selLive?.fee != null ? "(Razorpay actual)" : isTestPayment(sel.payment.id) ? "(Test)" : "(estimate)"}
                    </span>
                    <span style={{ color: "var(--ink)" }}>
                      {formatInr(selFee)}{selTax != null ? ` (incl. ${formatInr(selTax)} GST)` : ""}
                    </span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span className="adm-muted">Net received</span>
                    <b style={{ color: "var(--forest)" }}>{formatInr(selNet)}</b>
                  </div>
                </div>
              </div>
            </div>

            <div className="adm-card-h" style={{ marginBottom: 8 }}>
              <h2 style={{ fontSize: 15 }}>Issue refund</h2>
              <Badge tone="red">Order #{label(sel.number)}</Badge>
            </div>
            <p className="adm-muted" style={{ marginBottom: 12, fontSize: 12.5 }}>
              {selCustomer?.name}{selCustomer?.city ? ` · ${selCustomer.city}` : ""} · {formatInr(selView.amount)} paid via {sel.method}{hint}
            </p>
            <div className="adm-fl">Refund type</div>
            <div className="y-types adm-fg">
              <button type="button" className={`adm-chip${type === "full" ? " on" : ""}`} onClick={() => setType("full")}>Full {formatInr(max)}</button>
              <button type="button" className={`adm-chip${type === "partial" ? " on" : ""}`} onClick={() => setType("partial")}>Partial</button>
            </div>
            {type === "partial" && (
              <div className="adm-fg">
                <label className="adm-fl" htmlFor="rf-amt">Amount (₹, up to {formatInr(max)})</label>
                <input id="rf-amt" className="adm-in" inputMode="numeric" value={partial} onChange={(e) => setPartial(e.target.value.replace(/\D/g, ""))} />
              </div>
            )}
            <div className="adm-fg">
              <label className="adm-fl" htmlFor="rf-reason">Reason</label>
              <input id="rf-reason" className="adm-in" value={reason} placeholder="e.g. Damaged item" onChange={(e) => setReason(e.target.value)} />
            </div>
            <div className="adm-fg">
              <label className="adm-fl" htmlFor="rf-note">Note to customer (optional)</label>
              <textarea id="rf-note" className="adm-ta" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
            <div className="adm-note" style={{ marginBottom: 14 }}>
              {throughGateway ? (
                <>Razorpay sends the money back to the original {destination(sel.method)} in about 5 to 7 working days.</>
              ) : (
                <>Recorded only. Nothing is sent to Razorpay. Hand the {formatInr(amount > 0 ? amount : 0)} back to the customer yourself (cash or bank transfer).</>
              )}{" "}
              {data.settings.notifications.orderEmail ? "Customer gets an email automatically." : "Customer emails are switched off in Settings."}
            </div>
            {sel.payment.status === "pending" && <p className="adm-err" style={{ marginBottom: 10 }}>This payment is still pending. There is nothing to refund yet.</p>}
            {sel.payment.status !== "pending" && max <= 0 && <p className="adm-err" style={{ marginBottom: 10 }}>This order has already been refunded in full.</p>}
            <div className="p-btns">
              <button
                className="adm-btn pri lg"
                disabled={!canRefund}
                onClick={() => {
                  if (!Number.isFinite(amount) || amount <= 0) return toast("Enter a refund amount greater than ₹0.", "error");
                  if (amount > max) return toast(`You can refund at most ₹${max} on this order.`, "error");
                  if (!reason.trim()) return toast("Add a reason for the refund.", "error");
                  setConfirm(true);
                }}
              >
                Refund {formatInr(Number.isFinite(amount) && amount > 0 ? amount : 0)}
              </button>
              <button className="adm-btn lg" onClick={() => setSelectedNo(null)}>Close</button>
            </div>
          </aside>
        )}
      </div>

      {confirm && sel && (
        <ConfirmModal
          title={`Refund ${formatInr(amount)}?`}
          body={
            throughGateway
              ? `${formatInr(amount)} will be sent back to ${selCustomer?.name}'s ${destination(sel.method)} for order #${label(sel.number)} through Razorpay. This can't be undone.`
              : `${formatInr(amount)} will be recorded as refunded on order #${label(sel.number)}. Nothing is sent to Razorpay. Return the money to ${selCustomer?.name} yourself. This can't be undone.`
          }
          confirmLabel={`Refund ${formatInr(amount)}`}
          onConfirm={async () => {
            const res = await mutate("/api/admin/refunds", "POST", { orderNumber: sel.number, amount, reason, note }, throughGateway
              ? `Refund of ${formatInr(amount)} sent to Razorpay for ${label(sel.number)}.`
              : `Refund of ${formatInr(amount)} recorded for ${label(sel.number)}.`);
            if (res.ok) {
              setType("full");
              setPartial("");
              setReason("");
              setNote("");
            }
          }}
          onClose={() => setConfirm(false)}
        />
      )}
    </>
  );
}
