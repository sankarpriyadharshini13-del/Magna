import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { isSupabaseConfigured, supabaseAnonKey, supabaseUrl } from "./supabaseConfig";

export { isSupabaseConfigured };

let client: SupabaseClient | null = null;

/**
 * Browser Supabase client (singleton). Returns null when env vars are missing.
 *
 * services/auth and services/adminAccess load this module with a dynamic import(), so the
 * @supabase/supabase-js runtime is fetched after the page is interactive instead of blocking it — and
 * only for visitors who actually sign in or open the account menu.
 */
export function getSupabase(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!client) {
    client = createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
  }
  return client;
}
