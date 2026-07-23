import { useEffect, useMemo, useRef, useState } from "react";
import { navigate } from "../App.jsx";
import ConvergenceLines from "../components/ConvergenceLines.jsx";
import { getDecision, joinDecision, negotiateDecision, voteDecision } from "../lib/api.js";
import { getParticipantId, isHost, setParticipantId } from "../lib/identity.js";
import { supabase } from "../lib/supabaseClient.js";
import { CATEGORY_PRESETS, LINE_COLORS, styles } from "../styles.js";

const POLL_MS = 5000;
const MAX_PARTICIPANTS = 8;
const MAX_NEGOTIATE_RUNS = 3;

function formatCountdown(deadlineAt) {
  const ms = new Date(deadlineAt).getTime() - Date.now();
  if (ms <= 0) return "deadline passed";
  const mins = Math.floor(ms / 60000);
  const secs = Math.floor((ms % 60000) / 1000);
  return `${mins}m ${secs.toString().padStart(2, "0")}s left`;
}

function mapsUrl(option) {
  if (option.place_id) {
    return `https://www.google.com/maps/place/?q=place_id:${option.place_id}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(option.name)}`;
}

export default function DecisionRoom({ token }) {
  const [decision, setDecision] = useState(null);
  const [participants, setParticipants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [name, setName] = useState("");
  const [budget, setBudget] = useState("medium");
  const [mood, setMood] = useState("");
  const [diet, setDiet] = useState("");
  const [joining, setJoining] = useState(false);
  const [negotiating, setNegotiating] = useState(false);
  const [voting, setVoting] = useState(false);
  const [tick, setTick] = useState(0);
  const pollRef = useRef(null);

  const participantId = getParticipantId(token);
  const host = isHost(token);
  const joined = Boolean(participantId) && participants.some((p) => p.id === participantId);

  async function refresh() {
    try {
      const data = await getDecision(token);
      setDecision(data.decision);
      setParticipants(data.participants || []);
      setErrorMsg("");
    } catch (e) {
      setErrorMsg(e.message || "Couldn't load this decision.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
    pollRef.current = setInterval(refresh, POLL_MS);
    return () => clearInterval(pollRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  useEffect(() => {
    if (!supabase || !decision) return undefined;
    const channel = supabase
      .channel(`decision-${decision.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "decisions", filter: `id=eq.${decision.id}` },
        refresh
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "participants", filter: `decision_id=eq.${decision.id}` },
        refresh
      )
      .subscribe();
    return () => supabase.removeChannel(channel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [decision?.id]);

  // Local ticking clock so the countdown display stays live between polls.
  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, []);

  const preset = decision ? CATEGORY_PRESETS[decision.category] : null;
  const namedCount = participants.length;
  const tally = useMemo(() => {
    if (!decision?.options) return [];
    return decision.options.map((_, idx) => participants.filter((p) => p.vote_idx === idx).length);
  }, [decision, participants]);

  async function handleJoin() {
    if (!name.trim()) {
      setErrorMsg("Enter your name to join.");
      return;
    }
    setJoining(true);
    setErrorMsg("");
    try {
      const { participant } = await joinDecision(token, {
        name: name.trim(),
        budget,
        mood: mood.trim(),
        constraints: diet.trim(),
      });
      setParticipantId(token, participant.id);
      await refresh();
    } catch (e) {
      setErrorMsg(e.message || "Couldn't join — try again.");
    } finally {
      setJoining(false);
    }
  }

  async function handleNegotiate() {
    setNegotiating(true);
    setErrorMsg("");
    try {
      await negotiateDecision(token);
      await refresh();
    } catch (e) {
      setErrorMsg(e.message || "Couldn't reach a decision — try again.");
    } finally {
      setNegotiating(false);
    }
  }

  async function handleVote(optionIdx) {
    if (!participantId) return;
    setVoting(true);
    setErrorMsg("");
    try {
      await voteDecision(token, { participant_id: participantId, option_idx: optionIdx });
      await refresh();
    } catch (e) {
      setErrorMsg(e.message || "Couldn't record your vote — try again.");
    } finally {
      setVoting(false);
    }
  }

  function copyLink() {
    navigator.clipboard.writeText(window.location.href);
  }

  if (loading) {
    return <div style={styles.card}><p style={styles.centerText}>Loading…</p></div>;
  }

  if (!decision) {
    return (
      <div style={styles.card}>
        <p style={styles.errorText}>{errorMsg || "This decision doesn't exist or the link is wrong."}</p>
        <button style={styles.ghostBtn} onClick={() => navigate("/")}>← Start a new decision</button>
      </div>
    );
  }

  if (!joined) {
    return (
      <div style={styles.card}>
        <label style={styles.label}>{preset.label} — {decision.location}</label>
        <p style={styles.helpText}>Type your name and quick preferences to join. Takes about 15 seconds.</p>

        {participants.length >= MAX_PARTICIPANTS ? (
          <p style={styles.errorText}>This decision already has the max of {MAX_PARTICIPANTS} people.</p>
        ) : (
          <>
            <label style={styles.label}>Name</label>
            <input style={styles.input} value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" />

            <label style={styles.label}>Budget</label>
            <select style={styles.input} value={budget} onChange={(e) => setBudget(e.target.value)}>
              <option value="low">Budget: low</option>
              <option value="medium">Budget: medium</option>
              <option value="high">Budget: flexible</option>
            </select>

            <label style={styles.label}>Mood</label>
            <input
              style={styles.input}
              value={mood}
              onChange={(e) => setMood(e.target.value)}
              placeholder={preset.moodHint}
            />

            <label style={styles.label}>Constraints</label>
            <input
              style={styles.input}
              value={diet}
              onChange={(e) => setDiet(e.target.value)}
              placeholder="Diet, distance, accessibility, etc"
            />

            {errorMsg && <div style={styles.errorText}>{errorMsg}</div>}

            <button
              style={{ ...styles.primaryBtn, ...(joining ? styles.primaryBtnDisabled : {}) }}
              onClick={handleJoin}
              disabled={joining}
            >
              {joining ? "Joining…" : "Join →"}
            </button>
          </>
        )}
      </div>
    );
  }

  const showRoster = decision.status === "open";
  const showNegotiating = decision.status === "negotiating";
  const showResults = ["voting", "decided", "split"].includes(decision.status);
  const winnerIdx = decision.status === "decided" ? decision.winner_idx : -1;
  const runsUsed = decision.negotiate_count || 0;
  const runsLeft = MAX_NEGOTIATE_RUNS - runsUsed;

  return (
    <div style={showResults ? styles.resultWrap : styles.card}>
      {showRoster && (
        <>
          <label style={styles.label}>{preset.label} — {decision.location}</label>
          <div style={styles.shareBox}>
            <span style={styles.shareLink}>{window.location.href}</span>
            <button style={styles.copyBtn} onClick={copyLink}>Copy link</button>
          </div>
          <div style={styles.countdown}>{formatCountdown(decision.deadline_at)}</div>
          {decision.last_error && <div style={styles.errorText}>{decision.last_error}</div>}

          <label style={styles.label}>Who's in ({namedCount}/{MAX_PARTICIPANTS})</label>
          <div style={styles.rosterList}>
            {participants.map((p, i) => (
              <div key={p.id} style={styles.rosterItem}>
                <span style={{ ...styles.rosterDot, background: LINE_COLORS[i % LINE_COLORS.length] }} />
                {p.name}
                {p.id === participantId && <span style={{ color: "#6B7280" }}> (you)</span>}
              </div>
            ))}
          </div>

          {errorMsg && <div style={styles.errorText}>{errorMsg}</div>}

          {host ? (
            <button
              style={{ ...styles.primaryBtn, ...(negotiating || namedCount < 2 ? styles.primaryBtnDisabled : {}) }}
              onClick={handleNegotiate}
              disabled={negotiating || namedCount < 2}
            >
              {negotiating ? "Negotiating…" : namedCount < 2 ? "Need at least 2 people" : "Negotiate now"}
            </button>
          ) : (
            <p style={styles.noteText}>Waiting for the host to start the negotiation, or for the deadline to pass.</p>
          )}
        </>
      )}

      {showNegotiating && (
        <>
          <div style={styles.spinner} />
          <p style={styles.centerText}>Negotiating against real venue data…</p>
        </>
      )}

      {showResults && (
        <>
          <ConvergenceLines participants={participants} optionCount={decision.options?.length || 0} />

          <div style={styles.optionsCol}>
            {(decision.options || []).map((opt, idx) => {
              const myVote = participants.find((p) => p.id === participantId)?.vote_idx;
              return (
                <div
                  key={idx}
                  style={{ ...styles.optionCard, ...(winnerIdx === idx ? styles.optionCardWinner : {}) }}
                >
                  <div style={styles.optionHeader}>
                    <span style={styles.optionRank}>0{idx + 1}</span>
                    <span style={styles.optionName}>{opt.name}</span>
                    {tally[idx] > 0 && (
                      <span className="mono" style={styles.tallyBadge}>{tally[idx]}/{namedCount}</span>
                    )}
                  </div>
                  {(opt.rating || opt.address) && (
                    <p style={styles.optionMeta}>
                      {opt.rating ? `★ ${opt.rating}` : ""}{opt.rating && opt.address ? " · " : ""}{opt.address || ""}
                    </p>
                  )}
                  <p style={styles.optionReason}>{opt.reason}</p>
                  {opt.tradeoff && <p style={styles.optionTradeoff}>Tradeoff: {opt.tradeoff}</p>}
                  <a href={mapsUrl(opt)} target="_blank" rel="noreferrer" style={styles.optionLink}>
                    View on Google Maps →
                  </a>

                  <div style={styles.voteRow}>
                    <button
                      onClick={() => handleVote(idx)}
                      disabled={voting || decision.status !== "voting"}
                      style={{ ...styles.voteBtn, ...(myVote === idx ? styles.voteBtnActive : {}) }}
                    >
                      {myVote === idx ? "Your vote ✓" : "Vote for this"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {decision.status === "decided" && winnerIdx !== -1 && (
            <div style={styles.winnerBanner}>
              Converged on <strong>{decision.options[winnerIdx].name}</strong> — majority reached.{" "}
              <a href={mapsUrl(decision.options[winnerIdx])} target="_blank" rel="noreferrer" style={{ color: "#F2C14E" }}>
                Open in Maps →
              </a>
            </div>
          )}
          {decision.status === "split" && (
            <div style={styles.tieBanner}>
              Split vote — no majority. {host && runsLeft > 0 ? "Re-negotiate below, or talk it out." : "Talk it out."}
            </div>
          )}

          {errorMsg && <div style={styles.errorText}>{errorMsg}</div>}

          {decision.status === "split" && host && runsLeft > 0 && (
            <button
              style={{ ...styles.secondaryBtn, ...(negotiating ? styles.primaryBtnDisabled : {}) }}
              onClick={handleNegotiate}
              disabled={negotiating}
            >
              {negotiating ? "Re-negotiating…" : `Re-negotiate (${runsLeft} run${runsLeft === 1 ? "" : "s"} left)`}
            </button>
          )}
        </>
      )}
    </div>
  );
}
