"use client";

import { useCallback, useEffect, useState } from "react";
import { EMAIL_TEMPLATE_BY_KEY } from "@/lib/admin/emailTemplates";
import { fmtDateTime } from "@/lib/admin/format";
import { useAdminData } from "@/lib/admin/store";
import type { EmailTemplateKey } from "@/lib/admin/types";
import { Badge } from "./ui";

/**
 * Admin → Settings → Email activity.
 *
 * Every automated send is written to `email_log` (service-only, so it is read through
 * `/api/admin/email-log`). The list shows what went out and — more importantly — what failed and why,
 * with a Retry button that rebuilds the same email from the current order and sends it again.
 */

interface LoggedEmail {
  id: string;
  kind: string;
  ref: string;
  recipient: string;
  subject: string;
  status: "sent" | "failed";
  error: string;
  createdAt: string;
}

const labelFor = (kind: string) => EMAIL_TEMPLATE_BY_KEY[kind as EmailTemplateKey]?.label ?? kind;

export default function EmailLogCard() {
  const { api, toast } = useAdminData();
  const [rows, setRows] = useState<LoggedEmail[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [showAll, setShowAll] = useState(false);

  const load = useCallback(async () => {
    const res = await api<{ emails: LoggedEmail[] }>("/api/admin/email-log?limit=60");
    if (!res.ok) {
      setError(res.error ?? "Couldn't load the email log.");
      setRows([]);
      return;
    }
    setError("");
    setRows(res.data?.emails ?? []);
  }, [api]);

  useEffect(() => {
    void load();
  }, [load]);

  const retry = async (row: LoggedEmail) => {
    setBusy(row.id);
    const res = await api<{ to: string; skipped: boolean }>(`/api/admin/email-log/${row.id}/retry`, { method: "POST" });
    setBusy("");
    toast(
      res.ok
        ? res.data?.skipped
          ? "That retry had already been sent."
          : `Email sent again to ${res.data?.to ?? row.recipient}.`
        : res.error ?? "The retry failed.",
      res.ok ? "ok" : "error",
    );
    if (res.ok) void load();
  };

  const all = rows ?? [];
  const failed = all.filter((r) => r.status === "failed");
  // Failures are the reason this card exists — show them first unless the admin asks for everything.
  const list = showAll ? all : failed.length ? failed : all.slice(0, 8);

  return (
    <section className="adm-card" style={{ gridColumn: "1 / -1" }}>
      <div className="adm-card-h">
        <h2>Email activity</h2>
        <span className="adm-muted">
          {rows === null ? "Loading…" : `${all.length} recent send${all.length === 1 ? "" : "s"} · ${failed.length} failed`}
        </span>
      </div>

      <p className="adm-muted" style={{ margin: "0 0 10px", fontSize: 12.5, lineHeight: 1.5 }}>
        Every automatic email is recorded here, including failures. Fix the cause (Resend API key,
        verified sender domain, or the customer&apos;s address), then press <b>Retry</b>. The same saved template is re-sent.
      </p>

      {error && <p className="adm-err">{error}</p>}

      {rows !== null && !list.length && (
        <div className="adm-empty">No emails yet. Sends appear here once automation is switched on.</div>
      )}

      {list.map((row) => (
        <div className="y-up" key={row.id} style={{ alignItems: "flex-start" }}>
          <span style={{ minWidth: 0 }}>
            <b>{labelFor(row.kind)}</b> · {row.recipient}
            <span className="adm-muted" style={{ display: "block", fontSize: 12 }}>
              {row.subject || "—"}
            </span>
            {row.status === "failed" && row.error && (
              <span className="adm-err" style={{ display: "block", fontSize: 12 }}>{row.error}</span>
            )}
          </span>
          <span style={{ textAlign: "right", flexShrink: 0 }}>
            <Badge tone={row.status === "failed" ? "red" : "green"}>{row.status === "failed" ? "Failed" : "Sent"}</Badge>
            <span className="adm-muted" style={{ display: "block", fontSize: 11.5, marginTop: 2 }}>
              {fmtDateTime(row.createdAt)}
            </span>
            {row.status === "failed" && (
              <button type="button" className="adm-btn sm" style={{ marginTop: 6 }} disabled={busy === row.id} onClick={() => retry(row)}>
                {busy === row.id ? "Sending…" : "Retry"}
              </button>
            )}
          </span>
        </div>
      ))}

      <div className="adm-box-a" style={{ marginTop: 10 }}>
        {all.length > 0 && (
          <button type="button" className="adm-btn sm" onClick={() => setShowAll((v) => !v)}>
            {showAll ? "Show failures only" : "Show every recent email"}
          </button>
        )}
        <button type="button" className="adm-btn sm" onClick={() => void load()}>
          Refresh
        </button>
      </div>
    </section>
  );
}
