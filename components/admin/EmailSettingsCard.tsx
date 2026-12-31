"use client";

import { useRef, useState } from "react";
import { EMAIL_TEMPLATE_BY_KEY, EMAIL_TEMPLATE_DEFS, EMAIL_VARIABLES } from "@/lib/admin/emailTemplates";
import { useAdminData } from "@/lib/admin/store";
import type { EmailTemplate, EmailTemplateKey, Settings } from "@/lib/admin/types";
import SelectDropdown from "@/components/ui/SelectDropdown";
import { Badge, Toggle } from "./ui";

/**
 * Admin → Settings → Emails.
 *
 * Everything the email automation needs lives here: the Resend API key, verified sender email,
 * the two reminder timings, and the template editor — a subject line and a message written as plain
 * text, just like a normal email. There is no HTML to learn: the message is turned into a styled
 * email (store header, paragraphs, links, footer) when it is sent. The API key stays on the server.
 */

interface Props {
  draft: Settings;
  upd: <K extends keyof Settings>(key: K, patch: Partial<Settings[K]>) => void;
  /** Marks a saved secret for removal on the next save (`clearSecrets` in the settings payload). */
  onClearSecret: (key: string) => void;
}

export default function EmailSettingsCard({ draft, upd, onClearSecret }: Props) {
  const { api, toast } = useAdminData();
  const email = draft.email;
  const rs = email.resend;
  const resendConfigured = Boolean(rs.hasApiKey && rs.fromEmail);
  const [to, setTo] = useState("");
  const [sending, setSending] = useState(false);

  const settings = (patch: Partial<Settings["email"]>) => upd("email", patch);
  const setResend = (patch: Partial<Settings["email"]["resend"]>) =>
    settings({ resend: { ...rs, ...patch } });

  const sendTest = async () => {
    setSending(true);
    const res = await api<{ to: string }>("/api/admin/settings/email-test", { method: "POST", body: { to: to.trim() } });
    setSending(false);
    toast(
      res.ok ? `Test email sent to ${res.data?.to || "your inbox"}.` : res.error ?? "The test email couldn't be sent.",
      res.ok ? "ok" : "error",
    );
  };

  return (
    <section className="adm-card email-settings-card" style={{ gridColumn: "1 / -1" }}>
      <div className="adm-card-h">
        <h2>Emails: Resend</h2>
        <span className="adm-muted">{email.enabled ? "Sending is on" : "Sending is off"}</span>
      </div>

      <div className="adm-tg-row" style={{ marginBottom: 12 }}>
        <span>
          Send order, enquiry and reminder emails automatically
          <span className="adm-muted" style={{ display: "block", fontSize: 12, marginTop: 2 }}>
            Off = the shop never emails anyone. Templates can still be edited and tested below.
          </span>
        </span>
        <Toggle label="Send automated email" checked={email.enabled} onChange={(v) => settings({ enabled: v })} />
      </div>

      <div
        style={{
          marginBottom: 14,
          padding: "14px 16px",
          borderRadius: 12,
          border: "1px solid var(--line-soft)",
          background: "var(--cream)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 12 }}>
          <div>
            <b style={{ color: "var(--ink)", fontSize: 13.5 }}>Resend API settings</b>
            <div className="adm-muted" style={{ fontSize: 12 }}>
              Paste your Resend API key and verified sender email below, then click <b>Save changes</b>.
            </div>
          </div>
          <span className={`settings-credential-status${resendConfigured ? " ready" : ""}`}>
            {resendConfigured ? "Configured" : "Setup required"}
          </span>
        </div>

        <div className="adm-row2 adm-fg">
          <div>
            <label className="adm-fl" htmlFor="rs-from-email">From email (verified in Resend)</label>
            <input
              id="rs-from-email"
              className="adm-in"
              type="email"
              placeholder="orders@yourdomain.com"
              value={rs.fromEmail}
              onChange={(e) => setResend({ fromEmail: e.target.value })}
            />
          </div>
          <div>
            <label className="adm-fl" htmlFor="rs-from-name">Sender name</label>
            <input
              id="rs-from-name"
              className="adm-in"
              placeholder={draft.store.name}
              value={rs.fromName}
              onChange={(e) => setResend({ fromName: e.target.value })}
            />
          </div>
        </div>

        <div className="adm-fg" style={{ marginBottom: 0 }}>
          <label className="adm-fl" htmlFor="rs-api-key">
            Resend API key {rs.hasApiKey && <span className="adm-muted">· saved</span>}
          </label>
          <input
            id="rs-api-key"
            className="adm-in"
            type="password"
            autoComplete="off"
            placeholder={rs.hasApiKey ? "Saved. Paste a new API key to replace it." : "re_xxxxxxxxxxxxxxxxx"}
            value={rs.apiKey}
            onChange={(e) => setResend({ apiKey: e.target.value, hasApiKey: e.target.value ? true : rs.hasApiKey })}
          />
          {rs.hasApiKey && (
            <button
              type="button"
              className="adm-btn sm"
              style={{ marginTop: 8 }}
              onClick={() => {
                setResend({ apiKey: "", hasApiKey: false });
                onClearSecret("resendApiKey");
              }}
            >
              Remove saved key
            </button>
          )}
        </div>
        <div className="adm-note" style={{ marginTop: 10 }}>
          Get your key from <b>Resend Dashboard → API Keys</b> and verify your domain under <b>Domains</b>.
          For quick testing before verifying a domain, you can use <code>onboarding@resend.dev</code>.
        </div>
      </div>

      <div className="adm-row2 adm-fg">
        <div>
          <label className="adm-fl" htmlFor="ej-review">Review reminder after (days)</label>
          <input
            id="ej-review"
            className="adm-in"
            inputMode="numeric"
            value={String(email.reviewReminderDays)}
            onChange={(e) => settings({ reviewReminderDays: Math.min(90, Math.max(1, Number(e.target.value.replace(/\D/g, "")) || 1)) })}
          />
        </div>
        <div>
          <label className="adm-fl" htmlFor="ej-cart">Abandoned cart after (hours)</label>
          <input
            id="ej-cart"
            className="adm-in"
            inputMode="numeric"
            value={String(email.abandonedCartHours)}
            onChange={(e) => settings({ abandonedCartHours: Math.min(720, Math.max(1, Number(e.target.value.replace(/\D/g, "")) || 1)) })}
          />
        </div>
      </div>

      <div style={{ borderTop: "1px solid var(--line-soft)", paddingTop: 12 }}>
        <label className="adm-fl" htmlFor="ej-test">Send a test email</label>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <input
            id="ej-test"
            className="adm-in"
            type="email"
            style={{ flex: 1, minWidth: 220 }}
            placeholder={draft.store.email || "you@example.com"}
            value={to}
            onChange={(e) => setTo(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !sending && sendTest()}
          />
          <button type="button" className="adm-btn" onClick={sendTest} disabled={sending}>
            {sending ? "Sending…" : "Send test email"}
          </button>
        </div>
        <p className="adm-muted" style={{ marginTop: 8, fontSize: 12, lineHeight: 1.5 }}>
          The test uses the <b>saved</b> keys. Save your changes first. It goes out even while automation
          is switched off, so you can check the inbox before going live.
        </p>
      </div>

      <TemplateEditor draft={draft} onChange={settings} />
    </section>
  );
}

/** Picker + subject + message for one template at a time. The message is plain text — no HTML. */
function TemplateEditor({ draft, onChange }: { draft: Settings; onChange: (patch: Partial<Settings["email"]>) => void }) {
  const [key, setKey] = useState<EmailTemplateKey>(EMAIL_TEMPLATE_DEFS[0].key);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const def = EMAIL_TEMPLATE_BY_KEY[key];
  const template: EmailTemplate = draft.email.templates[key];

  const patch = (values: Partial<EmailTemplate>) =>
    onChange({ templates: { ...draft.email.templates, [key]: { ...template, ...values } } });

  /** Drops a placeholder at the cursor, so nobody has to remember the braces. */
  const insert = (name: string) => {
    const el = bodyRef.current;
    const token = `{{${name}}}`;
    if (!el) return patch({ text: `${template.text}${token}` });
    const start = el.selectionStart ?? template.text.length;
    const end = el.selectionEnd ?? start;
    patch({ text: template.text.slice(0, start) + token + template.text.slice(end) });
    // Put the caret after the placeholder once React has written the new value.
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    });
  };

  const reset = () => patch({ subject: def.subject, text: def.text, enabled: true });
  const changed = template.subject !== def.subject || template.text !== def.text || !template.enabled;
  // The placeholders most templates use, plus the ones this one is built from.
  const offered = EMAIL_VARIABLES.filter(
    (v) => def.variables.includes(v.key) || ["store_name", "store_email", "shop_url", "customer_name", "order_number"].includes(v.key),
  );

  return (
    <details className="email-template">
      <summary className="email-template-summary">
        <span>
          <strong>Email templates</strong>
          <span className="adm-muted">Customize messages for orders, accounts and reminders</span>
        </span>
        <span className="email-template-meta">
          {changed && <Badge tone="yellow">Edited</Badge>}
          <span className="adm-muted">{EMAIL_TEMPLATE_DEFS.length} templates</span>
        </span>
      </summary>

      <div className="email-template-editor">
        <div className="email-template-controls">
          <div>
            <label className="adm-fl" htmlFor="tpl-key">Template</label>
            <SelectDropdown
              id="tpl-key"
              variant="admin"
              value={key}
              options={EMAIL_TEMPLATE_DEFS.map((d) => ({
                value: d.key,
                label: `${d.label}${draft.email.templates[d.key].enabled ? "" : " (off)"}`,
              }))}
              onChange={(v) => setKey(v as EmailTemplateKey)}
            />
          </div>
          <div className="adm-tg-row email-template-toggle">
            <span>Send this email</span>
            <Toggle label={`Send ${def.label}`} checked={template.enabled} onChange={(v) => patch({ enabled: v })} />
          </div>
        </div>

        <p className="adm-muted email-template-description">
          {def.description} Goes to <b>{def.audience === "store" ? "your store inbox" : "the customer"}</b>.
        </p>

        <div className="adm-fg">
          <label className="adm-fl" htmlFor="tpl-subject">Subject</label>
          <input
            id="tpl-subject"
            className="adm-in"
            maxLength={200}
            placeholder={def.subject}
            value={template.subject}
            onChange={(e) => patch({ subject: e.target.value })}
          />
        </div>

        <div className="adm-fg">
          <label className="adm-fl" htmlFor="tpl-text">Message</label>
          <textarea
            id="tpl-text"
            ref={bodyRef}
            className="adm-ta"
            rows={5}
            value={template.text}
            onChange={(e) => patch({ text: e.target.value })}
          />
          <p className="adm-muted email-template-hint">Plain text is fine; blank lines start a new paragraph.</p>
        </div>

        <details className="email-template-variables" open>
          <summary>Insert order or customer details</summary>
          <div className="email-template-variable-list">
            {offered.map((v) => (
              <button key={v.key} type="button" className="adm-btn sm" title={`Insert ${v.label.toLowerCase()} at the cursor`} onClick={() => insert(v.key)}>
                {v.label}
              </button>
            ))}
          </div>
        </details>

        <div className="email-template-footer">
          <span className="adm-muted">Changes are saved with the page&apos;s Save changes button.</span>
          <button type="button" className="adm-btn sm" onClick={reset} disabled={!changed}>Reset to default</button>
        </div>
      </div>
    </details>
  );
}
