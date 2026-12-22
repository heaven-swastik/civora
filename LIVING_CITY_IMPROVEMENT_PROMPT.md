# Living City — rebuild prompt

You are the lead engineer and product designer for Living City. Inspect the repository before changing anything. Your goal is to turn the existing collection of demos into one credible, locally runnable urban planning workbench. Use the instructions below as the working brief. If planning documents exist in living-city-plan, consult them as optional context and verify claims against the code and tests.

## Product goal

Living City simulates synthetic residents living in a neighborhood. They follow routines, travel on a road network, encounter infrastructure problems and can report their experiences. Parent AI investigates evidence, proposes interventions and tests them. A reviewer compares the original and modified city and records a decision. Blind Challenges evaluate whether the system discovers hidden faults, including missed faults and false findings.

Build the smallest complete version of this loop first. Focus on a bounded Behala neighborhood, a rainfall event, roads, facilities and drainage. Treat inputs and outcomes as simulated where appropriate. Real engineering recommendations require field calibration and professional review.

## Start by understanding the project

Inspect backend/app, frontend, civora, data files and tests. Trace the current entry points and distinguish the masterplan engine, city-wide simulation, living town and scripted presentation. Run tests in an isolated copy with disposable databases. Avoid reading or exposing local environment values. Record what is implemented, incomplete and reusable. Preserve existing user changes and legacy data.

## Build direction

Create one coherent application with a map-first workbench and four destinations — City, Cases, Experiments and Challenges. Use Python, FastAPI, SQLite, NetworkX and a TypeScript frontend with MapLibre where practical. Prefer bundled geometry and an offline path. Evaluate existing code before reuse. Keep optional detailed 3D and language models outside the critical path.

Use immutable city versions and run manifests containing scenario, seed, engine version and input hashes. Keep authoritative simulation state in the backend. Record timestamped trips, observations, complaints and interventions with stable IDs and explicit units and provenance.

## Simulation

Implement a deterministic, fixed-step simulation with a bounded synthetic population. Give residents homes, schedules, mode access and constraints. Route them over mode-specific graphs. Model facility hours and queues. Use a documented simplified water balance with conservation checks and explicit assumptions. Close or slow routes according to declared thresholds. A resident learns only what they encounter or receive from another resident.

Use stable, keyed random draws so baseline and candidate runs share comparable choices. Record failed trips separately from completed-trip delay. Test changes to drainage outlet capacity, pedestrian links and facility hours. Unknown dimensions remain unknown. Show limitations and residual risk.

## Parent AI

Group complaints into cases and link them to observations. Generate hypotheses from a bounded catalogue, record supporting and conflicting evidence, and test causes with controlled changes. Propose typed patches to known assets. Run candidates against the same scenario and cohort. Show trade-offs and regressions. A critic checks evidence references and feasibility. Limit revisions and let a human approve, reject or request another test.

Make the entire workflow work with deterministic rules. Optional local language models may summarize evidence or suggest structured hypotheses. Validate their output and record provider and fallback status. Never let generated text invent measurements or alter physical state.

## Blind Challenges

Separate the fault manifest from participant-visible city data. Define fault types, spatial footprints and active intervals. Run a rule baseline and candidate policy with equal seeds and observation budgets. Freeze findings before revealing truth. Match findings to faults one-to-one using a published policy. Report true positives, false positives, false negatives, precision, recall, detection time and encounter coverage. Include no-fault controls and duplicate findings. A local demo cannot guarantee secrecy from someone with filesystem access, so support independent evaluation when needed.

## Experience

Open on the neighborhood map with scenario and run status, a compact layer list and playback. Selecting a resident or asset opens a contextual inspector. Cases show a chronological evidence trail and competing hypotheses. Experiments show synchronized baseline and candidate maps, outcome counts, group effects and residual risk. Challenges show progress and frozen findings before reveal. Use restrained civic atlas styling, readable typography, keyboard access, text alternatives and a table fallback when map rendering is unavailable. Clearly label simulated values and stale results.

## Execution order

1. Establish fixtures, provenance and a documented model contract.
2. Build a headless deterministic engine and test conservation, routing and reproducibility.
3. Add the run ledger, typed API, local map and playback.
4. Implement cases, interventions, paired comparisons and human decisions.
5. Implement blind evaluation with independent scoring fixtures.
6. Add optional language assistance and profile the target laptop.

Keep the first release practical for a student team with 16 GB RAM and integrated graphics. Measure runtime and memory. Aim for a 100-person, 60-minute run within 10 seconds and responsive map interaction near 30 FPS, then adjust based on measurements.

## Acceptance

Demonstrate one complete journey from a flooded crossing to a resident complaint, evidence-backed hypothesis, tested intervention and review decision. Include a stronger storm with residual risk. Export the manifest, evidence and comparison so a reviewer can reproduce the result. An unchanged patch must yield zero deltas. Repeated manifests must produce identical canonical outputs. A blind fixture with duplicate findings must score correctly. Offline operation must remain usable.

Run unit, integration and browser tests where available. Document commands, measured results, assumptions and remaining limitations. Keep the old application available until the new workflow passes acceptance. Work in small verified phases and report any blockers honestly.

