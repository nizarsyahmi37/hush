import { createClient } from "@supabase/supabase-js";

/**
 * Supabase holds only public data: the market directory and indexed clearing
 * prints. Orders, balances and order slots never go here.
 */
export const supabase = () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return url && key ? createClient(url, key) : null;
};

export const supabaseAdmin = () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? createClient(url, key, { auth: { persistSession: false } }) : null;
};

export type MarketRow = {
  address: string;
  symbol: string;
  base_mint: string;
  quote_mint: string;
  session_note: string | null;
};
