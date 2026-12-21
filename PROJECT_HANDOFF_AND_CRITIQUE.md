# LIVING CITY (Behala, Kolkata — Ward 130)
## Complete Engineering Handoff, Current Status, Brutal Critical Audit & V9.0 60-Second Demo Blueprint

**Last Updated:** 2026-12-22  
**Workspace:** `e:\projects\refract -ai`  
**Target Hardware:** Intel Core i7-13620H · 16 GB RAM · Intel Iris Xe (NO discrete GPU) · Windows · **$0 Budget** (no paid APIs)  
**Secrets Note:** `backend/.env` holds a configured `GROQ_API_KEY` (never read, print, commit, or echo it).

---

## 1. The Core Idea (Zero-Knowledge Explanation)

Most cities spend crores constructing a road, housing block, clinic, or drain — and only **after** building it do they discover monsoon floods block schools, narrow lanes trap ambulances, or clinics close at night.

**LIVING CITY** is a **pre-construction urban crash-test platform** anchored to **Behala, Kolkata (Ward 130)**:
1. Drop a proposed `260 × 200 m` neighborhood masterplan beside real OpenStreetMap context (`1,842` nodes).
2. Stress-test it with **storm physics** (`88 mm/hr` monsoon & `128 mm/hr` extreme storm), **clinic shift schedules**, **road width rules**, and **16 synthetic citizens** with homes, jobs, mobility limits, memories, and live LLM reasoning.
3. Let citizens hit real failures, adapt their decisions, and escalate evidence-backed complaints (`EVT_####` in SQLite).
4. Let a **Parent AI Municipal Council** (6-node cyclic LangGraph + Critic simulation pre-check + scikit-learn ML surrogate ranker) diagnose root causes, **reject flawed Round 1 drafts**, and present **honest trade-off redesign options** (`B1 / B2 / B3`) to a **human mayor gate**.
5. Approve one option, re-simulate, verify honest residual risk at `128 mm/hr`, and export an auditable **Before vs. After Forensic Report** (`.HTML` / `.CSV` / `.JSON`).

---

## 2. How to Run Right Now (Exact Windows PowerShell Commands)

> **Runtime Note:** All background daemons (`Ollama`, `FastAPI`, `Vite`) were stopped at the end of the previous session (~`2026-12-21T19:58Z`). Start them in 3 terminals before opening the app.

**Terminal 1 — Local Ollama (optional lazy fallback voice on `E:`):**
```powershell
$env:OLLAMA_MODELS = 'E:\ollama_models'
& 'E:\ollama\ollama.exe' serve
```

**Terminal 2 — Backend (FastAPI + SQLite + LangGraph + scikit-learn):**
```powershell
cd 'e:\projects\refract -ai\backend'
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

**Terminal 3 — Frontend (React + Vite + Three.js):**
```powershell
cd 'e:\projects\refract -ai\frontend'
npm run dev
```
*(If Vite ever serves a stale module cache, use `npx vite --port 5173 --force`.)*

**Verification Commands:**
```powershell
# Backend test suite (17/17 passing as of last run)
cd 'e:\projects\refract -ai\backend'
.\.venv\Scripts\python.exe -m pytest -q

# Frontend production build (0 TS/Vite errors as of last run)
cd 'e:\projects\refract -ai\frontend'
npm run build
```

**Key URLs:**
- App: `http://127.0.0.1:5173/`
- OpenAPI Docs: `http://127.0.0.1:8000/docs`
- Printable Forensic Report (HTML/PDF): `http://127.0.0.1:8000/api/v1/reports/export/html`
- Events Log (CSV): `http://127.0.0.1:8000/api/v1/reports/export/csv`
- Audit Bundle (JSON): `http://127.0.0.1:8000/api/v1/reports/export/json`

---

## 3. Exact Current Technical Architecture & File Inventory

### 3.1 Backend (`e:\projects\refract -ai\backend\`)
- **Entrypoint:** `app/main.py` — mounts 5 routers: `routes.py`, `residents.py`, `judge_events.py`, `masterplan.py`, `resident_life.py`, `demo_ml.py`.
- **Simulation & Physics (`app/sim/`):**
  - `masterplan_engine.py` (`27.8 KB`): Strictly **mass-conserved cell-to-cell overland runoff** (`OVERFLOW_TOPOLOGY`, `mass_residual_m3 == 0.0`), `0–60 min` `water_timeline`, dynamic `intervention_patch`, `boardwalk_enabled` (`0.28 m` ped limit at `DRAIN_004`), NetworkX routing with `1.25×` crossing friction + off-parcel Vidyasagar Hospital transfer (`+11.5 m` dry / `+16.0 m` monsoon), `stress_test_dual_storm()`.
  - Calibration (`35 min` mark):
    - `design_a`: `88mm` → `DRAIN_004 = 0.292 m` (13 inc, `51.6 m` delay) | `128mm` → `0.720 m` (cap)
    - `opt_b1_tactical`: `88mm` → `0.133 m` (9 inc) | `128mm` → `0.579 m` (10 inc)
    - `opt_b2_balanced`: `88mm` → `0.029–0.057 m` (0 inc) | `128mm` → `0.288–0.316 m` (10 inc, 0 cut off)
    - `opt_b3_heavy_grey`: `88mm` → `0.000 m` | `128mm` → `0.134 m` (9 inc)
  - `runner.py`, `routing.py`, `graph.py`, `population.py`, `conditions.py`, `queues.py`: Original Behala Ward 130 OSM (1,842 nodes, 500-agent E2SFCA GIS context).
- **Agentic AI & LLM Cascade (`app/agents/`):**
  - `llm_provider.py`: 3-tier `$0` cascade: **`groq:openai/gpt-oss-20b`** (1,000 tps active free key) → lazy **`ollama`** (`qwen2.5:1.5b`/`3b` on `E:\ollama_models`) → explicit **`deterministic`** fallback (logs stderr reason, never leaks keys).
  - `masterplan_agents.py` (`35.3 KB`): 6-node cyclic **LangGraph** (`supervisor → analyst → equity → planner → critic → [loop or human_gate]`), `SqliteSaver` (`masterplan_checkpoints.sqlite`), `threading.Lock`, SQLite `EVT_####` persistence + `verify_citations()`, `planner_lessons` RAG retrieval, Critic dual-storm pre-check (`Round 1 INTERCEPTED!` → `Round 2`), `CHALLENGE_AND_REINVESTIGATE`, `SIMULATED_LESSON` writeback. Fixed `ROAD CLOSED / DETOUR` vs `FLOOD` bug in `_build_citizen_reports()`.
  - `graph.py`, `nodes.py`, `fallback_rules.py`, `tools.py`: Legacy Ward 130 GIS workflow (used by `OsmContextDrawer` & 12 original tests).
- **Real ML Redesign Surrogate (`app/ml/`):**
  - `redesign_ranker.py` (`8.6 KB`): Trained **`scikit-learn` `RandomForestRegressor`** on **180 real `simulate_masterplan()` runs** (`144` train / `36` held-out test, saved at `data/ml_redesign_model.joblib`, `1.77 MB`).
  - Verified metrics: **Depth `R² = 0.9873`, `MAE = 0.0101 m`** · **Disrupted `R² = 0.8139`, `MAE = 0.645`** · Top features: `rain_mm_hr` (`54.6%`), `drain4_outflow_m3_min` (`38.2%`), `drain4_storage_m2` (`6.0%`).
  - Monsoon `88 mm/hr` Pareto ranking: `#1 opt_b2_balanced (72.6)` · `#2 opt_b3_heavy_grey (72.0)` · `#3 opt_b1_tactical (67.6)` · `#4 design_a (42.3)`.
  - **Honesty disclosure:** Surrogate trained on conceptual mass-balance outputs, NOT field KMC sensor logs.
- **APIs (`app/api/`):**
  - `masterplan.py`: `GET /masterplan`, `POST /simulate`, `/compare`, `/resident-voice` (`@lru_cache`), `/investigate`, `/approve`.
  - `resident_life.py` (`25.2 KB`): `GET /life/log`, `DELETE /life/reset`, `POST /life/decide-one`, `/life/simulate-day`, **`/life/think-all`** (`ThreadPoolExecutor(max_workers=8)` parallel LLM thinking with per-agent `latency_ms` & `memory_reads`), `/life/seed-story`, `POST /reports/snapshot`, `GET /reports/snapshots`, `GET /reports/export/{csv|json|html}`.
  - `demo_ml.py`: `GET /demo/past-incidents` (combines `resident_life_log` reported + `incident_archive`), `GET /ml/status`, `POST /ml/train`, `POST /ml/rank-redesigns`.
- **SQLite Databases & Data (`backend/data/`):**
  - `behala_masterplan.json` (`32.8 KB`): `260 × 200 m` parcel, **18 buildings** (incl. `OFFICE_001` Tech Park, `PARTY_HUB` Parkside Cafe, `METRO_001` Transit Hub, `PHARM_001`, Dakshinayan Towers, Greenfield Residency), **17 nodes**, **26 roads**, **4 drain cells**, **16 enriched residents** (`house_no`, `building_id`, `job`, `lifestyle`, `daily_routine`, `decision_priority`, `risk_tolerance`, `report_threshold`, `thinking_profile`).
  - `living_city.sqlite` (`20.7 MB`): `sim_runs`, `sim_events`, `planner_lessons`, `approvals_audit`, `incident_archive`, `resident_life_log`, `report_snapshots`.
  - `masterplan_checkpoints.sqlite` (`15.4 MB`): LangGraph persisted state/interrupts.

### 3.2 Frontend (`e:\projects\refract -ai\frontend\src\crash\`)
- `CrashTestApp.tsx` (`45.9 KB`): Main shell — **single monolithic component holding 30+ `useState` hooks** *(technical debt — refactor target!)*. Top 5-tab pill (`Live City`, `Demo`, `Citizens`, `AI Fix`, `Reports`), collapsed `Controls`, bottom action bar.
- `MasterplanScene.tsx` (`12.4 KB`): R3F `<Canvas dpr={[1, 1.5]} gl={{ preserveDrawingBuffer: true }} />`, building-aware 8-azimuth `CameraDirector` occlusion guard, live position tracking (`livePosRef`).
- `ArchBuildings.tsx` (`20.9 KB`): Clean matte stone apron (`#cbc6bc`), 18 distinct buildings (brick, plaster, glass office, warm cafe awning, teal metro canopy), morphing bioswale/boardwalk & ghost wireframe previews.
- `LivingResidents.tsx` (`14.3 KB`): Distinct 3D silhouettes (student yellow backpack & cap, senior white hair & cane, expecting mother golden sash, doctor/nurse white coat + cross, merchant brim hat, commuter bag, `AMB-01` ambulance), tiny overhead name pills, single widened thought bubble (`w-[265px]`).
- `WeatherAndWater.tsx` (`6.4 KB`): Damped GLSL flood shader + instanced rain.
- `CivicNervousSystem.tsx` (`10.7 KB`): Rotating hexagonal `COMM_001` Parent AI Hub, animated Bezier SOS / work-order / confirmation arcs.
- `AgentAuditRail.tsx` (`18.0 KB`): **Currently a crammed `388px` right-side overlay** *(major UX flaw — must become its own dedicated full-screen Investigation Workspace tab!)*. Step-by-step `Next Step →`, `Auto (2.5s)`, `All`, proof bullets, `EVT_####` chips, `B1/B2/B3` trade-off cards, Challenge constraint bar.
- `DemoModePanel.tsx` (`19.1 KB`): 5-Scene Guided Judge Demo Mode (`Past Incidents`, `Citizen in Danger + Live Follow`, `SOS → Parent AI`, `ML Ranker + Redesign`, `Approved Fix & Proof`).
- `ResidentsDrawer.tsx` (`23.8 KB`) + `AgentAvatarSvg.tsx` (`3.4 KB`): Full Citizen Registry with custom matching SVG avatars, filter chips, 3-layer cognition breakdown, live `THINK NOW (LIVE LLM)`, and per-resident SQLite thought log.
- `LifeFeedDrawer.tsx` (`13.6 KB`), `ReportsDrawer.tsx` (`11.6 KB`), `OsmContextDrawer.tsx` (`3.9 KB`).

### 3.3 Current Verified Status (Honest)
- **Backend pytest:** `17 passed` (12 Behala OSM + 5 Masterplan v5). **Note:** `think-all`, `demo/past-incidents`, and `ml/train` were smoke-tested live via HTTP, NOT yet added as permanent pytest cases.
- **Frontend build:** `tsc -b && vite build` passed (`2,203` modules, `0` errors, bundle `1,994.31 kB` — single large chunk warning).
- **Known UI bugs still open (from user + live Chrome audit):**
  1. Right-edge horizontal clipping on `1440×860` when `AI Fix` rail or `DemoModePanel` is open (top-right `OSM` pill / `×` close button clipped on narrow viewports).
  2. Initial load zoom sometimes lands too close before pressing `Reset Overview`.
  3. Subtle z-fighting shimmer on footpath strip crossing next to the teal plaza pond.
  4. `3.2 m` ambulance lane width vs. `ROAD_005` diagonal road markings look mildly noisy near `PARKSIDE CAFE`.
  5. Demo Mode's `resident_life_log` accumulates stale test rows (e.g. Maya Sen had a D5 evening party entry from manual testing).

---

## 4. Brutal Critical Self-Evaluation (Why the Current App Fails a 60-Second Judge Test)

The user's gut reaction is **100% right**. If a stranger with zero context opens `http://127.0.0.1:5173/` today, here is what **actually breaks**:

### Flaw 1 — **Before vs. After Looks Almost Identical** (KILLER FLAW!)
- The GLSL floodwater shader is **translucent grey-blue over dark asphalt** — in a small side-by-side thumbnail (`ReportsDrawer`), a `0.29 m` flood vs. `0.07 m` drained road looks nearly **identical**!
- The bioswale & raised boardwalk are tiny neutral shapes in the middle of a busy block, and the **3D camera angle can shift between `BEFORE` and `AFTER` auto-captures**, breaking visual comparison!
- The **single biggest judge "AHA!" moment** (dramatic floodwater drowning a street → completely dry emerald park + crisp elevated boardwalk + glowing clear green ambulance lane + water-level gauge dropping!) **is visually weak right now**.

### Flaw 2 — **The Investigating Portal (`AI Fix`) Is Crammed Into a Tiny `388px` Sidebar**
- Trying to cram: (a) 4 incoming SOS cards, (b) 7-step cyclic LangGraph deliberation with proof bullets, (c) Critic Round 1 `INTERCEPTED!` rejection math, (d) RAG memory citations, (e) ML surrogate metrics, (f) 3 trade-off cards (`B1/B2/B3`), and (g) human Challenge input into a **`388px` overlay rail fighting a 3D scene** guarantees confusion and clipping.
- It **MUST be its own dedicated full-screen workspace tab (`Investigation Studio`)** with:
  - Clear visual **node-graph diagram** (`Citizen SOS → Analyst → Equity → Planner R1 → Critic ✕ REJECTED → Planner R2 → ML Ranker → Mayor Gate`) lighting up node-by-node!
  - Full-width **Round 1 vs. Round 2 Diff** showing *exact numeric parameters* the Critic caught and changed!
  - Full-width **3-Column Comparison Matrix (`B1` vs `B2` vs `B3`)** with ML score, `88mm`, `128mm`, CapEx tier, plaza loss, and a crisp **3D camera inset preview** on the side!

### Flaw 3 — **Resident "Thinking" Still Feels Scripted & Repetitive**
- Every single LLM call in `/life/think-all` gets almost the exact same rigid template prompt (`Measured Reality: JUNCTION_002 depth=0.292m... Output STRICT JSON: { chosen_action: 4 enums }`).
- So 6 out of 8 outputs start with *"I am a `<job>`; water depth 0.292m at JUNCTION_002 exceeds limit, so I detour."* — **a skeptical judge IMMEDIATELY calls that templated/scripted!**
- Even worse: **choosing `CANCEL_TRIP` or `DELAY_DEPARTURE` doesn't actually change what the 3D character physically does!** They often keep ping-ponging along the polyline anyway, AND agents **never interact with or warn each other** (e.g., Priya texting/escorting Maya, Dr. Bose alerting Vikram on `ROAD_005`, Rohan reading Maya's flood report before leaving for the party!).

### Flaw 4 — **Too Many Overlapping Entry Points ("Where Do I Click?")**
- Today a user sees: `Live City`, `Demo`, `Citizens`, `AI Fix`, `Reports`, `Controls`, `OSM`, `Follow: ON/OFF`, `1. SIMULATE LIVE MINDS (8 LLM)`, `2. AI FIX →`, `Open Full Thought Diary`, `Re-Train` — **12 different buttons across 5 modes that duplicate each other** (`LifeFeedDrawer` vs `ResidentsDrawer` vs `DemoModePanel` vs bottom bar!).
- A judge wants **ONE obvious linear spine** (`Problem` → `Investigate` → `Compare & Approve` → `Before vs After Proof`) with **zero guessing**.

### Flaw 5 — **Architecture / Maintainability Debt**
- `CrashTestApp.tsx` is `45.9 KB` (~1,000 lines) holding ALL state for 3D scene, storm playback, parallel LLM batching, Demo Mode, Investigation Graph, modals, and snapshots. Any next agent editing it risks regressions.
- No automated pytest coverage yet for `/life/think-all`, `/demo/past-incidents`, `/ml/train`, or `/ml/rank-redesigns`.
- Vite single JS chunk is `1.99 MB` (no code-splitting on `MapLibre` / `Three.js` drawers).

### Flaw 6 — **Honest Scientific / Technical Gaps**
- Conceptual mass-balance drainage (not PySWMM / real KMC pipe DEM).
- Relative CapEx tiers (no CPWD/KMC cost schedule).
- Ping-pong path movement (no real IDM vehicle queuing behind the stuck ambulance).
- Synthetic 16-person roster (not census-weighted micro-synthesis).

---

## 5. V9.0 Master Plan — How to Turn This Into a **60-Second Unforgettable Hackathon Winner**

If another agent picks up this repo tomorrow, execute strictly in this **priority order**:

### P0 — Make **Before vs. After** Unmistakably Jaw-Dropping (First 10 Seconds!)
1. **Interactive Before / After Drag Split-Slider (`Reports` & `Compare` screen):**
   - Lock the camera to **ONE exact deterministic showcase angle** (`[76, 56, 86] → [14, 2, 6]`) when capturing BOTH `BEFORE` and `AFTER` PNGs so pixel-for-pixel geometry lines up!
   - Render a **draggable vertical wipe slider** (`<input type="range">` clip-path) right over the two aligned 3D renders — dragging left-to-right literally wipes the **flooded red chaos** into the **clean emerald bioswale + elevated boardwalk + dry road**!
2. **Dramatic Visual Contrast in 3D Flood State:**
   - Replace faint dark-blue water with **high-contrast silt-muddy amber-blue monsoon sheen with animated surface ripples, vertical depth-gauge pole at `JUNCTION_002` filling red (`0.29m / 0.10m LIMIT`), and submerged curb warnings**!
   - On `AFTER (B2)`: show a **vivid stepped emerald sponge park, bright cream timber boardwalk deck, crisp teal protected `4.8m` ambulance lane with painted `EMS` chevrons, and depth-gauge dropping cleanly to `0.06m (SAFE)`**!

### P1 — Dedicated Full-Screen **`Investigation Studio`** Tab (Stop Cramming Into `388px`!)
- Promote `AI Fix` (`AgentAuditRail.tsx`) into a **clean full-screen tabbed workspace** (with a small live 3D camera pip or toggle back to 3D):
  - **Top:** Interactive horizontal **7-node LangGraph DAG** (`SOS Intake → Analyst → Equity → Planner R1 → Critic [REJECT!] → Planner R2 → ML Ranker → Mayor Gate`). Clicking ANY node opens its exact input, raw SQLite evidence rows, exact prompt/response summary, and timing!
  - **Middle Left:** **Round 1 vs. Round 2 Engineering Diff Table** highlighting in red→green *what the Critic caught and changed* (`outflow 11.2 → 13.0 m³/min`, `ROAD_005 3.0m → 4.8m`, `storage 820 → 1,250 m²`).
  - **Middle Right:** **Live ML Surrogate Panel** (`R² = 0.9873`, `MAE = 0.0101m`, interactive feature importance bar chart, `Re-Train Live` button).
  - **Bottom:** Full-width **3-Column Trade-Off Cards (`B1 Low-CapEx` · `B2 Balanced` · `B3 Heavy Grey`)** + `Challenge Constraint` input + **`Approve & Watch 3D Transform →`** button!

### P2 — Make Agent Thinking **Genuinely Emergent & Physically Real** (Zero Scripted Feel!)
1. **True Physical Consequences in 3D (`LivingResidents.tsx`):**
   - `CANCEL_TRIP` → character **actually stays stopped at their `home_node` porch** with a subtle pause icon!
   - `DELAY_DEPARTURE` → character **waits at the door/curb** until storm drops below their threshold!
   - `DETOUR_NORTH_RING` → character **actually walks along the Outer North Ring** (`N_RING_N`)!
   - `TAKE_USUAL_ROUTE` → walks straight across `JUNCTION_002` / boardwalk!
2. **Agent-to-Agent Event Propagation (1 Real Social Wave!):**
   - Instead of 8 isolated parallel monologue calls, run **2 fast micro-waves**:
     - **Wave 1 (Observers at Crossing):** `Maya`, `Vikram`, `Bimal` observe the flood directly and broadcast short alerts to their **household/neighborhood graph** (`HH_01` Maya→Priya, `HH_03` Ananya→Rohan, `Ward` Vikram→Dr. Bose).
     - **Wave 2 (Reactors Read Peer Alerts!):** `Priya`, `Rohan`, `Dr. Bose` **literally receive their peer's message inside their prompt** — so Rohan actually says *"Ananya just warned me Central Blvd hit 0.29m before my party trip, taking North Ring instead"*!
   - Forbid template openers (`"I am a <job>;"`) in the system prompt; enforce varied natural tone based on age/mood/personality; show **`View Raw Prompt & JSON Output`** toggle on every card so **judges can verify with their own eyes it's 100% live unscripted LLM inference!**

### P3 — Collapse Navigation to **1 Crystal-Clear 4-Step Spine**
Replace the current cluttered 7+ controls with **ONLY 4 clean top tabs** (left-to-right story order!):
1. **`1. Live City`** *(calm full-screen 3D world + 1 button: `Run Storm & Agents`)*
2. **`2. Investigation`** *(dedicated full-screen LangGraph + Critic Diff + ML Ranker + Human Gate)*
3. **`3. Before / After`** *(locked-camera draggable split-wipe slider + `128mm` stress test + printable HTML/CSV/JSON downloads)*
4. **`Citizens`** *(registry with SVG avatars, physical profiles, social links & live `View Raw Prompt` tester)*
*(Keep `OSM Context` and `Settings/Weather` as quiet top-right icons.)*

### P4 — Refactor & Test Hardening
- Split `CrashTestApp.tsx` into `useSimulationStore.ts` + focused view components (`LiveCityView`, `InvestigationView`, `BeforeAfterView`, `CitizensView`).
- Add permanent pytest tests for `/api/v1/life/think-all`, `/api/v1/demo/past-incidents`, `/api/v1/ml/train`, and `/api/v1/ml/rank-redesigns`.
- Add a clean **"Reset Demo History"** button so stale manual test entries don't pollute SQLite before a judge pitch.
- Lazy-load `OsmContextDrawer` (`MapLibre`) to shrink initial Vite chunk.
- Fix right-edge overflow/clipping at `1280px` & `1440px`, footpath z-fighting (`y` offset `+0.02`), and add an honest default overview zoom on first load.

---

## 6. The Exact 60-Second Judge Pitch Flow (Target After V9.0)

- **0:00–0:10 (`1. Live City`):** *"This is a real proposed block in Behala, Kolkata — anchored to Ward 130 OSM. Hit Storm."* Water rises visibly red/muddy to `0.29m`; depth gauge crosses `LIMIT`; **Wave 1** observers (`Maya`, `Vikram`) physically halt & warn household peers; **Wave 2** (`Rohan`) cancels/detours via North Ring!
- **0:10–0:20 (`Raw Proof`):** Click Rohan → hit **`View Raw Prompt & JSON`** showing live Groq latency, peer message received, and SQLite memory read. *"Zero scripting."*
- **0:20–0:40 (`2. Investigation`):** Full-screen LangGraph lights up live: `SQLite EVT_####` → `Analyst` → `Equity` → **`Critic INTERCEPTS Round 1 naive fix!`** (red→green diff table) → **`RandomForest` ML Ranker (`R² = 0.987`)** ranks `B2 #1` → human clicks **`Approve B2`**!
- **0:40–0:55 (`3. Before / After`):** Drag the **split-wipe slider** across locked-angle 3D captures — flooded street wipes into dry emerald sponge park + boardwalk + open `4.8m` ambulance lane! Flip **`128mm Extreme Storm`** to honestly expose residual risk.
- **0:55–1:00 (`Download Audit`):** Click **`Export PDF/HTML Report`** showing side-by-side proof + citizen diary + SQLite audit hash. *"Catch million-dollar mistakes before concrete is poured."*

---

## 7. Copy-Paste Prompt for Gemini (On-Screen Brutal UX & Reality Critique)

```text
You are a brutally honest UX critic, hackathon judge, and skeptical senior systems engineer.
You have ZERO prior knowledge of this project. I am showing you the live web app on screen: LIVING CITY (http://127.0.0.1:5173/).

Explore EVERY tab, button, drawer, and workflow on screen like a normal confused first-time user AND like a skeptical hackathon judge trying to expose fake demos, hardcoding, and bad UX.

Do NOT be polite. Do NOT praise things just to be nice.

Give me a ruthless, numbered audit covering:
1. **First 5-Second Confusion:** What do you actually think this app is when it first loads? Where do your eyes go? What feels cluttered, redundant, clipped, overlapping, or unreadable?
2. **Navigation & Mental Model:** List every tab/button (`Live City`, `Demo`, `Citizens`, `AI Fix`, `Reports`, `Controls`, `OSM`) and tell me which ones overlap, confuse you, or should be deleted/merged.
3. **Investigating Portal (`AI Fix`) Critique:** Open `AI Fix` and step through it. Why does the narrow right-side rail feel cramped or confusing? Tell me exactly what a dedicated full-screen Investigation tab needs so every agent step, Critic rejection, SQLite `EVT_####` proof, and trade-off option is instantly clear.
4. **Before vs. After Reality Check:** Approve a fix and compare Before vs. After (both 3D scene and `Reports` modal). Honestly tell me: do they look dramatically different, or do they look almost the same? Why? What visual cues are missing?
5. **Does the Agent "Thinking" Feel Real or Scripted?** Trigger `1. SIMULATE LIVE MINDS`, open `Demo` Scene 2, and open `Citizens`. Call out every line that sounds templated, hardcoded, repetitive, or disconnected from actual 3D character movement.
6. **Judge "Bluff Detector":** What exact questions would make you suspect this app is faking AI, faking physics, or faking ML? What raw proof is currently missing from the screen?
7. **60-Second Pitch Fix Plan:** If we have ONLY 60 seconds in front of judges with zero context, tell me the EXACT 4-screen flow we should strip this app down to — and the top 5 highest-impact fixes ranked by judge wow-factor.
```
