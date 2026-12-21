# LIVING CITY — Backend Developer Handoff (v4.0 Masterplan Crash-Test + Real Behala OSM)

> Deterministic simulation backend powering **two unified layers**:
> 1. **Masterplan Crash-Test Engine (`/api/v1/masterplan/*`)** — editable `180 × 140 m` Behala proposed development with permanent IDs, simplified drainage mass-balance physics, emergency width/closure checks, Design A vs. B A/B comparison, and local Ollama resident voices.
> 2. **City-Wide Real Behala OSM Engine (`/api/v1/*`)** — 1,842 nodes, 1,894 real OpenStreetMap edges, 11 GIS-verified facilities, 7-day fast-forward SQLite incident archive, 6-node cyclic LangGraph multi-agent QA workflow with persistent Human Gate, and SQLite RAG Planner Memory.

---

## 1. Key New Files (v4.0)
- **`backend/data/behala_masterplan.json`** — single source of truth with permanent IDs (`BLDG_001..COMM_001`, `DRAIN_001..DRAIN_004`, `ROAD_001..FOOT_001`, `JUNCTION_002`, `R-001..R-016`), real design flaws built into `design_a`, and mitigated overrides in `design_b`.
- **`backend/app/sim/masterplan_engine.py`** — zero-LLM causal engine:
  - Simplified drainage mass-balance per cell: `ΔV = C·P·A + elev_runoff − Q_out − I·A`, `water_depth_m = V / storage_area_m2` *(explicitly labeled early-stage decision-support proxy, not calibrated 2D SWMM hydraulics)*.
  - Builds separate **dry** vs. **live stressed** `NetworkX` graphs per mode (`pedestrian` `0.10 m` depth threshold; `ambulance` `0.20 m` depth & `3.2 m` width threshold) so detours, cut-offs, and clinic night closures are computed deterministically.
  - Controlled `compare_designs()` evaluates `design_a` vs. `design_b` under identical weather, clock, road closures, and residents.
- **`backend/app/api/masterplan.py`** — FastAPI routes:
  - `GET /api/v1/masterplan`
  - `POST /api/v1/masterplan/simulate`
  - `POST /api/v1/masterplan/compare`
  - `POST /api/v1/masterplan/resident-voice` (calls local **Ollama `qwen2.5:1.5b`** at `http://127.0.0.1:11434/api/generate` with crisp deterministic fallback)

---

## 2. Preserved v3.0 / v3.5 City-Wide Endpoints
- `/api/v1/health`, `/city`, `/roles`, `/versions`, `/versions/{id}/simulate`, `/runs/{id}/frames`, `/heatmap`, `/problems`, `/events`, `/investigate`, `/approvals`, `/compare`
- `/api/v1/audit`, `/runs/{id}/households`, `/facilities`, `/bottlenecks`, `/utility-report`
- `/api/v1/incidents`, `/incidents/inject`, `/incidents/fast-forward` (7-day compressed SQLite archive — no 24×7 laptop required!)
- `/api/v1/planner/memory`, `/planner/advise`, `/planner/record-lesson` (SQLite RAG memory: 6 URDPFI/CPHEEO/IPHS rules + auto-saved `SIMULATED_LESSON` entries)
- `/api/v1/residents/think`, `/residents/interact` (local Ollama `qwen2.5:1.5b`)

---

## 3. Verified Reference Numbers (Behala `behala_parcel_01`, Monsoon `88 mm/hr`, `08:42`)
- **Design A (Initial Flawed):** `DRAIN_004` depth = `0.303 m` (`FLOODED_SEVERE`), `DRAIN_002` depth = `0.126 m` (`FLOODED_PED`), `13` incidents, `10` rerouted/cut-off residents, `78.9 min` total delay.
- **Design B (Mitigated):** `DRAIN_004` depth = `0.000 m` (`DRY`), `0` incidents, `0` rerouted/cut-off residents, `0.0 min` total delay.
- **All 12 existing Behala OSM tests pass** (`pytest -q tests/test_validation.py`).

---

## 4. Environment & Run Commands
- **Required secrets:** None! Optional `GROQ_API_KEY` inside `backend/.env` (excluded via `.gitignore`) upgrades `/planner/advise` and LangGraph `/investigate` to `openai/gpt-oss-20b`.
- **Local Ollama models (stored on `E:\ollama_models`):** `qwen2.5:1.5b` (default fast resident voice) and `qwen2.5:3b`.
```powershell
# Terminal 1 — Local Ollama
$env:OLLAMA_MODELS = 'E:\ollama_models'
E:\ollama\ollama.exe serve

# Terminal 2 — FastAPI Backend
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```
