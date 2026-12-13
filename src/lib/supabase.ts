import { createClient } from '@supabase/supabase-js';
import type { Database } from './database.types';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
  auth: {
    // Sessions live in memory only for this visit. Nothing is kept in
    // browser storage, so a fresh app launch never restores a previous
    // sign-in and always lands on the login screen.
    persistSession: false,
    autoRefreshToken: true,
  },
});
