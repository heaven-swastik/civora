import time
from types import SimpleNamespace

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.planning import api
from app.planning.scenario import build_scenario, collect_issues, preferred_graph, score_findings, shortest
from app.planning.evaluation import blind_trial, root_survey
import networkx as nx


def test_blind_trial_scores_frozen_predictions():
    result = blind_trial(80)
    assert len(result["cases"]) == result["count"] == 80
    assert result["correct"] == sum(c["prediction"] == c["truth"] for c in result["cases"])
    assert result["false_positives"] == sum(c["prediction"] is not None and c["prediction"] != c["truth"]
                                           for c in result["cases"])
    assert 0 <= result["precision"] <= 1 and 0 <= result["recall"] <= 1


def test_root_survey_uses_model_counterfactuals():
    scenario = build_scenario("monsoon")
    issue = next(i for i in collect_issues(scenario, 1440) if i["kind"] == "flood")
    result = root_survey("monsoon", issue["slot"], issue)
    assert result["baseline_mm"] > 0
    assert len(result["checks"]) >= 3
    assert result["checks"][0]["depth_mm"] <= result["baseline_mm"]
    assert "not directly modeled" in result["note"]


def test_model_blind_test_withholds_reference_labels(tmp_path, monkeypatch):
    monkeypatch.setattr(api, "DB", tmp_path / "planner.sqlite3")
    monkeypatch.setattr(api, "runtime_status", lambda: {"installed": True})
    seen = []

    class TestModel:
        def decide(self, role, context, actions, evidence):
            seen.append(context)
            assert set(context["survey"]) == {"mode", "water_mm", "width_m", "closed", "rules"}
            return SimpleNamespace(action="clear", summary="Test response"), {"latency_ms": 1}

    monkeypatch.setattr(api, "LocalModel", TestModel)
    app = FastAPI()
    app.include_router(api.router)
    with TestClient(app) as client:
        session = client.post("/api/v1/planning/sessions", json={"weather": "clear"}).json()
        endpoint = "/api/v1/planning/sessions/" + session["id"] + "/model-blind-test"
        assert client.post(endpoint).status_code == 202
        for _ in range(100):
            result = client.get(endpoint).json()
            if result["status"] != "running":
                break
            time.sleep(.05)
        assert result["status"] == "complete"
        assert len(seen) == result["completed"] == 6
        assert len(result["result"]["cases"]) == 6
        assert client.post(endpoint, params={"guarded": True}).status_code == 202
        for _ in range(100):
            guarded = client.get(endpoint, params={"guarded": True}).json()
            if guarded["status"] != "running":
                break
            time.sleep(.05)
        assert guarded["status"] == "complete"
        assert guarded["result"]["corrected"] >= 0
        assert all("raw_prediction" in c and "guard_corrected" in c for c in guarded["result"]["cases"])


def test_exposure_preferences_change_passable_route_without_mutating_network():
    graph = nx.Graph()
    graph.add_edge("a", "b", weight=10, road={"water_depth_m": .1})
    graph.add_edge("a", "c", weight=6, road={"water_depth_m": 0})
    graph.add_edge("c", "b", weight=6, road={"water_depth_m": 0})
    assert shortest(preferred_graph(graph, {"risk_tolerance": "LOW"}), "a", "b") == ["a", "c", "b"]
    assert shortest(preferred_graph(graph, {"risk_tolerance": "HIGH"}), "a", "b") == ["a", "b"]
    assert graph["a"]["b"]["weight"] == 10


def test_reproducible_journeys_and_evidence():
    scenario = build_scenario("monsoon")
    assert scenario == build_scenario("monsoon")
    assert len(scenario["legs"]) == 4 * len(scenario["residents"])
    for resident in scenario["residents"]:
        legs = [l for l in scenario["legs"] if l["resident_id"] == resident["id"]]
        assert all(a["path"][-1] == b["path"][0] for a, b in zip(legs, legs[1:]))
    for observation in scenario["observations"]:
        assert observation["detection"]["rule"]
        if observation["kind"] == "flood":
            assert observation["detection"]["measurement"] >= observation["detection"]["limit"]
        if observation["kind"] == "availability":
            continue  # Opening hours are checked before departure.
        leg = next(l for l in scenario["legs"] if l["observation_id"] == observation["id"])
        assert [observation["x"], observation["z"]] in leg["path"]
        assert leg["start"] <= observation["minute"] <= leg["arrival"] + .01
    issues = collect_issues(scenario, 1440)
    assert issues and not collect_issues(scenario, 419)
    assert any(len(i["resident_ids"]) > 1 for i in issues)
    assert all(i["id"] in scenario["truth"] for i in issues)
    score = score_findings(scenario, [issues[0]["id"], "invented"])
    assert score["true_positives"] == 1 and score["false_positives"] == 1
    assert score["missed"] > 0


def test_review_gate_and_applied_outcome(tmp_path, monkeypatch):
    monkeypatch.setattr(api, "DB", tmp_path / "planner.sqlite3")
    app = FastAPI()
    app.include_router(api.router)
    with TestClient(app) as client:
        session = client.post("/api/v1/planning/sessions", json={"weather": "monsoon"}).json()
        schedule = session["encounter_schedule"]
        assert schedule and all(e["start"] <= e["minute"] for e in schedule)
        assert [e["minute"] for e in schedule] == sorted(e["minute"] for e in schedule)
        base = "/api/v1/planning/sessions/" + session["id"]
        full = client.get(base, params={"minute": 1440}).json()
        score = client.get(base + "/observer-score", params={"minute": 1440}).json()
        assert score["true_positives"] == len(full["issues"])
        assert score["false_positives"] == 0 and score["missed"] > 0
        issue = full["issues"][0]
        payload = {"issue_id": issue["id"], "minute": 1440, "mode": "demo"}
        assert client.post(base + "/investigate", json=payload).status_code == 409
        assert client.post(base + "/verify", json=payload).status_code == 200
        assert client.post(base + "/investigate", json=payload).status_code == 202
        for _ in range(150):
            full = client.get(base, params={"minute": 1440}).json()
            inv = full["investigations"][-1]
            if inv["status"] != "running":
                break
            time.sleep(.1)
        assert inv["status"] == "review", inv
        assert len(inv["result"]["proposals"]) == 3
        assert not full["history"]
        approved = client.post(base + "/review", params={"minute": 1440},
                               json={"investigation_id": inv["id"], "decision": "approve"}).json()
        outcome = approved["history"][-1]["outcome"]
        assert outcome["changes"] and outcome["after"] != outcome["before"]
        assert client.post(base + "/review", json={"investigation_id": inv["id"], "decision": "approve"}).status_code == 409
        legs = client.get(base + "/journeys", params={"design": outcome["design_id"]}).json()
        assert len(legs) == len(full["legs"])


def test_rejection_does_not_apply(tmp_path, monkeypatch):
    monkeypatch.setattr(api, "DB", tmp_path / "planner.sqlite3")
    app = FastAPI()
    app.include_router(api.router)
    with TestClient(app) as client:
        session = client.post("/api/v1/planning/sessions", json={}).json()
        base = "/api/v1/planning/sessions/" + session["id"]
        issue = client.get(base, params={"minute": 1440}).json()["issues"][0]
        payload = {"issue_id": issue["id"], "minute": 1440, "mode": "demo"}
        client.post(base + "/verify", json=payload)
        client.post(base + "/investigate", json=payload)
        for _ in range(150):
            inv = client.get(base, params={"minute": 1440}).json()["investigations"][-1]
            if inv["status"] != "running":
                break
            time.sleep(.1)
        response = client.post(base + "/review", json={"investigation_id": inv["id"], "decision": "reject"})
        assert response.json()["history"][-1]["outcome"] is None


def test_planner_override_requires_reason_and_records_selected_design(tmp_path, monkeypatch):
    monkeypatch.setattr(api, "DB", tmp_path / "planner.sqlite3")
    monkeypatch.setattr(api, "apply_proposal", lambda weather, slot, design: {"design_id": design})
    app = FastAPI()
    app.include_router(api.router)
    with TestClient(app) as client:
        session = client.post("/api/v1/planning/sessions", json={}).json()
        base = "/api/v1/planning/sessions/" + session["id"]
        issue = client.get(base, params={"minute": 1440}).json()["issues"][0]
        def add_review(record):
            record["investigations"].append({
                "id": "review-test", "issue_id": issue["id"], "status": "review",
                "result": {"selected": "first", "proposals": {"first": {}, "second": {}},
                           "audit": {"action": "revise"}, "recommendation": {"action": "revise"}},
            })
        api.update(session["id"], add_review)
        payload = {"investigation_id": "review-test", "decision": "approve", "design_id": "second"}
        assert client.post(base + "/review", json=payload).status_code == 409
        assert client.post(base + "/review", json={**payload, "human_override": True}).status_code == 409
        assert client.post(base + "/review", json={**payload, "design_id": "missing"}).status_code == 400
        response = client.post(base + "/review", json={**payload, "human_override": True,
                                                        "note": "Planner reviewed the tradeoffs"})
        assert response.status_code == 200
        history = response.json()["history"][-1]
        assert history["human_override"] is True
        assert history["outcome"]["design_id"] == "second"


def test_stress_and_field_measurements(tmp_path, monkeypatch):
    monkeypatch.setattr(api, "DB", tmp_path / "planner.sqlite3")
    app = FastAPI()
    app.include_router(api.router)
    with TestClient(app) as client:
        session = client.post("/api/v1/planning/sessions", json={"weather": "monsoon"}).json()
        base = "/api/v1/planning/sessions/" + session["id"]
        stress = client.get(base + "/stress-test", params={"slot": "morning", "design": "opt_b2_balanced"})
        assert stress.status_code == 200
        rows = stress.json()["rows"]
        assert [r["rain_mm_hr"] for r in rows] == [66, 88, 110]
        assert sum(g["people"] for g in rows[0]["baseline"]["groups"].values()) == len(session["residents"])
        assert client.get(base + "/stress-test", params={"slot": "morning", "design": "unknown"}).status_code == 400
        payload = {"source": "Test fixture", "samples": [
            {"road_id": "ROAD_005", "rain_mm_hr": 88, "measured_depth_mm": 40, "storm_minute": 35}]}
        check = client.post(base + "/field-check", json=payload)
        assert check.status_code == 200
        assert check.json()["count"] == 1
        assert client.get(base + "/field-check").json()["source"] == "Test fixture"
        payload["samples"][0]["road_id"] = "missing"
        assert client.post(base + "/field-check", json=payload).status_code == 422
