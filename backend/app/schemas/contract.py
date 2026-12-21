"""Frozen v2.0 Pydantic contract — matches FRONTEND_DEV_HANDOFF.md 1:1."""
from __future__ import annotations

from typing import Any, Literal
from pydantic import BaseModel, Field

TimeSlot = Literal["morning_rush", "midday", "evening_peak", "night"]
WeatherMode = Literal["clear", "heatwave", "monsoon_rain"]
ProvenanceTag = Literal[
    "OBSERVED_GIS",
    "SYNTHETIC_ASSUMPTION",
    "SCENARIO_PARAM",
    "SIMULATED_OUTCOME",
]
SemanticType = Literal[
    "residential", "clinic", "hospital", "school", "workplace", "market", "park"
]
QAStatus = Literal["PASS", "WARN", "FAIL"]
SeverityBand = Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"]
ConfidenceBand = Literal["LOW", "MEDIUM", "HIGH"]
InterventionType = Literal[
    "ADD_CLINIC",
    "EXPAND_CAP",
    "ENABLE_24X7",
    "ADD_FOOTPATH",
    "MOVE_CLINIC",
    "HOUSING_STRESS",
    "AMBULANCE_CORRIDOR",
    "SCHOOL_STAGGER",
]
CriticStatus = Literal["PASS", "REVISE", "FLAGGED"]
ApprovalDecision = Literal["APPROVE", "EDIT_AND_APPROVE", "REJECT", "CHALLENGE_AND_REINVESTIGATE"]


# ── Core Domain Entities ────────────────────────────────────────────────────

class CityPOI(BaseModel):
    id: str
    name: str
    semantic_type: SemanticType
    lon: float = Field(..., ge=88.20, le=88.45)
    lat: float = Field(..., ge=22.40, le=22.65)
    capacity_per_hr: float | None = Field(default=None, ge=0)
    population_slots: int | None = Field(default=None, ge=0)
    is_24x7: bool = False
    open_hour: float = 10.5
    close_hour: float = 17.5
    provenance: ProvenanceTag = "SYNTHETIC_ASSUMPTION"


class RoleProfile(BaseModel):
    role_id: str
    label: str
    color_hex: str
    walk_speed_mps: float = Field(..., ge=0.4, le=1.8)
    max_walk_dist_m: float = Field(..., ge=200, le=3000)
    max_acceptable_health_min: float = Field(..., ge=10, le=60)
    daily_budget_inr: float = Field(..., ge=10, le=500)
    priority_tier: Literal["vulnerable", "standard"]
    activity_weights: dict[str, float] = Field(default_factory=dict)


class StressPack(BaseModel):
    pack_id: str
    label: str
    description: str
    role_mix: dict[str, float]
    extra_residents: int = 0
    health_cap_override_min: float | None = None
    target_poi_id: str | None = None


class POIUpdate(BaseModel):
    id: str
    lon: float | None = None
    lat: float | None = None
    capacity_per_hr: float | None = Field(default=None, ge=0)
    is_24x7: bool | None = None
    population_slots: int | None = Field(default=None, ge=0)


class LinkAddition(BaseModel):
    from_lon: float
    from_lat: float
    to_lon: float
    to_lat: float
    link_type: Literal["footpath", "road"] = "footpath"


class RoleSwap(BaseModel):
    agent_ids: list[str] | None = None
    share_pct: float | None = Field(default=None, ge=0, le=100)
    from_role: str | None = None
    to_role: str


class CityPatch(BaseModel):
    version_tag: str
    description: str = ""
    add_pois: list[CityPOI] = Field(default_factory=list)
    update_pois: list[POIUpdate] = Field(default_factory=list)
    add_links: list[LinkAddition] = Field(default_factory=list)
    role_swaps: list[RoleSwap] = Field(default_factory=list)


class SimFrame(BaseModel):
    sim_minute: int = Field(..., ge=0, le=1439)
    # Compact tuple: [agent_idx, lon, lat, state_code, role_idx]
    # state_code: 0=home, 1=traveling, 2=activity, 3=queue, 4=failed
    agents: list[list[float | int]]


class SimEvent(BaseModel):
    id: int
    run_id: str
    agent_id: str
    role_id: str
    sim_day: int
    depart_min: int
    activity: str
    dest_poi_id: str | None
    mode: str
    travel_min: float
    wait_min: float
    cost_inr: float
    route_len_m: float
    euclidean_m: float
    failed: bool
    reason: str


class ProblemReport(BaseModel):
    problem_id: str
    title: str
    severity_score: float = Field(..., ge=0, le=100)
    severity_band: SeverityBand
    confidence_band: ConfidenceBand
    center_lon: float
    center_lat: float
    affected_agents: int
    linked_event_ids: list[str]
    metrics: dict[str, float | int | str]
    provenance: dict[ProvenanceTag, list[str]]


class InterventionProposal(BaseModel):
    intervention_id: str
    type: InterventionType
    title: str
    rationale: str
    patch_spec: dict[str, Any]
    critic_status: CriticStatus
    critic_notes: list[str] = Field(default_factory=list)


# ── API Request / Response Envelopes ────────────────────────────────────────

class HealthResponse(BaseModel):
    status: str
    db_ok: bool
    llm_provider: str
    fallback_mode: bool
    version: str = "2.0.0"


class VersionSummary(BaseModel):
    version_id: str
    parent_version_id: str | None
    version_tag: str
    description: str
    config_hash: str
    is_baseline: bool
    created_at: str


class CityResponse(BaseModel):
    city_name: str
    center: dict[str, float]
    bounds: dict[str, float]
    roads_geojson: dict[str, Any]
    pois: list[CityPOI]
    versions: list[VersionSummary]


class RolesResponse(BaseModel):
    roles: list[RoleProfile]
    stress_packs: list[StressPack]


class CreateVersionRequest(BaseModel):
    parent_version_id: str
    patch: CityPatch


class CreateVersionResponse(BaseModel):
    version_id: str
    version_tag: str
    config_hash: str


class SimulateRequest(BaseModel):
    seed: int = 42
    num_days: int = Field(default=3, ge=1, le=7)
    time_slot: TimeSlot = "morning_rush"
    weather_mode: WeatherMode = "clear"
    role_pack_id: str = "baseline"
    custom_role_swaps: list[RoleSwap] = Field(default_factory=list)


class SimulateResponse(BaseModel):
    run_id: str
    version_id: str
    runtime_ms: int
    qa_status: QAStatus
    summary_metrics: dict[str, Any]
    problem_count: int
    conditions: dict[str, Any]


class FramesResponse(BaseModel):
    sim_day: int
    step_min: int
    role_legend: list[dict[str, str]]
    frames: list[SimFrame]


class InvestigateRequest(BaseModel):
    problem_id: str
    human_note: str = ""
    mode: Literal["auto", "deterministic"] = "auto"


class DiagnosisReport(BaseModel):
    problem_id: str
    root_causes: list[str]
    cited_event_ids: list[str]
    uncertainty_notes: list[str]


class InvestigateResponse(BaseModel):
    thread_id: str
    diagnosis: DiagnosisReport
    equity_findings: list[str] = Field(default_factory=list)
    proposals: list[InterventionProposal]
    critic_summary: str
    revision_rounds: int = 1
    revision_history: list[str] = Field(default_factory=list)
    fallback_used: bool
    llm_provider_used: str
    status: str = "PAUSED_FOR_HUMAN_REVIEW"


class ApprovalRequest(BaseModel):
    thread_id: str
    intervention_id: str
    decision: ApprovalDecision
    human_patch: CityPatch | None = None
    reviewer: str = "Urban Planner"
    rationale: str = ""


class ApprovalResponse(BaseModel):
    approval_id: str
    decision: ApprovalDecision
    new_version_id: str | None = None
    audit_id: int
    graph_status: str


class CompareResponse(BaseModel):
    baseline_run_id: str
    target_run_id: str
    same_cohort_and_seed: bool
    warnings: list[str]
    qa_status_change: dict[str, str]
    deltas: dict[str, dict[str, float | str]]
    equity_comparison: dict[str, Any]
    unintended_regressions: list[dict[str, Any]]
