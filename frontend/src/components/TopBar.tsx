import React from "react";
import {
  Activity,
  Building2,
  ClipboardList,
  Droplets,
  FastForward,
  Hospital,
  Layers,
  MapPinPlus,
  Play,
  Route,
  TrafficCone,
} from "lucide-react";
import { useCityStore } from "../store/useCityStore";
import type { TimeSlot, WeatherMode } from "../types/contract";

export const TopBar: React.FC = () => {
  const health = useCityStore((s) => s.health);
  const city = useCityStore((s) => s.city);
  const activeVersionId = useCityStore((s) => s.activeVersionId);
  const timeSlot = useCityStore((s) => s.timeSlot);
  const weatherMode = useCityStore((s) => s.weatherMode);
  const rolePackId = useCityStore((s) => s.rolePackId);
  const stressPacks = useCityStore((s) => s.stressPacks);
  const satelliteOn = useCityStore((s) => s.satelliteOn);
  const bottlenecksOn = useCityStore((s) => s.bottlenecksOn);
  const editTool = useCityStore((s) => s.editTool);
  const busy = useCityStore((s) => s.busy);

  const setActiveVersionId = useCityStore((s) => s.setActiveVersionId);
  const setTimeSlot = useCityStore((s) => s.setTimeSlot);
  const setWeatherMode = useCityStore((s) => s.setWeatherMode);
  const setRolePackId = useCityStore((s) => s.setRolePackId);
  const toggleSatellite = useCityStore((s) => s.toggleSatellite);
  const toggleBottlenecks = useCityStore((s) => s.toggleBottlenecks);
  const setEditTool = useCityStore((s) => s.setEditTool);
  const runSimulation = useCityStore((s) => s.runSimulation);
  const openAudit = useCityStore((s) => s.openAudit);
  const triggerJudgeFault = useCityStore((s) => s.triggerJudgeFault);
  const runFastForward7Days = useCityStore((s) => s.runFastForward7Days);

  const selectCls =
    "rounded-md border border-slate-700 bg-slate-800/90 px-1.5 py-1 text-[10.5px] text-slate-600 outline-none focus:border-teal-400";
  const btnCls = (active: boolean) =>
    `flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-[10.5px] font-medium transition ${
      active
        ? "border-teal-400 bg-teal-700 text-white"
        : "border-slate-700 bg-slate-800/90 text-slate-600 hover:border-teal-500/70"
    }`;

  return (
    <header className="absolute left-2.5 right-2.5 top-2.5 z-30 flex items-center gap-1 overflow-x-auto whitespace-nowrap rounded-xl border border-slate-700/90 bg-slate-900/95 px-2.5 py-1.5 shadow-2xl backdrop-blur-md">
      <div className="mr-1 flex shrink-0 items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-full bg-teal-400 shadow-[0_0_8px_#2dd4bf]" />
        <span className="text-[11.5px] font-extrabold tracking-wide text-teal-700">
          LIVING CITY
        </span>
      </div>

      {/* Live AI Provider Badge */}
      <span
        className="flex shrink-0 items-center gap-1 rounded-md border border-slate-700 bg-slate-950/70 px-1.5 py-1 font-mono text-[9.5px]"
        title="Active LangGraph LLM tier"
      >
        <Activity className={`h-3 w-3 ${health && !health.fallback_mode ? "text-emerald-700" : "text-amber-700"}`} />
        {health ? health.llm_provider.split(":")[0] : "..."}
      </span>

      {/* Version Picker */}
      <select
        aria-label="City Version"
        className={`${selectCls} max-w-[115px]`}
        value={activeVersionId}
        onChange={(e) => {
          setActiveVersionId(e.target.value);
          runSimulation(true, e.target.value);
        }}
      >
        {(city?.versions || [{ version_id: "v1_baseline", version_tag: "v1 (Baseline)" }]).map((v) => (
          <option key={v.version_id} value={v.version_id}>
            {v.version_tag}
          </option>
        ))}
      </select>

      {/* Time-of-Day */}
      <select
        aria-label="Time of Day"
        className={selectCls}
        value={timeSlot}
        onChange={(e) => setTimeSlot(e.target.value as TimeSlot)}
      >
        <option value="morning_rush">Morning</option>
        <option value="midday">Midday</option>
        <option value="evening_peak">Evening</option>
        <option value="night">Night</option>
      </select>

      {/* Weather Stress */}
      <select
        aria-label="Weather Mode"
        className={selectCls}
        value={weatherMode}
        onChange={(e) => setWeatherMode(e.target.value as WeatherMode)}
        title="Parametric friction proxy (not 2D flood hydraulics)"
      >
        <option value="clear">Clear</option>
        <option value="heatwave">Heatwave</option>
        <option value="monsoon_rain">Monsoon</option>
      </select>

      {/* Role Stress Pack */}
      <select
        aria-label="Stress Pack"
        className={`${selectCls} max-w-[120px]`}
        value={rolePackId}
        onChange={(e) => setRolePackId(e.target.value)}
      >
        {(stressPacks.length
          ? stressPacks
          : [{ pack_id: "baseline", label: "Baseline Day" }]
        ).map((sp) => (
          <option key={sp.pack_id} value={sp.pack_id}>
            {sp.label}
          </option>
        ))}
      </select>

      {/* Map Overlays */}
      <button className={btnCls(satelliteOn)} onClick={toggleSatellite}>
        <Layers className="h-3 w-3" /> Sat
      </button>
      <button className={btnCls(bottlenecksOn)} onClick={toggleBottlenecks}>
        <Route className="h-3 w-3" /> Lanes
      </button>

      {/* Sandbox Click-to-Place */}
      <button
        className={btnCls(editTool === "add_clinic")}
        onClick={() => setEditTool(editTool === "add_clinic" ? "none" : "add_clinic")}
        title="Click map to place a proposed 24x7 clinic"
      >
        <MapPinPlus className="h-3 w-3" /> +Clinic
      </button>
      <button
        className={btnCls(editTool === "add_tower")}
        onClick={() => setEditTool(editTool === "add_tower" ? "none" : "add_tower")}
        title="Click map to drop a proposed 200-flat residential tower"
      >
        <Building2 className="h-3 w-3" /> +Tower
      </button>

      {/* Instant Judge Scenario Events (Real Behala OSM Faults + 7-Day Fast-Forward!) */}
      <button
        disabled={busy}
        onClick={() => triggerJudgeFault("drainage_flood")}
        className="flex shrink-0 items-center gap-1 rounded-md border border-sky-500/70 bg-sky-950/80 px-2 py-1 text-[10.5px] font-bold text-sky-700 hover:bg-sky-800 disabled:opacity-50"
        title="Trigger real monsoon drainage overflow on low-lying Behala lanes"
      >
        <Droplets className="h-3 w-3" /> Flood
      </button>
      <button
        disabled={busy}
        onClick={() => triggerJudgeFault("traffic_gridlock")}
        className="flex shrink-0 items-center gap-1 rounded-md border border-amber-500/70 bg-amber-950/80 px-2 py-1 text-[10.5px] font-bold text-amber-700 hover:bg-amber-800 disabled:opacity-50"
        title="Trigger real evening gridlock + parent-child pickup cascade"
      >
        <TrafficCone className="h-3 w-3" /> Gridlock
      </button>
      <button
        disabled={busy}
        onClick={() => triggerJudgeFault("hospital_disconnect")}
        className="flex shrink-0 items-center gap-1 rounded-md border border-red-500/70 bg-red-950/80 px-2 py-1 text-[10.5px] font-bold text-red-700 hover:bg-red-800 disabled:opacity-50"
        title="Trigger night UPHC lockout disconnecting elderly/maternal zone"
      >
        <Hospital className="h-3 w-3" /> No Hosp
      </button>
      <button
        disabled={busy}
        onClick={runFastForward7Days}
        className="flex shrink-0 items-center gap-1 rounded-md border border-purple-400/70 bg-purple-950/80 px-2 py-1 text-[10.5px] font-bold text-purple-200 hover:bg-purple-800 disabled:opacity-50"
        title="Compress 7 realistic days into seconds & save all citizen reports to SQLite"
      >
        <FastForward className="h-3 w-3" /> 7d FF
      </button>

      <button className={btnCls(false)} onClick={openAudit}>
        <ClipboardList className="h-3 w-3" /> Audit
      </button>

      <button
        disabled={busy}
        onClick={() => runSimulation(false)}
        className="ml-auto flex shrink-0 items-center gap-1 rounded-md bg-teal-600 px-2.5 py-1 text-[10.5px] font-bold text-white shadow hover:bg-teal-500 disabled:opacity-60"
      >
        <Play className="h-3 w-3 fill-current" /> Run
      </button>
    </header>
  );
};
