import { create } from "zustand";
import { api } from "../api/client";
import type {
  ApprovalDecision,
  ArchivedIncident,
  AuditEntry,
  CityPOI,
  CityResponse,
  CompareResponse,
  FacilitiesResponse,
  FaultType,
  HealthResponse,
  InvestigateResponse,
  PlannerAdviceResponse,
  PlannerMemoryResponse,
  ProblemReport,
  RoleProfile,
  SimEvent,
  SimFrame,
  SimulateResponse,
  StressPack,
  TimeSlot,
  UtilityReport,
  WeatherMode,
} from "../types/contract";

export type EditTool = "none" | "add_clinic" | "add_tower";
export type DrawerTab = "qa" | "incidents" | "planner" | "ai" | "infra";

interface SelectedAgent {
  idx: number;
  agentId: string;
  role: string;
  state: number;
  events: SimEvent[];
  loading: boolean;
}

interface CityStore {
  booted: boolean;
  busy: boolean;
  busyLabel: string;
  error: string | null;
  health: HealthResponse | null;
  city: CityResponse | null;
  roles: RoleProfile[];
  stressPacks: StressPack[];

  activeVersionId: string;
  timeSlot: TimeSlot;
  weatherMode: WeatherMode;
  rolePackId: string;
  satelliteOn: boolean;
  bottlenecksOn: boolean;
  editTool: EditTool;
  drawerTab: DrawerTab;

  simResult: SimulateResponse | null;
  baselineRunId: string | null;
  heatmap: GeoJSON.FeatureCollection | null;
  bottlenecks: GeoJSON.FeatureCollection | null;
  frames: SimFrame[];
  roleLegend: Array<{ role_id: string; label: string; color_hex: string }>;
  problems: ProblemReport[];
  facilities: FacilitiesResponse | null;
  utilityReport: UtilityReport | null;

  investigation: InvestigateResponse | null;
  comparison: CompareResponse | null;
  selectedAgent: SelectedAgent | null;
  auditEntries: AuditEntry[];
  auditOpen: boolean;

  incidents: ArchivedIncident[];
  activeIncident: ArchivedIncident | null;
  flyTarget: { lon: number; lat: number; zoom?: number; ts: number } | null;
  plannerMemory: PlannerMemoryResponse | null;
  plannerAdvice: PlannerAdviceResponse | null;

  setTimeSlot: (t: TimeSlot) => void;
  setWeatherMode: (w: WeatherMode) => void;
  setRolePackId: (p: string) => void;
  setActiveVersionId: (v: string) => void;
  toggleSatellite: () => void;
  toggleBottlenecks: () => void;
  setEditTool: (t: EditTool) => void;
  setDrawerTab: (t: DrawerTab) => void;
  setAuditOpen: (open: boolean) => void;
  clearSelectedAgent: () => void;
  clearError: () => void;

  bootstrap: () => Promise<void>;
  runSimulation: (asCompareTarget?: boolean, overrideVersionId?: string) => Promise<void>;
  inspectAgent: (idx: number, role: string, state: number) => Promise<void>;
  placeSandboxPOI: (lon: number, lat: number) => Promise<void>;
  investigateProblem: (problemId: string, note?: string) => Promise<void>;
  submitApproval: (interventionId: string, decision: ApprovalDecision, rationale: string) => Promise<void>;
  openAudit: () => Promise<void>;
  refreshIncidentsAndMemory: () => Promise<void>;
  triggerJudgeFault: (faultType: FaultType, lon?: number, lat?: number) => Promise<void>;
  runFastForward7Days: () => Promise<void>;
  replayIncident: (inc: ArchivedIncident) => Promise<void>;
  askParentPlanner: (incidentId?: string) => Promise<void>;
  clearActiveIncident: () => void;
}

export const useCityStore = create<CityStore>((set, get) => ({
  booted: false,
  busy: false,
  busyLabel: "",
  error: null,
  health: null,
  city: null,
  roles: [],
  stressPacks: [],

  activeVersionId: "v1_baseline",
  timeSlot: "morning_rush",
  weatherMode: "clear",
  rolePackId: "baseline",
  satelliteOn: false,
  bottlenecksOn: false,
  editTool: "none",
  drawerTab: "qa",

  simResult: null,
  baselineRunId: null,
  heatmap: null,
  bottlenecks: null,
  frames: [],
  roleLegend: [],
  problems: [],
  facilities: null,
  utilityReport: null,

  investigation: null,
  comparison: null,
  selectedAgent: null,
  auditEntries: [],
  auditOpen: false,

  incidents: [],
  activeIncident: null,
  flyTarget: null,
  plannerMemory: null,
  plannerAdvice: null,

  setTimeSlot: (timeSlot) => set({ timeSlot }),
  setWeatherMode: (weatherMode) => set({ weatherMode }),
  setRolePackId: (rolePackId) => set({ rolePackId }),
  setActiveVersionId: (activeVersionId) => set({ activeVersionId }),
  toggleSatellite: () => set((s) => ({ satelliteOn: !s.satelliteOn })),
  toggleBottlenecks: () => set((s) => ({ bottlenecksOn: !s.bottlenecksOn })),
  setEditTool: (editTool) => set({ editTool }),
  setDrawerTab: (drawerTab) => set({ drawerTab }),
  setAuditOpen: (auditOpen) => set({ auditOpen }),
  clearSelectedAgent: () => set({ selectedAgent: null }),
  clearError: () => set({ error: null }),

  bootstrap: async () => {
    set({ busy: true, busyLabel: "Connecting to Behala OSM backend..." });
    try {
      const [health, city, rolesRes] = await Promise.all([api.health(), api.city(), api.roles()]);
      set({
        health,
        city,
        roles: rolesRes.roles,
        stressPacks: rolesRes.stress_packs,
        booted: true,
        error: null,
      });
      await get().runSimulation(false);
      await get().refreshIncidentsAndMemory();
    } catch (e: any) {
      set({ error: `Cannot reach backend at http://127.0.0.1:8000 — ${e.message}`, busy: false });
    }
  },

  runSimulation: async (asCompareTarget = false, overrideVersionId?: string) => {
    const s = get();
    const vid = overrideVersionId || s.activeVersionId;
    set({ busy: true, busyLabel: "Running deterministic Behala stress test...", error: null });
    try {
      const sim = await api.simulate(vid, {
        seed: 42,
        num_days: 3,
        time_slot: s.timeSlot,
        weather_mode: s.weatherMode,
        role_pack_id: s.rolePackId,
      });
      const [heatmap, bn, fr, problems, facilities, utilityReport] = await Promise.all([
        api.heatmap(sim.run_id),
        api.bottlenecks(sim.run_id),
        api.frames(sim.run_id, 1, 10),
        api.problems(sim.run_id),
        api.facilities(sim.run_id),
        api.utilityReport(sim.run_id),
      ]);

      let comparison: CompareResponse | null = null;
      const baseId = asCompareTarget ? s.baselineRunId : sim.run_id;
      if (asCompareTarget && s.baselineRunId && s.baselineRunId !== sim.run_id) {
        comparison = await api.compare(s.baselineRunId, sim.run_id);
      }
      set({
        activeVersionId: vid,
        simResult: sim,
        baselineRunId: baseId,
        heatmap,
        bottlenecks: bn.geojson,
        frames: fr.frames,
        roleLegend: fr.role_legend,
        problems,
        facilities,
        utilityReport,
        comparison,
        investigation: asCompareTarget ? s.investigation : null,
        busy: false,
        busyLabel: "",
      });
    } catch (e: any) {
      set({ error: e.message, busy: false, busyLabel: "" });
    }
  },

  inspectAgent: async (idx, role, state) => {
    const sim = get().simResult;
    if (!sim) return;
    const agentId = `AGT_${String(idx).padStart(4, "0")}`;
    set({ selectedAgent: { idx, agentId, role, state, events: [], loading: true } });
    try {
      const events = await api.events(sim.run_id, agentId);
      set({ selectedAgent: { idx, agentId, role, state, events, loading: false } });
    } catch {
      set({ selectedAgent: { idx, agentId, role, state, events: [], loading: false } });
    }
  },

  placeSandboxPOI: async (lon, lat) => {
    const s = get();
    if (s.editTool === "none") return;
    const isClinic = s.editTool === "add_clinic";
    const id = `${isClinic ? "FAC_SANDBOX" : "RES_TOWER"}_${Date.now().toString().slice(-4)}`;
    const newPoi: CityPOI = isClinic
      ? {
          id,
          name: `Custom 24x7 Clinic (${lat.toFixed(4)})`,
          semantic_type: "clinic",
          lon,
          lat,
          capacity_per_hr: 20,
          is_24x7: true,
          provenance: "SCENARIO_PARAM",
        }
      : {
          id,
          name: `Proposed 200-Flat Tower (${lat.toFixed(4)})`,
          semantic_type: "residential",
          lon,
          lat,
          population_slots: 180,
          is_24x7: false,
          provenance: "SCENARIO_PARAM",
        };
    set({ busy: true, busyLabel: `Creating sandbox version with ${isClinic ? "new 24x7 clinic" : "new tower"}...`, editTool: "none" });
    try {
      const ver = await api.createVersion(s.activeVersionId, {
        version_tag: isClinic ? `v+Clinic (${id.slice(-4)})` : `v+Tower (${id.slice(-4)})`,
        description: `User clicked 3D map to place ${newPoi.name}`,
        add_pois: [newPoi],
      });
      const refreshedCity = await api.city();
      set({ city: refreshedCity });
      await get().runSimulation(true, ver.version_id);
      set({ drawerTab: "qa" });
    } catch (e: any) {
      set({ error: e.message, busy: false });
    }
  },

  investigateProblem: async (problemId, note = "") => {
    const sim = get().simResult;
    if (!sim) return;
    set({ busy: true, busyLabel: "Running 6-node cyclic LangGraph AI team...", drawerTab: "ai" });
    try {
      const investigation = await api.investigate(sim.run_id, problemId, note);
      set({ investigation, busy: false, busyLabel: "" });
    } catch (e: any) {
      set({ error: e.message, busy: false, busyLabel: "" });
    }
  },

  submitApproval: async (interventionId, decision, rationale) => {
    const s = get();
    if (!s.investigation) return;
    set({ busy: true, busyLabel: `Submitting human decision: ${decision}...` });
    try {
      const res = await api.approve({
        thread_id: s.investigation.thread_id,
        intervention_id: interventionId,
        decision,
        reviewer: "Urban Planner",
        rationale,
      });
      if (decision === "CHALLENGE_AND_REINVESTIGATE") {
        set({
          busy: false,
          busyLabel: "",
          drawerTab: "ai",
        });
        await get().openAudit();
        return;
      }
      if (res.new_version_id) {
        const refreshedCity = await api.city();
        set({ city: refreshedCity });
        await get().runSimulation(true, res.new_version_id);
        set({ drawerTab: "qa" });
      } else {
        set({ investigation: null, busy: false, busyLabel: "" });
      }
    } catch (e: any) {
      set({ error: e.message, busy: false, busyLabel: "" });
    }
  },

  openAudit: async () => {
    try {
      const auditEntries = await api.audit();
      set({ auditEntries, auditOpen: true });
    } catch (e: any) {
      set({ error: e.message });
    }
  },

  clearActiveIncident: () => set({ activeIncident: null }),

  refreshIncidentsAndMemory: async () => {
    try {
      const [incRes, mem] = await Promise.all([api.incidents(), api.plannerMemory()]);
      set({ incidents: incRes.incidents, plannerMemory: mem });
    } catch {
      // Non-blocking background refresh
    }
  },

  triggerJudgeFault: async (faultType, lon, lat) => {
    const s = get();
    set({
      busy: true,
      busyLabel: `Injecting ${faultType.replace("_", " ")} on real Behala 3D map...`,
      error: null,
    });
    try {
      const res = await api.injectFault({ fault_type: faultType, version_id: s.activeVersionId, lon, lat });
      const [heatmap, bn, fr, problems, facilities, utilityReport, refreshedCity, incRes, mem] = await Promise.all([
        api.heatmap(res.run_id),
        api.bottlenecks(res.run_id),
        api.frames(res.run_id, 1, 10),
        api.problems(res.run_id),
        api.facilities(res.run_id),
        api.utilityReport(res.run_id),
        api.city(),
        api.incidents(),
        api.plannerMemory(),
      ]);
      const inc = res.incident;
      const nextTime: TimeSlot =
        faultType === "hospital_disconnect" ? "night" : faultType === "drainage_flood" || faultType === "traffic_gridlock" || faultType === "architect_surge" ? "evening_peak" : s.timeSlot;
      const nextWeather: WeatherMode =
        faultType === "drainage_flood" || faultType === "hospital_disconnect" || faultType === "architect_surge" ? "monsoon_rain" : "clear";
      set({
        city: refreshedCity,
        activeVersionId: res.version_id,
        timeSlot: nextTime,
        weatherMode: nextWeather,
        bottlenecksOn: true,
        heatmap,
        bottlenecks: bn.geojson,
        frames: fr.frames,
        roleLegend: fr.role_legend,
        problems,
        facilities,
        utilityReport,
        simResult: {
          run_id: res.run_id,
          version_id: res.version_id,
          runtime_ms: 0,
          qa_status: res.qa_status as any,
          summary_metrics: res.summary_metrics,
          problem_count: problems.length,
          conditions: {},
        },
        incidents: incRes.incidents,
        activeIncident: inc,
        plannerMemory: mem,
        flyTarget: { lon: inc.lon, lat: inc.lat, zoom: 15.6, ts: Date.now() },
        drawerTab: "incidents",
        busy: false,
        busyLabel: "",
      });
    } catch (e: any) {
      set({ error: e.message, busy: false, busyLabel: "" });
    }
  },

  runFastForward7Days: async () => {
    const s = get();
    set({
      busy: true,
      busyLabel: "Fast-forwarding 7 realistic days in Behala (morning→night + weather shocks)...",
      error: null,
    });
    try {
      await api.fastForward(s.activeVersionId, 7);
      const [incRes, mem] = await Promise.all([api.incidents(), api.plannerMemory()]);
      const first = incRes.incidents[0] || null;
      set({
        incidents: incRes.incidents,
        activeIncident: first,
        plannerMemory: mem,
        flyTarget: first ? { lon: first.lon, lat: first.lat, zoom: 15.2, ts: Date.now() } : null,
        drawerTab: "incidents",
        busy: false,
        busyLabel: "",
      });
    } catch (e: any) {
      set({ error: e.message, busy: false, busyLabel: "" });
    }
  },

  replayIncident: async (inc) => {
    set({
      activeIncident: inc,
      bottlenecksOn: true,
      flyTarget: { lon: inc.lon, lat: inc.lat, zoom: 15.7, ts: Date.now() },
      timeSlot: inc.event_type === "HOSPITAL_DISCONNECT" ? "night" : "evening_peak",
      weatherMode: inc.event_type === "DRAINAGE_FLOOD" || inc.event_type === "HOSPITAL_DISCONNECT" ? "monsoon_rain" : "clear",
    });
    if (inc.run_id) {
      try {
        const [heatmap, bn, fr, problems] = await Promise.all([
          api.heatmap(inc.run_id),
          api.bottlenecks(inc.run_id),
          api.frames(inc.run_id, 1, 10),
          api.problems(inc.run_id),
        ]);
        set({ heatmap, bottlenecks: bn.geojson, frames: fr.frames, roleLegend: fr.role_legend, problems });
      } catch {
        // Keep current map layers if archived run was pruned
      }
    }
  },

  askParentPlanner: async (incidentId) => {
    const s = get();
    const targetInc = incidentId
      ? s.incidents.find((x) => x.id === incidentId)
      : s.activeIncident;
    set({
      busy: true,
      busyLabel: "Parent Urban Planner consulting memory & designing solution...",
      drawerTab: "planner",
    });
    try {
      const [advice, mem] = await Promise.all([
        api.plannerAdvise({
          incident_id: targetInc?.id,
          problem_summary: targetInc?.cause_summary || "Improve Behala drainage, traffic & 24x7 healthcare resilience.",
          domain: targetInc?.event_type?.toLowerCase() || "healthcare_access",
          run_id: targetInc?.run_id || s.simResult?.run_id,
        }),
        api.plannerMemory(),
      ]);
      set({ plannerAdvice: advice, plannerMemory: mem, busy: false, busyLabel: "" });
    } catch (e: any) {
      set({ error: e.message, busy: false, busyLabel: "" });
    }
  },
}));
