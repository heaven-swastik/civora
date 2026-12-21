"""Typed SQLite repository functions (v3.0 — rich multi-domain analytics + audit history)."""
from __future__ import annotations

import gzip
import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from app.db.database import get_conn
from app.schemas.contract import RoleProfile, StressPack, VersionSummary


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def migrate_existing_db() -> None:
    """Safely add v3.0/v3.5 columns and tables if an older SQLite DB already exists."""
    conn = get_conn()
    try:
        cols = {r["name"] for r in conn.execute("PRAGMA table_info(sim_runs)").fetchall()}
        additions = [
            ("facility_loads_json", "TEXT NOT NULL DEFAULT '{}'"),
            ("edge_bottlenecks_json", "TEXT NOT NULL DEFAULT '[]'"),
            ("households_json", "TEXT NOT NULL DEFAULT '[]'"),
            ("utility_report_json", "TEXT NOT NULL DEFAULT '{}'"),
        ]
        for cname, cdef in additions:
            if cname not in cols:
                conn.execute(f"ALTER TABLE sim_runs ADD COLUMN {cname} {cdef}")
        conn.execute(
            """CREATE TABLE IF NOT EXISTS incident_archive (
                id TEXT PRIMARY KEY,
                sim_day INTEGER NOT NULL,
                sim_time_label TEXT NOT NULL,
                event_type TEXT NOT NULL,
                severity TEXT NOT NULL,
                title TEXT NOT NULL,
                reporter_name TEXT NOT NULL,
                reporter_role TEXT NOT NULL,
                area_label TEXT NOT NULL,
                lon REAL NOT NULL,
                lat REAL NOT NULL,
                affected_count INTEGER NOT NULL,
                cause_summary TEXT NOT NULL,
                evidence_json TEXT NOT NULL DEFAULT '{}',
                zone_geojson TEXT NOT NULL DEFAULT '{}',
                run_id TEXT,
                status TEXT NOT NULL DEFAULT 'OPEN',
                created_at TEXT NOT NULL
            )"""
        )
        conn.execute(
            """CREATE TABLE IF NOT EXISTS planner_lessons (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                domain TEXT NOT NULL,
                source TEXT NOT NULL,
                title TEXT NOT NULL,
                problem_pattern TEXT NOT NULL,
                intervention_type TEXT NOT NULL,
                measured_delta_json TEXT NOT NULL DEFAULT '{}',
                verdict TEXT NOT NULL,
                lesson_text TEXT NOT NULL,
                created_at TEXT NOT NULL
            )"""
        )
        conn.execute(
            """CREATE TABLE IF NOT EXISTS resident_life_log (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                sim_day INTEGER NOT NULL,
                time_label TEXT NOT NULL,
                weather TEXT NOT NULL,
                design_id TEXT NOT NULL,
                resident_id TEXT NOT NULL,
                resident_name TEXT NOT NULL,
                resident_role TEXT NOT NULL,
                activity TEXT NOT NULL,
                usual_route TEXT NOT NULL,
                chosen_action TEXT NOT NULL,
                chosen_route TEXT NOT NULL,
                water_depth_m REAL NOT NULL DEFAULT 0.0,
                delay_min REAL NOT NULL DEFAULT 0.0,
                mood TEXT NOT NULL DEFAULT 'calm',
                reason TEXT NOT NULL,
                reported_to_parent INTEGER NOT NULL DEFAULT 0,
                complaint_headline TEXT NOT NULL DEFAULT '',
                llm_provider TEXT NOT NULL DEFAULT 'deterministic',
                created_at TEXT NOT NULL
            )"""
        )
        conn.execute(
            """CREATE TABLE IF NOT EXISTS report_snapshots (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                slot TEXT NOT NULL,
                label TEXT NOT NULL,
                design_id TEXT NOT NULL,
                weather TEXT NOT NULL,
                metrics_json TEXT NOT NULL DEFAULT '{}',
                image_data_url TEXT NOT NULL,
                created_at TEXT NOT NULL
            )"""
        )
        # Seed real verified urban-planning engineering guidelines ONCE (never fabricated sim results!)
        cnt = conn.execute("SELECT COUNT(*) FROM planner_lessons WHERE source = 'DESIGN_GUIDELINE'").fetchone()[0]
        if cnt == 0:
            now = utc_now()
            guidelines = [
                (
                    "healthcare_access", "DESIGN_GUIDELINE",
                    "Reuse & Extend Existing UPHC Before Building New Shell",
                    "Daytime clinics close after 17:30, leaving elderly/maternal residents cut off at night.",
                    "ENABLE_24X7", "{}", "RULE",
                    "IPHS / Urban Primary Care principle: before committing CapEx to a brand-new clinic building (risking an empty daytime shell <20% util), test staffing an existing well-located UPHC for 24x7 shifts.",
                    now,
                ),
                (
                    "drainage_flood", "DESIGN_GUIDELINE",
                    "Low-Lying Arterial Drainage & Micro-Elevation Before Road Widening",
                    "Monsoon rain floods low-lying streets, dropping effective speed and stranding emergency vehicles.",
                    "DRAINAGE_UPGRADE", "{}", "RULE",
                    "CPHEEO Stormwater Drainage Manual & KMC monsoon norm: widening asphalt without stormwater outfall capacity worsens waterlogging; prioritize culvert/desilting relief and permeable shoulders in low-lying pockets.",
                    now,
                ),
                (
                    "traffic_gridlock", "DESIGN_GUIDELINE",
                    "Bypass / Emergency Corridor + Staggered Peak Beats Blind Widening",
                    "Peak commute V/C > 1.0 causes parent-child pickup cascades and blocks narrow cross-lanes.",
                    "AMBULANCE_CORRIDOR", "{}", "RULE",
                    "URDPFI / Induced-Demand principle: designate parking-free micro-ambulance corridors and stagger school bell shifts before widening neighborhood lanes (which invites private car spillover).",
                    now,
                ),
                (
                    "utility_water", "DESIGN_GUIDELINE",
                    "Check CPHEEO 135 LPCD Water & Sewer Headroom Before High-Rise Approval",
                    "Architect adds residential towers raising block density > 1.15x designed capacity.",
                    "UTILITY_CHECK", "{}", "RULE",
                    "CPHEEO India Urban Water Norm (135 LPCD): require paired water-storage/trunk-line and drainage runoff verification whenever proposed towers exceed 1.15x local slot capacity.",
                    now,
                ),
                (
                    "hospital_disconnect", "DESIGN_GUIDELINE",
                    "WHO Golden-Hour Walkable Catchment for Vulnerable Cohorts",
                    "Single-facility closure or canal/lane blockage disconnects elderly or maternal pockets (>15-20 min).",
                    "ADD_CLINIC", "{}", "RULE",
                    "URDPFI / Equity Accessibility norm: avoid placing a new clinic within <220m of an existing facility; site decentralized 24x7 primary posts in underserved pockets with >20 min P90 travel.",
                    now,
                ),
                (
                    "empty_shell", "DESIGN_GUIDELINE",
                    "Co-Locate Staff & Safe Pedestrian Access to Prevent Empty Shells",
                    "Open facility operates below 20% utilization despite neighborhood access complaints.",
                    "EXPAND_CAP", "{}", "RULE",
                    "Avoid adding physical beds when utilization <20%; investigate missing last-mile pedestrian links, unsafe night lighting, or doctor shift gaps first.",
                    now,
                ),
            ]
            conn.executemany(
                """INSERT INTO planner_lessons(
                    domain, source, title, problem_pattern, intervention_type,
                    measured_delta_json, verdict, lesson_text, created_at
                ) VALUES (?,?,?,?,?,?,?,?,?)""",
                guidelines,
            )
        conn.commit()
    finally:
        conn.close()


def seed_if_empty(seed_dir: str) -> None:
    from app.sim.graph import compute_config_hash

    sd = Path(seed_dir)
    city_data = json.loads((sd / "kolkata_behala_seed.json").read_text(encoding="utf-8"))
    roles_data = json.loads((sd / "role_presets.json").read_text(encoding="utf-8"))

    conn = get_conn()
    try:
        cur = conn.execute("SELECT COUNT(*) FROM cities WHERE id = ?", (city_data["city_id"],))
        if cur.fetchone()[0] == 0:
            now = utc_now()
            conn.execute(
                "INSERT INTO cities(id, name, center_json, bounds_json, created_at) VALUES (?,?,?,?,?)",
                (
                    city_data["city_id"],
                    city_data["city_name"],
                    json.dumps(city_data["center"]),
                    json.dumps(city_data["bounds"]),
                    now,
                ),
            )
            conn.execute(
                """INSERT INTO city_versions(
                    id, city_id, parent_version_id, version_tag, description,
                    city_json, patch_json, config_hash, is_baseline, created_at
                ) VALUES (?,?,?,?,?,?,?,?,?,?)""",
                (
                    "v1_baseline",
                    city_data["city_id"],
                    None,
                    "v1 (Baseline)",
                    "Default Behala Kolkata sub-corridor (Vidyasagar 24x7 + daytime UPHC proxies)",
                    json.dumps(city_data),
                    None,
                    compute_config_hash(city_data),
                    1,
                    now,
                ),
            )
        # Always keep role presets synced with latest role_presets.json
        for r in roles_data["roles"]:
            conn.execute(
                "INSERT OR REPLACE INTO role_configs(id, kind, payload_json) VALUES (?,?,?)",
                (r["role_id"], "role", json.dumps(r)),
            )
        for sp in roles_data["stress_packs"]:
            conn.execute(
                "INSERT OR REPLACE INTO role_configs(id, kind, payload_json) VALUES (?,?,?)",
                (sp["pack_id"], "stress_pack", json.dumps(sp)),
            )
        conn.commit()
    finally:
        conn.close()


def get_primary_city() -> dict[str, Any]:
    conn = get_conn()
    try:
        row = conn.execute("SELECT * FROM cities LIMIT 1").fetchone()
        if not row:
            raise ValueError("No city seeded in database.")
        versions = [
            VersionSummary(
                version_id=v["id"],
                parent_version_id=v["parent_version_id"],
                version_tag=v["version_tag"],
                description=v["description"],
                config_hash=v["config_hash"],
                is_baseline=bool(v["is_baseline"]),
                created_at=v["created_at"],
            )
            for v in conn.execute(
                "SELECT * FROM city_versions WHERE city_id = ? ORDER BY created_at ASC", (row["id"],)
            ).fetchall()
        ]
        base_v = conn.execute(
            "SELECT city_json FROM city_versions WHERE city_id = ? AND is_baseline = 1 LIMIT 1",
            (row["id"],),
        ).fetchone()
        return {
            "id": row["id"],
            "name": row["name"],
            "center": json.loads(row["center_json"]),
            "bounds": json.loads(row["bounds_json"]),
            "base_city": json.loads(base_v["city_json"]),
            "versions": versions,
        }
    finally:
        conn.close()


def get_version(version_id: str) -> dict[str, Any] | None:
    conn = get_conn()
    try:
        row = conn.execute("SELECT * FROM city_versions WHERE id = ?", (version_id,)).fetchone()
        if not row:
            return None
        return {
            "id": row["id"],
            "city_id": row["city_id"],
            "parent_version_id": row["parent_version_id"],
            "version_tag": row["version_tag"],
            "description": row["description"],
            "city": json.loads(row["city_json"]),
            "config_hash": row["config_hash"],
            "is_baseline": bool(row["is_baseline"]),
            "created_at": row["created_at"],
        }
    finally:
        conn.close()


def create_version(
    version_id: str,
    city_id: str,
    parent_version_id: str,
    version_tag: str,
    description: str,
    city_dict: dict[str, Any],
    patch_dict: dict[str, Any],
    config_hash: str,
) -> None:
    conn = get_conn()
    try:
        conn.execute(
            """INSERT INTO city_versions(
                id, city_id, parent_version_id, version_tag, description,
                city_json, patch_json, config_hash, is_baseline, created_at
            ) VALUES (?,?,?,?,?,?,?,?,?,?)""",
            (
                version_id, city_id, parent_version_id, version_tag, description,
                json.dumps(city_dict), json.dumps(patch_dict), config_hash, 0, utc_now(),
            ),
        )
        conn.commit()
    finally:
        conn.close()


def get_roles_and_packs() -> tuple[list[RoleProfile], list[StressPack]]:
    conn = get_conn()
    try:
        rows = conn.execute("SELECT kind, payload_json FROM role_configs").fetchall()
        roles = [RoleProfile(**json.loads(r["payload_json"])) for r in rows if r["kind"] == "role"]
        packs = [StressPack(**json.loads(r["payload_json"])) for r in rows if r["kind"] == "stress_pack"]
        return roles, packs
    finally:
        conn.close()


def save_simulation_result(
    run_id: str,
    version_id: str,
    seed: int,
    num_agents: int,
    num_days: int,
    time_slot: str,
    weather_mode: str,
    role_pack_id: str,
    runtime_ms: int,
    qa_status: str,
    summary_metrics: dict[str, Any],
    conditions: dict[str, Any],
    clinic_loads: dict[str, Any],
    facility_loads: dict[str, Any],
    edge_bottlenecks: list[dict[str, Any]],
    households: list[dict[str, Any]],
    utility_report: dict[str, Any],
    heatmap_geojson: dict[str, Any],
    metrics_hash: str,
    events: list[dict[str, Any]],
    frames_by_day: dict[int, list[dict[str, Any]]],
    problems: list[dict[str, Any]],
) -> None:
    conn = get_conn()
    try:
        conn.execute(
            """INSERT INTO sim_runs(
                id, version_id, seed, num_agents, num_days, time_slot, weather_mode,
                role_pack_id, runtime_ms, qa_status, summary_metrics_json, conditions_json,
                clinic_loads_json, facility_loads_json, edge_bottlenecks_json,
                households_json, utility_report_json, heatmap_geojson, metrics_hash, created_at
            ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (
                run_id, version_id, seed, num_agents, num_days, time_slot, weather_mode,
                role_pack_id, runtime_ms, qa_status, json.dumps(summary_metrics),
                json.dumps(conditions), json.dumps(clinic_loads), json.dumps(facility_loads),
                json.dumps(edge_bottlenecks), json.dumps(households), json.dumps(utility_report),
                json.dumps(heatmap_geojson), metrics_hash, utc_now(),
            ),
        )
        conn.executemany(
            """INSERT INTO sim_events(
                run_id, agent_id, role_id, sim_day, depart_min, activity, dest_poi_id,
                mode, travel_min, wait_min, cost_inr, route_len_m, euclidean_m, failed, reason
            ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            [
                (
                    run_id, ev["agent_id"], ev["role_id"], ev["sim_day"], ev["depart_min"],
                    ev["activity"], ev["dest_poi_id"], ev["mode"], ev["travel_min"],
                    ev["wait_min"], ev["cost_inr"], ev["route_len_m"], ev["euclidean_m"],
                    1 if ev["failed"] else 0, ev["reason"],
                )
                for ev in events
            ],
        )
        for day, frames in frames_by_day.items():
            blob = gzip.compress(json.dumps(frames, separators=(",", ":")).encode("utf-8"))
            conn.execute(
                "INSERT INTO frames_cache(run_id, sim_day, step_min, frames_gzip) VALUES (?,?,?,?)",
                (run_id, day, 10, blob),
            )
        if problems:
            conn.executemany(
                """INSERT INTO problem_reports(
                    id, run_id, severity_score, severity_band, confidence_band,
                    center_lon, center_lat, affected_agents, payload_json
                ) VALUES (?,?,?,?,?,?,?,?,?)""",
                [
                    (
                        f"{run_id}:{p['problem_id']}", run_id, p["severity_score"], p["severity_band"],
                        p["confidence_band"], p["center_lon"], p["center_lat"],
                        p["affected_agents"], json.dumps(p),
                    )
                    for p in problems
                ],
            )
        conn.commit()
    finally:
        conn.close()


def get_run(run_id: str) -> dict[str, Any] | None:
    conn = get_conn()
    try:
        r = conn.execute("SELECT * FROM sim_runs WHERE id = ?", (run_id,)).fetchone()
        if not r:
            return None
        return {
            "id": r["id"],
            "version_id": r["version_id"],
            "seed": r["seed"],
            "num_agents": r["num_agents"],
            "num_days": r["num_days"],
            "time_slot": r["time_slot"],
            "weather_mode": r["weather_mode"],
            "role_pack_id": r["role_pack_id"],
            "runtime_ms": r["runtime_ms"],
            "qa_status": r["qa_status"],
            "summary_metrics": json.loads(r["summary_metrics_json"]),
            "conditions": json.loads(r["conditions_json"]),
            "clinic_loads": json.loads(r["clinic_loads_json"]),
            "facility_loads": json.loads(r["facility_loads_json"]) if "facility_loads_json" in r.keys() else {},
            "edge_bottlenecks": json.loads(r["edge_bottlenecks_json"]) if "edge_bottlenecks_json" in r.keys() else [],
            "households": json.loads(r["households_json"]) if "households_json" in r.keys() else [],
            "utility_report": json.loads(r["utility_report_json"]) if "utility_report_json" in r.keys() else {},
            "heatmap_geojson": json.loads(r["heatmap_geojson"]),
            "metrics_hash": r["metrics_hash"],
            "created_at": r["created_at"],
        }
    finally:
        conn.close()


def get_frames(run_id: str, day: int = 1) -> list[dict[str, Any]] | None:
    conn = get_conn()
    try:
        r = conn.execute(
            "SELECT frames_gzip FROM frames_cache WHERE run_id = ? AND sim_day = ? LIMIT 1",
            (run_id, day),
        ).fetchone()
        if not r:
            return None
        return json.loads(gzip.decompress(r["frames_gzip"]).decode("utf-8"))
    finally:
        conn.close()


def get_problems(run_id: str, min_severity: float = 0.0) -> list[dict[str, Any]]:
    conn = get_conn()
    try:
        rows = conn.execute(
            "SELECT payload_json FROM problem_reports WHERE run_id = ? AND severity_score >= ? ORDER BY severity_score DESC",
            (run_id, min_severity),
        ).fetchall()
        return [json.loads(r["payload_json"]) for r in rows]
    finally:
        conn.close()


def get_events(
    run_id: str,
    agent_id: str | None = None,
    failed: bool | None = None,
    reason: str | None = None,
    limit: int = 200,
) -> list[dict[str, Any]]:
    conn = get_conn()
    try:
        clauses = ["run_id = ?"]
        params: list[Any] = [run_id]
        if agent_id:
            clauses.append("agent_id = ?")
            params.append(agent_id)
        if failed is not None:
            clauses.append("failed = ?")
            params.append(1 if failed else 0)
        if reason:
            clauses.append("reason = ?")
            params.append(reason)
        params.append(min(max(limit, 1), 10000))
        rows = conn.execute(
            f"SELECT * FROM sim_events WHERE {' AND '.join(clauses)} ORDER BY id ASC LIMIT ?",
            params,
        ).fetchall()
        out = []
        for r in rows:
            d = dict(r)
            d["failed"] = bool(d["failed"])
            out.append(d)
        return out
    finally:
        conn.close()


def event_ids_exist(run_id: str, event_ids: list[str]) -> set[str]:
    numeric_ids = [int(eid[4:]) for eid in event_ids if eid.startswith("EVT_") and eid[4:].isdigit()]
    if not numeric_ids:
        return set()
    conn = get_conn()
    try:
        ph = ",".join("?" for _ in numeric_ids)
        rows = conn.execute(
            f"SELECT id FROM sim_events WHERE run_id = ? AND id IN ({ph})",
            [run_id, *numeric_ids],
        ).fetchall()
        return {f"EVT_{r['id']}" for r in rows}
    finally:
        conn.close()


def save_agent_thread(
    thread_id: str,
    run_id: str,
    problem_id: str,
    llm_provider: str,
    fallback_used: bool,
    output: dict[str, Any],
    status: str = "PAUSED_FOR_HUMAN_REVIEW",
) -> None:
    conn = get_conn()
    try:
        conn.execute(
            """INSERT OR REPLACE INTO agent_threads(
                thread_id, run_id, problem_id, llm_provider, fallback_used, output_json, status, created_at
            ) VALUES (?,?,?,?,?,?,?,?)""",
            (thread_id, run_id, problem_id, llm_provider, 1 if fallback_used else 0, json.dumps(output), status, utc_now()),
        )
        conn.commit()
    finally:
        conn.close()


def get_agent_thread(thread_id: str) -> dict[str, Any] | None:
    conn = get_conn()
    try:
        r = conn.execute("SELECT * FROM agent_threads WHERE thread_id = ?", (thread_id,)).fetchone()
        if not r:
            return None
        return {
            "thread_id": r["thread_id"],
            "run_id": r["run_id"],
            "problem_id": r["problem_id"],
            "llm_provider": r["llm_provider"],
            "fallback_used": bool(r["fallback_used"]),
            "output": json.loads(r["output_json"]),
            "status": r["status"],
        }
    finally:
        conn.close()


def update_thread_status(thread_id: str, status: str) -> None:
    conn = get_conn()
    try:
        conn.execute("UPDATE agent_threads SET status = ? WHERE thread_id = ?", (status, thread_id))
        conn.commit()
    finally:
        conn.close()


def append_audit(
    actor: str,
    action: str,
    thread_id: str | None = None,
    city_id: str | None = None,
    intervention_id: str | None = None,
    human_mod: dict[str, Any] | None = None,
    rationale: str = "",
) -> int:
    conn = get_conn()
    try:
        cur = conn.execute(
            """INSERT INTO approvals_audit(
                thread_id, city_id, actor, action, intervention_id, human_mod_json, rationale, created_at
            ) VALUES (?,?,?,?,?,?,?,?)""",
            (
                thread_id, city_id, actor, action, intervention_id,
                json.dumps(human_mod) if human_mod else None, rationale, utc_now(),
            ),
        )
        conn.commit()
        return int(cur.lastrowid)
    finally:
        conn.close()


def list_audit(city_id: str | None = None, limit: int = 100) -> list[dict[str, Any]]:
    conn = get_conn()
    try:
        if city_id:
            rows = conn.execute(
                "SELECT * FROM approvals_audit WHERE city_id = ? ORDER BY id DESC LIMIT ?",
                (city_id, min(limit, 500)),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM approvals_audit ORDER BY id DESC LIMIT ?",
                (min(limit, 500),),
            ).fetchall()
        out = []
        for r in rows:
            d = dict(r)
            d["human_mod"] = json.loads(d["human_mod_json"]) if d["human_mod_json"] else None
            d.pop("human_mod_json", None)
            out.append(d)
        return out
    finally:
        conn.close()


def save_incident(inc: dict[str, Any]) -> None:
    conn = get_conn()
    try:
        conn.execute(
            """INSERT OR REPLACE INTO incident_archive(
                id, sim_day, sim_time_label, event_type, severity, title,
                reporter_name, reporter_role, area_label, lon, lat,
                affected_count, cause_summary, evidence_json, zone_geojson,
                run_id, status, created_at
            ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (
                inc["id"], inc["sim_day"], inc["sim_time_label"], inc["event_type"],
                inc["severity"], inc["title"], inc["reporter_name"], inc["reporter_role"],
                inc["area_label"], inc["lon"], inc["lat"], inc["affected_count"],
                inc["cause_summary"], json.dumps(inc.get("evidence", {})),
                json.dumps(inc.get("zone_geojson", {})), inc.get("run_id"),
                inc.get("status", "OPEN"), inc.get("created_at") or utc_now(),
            ),
        )
        conn.commit()
    finally:
        conn.close()


def list_incidents(limit: int = 40) -> list[dict[str, Any]]:
    conn = get_conn()
    try:
        rows = conn.execute(
            "SELECT * FROM incident_archive ORDER BY created_at DESC, sim_day DESC LIMIT ?",
            (min(limit, 200),),
        ).fetchall()
        out = []
        for r in rows:
            d = dict(r)
            d["evidence"] = json.loads(d.pop("evidence_json") or "{}")
            d["zone_geojson"] = json.loads(d.pop("zone_geojson") or "{}")
            out.append(d)
        return out
    finally:
        conn.close()


def add_planner_lesson(
    domain: str,
    source: str,
    title: str,
    problem_pattern: str,
    intervention_type: str,
    measured_delta: dict[str, Any],
    verdict: str,
    lesson_text: str,
) -> int:
    conn = get_conn()
    try:
        cur = conn.execute(
            """INSERT INTO planner_lessons(
                domain, source, title, problem_pattern, intervention_type,
                measured_delta_json, verdict, lesson_text, created_at
            ) VALUES (?,?,?,?,?,?,?,?,?)""",
            (
                domain, source, title, problem_pattern, intervention_type,
                json.dumps(measured_delta), verdict, lesson_text, utc_now(),
            ),
        )
        conn.commit()
        return int(cur.lastrowid)
    finally:
        conn.close()


def list_planner_lessons(domain: str | None = None, limit: int = 30) -> list[dict[str, Any]]:
    conn = get_conn()
    try:
        if domain:
            rows = conn.execute(
                """SELECT * FROM planner_lessons
                   WHERE domain = ? OR source = 'SIMULATED_LESSON'
                   ORDER BY CASE source WHEN 'HUMAN_FEEDBACK' THEN 0 WHEN 'SIMULATED_LESSON' THEN 1 ELSE 2 END, id DESC
                   LIMIT ?""",
                (domain, min(limit, 100)),
            ).fetchall()
        else:
            rows = conn.execute(
                """SELECT * FROM planner_lessons
                   ORDER BY CASE source WHEN 'HUMAN_FEEDBACK' THEN 0 WHEN 'SIMULATED_LESSON' THEN 1 ELSE 2 END, id DESC
                   LIMIT ?""",
                (min(limit, 100),),
            ).fetchall()
        out = []
        for r in rows:
            d = dict(r)
            d["measured_delta"] = json.loads(d.pop("measured_delta_json") or "{}")
            out.append(d)
        return out
    finally:
        conn.close()


def add_life_log(entry: dict[str, Any]) -> int:
    conn = get_conn()
    try:
        cur = conn.execute(
            """INSERT INTO resident_life_log(
                sim_day, time_label, weather, design_id, resident_id, resident_name,
                resident_role, activity, usual_route, chosen_action, chosen_route,
                water_depth_m, delay_min, mood, reason, reported_to_parent,
                complaint_headline, llm_provider, created_at
            ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (
                int(entry["sim_day"]), entry["time_label"], entry["weather"], entry["design_id"],
                entry["resident_id"], entry["resident_name"], entry["resident_role"],
                entry["activity"], entry["usual_route"], entry["chosen_action"],
                entry["chosen_route"], float(entry.get("water_depth_m", 0.0)),
                float(entry.get("delay_min", 0.0)), entry.get("mood", "calm"),
                entry["reason"], 1 if entry.get("reported_to_parent") else 0,
                entry.get("complaint_headline", ""), entry.get("llm_provider", "deterministic"),
                utc_now(),
            ),
        )
        conn.commit()
        return int(cur.lastrowid)
    finally:
        conn.close()


def list_life_logs(resident_id: str | None = None, limit: int = 80) -> list[dict[str, Any]]:
    conn = get_conn()
    try:
        if resident_id:
            rows = conn.execute(
                "SELECT * FROM resident_life_log WHERE resident_id = ? ORDER BY id DESC LIMIT ?",
                (resident_id, min(limit, 300)),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM resident_life_log ORDER BY id DESC LIMIT ?",
                (min(limit, 300),),
            ).fetchall()
        out = []
        for r in rows:
            d = dict(r)
            d["reported_to_parent"] = bool(d["reported_to_parent"])
            out.append(d)
        return out
    finally:
        conn.close()


def clear_life_logs() -> None:
    conn = get_conn()
    try:
        conn.execute("DELETE FROM resident_life_log")
        conn.commit()
    finally:
        conn.close()


def save_report_snapshot(slot: str, label: str, design_id: str, weather: str, metrics: dict[str, Any], image_data_url: str) -> int:
    conn = get_conn()
    try:
        conn.execute("DELETE FROM report_snapshots WHERE slot = ?", (slot,))
        cur = conn.execute(
            """INSERT INTO report_snapshots(slot, label, design_id, weather, metrics_json, image_data_url, created_at)
               VALUES (?,?,?,?,?,?,?)""",
            (slot, label, design_id, weather, json.dumps(metrics), image_data_url, utc_now()),
        )
        conn.commit()
        return int(cur.lastrowid)
    finally:
        conn.close()


def list_report_snapshots() -> list[dict[str, Any]]:
    conn = get_conn()
    try:
        rows = conn.execute("SELECT * FROM report_snapshots ORDER BY slot ASC").fetchall()
        out = []
        for r in rows:
            d = dict(r)
            d["metrics"] = json.loads(d.pop("metrics_json") or "{}")
            out.append(d)
        return out
    finally:
        conn.close()


def clear_report_snapshots() -> None:
    conn = get_conn()
    try:
        conn.execute("DELETE FROM report_snapshots")
        conn.commit()
    finally:
        conn.close()


def check_db_ok() -> bool:
    conn = None
    try:
        conn = get_conn()
        conn.execute("SELECT 1").fetchone()
        return True
    except sqlite3.Error:
        return False
    finally:
        if conn:
            conn.close()
