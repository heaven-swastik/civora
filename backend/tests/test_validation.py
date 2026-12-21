"""12 end-to-end acceptance tests for Living City Backend v3.0."""
from __future__ import annotations

from pathlib import Path
import pytest
from fastapi.testclient import TestClient


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("SQLITE_PATH", str(tmp_path / "test_lc.sqlite"))
    monkeypatch.setenv("CHECKPOINT_DB", str(tmp_path / "test_cp.sqlite"))
    monkeypatch.setenv("LLM_PROVIDER", "deterministic")

    from app import config
    from app.db import database, repo
    from app.api import routes
    from app.agents.graph import PlanningWorkflow

    config.settings.sqlite_path = str(tmp_path / "test_lc.sqlite")
    config.settings.checkpoint_db = str(tmp_path / "test_cp.sqlite")
    config.settings.llm_provider = "deterministic"

    routes._workflow_singleton = PlanningWorkflow(str(tmp_path / "test_cp.sqlite"))
    database.init_db()
    repo.migrate_existing_db()
    repo.seed_if_empty(config.settings.seed_data_dir)

    from app.main import app
    with TestClient(app) as c:
        yield c
    if routes._workflow_singleton:
        routes._workflow_singleton.close()
        routes._workflow_singleton = None


def test_01_seed_determinism(client: TestClient):
    r1 = client.post("/api/v1/versions/v1_baseline/simulate", json={"seed": 42, "num_days": 2, "time_slot": "morning_rush", "weather_mode": "clear", "role_pack_id": "baseline"}).json()
    r2 = client.post("/api/v1/versions/v1_baseline/simulate", json={"seed": 42, "num_days": 2, "time_slot": "morning_rush", "weather_mode": "clear", "role_pack_id": "baseline"}).json()
    assert r1["summary_metrics"] == r2["summary_metrics"]
    assert r1["qa_status"] == r2["qa_status"]
    assert r1["runtime_ms"] < 10000


def test_02_night_mode_closes_daytime_uphcs(client: TestClient):
    day = client.post("/api/v1/versions/v1_baseline/simulate", json={"seed": 42, "num_days": 2, "time_slot": "morning_rush", "weather_mode": "clear", "role_pack_id": "baseline"}).json()
    night = client.post("/api/v1/versions/v1_baseline/simulate", json={"seed": 42, "num_days": 2, "time_slot": "night", "weather_mode": "clear", "role_pack_id": "baseline"}).json()
    assert day["summary_metrics"]["open_clinics"] == 7
    assert night["summary_metrics"]["open_clinics"] == 1
    assert night["summary_metrics"]["mean_e2sfca"] < day["summary_metrics"]["mean_e2sfca"]
    assert night["summary_metrics"]["escort_unavailable_events"] > day["summary_metrics"]["escort_unavailable_events"]


def test_03_weather_parametric_stress(client: TestClient):
    clear = client.post("/api/v1/versions/v1_baseline/simulate", json={"seed": 42, "num_days": 2, "time_slot": "morning_rush", "weather_mode": "clear", "role_pack_id": "baseline"}).json()
    rain = client.post("/api/v1/versions/v1_baseline/simulate", json={"seed": 42, "num_days": 2, "time_slot": "morning_rush", "weather_mode": "monsoon_rain", "role_pack_id": "baseline"}).json()
    assert rain["summary_metrics"]["p90_travel_all_min"] > clear["summary_metrics"]["p90_travel_all_min"]


def test_04_aging_ward_stress_pack(client: TestClient):
    base = client.post("/api/v1/versions/v1_baseline/simulate", json={"seed": 42, "num_days": 2, "time_slot": "morning_rush", "weather_mode": "clear", "role_pack_id": "baseline"}).json()
    aging = client.post("/api/v1/versions/v1_baseline/simulate", json={"seed": 42, "num_days": 2, "time_slot": "morning_rush", "weather_mode": "clear", "role_pack_id": "aging_ward"}).json()
    assert aging["summary_metrics"]["clinic_trips"] > base["summary_metrics"]["clinic_trips"]


def test_05_coupled_parent_child_households(client: TestClient):
    sim = client.post("/api/v1/versions/v1_baseline/simulate", json={"seed": 42, "num_days": 2, "time_slot": "morning_rush", "weather_mode": "monsoon_rain", "role_pack_id": "baseline"}).json()
    hh = client.get(f"/api/v1/runs/{sim['run_id']}/households").json()
    assert hh["total_households"] >= 150
    types = {h["household_type"] for h in hh["returned"]}
    assert "nuclear_family" in types or "multigenerational" in types
    assert sim["summary_metrics"]["coupled_family_households"] > 20
    # Verify escort links actually exist on coupled households
    with_links = [h for h in hh["returned"] if len(h["escort_links"]) > 0]
    assert len(with_links) >= 10


def test_06_positive_counterfactual_enable_24x7(client: TestClient):
    base = client.post("/api/v1/versions/v1_baseline/simulate", json={"seed": 42, "num_days": 2, "time_slot": "night", "weather_mode": "clear", "role_pack_id": "baseline"}).json()
    v2 = client.post("/api/v1/versions", json={
        "parent_version_id": "v1_baseline",
        "patch": {
            "version_tag": "v2 (+24x7 Chowrasta)",
            "description": "Upgrade Chowrasta UPHC to 24x7",
            "update_pois": [{"id": "FAC_CLINIC_6", "is_24x7": True, "capacity_per_hr": 24}],
        },
    }).json()
    tgt = client.post(f"/api/v1/versions/{v2['version_id']}/simulate", json={"seed": 42, "num_days": 2, "time_slot": "night", "weather_mode": "clear", "role_pack_id": "baseline"}).json()
    cmp_res = client.get(f"/api/v1/compare?baseline_run_id={base['run_id']}&target_run_id={tgt['run_id']}").json()
    assert cmp_res["same_cohort_and_seed"] is True
    assert tgt["summary_metrics"]["open_clinics"] == 2
    assert tgt["summary_metrics"]["p90_travel_all_min"] <= base["summary_metrics"]["p90_travel_all_min"]


def test_07_grounded_routing_and_bad_clinic_site(client: TestClient):
    base = client.post("/api/v1/versions/v1_baseline/simulate", json={"seed": 42, "num_days": 2, "time_slot": "morning_rush", "weather_mode": "clear", "role_pack_id": "baseline"}).json()
    events = client.get(f"/api/v1/runs/{base['run_id']}/events?limit=150").json()
    for ev in events:
        if ev["dest_poi_id"]:
            assert ev["route_len_m"] + 0.1 >= ev["euclidean_m"]
    v_bad = client.post("/api/v1/versions", json={
        "parent_version_id": "v1_baseline",
        "patch": {
            "version_tag": "v2-bad", "description": "Remote corner tiny clinic",
            "add_pois": [{"id": "FAC_BAD", "name": "Bad Remote Clinic", "semantic_type": "clinic", "lon": 88.3268, "lat": 22.4622, "capacity_per_hr": 2, "is_24x7": False, "provenance": "SCENARIO_PARAM"}],
        },
    }).json()
    tgt = client.post(f"/api/v1/versions/{v_bad['version_id']}/simulate", json={"seed": 42, "num_days": 2, "time_slot": "morning_rush", "weather_mode": "clear", "role_pack_id": "baseline"}).json()
    assert tgt["summary_metrics"]["p90_vulnerable_min"] >= base["summary_metrics"]["p90_vulnerable_min"] - 2.0


def test_08_housing_surge_utility_and_overflow(client: TestClient):
    surge = client.post("/api/v1/versions/v1_baseline/simulate", json={"seed": 42, "num_days": 2, "time_slot": "evening_peak", "weather_mode": "monsoon_rain", "role_pack_id": "housing_surge"}).json()
    assert surge["summary_metrics"]["total_agents"] == 650
    assert surge["summary_metrics"]["max_clinic_utilization"] > 1.0
    assert surge["qa_status"] == "FAIL"
    util = client.get(f"/api/v1/runs/{surge['run_id']}/utility-report").json()
    assert util["extra_surge_residents"] == 150
    assert len(util["overloaded_residential_blocks"]) >= 1
    assert util["total_est_water_kld"] > 500.0


def test_09_facilities_and_bottlenecks_endpoints(client: TestClient):
    sim = client.post("/api/v1/versions/v1_baseline/simulate", json={"seed": 42, "num_days": 2, "time_slot": "evening_peak", "weather_mode": "monsoon_rain", "role_pack_id": "housing_surge"}).json()
    fac = client.get(f"/api/v1/runs/{sim['run_id']}/facilities").json()
    assert "clinics" in fac and "schools" in fac
    bn = client.get(f"/api/v1/runs/{sim['run_id']}/bottlenecks").json()
    assert "geojson" in bn and bn["geojson"]["type"] == "FeatureCollection"


def test_10_citation_guardrail(client: TestClient):
    from app.agents.tools import verify_citations
    sim = client.post("/api/v1/versions/v1_baseline/simulate", json={"seed": 42, "num_days": 2, "time_slot": "night", "weather_mode": "monsoon_rain", "role_pack_id": "baseline"}).json()
    probs = client.get(f"/api/v1/runs/{sim['run_id']}/problems").json()
    real_id = next(p["linked_event_ids"][0] for p in probs if p["linked_event_ids"])
    valid, rejected = verify_citations(sim["run_id"], [real_id, "EVT_999999999"])
    assert valid == [real_id]
    assert rejected == ["EVT_999999999"]


def test_11_cyclic_human_challenge_and_restart_resume(client: TestClient, tmp_path: Path):
    from app.agents.graph import PlanningWorkflow
    from app.api import routes

    sim = client.post("/api/v1/versions/v1_baseline/simulate", json={"seed": 42, "num_days": 2, "time_slot": "night", "weather_mode": "monsoon_rain", "role_pack_id": "baseline"}).json()
    probs = client.get(f"/api/v1/runs/{sim['run_id']}/problems").json()
    assert len(probs) >= 1

    inv = client.post(f"/api/v1/runs/{sim['run_id']}/investigate", json={"problem_id": probs[0]["problem_id"]}).json()
    assert inv["status"] == "PAUSED_FOR_HUMAN_REVIEW"
    assert len(inv["equity_findings"]) >= 1
    assert len(inv["revision_history"]) >= 3

    # Human CHALLENGE -> re-enters supervisor -> analyst -> equity -> planner -> critic -> human_gate!
    chal = client.post("/api/v1/approvals", json={
        "thread_id": inv["thread_id"],
        "intervention_id": inv["proposals"][0]["intervention_id"],
        "decision": "CHALLENGE_AND_REINVESTIGATE",
        "reviewer": "Lead Planner",
        "rationale": "Check elderly residents near Barisha interior lanes specifically",
    }).json()
    assert chal["graph_status"] == "REINVESTIGATED_PAUSED"

    # Simulate hard process restart from SQLite checkpointer!
    routes._workflow_singleton.close()
    routes._workflow_singleton = PlanningWorkflow(str(tmp_path / "test_cp.sqlite"))
    assert routes._workflow_singleton.is_paused(inv["thread_id"]) is True

    # Final human APPROVE
    apr = client.post("/api/v1/approvals", json={
        "thread_id": inv["thread_id"],
        "intervention_id": inv["proposals"][0]["intervention_id"],
        "decision": "APPROVE",
        "reviewer": "Lead Planner",
        "rationale": "Approved after second review",
    }).json()
    assert apr["new_version_id"] is not None
    assert apr["graph_status"] == "HUMAN_APPROVE"

    # Audit endpoint records BOTH Challenge and Approve!
    audit = client.get("/api/v1/audit").json()
    actions = [a["action"] for a in audit]
    assert "CHALLENGE_AND_REINVESTIGATE" in actions
    assert "APPROVE" in actions


def test_12_double_approve_rejected(client: TestClient):
    sim = client.post("/api/v1/versions/v1_baseline/simulate", json={"seed": 42, "num_days": 2, "time_slot": "night", "weather_mode": "clear", "role_pack_id": "baseline"}).json()
    probs = client.get(f"/api/v1/runs/{sim['run_id']}/problems").json()
    inv = client.post(f"/api/v1/runs/{sim['run_id']}/investigate", json={"problem_id": probs[0]["problem_id"]}).json()
    client.post("/api/v1/approvals", json={"thread_id": inv["thread_id"], "intervention_id": inv["proposals"][0]["intervention_id"], "decision": "REJECT", "rationale": "Budget unavailable"})
    again = client.post("/api/v1/approvals", json={"thread_id": inv["thread_id"], "intervention_id": inv["proposals"][0]["intervention_id"], "decision": "APPROVE"})
    assert again.status_code == 409
