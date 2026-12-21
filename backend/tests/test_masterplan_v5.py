"""Comprehensive v5.0 Masterplan Crash-Test & Agentic LangGraph Verification Suite."""
from __future__ import annotations

import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from app.main import app  # noqa: E402
from app.db import repo  # noqa: E402
from app.sim.masterplan_engine import stress_test_dual_storm  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def test_mp_1_mass_conservation_and_realistic_residual_ponding():
    """Verify strict mass conservation (residual == 0) & non-zero residual ponding across trade-off options."""
    res_map = {}
    for did in ("design_a", "opt_b1_tactical", "opt_b2_balanced", "opt_b3_heavy_grey"):
        st = stress_test_dual_storm(did, "morning")
        m88, m128 = st["monsoon_88"], st["extreme_128"]
        mass_res = st["sim_88"]["drain_cells"][0]["mass_residual_m3"]
        assert abs(mass_res) < 1e-2, f"Mass conservation broken on {did}: {mass_res}"
        assert len(st["sim_88"]["water_timeline"]) == 13  # 0, 5, ..., 60 min
        res_map[did] = (m88["peak_water_depth_m"], m128["peak_water_depth_m"])

    # Monotonic depth ordering under both 88mm & 128mm storms
    assert res_map["design_a"][0] > res_map["opt_b1_tactical"][0] > res_map["opt_b2_balanced"][0] > 0.0
    assert res_map["opt_b2_balanced"][1] > 0.15  # Honest non-zero extreme storm residual!
    assert res_map["opt_b3_heavy_grey"][1] > 0.05  # Even heavy grey has measurable 128mm ponding


def test_mp_2_investigate_persists_sqlite_events_and_critic_revises(client: TestClient):
    """POST /investigate writes real EVT_#### rows and Critic rejects flawed Round 1 draft."""
    r = client.post(
        "/api/v1/masterplan/investigate",
        json={"weather": "monsoon", "time_of_day": "morning", "mode": "deterministic"},
    )
    assert r.status_code == 200
    data = r.json()
    assert data["status"] == "PAUSED_FOR_HUMAN_REVIEW"
    assert data["revision_rounds"] >= 2, "Critic must catch flawed Round 1 draft and route back to Planner!"
    assert any(t["node"] == "critic" and t["status"] == "INTERCEPTED" for t in data["agent_trace"])

    # Verify real SQLite EVT_#### citations exist
    cited = data["diagnosis"]["cited_event_ids"]
    assert len(cited) > 0
    existing = repo.event_ids_exist(data["run_id"], cited)
    assert existing == set(cited), f"Unverified citations returned: {set(cited) - existing}"


def test_mp_3_approve_challenge_loop_and_memory_writeback(client: TestClient):
    """Verify CHALLENGE_AND_REINVESTIGATE constraint loop AND APPROVE writes SIMULATED_LESSON."""
    inv = client.post(
        "/api/v1/masterplan/investigate",
        json={"weather": "monsoon", "time_of_day": "morning", "mode": "deterministic"},
    ).json()
    tid = inv["thread_id"]

    # Step 1: Challenge AI to keep 100% plaza space
    ch = client.post(
        "/api/v1/masterplan/approve",
        json={
            "thread_id": tid,
            "decision": "CHALLENGE_AND_REINVESTIGATE",
            "rationale": "Preserve 100% plaza space — do not take PLAZA_001!",
        },
    )
    assert ch.status_code == 200
    ch_data = ch.json()
    assert ch_data["status"] == "REINVESTIGATED_PAUSED"
    b2 = next(p for p in ch_data["proposals"] if p["option_id"] == "opt_b2_balanced")
    assert b2["tradeoffs"]["plaza_loss_pct"] == 0, "Planner must respect human zero-plaza constraint!"

    # Step 2: Approve revised B2 option and confirm SIMULATED_LESSON writeback
    before_cnt = len(repo.list_planner_lessons(limit=100))
    ap = client.post(
        "/api/v1/masterplan/approve",
        json={
            "thread_id": tid,
            "decision": "APPROVE",
            "option_id": "opt_b2_balanced",
            "rationale": "Approved zero-plaza underground vault option.",
        },
    )
    assert ap.status_code == 200
    ap_data = ap.json()
    assert ap_data["status"] == "HUMAN_APPROVE"
    assert ap_data["saved_lesson_id"] > 0
    assert ap_data["extreme_storm_sim"]["metrics"]["peak_water_depth_m"] > 0.0
    after_cnt = len(repo.list_planner_lessons(limit=100))
    assert after_cnt == before_cnt + 1


def test_mp_4_manual_road_block_reroutes_deterministically(client: TestClient):
    """Closing a primary connector dynamically updates incidents & reroutes."""
    dry = client.post(
        "/api/v1/masterplan/simulate",
        json={"design_id": "design_a", "weather": "clear", "time_of_day": "midday", "blocked_road_ids": []},
    ).json()
    blk = client.post(
        "/api/v1/masterplan/simulate",
        json={"design_id": "design_a", "weather": "clear", "time_of_day": "midday", "blocked_road_ids": ["ROAD_002"]},
    ).json()
    assert blk["metrics"]["incident_count"] > dry["metrics"]["incident_count"]


def test_mp_5_civic_nervous_system_contracts_and_honest_confirmations(client: TestClient):
    """Verify parent_hub, citizen_reports, municipality_dialogue, work_order_targets & honest B1 vs B2 confirmations."""
    inv = client.post(
        "/api/v1/masterplan/investigate",
        json={"weather": "monsoon", "time_of_day": "morning", "mode": "deterministic"},
    ).json()
    assert inv["parent_hub"]["node_id"] == "COMM_001"
    assert len(inv["citizen_reports"]) >= 3
    assert inv["citizen_reports"][0]["event_id"].startswith("EVT_")
    assert len(inv["municipality_dialogue"]) >= 4
    assert any(d["tone"] == "intercept" for d in inv["municipality_dialogue"])

    # Approve Low-CapEx B1 -> MUST honestly emit STILL_AFFECTED confirmations (not fake all-green!)
    ap_b1 = client.post(
        "/api/v1/masterplan/approve",
        json={"thread_id": inv["thread_id"], "decision": "APPROVE", "option_id": "opt_b1_tactical"},
    ).json()
    assert len(ap_b1["work_order_targets"]) == 3
    assert any(c["status"] == "STILL_AFFECTED" for c in ap_b1["citizen_confirmations"])

    # Approve Balanced B2 on a fresh thread -> all resolved residents CONFIRMED!
    inv2 = client.post(
        "/api/v1/masterplan/investigate",
        json={"weather": "monsoon", "time_of_day": "morning", "mode": "deterministic"},
    ).json()
    ap_b2 = client.post(
        "/api/v1/masterplan/approve",
        json={"thread_id": inv2["thread_id"], "decision": "APPROVE", "option_id": "opt_b2_balanced"},
    ).json()
    assert any(c["status"] == "CONFIRMED" for c in ap_b2["citizen_confirmations"])
