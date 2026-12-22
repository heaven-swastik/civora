# Project audit

## Evidence and limits
Inspected the extracted workspace, entry points, domain modules, schemas, data definitions, tests, frontend components and handoff documents. The supplied tree includes a text bundle and two Word blueprints. These are supporting material, not executable evidence. No ZIP was found beside the workspace. The backend was copied without environment files or existing databases for testing. With deterministic provider settings, pytest returned 24 passed in 24.12 seconds. Both frontend and civora passed TypeScript no-emit checks. This establishes the tested paths and type consistency only.

An isolated Uvicorn process and Vite process started. The browser could not reach the local address from its environment, and separate shell calls also timed out on HTTP. Interactive screen behavior and live model integration remain unverified. Screen descriptions below are derived from code. Existing databases and provider settings were not used for validation.

## Implemented paths
| Area | Evidence | Assessment |
|---|---|---|
| Masterplan | backend/app/sim/masterplan_engine.py, data/behala_masterplan.json | Small fixed parcel, presets, runoff storage and spill, threshold-based mode routing, weather and clinic hours. Deterministic comparisons and dual storm helpers. Conceptual assumptions require calibration. |
| City model | app/sim/runner.py, population.py, routing.py, discovery/ | Seeded synthetic roles, household dependencies, trip choices, queues, accessibility and hotspot detection. Several thresholds and capacity proxies are scenario assumptions. |
| Resident life | app/api/resident_life.py | Logged resident decisions, provider calls and fallbacks, report snapshots and exports. Decisions and physical outcomes have separate paths that need consistency tests. |
| Living town | app/living/engine.py, town.py, replay.py, index.html | Separate step-based world with resident choices, planted problems, complaints, scorecard and replay. API holds one process-global world. |
| Parent AI | app/agents/masterplan_agents.py, graph.py, nodes.py | Masterplan and older city workflows have distinct orchestration. Review, revision, citations and checkpoints exist. Existence of a cited event alone does not establish causation. |
| Learned ranking | app/ml/redesign_ranker.py | Random forest trained on simulator outputs for a bounded parameter space. Held-out synthetic fit is not field accuracy. |
| Persistence | app/db/schema.sql, repo.py | SQLite stores versions, runs, event rows, reports, lessons, approvals and logs. Several checkpoint files also exist. |

## Interface inventory
* frontend/src/App.tsx starts with an iframe for /living and a tab for the 3D city study. CrashTestApp contains city inspection, citizen, investigation and comparison views. It fetches masterplan simulation and resident history and exposes weather, time, road and camera controls.
* app/living/index.html supplies its own map, resident details, play, planting, investigation, comparison, score and question views. Its workflow is separate from the masterplan screen.
* civora/src/App.tsx routes to an animated landing and dashboard. Dashboard labels the replay as scripted and uses sample story data. It is a presentation prototype with its own rendering system.
* Older frontend components and stores include CityMap3D, RightPanel, TimelinePlayer and API client. Their presence does not establish that they are reachable from the current App entry point.

## Data flow today
Masterplan JSON → simulation and route checks → snapshot and derived citizen reports → investigation workflow → human choice → revised simulation and report. The city-wide path instead deploys a seeded cohort, computes trips and failures, detects problems, saves events and invokes its own planning workflow. The living town path keeps state in memory and asks a model for selected choices. These paths do not share a single authoritative run identity.

## Strengths
* Stable asset identifiers and explicit provenance tags provide a useful starting point.
* Deterministic simulations and tests make scenarios repeatable without paid model calls.
* Existing comparisons expose residual risk under a stronger storm. A reviewer can inspect proposals and approve or challenge some workflows.
* Map geometry, textures, data seeds and interaction components provide reusable reference material subject to provenance review.

## Gaps and risks
* Product identity is split between a scripted presentation, a GIS simulation, a parcel study and a live town. Their residents, clocks and outcomes differ. A report in one view cannot reliably be followed across all views.
* Masterplan rainfall and road thresholds are simplified. Fixed overflow topology and preset designs constrain generalization. The model has no demonstrated field calibration in the inspected evidence.
* Living town scoring uses planted locations and types. Its state response includes truth for display. Its score counts distinct planted problems and report-level false alarms using different units. This is insufficient for an independently blinded evaluation.
* Town diagnosis selects a tested fix using the planted target and estimates harm by removing problems. Its replay can rerun residents, but removing a target is an assumption, not proof that an engineering change produces the effect.
* Resident life can use model-generated explanations alongside computed outcomes. A coherent narrative does not establish independent behavior. Verify actions against simulation state before displaying them as decisions.
* CrashTestApp issues a snapshot deletion on mount and on reset. Preserve prior experiments in the rebuild and make new sessions explicit. This is observed in source and was not exercised on existing data.
* Existing handoffs describe changing versions and different counts. Treat numbers such as 500 agents, 16 residents and 1,842 nodes as path-specific claims until checked against the selected dataset.
* The frontend type checks passed. No visual or end-to-end browser validation was completed in this environment. Network basemaps and external model availability were not verified.

## Reuse decisions
Retain datasets only after checking their provenance and geometry. Extract pure routing, conservation and comparison ideas behind tests. Reuse useful scene assets and components selectively. Replace the multiple entry points, global live world and fragmented run contracts with one run service. Keep legacy code intact until a separate rebuild is accepted.
