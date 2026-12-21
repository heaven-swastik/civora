import type {
  ApprovalDecision,
  ApprovalResponse,
  ArchivedIncident,
  AuditEntry,
  CityPatch,
  CityResponse,
  CompareResponse,
  FacilitiesResponse,
  FaultType,
  FramesResponse,
  HealthResponse,
  InvestigateResponse,
  PlannerAdviceResponse,
  PlannerMemoryResponse,
  ProblemReport,
  RolesResponse,
  SimEvent,
  SimulateResponse,
  TimeSlot,
  UtilityReport,
  WeatherMode,
} from "../types/contract";

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string) || "http://127.0.0.1:8000/api/v1";

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    ...init,
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => res.statusText);
    throw new Error(`API ${res.status}: ${txt}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => req<HealthResponse>("/health"),
  city: () => req<CityResponse>("/city"),
  roles: () => req<RolesResponse>("/roles"),
  createVersion: (parent_version_id: string, patch: CityPatch) =>
    req<{ version_id: string; version_tag: string; config_hash: string }>("/versions", {
      method: "POST",
      body: JSON.stringify({ parent_version_id, patch }),
    }),
  simulate: (
    versionId: string,
    body: { seed: number; num_days: number; time_slot: TimeSlot; weather_mode: WeatherMode; role_pack_id: string }
  ) =>
    req<SimulateResponse>(`/versions/${versionId}/simulate`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  frames: (runId: string, day = 1, stepMin = 10) =>
    req<FramesResponse>(`/runs/${runId}/frames?day=${day}&step_min=${stepMin}`),
  heatmap: (runId: string) => req<GeoJSON.FeatureCollection>(`/runs/${runId}/heatmap`),
  problems: (runId: string) => req<ProblemReport[]>(`/runs/${runId}/problems`),
  events: (runId: string, agentId?: string, failed?: boolean) => {
    const qs = new URLSearchParams({ limit: "50" });
    if (agentId) qs.set("agent_id", agentId);
    if (failed !== undefined) qs.set("failed", String(failed));
    return req<SimEvent[]>(`/runs/${runId}/events?${qs.toString()}`);
  },
  bottlenecks: (runId: string) =>
    req<{ count: number; bottlenecks: any[]; geojson: GeoJSON.FeatureCollection }>(`/runs/${runId}/bottlenecks`),
  facilities: (runId: string) => req<FacilitiesResponse>(`/runs/${runId}/facilities`),
  utilityReport: (runId: string) => req<UtilityReport>(`/runs/${runId}/utility-report`),
  investigate: (runId: string, problem_id: string, human_note = "") =>
    req<InvestigateResponse>(`/runs/${runId}/investigate`, {
      method: "POST",
      body: JSON.stringify({ problem_id, human_note }),
    }),
  approve: (body: {
    thread_id: string;
    intervention_id: string;
    decision: ApprovalDecision;
    human_patch?: CityPatch;
    reviewer?: string;
    rationale?: string;
  }) => req<ApprovalResponse>("/approvals", { method: "POST", body: JSON.stringify(body) }),
  compare: (baseline_run_id: string, target_run_id: string) =>
    req<CompareResponse>(`/compare?baseline_run_id=${baseline_run_id}&target_run_id=${target_run_id}`),
  audit: () => req<AuditEntry[]>("/audit?limit=50"),
  incidents: () => req<{ count: number; incidents: ArchivedIncident[] }>("/incidents"),
  injectFault: (body: { fault_type: FaultType; version_id: string; lon?: number; lat?: number }) =>
    req<{ incident: ArchivedIncident; run_id: string; version_id: string; qa_status: string; summary_metrics: Record<string, any> }>(
      "/incidents/inject",
      { method: "POST", body: JSON.stringify(body) }
    ),
  fastForward: (version_id: string, days = 7) =>
    req<{ days_simulated: number; incidents_logged: number; latest_run_id: string | null; incidents: ArchivedIncident[] }>(
      "/incidents/fast-forward",
      { method: "POST", body: JSON.stringify({ version_id, days }) }
    ),
  plannerMemory: () => req<PlannerMemoryResponse>("/planner/memory"),
  plannerAdvise: (body: { incident_id?: string; problem_summary?: string; domain?: string; run_id?: string }) =>
    req<PlannerAdviceResponse>("/planner/advise", { method: "POST", body: JSON.stringify(body) }),
  recordLesson: (body: {
    domain: string;
    title: string;
    problem_pattern: string;
    intervention_type: string;
    verdict: "EFFECTIVE" | "LOW_IMPACT" | "REGRESSION";
    lesson_text: string;
  }) => req<{ lesson_id: number; status: string }>("/planner/record-lesson", { method: "POST", body: JSON.stringify(body) }),
  residentThink: (body: {
    name: string; role: string; age: number; household: string; location: string;
    activity: string; time_slot: TimeSlot; weather_mode: WeatherMode; problem_context?: string; clinic_24x7_fixed?: boolean;
  }) =>
    req<{ thought: string; provider: string; agent: string }>("/residents/think", {
      method: "POST",
      body: JSON.stringify(body),
    }),
};
