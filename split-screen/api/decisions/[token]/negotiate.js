import { getSupabaseAdmin } from "../../_lib/supabaseAdmin.js";
import { runNegotiation } from "../../_lib/negotiateCore.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const { token } = req.query;
  const supabase = getSupabaseAdmin();

  const { data: decision, error } = await supabase
    .from("decisions")
    .select("*")
    .eq("token", token)
    .single();
  if (error || !decision) {
    res.status(404).json({ error: "Decision not found." });
    return;
  }

  const { data: participants } = await supabase
    .from("participants")
    .select("*")
    .eq("decision_id", decision.id);

  try {
    const updated = await runNegotiation(supabase, decision, participants || []);
    res.status(200).json({ decision: updated });
  } catch (e) {
    res.status(400).json({ error: e.message || "Couldn't reach a decision — try again." });
  }
}
