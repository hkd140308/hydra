"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// The project URL and publishable key are designed to be public (data is protected
// by Row Level Security), so sensible defaults live here; env vars can override them.
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://axmiacootemjwwdrdhtg.supabase.co";
const KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_ln-DchKINBxx_A9148WA3A_4Q7jHqAI";

let client: SupabaseClient | null = null;

export function supabase(): SupabaseClient {
  if (!client) {
    client = createClient(URL, KEY, {
      auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
  }
  return client;
}
