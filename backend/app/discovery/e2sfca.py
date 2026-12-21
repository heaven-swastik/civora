"""Enhanced Two-Step Floating Catchment Area (E2SFCA — Luo & Qi, 2009)."""
from __future__ import annotations

from typing import Any
import numpy as np
from app.sim.population import AgentState
from app.sim.routing import RoutingIndex


def _decay_weight(travel_min: float) -> float:
    if travel_min <= 5.0:
        return 1.0
    if travel_min <= 10.0:
        return 0.68
    if travel_min <= 15.0:
        return 0.22
    return 0.0


def compute_e2sfca_and_heatmap(
    city: dict[str, Any],
    agents: list[AgentState],
    router: RoutingIndex,
    open_health_pois: list[dict[str, Any]],
) -> tuple[float, dict[str, Any]]:
    """Compute E2SFCA score per residential demand pocket + GeoJSON heatmap polygons."""
    res_pois = [p for p in city["pois"] if p["semantic_type"] == "residential"]
    demand_by_res: dict[str, int] = {p["id"]: 0 for p in res_pois}
    for ag in agents:
        demand_by_res[ag.home_poi_id] = demand_by_res.get(ag.home_poi_id, 0) + 1

    # Step 1: Supply-to-demand ratio R_j for each OPEN healthcare facility
    r_j: dict[str, float] = {}
    res_nodes = {p["id"]: router.poi_nodes[p["id"]] for p in res_pois}
    weights_matrix: dict[tuple[str, str], float] = {}

    for fac in open_health_pois:
        fid = fac["id"]
        cap = float(fac.get("capacity_per_hr") or 12.0)
        denom = 0.0
        for rp in res_pois:
            rpid = rp["id"]
            modes = router.estimate_mode_trip(res_nodes[rpid], fid, 1.05, 1000.0, False)
            if not modes:
                continue
            best_t = min(m["travel_min"] for m in modes.values())
            w = _decay_weight(best_t)
            weights_matrix[(rpid, fid)] = w
            denom += demand_by_res.get(rpid, 0) * w
        r_j[fid] = cap / denom if denom > 0 else 0.0

    # Step 2: Accessibility score A_i per residential pocket
    features = []
    scores = []
    for rp in res_pois:
        rpid = rp["id"]
        a_i = sum(r_j[fac["id"]] * weights_matrix.get((rpid, fac["id"]), 0.0) for fac in open_health_pois)
        scores.append(a_i)
        band = "PASS" if a_i >= 0.14 else ("WARN" if a_i >= 0.07 else "FAIL")
        # Build clean ~350m square cell around residential pocket for MapLibre fill layer
        dlon, dlat = 0.0022, 0.0020
        lon, lat = rp["lon"], rp["lat"]
        poly = [[
            [lon - dlon, lat - dlat],
            [lon + dlon, lat - dlat],
            [lon + dlon, lat + dlat],
            [lon - dlon, lat + dlat],
            [lon - dlon, lat - dlat],
        ]]
        features.append({
            "type": "Feature",
            "properties": {
                "poi_id": rpid,
                "name": rp["name"],
                "population": demand_by_res.get(rpid, 0),
                "e2sfca_score": round(a_i, 4),
                "qa_band": band,
                "provenance": "SIMULATED_OUTCOME",
            },
            "geometry": {"type": "Polygon", "coordinates": poly},
        })

    mean_score = round(float(np.mean(scores)), 4) if scores else 0.0
    return mean_score, {"type": "FeatureCollection", "features": features}
