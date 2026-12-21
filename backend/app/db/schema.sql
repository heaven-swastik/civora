PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;

CREATE TABLE IF NOT EXISTS cities (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    center_json TEXT NOT NULL,
    bounds_json TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS city_versions (
    id TEXT PRIMARY KEY,
    city_id TEXT NOT NULL,
    parent_version_id TEXT,
    version_tag TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    city_json TEXT NOT NULL,
    patch_json TEXT,
    config_hash TEXT NOT NULL,
    is_baseline INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY (city_id) REFERENCES cities(id)
);

CREATE TABLE IF NOT EXISTS role_configs (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL,
    payload_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sim_runs (
    id TEXT PRIMARY KEY,
    version_id TEXT NOT NULL,
    seed INTEGER NOT NULL,
    num_agents INTEGER NOT NULL,
    num_days INTEGER NOT NULL,
    time_slot TEXT NOT NULL,
    weather_mode TEXT NOT NULL,
    role_pack_id TEXT NOT NULL,
    runtime_ms INTEGER NOT NULL,
    qa_status TEXT NOT NULL,
    summary_metrics_json TEXT NOT NULL,
    conditions_json TEXT NOT NULL,
    clinic_loads_json TEXT NOT NULL,
    facility_loads_json TEXT NOT NULL DEFAULT '{}',
    edge_bottlenecks_json TEXT NOT NULL DEFAULT '[]',
    households_json TEXT NOT NULL DEFAULT '[]',
    utility_report_json TEXT NOT NULL DEFAULT '{}',
    heatmap_geojson TEXT NOT NULL,
    metrics_hash TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (version_id) REFERENCES city_versions(id)
);

CREATE TABLE IF NOT EXISTS sim_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    run_id TEXT NOT NULL,
    agent_id TEXT NOT NULL,
    role_id TEXT NOT NULL,
    sim_day INTEGER NOT NULL,
    depart_min INTEGER NOT NULL,
    activity TEXT NOT NULL,
    dest_poi_id TEXT,
    mode TEXT NOT NULL,
    travel_min REAL NOT NULL,
    wait_min REAL NOT NULL,
    cost_inr REAL NOT NULL,
    route_len_m REAL NOT NULL,
    euclidean_m REAL NOT NULL,
    failed INTEGER NOT NULL,
    reason TEXT NOT NULL,
    FOREIGN KEY (run_id) REFERENCES sim_runs(id)
);
CREATE INDEX IF NOT EXISTS idx_events_run ON sim_events(run_id);
CREATE INDEX IF NOT EXISTS idx_events_run_failed ON sim_events(run_id, failed);
CREATE INDEX IF NOT EXISTS idx_events_run_agent ON sim_events(run_id, agent_id);

CREATE TABLE IF NOT EXISTS frames_cache (
    run_id TEXT NOT NULL,
    sim_day INTEGER NOT NULL,
    step_min INTEGER NOT NULL,
    frames_gzip BLOB NOT NULL,
    PRIMARY KEY (run_id, sim_day, step_min),
    FOREIGN KEY (run_id) REFERENCES sim_runs(id)
);

CREATE TABLE IF NOT EXISTS problem_reports (
    id TEXT PRIMARY KEY,
    run_id TEXT NOT NULL,
    severity_score REAL NOT NULL,
    severity_band TEXT NOT NULL,
    confidence_band TEXT NOT NULL,
    center_lon REAL NOT NULL,
    center_lat REAL NOT NULL,
    affected_agents INTEGER NOT NULL,
    payload_json TEXT NOT NULL,
    FOREIGN KEY (run_id) REFERENCES sim_runs(id)
);

CREATE TABLE IF NOT EXISTS agent_threads (
    thread_id TEXT PRIMARY KEY,
    run_id TEXT NOT NULL,
    problem_id TEXT NOT NULL,
    llm_provider TEXT NOT NULL,
    fallback_used INTEGER NOT NULL,
    output_json TEXT NOT NULL,
    status TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS approvals_audit (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    thread_id TEXT,
    city_id TEXT,
    actor TEXT NOT NULL,
    action TEXT NOT NULL,
    intervention_id TEXT,
    human_mod_json TEXT,
    rationale TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS incident_archive (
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
);

CREATE TABLE IF NOT EXISTS planner_lessons (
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
);

CREATE TABLE IF NOT EXISTS resident_life_log (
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
);

CREATE TABLE IF NOT EXISTS report_snapshots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slot TEXT NOT NULL,
    label TEXT NOT NULL,
    design_id TEXT NOT NULL,
    weather TEXT NOT NULL,
    metrics_json TEXT NOT NULL DEFAULT '{}',
    image_data_url TEXT NOT NULL,
    created_at TEXT NOT NULL
);
