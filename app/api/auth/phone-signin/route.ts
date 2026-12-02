import { digitsOnly, isValidPhone, phoneMatches } from "@/lib/phone";
import { HttpError, dbError, handle, json, readJson } from "@/lib/server/http";
import { anonClient, serviceClient, serviceConfigured, supabaseConfigured } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

/**
 * Sign in with phone number + password by resolving the matching account's email on the server
 * and verifying the password against Supabase Auth. Never reveals whether a phone number exists.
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

  const last10 = digitsOnly(phone).slice(-10);
  const adminDb = serviceClient();
  const { data: rows, error } = await adminDb
    .from("profiles")
    .select("id, email, phone")
    .not("phone", "is", null)
    .ilike("phone", `%${last10}%`)
    .limit(10);

  if (error) throw dbError(error);

  const matches = (rows ?? []).filter((r) => phoneMatches(r.phone, phone));
  if (matches.length === 0) {
    throw new HttpError(401, "Incorrect phone number or password.");
  }

  const anon = anonClient();
  for (const row of matches) {
    let email = row.email?.trim() ?? "";
    if (!email) {
      const { data: userRes } = await adminDb.auth.admin.getUserById(row.id);
      email = userRes.user?.email?.trim() ?? "";
    }
    if (!email) continue;

    const { data: authData, error: authErr } = await anon.auth.signInWithPassword({ email, password });
    if (authData.session) {
      return json({
        access_token: authData.session.access_token,
        refresh_token: authData.session.refresh_token,
      });
    }
    if (authErr?.message.toLowerCase().includes("email not confirmed")) {
      throw new HttpError(401, "Please confirm your email first — check your inbox for the link.");
    }
  }

  throw new HttpError(401, "Incorrect phone number or password.");
});
