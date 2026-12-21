import React, { useState } from "react";
import { Canvas } from "@react-three/fiber";
import {
  Brain,
  CheckCircle2,
  CloudRain,
  Eye,
  Flame,
  MessageSquare,
  Moon,
  Sun,
  Sunset,
  Wrench,
} from "lucide-react";
import { BehalaVoxelWorld } from "./BehalaVoxelWorld";
import { STORY_RESIDENTS, computeTarget, type StoryResident } from "./castData";
import type { TimeSlot, WeatherMode } from "../types/contract";

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string) || "http://127.0.0.1:8000/api/v1";

interface Props {
  onSwitchToMap: () => void;
}

export const StoryWorldView: React.FC<Props> = ({ onSwitchToMap }) => {
  const [timeSlot, setTimeSlot] = useState<TimeSlot>("night");
  const [weatherMode, setWeatherMode] = useState<WeatherMode>("monsoon_rain");
  const [clinicFixed, setClinicFixed] = useState(false);
  const [selected, setSelected] = useState<StoryResident>(STORY_RESIDENTS[2]); // Bimal Roy (elder!)
  const [followMode, setFollowMode] = useState(false);
  const [thoughts, setThoughts] = useState<Record<string, string>>({});
  const [lastProvider, setLastProvider] = useState<string>("ollama:qwen2.5:1.5b");
  const [thinkingBusy, setThinkingBusy] = useState(false);
  const [dialogLog, setDialogLog] = useState<Array<{ who: string; text: string; provider: string }>>([]);

  const selTarget = computeTarget(selected, timeSlot, weatherMode, clinicFixed);
  const activeAlerts = STORY_RESIDENTS.filter((r) => computeTarget(r, timeSlot, weatherMode, clinicFixed).alert).length;

  async function thinkLive(res: StoryResident) {
    const t = computeTarget(res, timeSlot, weatherMode, clinicFixed);
    setThinkingBusy(true);
    try {
      const resp = await fetch(`${API_BASE}/residents/think`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: res.name,
          role: res.role,
          age: res.age,
          household: res.household,
          location: t.placeName,
          activity: t.activity,
          time_slot: timeSlot,
          weather_mode: weatherMode,
          problem_context: t.alert || "",
          clinic_24x7_fixed: clinicFixed,
        }),
      });
      const data = await resp.json();
      setThoughts((prev) => ({ ...prev, [res.id]: data.thought }));
      setLastProvider(data.provider);
      setDialogLog((prev) => [{ who: res.name, text: data.thought, provider: data.provider }, ...prev].slice(0, 6));
    } catch {
      setThoughts((prev) => ({ ...prev, [res.id]: t.alert || t.activity }));
    } finally {
      setThinkingBusy(false);
    }
  }

  async function talkToNeighbor() {
    const peer =
      STORY_RESIDENTS.find((r) => r.id !== selected.id && r.household === selected.household) ||
      STORY_RESIDENTS.find((r) => r.id !== selected.id)!;
    const t = computeTarget(selected, timeSlot, weatherMode, clinicFixed);
    setThinkingBusy(true);
    try {
      const resp = await fetch(`${API_BASE}/residents/interact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          speaker_name: selected.name,
          speaker_role: selected.role,
          listener_name: peer.name,
          listener_role: peer.role,
          location: t.placeName,
          situation: t.alert || t.activity,
        }),
      });
      const data = await resp.json();
      setThoughts((prev) => ({ ...prev, [selected.id]: `"${data.line}"` }));
      setLastProvider(data.provider);
      setDialogLog((prev) =>
        [{ who: `${selected.name} → ${peer.name.split(" ")[0]}`, text: data.line, provider: data.provider }, ...prev].slice(0, 6)
      );
    } finally {
      setThinkingBusy(false);
    }
  }

  const slotBtn = (slot: TimeSlot, label: string, Icon: any) => (
    <button
      onClick={() => {
        setTimeSlot(slot);
        setThoughts({});
      }}
      className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition ${
        timeSlot === slot
          ? "border-teal-400 bg-teal-700 text-white"
          : "border-slate-700 bg-slate-800/90 text-slate-300 hover:border-teal-500"
      }`}
    >
      <Icon className="h-3 w-3" /> {label}
    </button>
  );

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-slate-950 font-sans text-slate-50">
      <div className="absolute inset-0 z-0 isolate">
        <Canvas shadows camera={{ position: [0.5, 22, 33], fov: 46 }}>
          <BehalaVoxelWorld
            timeSlot={timeSlot}
            weatherMode={weatherMode}
            clinic24x7Fixed={clinicFixed}
            selectedId={selected.id}
            followMode={followMode}
            thoughts={thoughts}
            onSelectResident={(r) => {
              setSelected(r);
            }}
          />
        </Canvas>
      </div>

      {/* Top Story Bar */}
      <header className="absolute left-2.5 right-2.5 top-2.5 z-40 flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/95 px-3 py-2 shadow-2xl backdrop-blur-md">
        <span className="h-2.5 w-2.5 rounded-full bg-teal-400 shadow-[0_0_8px_#2dd4bf]" />
        <span className="mr-1 text-xs font-extrabold tracking-wide text-teal-300">
          LIVING CITY
        </span>
        <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
          3D STORY WORLD (12 AI RESIDENTS)
        </span>

        <div className="flex gap-1">
          {slotBtn("morning_rush", "Morning", Sun)}
          {slotBtn("midday", "Midday", Sun)}
          {slotBtn("evening_peak", "Evening", Sunset)}
          {slotBtn("night", "Night", Moon)}
        </div>

        <div className="flex gap-1">
          <button
            onClick={() => setWeatherMode("clear")}
            className={`rounded-md border px-2 py-1 text-[11px] font-semibold ${
              weatherMode === "clear" ? "border-sky-400 bg-sky-700 text-white" : "border-slate-700 bg-slate-800 text-slate-300"
            }`}
          >
            Clear
          </button>
          <button
            onClick={() => setWeatherMode("heatwave")}
            className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold ${
              weatherMode === "heatwave" ? "border-amber-400 bg-amber-700 text-white" : "border-slate-700 bg-slate-800 text-slate-300"
            }`}
          >
            <Flame className="h-3 w-3" /> Heat
          </button>
          <button
            onClick={() => setWeatherMode("monsoon_rain")}
            className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold ${
              weatherMode === "monsoon_rain" ? "border-blue-400 bg-blue-700 text-white" : "border-slate-700 bg-slate-800 text-slate-300"
            }`}
          >
            <CloudRain className="h-3 w-3" /> Monsoon
          </button>
        </div>

        <button
          onClick={() => {
            setClinicFixed((v) => !v);
            setThoughts({});
          }}
          className={`flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-bold transition ${
            clinicFixed
              ? "border-emerald-400 bg-emerald-700 text-white"
              : "border-amber-400 bg-amber-900/80 text-amber-100 hover:bg-amber-800"
          }`}
        >
          {clinicFixed ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Wrench className="h-3.5 w-3.5" />}
          {clinicFixed ? "Chabi 24×7: ACTIVE ✓" : "Test Fix: Upgrade Chabi 24×7"}
        </button>

        <button
          onClick={onSwitchToMap}
          className="ml-auto rounded-md border border-teal-400/70 bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-teal-200 hover:bg-teal-700 hover:text-white"
        >
          Open City-Wide QA Map (500) →
        </button>
      </header>

      {/* Left Cast Rail — Click Any Character */}
      <aside className="absolute bottom-3 left-2.5 top-[68px] z-40 flex w-[220px] flex-col rounded-xl border border-slate-700 bg-slate-900/95 p-2 shadow-2xl backdrop-blur-md">
        <div className="mb-1 flex items-center justify-between px-0.5">
          <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-300">
            Behala Cast (12)
          </span>
          <span
            className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold ${
              activeAlerts > 0 ? "bg-red-900 text-red-100" : "bg-emerald-900 text-emerald-100"
            }`}
          >
            {activeAlerts} Alerts
          </span>
        </div>
        <div className="flex-1 space-y-1 overflow-y-auto pr-0.5">
          {STORY_RESIDENTS.map((r) => {
            const t = computeTarget(r, timeSlot, weatherMode, clinicFixed);
            const active = selected.id === r.id;
            return (
              <button
                key={r.id}
                onClick={() => setSelected(r)}
                className={`flex w-full items-center gap-2 rounded-lg border px-2 py-1 text-left transition ${
                  active
                    ? "border-teal-400 bg-teal-950/70"
                    : "border-slate-800 bg-slate-800/60 hover:border-slate-600"
                }`}
              >
                <span
                  className="h-3 w-3 shrink-0 rounded-sm border border-white/40"
                  style={{ background: r.shirt }}
                />
                <div className="min-w-0 flex-1 leading-tight">
                  <div className="truncate text-[10.5px] font-bold text-slate-100">
                    {r.name} {t.alert ? <span className="text-red-400">●</span> : ""}
                  </div>
                  <div className="truncate text-[9px] text-slate-400">{r.role}</div>
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Right Selected Resident Mind (Live Local Ollama!) + Investment Impact Card */}
      <aside className="absolute bottom-3 right-2.5 top-[68px] z-40 flex w-[295px] flex-col gap-2.5 overflow-y-auto rounded-xl border border-slate-700 bg-slate-900/95 p-3 shadow-2xl backdrop-blur-md">
        <div>
          <div className="flex items-center justify-between">
            <span className="text-sm font-extrabold text-teal-300">{selected.name}</span>
            <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[9.5px] text-slate-300">
              Age {selected.age}
            </span>
          </div>
          <div className="text-[11px] font-semibold text-slate-200">
            {selected.role} • {selected.household}
          </div>
          <div className="text-[10.5px] text-slate-400">{selected.relation}</div>

          <div className="mt-2 rounded-lg border border-slate-700 bg-slate-950/80 p-2 text-[11px]">
            <div className="text-slate-400">Current Routine ({selTarget.placeName}):</div>
            <div className="font-semibold text-slate-100">{selTarget.activity}</div>
            {selTarget.alert && (
              <div className="mt-1 rounded bg-red-950/80 px-1.5 py-1 text-[10.5px] font-semibold text-red-200">
                {selTarget.alert}
              </div>
            )}
          </div>

          <div className="mt-2 flex flex-wrap gap-1.5">
            <button
              disabled={thinkingBusy}
              onClick={() => thinkLive(selected)}
              className="flex flex-1 items-center justify-center gap-1 rounded-md bg-teal-600 px-2 py-1.5 text-[11px] font-bold text-white hover:bg-teal-500 disabled:opacity-50"
            >
              <Brain className="h-3.5 w-3.5" /> {thinkingBusy ? "Thinking..." : "Think (Ollama)"}
            </button>
            <button
              disabled={thinkingBusy}
              onClick={talkToNeighbor}
              className="flex flex-1 items-center justify-center gap-1 rounded-md border border-slate-600 bg-slate-800 px-2 py-1.5 text-[11px] font-semibold text-slate-100 hover:border-teal-400 disabled:opacity-50"
            >
              <MessageSquare className="h-3.5 w-3.5" /> Talk
            </button>
          </div>
          <button
            onClick={() => setFollowMode((f) => !f)}
            className={`mt-1.5 flex w-full items-center justify-center gap-1 rounded-md border px-2 py-1 text-[10.5px] font-semibold ${
              followMode
                ? "border-teal-400 bg-teal-900 text-teal-100"
                : "border-slate-700 bg-slate-800/80 text-slate-300"
            }`}
          >
            <Eye className="h-3 w-3" /> {followMode ? "Following Camera (Click to Free)" : "Follow Resident Camera"}
          </button>
          <div className="mt-1 text-center font-mono text-[9.5px] text-emerald-300">
            Local Brain: {lastProvider} ($0 • No API Burn!)
          </div>
        </div>

        {/* Live Thought / Dialogue Stream */}
        <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2">
          <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Live Resident Dialogue Log
          </div>
          {dialogLog.length === 0 ? (
            <div className="text-[10.5px] text-slate-500">
              Click <b>Think (Ollama)</b> or <b>Talk</b> to hear {selected.name.split(" ")[0]} react live using local qwen2.5:1.5b!
            </div>
          ) : (
            <div className="space-y-1.5">
              {dialogLog.map((d, i) => (
                <div key={i} className="rounded bg-slate-800/80 p-1.5 text-[10.5px]">
                  <span className="font-bold text-teal-300">{d.who}: </span>
                  <span className="text-slate-100">{d.text}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Pre-Investment Decision Framing ("Why This Saves Money") */}
        <div className="mt-auto rounded-lg border border-amber-500/40 bg-amber-950/30 p-2.5 text-[10.5px]">
          <div className="font-bold text-amber-300">
            Why Test Before Building?
          </div>
          <div className="mt-1 leading-snug text-slate-200">
            {clinicFixed ? (
              <>
                <b>✓ Tested Fix Active:</b> Upgrading existing <b>Chabi Medical</b> to 24×7 reuses
                existing land & building — cuts nocturnal elder/maternal risk{" "}
                <b>before spending CapEx on a brand-new clinic!</b>
              </>
            ) : (
              <>
                Building a new concrete clinic risks an <b>"empty daytime shell"</b> & wasted
                public funds. Toggle <b>Test Fix: Upgrade Chabi 24×7</b> to watch how real residents
                respond <b>before pouring concrete!</b>
              </>
            )}
          </div>
          <div className="mt-1 font-mono text-[8.5px] text-amber-200/70">
            [ILLUSTRATIVE PLANNING TIER — NOT QUOTED RUPEES]
          </div>
        </div>
      </aside>
    </div>
  );
};
