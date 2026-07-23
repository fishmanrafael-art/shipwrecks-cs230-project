import { useEffect, useState } from "react";
import { LINE_COLORS, styles } from "../styles.js";

// Ported from the split-screen.jsx design reference: one colored line per
// participant that bends toward the option they voted for.
export default function ConvergenceLines({ participants, optionCount }) {
  const [reveal, setReveal] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setReveal(true), 80);
    return () => clearTimeout(t);
  }, []);

  return (
    <svg style={styles.convergenceSvg} viewBox="0 0 600 260" preserveAspectRatio="none">
      {participants.map((p, i) => {
        const startY = 30 + i * (200 / Math.max(participants.length - 1, 1));
        const voted = p.vote_idx;
        const endY = voted !== null && voted !== undefined ? 40 + voted * 85 : startY;
        const color = LINE_COLORS[i % LINE_COLORS.length];
        return (
          <path
            key={p.id}
            d={`M 10 ${startY} C 220 ${startY}, 320 ${endY}, 560 ${endY}`}
            fill="none"
            stroke={color}
            strokeWidth={voted !== null && voted !== undefined ? 3 : 1.5}
            opacity={reveal ? (voted !== null && voted !== undefined ? 0.95 : 0.35) : 0}
            style={{ transition: "all 0.6s ease" }}
          />
        );
      })}
    </svg>
  );
}
