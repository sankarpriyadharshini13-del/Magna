"use client";

import { useState } from "react";
import { EMAIL_TEMPLATE_BY_KEY } from "@/lib/admin/emailTemplates";
import { useAdminData } from "@/lib/admin/store";
import type { EmailTemplateKey, Order } from "@/lib/admin/types";
import SelectDropdown from "@/components/ui/SelectDropdown";
import { Modal } from "./ui";

/** The order emails the Orders panel can resend by hand (mirrors the API's allow-list). */
const KEYS: EmailTemplateKey[] = [
  "orderPlaced",
  "invoice",
  "orderUpdated",
  "packed",
  "dispatched",
  "delivered",
  "cancelled",
  "refunded",
  "reviewReminder",
];

/**
 * "Email customer" on an order. Manual sends always go out — they ignore the template switches and
 * `email_log`, because a repeat is exactly what the admin asked for.
 */
export default function EmailCustomerModal({
  order,
  label,
  onClose,
}: {
  order: Order;
  label: string;
  onClose: () => void;
}) {
  const { api, toast } = useAdminData();
  const [key, setKey] = useState<EmailTemplateKey>(
    order.status === "Delivered" ? "reviewReminder" : order.status === "Dispatched" ? "dispatched" : order.status === "Packed" ? "packed" : "orderPlaced",
  );
  const [to, setTo] = useState(order.email);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const send = async () => {
    const address = to.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) return setErr("Enter a valid email address.");
    setBusy(true);
    const res = await api<{ to: string }>(`/api/admin/orders/${order.number}/email`, { method: "POST", body: { key, to: address } });
    setBusy(false);
    if (!res.ok) return setErr(res.error ?? "The email couldn't be sent.");
    toast(`${EMAIL_TEMPLATE_BY_KEY[key].label} sent to ${res.data?.to ?? address}.`);
    onClose();
  };

  return (
    <Modal
      title={`Email customer · #${label}`}
      onClose={onClose}
      footer={
        <>
          <button className="adm-btn" onClick={onClose}>Cancel</button>
          <button className="adm-btn pri" onClick={send} disabled={busy}>{busy ? "Sending…" : "Send email"}</button>
        </>
      }
    >
      <div className="adm-fg">
        <label className="adm-fl" htmlFor="em-key">Email</label>
        <SelectDropdown
          id="em-key"
          variant="admin"
          value={key}
          options={KEYS.map((k) => ({ value: k, label: EMAIL_TEMPLATE_BY_KEY[k].label }))}
          onChange={(v) => { setKey(v as EmailTemplateKey); setErr(""); }}
        />
      </div>
      <p className="adm-muted" style={{ margin: "0 0 12px", fontSize: 12.5, lineHeight: 1.5 }}>
        {EMAIL_TEMPLATE_BY_KEY[key].description}
      </p>
      <div className="adm-fg">
        <label className="adm-fl" htmlFor="em-to">Send to</label>
        <input
          id="em-to"
          className="adm-in"
          type="email"
          value={to}
          onChange={(e) => { setTo(e.target.value); setErr(""); }}
          onKeyDown={(e) => e.key === "Enter" && !busy && send()}
        />
      </div>
      {err && <p className="adm-err">{err}</p>}
      <p className="adm-muted" style={{ marginTop: 8, fontSize: 12, lineHeight: 1.5 }}>
        The wording comes from Admin → Settings → Emails. Send it again any time. Manual sends are never
        de-duplicated.
      </p>
    </Modal>
  );
}
