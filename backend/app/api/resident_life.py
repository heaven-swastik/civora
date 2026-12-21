"""Real LLM Event-Driven Resident Life Engine & Downloadable Forensic Report API.

Makes residents genuinely remember previous days, make real LLM decisions (Groq -> Ollama -> deterministic),
experience surprise disruptions on familiar routes (e.g., Rohan's office -> rainy evening party!),
persist every diary entry to SQLite, store real 3D BEFORE/AFTER canvas screenshots, and export
downloadable CSV, JSON, and printable HTML/PDF Forensic Reports.
"""
from __future__ import annotations

import csv
import html
import io
import json
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import Any, Literal

from fastapi import APIRouter
from fastapi.responses import HTMLResponse, Response
from pydantic import BaseModel

from app.agents.llm_provider import call_free_llm_json
from app.db import repo
from app.sim.masterplan_engine import load_masterplan, simulate_masterplan

router = APIRouter(prefix="/api/v1", tags=["resident-life-and-reports"])


class DecideOneRequest(BaseModel):
    resident_id: str = "R-004"
    sim_day: int = 3
    time_label: str = "19:30"
    weather: str = "monsoon"
    design_id: str = "design_a"
    activity: str = "Heading to a friend's evening party at Parkside Cafe"
    time_of_day: str = "evening"


class SimulateDayRequest(BaseModel):
    sim_day: int = 3
    weather: str = "monsoon"
    time_of_day: str = "evening"
    design_id: str = "design_a"
    resident_ids: list[str] = ["R-004", "R-001", "R-005", "R-010"]


class ThinkAllRequest(BaseModel):
    weather: str = "monsoon"
    time_of_day: str = "morning"
    design_id: str = "design_a"
    blocked_road_ids: list[str] = []
    rain_duration_min: int = 35
    resident_ids: list[str] = ["R-001", "R-002", "R-003", "R-004", "R-005", "R-008", "R-009", "R-010"]


class SnapshotUploadRequest(BaseModel):
    slot: Literal["BEFORE", "AFTER"]
    label: str
    design_id: str
    weather: str
    metrics: dict[str, Any] = {}
    image_data_url: str


def _llm_resident_decision(
    res: dict[str, Any],
    memory_lines: list[str],
    activity: str,
    weather: str,
    sim_day: int,
    time_label: str,
    design_id: str,
    depth_d4: float,
    amb_ok: bool,
    clinic_open: bool,
    extra_state_note: str = "",
    peer_alert: str = "",
) -> dict[str, Any]:
    t0 = time.perf_counter()
    mem_txt = "\n".join(f"- {m}" for m in memory_lines[:4]) or "- No previous days logged yet."
    system_prompt = (
        "You are roleplaying a REAL individual living in Behala, Kolkata — speak naturally in your own distinct voice "
        "(a 9yo child sounds short/worried, a retired engineer sounds practical/blunt, a paramedic sounds urgent, a commuter sounds annoyed). "
        "NEVER start with 'I am a' or 'As a' or repeat robotic templates! "
        "If a neighbor/household peer sent you an alert, react directly to their warning by name. "
        "Output STRICT JSON: "
        '{"chosen_action": "TAKE_USUAL_ROUTE|DETOUR_NORTH_RING|DELAY_DEPARTURE|CANCEL_TRIP", '
        '"chosen_route": str, "mood": "calm|frustrated|urgent|relieved|worried", '
        '"reason": str (first-person max 24 natural words referencing the exact measured depth/width or peer alert), '
        '"report_to_municipality": bool, "complaint_headline": str}. '
        "Never invent Rupee amounts."
    )
    user_prompt = (
        f"Who you are: {res['name']} (Age {res['age']}, Home={res.get('house_no', res.get('home_node'))}, "
        f"Role={res.get('job', res['role'])}, Lifestyle={res.get('lifestyle', res['role'])}, "
        f"Priority={res.get('decision_priority', 'Safety')}, Risk={res.get('risk_tolerance', 'MEDIUM')})\n"
        f"Mindset: {res.get('thinking_profile', 'Stay safe and practical.')}\n"
        f"Recent memories:\n{mem_txt}\n"
        + (f"LIVE PEER ALERT RECEIVED JUST NOW: {peer_alert}\n" if peer_alert else "")
        + f"Now: Day {sim_day}, {time_label}, Design={design_id}, Weather={weather}\n"
        f"Planned trip: {activity}\n"
        f"Measured street sensors: JUNCTION_002 depth={depth_d4:.3f}m (ped limit 0.10m, vehicle limit 0.20m), "
        f"ROAD_005 ambulance lane={'PASS' if amb_ok else 'BLOCKED 3.0m < 3.2m'}, "
        f"Chabi Clinic={'OPEN' if clinic_open else 'CLOSED'}.{(' ' + extra_state_note) if extra_state_note else ''}"
    )
    llm_json, provider, _ = call_free_llm_json(system_prompt, user_prompt, force_deterministic=False)
    latency_ms = int((time.perf_counter() - t0) * 1000)
    flooded = depth_d4 >= 0.10
    if llm_json and isinstance(llm_json.get("chosen_action"), str):
        action = llm_json["chosen_action"]
        if action not in ("TAKE_USUAL_ROUTE", "DETOUR_NORTH_RING", "DELAY_DEPARTURE", "CANCEL_TRIP"):
            action = "DETOUR_NORTH_RING" if flooded else "TAKE_USUAL_ROUTE"
        return {
            "chosen_action": action,
            "chosen_route": str(llm_json.get("chosen_route") or ("North Ring Bypass" if flooded else "Central Blvd"))[:60],
            "mood": str(llm_json.get("mood") or ("frustrated" if flooded else "calm"))[:20],
            "reason": str(llm_json.get("reason") or "")[:240],
            "reported_to_parent": bool(llm_json.get("report_to_municipality", flooded or (not amb_ok and res["mobility"] == "emergency_vehicle"))),
            "complaint_headline": str(llm_json.get("complaint_headline") or "")[:140],
            "llm_provider": provider,
            "latency_ms": latency_ms,
            "peer_alert_received": peer_alert,
            "raw_prompt": user_prompt,
            "raw_response": json.dumps(llm_json),
        }

    # Honest offline fallback if no LLM reachable
    if flooded:
        reason_fb = f"Water hit {depth_d4:.2f}m at JUNCTION_002 — " + (
            f"heard the warning and staying back." if peer_alert else "detouring via North Ring."
        )
        return {
            "chosen_action": "DETOUR_NORTH_RING",
            "chosen_route": "Outer North Ring Bypass",
            "mood": "frustrated",
            "reason": reason_fb,
            "reported_to_parent": True,
            "complaint_headline": f"Sudden {depth_d4:.2f}m waterlogging at JUNCTION_002",
            "llm_provider": "deterministic",
            "latency_ms": latency_ms,
            "peer_alert_received": peer_alert,
            "raw_prompt": user_prompt,
            "raw_response": "{}",
        }
    return {
        "chosen_action": "TAKE_USUAL_ROUTE",
        "chosen_route": "Central Boulevard",
        "mood": "calm",
        "reason": "Roads look dry right now — sticking to Central Boulevard.",
        "reported_to_parent": False,
        "complaint_headline": "",
        "llm_provider": "deterministic",
        "latency_ms": latency_ms,
        "peer_alert_received": peer_alert,
        "raw_prompt": user_prompt,
        "raw_response": "{}",
    }


@router.get("/life/log")
def get_life_log(resident_id: str | None = None, limit: int = 80):
    items = repo.list_life_logs(resident_id=resident_id, limit=limit)
    return {"count": len(items), "entries": items}


@router.delete("/life/reset")
def reset_life_log():
    repo.clear_life_logs()
    return {"status": "CLEARED"}


@router.post("/life/decide-one")
def post_decide_one(req: DecideOneRequest):
    mp = load_masterplan()
    res = next((r for r in mp["residents"] if r["id"] == req.resident_id), mp["residents"][0])
    sim = simulate_masterplan(design_id=req.design_id, weather=req.weather, time_of_day=req.time_of_day, rain_duration_min=35)
    d4 = next((c["water_depth_m"] for c in sim["drain_cells"] if c["id"] == "DRAIN_004"), 0.0)
    past = repo.list_life_logs(resident_id=res["id"], limit=4)
    mem_lines = [f"Day {x['sim_day']} {x['time_label']} ({x['weather']}): {x['activity']} -> {x['chosen_action']} ({x['reason']})" for x in past]

    decision = _llm_resident_decision(
        res, mem_lines, req.activity, req.weather, req.sim_day, req.time_label,
        req.design_id, d4, sim["metrics"]["road_005_amb_ok"], sim["metrics"]["clinic_open"],
    )
    delay = 0.0 if decision["chosen_action"] == "TAKE_USUAL_ROUTE" else round(2.5 + d4 * 12.0, 1)
    entry = {
        "sim_day": req.sim_day,
        "time_label": req.time_label,
        "weather": req.weather,
        "design_id": req.design_id,
        "resident_id": res["id"],
        "resident_name": res["name"],
        "resident_role": res["role"],
        "activity": req.activity,
        "usual_route": "Central Blvd (JUNCTION_002)",
        "water_depth_m": d4,
        "delay_min": delay,
        **decision,
    }
    entry["id"] = repo.add_life_log(entry)
    return {"entry": entry, "memory_used": len(past)}


@router.post("/life/simulate-day")
def post_simulate_day(req: SimulateDayRequest):
    mp = load_masterplan()
    sim = simulate_masterplan(design_id=req.design_id, weather=req.weather, time_of_day=req.time_of_day, rain_duration_min=35)
    d4 = next((c["water_depth_m"] for c in sim["drain_cells"] if c["id"] == "DRAIN_004"), 0.0)
    created = []
    activity_map = {
        "R-004": "Heading to evening party at Parkside Cafe" if req.time_of_day == "evening" else "Daily commute to Behala Tech Park",
        "R-001": "Walking to Behala Model Primary School",
        "R-005": "Prenatal visit to Chabi Health Annex",
        "R-010": "Ambulance emergency call from Eastgate Homes",
    }
    for rid in req.resident_ids[:4]:
        res = next((r for r in mp["residents"] if r["id"] == rid), None)
        if not res:
            continue
        past = repo.list_life_logs(resident_id=rid, limit=3)
        mem_lines = [f"Day {x['sim_day']} ({x['weather']}): {x['activity']} -> {x['chosen_action']}" for x in past]
        act = activity_map.get(rid, f"{req.time_of_day.title()} trip")
        decision = _llm_resident_decision(
            res, mem_lines, act, req.weather, req.sim_day, sim["sim_clock"],
            req.design_id, d4, sim["metrics"]["road_005_amb_ok"], sim["metrics"]["clinic_open"],
        )
        delay = 0.0 if decision["chosen_action"] == "TAKE_USUAL_ROUTE" else round(2.2 + d4 * 11.0, 1)
        entry = {
            "sim_day": req.sim_day,
            "time_label": sim["sim_clock"],
            "weather": req.weather,
            "design_id": req.design_id,
            "resident_id": res["id"],
            "resident_name": res["name"],
            "resident_role": res["role"],
            "activity": act,
            "usual_route": "Central Blvd (JUNCTION_002)",
            "water_depth_m": d4,
            "delay_min": delay,
            **decision,
        }
        entry["id"] = repo.add_life_log(entry)
        created.append(entry)
    return {"sim_day": req.sim_day, "entries_created": len(created), "entries": created}


@router.post("/life/think-all")
def post_think_all(req: ThinkAllRequest):
    """Run REAL simultaneous parallel LLM thinking across multiple residents on the EXACT current sim state."""
    t_start = time.perf_counter()
    sim = simulate_masterplan(
        design_id=req.design_id,
        weather=req.weather,
        time_of_day=req.time_of_day,
        blocked_road_ids=req.blocked_road_ids,
        rain_duration_min=req.rain_duration_min,
    )
    d4 = next((c["water_depth_m"] for c in sim["drain_cells"] if c["id"] == "DRAIN_004"), 0.0)
    amb_ok = bool(sim["metrics"]["road_005_amb_ok"])
    clinic_open = bool(sim["metrics"]["clinic_open"])
    res_map = {r["id"]: r for r in sim["residents"]}
    node_map = {n["id"]: n for n in load_masterplan()["nodes"]}
    inc_by_res = {inc["resident_id"]: inc for inc in sim["incidents"]}

    existing = repo.list_life_logs(limit=12)
    next_day = (max((x["sim_day"] for x in existing), default=0)) + 1

    targets = [res_map[rid] for rid in req.resident_ids if rid in res_map]
    if not targets:
        targets = sim["residents"][:8]

    def _run_one(res: dict[str, Any], peer_alert: str = "", wave: int = 1) -> dict[str, Any]:
        past = repo.list_life_logs(resident_id=res["id"], limit=3)
        mem_lines = [
            f"Day {x['sim_day']} {x['time_label']} ({x['weather']}): {x['activity']} -> {x['chosen_action']} ({x['reason']})"
            for x in past
        ]
        inc = inc_by_res.get(res["id"])
        act = (
            "Heading to evening party at Parkside Cafe via usual Central Blvd"
            if res["id"] == "R-004" and req.time_of_day == "evening"
            else f"Trip to {res.get('destination_label') or res['destination']}"
        )
        extra_note = (
            f"YOUR EXACT ROUTE STATUS: {res['status']} (delay={res['delay_min']:.1f}m). "
            + (f"Specific incident blocking you: {inc['headline']}." if inc else "Your route is currently clear.")
        )
        decision = _llm_resident_decision(
            res, mem_lines, act, req.weather, next_day, sim["sim_clock"],
            req.design_id, d4, amb_ok, clinic_open, extra_state_note=extra_note, peer_alert=peer_alert,
        )
        latency_ms = decision.pop("latency_ms", 0)
        peer_recv = decision.pop("peer_alert_received", "")
        raw_prompt = decision.pop("raw_prompt", "")
        raw_response = decision.pop("raw_response", "")
        entry = {
            "sim_day": next_day,
            "time_label": sim["sim_clock"],
            "weather": req.weather,
            "design_id": req.design_id,
            "resident_id": res["id"],
            "resident_name": res["name"],
            "resident_role": res["role"],
            "activity": act,
            "usual_route": f"{node_map.get(res['origin'], {}).get('label', res['origin'])} → {res.get('destination_label') or res['destination']}",
            "water_depth_m": d4,
            "delay_min": float(res["delay_min"]),
            **decision,
        }
        entry["id"] = repo.add_life_log(entry)
        focus_xy = (
            [float(inc["x"]), float(inc["z"])]
            if inc
            else (list(res["active_path"][0]) if res.get("active_path") else [0.0, 0.0])
        )
        return {
            **entry,
            "house_no": res.get("house_no", res.get("household", "")),
            "job": res.get("job", res["role"]),
            "lifestyle": res.get("lifestyle", res["role"]),
            "color": res.get("color", "#d89b52"),
            "sim_status": res["status"],
            "wave": wave,
            "peer_alert_received": peer_recv,
            "raw_prompt": raw_prompt,
            "raw_response": raw_response,
            "focus_x": focus_xy[0],
            "focus_z": focus_xy[1],
            "incident_id": inc["id"] if inc else None,
            "incident_severity": inc["severity"] if inc else ("HIGH" if entry["reported_to_parent"] else "NORMAL"),
            "incident_headline": inc["headline"] if inc else "",
            "memory_reads": len(past),
            "latency_ms": latency_ms,
        }

    # TRUE 2-WAVE SOCIAL PROPAGATION:
    # Wave 1 (First Observers at crossing/lanes) -> emit real peer warnings to Wave 2!
    wave1_ids = {"R-001", "R-003", "R-010"}
    wave1 = [r for r in targets if r["id"] in wave1_ids]
    wave2 = [r for r in targets if r["id"] not in wave1_ids]
    decisions: list[dict[str, Any]] = []

    with ThreadPoolExecutor(max_workers=2) as pool:
        futs1 = [pool.submit(_run_one, r, "", 1) for r in wave1]
        for fut in as_completed(futs1):
            decisions.append(fut.result())

    time.sleep(0.45)  # Brief breath to avoid Groq per-second 429 burst!
    w1_by_id = {d["resident_id"]: d for d in decisions}
    peer_links = {
        "R-002": ("R-001", "Maya (your daughter)"),
        "R-004": ("R-001", "Maya (crossing watch)"),
        "R-005": ("R-003", "Bimal (neighbor)"),
        "R-008": ("R-010", "Vikram (AMB-01 paramedic)"),
        "R-009": ("R-003", "Bimal (senior group)"),
    }

    with ThreadPoolExecutor(max_workers=2) as pool:
        futs2 = []
        for r in wave2:
            src_id, src_label = peer_links.get(r["id"], ("R-010", "Vikram (AMB-01)"))
            src = w1_by_id.get(src_id)
            alert_txt = (
                f"{src_label} warned: \"{src['reason']}\" (action: {src['chosen_action']})"
                if src else ""
            )
            futs2.append(pool.submit(_run_one, r, alert_txt, 2))
        for fut in as_completed(futs2):
            decisions.append(fut.result())

    # Sort so CRITICAL / reported / delayed incidents come first for auto-zoom camera follow
    sev_rank = {"CRITICAL": 0, "HIGH": 1, "MEDIUM": 2, "NORMAL": 3}
    decisions.sort(key=lambda d: (
        sev_rank.get(d["incident_severity"], 3),
        0 if d["reported_to_parent"] else 1,
        -float(d["delay_min"]),
        d["resident_id"],
    ))

    live_llm = sum(1 for d in decisions if d["llm_provider"] != "deterministic")
    fallback_cnt = len(decisions) - live_llm
    elapsed_ms = int((time.perf_counter() - t_start) * 1000)
    return {
        "sim_day": next_day,
        "weather": req.weather,
        "rain_mm_hr": sim["rain_mm_hr"],
        "peak_depth_m": sim["metrics"]["peak_water_depth_m"],
        "elapsed_total_ms": elapsed_ms,
        "agent_count": len(decisions),
        "live_llm_count": live_llm,
        "fallback_count": fallback_cnt,
        "reported_count": sum(1 for d in decisions if d["reported_to_parent"]),
        "decisions": decisions,
        "focus_first": decisions[0] if decisions else None,
    }


@router.post("/life/seed-story")
def post_seed_story():
    """Generate the signature 4-Day Story: Day 1–2 normal office -> Day 3 surprise rainy party -> Day 4 B2 verified!"""
    repo.clear_life_logs()
    mp = load_masterplan()
    rohan = next(r for r in mp["residents"] if r["id"] == "R-004")

    # Day 1 & Day 2 clear habitual office commutes (stored as persistent memory!)
    e1 = {
        "sim_day": 1, "time_label": "08:45", "weather": "clear", "design_id": "design_a",
        "resident_id": rohan["id"], "resident_name": rohan["name"], "resident_role": rohan["role"],
        "activity": "Morning commute to Behala Tech Park", "usual_route": "Central Blvd (JUNCTION_002)",
        "chosen_action": "TAKE_USUAL_ROUTE", "chosen_route": "Central Boulevard",
        "water_depth_m": 0.0, "delay_min": 0.0, "mood": "calm",
        "reason": "Clear morning — took my usual Central Blvd route to the office with zero waterlogging or delay.",
        "reported_to_parent": False, "complaint_headline": "", "llm_provider": "habit_baseline",
    }
    e2 = {
        "sim_day": 2, "time_label": "08:42", "weather": "clear", "design_id": "design_a",
        "resident_id": rohan["id"], "resident_name": rohan["name"], "resident_role": rohan["role"],
        "activity": "Morning commute to Behala Tech Park", "usual_route": "Central Blvd (JUNCTION_002)",
        "chosen_action": "TAKE_USUAL_ROUTE", "chosen_route": "Central Boulevard",
        "water_depth_m": 0.0, "delay_min": 0.0, "mood": "calm",
        "reason": "Second dry day on Central Blvd — reliable commute, no issues observed at the crossing.",
        "reported_to_parent": False, "complaint_headline": "", "llm_provider": "habit_baseline",
    }
    repo.add_life_log(e1)
    repo.add_life_log(e2)

    # Day 3: REAL LIVE LLM decision — Rohan heading to an EVENING PARTY on that exact same road when Monsoon strikes!
    d3 = post_decide_one(DecideOneRequest(
        resident_id="R-004", sim_day=3, time_label="19:30", weather="monsoon",
        design_id="design_a", time_of_day="evening",
        activity="Going to a friend's evening party at Parkside Cafe via usual Central Blvd",
    ))["entry"]

    # Day 4: REAL LIVE LLM post-fix verification on Approved B2 Balanced!
    d4 = post_decide_one(DecideOneRequest(
        resident_id="R-004", sim_day=4, time_label="19:30", weather="monsoon",
        design_id="opt_b2_balanced", time_of_day="evening",
        activity="Returning to Parkside Cafe in monsoon rain after municipality built Retention Bioswale & Boardwalk",
    ))["entry"]

    return {"story_entries": [e1, e2, d3, d4]}


@router.post("/reports/snapshot")
def post_snapshot(req: SnapshotUploadRequest):
    sid = repo.save_report_snapshot(
        slot=req.slot, label=req.label, design_id=req.design_id,
        weather=req.weather, metrics=req.metrics, image_data_url=req.image_data_url,
    )
    return {"id": sid, "slot": req.slot, "status": "SAVED"}


@router.get("/reports/snapshots")
def get_snapshots():
    items = repo.list_report_snapshots()
    return {"count": len(items), "snapshots": items}


@router.delete("/reports/snapshots")
def delete_snapshots():
    repo.clear_report_snapshots()
    return {"status": "CLEARED"}


@router.get("/reports/export/csv")
def export_events_csv():
    rows = list(reversed(repo.list_life_logs(limit=300)))
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([
        "ID", "Day", "Time", "Weather", "Design", "ResidentID", "ResidentName",
        "Role", "Activity", "ChosenAction", "ChosenRoute", "WaterDepthM",
        "DelayMin", "Mood", "ReportedToParent", "Complaint", "Reason", "LLMProvider", "Timestamp",
    ])
    for r in rows:
        writer.writerow([
            r["id"], r["sim_day"], r["time_label"], r["weather"], r["design_id"],
            r["resident_id"], r["resident_name"], r["resident_role"], r["activity"],
            r["chosen_action"], r["chosen_route"], r["water_depth_m"], r["delay_min"],
            r["mood"], "YES" if r["reported_to_parent"] else "NO",
            r["complaint_headline"], r["reason"], r["llm_provider"], r["created_at"],
        ])
    return Response(
        content=buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="living_city_events_log.csv"'},
    )


@router.get("/reports/export/json")
def export_forensic_json():
    payload = {
        "project": "LIVING CITY — Behala, Kolkata (Ward 130)",
        "provenance": "Real OSM anchor (1,842 nodes) + conceptual mass-balance drainage (ΔV=0 residual) + LLM resident decisions & SQLite audit trail.",
        "life_log": list(reversed(repo.list_life_logs(limit=300))),
        "planner_memory": repo.list_planner_lessons(limit=50),
        "approvals_audit": repo.list_audit(limit=50),
        "snapshots_meta": [{k: v for k, v in s.items() if k != "image_data_url"} for s in repo.list_report_snapshots()],
    }
    return Response(
        content=json.dumps(payload, indent=2),
        media_type="application/json",
        headers={"Content-Disposition": 'attachment; filename="living_city_forensic_bundle.json"'},
    )


@router.get("/reports/export/html", response_class=HTMLResponse)
def export_printable_html():
    snaps = {s["slot"]: s for s in repo.list_report_snapshots()}
    life = list(reversed(repo.list_life_logs(limit=100)))
    lessons = repo.list_planner_lessons(limit=10)
    audits = repo.list_audit(limit=10)

    def snap_html(slot: str, fallback_title: str) -> str:
        s = snaps.get(slot)
        if not s:
            return f'<div class="snap-empty">{html.escape(fallback_title)} not captured yet — click Capture in Reports drawer.</div>'
        return (
            f'<div class="snap-card">'
            f'<div class="snap-title">{html.escape(slot)} · {html.escape(s["label"])} ({html.escape(s["weather"])})</div>'
            f'<img src="{s["image_data_url"]}" alt="{html.escape(slot)}" />'
            f'</div>'
        )

    life_rows = "".join(
        f"<tr>"
        f"<td>D{r['sim_day']} {html.escape(r['time_label'])}</td>"
        f"<td><b>{html.escape(r['resident_name'])}</b><br><small>{html.escape(r['activity'])}</small></td>"
        f"<td>{html.escape(r['weather'])}<br><small>{r['water_depth_m']:.2f}m</small></td>"
        f"<td><code>{html.escape(r['chosen_action'])}</code><br><small>{html.escape(r['chosen_route'])}</small></td>"
        f"<td>{html.escape(r['reason'])}</td>"
        f"<td>{'<span class=\"tag-red\">REPORTED</span>' if r['reported_to_parent'] else '<span class=\"tag-ok\">OK</span>'}<br><small>{html.escape(r['llm_provider'])}</small></td>"
        f"</tr>"
        for r in life
    ) or '<tr><td colspan="6">No resident life logs recorded yet.</td></tr>'

    lesson_rows = "".join(
        f"<li><b>L{l['id']} ({html.escape(l['source'])}) — {html.escape(l['title'])}:</b> {html.escape(l['lesson_text'])}</li>"
        for l in lessons[:6]
    )

    doc = f"""<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>LIVING CITY — Forensic Urban Crash-Test Report</title>
<style>
  body {{ font-family: Inter, system-ui, sans-serif; background: #f6f4ef; color: #15181e; margin: 0; padding: 32px; line-height: 1.45; }}
  h1 {{ margin: 0; font-size: 26px; letter-spacing: -0.02em; }}
  .sub {{ color: #525866; font-size: 13px; margin-top: 4px; }}
  .grid {{ display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-top: 20px; }}
  .snap-card {{ background: #fff; border: 1px solid #ddd6c9; border-radius: 10px; overflow: hidden; }}
  .snap-title {{ font-family: monospace; font-size: 11px; font-weight: 700; padding: 8px 12px; background: #111317; color: #eae5da; }}
  .snap-card img {{ width: 100%; display: block; }}
  .snap-empty {{ padding: 48px 16px; text-align: center; background: #ebe6dc; border-radius: 10px; color: #525866; font-size: 12px; }}
  h2 {{ margin-top: 28px; font-size: 15px; text-transform: uppercase; letter-spacing: 0.08em; border-bottom: 2px solid #111317; padding-bottom: 6px; }}
  table {{ width: 100%; border-collapse: collapse; margin-top: 10px; background: #fff; font-size: 12px; }}
  th, td {{ border: 1px solid #ded8cc; padding: 8px; text-align: left; vertical-align: top; }}
  th {{ background: #111317; color: #eae5da; font-size: 11px; }}
  .tag-red {{ background: #c0392b; color: #fff; padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: 700; }}
  .tag-ok {{ background: #2a9d8f; color: #fff; padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: 700; }}
  .note {{ margin-top: 18px; padding: 12px; background: #ebe6dc; border-left: 4px solid #d89b52; font-size: 12px; }}
  @media print {{ body {{ background: #fff; padding: 12px; }} }}
</style>
</head>
<body>
  <h1>LIVING CITY — Forensic Urban Crash-Test & Resolution Report</h1>
  <div class="sub">Behala, Kolkata (Ward 130) · Conserved Mass-Balance Physics + LLM Resident Diaries + Multi-Agent Municipal Gate</div>

  <h2>1. Side-by-Side 3D Evidence (Before vs. After Municipal Resolution)</h2>
  <div class="grid">
    {snap_html("BEFORE", "BEFORE (Design A / Flooded SOS)")}
    {snap_html("AFTER", "AFTER (Approved Fix / Verified)")}
  </div>

  <h2>2. LLM Resident Life Log & Incident Reports</h2>
  <table>
    <thead><tr><th>Day/Time</th><th>Resident & Activity</th><th>Weather/Depth</th><th>LLM Decision</th><th>First-Person Reasoning (with Memory)</th><th>Status</th></tr></thead>
    <tbody>{life_rows}</tbody>
  </table>

  <h2>3. Municipal RAG Memory & Learned Outcomes</h2>
  <ul>{lesson_rows}</ul>

  <div class="note">
    <b>Honesty & Provenance:</b> Drainage depth uses simplified conceptual mass-balance (ΔV = C·P·A − Q_out − I·A + conserved overland spill) — not calibrated 2D SWMM hydraulics. Relative engineering cost tiers are shown instead of fabricated Rupee quotes. Human approvals audited: {len(audits)}.
  </div>
</body>
</html>"""
    return HTMLResponse(
        content=doc,
        headers={"Content-Disposition": 'attachment; filename="living_city_forensic_report.html"'},
    )
