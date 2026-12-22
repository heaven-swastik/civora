import json
import time

import httpx
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.agent_lab import api, workflow


def test_local_model_records_validated_response(monkeypatch):
    def post(url, **kwargs):
        body = kwargs["json"]
        assert url.endswith("/api/chat")
        assert body["format"]["properties"]["action"]["enum"] == ["report", "monitor"]
        payload = {"action": "report", "summary": "The crossing delayed my trip.",
                   "evidence_ids": ["INC_001"], "uncertainty": "One observation."}
        return httpx.Response(200, json={"message": {"content": json.dumps(payload)}, "eval_count": 20},
                              request=httpx.Request("POST", url))
    monkeypatch.setattr(workflow.httpx, "post", post)
    decision, metadata = workflow.LocalModel().decide("resident", {}, ["report", "monitor"], ["INC_001"])
    assert decision.action == "report"
    assert metadata["provider"] == "ollama"


def test_custom_engineering_composition():
    class CustomModel(workflow.DemoModel):
        def decide(self, role, context, actions, evidence):
            if role == "engineer":
                return workflow.Decision(action="custom", components=["drain_upgrade", "clinic_24h"],
                    summary="Combine drainage and clinic coverage.", evidence_ids=evidence[:1],
                    uncertainty="Conceptual estimate."), {"provider": "test", "latency_ms": 0}
            return super().decide(role, context, actions, evidence)
    request = dict(mode="demo", weather="monsoon", time_of_day="evening", challenge=True, seed=42, budget_inr=100)
    result = workflow.run_workflow(request, lambda *args: None, model=CustomModel())
    assert result["selected"] == "custom"
    assert result["tested"]["custom"]["components"] == ["drain_upgrade", "clinic_24h"]
    assert result["tested"]["custom"]["cost"]["total_inr"] == 2680000
    assert result["tested"]["custom"]["metrics"]["clinic_open"]
    assert result["budget_check"] == {"budget_inr": 100, "estimated_inr": 2680000, "remaining_inr": -2679900, "within_budget": False}
    assert result["_challenge_truth"].startswith("ROAD_")


def test_demo_run_review_and_reveal(tmp_path, monkeypatch):
    monkeypatch.setattr(api, "DB", tmp_path / "lab.sqlite3")
    app = FastAPI()
    app.include_router(api.router)
    with TestClient(app) as client:
        response = client.post("/api/v1/agent-lab/runs", json={"mode": "demo", "challenge": True})
        assert response.status_code == 202
        assert "seed" not in response.json()["request"]
        run_id = response.json()["id"]
        for _ in range(150):
            run = client.get("/api/v1/agent-lab/runs/" + run_id).json()
            if run["status"] not in ("queued", "running"):
                break
            time.sleep(0.1)
        assert run["status"] == "awaiting_review", run.get("error")
        assert "_challenge_truth" not in run["result"]
        assert run["result"]["metrics"]["model_calls"] == 0
        assert run["result"]["challenge_prediction"]["road_id"].startswith("ROAD_")
        assert all(t["provider"] == "deterministic demo" for t in run["result"]["trace"])
        base = "/api/v1/agent-lab/runs/" + run_id
        stream = client.get(base + "/events", headers={"Last-Event-ID": "2"})
        assert stream.status_code == 200
        assert "id: 1\n" not in stream.text and "id: 2\n" not in stream.text
        assert "event: complete" in stream.text
        assert "id: 3\n" in stream.text
        revealed = client.post(base + "/reveal").json()
        assert revealed["challenge_score"]["injected_road"].startswith("ROAD_")
        assert revealed["challenge_score"]["prediction_match"] == (
            revealed["challenge_score"]["prediction"] == revealed["challenge_score"]["injected_road"])
        reviewed = client.post(base + "/review", json={"decision": "request_revision", "note": "Review residual access."}).json()
        assert reviewed["status"] == "revision_requested"
        req = {**reviewed["request"], "revision_of": run_id}
        assert client.post("/api/v1/agent-lab/runs", json={**req, "weather": "clear"}).status_code == 409

