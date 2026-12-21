"""Urban Problem Discovery Engine v3.0 — 7-Domain Real-World Planning Failure Taxonomy."""
from __future__ import annotations

from collections import Counter, defaultdict
from typing import Any
import numpy as np
from sklearn.cluster import DBSCAN
from app.sim.population import AgentState


def _severity_band(score: float) -> str:
    if score >= 70:
        return "CRITICAL"
    if score >= 45:
        return "HIGH"
    if score >= 25:
        return "MEDIUM"
    return "LOW"


def discover_problems(
    run_id: str,
    city: dict[str, Any],
    agents: list[AgentState],
    events: list[dict[str, Any]],
    db_event_ids: list[int],
    clinic_loads: dict[str, dict[str, Any]],
    facility_loads: dict[str, Any],
    edge_bottlenecks: list[dict[str, Any]],
    utility_report: dict[str, Any],
    conditions: dict[str, Any],
    mean_e2sfca: float,
    heatmap_geojson: dict[str, Any],
) -> list[dict[str, Any]]:
    ag_map = {a.agent_id: a for a in agents}
    failed_all = [(ev, f"EVT_{db_id}") for ev, db_id in zip(events, db_event_ids) if ev["failed"]]
    failed_clinic = [(ev, eid) for ev, eid in failed_all if ev["activity"] == "clinic"]
    cascades = [(ev, eid) for ev, eid in failed_all if ev["reason"] in ("CASCADE_MISSED_PICKUP", "ESCORT_UNAVAILABLE")]

    problems: list[dict[str, Any]] = []

    # 1. Healthcare Spatial Hotspots (DBSCAN)
    if failed_clinic:
        lat0, lon0 = city["center"]["lat"], city["center"]["lon"]
        coords_m = np.array([
            [
                (ag_map[ev["agent_id"]].home_lon - lon0) * 111320.0 * np.cos(np.radians(lat0)),
                (ag_map[ev["agent_id"]].home_lat - lat0) * 111320.0,
            ]
            for ev, _ in failed_clinic
        ])
        labels = DBSCAN(eps=450.0, min_samples=4).fit_predict(coords_m)
        clusters: dict[int, list[tuple[dict[str, Any], str]]] = defaultdict(list)
        for lbl, item in zip(labels, failed_clinic):
            clusters[int(lbl) if lbl >= 0 else -1].append(item)
        ordered = sorted(
            [(cid, items) for cid, items in clusters.items() if len(items) >= 3],
            key=lambda kv: (kv[0] != -1, len(kv[1])),
            reverse=True,
        )[:3]
        for cid, items in ordered:
            affected_ids = {ev["agent_id"] for ev, _ in items}
            affected_ags = [ag_map[aid] for aid in affected_ids]
            vuln_share = sum(1 for a in affected_ags if a.role.priority_tier == "vulnerable") / max(len(affected_ags), 1)
            avg_t = float(np.mean([ev["travel_min"] for ev, _ in items]))
            avg_w = float(np.mean([ev["wait_min"] for ev, _ in items]))
            days_hit = len({ev["sim_day"] for ev, _ in items})
            dom_reason = Counter(ev["reason"] for ev, _ in items).most_common(1)[0][0]
            sev = min(100.0, round(
                0.35 * min(100.0, (len(affected_ags) / max(len(agents), 1)) * 380.0)
                + 0.30 * min(100.0, max(0.0, (avg_t + avg_w - 15.0)) * 3.2)
                + 0.20 * (vuln_share * 100.0)
                + 0.15 * (min(days_hit, 3) / 3.0 * 100.0), 1,
            ))
            titles = {
                "ALL_CLINICS_CLOSED": "Nocturnal Care Desert (Daytime UPHCs Closed)",
                "TRAVEL_OVER_CAP": "Primary-Care Distance & Travel-Time Bottleneck",
                "WAIT_OVER_CAP": "Clinic Queue Overload & Excess Wait",
                "BUDGET_EXCEEDED": "Affordability / Displacement Access Barrier",
                "ESCORT_UNAVAILABLE": "Caregiver Escort Gap (Solo Elderly/Maternal Blocked)",
            }
            problems.append({
                "problem_id": f"PR-{len(problems) + 1:03d}",
                "title": titles.get(dom_reason, "Primary-Care Accessibility Hotspot"),
                "severity_score": sev,
                "severity_band": _severity_band(sev),
                "confidence_band": "HIGH" if len(items) >= 15 and days_hit >= 2 else "MEDIUM",
                "center_lon": round(float(np.mean([a.home_lon for a in affected_ags])), 6),
                "center_lat": round(float(np.mean([a.home_lat for a in affected_ags])), 6),
                "affected_agents": len(affected_ags),
                "linked_event_ids": [eid for _, eid in items[:25]],
                "metrics": {
                    "domain": "HEALTHCARE_EQUITY",
                    "mean_travel_min": round(avg_t, 2),
                    "mean_wait_min": round(avg_w, 2),
                    "vulnerable_share_pct": round(vuln_share * 100.0, 1),
                    "dominant_reason": dom_reason,
                    "repeat_days": days_hit,
                    "mean_e2sfca": mean_e2sfca,
                },
                "provenance": {
                    "OBSERVED_GIS": ["Verified Behala anchor coordinates"],
                    "SYNTHETIC_ASSUMPTION": ["Interior street lattice & UPHC hourly capacity proxies", "Synthetic household locations & walk speeds"],
                    "SCENARIO_PARAM": [f"time_slot={conditions['time_slot']}", f"weather_mode={conditions['weather_mode']}"],
                    "SIMULATED_OUTCOME": [f"affected_agents={len(affected_ags)}", f"dominant_reason={dom_reason}", f"mean_e2sfca={mean_e2sfca}"],
                },
            })

    # 2. Clinic Overload vs 3. Empty Clinic Shell Mismatch
    for oc in [c for c in clinic_loads.values() if c["overloaded"]][:2]:
        poi = next((p for p in city["pois"] if p["id"] == oc["id"]), None)
        if not poi:
            continue
        sev = min(100.0, round(52.0 + max(0.0, oc["utilization"] - 1.0) * 55.0, 1))
        problems.append({
            "problem_id": f"PR-{len(problems) + 1:03d}",
            "title": f"Clinic Capacity Overload — {oc['name']}",
            "severity_score": sev,
            "severity_band": _severity_band(sev),
            "confidence_band": "HIGH",
            "center_lon": poi["lon"], "center_lat": poi["lat"],
            "affected_agents": int(round(oc["peak_arrivals_per_hr"])),
            "linked_event_ids": [eid for ev, eid in failed_clinic if ev["dest_poi_id"] == oc["id"]][:20],
            "metrics": {"domain": "CLINIC_CAPACITY", "utilization_ratio": oc["utilization"], "capacity_per_hr": oc["capacity_per_hr"], "est_wait_min": oc["est_wait_min"]},
            "provenance": {
                "OBSERVED_GIS": [f"Anchor location for {oc['name']}"],
                "SYNTHETIC_ASSUMPTION": [f"Hourly capacity proxy = {oc['capacity_per_hr']}/hr"],
                "SCENARIO_PARAM": [f"time_slot={conditions['time_slot']}", f"weather_mode={conditions['weather_mode']}"],
                "SIMULATED_OUTCOME": [f"utilization={oc['utilization']}", f"est_wait_min={oc['est_wait_min']}"],
            },
        })

    for ec in [c for c in clinic_loads.values() if c.get("empty_shell_risk")][:1]:
        poi = next((p for p in city["pois"] if p["id"] == ec["id"]), None)
        if poi:
            problems.append({
                "problem_id": f"PR-{len(problems) + 1:03d}",
                "title": f"Underutilized / 'Empty Clinic' Shell — {ec['name']}",
                "severity_score": 32.0, "severity_band": "MEDIUM", "confidence_band": "MEDIUM",
                "center_lon": poi["lon"], "center_lat": poi["lat"],
                "affected_agents": 0, "linked_event_ids": [],
                "metrics": {"domain": "EMPTY_SHELL_MISMATCH", "utilization_ratio": ec["utilization"], "capacity_per_hr": ec["capacity_per_hr"]},
                "provenance": {
                    "OBSERVED_GIS": [f"Location of {ec['name']}"],
                    "SYNTHETIC_ASSUMPTION": ["Capacity proxy assumption"],
                    "SCENARIO_PARAM": [f"time_slot={conditions['time_slot']}"],
                    "SIMULATED_OUTCOME": [f"utilization={ec['utilization']} (<20% threshold)"],
                },
            })

    # 4. Parent-Child & Caregiver Household Cascade Failures
    if cascades:
        affected_ids = {ev["agent_id"] for ev, _ in cascades}
        ags = [ag_map[aid] for aid in affected_ids]
        sev = min(100.0, round(38.0 + len(cascades) * 1.8, 1))
        problems.append({
            "problem_id": f"PR-{len(problems) + 1:03d}",
            "title": "Household Cascade Failure (Missed School Pickup / Escort Gap)",
            "severity_score": sev, "severity_band": _severity_band(sev), "confidence_band": "MEDIUM",
            "center_lon": round(float(np.mean([a.home_lon for a in ags])), 6),
            "center_lat": round(float(np.mean([a.home_lat for a in ags])), 6),
            "affected_agents": len(affected_ids),
            "linked_event_ids": [eid for _, eid in cascades[:20]],
            "metrics": {"domain": "HOUSEHOLD_CASCADE", "cascade_events": len(cascades)},
            "provenance": {
                "OBSERVED_GIS": ["Verified Behala school/work corridor nodes"],
                "SYNTHETIC_ASSUMPTION": ["Coupled parent-child & caregiver-elder household pairings"],
                "SCENARIO_PARAM": [f"weather_mode={conditions['weather_mode']}"],
                "SIMULATED_OUTCOME": [f"cascade_events={len(cascades)}"],
            },
        })

    # 5. Narrow-Lane Emergency Ambulance Blockage ("Golden Hour" Crisis)
    blocked = [eb for eb in edge_bottlenecks if eb["ambulance_blocked"]]
    if blocked:
        top = blocked[0]
        sev = min(100.0, round(58.0 + len(blocked) * 8.0, 1))
        problems.append({
            "problem_id": f"PR-{len(problems) + 1:03d}",
            "title": f"Golden-Hour Emergency Access Blockage ({len(blocked)} Narrow Lane(s))",
            "severity_score": sev, "severity_band": _severity_band(sev), "confidence_band": "MEDIUM",
            "center_lon": top["mid_lon"], "center_lat": top["mid_lat"],
            "affected_agents": len(blocked) * 18,
            "linked_event_ids": [eid for _, eid in failed_all[:10]],
            "metrics": {"domain": "AMBULANCE_BLOCKAGE", "blocked_edges": len(blocked), "peak_vc_ratio": top["vc_ratio"], "edge_id": top["edge_id"]},
            "provenance": {
                "OBSERVED_GIS": ["Behala arterial vs interior lane hierarchy"],
                "SYNTHETIC_ASSUMPTION": ["BPR capacity proxy for non-arterial lane"],
                "SCENARIO_PARAM": [f"weather_mode={conditions['weather_mode']}"],
                "SIMULATED_OUTCOME": [f"vc_ratio={top['vc_ratio']}", f"blocked_edges={len(blocked)}"],
            },
        })

    # 6. School Capacity Overload
    for sc in [s for s in facility_loads.get("schools", {}).values() if s["overloaded"]][:1]:
        poi = next((p for p in city["pois"] if p["id"] == sc["id"]), None)
        if poi:
            sev = min(100.0, round(42.0 + (sc["utilization"] - 1.0) * 50.0, 1))
            problems.append({
                "problem_id": f"PR-{len(problems) + 1:03d}",
                "title": f"School Capacity Strain — {sc['name']}",
                "severity_score": sev, "severity_band": _severity_band(sev), "confidence_band": "MEDIUM",
                "center_lon": poi["lon"], "center_lat": poi["lat"],
                "affected_agents": int(round(sc["peak_students"])), "linked_event_ids": [],
                "metrics": {"domain": "SCHOOL_CAPACITY", "utilization_ratio": sc["utilization"], "peak_students": sc["peak_students"]},
                "provenance": {
                    "OBSERVED_GIS": [f"Anchor location for {sc['name']}"],
                    "SYNTHETIC_ASSUMPTION": ["Student multiplier & school seat proxy"],
                    "SCENARIO_PARAM": [f"time_slot={conditions['time_slot']}"],
                    "SIMULATED_OUTCOME": [f"utilization={sc['utilization']}"],
                },
            })

    # 7. Residential Utility / Water Demand Stress (CPHEEO 135 LPCD Proxy)
    ov_blocks = utility_report.get("overloaded_residential_blocks", [])
    if ov_blocks:
        topb = ov_blocks[0]
        sev = min(100.0, round(46.0 + (topb["density_ratio"] - 1.0) * 40.0, 1))
        problems.append({
            "problem_id": f"PR-{len(problems) + 1:03d}",
            "title": f"Housing Surge Utility/Water Stress — {topb['name']}",
            "severity_score": sev, "severity_band": _severity_band(sev), "confidence_band": "MEDIUM",
            "center_lon": topb["lon"], "center_lat": topb["lat"],
            "affected_agents": topb["synthetic_agents"], "linked_event_ids": [],
            "metrics": {"domain": "UTILITY_WATER_STRESS", "density_ratio": topb["density_ratio"], "est_water_kld": topb["est_water_demand_kld"]},
            "provenance": {
                "OBSERVED_GIS": [f"Block anchor for {topb['name']}"],
                "SYNTHETIC_ASSUMPTION": ["CPHEEO 135 LPCD norm (1 agent ≈ 10 real residents)"],
                "SCENARIO_PARAM": [f"extra_surge={utility_report['extra_surge_residents']}"],
                "SIMULATED_OUTCOME": [f"density_ratio={topb['density_ratio']}", f"est_water_kld={topb['est_water_demand_kld']}"],
            },
        })

    return sorted(problems, key=lambda p: p["severity_score"], reverse=True)
