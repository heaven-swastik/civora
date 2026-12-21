"""Judge Simulation Event Injector, 7-Day Fast-Forward Archive & Trained Parent Planner API.

Solves three core demo/product realities honestly & deterministically:
1. You don't need to keep a laptop running 24x7 -> Fast-Forward compresses a 7-day Behala schedule
   into seconds and persists every real discovered problem & citizen report in SQLite.
2. Judges can't wait around for a problem -> Live Fault Injector triggers Drainage Flood,
   Road Gridlock, Hospital Disconnect, or Architect Tower Surge immediately on real OSM data.
3. Parent / Chief Urban Planner Agent improves over time via persistent SQLite episodic memory
   (URDPFI/CPHEEO/IPHS engineering rules + measured SIMULATED_LESSONs + HUMAN_FEEDBACK).
"""
from __future__ import annotations

import math
import uuid
from typing import Any, Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.agents.llm_provider import call_free_llm_json
from app.config import settings
from app.db import repo
from app.discovery.detector import discover_problems
from app.discovery.e2sfca import compute_e2sfca_and_heatmap
from app.schemas.contract import CityPOI, CityPatch, TimeSlot, WeatherMode
from app.sim.graph import apply_city_patch, compute_config_hash, haversine_m
from app.sim.runner import run_simulation

router = APIRouter(prefix="/api/v1", tags=["judge-events-and-planner"])


class InjectFaultRequest(BaseModel):
    fault_type: Literal["drainage_flood", "traffic_gridlock", "hospital_disconnect", "architect_surge"]
    version_id: str = "v1_baseline"
    lon: float | None = None
    lat: float | None = None


class FastForwardRequest(BaseModel):
    version_id: str = "v1_baseline"
    days: int = 7


class PlannerAdviseRequest(BaseModel):
    incident_id: str | None = None
    problem_summary: str = ""
    domain: str = "healthcare_access"
    run_id: str | None = None


class RecordLessonRequest(BaseModel):
    domain: str = "healthcare_access"
    title: str
    problem_pattern: str
    intervention_type: str
    measured_delta: dict[str, Any] = {}
    verdict: Literal["EFFECTIVE", "LOW_IMPACT", "REGRESSION"] = "EFFECTIVE"
    lesson_text: str
    source: Literal["SIMULATED_LESSON", "HUMAN_FEEDBACK"] = "HUMAN_FEEDBACK"


def _circle_polygon(lon: float, lat: float, radius_m: float = 380.0, steps: int = 24) -> dict[str, Any]:
    dlat = radius_m / 111320.0
    dlon = radius_m / (111320.0 * max(math.cos(math.radians(lat)), 0.2))
    coords = []
    for i in range(steps + 1):
        ang = (2 * math.pi * i) / steps
        coords.append([round(lon + dlon * math.cos(ang), 6), round(lat + dlat * math.sin(ang), 6)])
    return {"type": "Polygon", "coordinates": [coords]}


def _build_zone_geojson(
    lon: float,
    lat: float,
    radius_m: float,
    color: str,
    label: str,
    edges: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    feats: list[dict[str, Any]] = [
        {
            "type": "Feature",
            "properties": {"kind": "fault_zone", "color": color, "label": label},
            "geometry": _circle_polygon(lon, lat, radius_m=radius_m),
        },
        {
            "type": "Feature",
            "properties": {"kind": "fault_pin", "color": color, "label": label},
            "geometry": {"type": "Point", "coordinates": [lon, lat]},
        },
    ]
    for e in (edges or [])[:16]:
        if "from_coord" in e and "to_coord" in e:
            feats.append({
                "type": "Feature",
                "properties": {
                    "kind": "fault_edge",
                    "color": color,
                    "vc_ratio": e.get("vc_ratio", 0),
                    "ambulance_blocked": bool(e.get("ambulance_blocked")),
                },
                "geometry": {"type": "LineString", "coordinates": [e["from_coord"], e["to_coord"]]},
            })
    return {"type": "FeatureCollection", "features": feats}


def _find_low_lying_hotspot(city: dict[str, Any]) -> tuple[float, float, str, list[dict[str, Any]]]:
    nmap = {n["id"]: n for n in city["nodes"]}
    low_edges = [e for e in city["edges"] if e.get("low_lying")]
    if not low_edges:
        low_edges = city["edges"][:10]
    pick = low_edges[len(low_edges) // 2]
    u, v = nmap[pick["from"]], nmap[pick["to"]]
    clon, clat = (u["lon"] + v["lon"]) / 2, (u["lat"] + v["lat"]) / 2
    nearby = []
    for e in low_edges:
        eu, ev = nmap[e["from"]], nmap[e["to"]]
        mlon, mlat = (eu["lon"] + ev["lon"]) / 2, (eu["lat"] + ev["lat"]) / 2
        if haversine_m(clon, clat, mlon, mlat) <= 600:
            nearby.append({
                "from_coord": [eu["lon"], eu["lat"]],
                "to_coord": [ev["lon"], ev["lat"]],
                "vc_ratio": 1.35,
                "ambulance_blocked": not e.get("is_arterial", False),
            })
    return round(clon, 6), round(clat, 6), "Low-Lying Behala Interior Lane", nearby


def _execute_real_run(
    version_id: str,
    time_slot: TimeSlot,
    weather_mode: WeatherMode,
    role_pack_id: str,
    seed: int = 42,
    num_days: int = 2,
) -> tuple[str, dict[str, Any], list[dict[str, Any]], dict[str, Any]]:
    ver = repo.get_version(version_id)
    if not ver:
        raise HTTPException(status_code=404, detail=f"Version '{version_id}' not found.")
    roles, packs = repo.get_roles_and_packs()
    pack = next((p for p in packs if p.pack_id == role_pack_id), packs[0])
    result = run_simulation(
        city=ver["city"], roles=roles, stress_pack=pack, seed=seed,
        num_days=num_days, num_agents=settings.default_num_agents,
        time_slot=time_slot, weather_mode=weather_mode,
    )
    mean_e2sfca, heatmap = compute_e2sfca_and_heatmap(
        ver["city"], result["agents"], result["router"], result["open_health_pois"]
    )
    result["summary_metrics"]["mean_e2sfca"] = mean_e2sfca
    run_id = f"run_{uuid.uuid4().hex[:10]}"
    repo.save_simulation_result(
        run_id=run_id, version_id=version_id, seed=seed,
        num_agents=settings.default_num_agents, num_days=num_days,
        time_slot=time_slot, weather_mode=weather_mode, role_pack_id=role_pack_id,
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
        import json as _json
        conn = repo.get_conn()
        try:
            conn.executemany(
                """INSERT OR REPLACE INTO problem_reports(
                    id, run_id, severity_score, severity_band, confidence_band,
                    center_lon, center_lat, affected_agents, payload_json
                ) VALUES (?,?,?,?,?,?,?,?,?)""",
                [
                    (
                        f"{run_id}:{p['problem_id']}", run_id, p["severity_score"], p["severity_band"],
                        p["confidence_band"], p["center_lon"], p["center_lat"],
                        p["affected_agents"], _json.dumps(p),
                    )
                    for p in problems
                ],
            )
            conn.commit()
        finally:
            conn.close()
    return run_id, result, problems, ver["city"]


@router.get("/incidents")
def get_incidents():
    items = repo.list_incidents(limit=40)
    return {"count": len(items), "incidents": items}


@router.post("/incidents/inject")
def inject_fault(req: InjectFaultRequest):
    """Run a real targeted Behala stress fault immediately for judges & persist to SQLite."""
    ver = repo.get_version(req.version_id)
    if not ver:
        raise HTTPException(status_code=404, detail=f"Version '{req.version_id}' not found.")
    city = ver["city"]
    used_version_id = req.version_id

    if req.fault_type == "drainage_flood":
        run_id, res, probs, _ = _execute_real_run(used_version_id, "evening_peak", "monsoon_rain", "baseline", seed=42, num_days=2)
        lon, lat, area, edges = _find_low_lying_hotspot(city)
        if req.lon and req.lat:
            lon, lat = req.lon, req.lat
        sm = res["summary_metrics"]
        inc = {
            "id": f"INC_DRN_{uuid.uuid4().hex[:6].upper()}",
            "sim_day": 1,
            "sim_time_label": "Day 1 • 18:20 (Monsoon Downpour)",
            "event_type": "DRAINAGE_FLOOD",
            "severity": "CRITICAL" if sm["fail_rate_pct"] > 35 else "HIGH",
            "title": "Drainage Overflow & Waterlogged Lane Cut-Off",
            "reporter_name": "Bimal Roy & Kamala Devi",
            "reporter_role": "Elderly Residents (HH_01 / HH_04)",
            "area_label": area,
            "lon": lon,
            "lat": lat,
            "affected_count": int(sm["failed_clinic_trips"]),
            "cause_summary": (
                f"Heavy monsoon rain overwhelmed low-lying interior drainage links, cutting travel speed "
                f"and pushing clinic failure rate to {sm['fail_rate_pct']}% with {sm['ambulance_blocked_edges']} blocked lane(s)."
            ),
            "evidence": {
                "fail_rate_pct": sm["fail_rate_pct"],
                "p90_travel_min": sm["p90_travel_all_min"],
                "ambulance_blocked_edges": sm["ambulance_blocked_edges"],
                "est_water_demand_kld": sm["est_water_demand_kld"],
            },
            "zone_geojson": _build_zone_geojson(lon, lat, 420.0, "#0284c7", "Drainage Flood Zone", edges),
            "run_id": run_id,
            "status": "OPEN",
        }

    elif req.fault_type == "traffic_gridlock":
        run_id, res, probs, _ = _execute_real_run(used_version_id, "evening_peak", "clear", "housing_surge", seed=42, num_days=2)
        bns = res["edge_bottlenecks"]
        top_bn = bns[0] if bns else None
        lon = float(top_bn["mid_lon"]) if top_bn else city["center"]["lon"]
        lat = float(top_bn["mid_lat"]) if top_bn else city["center"]["lat"]
        sm = res["summary_metrics"]
        inc = {
            "id": f"INC_TRF_{uuid.uuid4().hex[:6].upper()}",
            "sim_day": 2,
            "sim_time_label": "Day 2 • 17:45 (Peak Rush Surge)",
            "event_type": "TRAFFIC_GRIDLOCK",
            "severity": "HIGH" if sm["ambulance_blocked_edges"] > 0 else "MEDIUM",
            "title": "Road Gridlock & Parent-Child Pickup Cascade",
            "reporter_name": "Priya Sen & Vikram Mitra",
            "reporter_role": "Working Parent & Ambulance Paramedic",
            "area_label": "NH12 / Behala Arterial Cross-Lane",
            "lon": lon,
            "lat": lat,
            "affected_count": int(sm["cascade_missed_pickups"] + sm["ambulance_blocked_edges"] * 12),
            "cause_summary": (
                f"Evening congestion saturated {len(bns)} road link(s) "
                f"(peak V/C={top_bn['vc_ratio'] if top_bn else 'high'}), triggering "
                f"{sm['cascade_missed_pickups']} missed school pickup cascade(s) and {sm['ambulance_blocked_edges']} blocked lane(s)."
            ),
            "evidence": {
                "bottleneck_edges": len(bns),
                "peak_vc_ratio": top_bn["vc_ratio"] if top_bn else 0,
                "cascade_missed_pickups": sm["cascade_missed_pickups"],
                "ambulance_blocked_edges": sm["ambulance_blocked_edges"],
                "p90_travel_min": sm["p90_travel_all_min"],
            },
            "zone_geojson": _build_zone_geojson(lon, lat, 360.0, "#f59e0b", "Traffic Gridlock Corridor", bns),
            "run_id": run_id,
            "status": "OPEN",
        }

    elif req.fault_type == "hospital_disconnect":
        run_id, res, probs, _ = _execute_real_run(used_version_id, "night", "monsoon_rain", "aging_ward", seed=42, num_days=2)
        target_p = probs[0] if probs else None
        lon = float(target_p["center_lon"]) if target_p else 88.308
        lat = float(target_p["center_lat"]) if target_p else 22.492
        sm = res["summary_metrics"]
        inc = {
            "id": f"INC_HSP_{uuid.uuid4().hex[:6].upper()}",
            "sim_day": 3,
            "sim_time_label": "Day 3 • 22:30 (Night Clinic Lock)",
            "event_type": "HOSPITAL_DISCONNECT",
            "severity": "CRITICAL",
            "title": "Hospital Disconnect — Daytime UPHCs Closed",
            "reporter_name": "Ananya Das & Bimal Roy",
            "reporter_role": "Maternal Care & Elder Chronic-Care",
            "area_label": "West Behala Catchment (Disconnected)",
            "lon": lon,
            "lat": lat,
            "affected_count": int(sm["failed_clinic_trips"]),
            "cause_summary": (
                f"Only {sm['open_clinics']}/{sm['total_clinics']} healthcare facility open after 17:30; "
                f"fail rate jumped to {sm['fail_rate_pct']}% (vulnerable P90={sm['p90_vulnerable_min']} min, "
                f"{sm['escort_unavailable_events']} escort-blocked trips)."
            ),
            "evidence": {
                "open_clinics": f"{sm['open_clinics']}/{sm['total_clinics']}",
                "fail_rate_pct": sm["fail_rate_pct"],
                "p90_vulnerable_min": sm["p90_vulnerable_min"],
                "escort_unavailable_events": sm["escort_unavailable_events"],
            },
            "zone_geojson": _build_zone_geojson(lon, lat, 520.0, "#ef4444", "Hospital Disconnect Zone", res["edge_bottlenecks"][:6]),
            "run_id": run_id,
            "status": "OPEN",
        }

    else:  # architect_surge
        lon = float(req.lon or (city["center"]["lon"] - 0.0055))
        lat = float(req.lat or (city["center"]["lat"] + 0.0042))
        tower = CityPOI(
            id=f"RES_ARCH_{uuid.uuid4().hex[:4].upper()}",
            name=f"Architect High-Rise (+200 Flats)",
            semantic_type="residential",
            lon=lon,
            lat=lat,
            population_slots=180,
            is_24x7=False,
            provenance="SCENARIO_PARAM",
        )
        patch = CityPatch(
            version_tag=f"v+ArchTower ({tower.id[-4:]})",
            description=f"Architect stress test tower placed at ({lat:.4f}, {lon:.4f})",
            add_pois=[tower],
        )
        patched_city = apply_city_patch(city, patch)
        used_version_id = f"v_{uuid.uuid4().hex[:8]}"
        repo.create_version(
            version_id=used_version_id, city_id=ver["city_id"], parent_version_id=ver["id"],
            version_tag=patch.version_tag, description=patch.description,
            city_dict=patched_city, patch_dict=patch.model_dump(), config_hash=compute_config_hash(patched_city),
        )
        run_id, res, probs, _ = _execute_real_run(used_version_id, "evening_peak", "monsoon_rain", "housing_surge", seed=42, num_days=2)
        sm = res["summary_metrics"]
        inc = {
            "id": f"INC_ARC_{uuid.uuid4().hex[:6].upper()}",
            "sim_day": 4,
            "sim_time_label": "Day 4 • Proposed Plan Stress Test",
            "event_type": "ARCHITECT_SURGE",
            "severity": "HIGH" if sm["fail_rate_pct"] > 25 else "MEDIUM",
            "title": "Architect Plan Overload: +200 Flats Stress Test",
            "reporter_name": "Living City QA Engine",
            "reporter_role": "Pre-Construction Stress Audit",
            "area_label": f"Proposed Site ({lat:.4f}, {lon:.4f})",
            "lon": lon,
            "lat": lat,
            "affected_count": int(sm["failed_clinic_trips"]),
            "cause_summary": (
                f"Adding a high-rise here pushes estimated water/drainage load to {sm['est_water_demand_kld']} KLD "
                f"(CPHEEO 135 LPCD proxy), fail rate {sm['fail_rate_pct']}%, and "
                f"{len(res['utility_report'].get('overloaded_residential_blocks', []))} overloaded block(s)."
            ),
            "evidence": {
                "est_water_demand_kld": sm["est_water_demand_kld"],
                "fail_rate_pct": sm["fail_rate_pct"],
                "overloaded_clinics": len(sm["overloaded_clinics"]),
                "ambulance_blocked_edges": sm["ambulance_blocked_edges"],
                "new_version_id": used_version_id,
            },
            "zone_geojson": _build_zone_geojson(lon, lat, 400.0, "#a855f7", "Architect High-Rise Impact", res["edge_bottlenecks"][:6]),
            "run_id": run_id,
            "status": "OPEN",
        }

    repo.save_incident(inc)
    return {"incident": inc, "run_id": run_id, "version_id": used_version_id, "qa_status": res["qa_status"], "summary_metrics": res["summary_metrics"]}


@router.post("/incidents/fast-forward")
def fast_forward_days(req: FastForwardRequest):
    """Compress a realistic 7-day Kolkata schedule into seconds & archive real citizen reports in SQLite."""
    ver = repo.get_version(req.version_id)
    if not ver:
        raise HTTPException(status_code=404, detail=f"Version '{req.version_id}' not found.")
    city = ver["city"]
    days = min(max(req.days, 1), 7)

    # Realistic multi-day urban episodes (rotates day/night & weather shocks so laptop never stays on 24x7!)
    episodes: list[tuple[int, str, TimeSlot, WeatherMode, str, str, str, str]] = [
        (1, "08:30 Morning Rush", "morning_rush", "clear", "baseline", "TRAFFIC_GRIDLOCK", "Priya Sen", "Working Parent (HH_01)"),
        (2, "13:15 Summer Heatwave", "midday", "heatwave", "aging_ward", "CLINIC_OVERLOAD", "Tapan Paul", "Grocer (HH_08)"),
        (3, "18:20 Monsoon Downpour", "evening_peak", "monsoon_rain", "baseline", "DRAINAGE_FLOOD", "Vikram Mitra", "Ambulance Paramedic (HH_07)"),
        (4, "22:30 Night Lockout", "night", "clear", "maternal_priority", "HOSPITAL_DISCONNECT", "Ananya Das", "Expecting Mother (HH_03)"),
        (5, "18:40 Weekend Housing Surge", "evening_peak", "clear", "housing_surge", "TRAFFIC_GRIDLOCK", "Meera Ghosh", "Teacher (HH_04)"),
        (6, "23:10 Storm + Night Closure", "night", "monsoon_rain", "aging_ward", "HOSPITAL_DISCONNECT", "Bimal Roy", "Retired BP Patient (HH_02)"),
        (7, "08:15 School Bell Peak", "morning_rush", "monsoon_rain", "baseline", "HOUSEHOLD_CASCADE", "Aarav Ghosh", "School Student (HH_04)"),
    ][:days]

    created: list[dict[str, Any]] = []
    for day_num, time_lbl, tslot, wmode, pack_id, etype, rname, rrole in episodes:
        run_id, res, probs, _ = _execute_real_run(req.version_id, tslot, wmode, pack_id, seed=40 + day_num, num_days=1)
        sm = res["summary_metrics"]
        if etype == "DRAINAGE_FLOOD":
            lon, lat, area, edges = _find_low_lying_hotspot(city)
            color = "#0284c7"
        elif etype == "TRAFFIC_GRIDLOCK" and res["edge_bottlenecks"]:
            bn = res["edge_bottlenecks"][0]
            lon, lat, area, edges = float(bn["mid_lon"]), float(bn["mid_lat"]), "Saturated Behala Lane", res["edge_bottlenecks"][:6]
            color = "#f59e0b"
        elif probs:
            lon, lat = float(probs[0]["center_lon"]), float(probs[0]["center_lat"])
            area = probs[0]["title"][:44]
            edges = res["edge_bottlenecks"][:5]
            color = "#ef4444" if etype == "HOSPITAL_DISCONNECT" else "#f97316"
        else:
            lon, lat, area, edges = city["center"]["lon"], city["center"]["lat"], "Behala Central", []
            color = "#14b8a6"

        sev = "CRITICAL" if sm["fail_rate_pct"] >= 45 else ("HIGH" if sm["fail_rate_pct"] >= 20 else "MEDIUM")
        inc = {
            "id": f"FF_D{day_num}_{etype[:4]}_{uuid.uuid4().hex[:4].upper()}",
            "sim_day": day_num,
            "sim_time_label": f"Day {day_num} • {time_lbl}",
            "event_type": etype,
            "severity": sev,
            "title": f"{etype.replace('_', ' ').title()} ({wmode.replace('_', ' ')})",
            "reporter_name": rname,
            "reporter_role": rrole,
            "area_label": area,
            "lon": lon,
            "lat": lat,
            "affected_count": int(sm["failed_clinic_trips"]),
            "cause_summary": (
                f"Fast-forwarded Day {day_num} ({time_lbl}, {wmode}): fail rate {sm['fail_rate_pct']}%, "
                f"P90={sm['p90_travel_all_min']}m, open clinics={sm['open_clinics']}/{sm['total_clinics']}, "
                f"water load={sm['est_water_demand_kld']} KLD."
            ),
            "evidence": {
                "qa_status": res["qa_status"],
                "fail_rate_pct": sm["fail_rate_pct"],
                "p90_travel_min": sm["p90_travel_all_min"],
                "open_clinics": f"{sm['open_clinics']}/{sm['total_clinics']}",
                "cascade_missed_pickups": sm["cascade_missed_pickups"],
                "ambulance_blocked_edges": sm["ambulance_blocked_edges"],
            },
            "zone_geojson": _build_zone_geojson(lon, lat, 390.0, color, f"Day {day_num}: {etype.replace('_', ' ')}", edges),
            "run_id": run_id,
            "status": "OPEN",
        }
        repo.save_incident(inc)
        created.append(inc)

    return {
        "days_simulated": days,
        "incidents_logged": len(created),
        "latest_run_id": created[-1]["run_id"] if created else None,
        "incidents": created,
    }


@router.get("/planner/memory")
def get_planner_memory():
    lessons = repo.list_planner_lessons(limit=50)
    return {
        "total_lessons": len(lessons),
        "guidelines_count": sum(1 for x in lessons if x["source"] == "DESIGN_GUIDELINE"),
        "simulated_lessons_count": sum(1 for x in lessons if x["source"] == "SIMULATED_LESSON"),
        "human_feedback_count": sum(1 for x in lessons if x["source"] == "HUMAN_FEEDBACK"),
        "lessons": lessons,
    }


@router.post("/planner/record-lesson")
def record_lesson(req: RecordLessonRequest):
    lid = repo.add_planner_lesson(
        domain=req.domain,
        source=req.source,
        title=req.title,
        problem_pattern=req.problem_pattern,
        intervention_type=req.intervention_type,
        measured_delta=req.measured_delta,
        verdict=req.verdict,
        lesson_text=req.lesson_text,
    )
    return {"lesson_id": lid, "status": "SAVED_TO_PLANNER_MEMORY"}


@router.post("/planner/advise")
def advise_city_design(req: PlannerAdviseRequest):
    """Trained Parent Urban Planner Agent: retrieves real episodic lessons + URDPFI/CPHEEO guidelines."""
    lessons = repo.list_planner_lessons(domain=req.domain, limit=8)
    incident = next((x for x in repo.list_incidents(40) if x["id"] == req.incident_id), None) if req.incident_id else None
    context = req.problem_summary or (incident["cause_summary"] if incident else "Improve Behala resilience across drainage, traffic & 24x7 healthcare.")
    domain = incident["event_type"].lower() if incident else req.domain

    lesson_lines = "\n".join(
        f"- [L{x['id']} | {x['source']} | {x['verdict']}] {x['title']}: {x['lesson_text']}"
        for x in lessons[:6]
    )

    llm_json, provider, fb = call_free_llm_json(
        system_prompt=(
            "You are the Parent Chief Urban Planner Agent trained on Kolkata/CPHEEO/IPHS guidelines "
            "and past simulated lessons. Output STRICT JSON: "
            '{"plan_title": str, "priority_actions": [{"action": str, "why_it_beats_alternatives": str, "cost_tier": "LOW|MEDIUM|HIGH", "cited_lesson": str}], "warnings": [str]}. '
            "Only cite lessons like L1, L2 that appear in the prompt. Never fabricate Rupee amounts or fake stats."
        ),
        user_prompt=f"Domain: {domain}\nActive Problem: {context}\nRetrieved Memory:\n{lesson_lines}",
        force_deterministic=False,
    )

    if llm_json and isinstance(llm_json.get("priority_actions"), list):
        return {
            "provider": provider,
            "fallback_used": fb,
            "memory_retrieved_count": len(lessons),
            "cited_lessons": lessons[:4],
            "plan_title": str(llm_json.get("plan_title", "Evidence-Grounded Behala Action Plan")),
            "priority_actions": llm_json["priority_actions"][:4],
            "warnings": [str(w) for w in llm_json.get("warnings", [])][:3],
        }

    # Deterministic fallback grounded directly in retrieved SQLite memory
    actions = []
    for l in lessons[:3]:
        actions.append({
            "action": l["title"],
            "why_it_beats_alternatives": l["lesson_text"],
            "cost_tier": "LOW" if l["intervention_type"] in ("ENABLE_24X7", "AMBULANCE_CORRIDOR", "SCHOOL_STAGGER") else "MEDIUM",
            "cited_lesson": f"L{l['id']} ({l['source']})",
        })
    return {
        "provider": "deterministic-rag",
        "fallback_used": True,
        "memory_retrieved_count": len(lessons),
        "cited_lessons": lessons[:4],
        "plan_title": f"Memory-Guided Urban Design Plan ({domain.replace('_', ' ').title()})",
        "priority_actions": actions,
        "warnings": ["Re-run counterfactual simulation before committing any real-world construction."],
    }
