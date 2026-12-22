# Testing strategy

## Test layers
* Unit tests cover units, geometry, deterministic random streams, route feasibility, facility hours, water balance and patch validation.
* Integration tests run a complete scenario through the API, worker and ledger. Restart a worker during a job and verify recovery without duplicate events.
* Browser tests cover navigation, selection, playback, comparison, review and challenge reveal. Include missing tiles, unavailable model and narrow viewport states.
* Independent validation compares outputs with observed patterns and documents data limitations. Synthetic test success establishes internal consistency only.

## Hand-worked fixtures
1. A 1,000 m² contributing area with 10 mm rain and runoff coefficient 0.5 contributes 5 m³ before infiltration and discharge. With 1 m³ discharge and no other flows, storage rises 4 m³.
2. A two-route graph has a short closed edge and a longer open path. The selected route must use the open path. Closing both yields an unreachable outcome.
3. A clinic opening at 08:00 and closing at 18:00 accepts an arrival at 08:00 and rejects one at 18:00 under the half-open interval convention.
4. One household escort has two conflicting trips. The configured priority rule resolves the conflict and records the missed trip.
5. A baseline and candidate share the same cohort, weather and random streams. Changing only one outlet produces a traceable difference. An unchanged patch produces zero deltas.

## Invariants
Water volume remains nonnegative and the mass residual stays within a documented floating-point tolerance scaled to total flow. Every trip references valid assets and times. Every complaint references an observation by its author. No model response can change a physical metric. Repeating a manifest yields the same canonical outputs, excluding wall-clock metadata.

## Blind Challenge evaluation
Prepare independent fixtures with known faults, duplicates, ambiguous boundaries and no-fault controls. Freeze the matching policy before execution. Match type, location and active interval one-to-one. Verify that two findings for one fault yield one true positive and one false positive. A missed fault yields one false negative. Test zero denominators as N/A.

Run the rule policy and candidate policy over identical seed sets and observation budgets. Report precision, recall, false positives per run, missed faults, time to first detection and encounter coverage. Include per-family results and variation across seeds. Record both all-fault recall and encountered-fault recall. No observations must not be scored as evidence of successful detection.

Check that participants cannot receive fault labels through normal responses or prompts before submissions freeze. Reveal only after completion. A separate evaluator is needed for independent judging when participants can inspect local files.

## Evidence and intervention acceptance
A case must cite observations in its own run. A hypothesis can remain unresolved when evidence conflicts. Test invalid references, unsupported patches and mismatched comparison manifests. Show both residual risk under a stronger storm and regressions by group. Approval must preserve the exact comparison and reviewer rationale.

## Performance acceptance
Benchmark the same fixture on the target laptop with cold and warm caches. Record runtime, peak memory, frame rate and artifact size. Initial goals are a 100-person 60-minute run under 10 seconds and approximately 30 FPS map interaction. Treat these as targets until measured. If missed, profile routing, snapshots and rendering separately.

## Release gate
Require all deterministic tests, end-to-end journeys and challenge fixtures to pass. Have a reviewer reproduce a saved run from its manifest and independently inspect one evidence chain. Publish limitations and parameter provenance alongside the result. Field use requires calibration and professional review.
