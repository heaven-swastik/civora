# CIVORA — Hackathon Presentation Content

## Slide 1 — CIVORA

**An intelligent city that understands its own problems.**

A simulated neighborhood gives residents a voice, lets specialists investigate disruptions and helps planners compare improvements.

Speaker note — We start with a person’s journey. The city’s measurements and decisions remain available for inspection.

## Slide 2 — The problem

**A road can be open on a plan and unusable in a storm.**

- Water at a low crossing can force a detour.
- A narrow lane can restrict emergency access.
- Clinic hours change whether a journey reaches an open service.

Show the Behala masterplan and select an affected resident.

## Slide 3 — The gap

**A static map tells us where infrastructure is. A simulation explores what happens under a scenario.**

- Map layers describe places and assets.
- Network models estimate routes and delays.
- Planning reviews need evidence, costs and trade-offs together.

Civora combines these views in one experimental workflow. The current prototype uses a conceptual model and has no claimed deployment.

## Slide 4 — Our solution

**Observe → Investigate → Compare → Review**

- Living City shows modeled conditions and resident journeys.
- Urban Forensics exposes decisions and citations.
- The Consequence Graph links records to the people and decisions that reference them.
- Engineering Studio compares tested designs.
- Blind Challenge locks a road prediction before revealing the injected closure.

## Slide 5 — How it works

1. Choose weather, time and budget.
2. The simulator calculates water depth and route availability.
3. Representative residents decide whether to report.
4. Specialists inspect scoped evidence.
5. Parent AI sets a priority and the design specialist selects a package.
6. Matched simulations measure the package and an auditor reviews it.
7. A planner reviews the recommendation and budget check.

## Slide 6 — Agentic architecture

**Local inference with inspectable records**

- FastAPI serves the simulation and run operations.
- Ollama runs the configured model locally.
- Each decision records its action, summary, citations, provider and latency.
- SQLite stores runs and review outcomes.
- Server-sent events replay and follow recorded activity.
- A deterministic policy is available for explicitly labeled interface tests.

The prototype uses model inference. It does not train a new model during a run.

## Slide 7 — Urban Forensics

**Follow the evidence behind a decision.**

Show the signal, the related drain and the affected resident. Open a decision card and inspect its cited records. Distinguish a modeled observation from an agent interpretation. A citation alone does not establish causation.

## Slide 8 — Engineering Studio

**Compare the same scenario before and after an intervention.**

In the first recorded live run, the balanced package changed modeled incidents from 9 to 0 and total delay from 50.0 to 0.3 minutes. Peak depth changed from 0.292 m to 0.057 m. Under an extreme storm the proposed design still had 5 incidents and 0.316 m peak depth.

Illustrative capital estimate

- Retention and drainage works — 2 × ₹1,250,000 = ₹2,500,000
- Raised crossing and lane works — ₹920,000
- Clinic staffing setup — ₹180,000
- Total — ₹3,600,000

Rates are assumptions. Recurring staffing, taxes and contingency are excluded.

## Slide 9 — Blind City Challenge

**Hidden closure → Investigation → Locked prediction → Reveal → Evaluation**

The server stores one injected road closure. The predictor chooses from observed road records before reveal. The evaluation compares that choice with the stored road and separately checks citations.

In the executed deterministic demo, the locked prediction was ROAD_002 and the injected road was ROAD_006. The prediction did not match. This is one trial and does not establish accuracy across cities or faults.

## Slide 10 — Live verification

**Two real local-model runs**

Both used qwen2.5:1.5b with monsoon weather and evening conditions. Each recorded 13 model calls, 13 decisions and 3 reports. The scene exposed 13 water snapshots through minute 60.

| Measurement | Baseline | Balanced run | Tactical revision |
| --- | --- | --- | --- |
| Incidents | 9 | 0 | 4 |
| Peak water | 0.292 m | 0.057 m | 0.133 m |
| Total delay | 50.0 min | 0.3 min | 0.8 min |
| Flooded junctions | 1 | 0 | 1 |
| Clinic open | No | Yes | Yes |
| Capital estimate | — | ₹3,600,000 | ₹690,000 |

The first auditor requested revision, citing insufficient evidence for cost and limitations. Approval returned HTTP 409. The reviewer requested a revision.

The revision’s numerical budget check passed. ₹690,000 was below ₹5,000,000 by ₹4,310,000. The auditor still requested revision. Its narrative claimed fewer flooded junctions, although both values were 1. The planner also requested revision, and the reviewer recorded another revision request.

The saved audit narrative did not make a specific budget claim. The arithmetic check is independent of model prose. This separation makes mistakes visible and keeps an inconsistent review from becoming an approval.

Records — `CIVORA_LIVE_VERIFICATION.json` and `CIVORA_LIVE_REVISION.json`.

## Slide 11 — Limitations and future scope

**A useful prototype with explicit boundaries**

- The masterplan and hydraulic assumptions are conceptual.
- The route preview illustrates paths. It is not a time-resolved pedestrian recording.
- Local models can produce inconsistent or incomplete summaries.
- A single hidden road closure is a narrow challenge.
- Costs need surveyed quantities and local rates.
- Next steps include calibrated drainage, more fault types, repeated trials, independent validation and accessible deployment testing.

## Slide 12 — Conclusion

**Explore a disruption. Inspect the evidence. Test a response.**

Civora gives planners a shared view of simulated citizen experience, agent decisions and measured alternatives. Human review remains part of the workflow.

## Three-minute script

Imagine a school crossing that looks connected on a plan. During monsoon rain, a resident may need to take a long detour. Civora lets us explore that scenario through a simulated neighborhood.

Select a resident to see the route and delay. Then start an investigation. Representative residents report disruptions, specialists inspect mobility, drainage and access evidence, and Parent AI chooses a priority. A design specialist selects an intervention and the simulator measures it under matched conditions.

In our local Qwen run, the baseline had nine incidents and fifty minutes of combined delay. The balanced package produced zero incidents and 0.3 minutes of delay in the modeled monsoon. Its estimated capital cost was 3.6 million rupees. An extreme storm still produced five incidents, so the improvement has limits.

The auditor requested revision and approval was blocked. A second run selected a cheaper package. Its arithmetic passed the five-million-rupee budget, but the auditor’s narrative misstated the flooded-junction comparison. The reviewer requested another revision. We can inspect those records directly.

Finally, the Blind Challenge locks a road prediction before revealing the injected closure. It is a narrow test, and our demo prediction missed. That result is visible too.

Civora helps a planner follow evidence, compare options and review a recommendation. The model and costs still need real-world validation.

## Five-minute script

Begin with a neighborhood that has a clinic, school, streets and drainage cells. A drawing can show those assets, but it cannot by itself tell us how a person reaches a service during heavy rain. Civora runs a conceptual simulation to explore that question.

Open Living City. Move the storm slider to see recorded water snapshots. Select a resident and inspect the starting point, destination and modeled delay. Route animation illustrates the computed path. The resident statuses come from the evaluation snapshot.

Now open Urban Forensics. The workflow asks a representative group of residents to report. Mobility, drainage and access specialists receive relevant observations. Parent AI chooses a priority. The design specialist selects a tested package or supported components. The interface streams actual run events and lets us inspect decision citations.

Open the consequence graph for one incident. The drain, incident and resident are linked through stored identifiers. The decisions that cite those records appear alongside them. These connections are evidence associations. A model’s interpretation still needs review.

Engineering Studio compares the baseline with tested alternatives. In our first live Qwen run, the balanced package reduced modeled incidents from nine to zero and delay from fifty to 0.3 minutes. Peak water fell from 292 to 57 millimeters. The estimated capital cost was 3.6 million rupees. The extreme-storm test still produced five incidents.

The audit requested revision. We tested the approval endpoint and it refused the request. The reviewer requested a revised investigation. The second live run selected a tactical package at 690,000 rupees. Its budget check passed against five million rupees. The auditor claimed fewer flooded junctions, although both measurements were one. The reviewer recorded another revision request. This is why the interface shows measurements and arithmetic beside the narrative.

The Blind Challenge adds a hidden road closure. A dedicated predictor locks a road before the reveal. In one deterministic demo, the prediction was ROAD_002 and the injected closure was ROAD_006. The prediction failed. We report that result without claiming causal accuracy.

The system is a prototype. Water and routes are conceptual, unit prices are illustrative, and real projects require surveys and independent engineering review. Our next step is calibration and repeated evaluation across more scenarios. Civora makes that work inspectable.

## Live demonstration sequence

1. Open the landing page and enter the workspace.
2. Select a resident in Living City. Show the focused person and journey status.
3. Move the water timeline. Explain that route animation is illustrative.
4. Load the saved live run from Run history or start a new local-model run if time permits.
5. Open Urban Forensics and select a specialist decision and cited record.
6. Open the Consequence Graph and select an incident.
7. Compare alternatives in Engineering Studio. Show cost items, extreme-storm results and the separate budget check.
8. Show the audit and revision outcome. Export the JSON evidence.
9. Open Blind Challenge, use the labeled demo if time is limited, and reveal the stored road after completion.

## Likely judge questions

### What is novel here?

The prototype brings resident-level effects, specialist decisions and matched intervention measurements into a single reviewable workflow. We do not claim to have invented urban simulation or multi-agent systems.

### Is every person using an LLM?

The simulator computes journeys for all residents. The workflow calls the model for a representative subset of reporting residents and for specialist roles. The rest of the displayed residents do not each receive an inference call.

### How do agents make decisions?

Each role receives scoped observations and allowed actions. Ollama returns structured output. The backend validates the action and evidence IDs and records the result. A failed model response can be retried once, then the run fails visibly.

### Is this model training?

No. The application runs inference with an existing local model. It does not fine-tune model weights.

### How reliable is the audit?

An auditor can be wrong. The recorded revision misstated the flooded-junction change. Budget arithmetic is checked separately, and approval also requires the audit and planner to support it.

### Does the challenge measure root-cause accuracy?

It measures a locked road prediction and whether the injected road was cited. One road closure is a limited task. Repeated trials and broader faults are needed before reporting accuracy.

### How are costs calculated?

The prototype multiplies assumed quantities by unit rates and sums the items. They are illustrative capital allowances. Surveyed quantities, recurring costs, taxes and contingency need separate validation.

### How is this different from GIS or a digital twin?

GIS organizes spatial data. A digital twin may already support simulations. Civora focuses on linking modeled resident outcomes, agent citations and a human review gate. It can complement established planning tools.

### Can it scale to a real city?

This implementation uses a small conceptual masterplan and sequential local inference. Larger networks require calibrated models, batching, distributed execution and measured performance tests.

### What happens when a model fails?

The run records a failure and the interface shows the error. The user can explicitly select the deterministic demo policy for interface testing. Demo results are labeled.

### Is it safe to build from the recommendation?

No construction decision should rely on this prototype alone. Validate the hydrology, access assumptions, costs and affected communities with qualified planners and engineers.
