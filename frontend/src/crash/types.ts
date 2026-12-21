export type WeatherKey = "clear" | "light_rain" | "monsoon" | "extreme_storm";
export type TimeKey = "morning" | "midday" | "evening" | "night";
export type CameraPreset = "masterplan" | "street" | "incident";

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
  volume_m3: number;
  status: "DRY" | "DAMP" | "FLOODED_PED" | "FLOODED_SEVERE";
}

export interface MPResident {
  id: string;
  name: string;
  age: number;
  role: string;
  household: string;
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

export interface SimSnapshot {
  design_id: "design_a" | "design_b";
  design_label: string;
  design_description: string;
  preset_visuals: {
    clinic_24x7: boolean;
    retention_park: boolean;
    elevated_corridor: boolean;
  };
  weather: WeatherKey;
  rain_mm_hr: number;
  time_of_day: TimeKey;
  sim_clock: string;
  blocked_road_ids: string[];
  metrics: {
    incident_count: number;
    peak_water_depth_m: number;
    flooded_junctions: number;
    rerouted_residents: number;
    cut_off_residents: number;
    total_delay_min: number;
    clinic_open: boolean;
  };
  drain_cells: MPDrainCell[];
  roads: MPRoad[];
  residents: MPResident[];
  incidents: MPIncident[];
  provenance_note: string;
}

export interface CompareData {
  weather: string;
  time_of_day: string;
  design_a: SimSnapshot["metrics"];
  design_b: SimSnapshot["metrics"];
  deltas: {
    incidents: number;
    peak_water_depth_m: number;
    rerouted_residents: number;
    cut_off_residents: number;
    total_delay_min: number;
  };
  summary_a: string;
  summary_b: string;
}
