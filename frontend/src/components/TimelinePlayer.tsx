import React from "react";
import { Pause, Play } from "lucide-react";
import { useCityStore } from "../store/useCityStore";

interface Props {
  frameIndex: number;
  setFrameIndex: (i: number) => void;
  playing: boolean;
  setPlaying: (p: boolean) => void;
  speed: number;
  setSpeed: (s: number) => void;
}

export const TimelinePlayer: React.FC<Props> = ({
  frameIndex,
  setFrameIndex,
  playing,
  setPlaying,
  speed,
  setSpeed,
}) => {
  const frames = useCityStore((s) => s.frames);
  const f = frames[Math.min(frameIndex, Math.max(frames.length - 1, 0))];
  const min = f?.sim_minute ?? 360;
  const hh = String(Math.floor(min / 60)).padStart(2, "0");
  const mm = String(min % 60).padStart(2, "0");

  return (
    <div className="absolute bottom-3 left-2.5 z-20 flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-700/90 bg-slate-900/95 px-3 py-2 text-[11px] shadow-2xl backdrop-blur-md">
      <button
        onClick={() => setPlaying(!playing)}
        className="flex items-center gap-1 rounded-md bg-teal-700 px-2.5 py-1 font-semibold text-white hover:bg-teal-600"
      >
        {playing ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3 fill-current" />}
        {playing ? "Pause" : "Play"}
      </button>

      <input
        type="range"
        min={0}
        max={Math.max(0, frames.length - 1)}
        value={frameIndex}
        onChange={(e) => setFrameIndex(Number(e.target.value))}
        className="w-40 accent-teal-400"
      />
      <span className="font-mono text-xs font-bold text-teal-300">
        {hh}:{mm}
      </span>

      <select
        value={speed}
        onChange={(e) => setSpeed(Number(e.target.value))}
        className="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 text-[10.5px] text-slate-200"
      >
        <option value={1}>1×</option>
        <option value={2}>2×</option>
        <option value={4}>4×</option>
      </select>

      <span className="hidden text-slate-400 md:inline">
        Click any agent • <span className="text-teal-400">●</span> 24×7 Hosp{" "}
        <span className="text-sky-400">●</span> Clinic{" "}
        <span className="text-red-400">●</span> Failed
      </span>
    </div>
  );
};
