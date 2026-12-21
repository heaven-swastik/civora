"""Unified API routes for the Living City Masterplan Crash-Test & Agentic Investigation Workflow."""
from __future__ import annotations

import uuid
from functools import lru_cache
from typing import Any, Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.agents.masterplan_agents import (
    PARENT_HUB_SPEC,
    WORK_ORDER_TARGETS,
    _build_citizen_reports,
    _build_municipality_dialogue,
    build_citizen_confirmations,
    get_masterplan_workflow,
    persist_masterplan_baseline_to_sqlite,
)
from app.api.residents import _ollama_generate
from app.db import repo
from app.sim.masterplan_engine import compare_designs, load_masterplan, simulate_masterplan

router = APIRouter(prefix="/api/v1/masterplan", tags=["masterplan-crash-test"])


class SimRequest(BaseModel):
    design_id: str = "design_a"
    weather: str = "monsoon"
    time_of_day: str = "morning"
    blocked_road_ids: list[str] = []
    rain_duration_min: int = 35
    intervention_patch: dict[str, Any] | None = None


class ResidentVoiceRequest(BaseModel):
    resident_name: str
    resident_role: str
    age: int = 35
    incident_headline: str
    delay_min: float = 0.0
    weather: str = "monsoon"
    time_of_day: str = "morning"
    design_id: str = "design_a"


class MasterplanInvestigateRequest(BaseModel):
    weather: str = "monsoon"
    time_of_day: str = "morning"
    blocked_road_ids: list[str] = []
    human_note: str = ""
    mode: Literal["auto", "deterministic"] = "auto"


class MasterplanApproveRequest(BaseModel):
    thread_id: str
    decision: Literal["APPROVE", "REJECT", "CHALLENGE_AND_REINVESTIGATE"]
    option_id: str | None = None
    rationale: str = ""
    reviewer: str = "Urban Planner"


@lru_cache(maxsize=128)
def _cached_voice(
    resident_name: str,
    resident_role: str,
    age: int,
    design_id: str,
    weather: str,
    time_of_day: str,
    incident_headline: str,
    delay_bucket: int,
) -> tuple[str, str]:
    prompt = (
        f"You are {resident_name}, age {age}, a {resident_role} in Behala, Kolkata. "
        f"Weather: {weather}, time: {time_of_day}. Problem: {incident_headline}. "
        f"Extra delay: {delay_bucket} min. "
        f"Start with 'I ' and speak ONE crisp natural sentence (max 14 words, plain text, no quotes)."
    )
    txt, provider = _ollama_generate(prompt, max_tokens=30)
    if not txt:
        if delay_bucket > 0:
            txt = f"I can't get through here. This detour adds about {delay_bucket} minutes to my trip."
        else:
            txt = "I got through safely today — the crossing feels much clearer."
    return txt, provider


@router.get("")
def get_masterplan():
    return load_masterplan()


@router.post("/simulate")
def post_simulate(req: SimRequest):
    sim = simulate_masterplan(
        design_id=req.design_id,
        weather=req.weather,
        time_of_day=req.time_of_day,
        blocked_road_ids=req.blocked_road_ids,
        rain_duration_min=req.rain_duration_min,
        intervention_patch=req.intervention_patch,
    )
    sim["parent_hub"] = PARENT_HUB_SPEC
    sim["citizen_reports"] = _build_citizen_reports(sim, limit=4)
    return sim


@router.post("/compare")
def post_compare(req: SimRequest):
    target = "opt_b2_balanced" if req.design_id in ("design_a", "design_b") else req.design_id
    return compare_designs(
        weather=req.weather,
        time_of_day=req.time_of_day,
        blocked_road_ids=req.blocked_road_ids,
        target_design_id=target,
    )


@router.post("/resident-voice")
def post_resident_voice(req: ResidentVoiceRequest):
    txt, provider = _cached_voice(
        req.resident_name,
        req.resident_role,
        int(req.age),
        req.design_id,
        req.weather,
        req.time_of_day,
        req.incident_headline,
        int(round(req.delay_min)),
    )
    return {"quote": txt, "provider": provider, "resident": req.resident_name}


@router.post("/investigate")
def post_investigate(req: MasterplanInvestigateRequest):
    """Run SQLite-grounded 6-node cyclic LangGraph investigation (pauses at Human Gate interrupt)."""
    baseline_sim = simulate_masterplan(
        design_id="design_a",
        weather=req.weather,
        time_of_day=req.time_of_day,
        blocked_road_ids=req.blocked_road_ids,
        rain_duration_min=35,
    )
    run_id, id_map = persist_masterplan_baseline_to_sqlite(baseline_sim)
    thread_id = f"mpthr_{uuid.uuid4().hex[:8]}"
    wf = get_masterplan_workflow()
    state = wf.start(thread_id, {
        "thread_id": thread_id,
        "run_id": run_id,
        "weather": req.weather,
        "time_of_day": req.time_of_day,
        "blocked_road_ids": req.blocked_road_ids,
        "human_note": req.human_note,
        "mode": req.mode,
        "baseline_sim": baseline_sim,
        "event_id_map": id_map,
        "agent_trace": [],
        "revision_round": 0,
        "revision_history": [],
    })
    return {
        "thread_id": thread_id,
        "run_id": run_id,
        "status": "PAUSED_FOR_HUMAN_REVIEW",
        "llm_provider_used": state.get("llm_provider_used", "deterministic"),
        "fallback_used": bool(state.get("fallback_used", True)),
        "fallback_reason": state.get("fallback_reason"),
        "parent_hub": PARENT_HUB_SPEC,
        "citizen_reports": _build_citizen_reports(baseline_sim, id_map=id_map, limit=5),
        "municipality_dialogue": _build_municipality_dialogue(state),
        "baseline_sim": baseline_sim,
        "agent_trace": state.get("agent_trace", []),
        "diagnosis": state.get("diagnosis", {}),
        "equity_findings": state.get("equity_findings", []),
        "proposals": state.get("proposals", []),
        "critic_summary": state.get("critic_summary", ""),
        "revision_rounds": state.get("revision_round", 1),
        "revision_history": state.get("revision_history", []),
        "retrieved_lessons": state.get("retrieved_lessons", []),
    }


@router.post("/approve")
def post_approve(req: MasterplanApproveRequest):
    """Resume paused LangGraph thread: CHALLENGE_AND_REINVESTIGATE, APPROVE (+ lesson writeback), or REJECT."""
    wf = get_masterplan_workflow()
    if not wf.is_paused(req.thread_id):
        raise HTTPException(status_code=409, detail=f"Thread '{req.thread_id}' is not paused at Human Gate.")

    resumed = wf.resume(req.thread_id, {
        "decision": req.decision,
        "option_id": req.option_id,
        "rationale": req.rationale,
        "reviewer": req.reviewer,
    })

    if req.decision == "CHALLENGE_AND_REINVESTIGATE":
        return {
            "thread_id": req.thread_id,
            "status": "REINVESTIGATED_PAUSED",
            "llm_provider_used": resumed.get("llm_provider_used", "deterministic"),
            "fallback_used": bool(resumed.get("fallback_used", True)),
            "fallback_reason": resumed.get("fallback_reason"),
            "parent_hub": PARENT_HUB_SPEC,
            "citizen_reports": _build_citizen_reports(resumed["baseline_sim"], id_map=resumed.get("event_id_map"), limit=5),
            "municipality_dialogue": _build_municipality_dialogue(resumed),
            "agent_trace": resumed.get("agent_trace", []),
            "diagnosis": resumed.get("diagnosis", {}),
            "equity_findings": resumed.get("equity_findings", []),
            "proposals": resumed.get("proposals", []),
            "critic_summary": resumed.get("critic_summary", ""),
            "revision_rounds": resumed.get("revision_round", 1),
            "revision_history": resumed.get("revision_history", []),
            "retrieved_lessons": resumed.get("retrieved_lessons", []),
        }

    audit_id = repo.append_audit(
        actor="HUMAN",
        action=req.decision,
        thread_id=req.thread_id,
        city_id="kolkata_behala_osm_v1",
        intervention_id=req.option_id,
        rationale=req.rationale or f"Decision: {req.decision}",
    )

    if req.decision == "REJECT":
        return {"thread_id": req.thread_id, "status": "HUMAN_REJECT", "audit_id": audit_id}

    proposals = resumed.get("proposals", [])
    chosen = next((p for p in proposals if p["option_id"] == req.option_id), proposals[1] if len(proposals) > 1 else proposals[0])
    patch = chosen["intervention_patch"]
    baseline_sim = resumed["baseline_sim"]
    weather = resumed.get("weather", "monsoon")
    tod = resumed.get("time_of_day", "morning")
    blocked = resumed.get("blocked_road_ids", [])

    approved_sim = simulate_masterplan(
        design_id=chosen["option_id"],
        weather=weather,
        time_of_day=tod,
        blocked_road_ids=blocked,
        rain_duration_min=35,
        intervention_patch=patch,
    )
    extreme_sim = simulate_masterplan(
        design_id=chosen["option_id"],
        weather="extreme_storm",
        time_of_day=tod,
        blocked_road_ids=blocked,
        rain_duration_min=35,
        intervention_patch=patch,
    )
    ma, mb, me = baseline_sim["metrics"], approved_sim["metrics"], extreme_sim["metrics"]
    deltas = {
        "incidents": mb["incident_count"] - ma["incident_count"],
        "peak_water_depth_m": round(mb["peak_water_depth_m"] - ma["peak_water_depth_m"], 3),
        "total_delay_min": round(mb["total_delay_min"] - ma["total_delay_min"], 1),
        "cut_off_residents": mb["cut_off_residents"] - ma["cut_off_residents"],
        "road_005_width_m": round(mb["road_005_width_m"] - ma["road_005_width_m"], 1),
    }

    verdict = "EFFECTIVE" if (mb["peak_water_depth_m"] < 0.10 and mb["cut_off_residents"] == 0) else "LOW_IMPACT"
    saved_lesson_id = repo.add_planner_lesson(
        domain="drainage_flood",
        source="SIMULATED_LESSON",
        title=f"{chosen['label']} ({weather}, {tod})",
        problem_pattern=f"Baseline A: depth={ma['peak_water_depth_m']:.3f}m, inc={ma['incident_count']}, delay={ma['total_delay_min']}m",
        intervention_type=chosen["option_id"],
        measured_delta={**deltas, "extreme_128_depth_m": me["peak_water_depth_m"]},
        verdict=verdict,
        lesson_text=(
            f"Approved masterplan option {chosen['option_id']}: {weather} peak depth "
            f"{ma['peak_water_depth_m']:.3f}m -> {mb['peak_water_depth_m']:.3f}m, "
            f"incidents {ma['incident_count']} -> {mb['incident_count']}, "
            f"delay {ma['total_delay_min']} -> {mb['total_delay_min']} min. "
            f"Residual depth at 128 mm/hr extreme storm: {me['peak_water_depth_m']:.3f}m."
        ),
    )

    return {
        "thread_id": req.thread_id,
        "status": "HUMAN_APPROVE",
        "approved_option_id": chosen["option_id"],
        "approved_option": chosen,
        "parent_hub": PARENT_HUB_SPEC,
        "work_order_targets": WORK_ORDER_TARGETS,
        "citizen_confirmations": build_citizen_confirmations(baseline_sim, approved_sim),
        "baseline_sim": baseline_sim,
        "approved_sim": approved_sim,
        "extreme_storm_sim": extreme_sim,
        "deltas": deltas,
        "saved_lesson_id": saved_lesson_id,
        "audit_id": audit_id,
    }
