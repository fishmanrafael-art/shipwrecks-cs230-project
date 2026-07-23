const FIELD_MASK =
  "places.id,places.displayName,places.rating,places.userRatingCount,places.priceLevel,places.formattedAddress,places.currentOpeningHours.openNow";

function apiKey() {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key) throw new Error("GOOGLE_PLACES_API_KEY is not configured");
  return key;
}

async function textSearch({ query, lat, lng, radiusMeters }) {
  const body = {
    textQuery: query,
    openNow: true,
    maxResultCount: 20,
  };
  if (lat != null && lng != null) {
    body.locationBias = {
      circle: { center: { latitude: lat, longitude: lng }, radius: radiusMeters },
    };
  }

  const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": apiKey(),
      "X-Goog-FieldMask": FIELD_MASK,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`Places search failed (${res.status})`);
  }
  const data = await res.json();
  return (data.places || []).map((p) => ({
    place_id: p.id,
    name: p.displayName?.text || "Unknown",
    rating: p.rating ?? null,
    review_count: p.userRatingCount ?? null,
    price_level: p.priceLevel ?? null,
    address: p.formattedAddress || "",
    open_now: p.currentOpeningHours?.openNow ?? null,
  }));
}

// Per spec: fetch 15-20 candidates; if fewer than 3 usable come back, widen
// the search once (bigger radius / less specific query) before giving up.
export async function findCandidateVenues({ category, location, constraintsSummary, lat, lng }) {
  const unit = category === "food" ? "restaurants" : category;
  const firstQuery = `${constraintsSummary ? constraintsSummary + " " : ""}${unit} in ${location}`.trim();

  let venues = await textSearch({ query: firstQuery, lat, lng, radiusMeters: 3000 });
  let widened = false;

  if (venues.length < 3) {
    widened = true;
    const broadQuery = `${unit} in ${location}`;
    venues = await textSearch({ query: broadQuery, lat, lng, radiusMeters: 15000 });
  }

  return { venues, widened, insufficient: venues.length < 3 };
}

export async function autocomplete(input) {
  const res = await fetch("https://places.googleapis.com/v1/places:autocomplete", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": apiKey(),
    },
    body: JSON.stringify({ input }),
  });
  if (!res.ok) {
    throw new Error(`Places autocomplete failed (${res.status})`);
  }
  const data = await res.json();
  return (data.suggestions || [])
    .map((s) => s.placePrediction)
    .filter(Boolean)
    .map((p) => ({ place_id: p.placeId, description: p.text?.text || "" }));
}

export async function placeLatLng(placeId) {
  const res = await fetch(`https://places.googleapis.com/v1/places/${placeId}`, {
    method: "GET",
    headers: {
      "X-Goog-Api-Key": apiKey(),
      "X-Goog-FieldMask": "location",
    },
  });
  if (!res.ok) return null;
  const data = await res.json();
  return data.location ? { lat: data.location.latitude, lng: data.location.longitude } : null;
}
