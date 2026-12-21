"""Deterministic multi-day ABM runner v3.0:
- Real Parent <-> Child school escort coupling & trip-chain cascade failures
- Real Caregiver <-> Elderly / Maternal escort unavailability checks
- Narrow-lane ambulance blockage (BPR saturation on non-arterial edges)
- Clinic & School capacity overload + Empty/Underutilized Shell detection
- CPHEEO 135 LPCD Water/Utility demand stress proxy for residential growth
- Affordability / transport displacement burden metric
- 0 LLM calls per resident tick!
"""
from __future__ import annotations

import hashlib
import json
import math
import random
import time
from collections import defaultdict
from typing import Any
import numpy as np

from app.schemas.contract import RoleProfile, RoleSwap, StressPack, TimeSlot, WeatherMode
from app.sim.conditions import TIME_SLOTS, WEATHER_MODES, describe_conditions
from app.sim.graph import build_nx_graph, haversine_m
from app.sim.population import AgentState, deploy_population
from app.sim.queues import compute_clinic_load_summary, compute_queue_wait_min, is_facility_open
from app.sim.routing import RoutingIndex, bpr_travel_time


def _mnl_pick(rng: random.Random, options: list[tuple[Any, float]]) -> Any:
    if len(options) == 1:
        return options[0][0]
    mx = max(v for _, v in options)
    exps = [math.exp(max(v - mx, -20.0)) for _, v in options]
    return rng.choices([o for o, _ in options], weights=exps, k=1)[0]


def _interpolate_waypoints(wps: list[tuple[float, float]], frac: float) -> tuple[float, float]:
    if not wps:
        return (88.313, 22.489)
    if len(wps) == 1 or frac <= 0.0:
        return wps[0]
    if frac >= 1.0:
        return wps[-1]
    seg_f = frac * (len(wps) - 1)
    idx = min(int(seg_f), len(wps) - 2)
    t = seg_f - idx
    return (
        round(wps[idx][0] + (wps[idx + 1][0] - wps[idx][0]) * t, 6),
        round(wps[idx][1] + (wps[idx + 1][1] - wps[idx][1]) * t, 6),
    )


def _compute_edge_bottlenecks(
    city: dict[str, Any],
    edge_volumes: dict[str, float],
    ts_mult: float,
    num_days: int,
) -> list[dict[str, Any]]:
    nmap = {n["id"]: n for n in city["nodes"]}
    bottlenecks: list[dict[str, Any]] = []
    for e in city["edges"]:
        eid = e["id"]
        vol_day = edge_volumes.get(eid, 0.0) / max(num_days, 1)
        cap = max(float(e.get("capacity_per_15m", 16.0)), 1.0)
        vc = round((vol_day * ts_mult * 0.45) / cap, 2)
        if vc < 0.75:
            continue
        is_narrow = (e.get("edge_type") == "footpath") or (not e.get("is_arterial", False))
        ambulance_blocked = bool(is_narrow and vc >= 1.15)
        u, v = nmap[e["from"]], nmap[e["to"]]
        bpr_factor = round(bpr_travel_time(1.0, min(vc, 2.2), 1.0), 2)
        bottlenecks.append({
            "edge_id": eid,
            "edge_type": e.get("edge_type", "road"),
            "is_arterial": bool(e.get("is_arterial", False)),
            "low_lying": bool(e.get("low_lying", False)),
            "vc_ratio": vc,
            "bpr_delay_factor": bpr_factor,
            "ambulance_blocked": ambulance_blocked,
            "from_coord": [u["lon"], u["lat"]],
            "to_coord": [v["lon"], v["lat"]],
            "mid_lon": round((u["lon"] + v["lon"]) / 2, 6),
            "mid_lat": round((u["lat"] + v["lat"]) / 2, 6),
        })
    return sorted(bottlenecks, key=lambda x: (x["ambulance_blocked"], x["vc_ratio"]), reverse=True)[:12]


def _compute_utility_report(
    city: dict[str, Any],
    agents: list[AgentState],
    extra_residents: int,
) -> dict[str, Any]:
    """CPHEEO India standard 135 LPCD urban water supply proxy + residential slot pressure."""
    res_pois = [p for p in city["pois"] if p["semantic_type"] == "residential"]
    counts: dict[str, int] = defaultdict(int)
    for a in agents:
        counts[a.home_poi_id] += 1
    # Baseline capacity = declared residential population_slots (proxy units scaled to synthetic cohort)
    overloaded_blocks = []
    total_lpcd_kld = 0.0
    baseline_slots = 0
    for rp in res_pois:
        slots = max(int(rp.get("population_slots") or 80), 1)
        occ = counts[rp["id"]]
        baseline_slots += slots
        # Each synthetic agent represents ~10 real residents for KLD scale estimate (explicitly tagged proxy!)
        est_kld = round((occ * 10 * 135.0) / 1000.0, 1)
        total_lpcd_kld += est_kld
        util = round(occ / slots, 2)
        if util > 1.15:
            overloaded_blocks.append({
                "poi_id": rp["id"],
                "name": rp["name"],
                "lon": rp["lon"],
                "lat": rp["lat"],
                "synthetic_agents": occ,
                "designed_slots": slots,
                "density_ratio": util,
                "est_water_demand_kld": est_kld,
            })
    return {
        "standard_basis": "CPHEEO India Urban Norm — 135 LPCD (litres/person/day) proxy",
        "scale_factor_note": "1 synthetic agent ≈ 10 real residents (indicative relative stress metric)",
        "total_synthetic_agents": len(agents),
        "baseline_slots_total": baseline_slots,
        "extra_surge_residents": extra_residents,
        "total_est_water_kld": round(total_lpcd_kld, 1),
        "overloaded_residential_blocks": overloaded_blocks,
        "provenance": "SCENARIO_PARAM",
    }


def run_simulation(
    city: dict[str, Any],
    roles: list[RoleProfile],
    stress_pack: StressPack,
    seed: int = 42,
    num_days: int = 3,
    num_agents: int = 500,
    time_slot: TimeSlot = "morning_rush",
    weather_mode: WeatherMode = "clear",
    custom_role_swaps: list[RoleSwap] | None = None,
) -> dict[str, Any]:
    t0 = time.perf_counter()
    rng = random.Random(seed)
    ts = TIME_SLOTS[time_slot]
    wm = WEATHER_MODES[weather_mode]
    roles_map = {r.role_id: r for r in roles}
    role_idx_map = {r.role_id: i for i, r in enumerate(roles)}

    graph = build_nx_graph(city)
    router = RoutingIndex(graph, city, ts, wm)
    agents, households = deploy_population(
        city, roles_map, stress_pack, num_agents=num_agents, seed=seed, custom_role_swaps=custom_role_swaps
    )
    ag_by_id = {a.agent_id: a for a in agents}

    health_pois = [p for p in city["pois"] if p["semantic_type"] in ("clinic", "hospital")]
    open_health_pois = [p for p in health_pois if is_facility_open(p, ts)]
    school_pois = [p for p in city["pois"] if p["semantic_type"] == "school"]
    other_pois_by_type: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for p in city["pois"]:
        if p["semantic_type"] not in ("residential", "clinic", "hospital"):
            other_pois_by_type[p["semantic_type"]].append(p)

    events: list[dict[str, Any]] = []
    peak_clinic_arrivals: dict[str, float] = defaultdict(float)
    peak_school_arrivals: dict[str, float] = defaultdict(float)
    edge_volumes: dict[str, float] = defaultdict(float)
    day1_trips: list[dict[str, Any]] = []
    cascade_count = 0
    escort_fail_count = 0
    affordability_risk_count = 0

    for day in range(1, num_days + 1):
        daily_clinic_counts: dict[str, float] = defaultdict(float)
        daily_school_counts: dict[str, float] = defaultdict(float)
        planned_trips: list[dict[str, Any]] = []
        parent_delayed_today: set[str] = set()
        caregiver_busy_today: set[str] = set()

        # Pass 1: Adult & coupled household scheduling (parent goes FIRST so child sees delay cascade!)
        ordered_agents = sorted(agents, key=lambda a: 1 if a.parent_agent_id or a.caregiver_agent_id else 0)
        for ag in ordered_agents:
            role = ag.role
            is_vuln = role.priority_tier == "vulnerable"
            depart_base = (ts.start_hour % 24) * 60 + rng.randint(10, 165)
            depart_min = max(0, min(1400, int(depart_base - ag.depart_buffer_min)))

            # Real night/weather ESCORT dependency check
            if ag.escort_required and ag.caregiver_agent_id:
                cg = ag_by_id.get(ag.caregiver_agent_id)
                if cg and (ts.only_24x7_open or wm.mode == "monsoon_rain") and ag.caregiver_agent_id in caregiver_busy_today:
                    escort_fail_count += 1
                    events.append({
                        "agent_id": ag.agent_id, "role_id": ag.role_id, "sim_day": day,
                        "depart_min": depart_min, "activity": "clinic", "dest_poi_id": None,
                        "mode": "none", "travel_min": 0.0, "wait_min": 0.0, "cost_inr": 0.0,
                        "route_len_m": 0.0, "euclidean_m": 0.0, "failed": True,
                        "reason": "ESCORT_UNAVAILABLE",
                    })
                    continue

            # Real Parent <-> Child coupled school drop/pickup trip chain!
            if ag.role_id == "child_student" and ag.parent_agent_id and not ts.only_24x7_open and school_pois:
                dest = rng.choice(school_pois)
                daily_school_counts[dest["id"]] += 1.0
                modes = router.estimate_mode_trip(
                    ag.home_node_id, dest["id"], role.walk_speed_mps, role.max_walk_dist_m, True, edge_volumes
                )
                if not modes:
                    continue
                mode, m_info = min(modes.items(), key=lambda kv: kv[1]["travel_min"])
                for eid in router.edge_ids_on_route(ag.home_node_id, dest["id"]):
                    edge_volumes[eid] += 0.30
                eucl = round(haversine_m(ag.home_lon, ag.home_lat, dest["lon"], dest["lat"]), 1)
                delayed_by_parent = ag.parent_agent_id in parent_delayed_today
                failed = delayed_by_parent or m_info["phys_m"] > 1100 and mode == "walk"
                reason = "CASCADE_MISSED_PICKUP" if delayed_by_parent else ("TRAVEL_OVER_CAP" if failed else "OK")
                if delayed_by_parent:
                    cascade_count += 1
                events.append({
                    "agent_id": ag.agent_id, "role_id": ag.role_id, "sim_day": day,
                    "depart_min": depart_min, "activity": "school_escort", "dest_poi_id": dest["id"],
                    "mode": mode, "travel_min": round(m_info["travel_min"], 2), "wait_min": 2.0,
                    "cost_inr": round(m_info["cost_inr"], 1),
                    "route_len_m": round(max(m_info["phys_m"], eucl), 1), "euclidean_m": eucl,
                    "failed": failed, "reason": reason,
                })
                if day == 1:
                    day1_trips.append({
                        "ag": ag, "depart_min": depart_min, "travel_min": max(m_info["travel_min"], 4.0),
                        "wait_min": 2.0, "failed": failed,
                        "wps": router.waypoints(ag.home_node_id, dest["id"]),
                        "dest_lon": dest["lon"], "dest_lat": dest["lat"],
                    })
                continue

            # Standard multi-activity decision (realistic calibration so Morning Clear starts WARN/PASS!)
            h_prob = min(0.88, role.activity_weights.get("clinic", 0.16) * wm.health_demand_mult * ts.demand_mult)
            if rng.random() < h_prob:
                activity = "clinic"
            else:
                # Real-world schedule guard: schools are closed at night!
                alts = [
                    (k, v)
                    for k, v in role.activity_weights.items()
                    if k != "clinic"
                    and other_pois_by_type.get(k)
                    and not (ts.only_24x7_open and k == "school")
                ]
                activity = rng.choices([k for k, _ in alts], weights=[max(v, 0.05) for _, v in alts], k=1)[0] if alts else "clinic"

            if activity == "clinic":
                if not open_health_pois:
                    planned_trips.append({
                        "ag": ag, "day": day, "depart_min": depart_min, "activity": activity,
                        "dest": None, "mode": "none", "travel_min": 0.0, "cost_inr": 0.0,
                        "phys_m": 0.0, "eucl_m": 0.0, "closed": True,
                    })
                    continue
                scored = []
                for p in open_health_pois:
                    modes = router.estimate_mode_trip(
                        ag.home_node_id, p["id"], role.walk_speed_mps, role.max_walk_dist_m, is_vuln, edge_volumes
                    )
                    if not modes:
                        continue
                    best_mode, m_info = min(
                        modes.items(),
                        key=lambda kv: kv[1]["travel_min"] * 0.65 + kv[1]["cost_inr"] * 0.25,
                    )
                    trust = ag.trust_scores.get(p["id"], 0.75)
                    util = -0.18 * m_info["travel_min"] - 0.06 * m_info["cost_inr"] + 1.8 * trust
                    scored.append(((p, best_mode, m_info), util))
                if not scored:
                    continue
                dest, mode, m_info = _mnl_pick(rng, scored)
                daily_clinic_counts[dest["id"]] += 1.0
                for eid in router.edge_ids_on_route(ag.home_node_id, dest["id"]):
                    edge_volumes[eid] += 0.42
                eucl = round(haversine_m(ag.home_lon, ag.home_lat, dest["lon"], dest["lat"]), 1)
                planned_trips.append({
                    "ag": ag, "day": day, "depart_min": depart_min, "activity": activity,
                    "dest": dest, "mode": mode, "travel_min": m_info["travel_min"],
                    "cost_inr": m_info["cost_inr"], "phys_m": m_info["phys_m"],
                    "eucl_m": eucl, "closed": False,
                })
            else:
                dest = rng.choice(other_pois_by_type[activity])
                if activity == "school":
                    daily_school_counts[dest["id"]] += 1.0
                modes = router.estimate_mode_trip(
                    ag.home_node_id, dest["id"], role.walk_speed_mps, role.max_walk_dist_m, is_vuln, edge_volumes
                )
                if not modes:
                    continue
                mode, m_info = min(modes.items(), key=lambda kv: kv[1]["travel_min"] * 0.6 + kv[1]["cost_inr"] * 0.25)
                for eid in router.edge_ids_on_route(ag.home_node_id, dest["id"]):
                    edge_volumes[eid] += 0.30
                eucl = round(haversine_m(ag.home_lon, ag.home_lat, dest["lon"], dest["lat"]), 1)
                # Mark caregiver busy / parent delayed when work/commute experiences heavy BPR delay
                if m_info["travel_min"] > 17.0 and ag.child_agent_ids:
                    parent_delayed_today.add(ag.agent_id)
                if activity == "workplace" and m_info["travel_min"] > 14.0 and ag.dependent_agent_ids:
                    caregiver_busy_today.add(ag.agent_id)
                planned_trips.append({
                    "ag": ag, "day": day, "depart_min": depart_min, "activity": activity,
                    "dest": dest, "mode": mode, "travel_min": m_info["travel_min"],
                    "cost_inr": m_info["cost_inr"], "phys_m": m_info["phys_m"],
                    "eucl_m": eucl, "closed": False,
                })

        slot_hours = max(ts.end_hour - ts.start_hour, 2) * 0.85
        for pid, cnt in daily_clinic_counts.items():
            hr_rate = cnt / slot_hours
            if hr_rate > peak_clinic_arrivals[pid]:
                peak_clinic_arrivals[pid] = hr_rate
        for pid, cnt in daily_school_counts.items():
            if cnt > peak_school_arrivals[pid]:
                peak_school_arrivals[pid] = cnt

        # Pass 2: Evaluate queues, affordability, failures & memory updates
        for tr in planned_trips:
            ag = tr["ag"]
            dest = tr["dest"]
            if tr["closed"] or dest is None:
                failed, reason, wait_min, dest_id = True, "ALL_CLINICS_CLOSED", 0.0, None
            else:
                dest_id = dest["id"]
                if tr["activity"] == "clinic":
                    hr_rate = daily_clinic_counts[dest_id] / max(slot_hours, 1.8)
                    wait_min = compute_queue_wait_min(hr_rate, float(dest.get("capacity_per_hr") or 18.0))
                else:
                    wait_min = 2.0

                if tr["cost_inr"] > ag.role.daily_budget_inr * 0.65:
                    affordability_risk_count += 1

                if tr["activity"] == "clinic" and tr["travel_min"] > ag.health_cap_min:
                    failed, reason = True, "TRAVEL_OVER_CAP"
                elif tr["activity"] == "clinic" and wait_min > 25.0:
                    failed, reason = True, "WAIT_OVER_CAP"
                elif tr["cost_inr"] > ag.role.daily_budget_inr:
                    failed, reason = True, "BUDGET_EXCEEDED"
                elif tr["activity"] == "clinic" and (
                    tr["travel_min"] > ag.health_cap_min * 0.85 or wait_min > 18.0
                ):
                    failed, reason = False, "DEGRADED_ACCESS"
                else:
                    failed, reason = False, "OK"

                if failed and ag.child_agent_ids:
                    parent_delayed_today.add(ag.agent_id)
                s_val = 0.0 if failed else (0.35 if reason == "DEGRADED_ACCESS" else 1.0)
                ag.trust_scores[dest_id] = round(0.7 * ag.trust_scores.get(dest_id, 0.75) + 0.3 * s_val, 3)
                if failed:
                    ag.depart_buffer_min = min(20.0, ag.depart_buffer_min + 5.0)

            events.append({
                "agent_id": ag.agent_id, "role_id": ag.role_id, "sim_day": day,
                "depart_min": tr["depart_min"], "activity": tr["activity"], "dest_poi_id": dest_id,
                "mode": tr["mode"], "travel_min": round(tr["travel_min"], 2),
                "wait_min": round(wait_min, 2), "cost_inr": round(tr["cost_inr"], 1),
                "route_len_m": round(max(tr["phys_m"], tr["eucl_m"]), 1),
                "euclidean_m": round(tr["eucl_m"], 1), "failed": failed, "reason": reason,
            })
            if day == 1 and dest is not None:
                day1_trips.append({
                    "ag": ag, "depart_min": tr["depart_min"],
                    "travel_min": max(tr["travel_min"], 4.0), "wait_min": wait_min,
                    "failed": failed, "wps": router.waypoints(ag.home_node_id, dest["id"]),
                    "dest_lon": dest["lon"], "dest_lat": dest["lat"],
                })

    # Compact day-1 replay frames
    frames_day1: list[dict[str, Any]] = []
    trip_by_idx = {t["ag"].idx: t for t in day1_trips}
    start_m = (ts.start_hour % 24) * 60
    for offset in range(0, 241, 10):
        cur_m = (start_m + offset) % 1440
        frame_agents: list[list[float | int]] = []
        for ag in agents:
            tr = trip_by_idx.get(ag.idx)
            r_idx = role_idx_map[ag.role_id]
            if not tr:
                frame_agents.append([ag.idx, ag.home_lon, ag.home_lat, 0, r_idx])
                continue
            dt = cur_m - tr["depart_min"]
            if dt < -400:
                dt += 1440
            if dt < 0:
                frame_agents.append([ag.idx, ag.home_lon, ag.home_lat, 0, r_idx])
            elif dt < tr["travel_min"]:
                lon, lat = _interpolate_waypoints(tr["wps"], dt / max(tr["travel_min"], 1.0))
                frame_agents.append([ag.idx, lon, lat, 1, r_idx])
            elif dt < tr["travel_min"] + tr["wait_min"]:
                frame_agents.append([ag.idx, tr["dest_lon"], tr["dest_lat"], 4 if tr["failed"] else 3, r_idx])
            elif dt < tr["travel_min"] + tr["wait_min"] + 35:
                frame_agents.append([ag.idx, tr["dest_lon"], tr["dest_lat"], 4 if tr["failed"] else 2, r_idx])
            else:
                frame_agents.append([ag.idx, ag.home_lon, ag.home_lat, 4 if tr["failed"] else 0, r_idx])
        frames_day1.append({"sim_minute": cur_m, "agents": frame_agents})

    # Compute rich multi-domain summaries
    clinic_events = [e for e in events if e["activity"] == "clinic"]
    vuln_roles = {r.role_id for r in roles if r.priority_tier == "vulnerable"}
    vuln_clinic = [e for e in clinic_events if e["role_id"] in vuln_roles]
    std_clinic = [e for e in clinic_events if e["role_id"] not in vuln_roles]

    all_t = [e["travel_min"] + e["wait_min"] for e in clinic_events] or [0.0]
    all_travel = [e["travel_min"] for e in clinic_events] or [0.0]
    vuln_t = [e["travel_min"] for e in vuln_clinic] or [0.0]
    std_t = [e["travel_min"] for e in std_clinic] or [0.0]
    fail_rate = (sum(1 for e in clinic_events if e["failed"]) / len(clinic_events)) * 100.0 if clinic_events else 0.0
    pct_15 = (sum(1 for x in all_travel if x <= 15.0) / len(all_travel)) * 100.0 if all_travel else 0.0
    vuln_p90 = float(np.percentile(vuln_t, 90))
    std_p90 = float(np.percentile(std_t, 90))
    equity_gap = round(vuln_p90 / max(std_p90, 1.0), 2)

    clinic_loads = compute_clinic_load_summary(health_pois, peak_clinic_arrivals, ts)
    # Tag empty/underutilized shells (<20% utilization when open & daytime!)
    for cid, cinfo in clinic_loads.items():
        cinfo["empty_shell_risk"] = bool(cinfo["is_open"] and cinfo["utilization"] < 0.20)

    school_loads = {}
    for sp in school_pois:
        sid = sp["id"]
        cap = max(float(sp.get("capacity_per_hr") or 120.0) * 0.45, 25.0)
        arr = round(float(peak_school_arrivals.get(sid, 0.0)), 1)
        util = round(arr / cap, 2)
        school_loads[sid] = {
            "id": sid, "name": sp["name"], "peak_students": arr,
            "effective_capacity": round(cap, 1), "utilization": util,
            "overloaded": bool(util > 1.0),
        }

    edge_bottlenecks = _compute_edge_bottlenecks(city, edge_volumes, ts.traffic_mult, num_days)
    amb_blocked = sum(1 for eb in edge_bottlenecks if eb["ambulance_blocked"])
    utility_report = _compute_utility_report(city, agents, stress_pack.extra_residents)
    max_util = max((c["utilization"] for c in clinic_loads.values()), default=0.0)

    if fail_rate > 25.0 or max_util > 1.25 or equity_gap > 1.40 or amb_blocked >= 2:
        qa_status = "FAIL"
    elif fail_rate >= 10.0 or max_util > 1.0 or cascade_count >= 5:
        qa_status = "WARN"
    else:
        qa_status = "PASS"

    summary_metrics = {
        "total_agents": len(agents),
        "total_households": len(households),
        "coupled_family_households": sum(1 for h in households if h.household_type in ("nuclear_family", "multigenerational")),
        "total_events": len(events),
        "clinic_trips": len(clinic_events),
        "open_clinics": len(open_health_pois),
        "total_clinics": len(health_pois),
        "failed_clinic_trips": sum(1 for e in clinic_events if e["failed"]),
        "fail_rate_pct": round(fail_rate, 2),
        "pct_within_15min": round(pct_15, 2),
        "mean_travel_min": round(float(np.mean(all_travel)), 2),
        "mean_wait_min": round(float(np.mean([e["wait_min"] for e in clinic_events] or [0.0])), 2),
        "mean_door_to_care_min": round(float(np.mean(all_t)), 2),
        "p90_travel_all_min": round(float(np.percentile(all_travel, 90)), 2),
        "p90_vulnerable_min": round(vuln_p90, 2),
        "p90_standard_min": round(std_p90, 2),
        "equity_gap_ratio": equity_gap,
        "max_clinic_utilization": round(max_util, 3),
        "overloaded_clinics": [cid for cid, c in clinic_loads.items() if c["overloaded"]],
        "cascade_missed_pickups": cascade_count,
        "escort_unavailable_events": escort_fail_count,
        "ambulance_blocked_edges": amb_blocked,
        "affordability_risk_trips": affordability_risk_count,
        "est_water_demand_kld": utility_report["total_est_water_kld"],
    }
    metrics_hash = hashlib.sha256(json.dumps(summary_metrics, sort_keys=True).encode("utf-8")).hexdigest()[:16]
    runtime_ms = int((time.perf_counter() - t0) * 1000)

    return {
        "runtime_ms": runtime_ms,
        "qa_status": qa_status,
        "summary_metrics": summary_metrics,
        "metrics_hash": metrics_hash,
        "conditions": describe_conditions(time_slot, weather_mode),
        "clinic_loads": clinic_loads,
        "facility_loads": {"clinics": clinic_loads, "schools": school_loads},
        "edge_bottlenecks": edge_bottlenecks,
        "households": [h.to_dict() for h in households],
        "utility_report": utility_report,
        "events": events,
        "frames_by_day": {1: frames_day1},
        "agents": agents,
        "router": router,
        "open_health_pois": open_health_pois,
    }
