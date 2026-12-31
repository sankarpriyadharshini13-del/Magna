"use client";

import { useState } from "react";
import { useAdminData } from "@/lib/admin/store";
import type { Order } from "@/lib/admin/types";
import { Modal } from "./ui";

/**
 * "Send quote" on an enquiry. The reply is emailed with the enquiryApproved template and logged on the
 * enquiry's timeline; the enquiry itself keeps its status, so nothing is packed or reserved.
 */
export default function EnquiryQuoteModal({
  order,
  label,
  onClose,
}: {
  order: Order;
  label: string;
  onClose: () => void;
}) {
  const { api, toast, refresh } = useAdminData();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const hasEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((order.email ?? "").trim());

  const send = async () => {
    if (!hasEmail) return setErr("This enquiry has no valid customer email address.");
    setBusy(true);
    const res = await api<{ to: string }>(`/api/admin/enquiries/${order.number}/approve`, { method: "POST", body: { message: message.trim() } });
    setBusy(false);
    if (!res.ok) return setErr(res.error ?? "The quote couldn't be emailed.");
    toast(`Quote emailed to ${res.data?.to ?? order.email}.`);
    void refresh();
    onClose();
  };

  return (
    <Modal
      title={`Send a quote · #${label}`}
      onClose={onClose}
      footer={
        <>
          <button className="adm-btn" onClick={onClose}>Cancel</button>
          <button className="adm-btn pri" onClick={send} disabled={busy || !hasEmail}>{busy ? "Sending…" : "Send quote"}</button>
        </>
      }
    >
      <p className="adm-muted" style={{ marginTop: 0, fontSize: 12.5, lineHeight: 1.5 }}>
        To <b>{order.email || "—"}</b>. The email lists the products they asked about plus your reply below.
        Leave the reply blank to send the standard “we can supply these products” quote.
      </p>
      <div className="adm-fg">
        <label className="adm-fl" htmlFor="eq-msg">Your reply (optional)</label>
        <textarea
          id="eq-msg"
          className="adm-ta"
          rows={6}
          maxLength={1200}
          placeholder={"e.g. For 10 packs of Kollu Podi we can offer ₹210 per pack, delivered in 5 working days. Prices hold for 15 days."}
          value={message}
          onChange={(e) => { setMessage(e.target.value); setErr(""); }}
        />
      </div>
      {err && <p className="adm-err">{err}</p>}
      <p className="adm-muted" style={{ marginTop: 8, fontSize: 12, lineHeight: 1.5 }}>
        Remove anything private before sending. The customer sees this word for word.
      </p>
    </Modal>
  );
}
