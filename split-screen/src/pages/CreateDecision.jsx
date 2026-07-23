import { useEffect, useRef, useState } from "react";
import { navigate } from "../App.jsx";
import { createDecision, placesAutocomplete } from "../lib/api.js";
import { markHost } from "../lib/identity.js";
import { CATEGORY_PRESETS, styles } from "../styles.js";

export default function CreateDecision() {
  const [category, setCategory] = useState("food");
  const [location, setLocation] = useState("");
  const [locationPlaceId, setLocationPlaceId] = useState(null);
  const [note, setNote] = useState("");
  const [deadlineMinutes, setDeadlineMinutes] = useState(30);
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const debounceRef = useRef(null);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!location.trim() || locationPlaceId) {
      setSuggestions([]);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      try {
        const data = await placesAutocomplete(location.trim());
        setSuggestions(data.suggestions || []);
      } catch {
        setSuggestions([]);
      }
    }, 300);
    return () => clearTimeout(debounceRef.current);
  }, [location, locationPlaceId]);

  function pickSuggestion(s) {
    setLocation(s.description);
    setLocationPlaceId(s.place_id);
    setSuggestions([]);
    setShowSuggestions(false);
  }

  async function handleSubmit() {
    if (!location.trim()) {
      setErrorMsg("Add a location or context first.");
      return;
    }
    setSubmitting(true);
    setErrorMsg("");
    try {
      const { token } = await createDecision({
        category,
        location: location.trim(),
        place_id: locationPlaceId,
        note: note.trim(),
        deadline_minutes: deadlineMinutes,
      });
      markHost(token);
      navigate(`/d/${token}`);
    } catch (e) {
      setErrorMsg(e.message || "Couldn't create decision — try again.");
      setSubmitting(false);
    }
  }

  return (
    <div style={styles.card}>
      <label style={styles.label}>What are you deciding?</label>
      <div style={styles.pillRow}>
        {Object.entries(CATEGORY_PRESETS).map(([key, val]) => (
          <button
            key={key}
            onClick={() => val.enabled && setCategory(key)}
            disabled={!val.enabled}
            title={val.enabled ? undefined : "Coming soon"}
            style={{
              ...styles.pill,
              ...(category === key ? styles.pillActive : {}),
              ...(val.enabled ? {} : styles.pillDisabled),
            }}
          >
            {val.label}
            {!val.enabled && " (soon)"}
          </button>
        ))}
      </div>

      <label style={styles.label}>Where / context</label>
      <div style={styles.autocompleteWrap}>
        <input
          style={styles.input}
          value={location}
          onChange={(e) => {
            setLocation(e.target.value);
            setLocationPlaceId(null);
            setShowSuggestions(true);
          }}
          onFocus={() => setShowSuggestions(true)}
          onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
          placeholder="Neighborhood, city, or address"
        />
        {showSuggestions && suggestions.length > 0 && (
          <div style={styles.autocompleteList}>
            {suggestions.map((s) => (
              <div
                key={s.place_id}
                style={styles.autocompleteItem}
                onMouseDown={() => pickSuggestion(s)}
              >
                {s.description}
              </div>
            ))}
          </div>
        )}
      </div>

      <label style={styles.label}>Note (optional)</label>
      <input
        style={styles.input}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Anything else the group should know"
      />

      <label style={styles.label}>Deadline</label>
      <div style={styles.pillRow}>
        {[15, 30, 60].map((m) => (
          <button
            key={m}
            onClick={() => setDeadlineMinutes(m)}
            style={{ ...styles.pill, ...(deadlineMinutes === m ? styles.pillActive : {}) }}
          >
            {m} min
          </button>
        ))}
      </div>

      {errorMsg && <div style={styles.errorText}>{errorMsg}</div>}

      <button
        style={{ ...styles.primaryBtn, ...(submitting ? styles.primaryBtnDisabled : {}) }}
        onClick={handleSubmit}
        disabled={submitting}
      >
        {submitting ? "Creating…" : "Create & get share link →"}
      </button>
    </div>
  );
}
