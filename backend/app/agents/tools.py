"""Read-only deterministic tools exposed to LangGraph specialists + citation verifier."""
from __future__ import annotations

from typing import Any
from app.db import repo


def verify_citations(run_id: str, cited_ids: list[str]) -> tuple[list[str], list[str]]:
    """Strip any hallucinated event ID that does not genuinely exist in SQLite."""
    if not cited_ids:
        return [], []
    valid_set = repo.event_ids_exist(run_id, cited_ids)
    return [cid for cid in cited_ids if cid in valid_set], [cid for cid in cited_ids if cid not in valid_set]


def tool_get_run_snapshot(run_id: str) -> dict[str, Any]:
    run = repo.get_run(run_id)
    if not run:
        return {}
    return {
        "qa_status": run["qa_status"],
        "summary_metrics": run["summary_metrics"],
        "clinic_loads": run["clinic_loads"],
        "edge_bottlenecks": run["edge_bottlenecks"][:5],
        "utility_report": run["utility_report"],
    }


def tool_check_iphs_and_lpcd_norms() -> dict[str, str]:
    return {
        "UPHC_norm": "1 U-PHC per 30,000-50,000 population (IPHS 2022)",
        "UHWC_norm": "1 U-HWC per 15,000-20,000 population (IPHS 2022)",
        "water_norm": "135 LPCD urban water supply norm (CPHEEO India)",
        "golden_hour_rule": "Unobstructed narrow-lane access required for rapid emergency response",
    }
