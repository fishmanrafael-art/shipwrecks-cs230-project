import { getSupabaseAdmin } from "../../_lib/supabaseAdmin.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const { token } = req.query;
  const { participant_id, option_idx } = req.body || {};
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
  if (decision.status !== "voting") {
    res.status(400).json({ error: "Voting isn't open right now." });
    return;
  }
  if (
    typeof option_idx !== "number" ||
    !Array.isArray(decision.options) ||
    option_idx < 0 ||
    option_idx >= decision.options.length
  ) {
    res.status(400).json({ error: "Invalid option." });
    return;
  }

  const { data: participant, error: pErr } = await supabase
    .from("participants")
    .select("id")
    .eq("id", participant_id)
    .eq("decision_id", decision.id)
    .single();
  if (pErr || !participant) {
    res.status(404).json({ error: "You're not part of this decision." });
    return;
  }

  await supabase.from("participants").update({ vote_idx: option_idx }).eq("id", participant_id);

  const { data: participants } = await supabase
    .from("participants")
    .select("*")
    .eq("decision_id", decision.id)
    .order("joined_at", { ascending: true });

  const tally = decision.options.map((_, idx) => participants.filter((p) => p.vote_idx === idx).length);
  const majorityNeeded = Math.floor(participants.length / 2) + 1;
  const winnerIdx = tally.findIndex((t) => t >= majorityNeeded);
  const allVoted = participants.every((p) => p.vote_idx !== null && p.vote_idx !== undefined);

  let decisionUpdate = null;
  if (winnerIdx !== -1) {
    decisionUpdate = { status: "decided", winner_idx: winnerIdx };
  } else if (allVoted) {
    decisionUpdate = { status: "split", winner_idx: null };
  }

  let updatedDecision = decision;
  if (decisionUpdate) {
    const { data } = await supabase
      .from("decisions")
      .update(decisionUpdate)
      .eq("id", decision.id)
      .select()
      .single();
    if (data) updatedDecision = data;
  }

  res.status(200).json({ decision: updatedDecision, participants });
}
