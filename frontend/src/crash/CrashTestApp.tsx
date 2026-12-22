import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  CloudRain,
  Code2,
  Compass,
  FileText,
  LocateFixed,
  Map as MapIcon,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Users,
  X,
  Zap,
} from "lucide-react";
import { BeforeAfterView } from "./BeforeAfterView";
import { InvestigationView } from "./InvestigationView";
import { MasterplanCanvas } from "./MasterplanScene";
import { OsmContextDrawer } from "./OsmContextDrawer";
import { ResidentsDrawer } from "./ResidentsDrawer";
import type {
  ApprovePayload,
  CameraPreset,
  InvestigatePayload,
  MPBuilding,
  MPDrainCell,
  MPResident,
  MPRoad,
  MasterplanData,
  SimSnapshot,
  TimeKey,
  WeatherKey,
  WorkflowStage,
} from "./types";

const API = (import.meta.env.VITE_API_BASE_URL as string) || "http://127.0.0.1:8000/api/v1";

interface LiveThoughtDecision {
  id: number;
  sim_day: number;
  time_label: string;
  weather: string;
  resident_id: string;
  resident_name: string;
  resident_role: string;
  house_no: string;
  job: string;
  lifestyle: string;
  color: string;
  chosen_action: string;
  chosen_route: string;
  mood: string;
  reason: string;
  reported_to_parent: boolean;
  llm_provider: string;
  water_depth_m: number;
  delay_min: number;
  sim_status: string;
  wave?: number;
  peer_alert_received?: string;
  raw_prompt?: string;
  raw_response?: string;
  memory_reads: number;
  latency_ms: number;
  focus_x: number;
  focus_z: number;
}

interface ThinkAllBatch {
  sim_day: number;
  weather: string;
  rain_mm_hr: number;
  peak_depth_m: number;
  elapsed_total_ms: number;
  agent_count: number;
  live_llm_count: number;
  fallback_count: number;
  reported_count: number;
  decisions: LiveThoughtDecision[];
}

type InspectSelection =
  | { kind: "building"; data: MPBuilding }
  | { kind: "road"; data: MPRoad }
  | { kind: "drain"; data: MPDrainCell }
  | { kind: "resident"; data: MPResident }
  | null;

type ScreenTab = "city" | "investigation" | "compare" | "citizens";

export const CrashTestApp: React.FC = () => {
  const [masterplan, setMasterplan] = useState<MasterplanData | null>(null);
  const [baselineSim, setBaselineSim] = useState<SimSnapshot | null>(null);
  const [approvedSim, setApprovedSim] = useState<SimSnapshot | null>(null);
  const [extremeSim, setExtremeSim] = useState<SimSnapshot | null>(null);
  const [showingExtreme, setShowingExtreme] = useState(false);

  // Clean 4-Screen Linear Spine (ZERO simultaneous colliding drawers!)
  const [activeTab, setActiveTab] = useState<ScreenTab>("city");
  const [workflowStage, setWorkflowStage] = useState<WorkflowStage>("CRASH_TEST");

  const [weather, setWeather] = useState<WeatherKey>("monsoon");
  const [timeOfDay, setTimeOfDay] = useState<TimeKey>("evening");
  const [blockedRoads, setBlockedRoads] = useState<string[]>([]);
  const [stormMinute, setStormMinute] = useState(35); // Start synced at real monsoon peak!
  const [stormPlaying, setStormPlaying] = useState(false);

  const [controlsOpen, setControlsOpen] = useState(false);
  const [osmOpen, setOsmOpen] = useState(false);
  const [rawProofOpen, setRawProofOpen] = useState(false);
  const [citizensFocusId, setCitizensFocusId] = useState<string | null>(null);
  const [lifeCount, setLifeCount] = useState(0);

  // Strictly session-only locked-camera WebGL captures (NEVER show stale cached B3!)
  const [sessionBeforeImg, setSessionBeforeImg] = useState<string | null>(null);
  const [sessionAfterImg, setSessionAfterImg] = useState<string | null>(null);
  const [snapShowcaseSeq, setSnapShowcaseSeq] = useState(0);

  // Live 2-wave multi-agent thinking + physical actions
  const [thinkBatch, setThinkBatch] = useState<ThinkAllBatch | null>(null);
  const [thinkBusy, setThinkBusy] = useState(false);
  const [followIdx, setFollowIdx] = useState(0);
  const [autoFollow, setAutoFollow] = useState(false);

  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("masterplan");
  const [cameraTrigger, setCameraTrigger] = useState(0);
  const [agentCamTarget, setAgentCamTarget] = useState<{ x: number; z: number; zoom?: string } | null>(null);
  const [selection, setSelection] = useState<InspectSelection>(null);

  const [investigateData, setInvestigateData] = useState<InvestigatePayload | null>(null);
  const [approveData, setApproveData] = useState<ApprovePayload | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // Initial clean load: wipe stale cached snapshots so Reports is 100% honest per session!
  useEffect(() => {
    fetch(`${API}/reports/snapshots`, { method: "DELETE" }).catch(() => undefined);
    fetch(`${API}/masterplan`)
      .then((r) => r.json())
      .then((d: MasterplanData) => setMasterplan(d))
      .catch((e) => setErr(`Backend unreachable: ${e.message}`));
    fetch(`${API}/life/log?limit=100`)
      .then((r) => r.json())
      .then((d) => setLifeCount(d.count || 0))
      .catch(() => undefined);
  }, []);

  const fetchBaseline = useCallback(async (w: WeatherKey, t: TimeKey, blk: string[]) => {
    try {
      const r = await fetch(`${API}/masterplan/simulate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ design_id: "design_a", weather: w, time_of_day: t, blocked_road_ids: blk, rain_duration_min: 35 }),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data: SimSnapshot = await r.json();
      setBaselineSim(data);
      setErr(null);
    } catch (e: any) {
      setErr(e.message);
    }
  }, []);

  useEffect(() => {
    if (workflowStage === "CRASH_TEST") {
      fetchBaseline(weather, timeOfDay, blockedRoads);
    }
  }, [weather, timeOfDay, blockedRoads, workflowStage, fetchBaseline]);

  useEffect(() => {
    if (!stormPlaying) return;
    const id = window.setInterval(() => {
      setStormMinute((m) => {
        if (m >= 60) {
          setStormPlaying(false);
          return 60;
        }
        return m + 5;
      });
    }, 300);
    return () => window.clearInterval(id);
  }, [stormPlaying]);

  const activeSim: SimSnapshot | null = useMemo(() => {
    if (workflowStage === "COUNTERFACTUAL") {
      if (showingExtreme && extremeSim) return extremeSim;
      if (approvedSim) return approvedSim;
    }
    return baselineSim;
  }, [workflowStage, showingExtreme, extremeSim, approvedSim, baselineSim]);

  // Synchronized depth readout: NEVER contradicts floating LLM cards!
  const waterOverrideDepths = useMemo(() => {
    if (!activeSim?.water_timeline?.length) return null;
    if (workflowStage === "COUNTERFACTUAL") return null;
    const exact = activeSim.water_timeline.reduce((best, cur) =>
      Math.abs(cur.minute - stormMinute) < Math.abs(best.minute - stormMinute) ? cur : best
    );
    return exact.cells;
  }, [activeSim, stormMinute, workflowStage]);

  const peakDepthDisplay = useMemo(() => {
    if (waterOverrideDepths) return Math.max(0, ...Object.values(waterOverrideDepths));
    return activeSim?.metrics.peak_water_depth_m ?? 0;
  }, [waterOverrideDepths, activeSim]);

  // Locked-camera WebGL capture — ALWAYS snaps to exact [84, 58, 96] -> [16, 2, 4] pose!
  const captureLockedSnapshot = useCallback(async (slot: "BEFORE" | "AFTER", overrideSim?: SimSnapshot | null) => {
    setAutoFollow(false);
    setSnapShowcaseSeq((n) => n + 1);
    await new Promise((res) => window.requestAnimationFrame(() => window.requestAnimationFrame(() => window.setTimeout(res, 160))));

    const canvas = document.querySelector("canvas") as HTMLCanvasElement | null;
    if (!canvas) return;
    const off = document.createElement("canvas");
    const targetW = Math.min(1024, canvas.width || 1024);
    const targetH = Math.round(targetW * ((canvas.height || 576) / (canvas.width || 1024)));
    off.width = targetW;
    off.height = targetH;
    const ctx = off.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(canvas, 0, 0, targetW, targetH);
    const dataUrl = off.toDataURL("image/png");
    if (slot === "BEFORE") setSessionBeforeImg(dataUrl);
    else setSessionAfterImg(dataUrl);

    const simRef = overrideSim ?? activeSim;
    await fetch(`${API}/reports/snapshot`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        slot,
        label: simRef?.design_label || (slot === "BEFORE" ? "Design A Baseline" : "Approved Resolution"),
        design_id: simRef?.design_id || (slot === "BEFORE" ? "design_a" : "opt_b2_balanced"),
        weather: simRef?.weather || weather,
        metrics: simRef?.metrics || {},
        image_data_url: dataUrl,
      }),
    }).catch(() => undefined);
  }, [activeSim, weather]);

  async function runThinkAll() {
    setThinkBusy(true);
    setErr(null);
    setStormMinute(35); // Force exact 35m parity with backend simulation!
    setStormPlaying(false);
    try {
      const r = await fetch(`${API}/life/think-all`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          weather,
          time_of_day: timeOfDay,
          design_id: activeSim?.design_id || "design_a",
          blocked_road_ids: blockedRoads,
          rain_duration_min: 35,
        }),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const batch: ThinkAllBatch = await r.json();
      setThinkBatch(batch);
      setFollowIdx(0);
      setAutoFollow(true);
      setLifeCount((c) => c + batch.agent_count);
    } catch (e: any) {
      setErr(`Parallel LLM think failed: ${e.message}`);
    } finally {
      setThinkBusy(false);
    }
  }

  async function runAiInvestigation() {
    setControlsOpen(false);
    setRawProofOpen(false);
    setAutoFollow(false);
    // Capture locked-camera BEFORE snapshot BEFORE switching to full-screen Investigation!
    if (activeTab === "city" && workflowStage === "CRASH_TEST" && !sessionBeforeImg) {
      await captureLockedSnapshot("BEFORE", baselineSim);
    }
    setActiveTab("investigation");
    setWorkflowStage("INVESTIGATING");
    setAiBusy(true);
    try {
      const r = await fetch(`${API}/masterplan/investigate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ weather, time_of_day: timeOfDay, blocked_road_ids: blockedRoads }),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data: InvestigatePayload = await r.json();
      setInvestigateData(data);
      setWorkflowStage("HUMAN_GATE");
    } catch (e: any) {
      setErr(e.message);
      setWorkflowStage("CRASH_TEST");
    } finally {
      setAiBusy(false);
    }
  }

  async function handleChallenge(note: string) {
    if (!investigateData) return;
    setAiBusy(true);
    try {
      const r = await fetch(`${API}/masterplan/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ thread_id: investigateData.thread_id, decision: "CHALLENGE_AND_REINVESTIGATE", rationale: note }),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data: InvestigatePayload = await r.json();
      setInvestigateData({ ...investigateData, ...data });
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setAiBusy(false);
    }
  }

  async function handleApproveOption(optionId: string) {
    if (!investigateData) return;
    setAiBusy(true);
    try {
      const r = await fetch(`${API}/masterplan/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ thread_id: investigateData.thread_id, decision: "APPROVE", option_id: optionId, rationale: `Approved ${optionId}` }),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data: ApprovePayload = await r.json();
      setApproveData(data);
      setBaselineSim(data.baseline_sim);
      setApprovedSim(data.approved_sim);
      setExtremeSim(data.extreme_storm_sim);
      setShowingExtreme(false);
      setThinkBatch(null); // Clear old pre-fix thoughts so citizens walk restored routes!
      setWorkflowStage("COUNTERFACTUAL");
      // Return briefly to Live 3D to let smooth morph settle & capture pixel-aligned AFTER!
      setActiveTab("city");
      setAutoFollow(false);
      window.setTimeout(async () => {
        await captureLockedSnapshot("AFTER", data.approved_sim);
        setActiveTab("compare");
      }, 1500);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setAiBusy(false);
    }
  }

  function resetAll() {
    setWorkflowStage("CRASH_TEST");
    setInvestigateData(null);
    setApproveData(null);
    setApprovedSim(null);
    setExtremeSim(null);
    setShowingExtreme(false);
    setSessionBeforeImg(null);
    setSessionAfterImg(null);
    setThinkBatch(null);
    setAutoFollow(false);
    setActiveTab("city");
    setStormMinute(35);
    fetch(`${API}/reports/snapshots`, { method: "DELETE" }).catch(() => undefined);
    setCameraPreset("masterplan");
    setCameraTrigger((n) => n + 1);
  }

  const activeThought = thinkBatch?.decisions?.length
    ? thinkBatch.decisions[Math.min(followIdx, thinkBatch.decisions.length - 1)]
    : null;

  const actionOverrides = useMemo(() => {
    const map: Record<string, string> = {};
    for (const d of thinkBatch?.decisions || []) {
      map[d.resident_id] = d.chosen_action;
    }
    return map;
  }, [thinkBatch]);

  const activeIncident = useMemo(() => {
    if (workflowStage === "COUNTERFACTUAL" && !showingExtreme) return null;
    if (activeThought) {
      return activeSim?.incidents.find((inc) => inc.resident_id === activeThought.resident_id) || activeSim?.incidents[0] || null;
    }
    return activeSim?.incidents[0] || null;
  }, [activeSim, activeThought, workflowStage, showingExtreme]);

  const disruptedCount = (activeSim?.metrics.rerouted_residents || 0) + (activeSim?.metrics.cut_off_residents || 0);
  const retentionApproved = Boolean(workflowStage === "COUNTERFACTUAL" && activeSim?.preset_visuals.retention_park);
  const boardwalkApproved = Boolean(workflowStage === "COUNTERFACTUAL" && activeSim?.preset_visuals.boardwalk_enabled);
  const corridorApproved = Boolean(workflowStage === "COUNTERFACTUAL" && activeSim?.preset_visuals.elevated_corridor);

  if (err && !masterplan) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[#ffffff] text-[#1b2559]">
        <div className="rounded-2xl border border-[#e8503a]/60 bg-[#eef2fc] p-6 text-center">
          <div className="font-mono text-sm font-bold text-[#e8503a]">CONNECTION ERROR</div>
          <p className="mt-2 text-xs text-[#1b2559]/75">{err}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#ffffff] font-sans text-[#1b2559] select-none">
      {/* FULL-BLEED 3D CITY (ALWAYS MOUNTED FOR INSTANT LOCKED CAPTURES!) */}
      {masterplan && activeSim && (
        <MasterplanCanvas
          masterplan={masterplan}
          snapshot={activeSim}
          workflowStage={workflowStage}
          parentHub={investigateData?.parent_hub || activeSim.parent_hub || { node_id: "COMM_001", label: "Ward 130 Parent AI", x: 18, z: 38 }}
          citizenReports={investigateData?.citizen_reports || activeSim.citizen_reports || []}
          workOrderTargets={approveData?.work_order_targets || []}
          citizenConfirmations={approveData?.citizen_confirmations || []}
          showingExtreme={showingExtreme}
          stormMinute={stormMinute}
          waterOverrideDepths={waterOverrideDepths}
          cameraPreset={cameraPreset}
          cameraTrigger={cameraTrigger}
          activeFocusTarget={agentCamTarget}
          followedResidentId={activeTab === "city" && activeThought ? activeThought.resident_id : null}
          followedThought={
            activeThought
              ? { action: activeThought.chosen_action, quote: activeThought.reason, reported: activeThought.reported_to_parent, provider: `${activeThought.llm_provider} · ${activeThought.latency_ms}ms` }
              : null
          }
          actionOverrides={actionOverrides}
          snapShowcaseSeq={snapShowcaseSeq}
          autoFollow={autoFollow && activeTab === "city"}
          onUserOrbit={() => setAutoFollow(false)}
          activeIncident={activeIncident}
          selectedId={selection ? selection.data.id : null}
          simPlaying={true}
          simSpeed={1}
          retentionApproved={retentionApproved}
          retentionGhost={false}
          boardwalkApproved={boardwalkApproved}
          boardwalkGhost={false}
          corridorApproved={corridorApproved}
          corridorGhost={false}
          onSelectBuilding={(b) => setSelection({ kind: "building", data: b })}
          onSelectRoad={(r) => setSelection({ kind: "road", data: r })}
          onSelectDrain={(d) => setSelection({ kind: "drain", data: d })}
          onSelectResident={(r) => { setSelection({ kind: "resident", data: r }); setCitizensFocusId(r.id); }}
          onFocusCoords={(x, z) => { setAutoFollow(false); setAgentCamTarget({ x, z, zoom: "drain" }); }}
          onDispatchToMunicipality={runAiInvestigation}
        />
      )}

      {/* ZERO-OVERLAP FLEX TOP HEADER (guaranteed clean inside App.tsx tab area!) */}
      <header className={`absolute left-0 right-0 top-0 z-50 flex items-center justify-between gap-2 px-4 py-2.5 ${activeTab === "investigation" || activeTab === "compare" ? "border-b border-white/10 bg-[#ffffff]/95 backdrop-blur-xl" : ""}`}>
        {/* Left: Brand Identity */}
        <div className="flex shrink-0 items-center gap-2 rounded-full border border-white/15 bg-[#ffffff]/85 px-3.5 py-1.5 shadow-xl backdrop-blur-2xl">
          <span className={`h-2 w-2 rounded-full ${workflowStage === "COUNTERFACTUAL" ? "bg-[#1f9e7a]" : "bg-[#2f4bd8]"}`} />
          <span className="font-mono text-[10.5px] font-extrabold tracking-[0.16em] text-white">LIVING CITY</span>
          <span className="hidden font-mono text-[8.5px] text-[#1b2559]/50 xl:inline">Behala Ward 130</span>
        </div>

        {/* Center: Clean 4-Tab Linear Spine */}
        <nav aria-label="Primary Navigation" className="flex items-center gap-1 rounded-full border border-white/15 bg-[#ffffff]/85 p-1 shadow-xl backdrop-blur-2xl">
          {(
            [
              ["city", "1. Live City", Compass],
              ["investigation", "2. Investigation", Sparkles],
              ["compare", "3. Before / After", FileText],
              ["citizens", "Citizens", Users],
            ] as Array<[ScreenTab, string, React.FC<{ className?: string }>]>
          ).map(([id, label, Icon]) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                onClick={() => {
                  setControlsOpen(false);
                  if (id === "investigation" && !investigateData && !aiBusy) {
                    runAiInvestigation();
                  } else {
                    setActiveTab(id);
                  }
                }}
                className={`flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 font-mono text-[10px] font-bold transition ${
                  isActive ? "bg-white/15 text-white ring-1 ring-white/25" : "text-[#1b2559]/75 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${isActive ? "text-[#2f4bd8]" : "text-[#1b2559]/60"}`} />
                {label}
              </button>
            );
          })}
        </nav>

        {/* Right: Single Synchronized Metric Pill + Compact Settings & OSM */}
        <div className="flex shrink-0 items-center gap-1.5">
          <div className="hidden items-center gap-2 rounded-full border border-white/15 bg-[#ffffff]/85 px-3 py-1.5 font-mono text-[9.5px] shadow-xl backdrop-blur-2xl lg:flex">
            <span className={`font-bold ${peakDepthDisplay >= 0.2 ? "text-[#d9432e]" : peakDepthDisplay >= 0.1 ? "text-[#2a3fb8]" : "text-[#12795d]"}`}>
              {peakDepthDisplay.toFixed(2)}m
            </span>
            <span className="text-white/20">·</span>
            <span className={`font-bold ${activeSim?.metrics.road_005_amb_ok ? "text-[#12795d]" : "text-[#d9432e]"}`}>
              {(activeSim?.metrics.road_005_width_m ?? 3.0).toFixed(1)}m
            </span>
            <span className="text-white/20">·</span>
            <span className={`font-bold ${disruptedCount > 0 ? "text-[#2a3fb8]" : "text-[#12795d]"}`}>
              {disruptedCount}/16
            </span>
          </div>
          <button
            onClick={() => setOsmOpen(true)}
            title="Behala Ward 130 OSM Anchor"
            className="rounded-full border border-white/15 bg-[#ffffff]/85 p-2 text-[#2f4bd8] shadow-xl backdrop-blur-2xl hover:border-[#2f4bd8]"
          >
            <MapIcon className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={resetAll}
            title="Reset Session"
            className="rounded-full border border-white/15 bg-[#ffffff]/85 p-2 text-[#1b2559]/80 shadow-xl backdrop-blur-2xl hover:border-[#2f4bd8] hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* FULL-SCREEN TAB 2: INVESTIGATION STUDIO */}
      {activeTab === "investigation" && (
        <InvestigationView
          data={investigateData}
          busy={aiBusy}
          weather={weather}
          onStartInvestigation={runAiInvestigation}
          onApproveOption={handleApproveOption}
          onChallenge={handleChallenge}
          onOpenOsm={() => setOsmOpen(true)}
          onBackToCity={() => setActiveTab("city")}
        />
      )}

      {/* FULL-SCREEN TAB 3: LOCKED-CAMERA BEFORE / AFTER SPLIT-WIPE */}
      {activeTab === "compare" && (
        <BeforeAfterView
          beforeImg={sessionBeforeImg}
          afterImg={sessionAfterImg}
          approveData={approveData}
          showingExtreme={showingExtreme}
          onToggleExtreme={() => setShowingExtreme((v) => !v)}
          onRecaptureLocked={captureLockedSnapshot}
          onGoToInvestigate={() => (investigateData ? setActiveTab("investigation") : runAiInvestigation())}
          onGoToCity={() => setActiveTab("city")}
          lifeCount={lifeCount}
        />
      )}

      {/* FULL-SCREEN TAB 4: CITIZENS REGISTRY */}
      <ResidentsDrawer
        open={activeTab === "citizens"}
        onClose={() => setActiveTab("city")}
        residents={activeSim?.residents || []}
        initialResidentId={citizensFocusId}
        weather={weather}
        timeOfDay={timeOfDay}
        activeDesignId={activeSim?.design_id || "design_a"}
        onFocusResident3D={(r) => {
          setSelection({ kind: "resident", data: r });
          setActiveTab("city");
          setAutoFollow(true);
        }}
        onLifeUpdated={() => {
          fetch(`${API}/life/log?limit=100`).then((r) => r.json()).then((d) => setLifeCount(d.count || 0)).catch(() => undefined);
        }}
      />

      {/* Tuning controls intentionally removed from frontend (configure via backend API / .env) */}

      {/* TINY CONTEXTUAL SELECTION CHIP */}
      {selection && activeTab === "city" && !controlsOpen && (
        <div className="fixed right-4 top-14 z-30 flex items-center gap-2.5 rounded-2xl border border-white/15 bg-[#ffffff]/90 px-3 py-2 font-mono text-[9.5px] shadow-2xl backdrop-blur-2xl">
          <div>
            <div className="text-[7.5px] text-[#2f4bd8] uppercase">{selection.kind} · {selection.data.id}</div>
            <div className="font-bold text-white">{selection.data.name}</div>
          </div>
          {selection.kind === "resident" && (
            <button onClick={() => { setCitizensFocusId(selection.data.id); setActiveTab("citizens"); }} className="rounded-lg bg-white/15 px-2 py-1 font-bold text-white hover:bg-white/25">Profile →</button>
          )}
          {selection.kind === "road" && (
            <button onClick={() => setBlockedRoads((p) => (p.includes(selection.data.id) ? p.filter((x) => x !== selection.data.id) : [...p, selection.data.id]))} className="rounded-lg bg-[#e8503a] px-2 py-1 font-bold text-[#fff]">
              {blockedRoads.includes(selection.data.id) ? "Reopen" : "Close"}
            </button>
          )}
          <button onClick={() => setSelection(null)} className="text-[#1b2559]/50 hover:text-white"><X className="h-3.5 w-3.5" /></button>
        </div>
      )}

      {/* LIVE CITY BOTTOM ACTION BAR */}
      {activeTab === "city" && (
        <footer className="fixed bottom-4 left-1/2 z-30 flex w-[960px] max-w-[95vw] -translate-x-1/2 flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/15 bg-[#ffffff]/90 px-4 py-3 shadow-[0_20px_60px_rgba(0,0,0,0.6)] backdrop-blur-2xl">
          {workflowStage === "COUNTERFACTUAL" && approveData ? (
            <>
              <div className="flex flex-wrap items-center gap-3 font-mono text-[10px]">
                <span className="font-bold text-[#12795d]">{showingExtreme ? "128mm RESIDUAL" : "FIXED · B2/APPROVED"}</span>
                <span>Depth Δ <b className="text-[#12795d]">{approveData.deltas.peak_water_depth_m.toFixed(2)}m</b></span>
                <span>Inc Δ <b className="text-[#12795d]">{approveData.deltas.incidents}</b></span>
              </div>
              <div className="flex items-center gap-2 font-mono text-[9.5px]">
                <button onClick={() => setShowingExtreme((v) => !v)} className="flex items-center gap-1 rounded-xl border border-[#2f4bd8]/60 bg-[#2f4bd8]/15 px-3 py-1.5 font-bold text-[#2a3fb8]">
                  <Zap className="h-3.5 w-3.5" /> {showingExtreme ? "88mm" : "Test 128mm"}
                </button>
                <button onClick={() => setActiveTab("compare")} className="rounded-xl bg-[#1f9e7a] px-3.5 py-1.5 font-extrabold text-[#eef2fc]">
                  3. Split-Wipe Proof →
                </button>
              </div>
            </>
          ) : !activeThought ? (
            <>
              <div className="min-w-0 flex-1">
                <div className="font-mono text-[9px] font-bold tracking-widest text-[#2f4bd8]">
                  STEP 1 · {weather.toUpperCase()} {peakDepthDisplay.toFixed(2)}m · {disruptedCount}/16 DISRUPTED
                </div>
                <div className="mt-0.5 text-[12.5px] font-medium text-white">
                  Run <b>2-Wave Peer LLM Minds</b> — observers warn neighbors, and residents physically halt or detour.
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  disabled={thinkBusy}
                  onClick={runThinkAll}
                  className="flex items-center gap-2 rounded-xl bg-[#2f4bd8] px-4 py-2.5 font-mono text-[10.5px] font-extrabold text-[#ffffff] shadow-lg transition hover:bg-[#4d66e6] disabled:opacity-60"
                >
                  <Sparkles className="h-4 w-4" />
                  {thinkBusy ? "2 WAVES THINKING…" : "Simulate Live Minds (8 LLM)"}
                </button>
                <button
                  onClick={runAiInvestigation}
                  className="rounded-xl border border-white/20 bg-white/10 px-3.5 py-2.5 font-mono text-[10px] font-bold text-white hover:bg-white/15"
                >
                  Investigate →
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 font-mono text-[8.5px]">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: activeThought.color }} />
                  <b className="text-white">{activeThought.resident_name}</b>
                  <span className="rounded bg-white/10 px-1.5 py-0.5 text-[#5d6896]">Wave {activeThought.wave || 1}</span>
                  <span className="rounded bg-[#2f4bd8]/20 px-1.5 py-0.5 font-bold text-[#2a3fb8]">{activeThought.chosen_action}</span>
                  {activeThought.reported_to_parent && <span className="rounded bg-[#e8503a] px-1.5 py-0.5 font-bold text-[#fff]">REPORTED</span>}
                </div>
                <div className="mt-1 truncate text-[12px] italic text-[#1b2559]">“{activeThought.reason}”</div>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[8px] text-[#12795d]">
                  <span>PROOF: {thinkBatch!.live_llm_count}/{thinkBatch!.agent_count} live LLM ({(thinkBatch!.elapsed_total_ms / 1000).toFixed(1)}s) · {activeThought.llm_provider}</span>
                  {activeThought.peer_alert_received && <span className="text-[#2a3fb8]">· Peer alert received!</span>}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button onClick={() => setRawProofOpen(true)} className="flex items-center gap-1 rounded-xl border border-[#12795d]/40 bg-[#1f9e7a]/15 px-2.5 py-2 font-mono text-[9px] font-bold text-[#12795d]">
                  <Code2 className="h-3.5 w-3.5" /> Raw JSON
                </button>
                <button onClick={() => setAutoFollow((f) => !f)} className={`rounded-xl border p-2 ${autoFollow ? "border-[#2f4bd8] text-[#2a3fb8]" : "border-white/15 text-white/60"}`} title="Toggle Camera Follow">
                  <LocateFixed className="h-3.5 w-3.5" />
                </button>
                <div className="flex items-center rounded-xl border border-white/15 bg-white/5 font-mono text-[10px]">
                  <button onClick={() => { setFollowIdx((i) => (i - 1 + thinkBatch!.decisions.length) % thinkBatch!.decisions.length); setAutoFollow(true); }} className="px-2 py-1.5 hover:bg-white/10"><ChevronLeft className="h-3.5 w-3.5" /></button>
                  <span className="px-1 font-bold">{followIdx + 1}/{thinkBatch!.decisions.length}</span>
                  <button onClick={() => { setFollowIdx((i) => (i + 1) % thinkBatch!.decisions.length); setAutoFollow(true); }} className="px-2 py-1.5 hover:bg-white/10"><ChevronRight className="h-3.5 w-3.5" /></button>
                </div>
                <button onClick={runAiInvestigation} className="rounded-xl bg-[#2f4bd8] px-3.5 py-2 font-mono text-[10px] font-extrabold text-[#ffffff] hover:bg-[#4d66e6]">
                  2. Investigate →
                </button>
              </div>
            </>
          )}
        </footer>
      )}

      {/* RAW PROMPT & RESPONSE PROOF MODAL */}
      {rawProofOpen && activeThought && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-md">
          <div className="max-h-[85vh] w-[720px] max-w-[96vw] overflow-y-auto rounded-2xl border border-white/15 bg-[#ffffff] p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <div className="font-mono text-[11px] font-bold text-[#12795d]">
                RAW LIVE LLM PROOF · {activeThought.resident_name} ({activeThought.llm_provider} · {activeThought.latency_ms}ms)
              </div>
              <button onClick={() => setRawProofOpen(false)} className="text-[#1b2559]/60 hover:text-white"><X className="h-4 w-4" /></button>
            </div>
            <div className="mt-3 font-mono text-[9px] text-[#2a3fb8]">EXACT PROMPT SENT TO LLM:</div>
            <pre className="mt-1 whitespace-pre-wrap rounded-xl bg-black/50 p-3 font-mono text-[9.5px] text-[#1b2559]/85">{activeThought.raw_prompt || "—"}</pre>
            <div className="mt-3 font-mono text-[9px] text-[#12795d]">EXACT JSON RETURNED BY LLM:</div>
            <pre className="mt-1 whitespace-pre-wrap rounded-xl bg-black/50 p-3 font-mono text-[9.5px] text-[#12795d]">{activeThought.raw_response || "{}"}</pre>
          </div>
        </div>
      )}

      <OsmContextDrawer open={osmOpen} onClose={() => setOsmOpen(false)} />

      {err && masterplan && (
        <div className="fixed left-1/2 top-16 z-50 -translate-x-1/2 rounded-xl border border-[#e8503a]/70 bg-[#eef2fc]/95 px-3 py-1.5 font-mono text-[10px] text-[#b8321f]">
          {err}
          <button onClick={() => setErr(null)} className="ml-3 underline">dismiss</button>
        </div>
      )}
    </div>
  );
};
