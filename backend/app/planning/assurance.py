"""Matched sensitivity experiments and user-supplied depth checks."""
from app.sim.masterplan_engine import WEATHER_RAIN_MM_HR, simulate_masterplan


def groups(residents):
    result = {}
    for person in residents:
        key = person["mobility"]
        group = result.setdefault(key, {"people": 0, "cut_off": 0, "rerouted": 0, "delay_min": 0.0})
        group["people"] += 1
        group["cut_off"] += person["status"] == "CUT_OFF"
        group["rerouted"] += person["status"] == "REROUTED"
        group["delay_min"] = round(group["delay_min"] + person["delay_min"], 2)
    return result


def stress_test(weather, slot, design):
    rain = WEATHER_RAIN_MM_HR[weather]
    # An illustrative range, with a nonzero dry-day probe.
    intensities = sorted({round(max(0, rain * factor), 2) for factor in (.75, 1, 1.25)}
                         if rain else {0, 14, 28})
    rows = []
    for intensity in intensities:
        pair = []
        for candidate in ("design_a", design):
            sim = simulate_masterplan(design_id=candidate, weather=weather, time_of_day=slot,
                                      rain_override_mm_hr=intensity)
            pair.append({"metrics": sim["metrics"], "groups": groups(sim["residents"])})
        rows.append({"rain_mm_hr": intensity, "baseline": pair[0], "proposed": pair[1]})
    return {"design": design, "slot": slot, "rows": rows,
            "basis": "Matched conceptual simulations at 35 minutes of rain. Rain varies by 25% around the scenario, or 0–28 mm/h for a dry day. This is a sensitivity range, not a probability or confidence interval. Group results use the masterplan engine's scheduled destinations."}


def field_check(samples):
    cache, rows = {}, []
    for sample in samples:
        key = (sample.rain_mm_hr, sample.storm_minute)
        if key not in cache:
            cache[key] = simulate_masterplan(rain_override_mm_hr=key[0], rain_duration_min=key[1])
        sim = cache[key]
        road = next((r for r in sim["roads"] if r["id"] == sample.road_id), None)
        if not road or not road.get("drain_cell_id"):
            raise ValueError(f"Road {sample.road_id} has no modeled drainage link")
        cell = next(c for c in sim["drain_cells"] if c["id"] == road["drain_cell_id"])
        predicted = round(road["water_depth_m"] * 1000, 2)
        error = round(predicted - sample.measured_depth_mm, 2)
        limit = cell["ped_threshold_m"] * 1000
        rows.append({**sample.model_dump(), "predicted_depth_mm": predicted, "error_mm": error,
                     "threshold_mm": limit, "predicted_restricted": predicted >= limit,
                     "observed_restricted": sample.measured_depth_mm >= limit})
    return {"rows": rows, "count": len(rows),
            "mae_mm": round(sum(abs(r["error_mm"]) for r in rows) / len(rows), 2),
            "bias_mm": round(sum(r["error_mm"] for r in rows) / len(rows), 2),
            "threshold_matches": sum(r["predicted_restricted"] == r["observed_restricted"] for r in rows),
            "basis": "User-supplied measurements compared with baseline modeled depths at the supplied rainfall and elapsed storm time. Source authenticity and measurement quality require independent review."}
