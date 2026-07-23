import { getSupabaseAdmin } from "../_lib/supabaseAdmin.js";
import { generateToken } from "../_lib/token.js";
import { sanitizeText } from "../_lib/sanitize.js";
import { placeLatLng } from "../_lib/places.js";

const ALLOWED_CATEGORIES = new Set(["food"]); // movie/trip stubbed behind a flag for MVP
const ALLOWED_DEADLINES = new Set([15, 30, 60]);

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const { category, location, place_id, note, deadline_minutes } = req.body || {};

  if (!ALLOWED_CATEGORIES.has(category)) {
    res.status(400).json({ error: "That category isn't available yet." });
    return;
  }
  const cleanLocation = sanitizeText(location, 200);
  if (!cleanLocation) {
    res.status(400).json({ error: "Location is required." });
    return;
  }
  const minutes = ALLOWED_DEADLINES.has(deadline_minutes) ? deadline_minutes : 30;

  let lat = null;
  let lng = null;
  if (place_id) {
    try {
      const loc = await placeLatLng(place_id);
      if (loc) {
        lat = loc.lat;
        lng = loc.lng;
      }
    } catch {
      // Non-fatal: negotiate falls back to text-based location search.
    }
  }

  const token = generateToken();
  const deadlineAt = new Date(Date.now() + minutes * 60_000).toISOString();

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("decisions")
    .insert({
      token,
      category,
      location: cleanLocation,
      location_lat: lat,
      location_lng: lng,
      note: sanitizeText(note, 300),
      deadline_at: deadlineAt,
      status: "open",
    })
    .select()
    .single();

  if (error) {
    res.status(500).json({ error: "Couldn't create decision." });
    return;
  }

  res.status(200).json({ token: data.token });
}
