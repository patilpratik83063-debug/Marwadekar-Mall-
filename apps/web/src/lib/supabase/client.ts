"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";
import type { Database } from "./database.types";

export type TypedClient = SupabaseClient<Database>;

let browserClient: TypedClient | undefined;

/** Singleton browser client. Uses the logged-in user's session, so RLS applies. */
export function supabaseBrowser(): TypedClient {
  browserClient ??= createBrowserClient<Database>(env.supabaseUrl, env.supabaseAnonKey);
  return browserClient;
}
