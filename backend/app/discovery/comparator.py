"""Counterfactual comparator: v1 vs v2 deltas + unintended clinic overflow detection."""
from __future__ import annotations

from typing import Any


def compare_runs(base: dict[str, Any], target: dict[str, Any]) -> dict[str, Any]:
    same_cohort = (
        base["seed"] == target["seed"]
        and base["num_agents"] == target["num_agents"]
        and base["role_pack_id"] == target["role_pack_id"]
        and base["time_slot"] == target["time_slot"]
        and base["weather_mode"] == target["weather_mode"]
    )
    warnings: list[str] = []
    if not same_cohort:
        warnings.append(
            "Comparison runs differ in seed, cohort size, role pack, time slot, or weather mode — "
            "deltas reflect combined changes rather than isolated intervention impact."
        )

    bm = base["summary_metrics"]
    tm = target["summary_metrics"]

    def _delta(key: str, higher_is_better: bool) -> dict[str, float | str]:
        bv = float(bm.get(key, 0.0))
        tv = float(tm.get(key, 0.0))
        diff = round(tv - bv, 2)
        if abs(diff) < 0.01:
            verdict = "UNCHANGED"
        elif (diff > 0 and higher_is_better) or (diff < 0 and not higher_is_better):
            verdict = "IMPROVED"
        else:
            verdict = "REGRESSED"
        return {"baseline": bv, "target": tv, "delta": diff, "verdict": verdict}

    deltas = {
        "fail_rate_pct": _delta("fail_rate_pct", False),
        "pct_within_15min": _delta("pct_within_15min", True),
        "mean_door_to_care_min": _delta("mean_door_to_care_min", False),
        "p90_vulnerable_min": _delta("p90_vulnerable_min", False),
        "p90_standard_min": _delta("p90_standard_min", False),
        "equity_gap_ratio": _delta("equity_gap_ratio", False),
        "max_clinic_utilization": _delta("max_clinic_utilization", False),
    }

    # Explicit unintended spillover / clinic overflow detector
    regressions: list[dict[str, Any]] = []
    b_loads = base["clinic_loads"]
    t_loads = target["clinic_loads"]
    for cid, tinfo in t_loads.items():
        binfo = b_loads.get(cid)
        b_util = float(binfo["utilization"]) if binfo else 0.0
        t_util = float(tinfo["utilization"])
        if tinfo["overloaded"] and (t_util - b_util >= 0.08 or (binfo and not binfo["overloaded"])):
            regressions.append({
                "type": "CLINIC_OVERFLOW",
                "facility_id": cid,
                "facility_name": tinfo["name"],
                "baseline_utilization": b_util,
                "target_utilization": t_util,
                "severity": "CRITICAL" if tinfo["critical_overload"] else "WARN",
                "message": f"{tinfo['name']} utilization jumped {b_util:.2f} -> {t_util:.2f} (>1.0 capacity!).",
            })

    if deltas["p90_vulnerable_min"]["verdict"] == "REGRESSED":
        regressions.append({
            "type": "EQUITY_REGRESSION",
            "severity": "WARN",
            "message": (
                f"Vulnerable cohort P90 travel worsened from "
                f"{deltas['p90_vulnerable_min']['baseline']} to {deltas['p90_vulnerable_min']['target']} min."
            ),
        })

    if (
        abs(deltas["fail_rate_pct"]["delta"]) < 1.0
        and abs(deltas["p90_vulnerable_min"]["delta"]) < 0.5
        and target["qa_status"] == "FAIL"
    ):
        regressions.append({
            "type": "LOW_IMPACT",
            "severity": "WARN",
            "message": "Proposed intervention produced LOW IMPACT — target bottlenecks remain unresolved.",
        })

    return {
        "baseline_run_id": base["id"],
        "target_run_id": target["id"],
        "same_cohort_and_seed": same_cohort,
        "warnings": warnings,
        "qa_status_change": {"baseline": base["qa_status"], "target": target["qa_status"]},
        "deltas": deltas,
        "equity_comparison": {
            "baseline_vulnerable_p90": bm.get("p90_vulnerable_min"),
            "target_vulnerable_p90": tm.get("p90_vulnerable_min"),
            "baseline_gap_ratio": bm.get("equity_gap_ratio"),
            "target_gap_ratio": tm.get("equity_gap_ratio"),
        },
        "unintended_regressions": regressions,
    }
