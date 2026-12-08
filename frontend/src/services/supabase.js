import { createClient } from '@supabase/supabase-js';

const rawUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const rawAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();
const isPlaceholderUrl = !rawUrl || rawUrl.includes('YOUR-PROJECT');
const isPlaceholderKey = !rawAnonKey || rawAnonKey.startsWith('your-');
const url = isPlaceholderUrl ? '' : rawUrl;
const anonKey = isPlaceholderKey ? '' : rawAnonKey;

/**
 * Public Supabase client.
 * Only ever holds the anon key — the service-role key stays on the backend.
 * Used for auth (sign up / sign in) and for reading public storefront data.
 */
export const supabaseConfigured = Boolean(url && anonKey);

export const supabase = supabaseConfigured
  ? createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export function requireSupabase() {
  if (!supabase) {
    throw new Error(
      'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to frontend/.env'
    );
  }
  return supabase;
}
