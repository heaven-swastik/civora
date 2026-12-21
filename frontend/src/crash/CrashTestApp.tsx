import React, { useCallback, useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  CloudRain,
  Compass,
  GitCompare,
  Map as MapIcon,
  MessageSquare,
  Pause,
  Play,
  ShieldAlert,
  X,
} from "lucide-react";
import { MasterplanCanvas } from "./MasterplanScene";
import type {
  CameraPreset,
  CompareData,
  MPBuilding,
  MPDrainCell,
  MPResident,
  MPRoad,
  MasterplanData,
  SimSnapshot,
  TimeKey,
  WeatherKey,
} from "./types";

const API = (import.meta.env.VITE_API_BASE_URL as string) || "http://127.0.0.1:8000/api/v1";

type InspectSelection =
  | { kind: "building"; data: MPBuilding }
  | { kind: "road"; data: MPRoad }
  | { kind: "drain"; data: MPDrainCell }
  | { kind: "resident"; data: MPResident }
  | null;

interface Props {
  onOpenCityGIS: () => void;
}

export const CrashTestApp: React.FC<Props> = ({ onOpenCityGIS }) => {
  const [masterplan, setMasterplan] = useState<MasterplanData | null>(null);
  const [snapshot, setSnapshot] = useState<SimSnapshot | null>(null);
  const [designId, setDesignId] = useState<"design_a" | "design_b">("design_a");
  const [weather, setWeather] = useState<WeatherKey>("monsoon");
  const [timeOfDay, setTimeOfDay] = useState<TimeKey>("morning");
  const [blockedRoads, setBlockedRoads] = useState<string[]>([]);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("masterplan");
  const [cameraTrigger, setCameraTrigger] = useState(0);
  const [simPlaying, setSimPlaying] = useState(true);
  const [simSpeed, setSimSpeed] = useState(1);

  const [incidentIdx, setIncidentIdx] = useState(0);
  const [selection, setSelection] = useState<InspectSelection>(null);
  const [voiceQuote, setVoiceQuote] = useState<{ text: string; provider: string; who: string } | null>(null);
  const [voiceBusy, setVoiceBusy] = useState(false);

  const [compareOpen, setCompareOpen] = useState(false);
  const [compareData, setCompareData] = useState<CompareData | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // Load masterplan blueprint once
  useEffect(() => {
    fetch(`${API}/masterplan`)
      .then((r) => r.json())
      .then((d: MasterplanData) => setMasterplan(d))
      .catch((e) => setErr(`Backend unreachable: ${e.message}`));
  }, []);

  // Re-run deterministic Python simulation on every parameter/design/road-closure change
  const runSim = useCallback(async (
    dId: "design_a" | "design_b",
    w: WeatherKey,
    t: TimeKey,
    blk: string[]
  ) => {
    try {
      const r = await fetch(`${API}/masterplan/simulate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ design_id: dId, weather: w, time_of_day: t, blocked_road_ids: blk }),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data: SimSnapshot = await r.json();
      setSnapshot(data);
      setIncidentIdx(0);
      setVoiceQuote(null);
      setErr(null);
    } catch (e: any) {
      setErr(e.message);
    }
  }, []);

  useEffect(() => {
    runSim(designId, weather, timeOfDay, blockedRoads);
  }, [designId, weather, timeOfDay, blockedRoads, runSim]);

  const incidents = snapshot?.incidents || [];
  const activeIncident = incidents.length > 0 ? incidents[Math.min(incidentIdx, incidents.length - 1)] : null;

  async function toggleBlockRoad(roadId: string) {
    setBlockedRoads((prev) =>
      prev.includes(roadId) ? prev.filter((id) => id !== roadId) : [...prev, roadId]
    );
  }

  async function fetchResidentVoice(who: string, role: string, age: number, headline: string, delay: number) {
    setVoiceBusy(true);
    try {
      const r = await fetch(`${API}/masterplan/resident-voice`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resident_name: who,
          resident_role: role,
          age,
          incident_headline: headline,
          delay_min: delay,
          weather,
          design_id: designId,
        }),
      });
      const data = await r.json();
      setVoiceQuote({ text: data.quote, provider: data.provider, who });
    } catch {
      setVoiceQuote({ text: "Route disrupted — local voice service offline.", provider: "fallback", who });
    } finally {
      setVoiceBusy(false);
    }
  }

  async function openCompare() {
    setCompareOpen(true);
    try {
      const r = await fetch(`${API}/masterplan/compare`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ design_id: designId, weather, time_of_day: timeOfDay, blocked_road_ids: blockedRoads }),
      });
      setCompareData(await r.json());
    } catch (e: any) {
      setErr(e.message);
    }
  }

  const focusIncidentCamera = () => {
    setCameraPreset("incident");
    setCameraTrigger((n) => n + 1);
  };

  if (err && !masterplan) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[#111317] text-[#eae5da]">
        <div className="rounded border border-[#c0392b]/60 bg-[#1a1d24] p-6 text-center">
          <div className="font-mono text-sm font-bold text-[#c0392b]">CONNECTION ERROR</div>
          <p className="mt-2 text-xs text-[#eae5da]/75">{err}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#111317] font-sans text-[#eae5da] select-none">
      {/* FULL-BLEED 3D ARCHITECTURAL SCENE */}
      {masterplan && snapshot && (
        <MasterplanCanvas
          masterplan={masterplan}
          snapshot={snapshot}
          cameraPreset={cameraPreset}
          cameraTrigger={cameraTrigger}
          activeIncident={activeIncident}
          selectedId={selection ? selection.data.id : null}
          simPlaying={simPlaying}
          simSpeed={simSpeed}
          onSelectBuilding={(b) => setSelection({ kind: "building", data: b })}
          onSelectRoad={(r) => setSelection({ kind: "road", data: r })}
          onSelectDrain={(d) => setSelection({ kind: "drain", data: d })}
          onSelectResident={(r) => setSelection({ kind: "resident", data: r })}
        />
      )}

      {/* ZONE 1 — TOP EDITORIAL IDENTITY STRIP */}
      <header className="pointer-events-none absolute left-4 right-4 top-4 z-30 flex items-center justify-between">
        <div className="pointer-events-auto flex items-center gap-3 rounded-lg border border-[#eae5da]/20 bg-[#111317]/90 px-3.5 py-2 shadow-xl backdrop-blur-md">
          <div className="h-2.5 w-2.5 rounded-full bg-[#d89b52] shadow-[0_0_10px_#d89b52]" />
          <div>
            <div className="font-mono text-[11px] font-bold tracking-[0.22em] text-[#eae5da]">
              LIVING CITY
            </div>
            <div className="font-mono text-[9.5px] tracking-wider text-[#eae5da]/60">
              BEHALA · PROPOSED DEVELOPMENT 01
            </div>
          </div>
          <div className="mx-1 h-6 w-px bg-[#eae5da]/15" />
          <span
            className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider ${
              designId === "design_b"
                ? "border border-[#2a9d8f]/60 bg-[#2a9d8f]/20 text-[#5eead4]"
                : "border border-[#d89b52]/50 bg-[#d89b52]/15 text-[#f0be7d]"
            }`}
          >
            {designId === "design_b" ? "DESIGN B · MITIGATED" : "DESIGN A · INITIAL"}
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <div className="flex items-center gap-4 rounded-lg border border-[#eae5da]/20 bg-[#111317]/90 px-4 py-2 font-mono text-[10.5px] shadow-xl backdrop-blur-md">
            <div>
              <div className="text-[8.5px] tracking-widest text-[#eae5da]/50">CLOCK</div>
              <div className="font-bold text-[#eae5da]">DAY 01 · {snapshot?.sim_clock || "08:42"}</div>
            </div>
            <div className="h-5 w-px bg-[#eae5da]/15" />
            <div>
              <div className="text-[8.5px] tracking-widest text-[#eae5da]/50">RESIDENTS</div>
              <div className="font-bold text-[#eae5da]">{snapshot?.residents.length || 16}</div>
            </div>
            <div className="h-5 w-px bg-[#eae5da]/15" />
            <div>
              <div className="text-[8.5px] tracking-widest text-[#eae5da]/50">INCIDENTS</div>
              <div
                className={`font-bold ${
                  (snapshot?.metrics.incident_count || 0) > 0 ? "text-[#f87171]" : "text-[#5eead4]"
                }`}
              >
                {snapshot?.metrics.incident_count ?? 0}
              </div>
            </div>
          </div>

          <button
            onClick={onOpenCityGIS}
            className="flex items-center gap-1.5 rounded-lg border border-[#eae5da]/20 bg-[#111317]/90 px-3 py-2 font-mono text-[10px] tracking-wider text-[#eae5da]/90 shadow-xl backdrop-blur-md transition hover:border-[#eae5da]/40 hover:text-[#eae5da]"
            title="Inspect the full 1,842-node Behala OSM context graph"
          >
            <MapIcon className="h-3.5 w-3.5" /> CITY GIS ↗
          </button>
        </div>
      </header>

      {/* ZONE 2 — LEFT CONTEXTUAL INSPECTOR (ONLY APPEARS WHEN CLICKING AN ELEMENT) */}
      {selection && (
        <aside className="absolute left-4 top-[84px] z-30 w-[285px] rounded-lg border border-[#eae5da]/20 bg-[#111317]/95 p-3.5 shadow-2xl backdrop-blur-md">
          <div className="flex items-start justify-between border-b border-[#eae5da]/10 pb-2">
            <div>
              <div className="font-mono text-[9px] tracking-[0.18em] text-[#d89b52] uppercase">
                {selection.kind} INSPECTOR · {selection.data.id}
              </div>
              <div className="mt-0.5 text-sm font-semibold text-[#eae5da]">{selection.data.name}</div>
            </div>
            <button onClick={() => setSelection(null)} className="text-[#eae5da]/50 hover:text-[#eae5da]">
              <X className="h-4 w-4" />
            </button>
          </div>

          {selection.kind === "drain" && (
            <div className="mt-3 space-y-2 font-mono text-[10.5px]">
              <div className="flex justify-between">
                <span className="text-[#eae5da]/60">Status</span>
                <span className={selection.data.water_depth_m >= selection.data.ped_threshold_m ? "font-bold text-[#c0392b]" : "text-[#2a9d8f]"}>
                  {selection.data.status}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#eae5da]/60">Water Depth</span>
                <span className="font-bold text-[#eae5da]">{selection.data.water_depth_m.toFixed(3)} m</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#eae5da]/60">Ped Limit</span>
                <span>{selection.data.ped_threshold_m.toFixed(2)} m</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#eae5da]/60">Outflow Cap</span>
                <span>{selection.data.outflow_m3_per_min} m³/min</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#eae5da]/60">Catchment</span>
                <span>{selection.data.area_m2} m²</span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded bg-[#eae5da]/10">
                <div
                  className={`h-full transition-all ${selection.data.water_depth_m >= selection.data.veh_threshold_m ? "bg-[#c0392b]" : selection.data.water_depth_m >= selection.data.ped_threshold_m ? "bg-[#d89b52]" : "bg-[#2a9d8f]"}`}
                  style={{ width: `${Math.min(100, (selection.data.water_depth_m / 0.35) * 100)}%` }}
                />
              </div>
              <div className="text-[9px] text-[#eae5da]/45">
                ΔV = P·A − Q_out − I·A (simplified decision-support model)
              </div>
            </div>
          )}

          {selection.kind === "road" && (
            <div className="mt-3 space-y-2 font-mono text-[10.5px]">
              <div className="flex justify-between">
                <span className="text-[#eae5da]/60">Width</span>
                <span>{selection.data.width_m.toFixed(1)} m</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#eae5da]/60">Ambulance OK</span>
                <span className={selection.data.amb_allowed ? "text-[#2a9d8f]" : "font-bold text-[#c0392b]"}>
                  {selection.data.amb_allowed ? "YES" : "NO (< 3.2m)"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#eae5da]/60">Water Depth</span>
                <span>{(selection.data.water_depth_m || 0).toFixed(2)} m</span>
              </div>
              <button
                onClick={() => toggleBlockRoad(selection.data.id)}
                className={`mt-2 w-full rounded py-1.5 font-mono text-[10.5px] font-bold tracking-wider transition ${
                  blockedRoads.includes(selection.data.id)
                    ? "bg-[#2a9d8f] text-[#111317] hover:bg-[#38b2a3]"
                    : "bg-[#c0392b] text-[#eae5da] hover:bg-[#d94a3b]"
                }`}
              >
                {blockedRoads.includes(selection.data.id) ? "REOPEN THIS ROAD" : "CLOSE ROAD & TEST REROUTE"}
              </button>
            </div>
          )}

          {selection.kind === "building" && (
            <div className="mt-3 space-y-1.5 font-mono text-[10.5px]">
              <div className="flex justify-between"><span className="text-[#eae5da]/60">Type</span><span className="uppercase">{selection.data.kind}</span></div>
              <div className="flex justify-between"><span className="text-[#eae5da]/60">Floors</span><span>{selection.data.floors}</span></div>
              <div className="flex justify-between"><span className="text-[#eae5da]/60">Occupancy</span><span>{selection.data.occupancy}</span></div>
            </div>
          )}

          {selection.kind === "resident" && (
            <div className="mt-3 space-y-2 text-[11px]">
              <div className="font-mono text-[10px] text-[#eae5da]/70">
                AGE {selection.data.age} · {selection.data.role.toUpperCase()} · {selection.data.household}
              </div>
              <div className="rounded bg-[#eae5da]/5 p-2 font-mono text-[10px]">
                <div>DEST: {selection.data.destination_label || selection.data.destination}</div>
                <div className={selection.data.status === "CUT_OFF" ? "text-[#c0392b]" : selection.data.status === "REROUTED" ? "text-[#d89b52]" : "text-[#2a9d8f]"}>
                  STATUS: {selection.data.status} {selection.data.delay_min > 0 ? `(+${selection.data.delay_min} min)` : ""}
                </div>
              </div>
              <button
                disabled={voiceBusy}
                onClick={() =>
                  fetchResidentVoice(
                    selection.data.name,
                    selection.data.role,
                    selection.data.age,
                    activeIncident?.headline || `Commute is ${selection.data.status}`,
                    selection.data.delay_min
                  )
                }
                className="flex w-full items-center justify-center gap-1.5 rounded border border-[#d89b52]/60 bg-[#d89b52]/15 py-1.5 font-mono text-[10px] font-bold text-[#f0be7d] hover:bg-[#d89b52]/25 disabled:opacity-50"
              >
                <MessageSquare className="h-3.5 w-3.5" /> {voiceBusy ? "THINKING (OLLAMA)..." : "HEAR RESIDENT (OLLAMA)"}
              </button>
            </div>
          )}
        </aside>
      )}

      {/* ZONE 3 — BOTTOM BLACK-BOX CRASH RECORDER + 6 CLEAN CONTROLS */}
      <footer className="absolute bottom-4 left-4 right-4 z-30 flex flex-col gap-2">
        {/* BLACK-BOX INCIDENT STRIP */}
        {activeIncident ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#d89b52]/40 bg-[#111317]/90 px-4 py-2.5 shadow-2xl backdrop-blur-md">
            <div className="flex items-start gap-3">
              <ShieldAlert className={`mt-0.5 h-5 w-5 shrink-0 ${activeIncident.severity === "CRITICAL" ? "text-[#c0392b]" : "text-[#d89b52]"}`} />
              <div>
                <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] tracking-wider">
                  <span className="font-bold text-[#eae5da]">{activeIncident.id}</span>
                  <span className="text-[#eae5da]/50">·</span>
                  <span className="text-[#eae5da]/70">{activeIncident.timestamp}</span>
                  <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${activeIncident.severity === "CRITICAL" ? "bg-[#c0392b]/25 text-[#f87171]" : "bg-[#d89b52]/25 text-[#f0be7d]"}`}>
                    {activeIncident.severity}
                  </span>
                  <span className="text-[#d89b52]">{activeIncident.type.replace(/_/g, " ")}</span>
                </div>
                <div className="mt-0.5 text-[12.5px] font-medium text-[#eae5da]">
                  {activeIncident.headline}
                </div>
                {voiceQuote && (
                  <div className="mt-1 text-[11px] italic text-[#f0be7d]">
                    “{voiceQuote.text}” <span className="not-italic font-mono text-[9px] text-[#eae5da]/45">({voiceQuote.who} · {voiceQuote.provider})</span>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                disabled={voiceBusy}
                onClick={() =>
                  fetchResidentVoice(
                    activeIncident.resident_name,
                    activeIncident.resident_role,
                    38,
                    activeIncident.headline,
                    activeIncident.delay_min
                  )
                }
                className="rounded border border-[#eae5da]/20 bg-[#eae5da]/5 px-2.5 py-1 font-mono text-[10px] font-semibold text-[#eae5da] hover:border-[#d89b52]/60"
              >
                {voiceBusy ? "..." : "VOICE"}
              </button>
              <button
                onClick={focusIncidentCamera}
                className="rounded border border-[#d89b52]/60 bg-[#d89b52]/15 px-2.5 py-1 font-mono text-[10px] font-bold text-[#f0be7d] hover:bg-[#d89b52]/25"
              >
                FOCUS
              </button>
              <div className="flex items-center rounded border border-[#eae5da]/15 font-mono text-[10px]">
                <button
                  onClick={() => { setIncidentIdx((i) => (i - 1 + incidents.length) % incidents.length); setVoiceQuote(null); }}
                  className="px-1.5 py-1 hover:bg-[#eae5da]/10"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="px-1.5">{incidentIdx + 1}/{incidents.length}</span>
                <button
                  onClick={() => { setIncidentIdx((i) => (i + 1) % incidents.length); setVoiceQuote(null); }}
                  className="px-1.5 py-1 hover:bg-[#eae5da]/10"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between rounded-lg border border-[#2a9d8f]/50 bg-[#111317]/95 px-4 py-2 font-mono text-[11px] text-[#5eead4] shadow-xl backdrop-blur-md">
            <span>● DESIGN B VERIFIED · 0 ACCESS OR DRAINAGE FAILURES UNDER {weather.replace("_", " ").toUpperCase()}</span>
            <span className="text-[9.5px] text-[#eae5da]/50">Click any road in 3D to test a custom closure</span>
          </div>
        )}

        {/* EXACTLY 6 CLEAN CONTROLS */}
        <div className="mx-auto flex flex-wrap items-center justify-center gap-1.5 rounded-xl border border-[#eae5da]/20 bg-[#111317]/95 px-3 py-2 shadow-2xl backdrop-blur-md">
          {/* 1. Design A / B Switch */}
          <div className="flex overflow-hidden rounded-lg border border-[#eae5da]/15 font-mono text-[10.5px]">
            <button
              onClick={() => setDesignId("design_a")}
              className={`px-3 py-1.5 font-bold transition ${designId === "design_a" ? "bg-[#d89b52] text-[#111317]" : "text-[#eae5da]/70 hover:bg-[#eae5da]/10"}`}
            >
              Design A
            </button>
            <button
              onClick={() => setDesignId("design_b")}
              className={`px-3 py-1.5 font-bold transition ${designId === "design_b" ? "bg-[#2a9d8f] text-[#111317]" : "text-[#eae5da]/70 hover:bg-[#eae5da]/10"}`}
            >
              Design B
            </button>
          </div>

          {/* 2. Weather Stress */}
          <div className="flex items-center gap-1 rounded-lg border border-[#eae5da]/15 px-2 py-1 font-mono text-[10.5px]">
            <CloudRain className="h-3.5 w-3.5 text-[#9fb3c8]" />
            <select
              aria-label="Weather"
              value={weather}
              onChange={(e) => setWeather(e.target.value as WeatherKey)}
              className="bg-transparent text-[#eae5da] outline-none"
            >
              <option className="bg-[#111317]" value="clear">Clear (0 mm/h)</option>
              <option className="bg-[#111317]" value="light_rain">Light Rain (28 mm/h)</option>
              <option className="bg-[#111317]" value="monsoon">Monsoon (88 mm/h)</option>
              <option className="bg-[#111317]" value="extreme_storm">Storm (128 mm/h)</option>
            </select>
          </div>

          {/* 3. Time of Day */}
          <select
            aria-label="Time of Day"
            value={timeOfDay}
            onChange={(e) => setTimeOfDay(e.target.value as TimeKey)}
            className="rounded-lg border border-[#eae5da]/15 bg-transparent px-2.5 py-1.5 font-mono text-[10.5px] text-[#eae5da] outline-none"
          >
            <option className="bg-[#111317]" value="morning">08:42 Morning</option>
            <option className="bg-[#111317]" value="midday">13:15 Midday</option>
            <option className="bg-[#111317]" value="evening">17:45 Evening</option>
            <option className="bg-[#111317]" value="night">22:30 Night</option>
          </select>

          {/* 4. Play / Speed */}
          <button
            onClick={() => setSimPlaying((p) => !p)}
            className="flex items-center gap-1 rounded-lg border border-[#eae5da]/15 px-2.5 py-1.5 font-mono text-[10.5px] text-[#eae5da] hover:bg-[#eae5da]/10"
          >
            {simPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {simSpeed}×
          </button>
          <button
            onClick={() => setSimSpeed((s) => (s === 1 ? 2 : s === 2 ? 4 : 1))}
            className="rounded-lg border border-[#eae5da]/15 px-2 py-1.5 font-mono text-[10px] text-[#eae5da]/75 hover:bg-[#eae5da]/10"
          >
            SPD
          </button>

          {/* 5. Camera Preset */}
          <div className="flex items-center gap-1 rounded-lg border border-[#eae5da]/15 px-1.5 py-1 font-mono text-[10px]">
            <Compass className="h-3.5 w-3.5 text-[#eae5da]/50" />
            {(["masterplan", "street", "incident"] as CameraPreset[]).map((p) => (
              <button
                key={p}
                onClick={() => { setCameraPreset(p); setCameraTrigger((n) => n + 1); }}
                className={`rounded px-2 py-0.5 uppercase ${cameraPreset === p ? "bg-[#eae5da] text-[#111317] font-bold" : "text-[#eae5da]/70 hover:text-[#eae5da]"}`}
              >
                {p === "masterplan" ? "Aerial" : p}
              </button>
            ))}
          </div>

          {/* 6. Compare A/B */}
          <button
            onClick={openCompare}
            className="flex items-center gap-1.5 rounded-lg bg-[#eae5da] px-3 py-1.5 font-mono text-[10.5px] font-bold text-[#111317] hover:bg-white"
          >
            <GitCompare className="h-3.5 w-3.5" /> COMPARE A / B
          </button>
        </div>
      </footer>

      {/* A/B DESIGN COMPARISON MODAL */}
      {compareOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-xl border border-[#eae5da]/20 bg-[#14171d] p-6 shadow-2xl">
            <div className="flex items-start justify-between border-b border-[#eae5da]/10 pb-3">
              <div>
                <div className="font-mono text-[9.5px] tracking-[0.2em] text-[#d89b52]">
                  CONTROLLED A / B CRASH-TEST · SAME RESIDENTS & WEATHER
                </div>
                <h2 className="mt-1 text-lg font-semibold text-[#eae5da]">
                  Design A vs. Design B — Measured Impact
                </h2>
              </div>
              <button onClick={() => setCompareOpen(false)} className="text-[#eae5da]/60 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>

            {!compareData ? (
              <div className="py-10 text-center font-mono text-xs text-[#eae5da]/60">Computing deterministic comparison...</div>
            ) : (
              <div className="mt-4 space-y-4">
                <div className="grid grid-cols-3 gap-3 font-mono text-xs">
                  <div className="rounded-lg border border-[#d89b52]/40 bg-[#d89b52]/10 p-3">
                    <div className="text-[9px] text-[#f0be7d]">DESIGN A (INITIAL)</div>
                    <div className="mt-1 text-2xl font-bold text-[#eae5da]">{compareData.design_a.incident_count}</div>
                    <div className="text-[10px] text-[#eae5da]/65">Open Incidents</div>
                    <div className="mt-2 text-[11px]">Depth: <b>{compareData.design_a.peak_water_depth_m.toFixed(3)} m</b></div>
                    <div className="text-[11px]">Delay: <b>{compareData.design_a.total_delay_min.toFixed(1)} min</b></div>
                    <div className="text-[11px]">Cut Off: <b>{compareData.design_a.cut_off_residents}</b></div>
                  </div>
                  <div className="rounded-lg border border-[#2a9d8f]/40 bg-[#2a9d8f]/10 p-3">
                    <div className="text-[9px] text-[#5eead4]">DESIGN B (MITIGATED)</div>
                    <div className="mt-1 text-2xl font-bold text-[#eae5da]">{compareData.design_b.incident_count}</div>
                    <div className="text-[10px] text-[#eae5da]/65">Open Incidents</div>
                    <div className="mt-2 text-[11px]">Depth: <b>{compareData.design_b.peak_water_depth_m.toFixed(3)} m</b></div>
                    <div className="text-[11px]">Delay: <b>{compareData.design_b.total_delay_min.toFixed(1)} min</b></div>
                    <div className="text-[11px]">Cut Off: <b>{compareData.design_b.cut_off_residents}</b></div>
                  </div>
                  <div className="rounded-lg border border-[#eae5da]/15 bg-[#eae5da]/5 p-3">
                    <div className="text-[9px] text-[#eae5da]/60">MEASURED DELTA</div>
                    <div className="mt-1 text-2xl font-bold text-[#2a9d8f]">{compareData.deltas.incidents}</div>
                    <div className="text-[10px] text-[#eae5da]/65">Fewer Incidents</div>
                    <div className="mt-2 text-[11px] text-[#5eead4]">Depth: <b>{compareData.deltas.peak_water_depth_m.toFixed(3)} m</b></div>
                    <div className="text-[11px] text-[#5eead4]">Delay: <b>{compareData.deltas.total_delay_min.toFixed(1)} min</b></div>
                    <div className="text-[11px] text-[#5eead4]">Cut Off: <b>{compareData.deltas.cut_off_residents}</b></div>
                  </div>
                </div>
                <div className="rounded-lg bg-[#111317] p-3 text-[11.5px] leading-relaxed text-[#eae5da]/80">
                  <div><b className="text-[#f0be7d]">Design A:</b> {compareData.summary_a}</div>
                  <div className="mt-1.5"><b className="text-[#5eead4]">Design B:</b> {compareData.summary_b}</div>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[9.5px] text-[#eae5da]/45">
                    Simplified mass-balance drainage + NetworkX shortest paths · Zero LLM physics
                  </span>
                  <button
                    onClick={() => { setDesignId("design_b"); setCompareOpen(false); }}
                    className="rounded-lg bg-[#2a9d8f] px-4 py-1.5 font-mono text-[10.5px] font-bold text-[#111317] hover:bg-[#38b2a3]"
                  >
                    APPLY DESIGN B IN 3D →
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
