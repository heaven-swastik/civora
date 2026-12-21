"""All 12 frozen contract endpoints + 5 deep inspection endpoints (100% backwards-compatible)."""
from __future__ import annotations

import json
import uuid
from fastapi import APIRouter, HTTPException, Query

from app.agents.graph import PlanningWorkflow
from app.agents.llm_provider import active_provider_info
from app.config import settings
from app.db import repo
from app.discovery.comparator import compare_runs
from app.discovery.detector import discover_problems
from app.discovery.e2sfca import compute_e2sfca_and_heatmap
from app.schemas.contract import (
    ApprovalRequest,
    ApprovalResponse,
    CityPOI,
    CityPatch,
    CityResponse,
    CompareResponse,
    CreateVersionRequest,
    CreateVersionResponse,
    FramesResponse,
    HealthResponse,
    InvestigateRequest,
    InvestigateResponse,
    RolesResponse,
    SimulateRequest,
    SimulateResponse,
)
from app.sim.graph import apply_city_patch, compute_config_hash, roads_to_geojson
from app.sim.runner import run_simulation

router = APIRouter(prefix="/api/v1")
_workflow_singleton: PlanningWorkflow | None = None


def get_workflow() -> PlanningWorkflow:
    global _workflow_singleton
    if _workflow_singleton is None:
        _workflow_singleton = PlanningWorkflow()
    return _workflow_singleton


# 1. Health
@router.get("/health", response_model=HealthResponse)
def health():
    provider, fb = active_provider_info()
    return HealthResponse(status="ok", db_ok=repo.check_db_ok(), llm_provider=provider, fallback_mode=fb, version="3.0.0")


# 2. City overview & versions
@router.get("/city", response_model=CityResponse)
def get_city():
    data = repo.get_primary_city()
    base = data["base_city"]
    return CityResponse(
        city_name=data["name"], center=data["center"], bounds=data["bounds"],
        roads_geojson=roads_to_geojson(base), pois=[CityPOI(**p) for p in base["pois"]],
        versions=data["versions"],
    )


# 3. Roles & Stress-Test Packs
@router.get("/roles", response_model=RolesResponse)
def get_roles():
    roles, packs = repo.get_roles_and_packs()
    return RolesResponse(roles=roles, stress_packs=packs)


# 4. Create counterfactual version
@router.post("/versions", response_model=CreateVersionResponse)
def create_version(req: CreateVersionRequest):
    parent = repo.get_version(req.parent_version_id)
    if not parent:
        raise HTTPException(status_code=404, detail=f"Parent version '{req.parent_version_id}' not found.")
    patched = apply_city_patch(parent["city"], req.patch)
    vid = f"v_{uuid.uuid4().hex[:8]}"
    chash = compute_config_hash(patched)
    repo.create_version(
        version_id=vid, city_id=parent["city_id"], parent_version_id=parent["id"],
        version_tag=req.patch.version_tag, description=req.patch.description,
        city_dict=patched, patch_dict=req.patch.model_dump(), config_hash=chash,
    )
    repo.append_audit(
        actor="HUMAN", action="CREATE_VERSION", city_id=parent["city_id"],
        human_mod=req.patch.model_dump(), rationale=req.patch.description,
    )
    return CreateVersionResponse(version_id=vid, version_tag=req.patch.version_tag, config_hash=chash)


# 5. Run deterministic stress-test simulation (multi-domain + households + cascades)
@router.post("/versions/{version_id}/simulate", response_model=SimulateResponse)
def simulate(version_id: str, req: SimulateRequest):
    ver = repo.get_version(version_id)
    if not ver:
        raise HTTPException(status_code=404, detail=f"Version '{version_id}' not found.")
    roles, packs = repo.get_roles_and_packs()
    pack = next((p for p in packs if p.pack_id == req.role_pack_id), None)
    if not pack:
        raise HTTPException(status_code=400, detail=f"Unknown role_pack_id '{req.role_pack_id}'.")

    result = run_simulation(
        city=ver["city"], roles=roles, stress_pack=pack, seed=req.seed,
        num_days=req.num_days, num_agents=settings.default_num_agents,
        time_slot=req.time_slot, weather_mode=req.weather_mode,
        custom_role_swaps=req.custom_role_swaps,
    )
    mean_e2sfca, heatmap = compute_e2sfca_and_heatmap(
        ver["city"], result["agents"], result["router"], result["open_health_pois"]
    )
    result["summary_metrics"]["mean_e2sfca"] = mean_e2sfca

    run_id = f"run_{uuid.uuid4().hex[:10]}"
    repo.save_simulation_result(
        run_id=run_id, version_id=version_id, seed=req.seed,
        num_agents=settings.default_num_agents, num_days=req.num_days,
        time_slot=req.time_slot, weather_mode=req.weather_mode, role_pack_id=req.role_pack_id,
        runtime_ms=result["runtime_ms"], qa_status=result["qa_status"],
        summary_metrics=result["summary_metrics"], conditions=result["conditions"],
        clinic_loads=result["clinic_loads"], facility_loads=result["facility_loads"],
        edge_bottlenecks=result["edge_bottlenecks"], households=result["households"],
        utility_report=result["utility_report"], heatmap_geojson=heatmap,
        metrics_hash=result["metrics_hash"], events=result["events"],
        frames_by_day=result["frames_by_day"], problems=[],
    )
    stored_events = repo.get_events(run_id, limit=10000)
    db_ids = [e["id"] for e in stored_events]
    problems = discover_problems(
        run_id=run_id, city=ver["city"], agents=result["agents"],
        events=result["events"][:len(db_ids)], db_event_ids=db_ids,
        clinic_loads=result["clinic_loads"], facility_loads=result["facility_loads"],
        edge_bottlenecks=result["edge_bottlenecks"], utility_report=result["utility_report"],
        conditions=result["conditions"], mean_e2sfca=mean_e2sfca, heatmap_geojson=heatmap,
    )
    if problems:
        conn = repo.get_conn()
        try:
            conn.executemany(
                """INSERT INTO problem_reports(
                    id, run_id, severity_score, severity_band, confidence_band,
                    center_lon, center_lat, affected_agents, payload_json
                ) VALUES (?,?,?,?,?,?,?,?,?)""",
                [
                    (
                        f"{run_id}:{p['problem_id']}", run_id, p["severity_score"], p["severity_band"],
                        p["confidence_band"], p["center_lon"], p["center_lat"],
                        p["affected_agents"], json.dumps(p),
                    )
                    for p in problems
                ],
            )
            conn.commit()
        finally:
            conn.close()

    return SimulateResponse(
        run_id=run_id, version_id=version_id, runtime_ms=result["runtime_ms"],
        qa_status=result["qa_status"], summary_metrics=result["summary_metrics"],
        problem_count=len(problems), conditions=result["conditions"],
    )


# 6. Replay frames
@router.get("/runs/{run_id}/frames", response_model=FramesResponse)
def get_frames(run_id: str, day: int = Query(1, ge=1, le=7), step_min: int = Query(10, ge=5, le=60)):
    frames = repo.get_frames(run_id, day=day)
    if frames is None:
        raise HTTPException(status_code=404, detail=f"Frames not found for run '{run_id}' day {day}.")
    roles, _ = repo.get_roles_and_packs()
    legend = [{"role_id": r.role_id, "label": r.label, "color_hex": r.color_hex} for r in roles]
    return FramesResponse(sim_day=day, step_min=step_min, role_legend=legend, frames=frames)


# 7. E2SFCA heatmap GeoJSON
@router.get("/runs/{run_id}/heatmap")
def get_heatmap(run_id: str):
    run = repo.get_run(run_id)
    if not run:
        raise HTTPException(status_code=404, detail=f"Run '{run_id}' not found.")
    return run["heatmap_geojson"]


# 8. Problem reports
@router.get("/runs/{run_id}/problems")
def get_problems(run_id: str, min_severity: float = Query(0.0, ge=0.0, le=100.0)):
    if not repo.get_run(run_id):
        raise HTTPException(status_code=404, detail=f"Run '{run_id}' not found.")
    return repo.get_problems(run_id, min_severity=min_severity)


# 9. Raw verifiable events
@router.get("/runs/{run_id}/events")
def get_events(
    run_id: str, agent_id: str | None = None, failed: bool | None = None,
    reason: str | None = None, limit: int = Query(200, ge=1, le=1000),
):
    if not repo.get_run(run_id):
        raise HTTPException(status_code=404, detail=f"Run '{run_id}' not found.")
    return repo.get_events(run_id, agent_id=agent_id, failed=failed, reason=reason, limit=limit)


# 10. Start cyclic 6-node LangGraph investigation (pauses at HITL interrupt)
@router.post("/runs/{run_id}/investigate", response_model=InvestigateResponse)
def investigate(run_id: str, req: InvestigateRequest):
    run = repo.get_run(run_id)
    if not run:
        raise HTTPException(status_code=404, detail=f"Run '{run_id}' not found.")
    ver = repo.get_version(run["version_id"])
    problem = next((p for p in repo.get_problems(run_id) if p["problem_id"] == req.problem_id), None)
    if not problem:
        raise HTTPException(status_code=404, detail=f"Problem '{req.problem_id}' not found in run '{run_id}'.")

    thread_id = f"thr_{uuid.uuid4().hex[:10]}"
    wf = get_workflow()
    state = wf.start_investigation(thread_id, {
        "run_id": run_id, "problem": problem, "city": ver["city"],
        "conditions": run["conditions"], "clinic_loads": run["clinic_loads"],
        "edge_bottlenecks": run["edge_bottlenecks"], "utility_report": run["utility_report"],
        "summary_metrics": run["summary_metrics"], "human_note": req.human_note, "mode": req.mode,
    })
    out_payload = {
        "diagnosis": state["diagnosis"],
        "equity_findings": state.get("equity_findings", []),
        "proposals": state["proposals"],
        "critic_summary": state["critic_summary"],
        "revision_rounds": state.get("revision_round", 1),
        "revision_history": state.get("revision_history", []),
    }
    repo.save_agent_thread(
        thread_id=thread_id, run_id=run_id, problem_id=req.problem_id,
        llm_provider=state.get("llm_provider_used", "deterministic"),
        fallback_used=bool(state.get("fallback_used", True)), output=out_payload,
    )
    return InvestigateResponse(
        thread_id=thread_id, **out_payload,
        fallback_used=bool(state.get("fallback_used", True)),
        llm_provider_used=state.get("llm_provider_used", "deterministic"),
    )


# 11. Human approval gate (supports APPROVE, EDIT_AND_APPROVE, REJECT, CHALLENGE_AND_REINVESTIGATE)
@router.post("/approvals", response_model=ApprovalResponse)
def approve(req: ApprovalRequest):
    thread = repo.get_agent_thread(req.thread_id)
    if not thread:
        raise HTTPException(status_code=404, detail=f"Thread '{req.thread_id}' not found.")
    wf = get_workflow()
    if not wf.is_paused(req.thread_id):
        raise HTTPException(status_code=409, detail=f"Thread '{req.thread_id}' is not paused at human gate.")

    resumed = wf.resume_with_approval(req.thread_id, {
        "decision": req.decision, "intervention_id": req.intervention_id,
        "reviewer": req.reviewer, "rationale": req.rationale,
    })
    new_version_id = None
    run = repo.get_run(thread["run_id"])
    ver = repo.get_version(run["version_id"]) if run else None

    if req.decision == "CHALLENGE_AND_REINVESTIGATE":
        out_payload = {
            "diagnosis": resumed["diagnosis"],
            "equity_findings": resumed.get("equity_findings", []),
            "proposals": resumed["proposals"],
            "critic_summary": resumed["critic_summary"],
            "revision_rounds": resumed.get("revision_round", 1),
            "revision_history": resumed.get("revision_history", []),
        }
        repo.save_agent_thread(
            thread_id=req.thread_id, run_id=thread["run_id"], problem_id=thread["problem_id"],
            llm_provider=resumed.get("llm_provider_used", "deterministic"),
            fallback_used=bool(resumed.get("fallback_used", True)),
            output=out_payload, status="PAUSED_FOR_HUMAN_REVIEW",
        )
        final_status = "REINVESTIGATED_PAUSED"
    else:
        if req.decision in ("APPROVE", "EDIT_AND_APPROVE") and ver:
            if req.human_patch:
                patch = req.human_patch
            else:
                prop = next((p for p in thread["output"]["proposals"] if p["intervention_id"] == req.intervention_id), None)
                if not prop:
                    raise HTTPException(status_code=404, detail=f"Intervention '{req.intervention_id}' not found.")
                patch = CityPatch(**prop["patch_spec"])
            patched_city = apply_city_patch(ver["city"], patch)
            new_version_id = f"v_{uuid.uuid4().hex[:8]}"
            repo.create_version(
                version_id=new_version_id, city_id=ver["city_id"], parent_version_id=ver["id"],
                version_tag=patch.version_tag, description=patch.description,
                city_dict=patched_city, patch_dict=patch.model_dump(),
                config_hash=compute_config_hash(patched_city),
            )
        final_status = str(resumed.get("final_status", f"HUMAN_{req.decision}"))
        repo.update_thread_status(req.thread_id, final_status)

    audit_id = repo.append_audit(
        actor="HUMAN", action=req.decision, thread_id=req.thread_id,
        city_id=ver["city_id"] if ver else None, intervention_id=req.intervention_id,
        human_mod=req.human_patch.model_dump() if req.human_patch else None, rationale=req.rationale,
    )
    return ApprovalResponse(
        approval_id=f"apr_{uuid.uuid4().hex[:8]}", decision=req.decision,
        new_version_id=new_version_id, audit_id=audit_id, graph_status=final_status,
    )


# 12. Counterfactual comparator (also records verified SIMULATED_LESSON in Parent Planner memory!)
@router.get("/compare", response_model=CompareResponse)
def compare(baseline_run_id: str, target_run_id: str):
    base, target = repo.get_run(baseline_run_id), repo.get_run(target_run_id)
    if not base or not target:
        raise HTTPException(status_code=404, detail="Baseline or target run not found.")
    comp = compare_runs(base, target)
    if base["version_id"] != target["version_id"]:
        fail_d = comp.get("deltas", {}).get("fail_rate_pct")
        p90_d = comp.get("deltas", {}).get("p90_travel_all_min")
        if fail_d:
            verdict = "EFFECTIVE" if fail_d["delta"] <= -3.0 else ("REGRESSION" if fail_d["delta"] >= 2.0 else "LOW_IMPACT")
            t_ver = repo.get_version(target["version_id"])
            title = f"{t_ver['version_tag'] if t_ver else target['version_id']} ({target['time_slot']}, {target['weather_mode']})"
            existing = repo.list_planner_lessons(limit=50)
            if not any(x["source"] == "SIMULATED_LESSON" and x["title"] == title for x in existing):
                repo.add_planner_lesson(
                    domain="healthcare_access",
                    source="SIMULATED_LESSON",
                    title=title,
                    problem_pattern=f"Baseline QA={base['qa_status']} fail={fail_d['baseline']}% in {target['time_slot']} / {target['weather_mode']}",
                    intervention_type=t_ver["version_tag"] if t_ver else "PATCH",
                    measured_delta={"fail_rate_delta": fail_d["delta"], "p90_delta": p90_d["delta"] if p90_d else 0.0},
                    verdict=verdict,
                    lesson_text=(
                        f"Measured outcome on real Behala OSM: fail rate {fail_d['baseline']}% -> {fail_d['target']}% "
                        f"({fail_d['delta']:+.2f} pts), P90 travel {p90_d['baseline'] if p90_d else '?'} -> "
                        f"{p90_d['target'] if p90_d else '?'} min. Verdict: {verdict}."
                    ),
                )
    return comp


# ── Bonus v3.0 Deep Inspection Endpoints (Additive — zero breakage to frontend!) ──

@router.get("/audit")
def get_audit(city_id: str | None = None, limit: int = Query(100, ge=1, le=500)):
    return repo.list_audit(city_id=city_id, limit=limit)


@router.get("/runs/{run_id}/households")
def get_households(run_id: str, household_type: str | None = None, limit: int = Query(100, ge=1, le=500)):
    run = repo.get_run(run_id)
    if not run:
        raise HTTPException(status_code=404, detail=f"Run '{run_id}' not found.")
    hhs = run["households"]
    if household_type:
        hhs = [h for h in hhs if h["household_type"] == household_type]
    return {"total_households": len(run["households"]), "returned": hhs[:limit]}


@router.get("/runs/{run_id}/facilities")
def get_facilities(run_id: str):
    run = repo.get_run(run_id)
    if not run:
        raise HTTPException(status_code=404, detail=f"Run '{run_id}' not found.")
    return run["facility_loads"]


@router.get("/runs/{run_id}/bottlenecks")
def get_bottlenecks(run_id: str):
    run = repo.get_run(run_id)
    if not run:
        raise HTTPException(status_code=404, detail=f"Run '{run_id}' not found.")
    features = [
        {
            "type": "Feature",
            "properties": {k: v for k, v in eb.items() if k not in ("from_coord", "to_coord")},
            "geometry": {"type": "LineString", "coordinates": [eb["from_coord"], eb["to_coord"]]},
        }
        for eb in run["edge_bottlenecks"]
    ]
    return {"count": len(run["edge_bottlenecks"]), "bottlenecks": run["edge_bottlenecks"], "geojson": {"type": "FeatureCollection", "features": features}}


@router.get("/runs/{run_id}/utility-report")
def get_utility_report(run_id: str):
    run = repo.get_run(run_id)
    if not run:
        raise HTTPException(status_code=404, detail=f"Run '{run_id}' not found.")
    return run["utility_report"]
