async function request(path, options) {
  const res = await fetch(`/api${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options && options.headers) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export function createDecision(payload) {
  return request("/decisions", { method: "POST", body: JSON.stringify(payload) });
}

export function getDecision(token) {
  return request(`/decisions/${token}`, { method: "GET" });
}

export function joinDecision(token, payload) {
  return request(`/decisions/${token}/join`, { method: "POST", body: JSON.stringify(payload) });
}

export function negotiateDecision(token) {
  return request(`/decisions/${token}/negotiate`, { method: "POST" });
}

export function voteDecision(token, payload) {
  return request(`/decisions/${token}/vote`, { method: "POST", body: JSON.stringify(payload) });
}

export function placesAutocomplete(input) {
  return request(`/places-autocomplete?input=${encodeURIComponent(input)}`, { method: "GET" });
}
