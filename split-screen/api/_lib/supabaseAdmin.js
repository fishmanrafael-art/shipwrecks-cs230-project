import { createClient } from "@supabase/supabase-js";

let client = null;

// Service-role client, used only in serverless functions. Never import this
// from frontend code — the service key must never reach the browser.
export function getSupabaseAdmin() {
  if (client) return client;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) {
    throw new Error("SUPABASE_URL / SUPABASE_SERVICE_KEY are not configured");
  }
  client = createClient(url, key, { auth: { persistSession: false } });
  return client;
}
