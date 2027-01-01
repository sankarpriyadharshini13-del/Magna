"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import * as auth from "@/services/auth";
import { checkAdmin } from "@/services/adminAccess";
import { isSupabaseConfigured } from "@/lib/supabaseConfig";
import type { UserProfile } from "@/types";

interface AuthValue {
  user: UserProfile | null;
  /** False until the initial session check finished. */
  ready: boolean;
  configured: boolean;
  /** True when the server confirmed this user is an admin. */
  isAdmin: boolean;
  /** True right after the user opened a password-recovery email link. */
  recovering: boolean;
  signIn: typeof auth.signIn;
  signInWithPhone: typeof auth.signInWithPhone;
  /** Admin sign-in with the store phone number (Admin → Settings → Store profile) + password. */
  signInWithAdminPhone: typeof auth.signInWithAdminPhone;
  signUp: typeof auth.signUp;
  signOut: () => Promise<void>;
  sendPasswordReset: typeof auth.sendPasswordReset;
  updatePassword: typeof auth.updatePassword;
  updateProfile: (fields: { name: string; phone: string }) => Promise<auth.Result>;
}
const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [ready, setReady] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    let alive = true;
    // The initial session read and the first auth event race each other: if the event lands first,
    // ignore the older getSession() result so it can never overwrite a fresh sign-in with null.
    // Handle password-recovery links even if Supabase redirected to the Site URL instead of /auth/reset.
    if (
      typeof window !== "undefined" &&
      window.location.hash.includes("type=recovery")
    ) {
      setRecovering(true);
      if (window.location.pathname !== "/auth/reset") {
        window.location.replace(`/auth/reset${window.location.search}${window.location.hash}`);
        return;
      }
    }
    let authEventSeen = false;
    let unsubscribe: (() => void) | undefined;
    auth.getSession().then((u) => {
      if (alive && !authEventSeen) {
        setUser(u);
        setReady(true);
      }
    }).catch(() => {
      // The auth runtime couldn't be fetched (offline / blocked): carry on signed out rather than
      // leaving the account screen stuck on its loading state.
      if (alive) setReady(true);
    });
    // The Supabase runtime loads on demand, so subscribing resolves a tick later; the session read
    // above waits on the same module, so the subscription is in place before it can report anything.
    auth
      .onAuthChange((event, profile) => {
        if (!alive) return;
        authEventSeen = true;
        setUser(profile);
        setReady(true);
        if (event === "PASSWORD_RECOVERY") {
          setRecovering(true);
          if (typeof window !== "undefined" && window.location.pathname !== "/auth/reset") {
            window.location.replace(`/auth/reset${window.location.search}${window.location.hash}`);
          }
        }
        if (event === "SIGNED_OUT") setRecovering(false);
      })
      .then((off) => {
        if (alive) unsubscribe = off;
        else off();
      })
      .catch(() => {
        if (alive) setReady(true);
      });
    return () => {
      alive = false;
      unsubscribe?.();
    };
  }, []);

  // Ask the server (not the browser) whether this account is an admin.
  useEffect(() => {
    let alive = true;
    if (!user) {
      setIsAdmin(false);
      return;
    }
    checkAdmin().then((ok) => alive && setIsAdmin(ok));
    return () => {
      alive = false;
    };
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const signOut = useCallback(async () => {
    await auth.signOut();
    setUser(null);
  }, []);

  const updateProfile = useCallback(
    async (fields: { name: string; phone: string }) => {
      if (!user) return { error: "You're signed out." };
      const res = await auth.updateProfile(user.id, fields);
      if (!res.error) setUser({ ...user, name: fields.name.trim(), phone: fields.phone.trim() || null });
      return res;
    },
    [user],
  );

  const value = useMemo<AuthValue>(
    () => ({
      user,
      ready,
      configured: isSupabaseConfigured,
      recovering,
      isAdmin,
      signIn: auth.signIn,
      signInWithPhone: auth.signInWithPhone,
      signInWithAdminPhone: auth.signInWithAdminPhone,
      signUp: auth.signUp,
      signOut,
      sendPasswordReset: auth.sendPasswordReset,
      updatePassword: auth.updatePassword,
      updateProfile,
    }),
    [user, ready, recovering, isAdmin, signOut, updateProfile],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
