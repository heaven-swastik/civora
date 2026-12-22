"""Persistent runs and asynchronous local agent execution."""
from __future__ import annotations

import json
import sqlite3
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Lock
from uuid import uuid4
from typing import Literal

from fastapi import APIRouter, HTTPException, Header
from pydantic import BaseModel, Field

from app.agent_lab.workflow import custom_patch, run_workflow, runtime_status
from app.sim.masterplan_engine import simulate_masterplan
import random
import asyncio
from fastapi.responses import StreamingResponse

router = APIRouter(prefix="/api/v1/agent-lab", tags=["agent-lab"])
DB = Path(__file__).resolve().parents[2] / "data" / "agent_lab.sqlite3"
LOCK = Lock()
POOL = ThreadPoolExecutor(max_workers=1, thread_name_prefix="urban-agents")


def save(run: dict):
    DB.parent.mkdir(parents=True, exist_ok=True)
    with LOCK, sqlite3.connect(DB) as db:
        db.execute("CREATE TABLE IF NOT EXISTS runs (id TEXT PRIMARY KEY, payload TEXT NOT NULL)")
        db.execute("INSERT OR REPLACE INTO runs VALUES (?, ?)", (run["id"], json.dumps(run)))


def read(run_id: str) -> dict:
    if not DB.exists():
        raise HTTPException(404, "Run not found")
    with LOCK, sqlite3.connect(DB) as db:
        row = db.execute("SELECT payload FROM runs WHERE id = ?", (run_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Run not found")
    return json.loads(row[0])


def public(run: dict) -> dict:
    result = dict(run)
    if run.get("request", {}).get("challenge"):
        result["request"] = {k: v for k, v in run["request"].items() if k != "seed"}
    if result.get("result"):
        result["result"] = {k: v for k, v in result["result"].items() if not k.startswith("_")}
    return result


class StartRequest(BaseModel):
    weather: Literal["clear", "light_rain", "monsoon", "extreme_storm"] = "monsoon"
    time_of_day: Literal["morning", "midday", "evening", "night"] = "evening"
    mode: Literal["live", "demo"] = "live"
    challenge: bool = False
    seed: int = Field(default_factory=lambda: random.SystemRandom().randint(0, 2147483647), ge=0, le=2147483647)
    budget_inr: int = Field(default=5000000, ge=1, le=1000000000)
    revision_of: str | None = None


def prior_memory(request: dict) -> dict:
    if request["challenge"] or not DB.exists():
        return {}
    with LOCK, sqlite3.connect(DB) as db:
        rows = db.execute("SELECT payload FROM runs ORDER BY rowid DESC LIMIT 50").fetchall()
    for (payload,) in rows:
        previous = json.loads(payload)
        req = previous["request"]
        if previous["status"] != "approved" or req["challenge"] or any(
            req[k] != request[k] for k in ("mode", "weather", "time_of_day")
        ):
            continue
        return {t["agent"]: [{"run_id": previous["id"], "summary": t["summary"], "action": t["action"]}]
                for t in previous["result"]["trace"]}
    return {}


def execute(run: dict):
    def emit(kind, message, data):
        run["events"].append({"seq": len(run["events"]) + 1, "time": time.time(),
                              "kind": kind, "message": message, "data": data})
        save(run)
    try:
        run["status"] = "running"
        emit("run_start", "Investigation started", {})
        revision = None
        if run["request"].get("revision_of"):
            previous = read(run["request"]["revision_of"])
            revision = {"run_id": previous["id"], "note": previous["review"]["note"],
                        "previous_design": previous["result"]["selected"]}
        run["result"] = run_workflow(run["request"], emit, memory=prior_memory(run["request"]), revision=revision)
        run["status"] = "awaiting_review"
        emit("complete", "Investigation ready for human review", {})
    except Exception as exc:
        run["status"] = "failed"
        run["error"] = type(exc).__name__ + ": " + str(exc)[:250]
        emit("failed", "Investigation stopped", {"error": run["error"]})


@router.get("/status")
def status():
    return runtime_status()


@router.get("/runs")
def list_runs():
    if not DB.exists():
        return []
    with LOCK, sqlite3.connect(DB) as db:
        rows = db.execute("SELECT payload FROM runs ORDER BY rowid DESC LIMIT 50").fetchall()
    runs = [json.loads(row[0]) for row in rows]
    return [{"id": r["id"], "created": r["created"], "status": r["status"],
             "mode": r["request"]["mode"], "challenge": r["request"]["challenge"]} for r in runs]


@router.post("/runs", status_code=202)
def start(req: StartRequest):
    if req.revision_of:
        previous = read(req.revision_of)
        if "seed" not in req.model_fields_set:
            req.seed = previous["request"]["seed"]
        if previous["status"] != "revision_requested" or any(
            previous["request"].get(k, 5000000) != getattr(req, k) for k in ("weather", "time_of_day", "mode", "challenge", "seed", "budget_inr")
        ):
            raise HTTPException(409, "Revision must use the same scenario as the requested review")
    if req.mode == "live":
        status = runtime_status()
        if not status["reachable"] or not status["installed"]:
            raise HTTPException(503, "Local Ollama or the configured model is unavailable. Start Ollama and install the configured model, or explicitly choose demo mode.")
    run = {"id": str(uuid4()), "created": time.time(), "status": "queued",
           "request": req.model_dump(), "events": [], "result": None}
    save(run)
    POOL.submit(execute, run)
    return public(run)


@router.get("/runs/{run_id}")
def get_run(run_id: str):
    return public(read(run_id))


@router.get("/runs/{run_id}/events")
async def stream_events(run_id: str, after: int = 0, last_event_id: str | None = Header(default=None)):
    """Replay persisted events after a cursor, then follow until execution ends."""
    read(run_id)  # Return a normal 404 before starting the stream.

    async def events():
        cursor = max(0, after, int(last_event_id) if last_event_id and last_event_id.isdigit() else 0)
        while True:
            run = await asyncio.to_thread(read, run_id)
            for event in run["events"]:
                if event["seq"] > cursor:
                    cursor = event["seq"]
                    yield f"id: {cursor}\ndata: {json.dumps(event)}\n\n"
            if run["status"] not in ("queued", "running"):
                yield "event: complete\ndata: {}\n\n"
                return
            yield ": keepalive\n\n"
            await asyncio.sleep(1)

    return StreamingResponse(events(), media_type="text/event-stream", headers={"Cache-Control": "no-cache"})


@router.get("/runs/{run_id}/scene")
def scene(run_id: str, design: Literal["baseline", "proposed"] = "baseline", option_id: str | None = None):
    run = read(run_id)
    req = run["request"]
    if design == "proposed" and not run.get("result"):
        raise HTTPException(409, "Design experiment is not complete")
    blocked = [random.Random(req["seed"]).choice(["ROAD_004", "ROAD_005", "ROAD_006"])] if req["challenge"] else []
    key = (option_id or run["result"]["selected"]) if design == "proposed" else "design_a"
    if design == "proposed" and key not in run["result"]["tested"]:
        raise HTTPException(404, "Tested design not found")
    patch = custom_patch(run["result"]["tested"]["custom"]["components"]) if key == "custom" else None
    return simulate_masterplan(design_id="design_a" if key == "custom" else key, weather=req["weather"],
                               time_of_day=req["time_of_day"], blocked_road_ids=blocked, intervention_patch=patch)


class Review(BaseModel):
    decision: Literal["approve", "request_revision"]
    note: str = Field(default="", max_length=1000)


@router.post("/runs/{run_id}/review")
def review(run_id: str, req: Review):
    run = read(run_id)
    if run["status"] != "awaiting_review":
        raise HTTPException(409, "Run is not awaiting review")
    result = run["result"]
    if req.decision == "approve" and (result["audit"]["action"] != "accept" or result["recommendation"]["action"] != "recommend" or not result.get("budget_check", {"within_budget": False})["within_budget"]):
        raise HTTPException(409, "Approval requires an accepting audit, planner recommendation and recorded passing budget check")
    run["review"] = req.model_dump()
    run["status"] = "approved" if req.decision == "approve" else "revision_requested"
    run["events"].append({"seq": len(run["events"]) + 1, "time": time.time(), "kind": "human_review",
                          "message": "Human review recorded", "data": req.model_dump()})
    save(run)
    return public(run)


@router.post("/runs/{run_id}/reveal")
def reveal(run_id: str):
    run = read(run_id)
    if run["status"] not in ("awaiting_review", "approved", "revision_requested") or not run["request"]["challenge"]:
        raise HTTPException(409, "A completed challenge is required")
    result = run["result"]
    truth = result.get("_challenge_truth")
    citations = {eid for t in result["trace"] for eid in t["evidence_ids"]}
    prediction = (result.get("challenge_prediction") or {}).get("road_id")
    run["challenge_score"] = {"injected_road": truth, "cited": truth in citations,
                              "prediction": prediction,
                              "prediction_match": prediction == truth if prediction else None,
                              "note": "Compares the locked road prediction with the injected road. Citation and prediction checks do not measure causal diagnosis accuracy."}
    save(run)
    return public(run)

