# Living City — Backend & Live 3D Behala QA Engine (v3.0)

Automated human-impact stress-testing (**QA**) backend for **Behala, Kolkata (Real OpenStreetMap Extract)** — **100% free ($0, zero credit cards, zero Docker)**.

## Live URLs (After Starting Server)

```powershell
cd "e:\projects\refract -ai\backend"
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

- **Live 3D Behala Map (OpenFreeMap 3D + Esri Satellite + 500 Moving Agents):** `http://127.0.0.1:8000/preview`
- **Swagger Interactive API (17 endpoints):** `http://127.0.0.1:8000/docs`
- **Health Check:** `http://127.0.0.1:8000/api/v1/health`

## What Is Built & Verified

- **Real Behala OSM Graph (`data/kolkata_behala_seed.json`):** `1,842` real connected street nodes, `1,894` real street edges, `11` verified real hospitals/clinics/schools/marketplace (`Vidyasagar State General Hospital [24x7]`, `Behala Balananda Hospital`, `Chabi Medical`, `Kolkata Women's Clinic`, `Pratihar Nursing Home`, `James Long Clinic`, etc.).
- **Coupled Household Simulation (`0 LLM calls/tick`):** Parent–child school escort chains (`CASCADE_MISSED_PICKUP`), caregiver–elder/maternal escort links (`ESCORT_UNAVAILABLE`), Day/Night UPHC closure, Heatwave/Monsoon parametric proxies, BPR congestion with saturation clamp, E2SFCA 3-band equity, DBSCAN hotspots, CPHEEO 135 LPCD water stress, empty-clinic shell check, and narrow-lane ambulance blockage.
- **6-Node Cyclic LangGraph Multi-Agent Team + Human Gate:** `supervisor → analyst → equity → planner ⇄ critic (max 2 rounds) → human_gate (interrupt() in SqliteSaver)`. Supports `APPROVE`, `EDIT_AND_APPROVE`, `REJECT`, and `CHALLENGE_AND_REINVESTIGATE`.
- **3-Tier 100% Free AI Cascade (`.env`):**
  1. `LLM_PROVIDER=groq` (`openai/gpt-oss-20b`, live & verified — `0 MB` disk/RAM!)
  2. `LLM_PROVIDER=ollama` (`qwen2.5:1.5b` stored on `E:\ollama_models` — 100% offline!)
  3. `LLM_PROVIDER=deterministic` (auto-fallback on HTTP 429 or Wi-Fi drop — ~50 ms, zero API keys!)

## Run All 12 Acceptance Tests

```powershell
.\.venv\Scripts\python.exe -m pytest -v
```

## Security Notice
`.env` is excluded by `.gitignore` — **never commit your `GROQ_API_KEY` or `GEMINI_API_KEY` to GitHub.**
