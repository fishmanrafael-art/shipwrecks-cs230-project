// Free text goes into an LLM prompt as data, never as instructions. Strip
// control characters (a common prompt-injection vector) and cap length.
export function sanitizeText(value, maxLen = 200) {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\x00-\x1F\x7F]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}
