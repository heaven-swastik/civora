export type Decision = {
  agent: string; role: string; action: string; summary: string; evidence_ids: string[];
  uncertainty: string; provider: string; model?: string; latency_ms: number; memory_reads?: number;
};
export type Metrics = {
  incident_count: number; peak_water_depth_m: number; cut_off_residents: number;
  total_delay_min: number; rerouted_residents: number; clinic_open: boolean; flooded_junctions: number;
};
export type Cost = { total_inr: number; basis: string; items: { item: string; quantity: number; unit_rate_inr: number; total_inr: number; reason: string }[] };
export type Experiment = { metrics: Metrics; extreme: Metrics; cost: Cost; tradeoffs: { residual_risk_note: string } };
export type Result = {
  trace: Decision[]; evidence: Record<string, Record<string, unknown>>; reports: Decision[];
  selected: string; tested: Record<string, Experiment>; baseline: Metrics; audit: Decision; recommendation: Decision;
  metrics: { model_calls: number; decisions: number; reports: number };
  budget_check?: { budget_inr: number; estimated_inr: number; remaining_inr: number; within_budget: boolean };
  challenge_prediction?: { road_id: string|null; basis: string } | null;
};
export type Run = {
  id: string; status: string; error?: string;
  request: { weather: Weather; time_of_day: Time; mode: Mode; challenge: boolean; seed?: number; budget_inr?: number };
  events: RunEvent[]; result: Result | null;
  challenge_score?: { injected_road: string; cited: boolean; prediction?: string|null; prediction_match?: boolean|null; note: string };
  review?: { decision: string; note: string };
};
export type RunEvent = { seq: number; kind: string; message: string; data: Record<string, unknown> };
export type Weather = "clear" | "light_rain" | "monsoon" | "extreme_storm";
export type Time = "morning" | "midday" | "evening" | "night";
export type Mode = "live" | "demo";
export type Runtime = { reachable: boolean; installed: boolean; model: string };
export async function api<T>(path: string, body?: unknown): Promise<T> {
  let response:Response;
  try {
    response = await fetch("/api/v1" + path, body === undefined ? {} : {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
    });
  } catch {
    throw new Error("The city service is offline. Reconnecting automatically.");
  }
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(typeof payload.detail === "string" ? payload.detail : "Request failed (" + response.status + ")");
  }
  return response.json() as Promise<T>;
}
export const pretty = (s: string) => s.replaceAll("_", " ").toLowerCase().replace(/^./, c => c.toUpperCase());
export const money = (n: number) => "₹" + n.toLocaleString("en-IN");
