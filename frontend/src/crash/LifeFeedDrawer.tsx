import React, { useEffect, useState } from "react";
import {
  Brain,
  CloudRain,
  MessageSquare,
  PartyPopper,
  Play,
  Radio,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import type { MPResident, TimeKey, WeatherKey } from "./types";

const API = (import.meta.env.VITE_API_BASE_URL as string) || "http://127.0.0.1:8000/api/v1";

export interface LifeLogEntry {
  id: number;
  sim_day: number;
  time_label: string;
  weather: string;
  design_id: string;
  resident_id: string;
  resident_name: string;
  resident_role: string;
  activity: string;
  usual_route: string;
  chosen_action: string;
  chosen_route: string;
  water_depth_m: number;
  delay_min: number;
  mood: string;
  reason: string;
  reported_to_parent: boolean;
  complaint_headline: string;
  llm_provider: string;
  created_at?: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  residents: MPResident[];
  weather: WeatherKey;
  timeOfDay: TimeKey;
  activeDesignId: string;
  onCountChange?: (count: number) => void;
  onStoryStarted?: () => void;
  onJumpToWeather?: (w: WeatherKey, t: TimeKey) => void;
}

const ACTION_BADGE: Record<string, string> = {
  TAKE_USUAL_ROUTE: "border-[#2a9d8f]/50 bg-[#2a9d8f]/20 text-[#5eead4]",
  DETOUR_NORTH_RING: "border-[#d89b52]/60 bg-[#d89b52]/20 text-[#f0be7d]",
  DELAY_DEPARTURE: "border-[#f59e0b]/60 bg-[#f59e0b]/20 text-[#fcd34d]",
  CANCEL_TRIP: "border-[#c0392b]/60 bg-[#c0392b]/25 text-[#fca5a5]",
};

export const LifeFeedDrawer: React.FC<Props> = ({
  open,
  onClose,
  residents,
  weather,
  timeOfDay,
  activeDesignId,
  onCountChange,
  onStoryStarted,
  onJumpToWeather,
}) => {
  const [entries, setEntries] = useState<LifeLogEntry[]>([]);
  const [busy, setBusy] = useState<null | "story" | "day" | "one" | "clear">(null);
  const [selectedRes, setSelectedRes] = useState("R-004");
  const [activity, setActivity] = useState("Heading to a friend's evening party at Parkside Cafe");
  const [err, setErr] = useState<string | null>(null);

  async function loadLog() {
    try {
      const r = await fetch(`${API}/life/log?limit=80`);
      const d = await r.json();
      setEntries(d.entries || []);
      onCountChange?.(d.count || 0);
    } catch (e: any) {
      setErr(e.message);
    }
  }

  useEffect(() => {
    if (open) loadLog();
  }, [open]);

  async function runPartyStory() {
    setBusy("story");
    setErr(null);
    try {
      onJumpToWeather?.("monsoon", "evening");
      const r = await fetch(`${API}/life/seed-story`, { method: "POST" });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      await loadLog();
      onStoryStarted?.();
    } catch (e: any) {
      setErr(`Story failed: ${e.message}`);
    } finally {
      setBusy(null);
    }
  }

  async function simulateDay() {
    setBusy("day");
    setErr(null);
    try {
      const nextDay = (entries.reduce((m, x) => Math.max(m, x.sim_day), 0) || 0) + 1;
      const r = await fetch(`${API}/life/simulate-day`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sim_day: nextDay,
          weather,
          time_of_day: timeOfDay,
          design_id: activeDesignId,
          resident_ids: ["R-004", "R-001", "R-005", "R-010"],
        }),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      await loadLog();
    } catch (e: any) {
      setErr(`Day simulation failed: ${e.message}`);
    } finally {
      setBusy(null);
    }
  }

  async function askOne() {
    setBusy("one");
    setErr(null);
    try {
      const nextDay = (entries.reduce((m, x) => Math.max(m, x.sim_day), 0) || 0) + 1;
      const r = await fetch(`${API}/life/decide-one`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resident_id: selectedRes,
          sim_day: nextDay,
          time_label: timeOfDay === "evening" ? "19:30" : timeOfDay === "night" ? "22:30" : timeOfDay === "midday" ? "13:15" : "08:42",
          weather,
          design_id: activeDesignId,
          activity,
          time_of_day: timeOfDay,
        }),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      await loadLog();
    } catch (e: any) {
      setErr(`LLM decision failed: ${e.message}`);
    } finally {
      setBusy(null);
    }
  }

  async function clearLog() {
    setBusy("clear");
    try {
      await fetch(`${API}/life/reset`, { method: "DELETE" });
      await loadLog();
    } finally {
      setBusy(null);
    }
  }

  if (!open) return null;

  return (
    <aside className="fixed bottom-4 right-4 top-[72px] z-40 flex w-[420px] max-w-[94vw] flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0e1218]/75 shadow-[0_24px_80px_rgba(0,0,0,0.55)] backdrop-blur-2xl">
      {/* Header */}
      <div className="border-b border-white/10 p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold tracking-[0.2em] text-[#d89b52]">
              <Brain className="h-3.5 w-3.5" /> LLM RESIDENT LIFE FEED
            </div>
            <div className="mt-0.5 text-[11px] text-[#eae5da]/75">
              Persistent SQLite memories → real LLM route decisions & surprise reports.
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg border border-white/10 bg-white/5 p-1 text-[#eae5da]/75 hover:bg-white/10 hover:text-white"
            aria-label="Close Life Feed"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Signature Action Buttons */}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            disabled={busy !== null}
            onClick={runPartyStory}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-[#d89b52] px-2.5 py-2 font-mono text-[9.5px] font-extrabold text-[#111317] shadow-lg transition hover:bg-[#e5ae68] disabled:opacity-50"
          >
            <PartyPopper className="h-3.5 w-3.5" />
            {busy === "story" ? "RUNNING LLM..." : "4-DAY PARTY STORY"}
          </button>
          <button
            disabled={busy !== null}
            onClick={simulateDay}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-[#2a9d8f]/60 bg-[#2a9d8f]/20 px-2.5 py-2 font-mono text-[9.5px] font-bold text-[#5eead4] transition hover:bg-[#2a9d8f]/30 disabled:opacity-50"
          >
            <Play className="h-3 w-3" />
            {busy === "day" ? "THINKING..." : "+ SIMULATE DAY (4)"}
          </button>
        </div>

        {/* Custom LLM Ask-Resident Bar */}
        <div className="mt-2.5 rounded-xl border border-white/10 bg-black/25 p-2.5">
          <div className="mb-1.5 flex items-center justify-between font-mono text-[8.5px] font-bold tracking-wider text-[#eae5da]/65">
            <span>ASK ANY RESIDENT TO DECIDE (LIVE LLM)</span>
            <button onClick={loadLog} className="flex items-center gap-1 text-[#eae5da]/60 hover:text-white">
              <RefreshCw className="h-2.5 w-2.5" /> refresh
            </button>
          </div>
          <div className="flex gap-1.5">
            <select
              aria-label="Select resident"
              value={selectedRes}
              onChange={(e) => setSelectedRes(e.target.value)}
              className="w-[140px] rounded-lg border border-white/15 bg-[#121720]/90 px-2 py-1 font-mono text-[9.5px] text-[#eae5da] outline-none"
            >
              {residents.map((r) => (
                <option key={r.id} value={r.id}>{r.id} · {r.name.split(" ")[0]}</option>
              ))}
            </select>
            <button
              disabled={busy !== null}
              onClick={askOne}
              className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-[#d89b52]/50 bg-[#d89b52]/20 px-2 py-1 font-mono text-[9.5px] font-bold text-[#f0be7d] hover:bg-[#d89b52]/30 disabled:opacity-50"
            >
              <MessageSquare className="h-3 w-3" /> {busy === "one" ? "DECIDING..." : "DECIDE NOW"}
            </button>
          </div>
          <input
            type="text"
            value={activity}
            onChange={(e) => setActivity(e.target.value)}
            placeholder="Activity (e.g. Going to evening party at Parkside Cafe)"
            className="mt-1.5 w-full rounded-lg border border-white/10 bg-[#121720]/80 px-2.5 py-1 text-[10px] text-[#eae5da] outline-none focus:border-[#d89b52]"
          />
        </div>

        {err && <div className="mt-2 rounded-lg border border-[#c0392b]/60 bg-[#c0392b]/20 px-2 py-1 font-mono text-[9px] text-[#fca5a5]">{err}</div>}
      </div>

      {/* Diary Entries */}
      <div className="flex-1 space-y-2 overflow-y-auto p-3">
        {entries.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/15 bg-white/5 p-5 text-center">
            <PartyPopper className="mx-auto mb-2 h-6 w-6 text-[#d89b52]" />
            <div className="font-mono text-[10px] font-bold text-[#eae5da]">NO LIFE DIARY YET</div>
            <p className="mt-1 text-[10.5px] text-[#eae5da]/65">
              Click <b>4-DAY PARTY STORY</b> to watch Rohan live Days 1–2 dry office commutes, hit a surprise Day 3 monsoon party flood on Central Blvd, and test Day 4 post-fix B2 via live LLM!
            </p>
          </div>
        ) : (
          entries.map((e) => (
            <article
              key={e.id}
              className={`rounded-xl border p-2.5 transition ${
                e.reported_to_parent
                  ? "border-[#c0392b]/50 bg-[#c0392b]/10"
                  : e.design_id === "opt_b2_balanced"
                  ? "border-[#2a9d8f]/45 bg-[#2a9d8f]/10"
                  : "border-white/10 bg-white/5"
              }`}
            >
              <div className="flex items-center justify-between gap-2 font-mono text-[8.5px]">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded bg-white/10 px-1.5 py-0.5 font-bold text-[#eae5da]">
                    D{e.sim_day} · {e.time_label}
                  </span>
                  <span className="flex items-center gap-0.5 text-[#9fb3c8]">
                    <CloudRain className="h-2.5 w-2.5" /> {e.weather}
                  </span>
                  <span className="text-[#eae5da]/50">{e.design_id === "opt_b2_balanced" ? "B2 FIX" : "DESIGN A"}</span>
                </div>
                {e.reported_to_parent && (
                  <span className="flex items-center gap-0.5 rounded bg-[#c0392b] px-1.5 py-0.5 text-[7.5px] font-bold text-white">
                    <Radio className="h-2.5 w-2.5" /> REPORTED
                  </span>
                )}
              </div>

              <div className="mt-1.5 flex items-baseline justify-between gap-2">
                <div className="text-[11px] font-bold text-[#eae5da]">
                  {e.resident_name} <span className="font-normal text-[#eae5da]/55">· {e.resident_role}</span>
                </div>
                <span className="font-mono text-[8.5px] uppercase text-[#eae5da]/60">{e.mood}</span>
              </div>

              <div className="mt-0.5 text-[10px] text-[#eae5da]/80">{e.activity}</div>

              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 font-mono text-[8.5px]">
                <span className={`rounded border px-1.5 py-0.5 font-bold ${ACTION_BADGE[e.chosen_action] || "border-white/15 bg-white/10 text-[#eae5da]"}`}>
                  {e.chosen_action}
                </span>
                <span className="rounded bg-black/30 px-1.5 py-0.5 text-[#eae5da]/75">
                  → {e.chosen_route}
                </span>
                <span className={`rounded px-1.5 py-0.5 ${e.water_depth_m >= 0.1 ? "bg-[#c0392b]/25 text-[#fca5a5]" : "bg-black/30 text-[#5eead4]"}`}>
                  {e.water_depth_m.toFixed(2)}m
                </span>
                {e.delay_min > 0 && (
                  <span className="rounded bg-[#d89b52]/20 px-1.5 py-0.5 text-[#f0be7d]">+{e.delay_min.toFixed(1)}m</span>
                )}
              </div>

              <p className="mt-1.5 rounded-lg bg-black/25 px-2 py-1.5 text-[10.5px] italic leading-snug text-[#f0ebe0]">
                “{e.reason}”
              </p>

              {e.complaint_headline && (
                <div className="mt-1 font-mono text-[8.5px] text-[#fca5a5]">
                  Ticket: {e.complaint_headline}
                </div>
              )}

              <div className="mt-1 flex items-center justify-between font-mono text-[8px] text-[#eae5da]/45">
                <span>Usual: {e.usual_route}</span>
                <span>via {e.llm_provider}</span>
              </div>
            </article>
          ))
        )}
      </div>

      {/* Footer */}
      {entries.length > 0 && (
        <div className="flex items-center justify-between border-t border-white/10 px-3.5 py-2 font-mono text-[9px] text-[#eae5da]/60">
          <span>{entries.length} decisions stored in SQLite</span>
          <button
            disabled={busy !== null}
            onClick={clearLog}
            className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[#fca5a5]/80 hover:bg-[#c0392b]/20 hover:text-[#fca5a5]"
          >
            <Trash2 className="h-3 w-3" /> Clear
          </button>
        </div>
      )}
    </aside>
  );
};
