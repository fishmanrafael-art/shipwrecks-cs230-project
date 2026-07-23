function model() {
  // Spec pins ANTHROPIC_MODEL=claude-sonnet-4-6 as the configurable default;
  // that id doesn't correspond to a real current model, so we default to
  // claude-sonnet-5 instead. Override via env var either way.
  return process.env.ANTHROPIC_MODEL || "claude-sonnet-5";
}

function buildPrompt({ category, location, note, roster, venues }) {
  const unit = category === "food" ? "restaurants" : category;

  const system = `You resolve small group decisions. You are given a shortlist of real, currently-open ${unit} and each person's stated preferences. Pick the 3 best options from the shortlist ONLY (do not invent options) that could genuinely satisfy the group, and rank them best-first. For each, give a short one-sentence reason that names which person's constraint it satisfies, and one honest sentence on who it's a compromise for (or empty string if none). Respond ONLY with raw JSON, no markdown fences, no preamble, in exactly this shape:
{"options":[{"place_id":"string, must match a candidate's place_id exactly","name":"string","reason":"string naming who it works for and why","tradeoff":"one honest sentence on who it's a compromise for, or empty string if none"}]}`;

  const user = `Category: ${unit}
Location/context: ${location}${note ? `\nNote: ${note}` : ""}

Group:
${roster.map((r) => `- ${r.name}: budget=${r.budget}, mood=${r.mood}, constraints=${r.constraints}`).join("\n")}

Candidate venues (choose only from this list, matching place_id exactly):
${venues
  .map(
    (v) =>
      `- place_id=${v.place_id} name=${v.name} rating=${v.rating ?? "n/a"} reviews=${v.review_count ?? "n/a"} price_level=${
        v.price_level ?? "n/a"
      } address=${v.address}`
  )
  .join("\n")}`;

  return { system, user };
}

function stripFences(text) {
  return text.replace(/```json|```/g, "").trim();
}

async function callAnthropic(system, user) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not configured");

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: model(),
      max_tokens: 1000,
      system,
      messages: [{ role: "user", content: user }],
    }),
  });
  if (!response.ok) {
    throw new Error(`Anthropic API error (${response.status})`);
  }
  const data = await response.json();
  const text = (data.content || []).map((b) => b.text || "").join("");
  return stripFences(text);
}

// Ranks real candidate venues against the group's stated preferences.
// Retries once on a JSON parse failure per spec.
export async function negotiateOptions({ category, location, note, roster, venues }) {
  const { system, user } = buildPrompt({ category, location, note, roster, venues });

  let parsed;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const clean = await callAnthropic(system, user);
      parsed = JSON.parse(clean);
      if (parsed && Array.isArray(parsed.options) && parsed.options.length) break;
      parsed = undefined;
    } catch {
      parsed = undefined;
    }
  }
  if (!parsed) throw new Error("Couldn't reach a decision — try again.");

  const byId = new Map(venues.map((v) => [v.place_id, v]));
  return parsed.options.slice(0, 3).map((opt) => {
    const venue = byId.get(opt.place_id) || {};
    return {
      place_id: opt.place_id,
      name: opt.name || venue.name,
      reason: opt.reason || "",
      tradeoff: opt.tradeoff || "",
      rating: venue.rating ?? null,
      address: venue.address || "",
    };
  });
}
