import { useEffect, useState } from "react";
import CreateDecision from "./pages/CreateDecision.jsx";
import DecisionRoom from "./pages/DecisionRoom.jsx";
import { GLOBAL_CSS, styles } from "./styles.js";

function useRoute() {
  const [path, setPath] = useState(window.location.pathname);
  useEffect(() => {
    const onPop = () => setPath(window.location.pathname);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  return path;
}

export function navigate(path) {
  window.history.pushState({}, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

export default function App() {
  const path = useRoute();
  const match = path.match(/^\/d\/([^/]+)/);

  return (
    <div style={styles.page}>
      <link
        href="https://fonts.googleapis.com/css2?family=Overpass:wght@400;600;800&family=Overpass+Mono:wght@400;600&display=swap"
        rel="stylesheet"
      />
      <style>{`
        ${GLOBAL_CSS}
        @keyframes spin { to { transform: rotate(360deg); } }
      `}</style>

      <header style={styles.header}>
        <div style={styles.eyebrow}>GROUP DECISION · RESOLVED IN ONE ROUND</div>
        <h1 style={styles.h1}>
          <a href="/" onClick={(e) => { e.preventDefault(); navigate("/"); }} style={{ textDecoration: "none" }}>
            Split Screen
          </a>
        </h1>
      </header>

      {match ? <DecisionRoom token={match[1]} /> : <CreateDecision />}
    </div>
  );
}
