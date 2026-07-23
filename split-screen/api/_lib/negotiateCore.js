import { findCandidateVenues } from "./places.js";
import { negotiateOptions } from "./anthropic.js";

const MAX_NEGOTIATE_RUNS = 3;

// Shared by the host-triggered /negotiate route and the lazy auto-trigger
// that fires when a decision's deadline passes while still 'open'.
export async function runNegotiation(supabase, decision, participants) {
  if ((decision.negotiate_count || 0) >= MAX_NEGOTIATE_RUNS) {
    throw new Error("Negotiate limit reached (3 runs max) for this decision.");
  }
  if (participants.length < 2) {
    throw new Error("Need at least two people before negotiating.");
  }

  await supabase.from("decisions").update({ status: "negotiating" }).eq("id", decision.id);

  const constraintsSummary = participants
    .map((p) => p.constraints)
    .filter(Boolean)
    .slice(0, 3)
    .join(", ");

  const excluded = new Set(decision.excluded_place_ids || []);

  try {
    const { venues, insufficient } = await findCandidateVenues({
      category: decision.category,
      location: decision.location,
      constraintsSummary,
      lat: decision.location_lat,
      lng: decision.location_lng,
    });

    const usable = venues.filter((v) => !excluded.has(v.place_id));

    if (insufficient || usable.length < 3) {
      const { data } = await supabase
        .from("decisions")
        .update({
          status: "open",
          negotiate_count: (decision.negotiate_count || 0) + 1,
          last_error: "Not enough open options nearby — try a broader location or fewer constraints.",
        })
        .eq("id", decision.id)
        .select()
        .single();
      return data;
    }

    const roster = participants.map((p) => ({
      name: p.name,
      budget: p.budget,
      mood: p.mood || "no strong preference",
      constraints: p.constraints || "none",
    }));

    const options = await negotiateOptions({
      category: decision.category,
      location: decision.location,
      note: decision.note,
      roster,
      venues: usable,
    });

    const nextExcluded = [...excluded, ...options.map((o) => o.place_id)];

    await supabase
      .from("participants")
      .update({ vote_idx: null })
      .eq("decision_id", decision.id);

    const { data } = await supabase
      .from("decisions")
      .update({
        status: "voting",
        options,
        winner_idx: null,
        negotiate_count: (decision.negotiate_count || 0) + 1,
        excluded_place_ids: nextExcluded,
        last_error: null,
      })
      .eq("id", decision.id)
      .select()
      .single();
    return data;
  } catch (e) {
    await supabase
      .from("decisions")
      .update({
        status: "open",
        negotiate_count: (decision.negotiate_count || 0) + 1,
        last_error: e.message || "Couldn't reach a decision — try again.",
      })
      .eq("id", decision.id);
    throw e;
  }
}
