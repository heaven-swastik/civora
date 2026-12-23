# CIVORA judge readiness

## The honest one-minute explanation

CIVORA explores how a planned neighborhood could fail people on ordinary trips. In the bundled synthetic city, scheduled residents encounter modeled access restrictions. A planner can inspect the encounter, verify the scenario evidence, compare interventions under the same conditions and record a decision. A local language model can make bounded specialist recommendations when Ollama is available. The simulator calculates the outcomes.

The demonstration is a prototype. Its city, resident schedules, thresholds and costs are assumptions. The model has not been validated against independent field data.

## What is real

| Feature | What actually runs | Boundary |
| --- | --- | --- |
| 3D city | Three.js renders geometry from the masterplan and calculated overlays | The scene is a conceptual representation, not a surveyed digital twin |
| Residents | A route solver calculates scheduled journeys and responses to restrictions | People, occupations and schedules are synthetic, and indoor jobs are not simulated |
| Reports | The observer records encounters with modeled access constraints | Detection follows rules, and is not a free-form resident AI judgment |
| Evidence | Reports contain locations, measurements, limits, routes and linked observations | Values come from the scenario and are not field measurements |
| Verification | The backend checks the reported constraint against scenario truth | This verifies internal consistency only |
| Cause survey | The drainage solver reruns after changing individual inputs | Sensitivity does not prove a real-world cause |
| Live specialists | Separate role prompts call the configured local Ollama model with scoped evidence and allowed actions | They share model weights. Summaries are generated explanations, not private reasoning |
| Fixed rules | A deterministic alternative runs the bounded investigation workflow | It is a labeled demo and does not call the language model |
| Plan comparison | Supported packages are simulated and their asset changes and metrics are calculated | Packages are predefined, and are not new engineering designs generated from scratch |
| Cost | Quantity times assumed unit rate produces an itemized capital estimate | Rates are illustrative and exclude recurring staffing, taxes and contingency |
| Human review | Approval, revision and rejection are persisted. An override requires acknowledgment and a reason | Approval records a simulated outcome and does not implement a real project |
| Outcomes | Before and after metrics and remaining risks come from matched simulations | They are estimates for the selected scenario and period |
| Blind tests | Newly generated noisy cases are scored against hidden synthetic labels | They are internal tests and do not establish field accuracy |

## What looks real but is simulated or fixed

- The named residents and visible activities are scenario data. The map animates calculated paths. A model does not independently think at every animation frame.
- The road network, drainage links and threshold values are configured. The planner does not automatically import any 3D city into this dashboard.
- The specialist roles and available choices are defined in code. Live responses can vary, but cannot create arbitrary engineering designs.
- The three comparison packages are predefined. Their numerical outcomes are calculated from model inputs.
- A human override preserves the AI recommendation and records the planner's reason. It does not make a rejected recommendation technically safe.
- The guarded blind test applies deterministic rules to model predictions. Its score must be shown alongside the raw model score and correction count.
- The activity log explains recorded policy decisions. It is not a transcript of a person's or model's private thoughts.

## Blind test in plain language

1. The server generates a street with an underlying simulated condition.
2. It creates noisy measurements and supplies those to the evaluator without the reference label.
3. The evaluator predicts closure, width restriction, flooding or no issue.
4. The server compares the prediction with the underlying condition and reveals each case.
5. Review the matches, false detections and missed problems. Inspect a mismatch using Next case.

For example, a walking case might have an observed 105 mm of water and no closure. The rule predicts flooding at the 100 mm walking threshold. If the underlying depth was 96 mm, the reference is clear and the prediction is a false detection. These numbers are an illustration, not a recorded test result.

Exact matches include correctly predicted clear streets. Precision answers how many reported problems were correctly classified. Recall answers how many reference problems were correctly found. A wrong problem type can count as both a false detection and a miss.

The route observer test uses 48 cases. The optional local AI tests use six cases each and can take minutes. The guarded version can correct an AI prediction using the observed measurements. A high guarded score can reflect the rule rather than the model. The test labels are synthetic and the sample is small.

## Suggested live demonstration

1. Open City life and follow a resident. Explain their destination and show the route.
2. Pause at an encounter. Show the measured condition and threshold on the map.
3. Open the report and verify it against the scenario.
4. Run a live investigation if the local model is available. Label the fixed-rule alternative clearly if used.
5. Open a source card and focus the map on its encounter. Review specialist summaries and uncertainty.
6. Compare current and proposed plans. Show a specific asset change, cost item and remaining risk.
7. Preview Outcomes. Approve the selected plan or request changes. If overriding the AI, acknowledge it and record a reason.
8. Show the recorded outcome and history. Run a blind test and inspect a mismatch.

## Questions a judge may ask

### Quick questions

**What am I looking at?** A synthetic neighborhood with scheduled trips, modeled roads and drainage, and reports from route encounters.

**Why are people moving?** The browser interpolates server-calculated routes between scheduled destinations.

**Why did a person stop?** The route solver found a constraint and could not find a passable onward route, or the trip reached its endpoint. Inspect the report for the specific case.

**What do the colors mean?** Consult the map legend. Water, reported constraints, usual routes and proposed changes have separate labels.

**What does Verify do?** It checks whether the reported constraint exists in the scenario reference.

### Product questions

**Why would an experienced planner use this?** It can systematically compare modeled trips across different access conditions and show where a change affects residents. It can also expose modeled constraints that scheduled residents never visit. Real utility needs validation against existing planning practice.

**Can it find problems besides flooding?** The current planner includes narrow emergency access, manual closures and clinic availability as well as water-related restrictions. Each has different evidence and limits.

**Can it work with my city?** The current dashboard uses the bundled masterplan. The separate Living City Studio has a limited JSON and GeoJSON importer. A production adapter needs verified network, elevation, drainage and service data.

**Who makes the final decision?** The planner. A normal approval follows the recommendation. An explicit override records a reason and retains the AI review.

**Why might approval need an override?** The selected plan differs from the AI choice, or the audit or recommendation requested revision. Review that concern first.

### Technical questions

**Are these independent AIs?** They are separate role-specific calls to the same configured local model. Their prompts, evidence and allowed actions differ.

**Is the model trained here?** The dashboard uses an installed Ollama model for inference. It does not train an LLM. Separate repository experiments train small surrogate models on synthetic simulation data.

**What is actually calculated?** Graph paths, access constraints, simplified drainage storage, scenario comparisons and cost arithmetic. The LLM selects among bounded options and summarizes evidence.

**Where are the model's thoughts?** The interface shows decision summaries, evidence references and uncertainty. These are inspectable explanations and can be incorrect.

**How does the drainage model work?** Rainfall adds runoff to storage cells. Infiltration and discharge remove bounded volumes, and configured overflow moves water between cells. This simplified model omits detailed surface hydraulics and backflow.

**How do you know the intervention helped?** Compare the baseline and candidate under the same weather and period. Inspect metrics, changed assets and residual risks. A better aggregate metric can still leave individual problems.

**What does the blind test prove?** It measures performance on newly generated synthetic cases with labels withheld from the evaluator. It does not prove performance in a real neighborhood.

**Is the guarded score an AI score?** It is a combined model-and-rule result. Compare the raw model score and correction count in the same run.

**Why might precision and recall differ?** False alarms reduce precision and missed problems reduce recall. Exact accuracy also includes clear cases.

**What happens when Ollama is offline?** Live investigations and model tests are unavailable. The explicitly labeled fixed-rule workflow and route observer test remain available.

**Can the AI invent a design?** The dashboard chooses among supported packages. It cannot certify or freely design infrastructure.

### Hard questions

**How realistic are the costs?** They are illustrative quantity-by-rate estimates. Obtain local quantity surveys, procurement prices, taxes, maintenance and contingency before budgeting.

**What if a route is safe in the model and unsafe in reality?** The system can be wrong. Validate thresholds, road geometry and access with field observations and qualified specialists.

**Does a cause survey prove the drain is blocked?** No. It shows sensitivity to modeled inputs. Blockage and backflow need inspection and are not directly modeled by the survey.

**Can it detect every problem?** No. It covers represented constraints and scheduled encounters. The observer score counts unvisited modeled constraints as misses.

**How do you prevent hallucinations?** Role actions and evidence identifiers are validated, and the simulator calculates metrics. Generated summaries can still be mistaken. Human review remains necessary.

**Is a high blind score independent validation?** No. Synthetic truth and the evaluator share the project's assumptions. An independent field study is needed.

**Does approval change the live city?** It records a recalculated simulated outcome. It does not build infrastructure or permanently replace the baseline scenario.

**What about fairness?** The scenario includes different travel priorities and accessibility effects. Evaluate outcomes by affected group and add representative field data before drawing fairness conclusions.

**What happens at city scale?** The local prototype uses a bounded scenario, SQLite and one planning worker. Larger deployments need validated imports, durable jobs and performance testing.

**What would make a convincing next round?** A held-out neighborhood with field measurements, expert-reviewed interventions, measured costs and a comparison against a conventional planning baseline.

## Upgrade priorities

The current version adds a matched rainfall stress test, mobility-group comparisons and a user-supplied field measurement check in Compare plans. These provide a way to collect evidence. Independent validation and calibrated uncertainty estimates still require real measurements.

| Priority | Upgrade | Acceptance evidence |
| --- | --- | --- |
| Next round | Validate a small real area | Compare predicted restrictions with independent observations and report errors |
| Next round | Add uncertainty ranges | Show results under plausible rainfall, capacity and threshold ranges |
| Next round | Review alternatives by affected group | Report who benefits, who remains affected and any tradeoffs |
| Next round | Improve cost evidence | Attach dated local rate sources, quantities and exclusions |
| Next round | Evaluate against a baseline | Compare the workflow with a conventional planner review on held-out cases |
| Later | Generalize city import | Validate connectivity, elevations, units and facility attributes on multiple datasets |
| Later | Improve physical modeling | Calibrate drainage and access against measured events and assess missing mechanisms |
| Later | Scale operations | Measure concurrent workloads, persist background jobs and test recovery |
| Later | Extend agent choices | Evaluate new bounded interventions with expert review before allowing broader design generation |

## Demo checks

Run the backend tests and frontend build before presenting. Confirm the backend and Ollama status separately. Open a report, inspect evidence, compare plans, preview outcomes and record a decision. Run the blind observer test and show a mismatch if one occurs. Keep the scenario and limitations visible.
