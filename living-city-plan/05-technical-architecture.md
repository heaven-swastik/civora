# Technical architecture

## System boundary
Proposed architecture. Start with a Python process and a TypeScript browser application. Use FastAPI for typed HTTP, SQLite for durable records, NetworkX for routes and MapLibre for map rendering. Use a separate worker process for long runs when synchronous execution exceeds the interactive budget. Keep the core engine importable without HTTP, model providers or a renderer.

~~~text
Browser workbench
  | scenario / run / case / challenge requests
  v
API service ---- SQLite run ledger and artifacts
  | enqueue                ^
  v                        |
Local worker ---- deterministic engine
  |                   | observations, trips, metrics
  |                   v
  +---- Parent workflow ---- candidate patches
                |                 |
                +--- paired runs-+
                         |
                    human review
~~~

The API owns validation and run creation. The worker owns simulation state. The renderer reads snapshots and never computes authoritative outcomes. Each request names a run or immutable version. Start with one worker and a SQLite jobs table with leases and restart recovery. Commit job state and output references atomically. SQLite is suitable for a single local user. Move to a server database and queue only if concurrent writers become a measured need.

## Modules
* web/src/app contains routing, run selection and shared state. Features city, cases, experiments and challenges own their views and typed queries. A map adapter translates GeoJSON and selection IDs into layers. Generate TypeScript contracts from the API schema.
* server/api contains request and response models. domain contains identifiers, units, scenario validation and patch application. engine contains scheduler, routing, water balance and metrics. workers execute jobs. investigation contains evidence retrieval, hypothesis checks and proposal ranking. storage contains migrations and repositories. evaluation contains matching and challenge scoring.
* Define an engine interface with initialize(manifest), step(state), snapshot(state) and finalize(state). Run without network access. Use immutable input objects and a run-scoped random generator. Record engine version and dependency lock digest.

## Data and units
| Record | Essential fields |
|---|---|
| CityVersion | id, parent_id, content_hash, bounds, CRS, source_manifest, created_at |
| Asset | id, city_version_id, type, geometry, attributes with units, provenance_id |
| RoadEdge | id, from_node, to_node, length_m, width_m or unknown, allowed_modes, travel_speed_mps, capacity_proxy |
| DrainCell | id, area_m2, storage_area_m2, storage_limit_m3, infiltration_mm_h, outlet_m3_min, downstream_ids |
| Person | id, household_id, home_node, activity schedule, mode access, speed_mps, time_budget_min |
| Scenario | id, city_version_id, weather series, start_time, duration_s, population_spec, parameter provenance |
| Run | id, scenario_hash, engine_version, seed, status, input_hash, output_hash, started_at, completed_at |
| Observation | id, run_id, tick, person_id, asset_id, symptom_type, measured_value, unit, source_event_ids |
| TripEvent | id, run_id, person_id, departure, arrival, route_edge_ids, outcome, delay_s, reason |
| Complaint | id, run_id, person_id, observation_ids, text, filed_at, disposition |
| Case | id, run_id, complaint_ids, hypotheses, supporting and conflicting evidence IDs, status |
| Intervention | id, base_version_id, asset_changes, constraints, cost_range, assumptions, author |
| Comparison | id, baseline_run_id, candidate_run_id, pairing_manifest, metric_deltas, warnings |
| Decision | id, case_id, comparison_id, reviewer, verdict, rationale, timestamp |
| Challenge | id, scenario_id, fault_manifest_ref, seed_set, budget, matching_policy_version |
| Submission | id, challenge_id, policy_version, findings, frozen_at, score_ref |

Use WGS84 longitude/latitude at the map boundary and a documented local projected coordinate system for distances and areas. Store the CRS with each dataset. Validate topology, geometry bounds, units and missing fields at import. Label each input as observed, synthetic assumption or scenario parameter, and each output as simulated. Preserve source date, licence and uncertainty. A map feature is not evidence of its physical dimensions.

Store normalized IDs and queryable fields in SQLite with foreign keys and migrations. Put large compressed snapshots in run-specific files with checksums and a manifest. Use append-only events and periodic checkpoints. Record model prompts only when needed for a local experiment, with bounded retention. Keep simulation state independent from narrative memory.

## Simulation
Choose a fixed 60-second simulation tick for the first release. Initialize a synthetic cohort from a seed and scenario. Sample schedules and assign household links once. Each tick applies weather, advances water and road conditions, processes arrivals, chooses activities for ready people, resolves departures and emits observations. Sort ties by stable IDs or a dedicated seeded stream. Track units and conservation at each step.

Water balance per cell uses rainfall depth times contributing area times runoff coefficient, plus upstream inflow, minus bounded infiltration and outlet discharge. Clamp outflows to available volume. Transfer overflow to declared downstream cells once per tick using a defined order or buffered updates. Depth equals stored volume divided by effective storage area. Record initial volume, inflow, outflow, overflow and final volume. Report mass residual. This is a simplified storage model. No prediction of real flood depth is warranted without calibration. Reject invalid areas and cycles unsupported by the chosen solver.

Routing uses mode-specific directed graphs. Edge cost is traversal time plus nonnegative penalties. Close edges when a scenario threshold is crossed, using distinct thresholds by mode. Recompute routes on affected graph versions. A vehicle width check requires measured or explicitly assumed width. Unknown width produces an unknown result. Cache shortest paths by origin, destination, mode and cost version. Record the chosen edges and feasible alternatives.

Agents have scheduled needs and bounded choices. Score feasible options with documented time, cost, lateness and familiarity weights. Sample from a seeded distribution or choose the minimum for a deterministic policy. A person learns only encountered conditions and explicitly shared observations. Report probability may depend on severity and a seeded draw. Track the probability and policy version. A report is evidence of experience, not proof of root cause. Household dependencies use explicit escort availability and time windows.

## Parent AI and intervention workflow
1. Group complaints by location, symptom and time window. Link to observed events without creating new measurements.
2. Generate hypotheses from a small cause catalogue such as insufficient drainage, blocked edge or closed service. Retrieve evidence by run and asset IDs. Record alternatives and contradictions.
3. Check each hypothesis with a controlled counterfactual where possible. Hold other inputs fixed and alter one cause. Report uncertainty and unresolved confounding.
4. Generate typed candidate patches within supported bounds. Examples include outlet capacity, an alternate pedestrian link and facility opening hours. Reject missing assets or unsupported fields.
5. Run each candidate against the same scenario and cohort. Compare outcomes and cost bands. A critic checks citations, feasibility, residual risk and regressions. Limit revision to two rounds.
6. Present a human decision. Approval stores the selected comparison and rationale. A challenge creates a new revision. Rejection preserves the record.

The default workflow uses deterministic rules and templates. An optional local language model can summarize evidence or suggest hypotheses in a validated structured response. It cannot write state or fabricate metrics. Validate IDs against the run, reject invalid output and record provider, model, latency and fallback. Keep a deterministic path for every step. LangGraph is optional if resumable review becomes cumbersome in a plain state machine.

## Memory
Citizen memory stores recent encounters and known edge conditions with timestamps and expiry. Avoid storing every thought. Parent memory stores reviewed lessons with scenario, evidence, measured outcomes and verdict. Retrieve by domain and comparable conditions. Treat past lessons as hypotheses until tested in the current run. Keep rejected lessons and their reasons.

## Blind Challenge isolation
An authoring process generates fault manifests separately from participant-visible inputs. A runner applies faults to physical state. Participant policies receive only allowed observations and city attributes. The scoring process receives frozen findings and ground truth after execution. Keep truth out of ordinary map payloads and prompts during the challenge. A local student demo cannot guarantee secrecy from someone with filesystem access. For independent judging, use a separate evaluator or sealed challenge files opened after submission.

Each fault has a type, spatial footprint, active interval and severity. A submitted finding has type, footprint, interval, evidence IDs and confidence. Match one-to-one using a predeclared type and spatial/time tolerance. Resolve duplicate findings deterministically by maximum overlap, then stable ID. Report TP, FP and FN at finding/fault level. Unmatched duplicate findings count as FP. Precision = TP / (TP + FP) and recall = TP / (TP + FN). Display undefined denominators as N/A. Report encounter coverage separately and show recall over all faults and over encountered faults. Compare policies over matched seeds and equal observation budgets. Include no-fault controls and report time to first correct finding.

## API and data flow
| Method and path | Contract |
|---|---|
| GET /city-versions/{id} | Immutable map manifest and layer references |
| POST /scenarios | Validate inputs and return scenario ID |
| POST /runs | Scenario ID, seed and policy version → run ID and queued status |
| GET /runs/{id} | Status, progress, manifest, warnings and metrics |
| GET /runs/{id}/frames?from=&to= | Time-indexed snapshots with stable entity IDs |
| GET /runs/{id}/events?asset_id= | Paginated observations and trip events |
| POST /runs/{id}/cases | Group complaints into a case |
| POST /cases/{id}/investigate | Start bounded investigation and return workflow ID |
| POST /interventions | Base version and typed changes → validated candidate version |
| POST /comparisons | Baseline and candidate manifests → paired job ID |
| POST /decisions | Comparison ID, verdict and rationale → immutable decision |
| POST /challenges | Author configuration → challenge ID |
| POST /challenges/{id}/execute | Start participant policy under budget |
| POST /challenges/{id}/submit | Freeze findings and return receipt |
| POST /challenges/{id}/reveal | Evaluate frozen submissions and return score |
| GET /runs/{id}/export | Manifest, metrics, evidence and decision bundle |

Use structured errors with code, message and field path. Return 202 for queued work and expose progress by polling. Idempotency keys prevent duplicate jobs and decisions on retries. Reject comparisons with mismatched inputs unless explicitly labeled exploratory. Enforce legal workflow transitions and preserve failed runs. Export a JSON manifest plus CSV tables and a readable HTML report.

## Performance and failure handling
Initial targets are proposals for a 16 GB integrated graphics laptop. Measure before enforcing them. Aim for a 100-person, 60-minute parcel run in under 10 seconds and map interaction near 30 frames per second. Profile routing, snapshot size and rendering separately. Batch writes, reuse graph indices, downsample display frames and render points in layers. Bound worker memory and retain only selected detailed snapshots. Cancel at tick boundaries and keep the partial result marked incomplete. On model timeout, show fallback status. On missing map tiles, use bundled geometry.

## Execution contract
Use integer simulation seconds internally. At each tick, calculate rainfall and buffered transfers from the previous state, update edge conditions, advance trips, process arrivals and service queues, then schedule new departures. Specify tie ordering by stable entity ID. A trip spanning a tick boundary retains its remaining distance. Service capacity is measured in persons per hour and converted to service time. Queue discipline is first arrival first served in the first release.

Derive random draws from a stable digest of master seed, person ID, decision kind and occurrence index. Do not use the process-randomized language hash. Reuse the same draw keys across paired runs. A candidate may change which decisions occur, so a single shared sequential random stream is insufficient. Record the draw scheme version and compare paired differences over multiple seeds when reporting uncertainty.

A minimal intervention has a base city version, asset ID, operation and value with unit. For example, set outlet capacity on DRAIN_004 to 12 m3/min. Validate the asset type, nonnegative value and version before creating a new immutable version. Keep the original version unchanged. A new road requires endpoint geometry and allowed modes. An opening-hours patch requires a valid interval and a stated staffing assumption.

## Metric definitions
* Access failure rate is failed eligible trips divided by all eligible trips. Report counts with the rate and mark zero denominators unavailable.
* Delay is actual arrival time minus the dry reference travel time for a matched trip. Report median and 90th percentile for completed trips alongside failures. Avoid treating failed trips as zero delay.
* Group comparison uses the same cohort and group definitions in both runs. Report group size and suppress claims for very small samples.
* Flood exposure is time above a declared mode threshold on traversed edges. Report the threshold and units. Record unknown conditions separately.
* Comparison records include both manifests, metric definitions, paired seed list and warnings. Compute candidate minus baseline, with the direction of improvement shown per metric.

## Investigation record
A hypothesis stores a cause category, implicated assets, supporting and conflicting observation IDs, assumptions, and a status of untested, supported, contradicted or unresolved. To test insufficient drainage, vary outlet capacity with rainfall and other inputs fixed. Compare water depth and access outcomes. A favorable result supports the hypothesis within the model. It does not establish the real-world cause.

The critic verifies evidence references, patch feasibility and paired manifests. A two-round limit ends in human review with unresolved issues visible. Each decision uses a unique workflow revision ID. Retried requests return the existing result. A failed run cannot be approved.

## Challenge protocol example
A challenge has two planted faults. Three findings are submitted. Two describe the same flooded edge and one describes an unaffected edge. Under one-to-one matching, TP is 1, FP is 2 and FN is 1. Precision is 1/3 and recall is 1/2. Publish the matching tolerance and evidence requirements before running. Report unmatched findings with reasons after reveal. A fault that no resident encounters remains a miss in all-fault recall.
