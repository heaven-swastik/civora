"""Model sensitivity checks and held-out synthetic observer tests."""
from __future__ import annotations

import random
import re
from app.planning.scenario import constraint
from app.sim.masterplan_engine import (
    OVERFLOW_TOPOLOGY, compute_drainage_timeline, simulate_masterplan,
)


def root_survey(weather: str, slot: str, issue: dict) -> dict:
    """Perturb one modeled input at a time. Results are sensitivity, not field causation."""
    sim = simulate_masterplan(weather=weather, time_of_day=slot)
    if issue["kind"] != "flood":
        return {"scope": "Scenario evidence", "checks": [], "note":
                "Inspect the recorded road restriction or opening hours. A drainage survey does not apply."}
    road = next((r for r in sim["roads"] if r["id"] == issue["asset_id"]), None)
    cells = {c["id"]: c for c in sim["drain_cells"]}
    cid = road.get("drain_cell_id") if road else None
    if cid not in cells:
        return {"scope": "Scenario evidence", "checks": [], "note": "No linked drainage cell is modeled."}
    minute, rain = sim["eval_minute"], sim["rain_mm_hr"]
    baseline = cells[cid]["water_depth_m"]
    # The output fields are copied back into the physical input records; the solver
    # reads only its configured area, storage, infiltration, elevation and outflow.
    checks = []
    variants = [("Rain intensity reduced by half", "rain", .5),
                ("Local outflow reduced by half", "outflow", .5),
                ("Local drain outflow increased by half", "outflow", 1.5),
                ("Local storage increased by half", "storage", 1.5)]
    upstream = [a for a, targets in OVERFLOW_TOPOLOGY.items() if any(b == cid for b, _ in targets) and a in cells]
    if upstream:
        variants.append(("Upstream drain outflow reduced by half", "upstream", .5))
        variants.append(("Upstream drain outflow increased by half", "upstream", 1.5))
    for label, kind, factor in variants:
        altered = {k: dict(v) for k, v in cells.items()}
        test_rain = rain
        if kind == "rain":
            test_rain *= factor
        elif kind == "outflow":
            altered[cid]["outflow_m3_per_min"] *= factor
        elif kind == "storage":
            altered[cid]["storage_area_m2"] *= factor
        else:
            for upstream_id in upstream:
                altered[upstream_id]["outflow_m3_per_min"] *= factor
        result, _ = compute_drainage_timeline(altered, test_rain, eval_minute=minute)
        depth = result[cid]["water_depth_m"]
        checks.append({"hypothesis": label, "depth_mm": round(depth*1000),
                       "reduction_mm": round((baseline-depth)*1000)})
    return {"scope": "One-input-at-a-time simulation", "cell": re.sub(r"\s*\([^)]*\)\s*$", "", cells[cid]["name"]),
            "baseline_mm": round(baseline*1000), "checks": checks,
            "note": "These tests show model sensitivity. Inspect blocked inlets, outlet levels, road grading and rainfall on site. Blockage and backflow are not directly modeled."}


def blind_trial(count: int = 48) -> dict:
    """Generate latent conditions, corrupt observations, freeze predictions, then score."""
    rng = random.SystemRandom()
    cases = []
    for i in range(count):
        depth = rng.uniform(0, .28)
        width = rng.uniform(2.2, 5.2)
        closed = rng.random() < .12
        vehicle = rng.random() < .35
        # Ground truth uses latent physical conditions. Observations include noise.
        truth = "closure" if closed else "width" if vehicle and width < 3.2 else "flood" if depth >= (.18 if vehicle else .10) else None
        measured_depth = max(0, round(depth + rng.gauss(0, .018), 3))
        measured_width = round(width + rng.gauss(0, .12), 2)
        observed_closed = closed if rng.random() > .025 else not closed
        road = {"blocked_manual": observed_closed, "ambulance_width_fail": measured_width < 3.2,
                "flooded_veh": measured_depth >= .18, "flooded_ped": measured_depth >= .10}
        prediction = constraint(road, vehicle)
        cases.append({"case": i+1, "mode": "Ambulance" if vehicle else "Walking",
                      "observed_depth_mm": round(measured_depth*1000), "observed_width_m": measured_width,
                      "observed_closed": observed_closed, "prediction": prediction, "_truth": truth})
    # Predictions are complete before labels are exposed to the client.
    for case in cases:
        case["truth"] = case.pop("_truth")
        case["correct"] = case["prediction"] == case["truth"]
    return score_trial(cases, "Rule-based route observer on newly generated synthetic street cases with noisy measurements. This does not test LLM specialists or real-world accuracy.")


def score_trial(cases: list[dict], scope: str) -> dict:
    tp = sum(c["prediction"] is not None and c["prediction"] == c["truth"] for c in cases)
    fp = sum(c["prediction"] is not None and c["prediction"] != c["truth"] for c in cases)
    fn = sum(c["truth"] is not None and c["prediction"] != c["truth"] for c in cases)
    return {"cases": cases, "count": len(cases), "correct": sum(c["correct"] for c in cases),
            "true_positives": tp, "false_positives": fp, "missed": fn,
            "precision": tp/(tp+fp) if tp+fp else None, "recall": tp/(tp+fn) if tp+fn else None,
            "scope": scope}
