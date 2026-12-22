import { useState } from "react";
import { CrashTestApp } from "./crash/CrashTestApp";

const LIVING = ((import.meta.env.VITE_API_BASE_URL as string) || "http://127.0.0.1:8000/api/v1").replace(/\/api\/v1\/?$/, "") + "/living";

export default function App() {
  const [tab, setTab] = useState<"live" | "3d">("live");
  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100vh", background: "#ffffff" }}>
      <nav style={{ position: "relative", zIndex: 50, display: "flex", gap: 8, padding: 8, background: "#ffffff" }}>
        {([["live", "Live AI residents"], ["3d", "3D city study"]] as const).map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)} style={{ padding: "6px 14px", borderRadius: 8, color: tab === id ? "#fff" : "#1b2559", background: tab === id ? "#2f4bd8" : "#eef2fc" }}>{label}</button>
        ))}
      </nav>
      <div style={{ flex: 1, minHeight: 0, overflow: "auto" }}>
        {tab === "live" ? <iframe title="Live AI residents" src={LIVING} style={{ width: "100%", height: "100%", border: 0 }} /> : <CrashTestApp />}
      </div>
    </div>
  );
}
