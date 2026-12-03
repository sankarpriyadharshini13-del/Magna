/**
 * Supabase environment flags, kept apart from lib/supabase.ts on purpose: pages that only need to know
 * whether sign-in is configured must not pull @supabase/supabase-js into their bundle.
 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** True once NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are set. */
export const isSupabaseConfigured = Boolean(url && key);

export const supabaseUrl = url;
export const supabaseAnonKey = key;
