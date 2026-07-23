import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// Realtime/read-only client for the browser. Only the public anon key is
// ever shipped to the client; all writes go through the serverless API
// routes, which use the service-role key server-side.
export const supabase = url && anonKey ? createClient(url, anonKey) : null;
