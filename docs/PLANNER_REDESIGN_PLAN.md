# CIVORA planner redesign

## Audit

- The React dashboard and Three.js scene use `masterplan_engine` for a small, synthetic, metre-coordinate Behala scenario. The engine computes road accessibility, drainage snapshots and clinic opening. The browser's daily itinerary is a separate approximation and its reports are not persisted.
- The agent lab runs a persisted investigation against a time-of-day snapshot, with local Ollama or explicitly labelled fixed rules. It tests predefined packages and records a review. Its review currently records a decision without maintaining an applied city version.
- The separate population runner and discovery package use geographic coordinates, household simulation and facility capacity proxies. Their results cannot be overlaid on the masterplan without a coordinate and identity mapping. Retain these modules for their existing workflows.
- The living engine and legacy judge page are separate experiences. The primary planner should use one scenario, identity set, time model and evidence trail.

## Delivery sequence

1. **Scenario and journeys** — use the masterplan's nodes, roads, residents and evaluated constraints. Generate reproducible scheduled legs and observations with stable identifiers. Include route, time, affected facility and limitation. Start with access, drainage and clinic availability. Capacity and crowding require additional calibrated inputs.
2. **Discovery** — collect observations as the clock advances. Group shared constraints into candidate issues. Verify against simulated road or facility data. Keep hypotheses distinct from verified model constraints. Evaluate a bounded set of candidate findings against scenario truth using true positives, false positives and missed issues. This is rule-based evaluation, with no reinforcement training.
3. **Map and profiles** — expose time controls, resident selection, contextual routes, issue locations and a small layer selector. Use plain language and distinguish observed facts, simulated reports and decisions.
4. **Investigation** — require a collected, verified issue before requesting an investigation. Reuse the agent lab's model adapters and bounded design experiments. Record evidence, assumptions, conclusions and uncertainty. Fixed-rule mode is clearly labelled.
5. **Proposals and review** — compare supported design packages under identical conditions. Show actual changed roads, drainage and clinic hours. Persist approve, request changes and reject decisions. Only approval creates an applied simulated city version.
6. **Outcomes and presentation** — recalculate the approved scenario, show before/after metrics and residual risks. Judge entry uses the same workspace and can jump between recorded moments.
7. **Validation** — test deterministic replay, provenance, grouping, scoring, review gates and before/after calculations. Build the frontend and inspect the complete journey. Record limitations and remaining validation work.

## Dependencies and risks

- One coordinate system and stable identities are essential. All new records use masterplan identifiers and metre coordinates.
- Existing design packages represent conceptual interventions. Cost rates and capacities are assumptions requiring local surveys. Model results do not establish real-world feasibility.
- Daily activity timing and reporting thresholds are simplified. The scenario represents a sample of 16 residents, not a census. Model inference can be slow on CPU, so fixed-rule runs remain available.
- A verification flag means a constraint is confirmed in the simulation. Real-world validation requires field measurements and planner review.
- Model execution and deterministic simulation must be labelled separately. No reinforcement-learning training is claimed.

## Research basis

- [Sargent, Verification and Validation of Simulation Models](https://www.informs-sim.org/wsc20papers/002.pdf) distinguishes implementation verification from fitness for the intended use.
- [Scikit-learn model evaluation](https://scikit-learn.org/stable/modules/model_evaluation.html) explains true and false positives and negatives. Precision and recall complement a transparent penalty score.
