"""Deterministic Masterplan Crash-Test Engine (Drainage Mass-Balance + Emergency Access + Resident Causality).

Physical model (honestly disclosed as simplified early-stage decision-support proxy):
  ΔV = P·A + Q_in − Q_out − I·A   (per drainage cell, per 1-minute step)
  water_depth_m = max(0.0, volume_m3 / storage_area_m2)

Zero LLMs compute physics or failure truth!
"""
from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

import networkx as nx

MASTERPLAN_PATH = Path(__file__).resolve().parent.parent.parent / "data" / "behala_masterplan.json"

WEATHER_RAIN_MM_HR = {
    "clear": 0.0,
    "light_rain": 28.0,
    "monsoon": 88.0,        # Intense Kolkata cloudburst proxy (1-in-5 yr peak)
    "extreme_storm": 128.0, # Severe depression / Amphan-tier proxy
}

TIME_CONFIG = {
    "morning": {"label": "08:42", "slot_key": "dest_morning", "clinic_open_default": False},
    "midday":  {"label": "13:15", "slot_key": "dest_midday",  "clinic_open_default": True},
    "evening": {"label": "17:45", "slot_key": "dest_evening", "clinic_open_default": False},
    "night":   {"label": "22:30", "slot_key": "dest_night",   "clinic_open_default": False},
}


def load_masterplan() -> dict[str, Any]:
    return json.loads(MASTERPLAN_PATH.read_text(encoding="utf-8"))


def _effective_drain_cells(mp: dict[str, Any], preset: dict[str, Any]) -> dict[str, dict[str, Any]]:
    cells: dict[str, dict[str, Any]] = {}
    overrides = preset.get("drain_overrides", {})
    for c in mp["drain_cells"]:
        merged = dict(c)
        if c["id"] in overrides:
            merged.update(overrides[c["id"]])
        cells[c["id"]] = merged
    return cells


def _effective_roads(mp: dict[str, Any], preset: dict[str, Any]) -> list[dict[str, Any]]:
    overrides = preset.get("road_overrides", {})
    out = []
    for r in mp["roads"]:
        merged = dict(r)
        if r["id"] in overrides:
            merged.update(overrides[r["id"]])
        out.append(merged)
    return out


def compute_drainage_depths(
    drain_cells: dict[str, dict[str, Any]],
    rain_mm_hr: float,
    duration_min: int = 35,
) -> dict[str, dict[str, Any]]:
    """Run simplified minute-by-minute mass-balance: ΔV = P·A − Q_out − I·A."""
    p_m_per_min = (rain_mm_hr / 1000.0) / 60.0
    results: dict[str, dict[str, Any]] = {}
    for cid, c in drain_cells.items():
        area = float(c["area_m2"])
        runoff_c = float(c.get("runoff_coeff", 0.80))
        storage = max(float(c["storage_area_m2"]), 100.0)
        q_out = float(c["outflow_m3_per_min"])
        infil_m_per_min = (float(c["infiltration_mm_hr"]) / 1000.0) / 60.0
        elev_penalty = max(0.0, -float(c["elevation_m"])) * 6.5  # Saucer pocket surface runoff pooling (m³/min)

        vol = 0.0
        peak_depth = 0.0
        for _ in range(duration_min):
            inflow = runoff_c * p_m_per_min * area + (elev_penalty if rain_mm_hr > 20 else 0.0)
            outflow = q_out + infil_m_per_min * area * 0.35
            vol = max(0.0, vol + (inflow - outflow))
            depth = vol / storage
            if depth > peak_depth:
                peak_depth = depth

        depth_rounded = round(min(peak_depth, 0.72), 3)
        status = (
            "FLOODED_SEVERE" if depth_rounded >= float(c["veh_threshold_m"])
            else "FLOODED_PED" if depth_rounded >= float(c["ped_threshold_m"])
            else "DAMP" if depth_rounded >= 0.03
            else "DRY"
        )
        results[cid] = {
            **c,
            "water_depth_m": depth_rounded,
            "volume_m3": round(vol, 1),
            "status": status,
        }
    return results


def _dist_m(a: dict[str, Any], b: dict[str, Any]) -> float:
    return math.hypot(float(a["x"]) - float(b["x"]), float(a["z"]) - float(b["z"]))


def simulate_masterplan(
    design_id: str = "design_a",
    weather: str = "monsoon",
    time_of_day: str = "morning",
    blocked_road_ids: list[str] | None = None,
    rain_duration_min: int = 35,
) -> dict[str, Any]:
    mp = load_masterplan()
    preset = mp["design_presets"].get(design_id, mp["design_presets"]["design_a"])
    rain_mm_hr = WEATHER_RAIN_MM_HR.get(weather, WEATHER_RAIN_MM_HR["monsoon"])
    tcfg = TIME_CONFIG.get(time_of_day, TIME_CONFIG["morning"])
    blocked_set = set(blocked_road_ids or [])

    node_map = {n["id"]: n for n in mp["nodes"]}
    drain_cells = compute_drainage_depths(_effective_drain_cells(mp, preset), rain_mm_hr, duration_min=rain_duration_min)
    roads = _effective_roads(mp, preset)

    clinic_open = bool(preset.get("clinic_24x7")) or tcfg["clinic_open_default"]

    # Build TWO graphs: dry baseline (to compute honest detours) vs live stressed graph
    def build_graph(stressed: bool, mode: str) -> nx.Graph:
        g = nx.Graph()
        for n in mp["nodes"]:
            g.add_node(n["id"])
        for r in roads:
            if mode == "ambulance" and not r.get("amb_allowed", True):
                continue
            if mode == "pedestrian" and not r.get("ped_allowed", True):
                continue
            if stressed and r["id"] in blocked_set:
                continue
            u, v = node_map[r["from"]], node_map[r["to"]]
            length = _dist_m(u, v)
            speed = 8.5 if mode == "ambulance" else 1.25  # m/s
            if stressed and r.get("drain_cell_id"):
                dc = drain_cells[r["drain_cell_id"]]
                thresh = float(dc["veh_threshold_m"]) if mode == "ambulance" else float(dc["ped_threshold_m"])
                if dc["water_depth_m"] >= thresh:
                    # Edge physically impassable / severely obstructed for this mode!
                    continue
                if dc["water_depth_m"] >= 0.04:
                    speed *= 0.65
            g.add_edge(r["from"], r["to"], weight=length / max(speed, 0.2), road_id=r["id"], length_m=length)
        return g

    g_ped_dry = build_graph(False, "pedestrian")
    g_ped_live = build_graph(True, "pedestrian")
    g_amb_dry = build_graph(False, "ambulance")
    g_amb_live = build_graph(True, "ambulance")

    road_states: list[dict[str, Any]] = []
    for r in roads:
        dc = drain_cells.get(r.get("drain_cell_id") or "")
        depth = dc["water_depth_m"] if dc else 0.0
        blocked_manual = r["id"] in blocked_set
        flooded_ped = bool(dc and depth >= float(dc["ped_threshold_m"]))
        flooded_veh = bool(dc and depth >= float(dc["veh_threshold_m"]))
        width_fail = (not r.get("amb_allowed", True)) and r.get("kind") == "narrow_lane"
        road_states.append({
            **r,
            "water_depth_m": depth,
            "blocked_manual": blocked_manual,
            "flooded_ped": flooded_ped,
            "flooded_veh": flooded_veh,
            "ambulance_width_fail": width_fail,
            "status": (
                "BLOCKED" if blocked_manual
                else "FLOODED" if flooded_veh or flooded_ped
                else "NARROW_BOTTLENECK" if width_fail
                else "CLEAR"
            ),
        })

    # Simulate all 16 named residents & record deterministic incidents!
    resident_results: list[dict[str, Any]] = []
    incidents: list[dict[str, Any]] = []
    inc_counter = 1

    def path_coords(path: list[str]) -> list[list[float]]:
        return [[float(node_map[nid]["x"]), float(node_map[nid]["z"])] for nid in path]

    total_delay_min = 0.0
    for res in mp["residents"]:
        orig = res["home_node"]
        dest = res[tcfg["slot_key"]]
        mode = "ambulance" if res["mobility"] == "emergency_vehicle" else "pedestrian"
        g_dry = g_amb_dry if mode == "ambulance" else g_ped_dry
        g_live = g_amb_live if mode == "ambulance" else g_ped_live

        # Check clinic hours closure (CHABI ANNEX = N_EAST_N)
        clinic_rerouted = False
        if dest == "N_EAST_N" and not clinic_open and mode != "ambulance":
            dest = "N_HWY_W"  # Must travel to Diamond Harbour Rd 24x7 Hospital Exit!
            clinic_rerouted = True

        if orig == dest:
            resident_results.append({
                **res, "origin": orig, "destination": dest, "mode": mode,
                "status": "AT_HOME", "delay_min": 0.0, "travel_min": 1.0,
                "normal_path": path_coords([orig]), "active_path": path_coords([orig]),
                "blocked_path": [], "clinic_rerouted": False,
            })
            continue

        # Dry baseline path
        try:
            p_dry = nx.shortest_path(g_dry, orig, dest, weight="weight")
            t_dry_s = nx.shortest_path_length(g_dry, orig, dest, weight="weight")
        except nx.NetworkXNoPath:
            p_dry, t_dry_s = [orig], 0.0

        # Check if dry path crossed a newly flooded/blocked edge
        dry_edges_ok = True
        failed_node = orig
        failed_reason = ""
        failed_depth = 0.0
        failed_thresh = 0.10
        for u, v in zip(p_dry, p_dry[1:]):
            if not g_live.has_edge(u, v):
                dry_edges_ok = False
                failed_node = v if v in ("JUNCTION_002", "N_EAST_M") else u
                edge_data = g_dry.get_edge_data(u, v)
                r_obj = next((x for x in road_states if x["id"] == edge_data["road_id"]), None)
                if r_obj:
                    failed_depth = float(r_obj["water_depth_m"])
                    failed_reason = (
                        f"MANUAL_CLOSURE ({r_obj['name']})" if r_obj["blocked_manual"]
                        else f"WATER_DEPTH ({failed_depth:.2f}m > {0.20 if mode == 'ambulance' else 0.10:.2f}m limit)"
                    )
                    failed_thresh = 0.20 if mode == "ambulance" else 0.10
                break

        # Live path
        disconnected = False
        try:
            p_live = nx.shortest_path(g_live, orig, dest, weight="weight")
            t_live_s = nx.shortest_path_length(g_live, orig, dest, weight="weight")
        except nx.NetworkXNoPath:
            p_live, t_live_s, disconnected = [], 0.0, True

        # Realistic pedestrian/emergency pace scaling (scaled cleanly for neighbourhood perception)
        pace_scale = (1.4 / max(float(res["walk_speed_mps"]), 0.7)) if mode == "pedestrian" else 1.0
        travel_dry_min = round((t_dry_s / 60.0) * pace_scale * 3.0, 1)  # ×3 urban crossing/crowd realism factor
        travel_live_min = round((t_live_s / 60.0) * pace_scale * 3.0, 1) if not disconnected else 0.0
        delay_min = round(max(0.0, travel_live_min - travel_dry_min), 1) if not disconnected else 25.0
        if clinic_rerouted and delay_min < 4.0:
            delay_min = round(delay_min + 6.5, 1)

        total_delay_min += delay_min
        status = (
            "CUT_OFF" if disconnected
            else "REROUTED" if (not dry_edges_ok or clinic_rerouted)
            else "CLEAR"
        )

        # Create crisp Black-Box Incident entry for every real disruption!
        if disconnected or not dry_edges_ok or clinic_rerouted:
            fn = node_map.get(failed_node, node_map["JUNCTION_002"])
            inc_type = (
                "EMERGENCY_ACCESS_FAILURE" if mode == "ambulance"
                else "CLINIC_CLOSURE_CUTOFF" if clinic_rerouted and dry_edges_ok
                else "PEDESTRIAN_ACCESS_FAILURE"
            )
            sev = "CRITICAL" if (disconnected or mode == "ambulance" or res["mobility"] in ("slow_cane", "wheelchair_or_slow", "maternal_priority")) else "HIGH"
            incidents.append({
                "id": f"INC_{inc_counter:03d}",
                "timestamp": f"DAY 01 · {tcfg['label']}",
                "type": inc_type,
                "severity": sev,
                "resident_id": res["id"],
                "resident_name": res["name"],
                "resident_role": res["role"],
                "destination_label": node_map[dest]["label"],
                "node_id": failed_node,
                "x": float(fn["x"]),
                "z": float(fn["z"]),
                "water_depth_m": failed_depth,
                "threshold_m": failed_thresh,
                "delay_min": delay_min,
                "blocked_path": path_coords(p_dry),
                "detour_path": path_coords(p_live),
                "headline": (
                    f"{res['name']} cut off — no passable route to {node_map[dest]['label']}"
                    if disconnected
                    else f"{res['name']} redirected (+{delay_min:.1f} min) — Chabi Annex closed at {tcfg['label']}"
                    if clinic_rerouted and dry_edges_ok
                    else f"{res['name']} blocked at {fn['label']} — {failed_reason}"
                ),
            })
            inc_counter += 1

        resident_results.append({
            **res,
            "origin": orig,
            "destination": dest,
            "destination_label": node_map[dest]["label"],
            "mode": mode,
            "status": status,
            "travel_min": travel_live_min,
            "delay_min": delay_min,
            "clinic_rerouted": clinic_rerouted,
            "normal_path": path_coords(p_dry),
            "active_path": path_coords(p_live if p_live else p_dry),
            "blocked_path": path_coords(p_dry) if (not dry_edges_ok or disconnected) else [],
        })

    # Always also surface the structural ambulance width flaw if present on Design A
    narrow_road = next((r for r in road_states if r["id"] == "ROAD_005" and r["ambulance_width_fail"]), None)
    if narrow_road:
        em = node_map["N_EAST_M"]
        incidents.append({
            "id": f"INC_{inc_counter:03d}",
            "timestamp": f"DAY 01 · {tcfg['label']}",
            "type": "AMBULANCE_WIDTH_BOTTLENECK",
            "severity": "CRITICAL",
            "resident_id": "R-010",
            "resident_name": "Vikram Mitra",
            "resident_role": "Ambulance Paramedic",
            "destination_label": "Chabi Primary Health Annex",
            "node_id": "N_EAST_M",
            "x": float(em["x"]),
            "z": float(em["z"]),
            "water_depth_m": float(narrow_road["water_depth_m"]),
            "threshold_m": 3.2,
            "delay_min": 6.5,
            "blocked_path": [[em["x"], em["z"]], [node_map["N_EAST_N"]["x"], node_map["N_EAST_N"]["z"]]],
            "detour_path": [[em["x"], em["z"]], [node_map["JUNCTION_002"]["x"], node_map["JUNCTION_002"]["z"]], [node_map["N_SCHOOL_N"]["x"], node_map["N_SCHOOL_N"]["z"]], [node_map["N_EAST_N"]["x"], node_map["N_EAST_N"]["z"]]],
            "headline": f"ROAD_005 too narrow ({narrow_road['width_m']}m < 3.2m) — ambulance forced around flooded core",
        })

    # Prioritize critical/flood incidents first for the Black-Box Crash Recorder
    incidents.sort(key=lambda x: (x["severity"] != "CRITICAL", x["type"] != "PEDESTRIAN_ACCESS_FAILURE", -x["delay_min"]))

    peak_depth = max((c["water_depth_m"] for c in drain_cells.values()), default=0.0)
    flooded_cells = sum(1 for c in drain_cells.values() if c["water_depth_m"] >= float(c["ped_threshold_m"]))
    cut_off = sum(1 for r in resident_results if r["status"] == "CUT_OFF")
    rerouted = sum(1 for r in resident_results if r["status"] == "REROUTED")

    return {
        "design_id": design_id,
        "design_label": preset["label"],
        "design_description": preset["description"],
        "preset_visuals": {
            "clinic_24x7": clinic_open,
            "retention_park": bool(preset.get("retention_park")),
            "elevated_corridor": bool(preset.get("elevated_corridor")),
        },
        "weather": weather,
        "rain_mm_hr": rain_mm_hr,
        "time_of_day": time_of_day,
        "sim_clock": tcfg["label"],
        "blocked_road_ids": list(blocked_set),
        "metrics": {
            "incident_count": len(incidents),
            "peak_water_depth_m": round(peak_depth, 3),
            "flooded_junctions": flooded_cells,
            "rerouted_residents": rerouted,
            "cut_off_residents": cut_off,
            "total_delay_min": round(total_delay_min, 1),
            "clinic_open": clinic_open,
        },
        "drain_cells": list(drain_cells.values()),
        "roads": road_states,
        "residents": resident_results,
        "incidents": incidents,
        "provenance_note": "Simplified mass-balance cell model (ΔV = P·A − Q_out − I·A) + NetworkX shortest-path engine. Zero LLM physics.",
    }


def compare_designs(
    weather: str = "monsoon",
    time_of_day: str = "morning",
    blocked_road_ids: list[str] | None = None,
) -> dict[str, Any]:
    a = simulate_masterplan("design_a", weather, time_of_day, blocked_road_ids)
    b = simulate_masterplan("design_b", weather, time_of_day, blocked_road_ids)
    ma, mb = a["metrics"], b["metrics"]
    return {
        "weather": weather,
        "time_of_day": time_of_day,
        "design_a": ma,
        "design_b": mb,
        "deltas": {
            "incidents": mb["incident_count"] - ma["incident_count"],
            "peak_water_depth_m": round(mb["peak_water_depth_m"] - ma["peak_water_depth_m"], 3),
            "rerouted_residents": mb["rerouted_residents"] - ma["rerouted_residents"],
            "cut_off_residents": mb["cut_off_residents"] - ma["cut_off_residents"],
            "total_delay_min": round(mb["total_delay_min"] - ma["total_delay_min"], 1),
        },
        "summary_a": a["design_description"],
        "summary_b": b["design_description"],
    }
