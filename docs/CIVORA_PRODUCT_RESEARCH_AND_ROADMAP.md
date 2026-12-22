# CIVORA — Product research and next roadmap

## The purpose

**Find where a proposed neighborhood fails to connect people to essential services, compare feasible fixes, and show the planner the evidence behind each choice.**

The first useful decision is where to spend a limited improvement budget when walking routes, opening hours and service capacity interact. A planner can use the result to prioritize a site visit, compare designs or explain a trade-off at a review meeting. Civora should support professional judgment and community consultation.

The claim to test is specific. A connected network and service-capacity analysis may reveal a consequential combination that a simple distance map misses. Experienced planners and established GIS tools already address these questions. We have not shown that Civora outperforms either. The next build should test that claim openly.

## What the research supports

- OECD distinguishes transport speed from access to opportunities such as jobs, education and services. This supports measuring reachable services and travel time alongside route performance. [OECD, Improving Transport Planning for Accessible Cities](https://www.oecd.org/en/publications/improving-transport-planning-for-accessible-cities_fcb2eae0-en/full-report/component-4.html)
- A comparison of healthcare accessibility methods explains why distance alone cannot account for a nearby provider with limited capacity or competing demand. This motivates testing capacity and access together. It does not validate our proposed model. [A comparison of methods for measuring spatial access to health care](https://pmc.ncbi.nlm.nih.gov/articles/PMC8522573/)
- In that Pennsylvania study, travel time to the nearest prescriber identified 47.2% of the tracts in the lowest-access quintile identified by the study’s enhanced floating-catchment measure. The measures disagreed. The study did not compare Civora with experienced planners.
- WHO distinguishes service presence from readiness, including staff and equipment. Geographic reach alone cannot prove a clinic can serve someone. [WHO, Service Availability and Readiness Assessment](https://www.who.int/data/data-collection-tools/service-availability-and-readiness-assessment-%28sara%29?ua=1)
- ITDP’s neighborhood assessment includes continuous, unobstructed and accessible walking networks. Missing crossings and accessibility attributes require field checks. [ITDP, Pedestrians First](https://pedestriansfirst.itdp.org/neighborhood-tool/step-1)
- UN-Habitat’s public-space assessment combines accessibility, distribution, network and quality, then prioritizes overlapping challenges. This is a useful precedent for map-based review. [UN-Habitat, Her City guide](https://unhabitat.org/sites/default/files/2025/10/her_city_guide_4th_edition_october_2025-compressed.pdf#page=44)
- Research on pedestrian shade examines shade along walking networks and differences between neighborhoods. This supports a future heat-exposure module with time-of-day shade data. It does not justify claiming a local temperature reduction without measurement. [Global patterns of inequality in pedestrian shade provision](https://www.nature.com/articles/s41467-026-69190-w)

## What exists today

The Civora frontend in `civora/src/workspace` connects the city scene, resident profiles, investigations, evidence links, design comparisons and a road-closure challenge. `backend/app/sim/masterplan_engine.py` computes conceptual drainage and route outcomes for the Behala masterplan. `backend/app/agent_lab/workflow.py` gives scoped observations to local Ollama roles, tests design packages and records decisions. The API stores runs and streams events.

The current scene has stylized people. Route animation illustrates computed paths and does not reproduce measured individual positions. The storm slider changes water snapshots while resident statuses describe the evaluation snapshot. Only a subset of residents receives model calls. The current model performs inference without training. Costs use assumed rates. Existing non-water signals include road width, closures and clinic hours, but there is no validated general-purpose capacity, heat or school demand model.

Two saved live runs used `qwen2.5:1.5b`, with 13 decisions each. The auditor requested revision and the review gate blocked approval. One revision narrative misstated the flooded-junction change. The saved runs demonstrate execution and expose a model error. They do not prove real-world impact. See [live verification](CIVORA_LIVE_VERIFICATION.json) and [live revision](CIVORA_LIVE_REVISION.json).

## First use case — access to clinics during a busy period

### The planning question

Which feasible change gives the most underserved residents access to an appropriate, open clinic within a locally agreed travel time and budget? Show who benefits, who remains underserved and what needs field verification.

### Why a simple map can miss it

The following numbers are an **illustrative test fixture**, not observations from Behala. Use the same time window for demand and available appointment slots. Assume all clinics offer the required service.

| Origin | Demand | Walk to clinic A | Walk to clinic B |
| --- | --- | --- | --- |
| North | 20 visits | 4 min | 9 min |
| South | 100 visits | 7 min | 12 min |

Clinic A has 80 slots and B has 50. An illustrative threshold is 10 minutes. Both areas appear close to A on a map. A nearest-only assignment overloads A. Even with a capacity-aware assignment, at most 100 visits can be served within the threshold under these assumptions. South can use A, while only North can reach B in time.

Suppose a proposed accessible crossing reduces the South-to-B walk to 9 minutes. A feasible allocation could serve all 120 visits using 70 A slots and 50 B slots. This is an arithmetic example, not a forecast. The software must check whether the crossing is buildable, safe, accessible, funded and actually reduces travel time. A change in demand or clinic readiness can reverse the recommendation.

Test operational alternatives too, such as extending A’s hours or redistributing appointments. Compare recurring staffing costs and access changes across time windows. A planner may reasonably prefer an operational change.

### Required inputs

- Network paths with verified crossings, widths, slopes, accessibility and travel-time assumptions.
- Origin zones and aggregated demand by service and time window, with uncertainty ranges.
- Facility location, service type, opening hours, usable slots and readiness, ideally supplied or checked by operators.
- Candidate interventions, costs, time to deliver, constraints and source dates.
- Observed travel times and capacity records for calibration, plus community and planner review.

Unknown attributes must remain unknown. Flag low-confidence areas for surveys. Use aggregated synthetic demand in the demo until suitable data is available. Do not infer sensitive personal characteristics from location.

## How the next system should work

1. **Import and validate** a bounded neighborhood network and facility table. Show missing fields, source dates and assumptions. Start with one hand-checked dataset.
2. **Calculate a baseline** using network travel times, time windows and capacity-constrained assignment. Report served and unserved demand by zone and service.
3. **Find candidate failures** such as an accessible path ending at a crossing, a nearby facility that is closed, or several zones competing for the same slots. Separate measured facts from inferred demand.
4. **Investigate** with bounded agent tasks. The model summarizes evidence, flags uncertainty and proposes a small set of allowed changes. Deterministic calculations check citations, feasibility and arithmetic.
5. **Compare interventions** using the same demand and assumptions. Test alternatives including no build and a low-cost operational option. Show cost ranges, trade-offs and unmet demand.
6. **Review** a planner-facing shortlist. Let the planner change assumptions, reject options, request a survey or export a review packet. Save the decision and rationale.
7. **Validate** against held-out cases and independent human review. If data cannot support a conclusion, show what is missing.

The agent is useful for organizing evidence and explaining alternatives. Network routing, allocation and budget calculations should be reproducible without an LLM. Record the model version, inputs, outputs and failures. A small local model is sufficient to test this architecture. GPU training is outside the first milestone.

## Visual workflow

| Step | What the planner sees | What is actually recorded |
| --- | --- | --- |
| 1. Explore | Map with clinic hours, capacity and accessible routes | Dataset version, time window and missing fields |
| 2. Observe | Select a resident example and see the route and destination | Synthetic trip or separately labeled real report |
| 3. Report | A short card shows location, issue and evidence, with source badges | Report ID, time, linked observation and provenance |
| 4. Investigate | A timeline highlights the relevant path, service and competing demand | Actual tool results and agent decisions as they arrive |
| 5. Explain | Select a finding to see the linked evidence and alternative explanations | Observations, hypotheses and unresolved questions |
| 6. Compare | Side-by-side maps and charts show baseline versus each change | Same scenario inputs, results, cost assumptions and trade-offs |
| 7. Review | Planner accepts, requests changes or asks for a site visit | Decision, rationale, status and revision history |
| 8. Verify | Show held-out evaluation and later field observations when available | Prediction locked before reveal, ground truth and discrepancies |

Use consistent map selection across every step. Provide keyboard-accessible lists and text summaries alongside 3D views. A replay must use recorded state for its timestamp. Label illustrative animation and synthetic people clearly. Keep JSON export available for technical inspection, with visual cards and comparisons as the default.

## Prove value before claiming it

1. Create small hand-solvable fixtures covering capacity, opening hours, inaccessible paths and no feasible fix. Unit-test routes, allocation, costs and constraints.
2. Compare a distance-only map, a strong deterministic capacity-aware baseline and the same baseline with agent-assisted review. Give each identical inputs and budgets. Measure served demand, unserved demand, travel-time distribution, cost and constraint violations. The agent must add measurable review value to justify its use.
3. Generate held-out scenarios with different layouts, demand, hours and closures. Lock findings before revealing injected conditions. Report misses, false positives, uncertainty and performance by scenario. Keep the generation assumptions public.
4. Ask planners to review blinded cases in a small pilot. Compare time to identify a useful issue, decision quality against an agreed rubric and reasons for disagreement. Include expert-only review as a comparator. Do not claim planners overlooked a problem without evidence.
5. Before real deployment, validate travel times and capacity with field observations, consult affected communities and have local engineers check feasibility. Report where the model fails. Synthetic success establishes software behavior only.

## Prioritized delivery

### Milestone 1 — bounded, reproducible case

Build the clinic capacity and accessible-route fixture, import validation and deterministic solver. Add tests for opening windows, capacity, accessibility and budget constraints. Keep the current flood module available as a separate scenario.

**Exit:** Hand-calculated cases match solver output, including an impossible case. The planner can inspect every input and assumption.

### Milestone 2 — visual decision workflow

Add linked map selections, report cards, a chronological investigation view and side-by-side comparisons. Record changes to assumptions and reviewer decisions. Show loading, failed inference and missing data states.

**Exit:** A first-time reviewer can identify the issue, inspect its evidence and explain why one option was selected without opening raw logs.

### Milestone 3 — evaluation

Run the baseline and agent-assisted workflow on held-out scenarios. Save results, failure cases and cost sensitivity. Conduct a small planner review if access to reviewers is available.

**Exit:** Publish the test method and measured results. If the agent adds no value, keep the deterministic workflow and revise the agent role.

### Milestone 4 — additional domains

Add school access and capacity using verified enrollment and catchment assumptions. Add emergency access and alternative routes using locally agreed vehicle constraints. Add heat exposure only after obtaining time-specific shade and weather inputs. Treat each domain as a separately validated module.

**Exit:** Each module has a documented decision, data requirements, baseline, limitations and independent tests.

## Judge demonstration

1. Show the planning question and the source labels for a small scenario.
2. Select a resident example and inspect its route and clinic availability.
3. Reveal the shared-capacity bottleneck and show the underlying counts.
4. Compare no build, an operational change and a crossing. Highlight costs, underserved groups and residual risk.
5. Open the evidence trail and review the recorded decision.
6. Reveal a held-out test result, including a miss if one occurred.

Integration of the clinic-capacity case into the main platform is future work. The offline prototype below provides a synthetic, standalone example. The existing Behala simulation remains conceptual.

## Offline exploration prototype

Open [Civora Access Lab](CIVORA_ACCESS_LAB.html) directly in a browser. It runs a small deterministic allocation model on the illustrative fixture above. Change demand, capacity, threshold and budget, then inspect each step. It requires no server or model. It is a standalone proof of the proposed workflow and has no connection to the current Civora backend.

The solver maximizes served visits within the walking limit and minimizes total walking minutes among equally served allocations. It compares no change, a crossing and 20 additional clinic A slots. Costs are illustrative and use a common study period. The recommendation uses only options within budget. The report is generated from the simulated allocation and is not a real citizen submission.

Run `node docs/CIVORA_ACCESS_LAB.test.cjs` from the repository root to compare the solver with exhaustive enumeration on 1,536 small cases and check the example scenarios. These tests verify the toy calculation, not real-world impact.
