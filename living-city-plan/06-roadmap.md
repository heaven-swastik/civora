# Implementation roadmap

## Phase 0 — Define the experiment
Deliver a versioned model description, data manifest and one hand-worked neighborhood fixture. Review source dates, units, assumptions and uncertainty. Define the baseline, outcome measures and one intervention. Exit when a second team member can calculate the fixture independently.

## Phase 1 — Deterministic engine
Build immutable city versions, seeded population, schedule and route rules, a bounded water balance, facility hours and event records. Add unit tests and a headless runner. Reuse legacy ideas only after matching independent fixtures. Exit when repeated runs have identical canonical output and the fixture conserves water.

## Phase 2 — Local workbench
Add the run ledger, API, map, playback and feature inspector. Deliver a bundled map fallback and a list view. Implement status, failure and cancellation states. Exit when a user can reproduce a run from its manifest and trace a route to events.

## Phase 3 — Cases and experiments
Add complaints, evidence grouping, cause hypotheses, typed interventions, paired comparisons and human decisions. Begin with deterministic templates. Exit when a case has both supporting and conflicting evidence and a reviewer can inspect a measurable regression.

## Phase 4 — Blind evaluation
Separate author and participant inputs, implement frozen submissions and one-to-one scoring, add no-fault controls and multiple seeds. Exit when a known fixture produces the expected TP, FP and FN counts and the participant view contains no truth labels.

## Phase 5 — Optional language assistance
Add an optional local model adapter for summaries and bounded suggestions. Validate responses against evidence IDs and record fallback. Compare it with the rule baseline on held-out challenges. Exit when the offline path remains complete and model failure cannot change physical state.

## Phase 6 — Validation and polish
Profile the target laptop, tune map and snapshot sizes, perform accessibility review and collect independent observations where possible. Publish uncertainty and known limitations. Package a reproducible demo with a fixed seed and an export. Evaluate SWMM or SUMO only if the question and data justify integration.

## Dependencies and priorities
Phase 0 precedes all implementation. Phase 1 enables 2 and 3. Phase 4 depends on stable observations and case contracts. Phase 5 can proceed after evidence contracts stabilize. Phase 6 runs acceptance checks across all completed phases.

For a small team, assign engine and fixtures to one developer, workbench and interaction to another, and data evaluation and integration to a third when available. Review contracts together each week. Estimate effort after the fixture and hardware benchmark. Cut optional 3D and model integration first if time is limited.

## Migration and release
Build the new system in a separate directory when implementation is authorized. Keep current code as reference. Inventory reusable data and assets with attribution and record decisions. Import only validated assets. Do not migrate old runs as comparable evidence unless their manifests can be reconstructed. Retain the old demo until the new end-to-end acceptance story passes.
