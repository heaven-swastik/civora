"""Demo Mode Past-Incidents Archive & Trained ML Redesign Ranker API routes."""
from __future__ import annotations

from pydantic import BaseModel
from fastapi import APIRouter

from app.db import repo
from app.ml.redesign_ranker import get_ml_status, rank_redesigns, train_redesign_model

router = APIRouter(prefix="/api/v1", tags=["demo-mode-and-ml"])


class MLTrainRequest(BaseModel):
    n_samples: int = 180
    seed: int = 42


class MLRankRequest(BaseModel):
    weather: str = "monsoon"


@router.get("/demo/past-incidents")
def get_past_incidents(limit: int = 20):
    """Return REAL stored past incidents from SQLite (resident_life_log reported + incident_archive)."""
    life_rows = repo.list_life_logs(limit=60)
    reported = [r for r in life_rows if r.get("reported_to_parent")]
    archive = repo.list_incident_archive(limit=limit) if hasattr(repo, "list_incident_archive") else []

    combined = []
    for r in reported[:limit]:
        combined.append({
            "source": "resident_life_log",
            "id": f"LOG_{r['id']}",
            "when": f"Day {r['sim_day']} · {r['time_label']}",
            "weather": r["weather"],
            "resident_id": r["resident_id"],
            "resident_name": r["resident_name"],
            "resident_role": r["resident_role"],
            "severity": "CRITICAL" if r["water_depth_m"] >= 0.20 else "HIGH",
            "action_taken": r["chosen_action"],
            "water_depth_m": r["water_depth_m"],
            "delay_min": r["delay_min"],
            "headline": r["complaint_headline"] or f"{r['resident_name']} disrupted during {r['weather']}",
            "reason": r["reason"],
            "llm_provider": r["llm_provider"],
        })
    for a in archive[: max(0, limit - len(combined))]:
        combined.append({
            "source": "incident_archive",
            "id": a.get("id", "ARC"),
            "when": f"Day {a.get('sim_day', 1)} · {a.get('sim_time_label', '')}",
            "weather": "monsoon",
            "resident_id": None,
            "resident_name": a.get("reporter_name", "Resident"),
            "resident_role": a.get("reporter_role", ""),
            "severity": a.get("severity", "HIGH"),
            "action_taken": "ARCHIVED",
            "water_depth_m": 0.0,
            "delay_min": 0.0,
            "headline": a.get("title", ""),
            "reason": a.get("cause_summary", ""),
            "llm_provider": "sqlite_archive",
        })

    return {
        "count": len(combined),
        "provenance": "Real stored past incident records from SQLite (resident_life_log + incident_archive).",
        "incidents": combined,
    }


@router.get("/ml/status")
def api_ml_status():
    return get_ml_status()


@router.post("/ml/train")
def api_ml_train(req: MLTrainRequest):
    metrics = train_redesign_model(n_samples=min(max(req.n_samples, 60), 400), seed=req.seed)
    ranking = rank_redesigns(weather="monsoon")
    return {"status": "TRAINED", "metrics": metrics, "preview_ranking": ranking}


@router.post("/ml/rank-redesigns")
def api_ml_rank(req: MLRankRequest):
    return rank_redesigns(weather=req.weather)
