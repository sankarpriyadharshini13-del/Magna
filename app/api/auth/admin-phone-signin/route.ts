import { isValidPhone, phoneMatches } from "@/lib/phone";
import { HttpError, dbError, handle, json, readJson } from "@/lib/server/http";
import { mergeSettings } from "@/lib/server/model";
import { anonClient, serviceClient, serviceConfigured, supabaseConfigured } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

/** Same message for every failure, so the screen never reveals which part was wrong. */
const INCORRECT = "Incorrect phone number or password.";

/**
 * Admin sign-in with the store phone number + password.
 *
 * The number is the one saved in Admin → Settings → Store profile (`store.phone`), which is a public
 * store detail — so knowing it grants nothing on its own. The password is still verified against
 * Supabase Auth and the account must be listed in `admin_members`, exactly like an email sign-in.
 * The owner is tried first (the usual case); an invited admin can use the same number with their
 * own password.
 */
export const POST = handle(async (req) => {
  if (!supabaseConfigured) throw new HttpError(503, "Login isn't configured on the server.");
  if (!serviceConfigured) {
    throw new HttpError(503, "Phone sign-in isn't available right now. Please sign in with your email address.");
  }

  const body = await readJson<{ phone?: unknown; password?: unknown }>(req, 2000);
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!isValidPhone(phone) || !password) {
    throw new HttpError(400, "Enter a valid phone number and password.");
  }

  const db = serviceClient();

  // Only the saved store number works; a blank field in Settings means phone sign-in is off.
  const { data: settings, error: settingsErr } = await db.from("app_settings").select("data").eq("id", 1).maybeSingle();
  if (settingsErr) throw dbError(settingsErr);
  if (!phoneMatches(mergeSettings(settings?.data).store.phone, phone)) {
    throw new HttpError(401, INCORRECT);
  }

  const { data: members, error: membersErr } = await db.from("admin_members").select("user_id, email, role");
  if (membersErr) throw dbError(membersErr);

  const rows = [...(members ?? [])]
    .sort((a, b) => Number(b.role === "owner") - Number(a.role === "owner"))
    .slice(0, 5);

  const anon = anonClient();
  for (const row of rows) {
    // The address Supabase Auth knows is authoritative — admin_members.email can go stale after an
    // email change, and signing in with the stale one would always fail.
    const { data: userRes } = await db.auth.admin.getUserById(row.user_id);
    const email = (userRes?.user?.email ?? row.email ?? "").trim();
    if (!email) continue;

    const { data: authData, error: authErr } = await anon.auth.signInWithPassword({ email, password });
    if (authData.session) {
      return json({
        access_token: authData.session.access_token,
        refresh_token: authData.session.refresh_token,
      });
    }

    const message = authErr?.message.toLowerCase() ?? "";
    if (message.includes("email not confirmed")) {
      throw new HttpError(401, "Please confirm your email first — check your inbox for the link.");
    }
    if (message.includes("rate limit") || message.includes("too many")) {
      throw new HttpError(429, "Too many attempts. Please wait a minute and try again.");
    }
  }

  throw new HttpError(401, INCORRECT);
});
