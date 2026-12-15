import { createBrowserClient } from "@supabase/ssr";

// Browser client. Create it inside event handlers, not at module load, so the static build does not need env vars.
export function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. See web/.env.example.");
  return createBrowserClient(url, key);
}
