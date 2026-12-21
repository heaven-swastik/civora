export type TimeSlot = "morning_rush" | "midday" | "evening_peak" | "night";
export type WeatherMode = "clear" | "heatwave" | "monsoon_rain";
export type ProvenanceTag = "OBSERVED_GIS" | "SYNTHETIC_ASSUMPTION" | "SCENARIO_PARAM" | "SIMULATED_OUTCOME";
export type SemanticType = "residential" | "clinic" | "hospital" | "school" | "workplace" | "market" | "park";
export type QAStatus = "PASS" | "WARN" | "FAIL";
export type SeverityBand = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
export type CriticStatus = "PASS" | "REVISE" | "FLAGGED";
export type ApprovalDecision = "APPROVE" | "EDIT_AND_APPROVE" | "REJECT" | "CHALLENGE_AND_REINVESTIGATE";

export interface HealthResponse {
  status: string;
  db_ok: boolean;
  llm_provider: string;
  fallback_mode: boolean;
  version: string;
}

export interface CityPOI {
  id: string;
  name: string;
  semantic_type: SemanticType;
  lon: number;
  lat: number;
  capacity_per_hr?: number | null;
  population_slots?: number | null;
  is_24x7: boolean;
  open_hour?: number;
  close_hour?: number;
  provenance: ProvenanceTag;
}

export interface VersionSummary {
  version_id: string;
  parent_version_id: string | null;
  version_tag: string;
  description: string;
  config_hash: string;
  is_baseline: boolean;
  created_at: string;
}

export interface CityResponse {
  city_name: string;
  center: { lon: number; lat: number };
  bounds: { min_lon: number; max_lon: number; min_lat: number; max_lat: number };
  roads_geojson: GeoJSON.FeatureCollection;
  pois: CityPOI[];
  versions: VersionSummary[];
}

export interface RoleProfile {
  role_id: string;
  label: string;
  color_hex: string;
  walk_speed_mps: number;
  max_walk_dist_m: number;
  max_acceptable_health_min: number;
  daily_budget_inr: number;
  priority_tier: "vulnerable" | "standard";
  activity_weights: Record<string, number>;
}

export interface StressPack {
  pack_id: string;
  label: string;
  description: string;
  role_mix: Record<string, number>;
  extra_residents?: number;
  health_cap_override_min?: number | null;
  target_poi_id?: string | null;
}

export interface RolesResponse {
  roles: RoleProfile[];
  stress_packs: StressPack[];
}

export interface CityPatch {
  version_tag: string;
  description?: string;
  add_pois?: CityPOI[];
  update_pois?: Array<{
    id: string;
    lon?: number;
    lat?: number;
    capacity_per_hr?: number;
    is_24x7?: boolean;
    population_slots?: number;
  }>;
  add_links?: Array<{
    from_lon: number;
    from_lat: number;
    to_lon: number;
    to_lat: number;
    link_type: "footpath" | "road";
  }>;
  role_swaps?: Array<{
    agent_ids?: string[];
    share_pct?: number;
    from_role?: string;
    to_role: string;
  }>;
}

export interface SimFrame {
  sim_minute: number;
  agents: Array<[number, number, number, number, number]>; // [idx, lon, lat, state, role_idx]
}

export interface FramesResponse {
  sim_day: number;
  step_min: number;
  role_legend: Array<{ role_id: string; label: string; color_hex: string }>;
  frames: SimFrame[];
}

export interface SimEvent {
  id: number;
  run_id: string;
  agent_id: string;
  role_id: string;
  sim_day: number;
  depart_min: number;
  activity: string;
  dest_poi_id: string | null;
  mode: string;
  travel_min: number;
  wait_min: number;
  cost_inr: number;
  route_len_m: number;
  euclidean_m: number;
  failed: boolean;
  reason: string;
}

export interface SimulateResponse {
  run_id: string;
  version_id: string;
  runtime_ms: number;
  qa_status: QAStatus;
  summary_metrics: Record<string, any>;
  problem_count: number;
  conditions: Record<string, any>;
}

export interface ProblemReport {
  problem_id: string;
  title: string;
  severity_score: number;
  severity_band: SeverityBand;
  confidence_band: "LOW" | "MEDIUM" | "HIGH";
  center_lon: number;
  center_lat: number;
  affected_agents: number;
  linked_event_ids: string[];
  metrics: Record<string, string | number>;
  provenance: Record<ProvenanceTag, string[]>;
}

export interface DiagnosisReport {
  problem_id: string;
  root_causes: string[];
  cited_event_ids: string[];
  uncertainty_notes: string[];
}

export interface InterventionProposal {
  intervention_id: string;
  type: string;
  title: string;
  rationale: string;
  patch_spec: Record<string, any>;
  critic_status: CriticStatus;
  critic_notes: string[];
}

export interface InvestigateResponse {
  thread_id: string;
  diagnosis: DiagnosisReport;
  equity_findings: string[];
  proposals: InterventionProposal[];
  critic_summary: string;
  revision_rounds: number;
  revision_history: string[];
  fallback_used: boolean;
  llm_provider_used: string;
  status: string;
}

export interface ApprovalResponse {
  approval_id: string;
  decision: ApprovalDecision;
  new_version_id?: string | null;
  audit_id: number;
  graph_status: string;
}

export interface CompareResponse {
  baseline_run_id: string;
  target_run_id: string;
  same_cohort_and_seed: boolean;
  warnings: string[];
  qa_status_change: { baseline: string; target: string };
  deltas: Record<string, { baseline: number; target: number; delta: number; verdict: string }>;
  equity_comparison: Record<string, number>;
  unintended_regressions: Array<{ type: string; severity: string; message: string }>;
}

export interface FacilitiesResponse {
  clinics: Record<string, {
    id: string; name: string; is_24x7: boolean; is_open: boolean;
    capacity_per_hr: number; peak_arrivals_per_hr: number;
    utilization: number; est_wait_min: number;
    overloaded: boolean; critical_overload: boolean; empty_shell_risk?: boolean;
  }>;
  schools: Record<string, {
    id: string; name: string; peak_students: number;
    effective_capacity: number; utilization: number; overloaded: boolean;
  }>;
}

export interface UtilityReport {
  standard_basis: string;
  scale_factor_note: string;
  total_synthetic_agents: number;
  baseline_slots_total: number;
  extra_surge_residents: number;
  total_est_water_kld: number;
  overloaded_residential_blocks: Array<{
    poi_id: string; name: string; synthetic_agents: number;
    designed_slots: number; density_ratio: number; est_water_demand_kld: number;
  }>;
}

export interface AuditEntry {
  id: number;
  thread_id: string | null;
  city_id: string | null;
  actor: string;
  action: string;
  intervention_id: string | null;
  rationale: string;
  created_at: string;
}

export type FaultType = "drainage_flood" | "traffic_gridlock" | "hospital_disconnect" | "architect_surge";

export interface ArchivedIncident {
  id: string;
  sim_day: number;
  sim_time_label: string;
  event_type: string;
  severity: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | string;
  title: string;
  reporter_name: string;
  reporter_role: string;
  area_label: string;
  lon: number;
  lat: number;
  affected_count: number;
  cause_summary: string;
  evidence: Record<string, any>;
  zone_geojson: GeoJSON.FeatureCollection;
  run_id: string | null;
  status: string;
  created_at: string;
}

export interface PlannerLesson {
  id: number;
  domain: string;
  source: "DESIGN_GUIDELINE" | "SIMULATED_LESSON" | "HUMAN_FEEDBACK" | string;
  title: string;
  problem_pattern: string;
  intervention_type: string;
  measured_delta: Record<string, any>;
  verdict: string;
  lesson_text: string;
  created_at: string;
}

export interface PlannerMemoryResponse {
  total_lessons: number;
  guidelines_count: number;
  simulated_lessons_count: number;
  human_feedback_count: number;
  lessons: PlannerLesson[];
}

export interface PlannerAdviceResponse {
  provider: string;
  fallback_used: boolean;
  memory_retrieved_count: number;
  cited_lessons: PlannerLesson[];
  plan_title: string;
  priority_actions: Array<{
    action: string;
    why_it_beats_alternatives: string;
    cost_tier: string;
    cited_lesson: string;
  }>;
  warnings: string[];
}
