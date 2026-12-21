"""Hourly facility queue model with real open/closed schedule checks (is_24x7)."""
from __future__ import annotations

from typing import Any
from app.sim.conditions import TimeSlotSpec


def is_facility_open(poi: dict[str, Any], ts: TimeSlotSpec) -> bool:
    if poi["semantic_type"] not in ("clinic", "hospital"):
        return True
    if poi.get("is_24x7", False):
        return True
    # Daytime UPHCs close in evening_peak (~17:30) and remain closed at night!
    return not ts.only_24x7_open


def compute_queue_wait_min(arrivals: float, capacity_per_hr: float, base_wait: float = 4.0) -> float:
    cap = max(float(capacity_per_hr), 1.0)
    overload = max(0.0, (arrivals - cap) / cap)
    return round(base_wait + overload * 18.0, 2)


def compute_clinic_load_summary(
    health_pois: list[dict[str, Any]],
    arrivals_by_poi: dict[str, float],
    ts: TimeSlotSpec,
) -> dict[str, dict[str, Any]]:
    out: dict[str, dict[str, Any]] = {}
    for p in health_pois:
        pid = p["id"]
        open_flag = is_facility_open(p, ts)
        cap = max(float(p.get("capacity_per_hr") or 12.0), 1.0)
        arr = float(arrivals_by_poi.get(pid, 0.0))
        util = round(arr / cap, 3) if open_flag else 0.0
        wait = compute_queue_wait_min(arr, cap) if open_flag else 0.0
        out[pid] = {
            "id": pid,
            "name": p["name"],
            "is_24x7": bool(p.get("is_24x7", False)),
            "is_open": open_flag,
            "capacity_per_hr": cap,
            "peak_arrivals_per_hr": round(arr, 1),
            "utilization": util,
            "est_wait_min": wait,
            "overloaded": bool(open_flag and util > 1.0),
            "critical_overload": bool(open_flag and util > 1.2),
        }
    return out
