import { getSupabaseAdmin } from "../../_lib/supabaseAdmin.js";
import { sanitizeText } from "../../_lib/sanitize.js";

const MAX_PARTICIPANTS = 8;
const ALLOWED_BUDGETS = new Set(["low", "medium", "high"]);

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const { token } = req.query;
  const supabase = getSupabaseAdmin();

  const { data: decision, error: decisionErr } = await supabase
    .from("decisions")
    .select("id, status")
    .eq("token", token)
    .single();
  if (decisionErr || !decision) {
    res.status(404).json({ error: "Decision not found." });
    return;
  }

  const name = sanitizeText(req.body?.name, 60);
  if (!name) {
    res.status(400).json({ error: "Name is required." });
    return;
  }
  const budget = ALLOWED_BUDGETS.has(req.body?.budget) ? req.body.budget : "medium";
  const mood = sanitizeText(req.body?.mood, 200);
  const constraints = sanitizeText(req.body?.constraints, 200);

  const { count } = await supabase
    .from("participants")
    .select("id", { count: "exact", head: true })
    .eq("decision_id", decision.id);

  if ((count || 0) >= MAX_PARTICIPANTS) {
    res.status(400).json({ error: `This decision already has the max of ${MAX_PARTICIPANTS} people.` });
    return;
  }

  const { data: participant, error } = await supabase
    .from("participants")
    .insert({ decision_id: decision.id, name, budget, mood, constraints })
    .select()
    .single();

  if (error) {
    res.status(500).json({ error: "Couldn't join — try again." });
    return;
  }

  res.status(200).json({ participant });
}
