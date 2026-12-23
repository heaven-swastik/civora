"""Persistent planner sessions. Only an explicit approval applies a simulated design."""
from __future__ import annotations

import json
import sqlite3
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Lock
from typing import Literal
from uuid import uuid4

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.agent_lab.workflow import LocalModel, PACKAGES, runtime_status
from app.planning.investigation import apply_proposal, investigate
from app.planning.evaluation import blind_trial, root_survey, score_trial
from app.planning.assurance import field_check, stress_test
from app.planning.scenario import SLOTS, build_scenario, collect_issues, constraint, issue_key, score_findings
from app.sim.masterplan_engine import load_masterplan, simulate_masterplan

router = APIRouter(prefix="/api/v1/planning", tags=["planner"])
DB = Path(__file__).resolve().parents[2] / "data" / "planner_sessions.sqlite3"
LOCK = Lock()
POOL = ThreadPoolExecutor(max_workers=1, thread_name_prefix="planner")


def create(record: dict):
    DB.parent.mkdir(parents=True, exist_ok=True)
    with LOCK, sqlite3.connect(DB) as db:
        db.execute("CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, payload TEXT NOT NULL)")
        db.execute("INSERT INTO sessions VALUES (?, ?)", (record["id"], json.dumps(record)))


def read(session_id: str) -> dict:
    if not DB.exists():
        raise HTTPException(404, "Planner session not found")
    with LOCK, sqlite3.connect(DB) as db:
        row = db.execute("SELECT payload FROM sessions WHERE id=?", (session_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Planner session not found")
    return json.loads(row[0])


def update(session_id: str, fn):
    with LOCK, sqlite3.connect(DB) as db:
        row = db.execute("SELECT payload FROM sessions WHERE id=?", (session_id,)).fetchone()
        if not row:
            raise HTTPException(404, "Planner session not found")
        record = json.loads(row[0])
        fn(record)
        db.execute("UPDATE sessions SET payload=? WHERE id=?", (json.dumps(record), session_id))
    return record


def public(record: dict, minute: float) -> dict:
    scenario = record["scenario"]
    current_names = {r["id"]: r["name"] for r in load_masterplan()["residents"]}
    issues = collect_issues(scenario, minute)
    for issue in issues:
        issue["status"] = record["verified"].get(issue["id"], "reported")
    visible = {i["id"] for i in issues}
    first_shared = next((o for o in scenario["observations"]
                         if len({r["resident_id"] for r in scenario["observations"]
                                 if r["issue_id"] == o["issue_id"] and r["minute"] <= o["minute"]}) >= 2), None)
    return {"id": record["id"], "weather": record["weather"], "city_id": scenario["city_id"],
            "encounter_schedule": [{"resident_id": o["resident_id"], "minute": o["minute"],
                                    "start": next(l["start"] for l in scenario["legs"] if l["observation_id"] == o["id"]),
                                    "kind": o["kind"]} for o in scenario["observations"]],
            "next_observation_minute": next((o["minute"] for o in scenario["observations"] if o["minute"] > minute), None),
            "shared_moment": {"minute": first_shared["minute"], "issue_id": first_shared["issue_id"]}
            if first_shared and first_shared["minute"] <= minute else (
                {"minute": first_shared["minute"], "issue_id": None} if first_shared else None),
            "residents": [{**r, "name": current_names.get(r["id"], r["name"])} for r in scenario["residents"]],
            "legs": scenario["legs"],
            "observations": [{**o, "name": current_names.get(o["resident_id"], o["name"])}
                             for o in scenario["observations"] if o["minute"] <= minute],
            "issues": issues, "investigations": [r for r in record["investigations"] if r["issue_id"] in visible],
            "history": record["history"], "catalog": record["catalog"]}


class CreateRequest(BaseModel):
    weather: Literal["clear", "light_rain", "monsoon", "extreme_storm"] = "monsoon"


@router.post("/sessions")
def deploy(req: CreateRequest):
    scenario = build_scenario(req.weather)
    catalog = [{"id": issue_key(slot, road["id"], kind), "label": f"{road['name']} · {kind} · {slot}", "slot": slot}
               for slot, _, _ in SLOTS for road in load_masterplan()["roads"] for kind in ("flood", "width", "closure")]
    catalog += [{"id": issue_key(slot, "CLINIC_001", "availability"), "label": f"Local clinic · availability · {slot}", "slot": slot}
                for slot, _, _ in SLOTS]
    record = {"id": str(uuid4()), "weather": req.weather, "scenario": scenario, "verified": {},
              "investigations": [], "history": [], "catalog": catalog}
    create(record)
    return public(record, 420)


@router.get("/sessions/{session_id}")
def session(session_id: str, minute: float = 420):
    if not 0 <= minute <= 1440:
        raise HTTPException(400, "Clock must be between 0 and 1440")
    return public(read(session_id), minute)


class IssueRequest(BaseModel):
    issue_id: str
    minute: float = Field(ge=0, le=1440)


def visible_issue(record: dict, req: IssueRequest) -> dict:
    issue = next((i for i in collect_issues(record["scenario"], req.minute) if i["id"] == req.issue_id), None)
    if not issue:
        raise HTTPException(404, "Issue has not been observed by this time")
    return issue


@router.post("/sessions/{session_id}/verify")
def verify(session_id: str, req: IssueRequest):
    def apply(record):
        issue = visible_issue(record, req)
        truth = record["scenario"]["truth"].get(issue["id"])
        if not truth or truth["kind"] != issue["kind"]:
            raise HTTPException(409, "The simulated constraint could not be verified")
        record["verified"][issue["id"]] = "verified"
    return public(update(session_id, apply), req.minute)


class InvestigateRequest(IssueRequest):
    mode: Literal["live", "demo"] = "live"
    revision: str = Field(default="", max_length=1000)


@router.post("/sessions/{session_id}/investigate", status_code=202)
def start_investigation(session_id: str, req: InvestigateRequest):
    if req.mode == "live" and not runtime_status()["installed"]:
        raise HTTPException(503, "Local Ollama model unavailable. Start it or select the fixed-rule demo.")
    rid = str(uuid4())
    def apply(record):
        issue = visible_issue(record, req)
        if record["verified"].get(issue["id"]) != "verified":
            raise HTTPException(409, "Verify the issue before investigating")
        if any(r["issue_id"] == issue["id"] and r["status"] == "running" for r in record["investigations"]):
            raise HTTPException(409, "Investigation is already running")
        record["investigations"].append({"id": rid, "issue_id": issue["id"], "status": "running",
                                         "mode": req.mode, "events": [], "revision": req.revision})
    record = update(session_id, apply)
    def worker():
        def modify(fn):
            def change(r):
                item = next(x for x in r["investigations"] if x["id"] == rid)
                fn(item)
            update(session_id, change)
        def emit(kind, data):
            modify(lambda item: item["events"].append({"kind": kind, "data": data}))
        try:
            issue = visible_issue(record, req)
            result = investigate(record, issue, req.mode, emit, req.revision)
            modify(lambda item: item.update(status="deferred" if result["deferred"] else "review", result=result))
        except Exception as exc:
            modify(lambda item: item.update(status="failed", error=f"{type(exc).__name__}: {exc}"))
    POOL.submit(worker)
    return public(record, req.minute)


class ReviewRequest(BaseModel):
    investigation_id: str
    decision: Literal["approve", "revise", "reject"]
    note: str = Field(default="", max_length=1000)
    design_id: str | None = None
    human_override: bool = False


@router.post("/sessions/{session_id}/review")
def review(session_id: str, req: ReviewRequest, minute: float = 1440):
    def apply(record):
        item = next((r for r in record["investigations"] if r["id"] == req.investigation_id), None)
        if not item or item["status"] != "review":
            raise HTTPException(409, "Proposal is not awaiting review")
        result = item["result"]
        outcome = None
        if req.decision == "approve":
            design = req.design_id or result["selected"]
            if design not in result["proposals"]:
                raise HTTPException(400, "Unknown proposal")
            needs_override = (design != result["selected"] or result["audit"]["action"] != "accept"
                              or result["recommendation"]["action"] != "recommend")
            if needs_override and not (req.human_override and req.note.strip()):
                raise HTTPException(409, "Approval requires an explicit planner override and reason for this proposal")
            issue = next(i for i in collect_issues(record["scenario"], 1440) if i["id"] == item["issue_id"])
            outcome = apply_proposal(record["weather"], issue["slot"], design)
        item["status"] = {"approve": "approved", "revise": "revision_requested", "reject": "rejected"}[req.decision]
        record["history"].append({"investigation_id": item["id"], "issue_id": item["issue_id"],
                                  "decision": req.decision, "note": req.note, "outcome": outcome,
                                  "human_override": req.human_override if req.decision == "approve" else False,
                                  "recorded_at": time.time()})
    return public(update(session_id, apply), max(0, min(1440, minute)))


class ScoreRequest(BaseModel):
    findings: list[str] = Field(max_length=500)
    slot: Literal["morning", "midday", "evening", "night"] | None = None


@router.post("/sessions/{session_id}/score")
def score(session_id: str, req: ScoreRequest):
    return score_findings(read(session_id)["scenario"], req.findings, req.slot)


@router.get("/sessions/{session_id}/observer-score")
def observer_score(session_id: str, minute: float = 1440):
    """Evaluate the scheduled rule observer against all modeled constraints."""
    if not 0 <= minute <= 1440:
        raise HTTPException(400, "Clock must be between 0 and 1440")
    started = time.perf_counter()
    scenario = read(session_id)["scenario"]
    findings = [i["id"] for i in collect_issues(scenario, minute)]
    # Evaluate only periods that have begun, including unvisited constraints.
    slots = {slot for slot, start, _ in SLOTS if start <= minute}
    reference = {**scenario, "truth": {k: v for k, v in scenario["truth"].items() if v["slot"] in slots}}
    return {**score_findings(reference, findings), "scope": "Periods started by the city clock",
            "observer": "Scheduled route observer", "elapsed_ms": round((time.perf_counter()-started)*1000, 2),
            "observations": sum(o["minute"] <= minute for o in scenario["observations"]),
            "note": "Rule-based observer. Unvisited constraints in started periods count as missed."}


@router.get("/sessions/{session_id}/root-survey")
def survey(session_id: str, issue_id: str, minute: float = 1440):
    record = read(session_id)
    issue = visible_issue(record, IssueRequest(issue_id=issue_id, minute=minute))
    return root_survey(record["weather"], issue["slot"], issue)


@router.post("/sessions/{session_id}/blind-test")
def run_blind_test(session_id: str):
    read(session_id)
    result = {**blind_trial(), "id": str(uuid4()), "recorded_at": time.time()}
    update(session_id, lambda record: record.setdefault("blind_tests", []).append(result))
    return result


@router.get("/sessions/{session_id}/blind-test")
def last_blind_test(session_id: str):
    tests = read(session_id).get("blind_tests", [])
    return tests[-1] if tests else None


@router.get("/sessions/{session_id}/model-blind-test")
def model_blind_status(session_id: str, guarded: bool = False):
    tests = read(session_id).get("model_guarded_tests" if guarded else "model_blind_tests", [])
    return tests[-1] if tests else None


@router.post("/sessions/{session_id}/model-blind-test", status_code=202)
def model_blind_test(session_id: str, guarded: bool = False):
    if not runtime_status()["installed"]:
        raise HTTPException(503, "Local Ollama model unavailable. The rule-based test remains available.")
    test_id = str(uuid4())
    collection = "model_guarded_tests" if guarded else "model_blind_tests"
    def start(record):
        tests = record.setdefault(collection, [])
        if any(t["status"] == "running" for t in tests):
            raise HTTPException(409, "A model test is already running")
        tests.append({"id": test_id, "status": "running", "completed": 0, "count": 6})
    update(session_id, start)
    def modify(values):
        def change(record):
            item = next(t for t in record[collection] if t["id"] == test_id)
            item.update(values)
        update(session_id, change)
    def worker():
        try:
            cases = blind_trial(6)["cases"]
            model = LocalModel()
            for i, case in enumerate(cases):
                # Only the noisy survey is sent to the model. Reference labels stay on the server.
                evidence = {"mode": case["mode"], "water_mm": case["observed_depth_mm"],
                            "width_m": case["observed_width_m"], "closed": case["observed_closed"],
                            "rules": "Closed takes priority, then ambulance width below 3.2 m, then water >= 180 mm for ambulance or >= 100 mm for walking. Otherwise clear."}
                decision, meta = model.decide("survey_classifier", {"survey": evidence,
                    "task": "Classify the highest priority access condition using the supplied rules."},
                    ["closure", "width", "flood", "clear"], ["SURVEY"])
                raw = None if decision.action == "clear" else decision.action
                case["raw_prediction"] = raw
                if guarded:
                    observed_rule = constraint({"blocked_manual": case["observed_closed"],
                        "ambulance_width_fail": case["observed_width_m"] < 3.2,
                        "flooded_veh": case["observed_depth_mm"] >= 180,
                        "flooded_ped": case["observed_depth_mm"] >= 100}, case["mode"] == "Ambulance")
                    case["guard_corrected"] = raw != observed_rule
                    case["prediction"] = observed_rule
                else:
                    case["prediction"] = raw
                case["correct"] = case["prediction"] == case["truth"]
                case["summary"] = decision.summary
                case["latency_ms"] = meta["latency_ms"]
                modify({"completed": i+1})
            scope = ("Local AI with deterministic rule checks. Checks can override the model prediction using the observed survey. "
                     if guarded else "Local language model on six new synthetic surveys. ")
            result = score_trial(cases, scope + "Reference labels were withheld. This small test does not establish real-world accuracy.")
            if guarded:
                result["corrected"] = sum(c["guard_corrected"] for c in cases)
                result["raw_correct"] = sum(c["raw_prediction"] == c["truth"] for c in cases)
            modify({"status": "complete", "result": result})
        except Exception as exc:
            modify({"status": "failed", "error": f"{type(exc).__name__}: {exc}"})
    POOL.submit(worker)
    return {"id": test_id, "status": "running", "completed": 0, "count": 6}


@router.get("/sessions/{session_id}/scene")
def scene(session_id: str, slot: Literal["morning", "midday", "evening", "night"],
          design: str = "design_a"):
    record = read(session_id)
    if design != "design_a" and design not in PACKAGES:
        raise HTTPException(400, "Unknown design")
    return simulate_masterplan(design_id=design, weather=record["weather"], time_of_day=slot)


@router.get("/sessions/{session_id}/journeys")
def journeys(session_id: str, design: str = "design_a"):
    record = read(session_id)
    if design == "design_a":
        return record["scenario"]["legs"]
    if design not in PACKAGES:
        raise HTTPException(400, "Unknown design")
    return build_scenario(record["weather"], design)["legs"]


@router.get("/sessions/{session_id}/stress-test")
def run_stress_test(session_id: str, slot: Literal["morning", "midday", "evening", "night"], design: str):
    record = read(session_id)
    if design not in PACKAGES:
        raise HTTPException(400, "Choose a supported proposal")
    return stress_test(record["weather"], slot, design)


class DepthSample(BaseModel):
    road_id: str = Field(min_length=1, max_length=40)
    rain_mm_hr: float = Field(ge=0, le=200, allow_inf_nan=False)
    measured_depth_mm: float = Field(ge=0, le=3000, allow_inf_nan=False)
    storm_minute: int = Field(default=35, ge=0, le=60)


class FieldCheckRequest(BaseModel):
    source: str = Field(min_length=1, max_length=300)
    samples: list[DepthSample] = Field(min_length=1, max_length=25)


@router.post("/sessions/{session_id}/field-check")
def run_field_check(session_id: str, req: FieldCheckRequest):
    read(session_id)
    if not req.source.strip():
        raise HTTPException(422, "Describe the measurement source")
    try:
        result = {**field_check(req.samples), "source": req.source, "recorded_at": time.time()}
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    update(session_id, lambda record: record.setdefault("field_checks", []).append(result))
    return result


@router.get("/sessions/{session_id}/field-check")
def last_field_check(session_id: str):
    checks = read(session_id).get("field_checks", [])
    return checks[-1] if checks else None
