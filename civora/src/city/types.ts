export type WeatherKey = "clear" | "light_rain" | "monsoon" | "extreme_storm";
export type TimeKey = "morning" | "midday" | "evening" | "night";
export type CameraPreset = "masterplan" | "street" | "incident" | "drain" | "clinic_lane" | "party_blvd";
export type WorkflowStage = "CRASH_TEST" | "INVESTIGATING" | "HUMAN_GATE" | "COUNTERFACTUAL";

export interface MPBuilding {
  id: string;
  name: string;
  kind: string;
  x: number;
  z: number;
  w: number;
  d: number;
  floors: number;
  floor_h: number;
  color: string;
  accent: string;
  occupancy: number;
  open_hour?: number;
  close_hour?: number;
  is_24x7?: boolean;
  style: string;
}

export interface MPNode {
  id: string;
  x: number;
  z: number;
  label: string;
  drain_cell_id?: string;
}

export interface MPRoad {
  id: string;
  from: string;
  to: string;
  name: string;
  width_m: number;
  kind: string;
  ped_allowed: boolean;
  amb_allowed: boolean;
  drain_cell_id?: string;
  flaw_note?: string;
  water_depth_m?: number;
  blocked_manual?: boolean;
  flooded_ped?: boolean;
  flooded_veh?: boolean;
  ambulance_width_fail?: boolean;
  status?: "CLEAR" | "FLOODED" | "BLOCKED" | "NARROW_BOTTLENECK";
}

export interface MPDrainCell {
  id: string;
  name: string;
  x: number;
  z: number;
  area_m2: number;
  elevation_m: number;
  storage_area_m2: number;
  outflow_m3_per_min: number;
  infiltration_mm_hr: number;
  ped_threshold_m: number;
  veh_threshold_m: number;
  radius_m: number;
  water_depth_m: number;
  peak_60m_depth_m?: number;
  volume_m3: number;
  status: "DRY" | "DAMP" | "FLOODED_PED" | "FLOODED_SEVERE";
  mass_residual_m3?: number;
}

export interface WaterTimelineSnap {
  minute: number;
  cells: Record<string, number>;
  flooded_junctions: number;
  disrupted_residents: number;
}

export interface MPResident {
  id: string;
  name: string;
  age: number;
  role: string;
  household: string;
  house_no?: string;
  building_id?: string;
  job?: string;
  lifestyle?: string;
  decision_priority?: string;
  risk_tolerance?: "LOW" | "MEDIUM" | "HIGH" | string;
  daily_routine?: string;
  report_threshold?: string;
  thinking_profile?: string;
  mobility: string;
  walk_speed_mps: number;
  color: string;
  coat: string;
  height: number;
  mode: "pedestrian" | "ambulance";
  origin: string;
  destination: string;
  destination_label?: string;
  status: "AT_HOME" | "CLEAR" | "REROUTED" | "CUT_OFF";
  travel_min: number;
  delay_min: number;
  clinic_rerouted: boolean;
  normal_path: Array<[number, number]>;
  active_path: Array<[number, number]>;
  blocked_path: Array<[number, number]>;
}

export interface MPIncident {
  id: string;
  timestamp: string;
  type: string;
  severity: "CRITICAL" | "HIGH" | "MEDIUM";
  resident_id: string;
  resident_name: string;
  resident_role: string;
  destination_label: string;
  node_id: string;
  x: number;
  z: number;
  water_depth_m: number;
  threshold_m: number;
  delay_min: number;
  blocked_path: Array<[number, number]>;
  detour_path: Array<[number, number]>;
  headline: string;
}

export interface MasterplanData {
  masterplan_id: string;
  title: string;
  subtitle: string;
  buildings: MPBuilding[];
  plaza: { id: string; name: string; x: number; z: number; w: number; d: number };
  nodes: MPNode[];
  roads: MPRoad[];
  drain_cells: MPDrainCell[];
  residents: MPResident[];
  design_presets: Record<string, { id: string; label: string; description: string }>;
}

export interface SimMetrics {
  incident_count: number;
  peak_water_depth_m: number;
  flooded_junctions: number;
  rerouted_residents: number;
  cut_off_residents: number;
  total_delay_min: number;
  clinic_open: boolean;
  road_005_width_m: number;
  road_005_amb_ok: boolean;
}

export interface TradeOffMeta {
  capex_tier: string;
  recurring_opex: string;
  plaza_loss_pct: number;
  land_acquisition_m2: number;
  disruption: string;
  residual_risk_note: string;
}

export interface ParentHub {
  node_id: string;
  label: string;
  x: number;
  z: number;
}

export interface CitizenReport {
  report_id: string;
  event_id: string;
  resident_id: string;
  resident_name: string;
  resident_role: string;
  age: number;
  severity: "CRITICAL" | "HIGH" | "MEDIUM" | string;
  node_id: string;
  x: number;
  z: number;
  issue_tag: string;
  message: string;
  delay_min: number;
  destination_label?: string;
  type?: string;
}

export interface MunicipalityDialogueTurn {
  speaker: string;
  speaker_role: string;
  tone: "alert" | "analysis" | "intercept" | "proposal" | string;
  text: string;
  cited_event_ids: string[];
  target_coords?: { x: number; z: number };
}

export interface WorkOrderTarget {
  id: string;
  target_id: string;
  x: number;
  z: number;
  action: string;
}

export interface CitizenConfirmation {
  resident_id: string;
  resident_name: string;
  resident_role: string;
  x: number;
  z: number;
  before_status: string;
  after_status: string;
  status: "CONFIRMED" | "STILL_AFFECTED" | string;
  saved_min: number;
  confirmation_line: string;
}

export interface SimSnapshot {
  design_id: string;
  design_label: string;
  design_description: string;
  tradeoffs: TradeOffMeta;
  preset_visuals: {
    clinic_24x7: boolean;
    clinic_hours: string;
    clinic_open: boolean;
    boardwalk_enabled: boolean;
    retention_park: boolean;
    elevated_corridor: boolean;
    road_005_width_m: number;
  };
  weather: WeatherKey;
  rain_mm_hr: number;
  eval_minute: number;
  time_of_day: TimeKey;
  sim_clock: string;
  blocked_road_ids: string[];
  metrics: SimMetrics;
  drain_cells: MPDrainCell[];
  water_timeline: WaterTimelineSnap[];
  roads: MPRoad[];
  residents: MPResident[];
  incidents: MPIncident[];
  parent_hub?: ParentHub;
  citizen_reports?: CitizenReport[];
  provenance_note: string;
}

export interface AgentTraceStep {
  node: string;
  label: string;
  status: "DONE" | "INTERCEPTED" | "PENDING";
  camera_target: { x: number; z: number; zoom: string };
  cited_event_ids: string[];
  retrieved_lesson_ids: string[];
  summary: string;
  detail_bullets: string[];
  timestamp_ms: number;
}

export interface ProposalOption {
  option_id: string;
  label: string;
  description: string;
  intervention_patch: Record<string, any>;
  critic_status: "PASS" | "FLAGGED" | "REVISE" | string;
  critic_notes: string[];
  metrics_88: SimMetrics;
  metrics_128: SimMetrics;
  tradeoffs: TradeOffMeta;
}

export interface InvestigatePayload {
  thread_id: string;
  run_id: string;
  status: string;
  llm_provider_used: string;
  fallback_used: boolean;
  fallback_reason?: string | null;
  parent_hub?: ParentHub;
  citizen_reports?: CitizenReport[];
  municipality_dialogue?: MunicipalityDialogueTurn[];
  baseline_sim?: SimSnapshot;
  agent_trace: AgentTraceStep[];
  diagnosis: {
    root_causes: string[];
    cited_event_ids: string[];
    uncertainty_notes: string[];
  };
  equity_findings: string[];
  proposals: ProposalOption[];
  critic_summary: string;
  revision_rounds: number;
  revision_history: string[];
  retrieved_lessons: Array<{ id: number; title: string; source: string; verdict: string; lesson_text: string }>;
}

export interface ApprovePayload {
  thread_id: string;
  status: string;
  approved_option_id: string;
  approved_option: ProposalOption;
  parent_hub?: ParentHub;
  work_order_targets?: WorkOrderTarget[];
  citizen_confirmations?: CitizenConfirmation[];
  baseline_sim: SimSnapshot;
  approved_sim: SimSnapshot;
  extreme_storm_sim: SimSnapshot;
  deltas: {
    incidents: number;
    peak_water_depth_m: number;
    total_delay_min: number;
    cut_off_residents: number;
    road_005_width_m: number;
  };
  saved_lesson_id: number;
  audit_id: number;
}
