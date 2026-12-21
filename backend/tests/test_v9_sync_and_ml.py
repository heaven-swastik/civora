"""Permanent pytest suite covering v9.0 state sync, role-specific SOS, ML surrogate & 2-wave LLM API."""
from __future__ import annotations

from fastapi.testclient import TestClient

from app.agents.masterplan_agents import _build_citizen_reports
from app.main import app
from app.sim.masterplan_engine import simulate_masterplan


def test_vikram_mitra_synced_with_road_005_bottleneck():
    sim_a = simulate_masterplan(design_id="design_a", weather="monsoon", time_of_day="morning")
    assert not sim_a["metrics"]["road_005_amb_ok"]
    vikram = next(r for r in sim_a["residents"] if r["id"] == "R-010")
    assert vikram["status"] != "CLEAR", "R-010 Vikram Mitra must NOT be CLEAR when ROAD_005 fails 3.2m ambulance check"

    sim_b2 = simulate_masterplan(design_id="opt_b2_balanced", weather="monsoon", time_of_day="morning")
    assert sim_b2["metrics"]["road_005_amb_ok"]
    vikram_b2 = next(r for r in sim_b2["residents"] if r["id"] == "R-010")
    assert vikram_b2["status"] == "CLEAR"


def test_role_specific_clinic_closure_sos_messages():
    sim_eve = simulate_masterplan(design_id="design_a", weather="clear", time_of_day="evening")
    reports = _build_citizen_reports(sim_eve, limit=8)
    by_id = {r["resident_id"]: r for r in reports}
    if "R-008" in by_id and by_id["R-008"]["type"] == "CLINIC_CLOSURE_CUTOFF":
        assert "physician" in by_id["R-008"]["message"].lower()
    if "R-003" in by_id and by_id["R-003"]["type"] == "CLINIC_CLOSURE_CUTOFF":
        assert "senior" in by_id["R-003"]["message"].lower()


def test_ml_status_rank_and_past_incidents_api():
    client = TestClient(app)
    r_inc = client.get("/api/v1/demo/past-incidents?limit=5")
    assert r_inc.status_code == 200
    assert "incidents" in r_inc.json()

    r_rank = client.post("/api/v1/ml/rank-redesigns", json={"weather": "monsoon"})
    assert r_rank.status_code == 200
    data = r_rank.json()
    assert len(data["ranked_options"]) == 4
    assert data["metrics"]["r2_depth"] > 0.85


def test_clear_snapshots_endpoint():
    client = TestClient(app)
    r = client.delete("/api/v1/reports/snapshots")
    assert r.status_code == 200
    assert client.get("/api/v1/reports/snapshots").json()["count"] == 0
