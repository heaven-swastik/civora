import { useEffect, useState } from "react";
import { AgentInspector } from "./components/AgentInspector";
import { AuditModal } from "./components/AuditModal";
import { CityMap3D } from "./components/CityMap3D";
import { RightPanel } from "./components/RightPanel";
import { TimelinePlayer } from "./components/TimelinePlayer";
import { TopBar } from "./components/TopBar";
import { CrashTestApp } from "./crash/CrashTestApp";
import { useCityStore } from "./store/useCityStore";

export default function App() {
  const [viewMode, setViewMode] = useState<"crash" | "map">("crash");
  const bootstrap = useCityStore((s) => s.bootstrap);
  const booted = useCityStore((s) => s.booted);
  const frames = useCityStore((s) => s.frames);
  const busy = useCityStore((s) => s.busy);
  const busyLabel = useCityStore((s) => s.busyLabel);
  const error = useCityStore((s) => s.error);
  const clearError = useCityStore((s) => s.clearError);

  const [frameIndex, setFrameIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);

  useEffect(() => {
    if (viewMode === "map" && !booted) {
      bootstrap();
    }
  }, [viewMode, booted, bootstrap]);

  useEffect(() => {
    setFrameIndex(0);
  }, [frames]);

  useEffect(() => {
    if (viewMode !== "map" || !playing || !frames.length) return;
    const id = window.setInterval(() => {
      setFrameIndex((i) => (i + 1) % frames.length);
    }, Math.max(120, Math.round(550 / speed)));
    return () => window.clearInterval(id);
  }, [viewMode, playing, frames.length, speed]);

  if (viewMode === "crash") {
    return <CrashTestApp onOpenCityGIS={() => setViewMode("map")} />;
  }

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-slate-950 font-sans text-slate-50">
      <CityMap3D frameIndex={frameIndex} />
      <TopBar />
      <button
        onClick={() => setViewMode("crash")}
        className="fixed bottom-16 left-2.5 z-30 rounded-lg border border-[#d89b52]/70 bg-[#111317]/95 px-3 py-1.5 font-mono text-[10.5px] font-bold text-[#f0be7d] shadow-lg hover:bg-[#d89b52] hover:text-[#111317]"
      >
        ← BACK TO CRASH-TEST 3D
      </button>
      <AgentInspector />
      <RightPanel />
      <TimelinePlayer
        frameIndex={frameIndex}
        setFrameIndex={setFrameIndex}
        playing={playing}
        setPlaying={setPlaying}
        speed={speed}
        setSpeed={setSpeed}
      />
      <AuditModal />

      {busy && (
        <div className="pointer-events-none fixed bottom-16 left-1/2 z-30 -translate-x-1/2 rounded-full border border-teal-500/50 bg-slate-900/95 px-4 py-1.5 text-xs font-medium text-teal-200 shadow-lg">
          ⏳ {busyLabel || "Working..."}
        </div>
      )}

      {error && (
        <div className="fixed bottom-16 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-lg border border-red-500/60 bg-red-950/95 px-4 py-2 text-xs text-red-100 shadow-2xl">
          <span>{error}</span>
          <button onClick={clearError} className="rounded bg-red-800 px-2 py-0.5 text-[10px] font-bold">
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}
