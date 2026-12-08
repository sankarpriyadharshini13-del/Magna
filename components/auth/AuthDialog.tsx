"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Dialog from "@/components/ui/Dialog";
import PasswordField from "./PasswordField";
import { useUI } from "@/context/UIContext";
import { useAuth } from "@/context/AuthContext";
import { checkAdmin } from "@/services/adminAccess";
import { getAccessToken } from "@/services/auth";
import { isValidPhone } from "@/lib/phone";

type Mode = "signin" | "signup" | "forgot";
type SignInBy = "email" | "phone";
const EMAIL_RE = /^\S+@\S+\.\S+$/;

export default function AuthDialog() {
  const { panel, close, open: openPanel } = useUI();
  const router = useRouter();
  const { user, ready, isAdmin, configured, signIn, signInWithPhone, signUp, signOut, sendPasswordReset } = useAuth();
  const [mode, setMode] = useState<Mode>("signin");
  const [signInBy, setSignInBy] = useState<SignInBy>("email");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const firstField = useRef<HTMLInputElement>(null);
  const open = panel === "account";

  // /?signin=1 (used when someone opens a protected page such as /admin while signed out).
  useEffect(() => {
    if (!ready) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("signin") === "1") {
      if (!user) openPanel("account");
      params.delete("signin");
      const qs = params.toString();
      window.history.replaceState(null, "", window.location.pathname + (qs ? `?${qs}` : ""));
    }
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  // Reset transient state each time the dialog opens or the mode changes.
  useEffect(() => { if (open) { setError(""); setNotice(""); } }, [open]);
  const switchMode = (m: Mode) => { setError(""); setNotice(""); setMode(m); };
  useEffect(() => { if (!open) { setPassword(""); setBusy(false); } }, [open]);
  // Close after a successful sign-in.
  useEffect(() => { if (open && user && mode !== "signin") setMode("signin"); }, [open, user, mode]);

  /**
   * Welcome email — sent the first time the customer actually has a session. When Supabase requires
   * email confirmation the sign-up call returns no session, so the first sign-in sends it instead.
   * The server de-duplicates through `email_log`, so calling this on every sign-in is harmless.
   */
  const sendWelcome = () => {
    void getAccessToken()
      .then((token) => {
        if (!token) return null;
        return fetch("/api/account/welcome", { method: "POST", headers: { Authorization: `Bearer ${token}` } });
      })
      .catch(() => undefined);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(""); setNotice("");

    if (mode === "signin") {
      const raw = signInBy === "phone" ? phone.trim() : email.trim();
      const usePhone = signInBy === "phone" ? !EMAIL_RE.test(raw) : (!EMAIL_RE.test(raw) && isValidPhone(raw));
      if (usePhone) {
        if (!isValidPhone(raw)) return setError("Please enter a valid phone number.");
      } else if (!EMAIL_RE.test(raw)) {
        return setError(signInBy === "phone" ? "Please enter a valid phone number." : "Please enter a valid email address.");
      }
      if (password.length < 8) return setError("Password must be at least 8 characters.");
      setBusy(true);
      try {
        const r = usePhone ? await signInWithPhone(raw, password) : await signIn(raw, password);
        if (r.error) return setError(r.error);
        // First sign-in of a confirmed address: this is where the welcome email goes out.
        sendWelcome();
        close();
        // The server decides who is an admin; admins go straight to the admin panel.
        if (await checkAdmin()) router.push("/admin");
      } finally {
        setBusy(false);
      }
      return;
    }

    if (mode === "signup" && !name.trim()) return setError("Please enter your name.");
    if (!EMAIL_RE.test(email.trim())) return setError("Please enter a valid email address.");
    if (mode === "signup" && !isValidPhone(phone)) return setError("Please enter a valid phone number (at least 10 digits).");
    if (mode !== "forgot" && password.length < 8) return setError("Password must be at least 8 characters.");
    setBusy(true);
    try {
      if (mode === "signup") {
        const r = await signUp(name, email, phone, password);
        if (r.error) return setError(r.error);
        if (r.needsConfirmation) { setNotice(`We've sent a confirmation link to ${email.trim()}. Open it to activate your account, then sign in.`); setMode("signin"); }
        else {
          // Welcome email (once per account — the server de-duplicates through email_log).
          sendWelcome();
          close();
        }
      } else {
        const r = await sendPasswordReset(email);
        if (r.error) return setError(r.error);
        setNotice(`If an account exists for ${email.trim()}, a reset link is on its way.`);
      }
    } finally {
      setBusy(false);
    }
  };

  const title = user ? "Your account" : mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Reset password";

  return (
    <Dialog open={open} onClose={close} variant="center" title={title} initialFocus={() => firstField.current}>
      {user ? (
        <div className="space-y-4">
          <div className="flex items-center gap-4 rounded-2xl border border-forest/10 bg-sand/40 p-4">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-forest font-display text-lg font-bold text-cream shadow-sm">
              {user.name[0]?.toUpperCase() || "M"}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-display text-lg font-bold text-forest">Hello, {user.name.split(" ")[0]}.</p>
              <p className="truncate text-xs text-ink/65">{user.email}</p>
            </div>
          </div>
          <div className="grid gap-2.5 pt-2">
            {isAdmin && <Link href="/admin" onClick={close} className="btn-primary w-full">Open admin panel</Link>}
            {!isAdmin && <Link href="/orders" onClick={close} className="btn-primary w-full">My orders</Link>}
            <Link href="/account" onClick={close} className="btn-secondary w-full">Manage account</Link>
            <button type="button" className="btn-secondary w-full" onClick={async () => { await signOut(); close(); }}>Sign out</button>
          </div>
        </div>
      ) : !configured ? (
        <p role="alert" className="rounded-2xl bg-sand p-4 text-sm leading-relaxed text-ink/75">
          Login isn&apos;t set up yet. Add <code className="rounded bg-white/70 px-1">NEXT_PUBLIC_SUPABASE_URL</code> and <code className="rounded bg-white/70 px-1">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to <code className="rounded bg-white/70 px-1">.env.local</code>, then restart the server.
        </p>
      ) : (
        <form onSubmit={submit} noValidate>
          {mode !== "forgot" && (
            <div role="tablist" aria-label="Account" className="mb-5 grid grid-cols-2 rounded-full bg-sand p-1 text-sm font-semibold">
              {(["signin", "signup"] as const).map((m) => (
                <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => switchMode(m)} className={`focus-ring rounded-full py-2.5 transition-colors ${mode === m ? "bg-forest text-cream shadow-soft" : "text-forest/70 hover:text-forest"}`}>
                  {m === "signin" ? "Sign in" : "Create account"}
                </button>
              ))}
            </div>
          )}
          {mode === "forgot" && (
            <div className="mb-5 rounded-2xl border border-forest/10 bg-sand/40 p-4 text-center">
              <p className="font-display text-base font-bold text-forest">Forgot your password?</p>
              <p className="mt-1 text-xs leading-relaxed text-ink/70">
                Enter your registered email address and we&apos;ll send you a secure link to set a new password.
              </p>
            </div>
          )}
          <div className="space-y-4">
            {mode === "signin" && (
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label htmlFor={signInBy === "email" ? "auth-email" : "auth-signin-phone"} className="text-sm font-semibold text-forest">
                    {signInBy === "email" ? "Email" : "Phone number"}
                  </label>
                  <div role="group" aria-label="Sign in method" className="inline-flex rounded-full bg-sand p-0.5 text-xs font-semibold">
                    {(["email", "phone"] as const).map((method) => (
                      <button
                        key={method}
                        type="button"
                        aria-pressed={signInBy === method}
                        onClick={() => { setSignInBy(method); setError(""); }}
                        className={`focus-ring rounded-full px-3 py-1 transition-colors ${signInBy === method ? "bg-forest text-cream shadow-sm" : "text-forest/70 hover:text-forest"}`}
                      >
                        {method === "email" ? "Email" : "Phone"}
                      </button>
                    ))}
                  </div>
                </div>
                {signInBy === "email" ? (
                  <input id="auth-email" ref={firstField} type="email" inputMode="email" className="field" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
                ) : (
                  <input id="auth-signin-phone" ref={firstField} type="tel" inputMode="tel" className="field" autoComplete="tel" placeholder="e.g. +91 98765 43210" value={phone} onChange={(e) => setPhone(e.target.value)} />
                )}
              </div>
            )}
            {mode === "signup" && (
              <div>
                <label htmlFor="auth-name" className="mb-1.5 block text-sm font-semibold text-forest">Full name</label>
                <input id="auth-name" ref={firstField} className="field" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} />
              </div>
            )}
            {mode !== "signin" && (
              <div>
                <label htmlFor="auth-email" className="mb-1.5 block text-sm font-semibold text-forest">Email</label>
                <input id="auth-email" ref={mode === "signup" ? undefined : firstField} type="email" inputMode="email" className="field" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
            )}
            {mode === "signup" && (
              <div>
                <label htmlFor="auth-phone" className="mb-1.5 block text-sm font-semibold text-forest">Phone number</label>
                <input id="auth-phone" type="tel" inputMode="tel" className="field" autoComplete="tel" required placeholder="e.g. +91 98765 43210" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </div>
            )}
            {mode !== "forgot" && (
              <PasswordField id="auth-password" label="Password" value={password} onChange={setPassword} autoComplete={mode === "signin" ? "current-password" : "new-password"} hint={mode === "signup" ? "At least 8 characters." : undefined} />
            )}
          </div>
          {error && <p role="alert" className="mt-4 text-sm font-medium text-red-700">{error}</p>}
          {notice && <p role="status" className="mt-4 rounded-2xl bg-leaf/10 p-3 text-sm text-forest">{notice}</p>}
          <button type="submit" disabled={busy} className="btn-primary mt-6 w-full disabled:opacity-60">
            {busy ? "Please wait…" : mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Send reset link"}
          </button>
          <div className="mt-4 text-center text-sm">
            {mode === "signin" && <button type="button" className="focus-ring rounded font-semibold text-forest underline-offset-4 hover:text-leaf hover:underline" onClick={() => switchMode("forgot")}>Forgot password?</button>}
            {mode === "forgot" && <button type="button" className="focus-ring rounded font-semibold text-forest underline-offset-4 hover:text-leaf hover:underline" onClick={() => switchMode("signin")}>Back to sign in</button>}
          </div>
        </form>
      )}
    </Dialog>
  );
}
