# CIVORA — The easy guide

## What is it for?

Civora helps a planner ask whether a neighborhood works for the people who live there. A clinic may look close on a map while a route is blocked, the clinic is closed or several areas compete for limited appointments.

The planner can inspect a problem, compare possible changes and decide what deserves further investigation. Civora provides estimates from a simulation. A real project still needs field checks and professional review.

## Start here

Open **Judge demo** from the landing page or workspace. It has five short steps and takes about two minutes. No Ollama model is needed for this demonstration.

1. **Explore** — Select North or South. The lines show assumed walking routes to two clinics.
2. **Report** — See the number of visits that the model cannot assign within the walking limit. This is a generated example report.
3. **Investigate** — Check the clinic slots and route assignments. A nearby clinic can be full.
4. **Compare** — Select no change, an accessible crossing or extra clinic slots. Compare the same demand and budget.
5. **Review** — See the recommended affordable option. Accept it for further study, request a survey or request revision.

Use **Adjust scenario** to change demand, capacity, walking limit or budget. The results recalculate. Blue lines carry assigned visits. Dashed lines fall outside the walking limit. The labels show minutes and assigned visits. The scenario is synthetic and the review stays in the open session.

## What should I look for?

With the default example, North has 20 visits and South has 100. Clinic A has 80 slots and B has 50. South can reach A in 7 minutes and B in 12. With a 10-minute limit, the model serves 100 of 120 visits without a change.

The proposed crossing reduces the assumed South-to-B walk to 9 minutes. The model can then serve all 120 visits. The extra-slot option can also help. Compare cost and feasibility before choosing. Try a smaller budget to see the recommendation change.

This example proves the allocation calculation for the supplied inputs. It does not prove that a crossing can be built or that these numbers describe Behala.

## The full workspace

Open **Workspace** from Judge demo, or **Enter workspace** on the landing page. The six tabs share the selected run.

### Living City

The 3D scene shows the Behala masterplan. Drag to rotate, scroll to zoom and select a person, road, building or water area. **Reset view** returns to the overview. The resident cards are another way to select people.

The storm slider changes the water snapshot. Resident statuses describe the evaluation snapshot. **Preview routes** illustrates paths and does not show recorded positions at every minute. **Show design** compares the selected proposal with the baseline after a run.

### Citizen Experience

This shows the same residents in a simpler view. Select a person to see their starting point, destination, travel time and extra delay.

- **On route** means a route is available.
- **Taking a detour** means the modeled route changed.
- **Route unavailable** means the simulator found no available route.
- **At home** means the schedule has no trip at the evaluation time.

Some residents receive a model decision during an investigation. The other people still have simulated routes. Their animations do not prove they each ran an AI model.

### Urban Forensics

Choose weather, time, budget and decision engine under the scenario controls. Select **Run investigation**. Live Ollama runs can take several minutes. The activity list shows recorded steps.

Select an agent card to read its decision summary and uncertainty. Select a citation to inspect the evidence. Open **Decision metadata** for the provider, action and timing. These summaries explain recorded decisions. They are not private internal reasoning transcripts.

The resident decides whether to report. Mobility examines routes, drainage examines water, and the access specialist examines unequal effects. Parent AI prioritizes an issue. The design specialist selects a tested package or supported components. The auditor and planner review the measured result.

### Consequence Graph

Choose an incident. Follow its linked infrastructure, resident and citing decisions. Select a card to inspect the record or locate it in the city.

An observed record is a simulation output. An inference is an agent interpretation. A citation shows what the agent referenced. A citation alone does not prove a cause.

### Engineering Studio

Select **Inspect** beside an alternative. Compare incidents, water depth, delay and residents cut off. **View proposed city** opens that design in the scene.

The cost breakdown shows quantities and assumed unit rates. The budget check compares the selected design estimate with the entered budget. Costs exclude recurring staffing, taxes and contingency.

Approval requires the agent-selected design, an accepting audit, a recommending planner and a passing budget check. If approval is disabled, read the audit and budget result. Use **Request revision** and add a note when more work is needed.

### Blind Challenge

Start a challenge to inject one hidden road closure. A predictor chooses a road from observed records. The choice is locked before **Reveal ground truth**.

The result shows the injected road, whether the prediction matched and whether a decision cited it. One road test does not establish general root-cause accuracy.

## What do the options mean?

| Option | Meaning |
| --- | --- |
| Weather | The modeled rainfall condition |
| Time | The schedule used for journeys and clinic hours |
| Budget | The maximum assumed capital cost for the selected design |
| Local Ollama | A locally running language model makes structured decisions |
| Deterministic demo | Fixed decision rules for testing the workflow without a model |
| Run history | Reopen a saved investigation and its review outcome |
| Export | Download the run record for detailed inspection |

## How to evaluate a result

1. Check the scenario and whether the run used Ollama or demo rules.
2. Inspect the baseline and the affected resident. Check the route and evidence.
3. Compare the proposed design using the same conditions.
4. Check the cost assumptions, budget and extreme-storm result.
5. Read the auditor’s decision and any uncertainty. A model can make mistakes.
6. Check the human review status. A revision request is a valid outcome.

In the saved live verification, the balanced design changed modeled incidents from 9 to 0 and total delay from 50.0 to 0.3 minutes. The assumed cost was ₹3,600,000. The extreme-storm test still had 5 incidents. The auditor requested revision and approval was blocked. The revision selected a ₹690,000 package. Its budget arithmetic passed, but its audit narrative misstated the flooded-junction change. Both records are available in the docs folder.

## How the technology works

**Frontend** — React and TypeScript display the screens. Three.js renders the city and people. The Judge demo runs a small JavaScript allocation model in the browser.

**Backend** — FastAPI receives scenario settings. The Python simulator calculates conceptual drainage, road availability and routes. SQLite stores runs and reviews. Server-sent events deliver recorded progress to the screen.

**AI** — Ollama runs a local language model. Each role receives relevant observations and allowed actions. The backend checks the structured response and records its summary, citations and uncertainty. This is model inference. Civora does not train model weights.

**Checks** — The simulator computes outcomes and the backend checks budget arithmetic. The model’s narrative can disagree with those numbers. Human review remains necessary.

## What is still missing?

The full workspace currently focuses on the conceptual Behala scenario. The clinic-capacity Judge demo runs separately from the backend. Its inputs and costs are illustrative. School capacity, heat exposure and broader city validation remain future work.

The platform has not proved that it outperforms experienced planners. To establish value, compare it with a strong planning baseline and ask independent planners to review held-out cases. Validate routes, capacity and costs with local data before using results for a real decision.

## Files for deeper inspection

- [Research and roadmap](CIVORA_PRODUCT_RESEARCH_AND_ROADMAP.md)
- [Live verification](CIVORA_LIVE_VERIFICATION.json)
- [Live revision](CIVORA_LIVE_REVISION.json)
- [Technical user guide](CIVORA_USER_GUIDE.md)
