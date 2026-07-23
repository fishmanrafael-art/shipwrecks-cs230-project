import { getSupabaseAdmin } from "../../_lib/supabaseAdmin.js";
import { runNegotiation } from "../../_lib/negotiateCore.js";

// Deadline enforcement is server-side and lazy: every state read compares
// the stored deadline_at against the current time (per spec — never trust
// client timers) and settles the decision before returning it.
async function settleIfPastDeadline(supabase, decision, participants) {
  const deadlinePassed = Date.now() >= new Date(decision.deadline_at).getTime();
  if (!deadlinePassed) return { decision, participants };

  if (decision.status === "open" && participants.length >= 2) {
    try {
      const updated = await runNegotiation(supabase, decision, participants);
      if (updated) decision = updated;
    } catch {
      // Rate-limited or transient failure: fall through and return current state.
    }
    return { decision, participants };
  }

  if (decision.status === "voting") {
    const cast = participants.filter((p) => p.vote_idx !== null && p.vote_idx !== undefined);
    const tally = (decision.options || []).map((_, idx) => cast.filter((p) => p.vote_idx === idx).length);
    const majorityNeeded = Math.floor(cast.length / 2) + 1;
    const winnerIdx = cast.length > 0 ? tally.findIndex((t) => t >= majorityNeeded) : -1;

    const { data } = await supabase
      .from("decisions")
      .update({
        status: winnerIdx !== -1 ? "decided" : "split",
        winner_idx: winnerIdx !== -1 ? winnerIdx : null,
      })
      .eq("id", decision.id)
      .select()
      .single();
    if (data) decision = data;
  }

  return { decision, participants };
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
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
    .eq("decision_id", decision.id)
    .order("joined_at", { ascending: true });

  const settled = await settleIfPastDeadline(supabase, decision, participants || []);

  res.status(200).json(settled);
}
