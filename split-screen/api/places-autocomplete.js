import { autocomplete } from "./_lib/places.js";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const input = (req.query.input || "").toString().trim();
  if (!input || input.length < 2) {
    res.status(200).json({ suggestions: [] });
    return;
  }

  try {
    const suggestions = await autocomplete(input);
    res.status(200).json({ suggestions });
  } catch (e) {
    res.status(200).json({ suggestions: [] });
  }
}
