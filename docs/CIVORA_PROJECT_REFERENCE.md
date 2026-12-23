# CIVORA project reference

## 1. Purpose and reading guide

CIVORA is a local urban-planning simulation workbench. It helps a planner examine how a proposed neighborhood performs when residents travel to work, school and services. A resident encounter can become an incident, an investigation can compare interventions, and a human planner can record a decision. The dashboard connects each stage to a 3D map and the evidence behind the decision.

The practical question is whether a plausible trip or service can fail under the modeled conditions, who is affected, and which bounded change improves the measured outcome. The prototype supports exploration and demonstration. It does not certify an engineering design or predict the actual behavior of a neighborhood.

Start with sections 2–5 for the product and architecture. Sections 6–11 explain the calculations and evidence. Sections 12–16 cover operation, tests and extensions. The appendices inventory API routes and source files.

## 2. What is in scope

The current dashboard is served by the React application in civora and the FastAPI service in backend. The bundled masterplan represents a synthetic parcel anchored to the Behala area of Kolkata. Buildings, named residents, schedules and drainage assumptions are scenario inputs. Geographic context does not make every modeled feature a surveyed fact.

The default dashboard runs a browser playback clock over server-calculated journeys. Reports arise from modeled access constraints along scheduled routes. The city clock repeats the same scenario after the end of the day. Residents have configured roles and preferences. Detailed indoor work, open-ended human cognition, traffic queues and facility capacity are outside the current daily-life model.

The local language model is used when the user selects a live investigation or AI blind test. The resident journey observer and route solver are algorithmic. They do not call a language model for every movement. Fixed-rule investigations are available and are explicitly labeled. The dashboard does not train an LLM.

Other applications in this repository have different execution models. Living City Studio and CityOS are standalone projects. The older frontend and archive views use other backend features. See section 15 before mixing their commands or evidence with the current dashboard.

## 3. System architecture

### 3.1 Runtime components

The browser loads the Vite application. React owns the workflow, selected incident, playback state, dialogs and panels. React Three Fiber and Three.js render the city. The browser requests JSON through the Vite /api proxy, normally forwarded to FastAPI on port 8000.

FastAPI exposes the planning endpoints and several older feature routers. The planning service loads the masterplan JSON, runs the conceptual simulator, builds route graphs and records observations. Planning sessions and their review histories are stored in SQLite. The local Ollama service receives model requests only for selected live operations.

The main data path is shown below. Each arrow indicates a request or data dependency.

    Browser: React workflow and 3D scene
        -> Vite /api proxy
        -> FastAPI planning router
             -> scenario builder and route graph
             -> masterplan simulation and drainage solver
             -> SQLite planning session store
             -> investigation worker
                  -> Ollama for live specialist decisions
                  -> fixed rules for labeled demo decisions

    Browser receives session evidence, scene snapshots and review status.

The app can show a bundled preview while connecting. A preview is not proof that the backend is online. The connection indicator reflects a successful masterplan request. The page retries the connection periodically.

### 3.2 Process boundaries

The browser owns rendering and playback. Closing the tab stops visible playback. The scenario is computed by the backend and returned as legs and observations. Polling refreshes session state and investigation progress. The backend does not continuously run a separate human process for every resident.

The planning worker uses a thread pool with one worker. Investigations and local-model blind tests in the planning service can queue behind one another. Model latency depends on the hardware, installed model and context size. A completed session is stored locally. An interrupted worker is not a durable distributed job queue.

The agent-lab router has its own worker and database. The older simulation and LangGraph features use separate storage and execution paths. The presence of an endpoint does not mean the dashboard invokes it.

### 3.3 Technology map

| Layer | Technology | Responsibility |
| --- | --- | --- |
| Interface | React 18, TypeScript, React Router | Navigation, playback controls, evidence and review |
| Rendering | Three.js, React Three Fiber, Drei | 3D geometry, labels, camera controls and route overlays |
| Styling | CSS, Tailwind and PostCSS | Responsive panels, map controls, focus and contrast |
| Build | Vite | Development server, proxy, TypeScript and production bundle |
| Service | Python 3.11 or newer, FastAPI, Uvicorn | HTTP endpoints and application lifecycle |
| Validation | Pydantic and pydantic-settings | Request schemas and environment configuration |
| Simulation | NetworkX and Python numerical routines | Network paths, access constraints and water balance |
| Persistence | SQLite | Planning sessions, audit history and other feature stores |
| Local inference | Ollama HTTP API | Structured specialist decisions and optional model tests |
| Other workflows | LangGraph, scikit-learn, NumPy | Older cyclic planning graph and trained surrogate experiments |
| Verification | pytest, FastAPI TestClient, TypeScript compiler | Backend regression tests and frontend build checks |

## 4. Repository map

| Location | Purpose |
| --- | --- |
| civora/src | Current React application, landing page, planner and archive view |
| civora/src/workspace | Planner workflow, evidence desk, API client and styling |
| civora/src/city | Masterplan types, 3D scene, buildings and movement interpolation |
| civora/src/three | Earlier scene and story components |
| civora/public | Static assets and standalone browser demonstrations |
| backend/app/planning | Current planner sessions, scenario construction, investigation and tests |
| backend/app/sim | Masterplan physics proxy and older simulation utilities |
| backend/app/agent_lab | Separate structured agent workflow and persistent runs |
| backend/app/agents | Earlier LangGraph planning workflow and model adapters |
| backend/app/api | Older city, resident, simulation, masterplan and evaluation endpoints |
| backend/app/living | Separate living-world engine and browser interface |
| backend/app/db | SQLite schema and repository helpers |
| backend/app/discovery | Problem discovery and accessibility methods for older workflows |
| backend/app/ml | Random-forest surrogate training and ranking |
| backend/data | Masterplan, seed data and local databases |
| backend/tests | Automated backend regression tests |
| frontend | Earlier React application with its own package configuration |
| living-city-studio | Standalone Python workbench with its own web UI and engine |
| living-city-agent-os | Standalone CityOS frontend and backend |
| living-city-plan | Product, architecture, research and testing planning documents |
| docs | Guides, planning notes, verification records and this reference |

## 5. Start-to-finish user workflow

### 5.1 Open the city

Open the dashboard after starting the two local services. The page first displays the bundled preview. It requests the masterplan and checks the local model status. If the service is unavailable, the connection notice explains that the simulation controls need the backend. Retry reconnects the page.

On a successful connection, the app creates or restores a planning session. The session ID and playback time are saved in browser local storage. A new session begins at 07:00 with the monsoon scenario. The overview starts playing automatically. City settings can start a new day with dry, light rain, monsoon or extreme-storm conditions.

### 5.2 Observe residents

The map shows named residents, their positions and optional activity labels. The resident directory supports searching by name or occupation. Select a resident to see their role, destination, routine, travel priority and latest recorded encounter. Selecting a resident in the overview does not require stopping the city.

Present an encounter opens a guided journey. Playback follows the selected resident and slows the approach. When the recorded encounter is reached, playback pauses and displays the detection rule and response. Continue the journey resumes the route. Return to live city restores the overview time saved before the guided journey.

The map supports drag to rotate, scroll to zoom and reset view. Map layers include residents, journeys, facilities, reported issues, verified issues and access. Name and activity labels can be switched off. The playback control offers pause, play, speed and time selection.

### 5.3 Review a report

Open a recent report or select a coral incident marker. The report names the affected location, resident and consequence. The map shows the usual route and calculated response route. Use Approach, Encounter and Response to inspect the recorded stages. Replay approach animates the approach where a travel interval exists.

Previous and Next move between incident records. A shared problem can contain observations from multiple residents. The resident selector changes which encounter is displayed. The activity log filters recorded starts, arrivals and encounters by resident or incident.

For a flood report, Run cause survey reruns the drainage model with changed inputs. Compare the baseline with the sensitivity results. The survey can vary rain, local outflow, storage and upstream outflow where connected. It does not directly model inlet blockage or backflow. Field inspection is needed to establish an actual cause.

### 5.4 Verify and investigate

Verify against city data checks that the reported constraint exists in the scenario reference. Verification changes the session status to verified. It does not validate a real street or establish a root cause.

Choose Local AI model or Fixed rules demo. Live mode requires an installed Ollama model. Start the investigation to see specialist findings arrive. Each finding includes an action, summary, evidence IDs, provider and uncertainty. The map focuses on the selected finding and referenced encounter. Previous and Next allow manual review.

If the parent defers the issue, the interface explains that a revision is needed. If a model request fails, the investigation displays the error. A successful investigation creates tested proposal alternatives and records the audit and recommendation.

### 5.5 Compare and decide

Choose a named plan. Current and Proposed switch the map between baseline and simulated intervention. Amber marks planned changes on the current map. Mint marks proposed changes. Blue areas represent modeled water. The legend identifies the overlays.

The panel lists changes with before and after values and units. It also shows estimated capital cost, extra travel, residents cut off, the cost breakdown and residual risk. Cost rates are illustrative. The breakdown excludes recurring staffing, taxes and contingency.

Approve selected plan records the chosen simulated design. A different selection or a negative review requires an explicit override and a written reason. Outcomes supports a preview before approval. Request changes and Reject record the planner decision without applying the design.

### 5.6 Inspect the outcome

After approval, the outcome view compares recalculated baseline and proposed metrics for the selected period. Switch before and after to inspect the map. The decision history records the issue, decision, note and resulting simulation. Approval changes the stored proposal outcome. It does not construct a real project or permanently replace the live city scenario.

## 6. City data and simulation

### 6.1 Input data

The source masterplan is backend/data/behala_masterplan.json. It contains the site bounds, geographic anchor, buildings, nodes, roads, drainage cells, residents and design presets. Coordinates in the scene use a local horizontal x and z plane. Dimensions and route lengths are in meters.

Buildings have footprints, floors, floor height, style and use. Some facilities have opening hours. Road records connect node IDs and specify width, access permissions and a drainage cell where applicable. A cell describes contributing area, storage area, elevation, discharge, infiltration and crossing thresholds.

Residents have a home, role, mobility mode, destination schedule, walking speed and exposure preference. The city contains 16 named synthetic residents. Their labels help explain the map. Their ages and roles are scenario inputs.

The frontend also includes a preview JSON file. It is a fallback for display during connection. The live backend masterplan is the authority for new sessions. The export helper in backend/scripts regenerates the preview.

### 6.2 Weather and water balance

The weather selector maps clear, light rain, monsoon and extreme storm to 0, 28, 88 and 128 mm per hour respectively. These are scenario intensities. They are not live weather observations.

The masterplan engine computes water in drainage cells over a 60-minute storm timeline. The default evaluation point is minute 35. At each step, rainfall and runoff add volume, bounded discharge and infiltration remove available volume, and configured overflow can transfer excess to lower cells. Depth is derived from volume and storage area. The engine records a mass-balance residual.

The basic relationships are

    Rain inflow = rainfall rate × contributing area × runoff coefficient
    New volume = previous volume + inflow − bounded losses ± transfers
    Depth = volume / storage area

The implementation applies unit conversions and display limits. The model has a fixed overflow topology and simplified storage behavior. It does not solve detailed two-dimensional surface hydraulics, pipe backflow or structural engineering. A modeled depth is an estimate under the supplied assumptions.

### 6.3 Access and routes

The engine marks roads as flooded when their modeled depth reaches the applicable pedestrian or vehicle threshold. Manual closure and narrow emergency access can also restrict a road. The illustrative emergency width threshold is 3.2 m. A proposed raised crossing can change the pedestrian threshold at the modeled crossing.

The planner builds a dry graph and a passable graph. NetworkX shortest-path search uses distances between nodes. The passable graph excludes restrictions for the travel mode. Exposure preference adds a water penalty to passable edges. Low, medium and high risk-tolerance settings use factors 4, 1.5 and 0 respectively in the planner route weighting.

For a usual route with a blocked edge, the scheduled resident approaches the first blocked junction and the route is recalculated from there. If no onward path exists, the trip stops. Clinic availability can trigger an alternative destination before departure. The departure times are staggered within each period. Walking speed and a 1.25 friction factor estimate travel time. Ambulance speed in this planner layer is 7 m per second.

These are the planner scenario rules. Other simulator modules use their own routing and timing assumptions. Do not combine metrics from different engines without checking their definitions.

### 6.4 Time and movement

The planner uses morning from 07:00 to 11:00, midday from 11:00 to 16:00, evening from 16:00 to 20:00 and night from 20:00 to 24:00. Each period has scheduled legs. A resident starts the next leg from the previous route endpoint.

The backend calculates legs and observations when a session is created. The frontend interpolates along the path using elapsed simulated time. At a destination the marker remains at the endpoint. The map can animate a simple idle pose. It does not simulate a detailed workplace task.

Normal playback advances roughly 0.25 simulated minutes per second. Slow uses 0.125 and Fast uses 1. Guided follow mode can slow a short approach or response to make it visible. Playback and visual movement depend on the browser being open.

### 6.5 Report generation

An observation records the resident, period, time, location, issue type, facts, usual path, calculated route and impact. The route-based observer records an issue when the usual route encounters a modeled constraint. This is a deterministic detection policy. The observation is not an independent human-written report.

An issue groups observations by stable period, asset and kind. Several residents can encounter the same issue. The reference also includes modeled constraints that no scheduled resident reached. This distinction makes missed coverage measurable.

### 6.6 Physical and behavioral limits

The planner uses fixed period snapshots, not a continuous live weather forecast. A resident may encounter a restriction calculated for the period before visually reaching it. The model uses simplified paths and omits traffic interactions, crowd capacity, detailed accessibility audits and indoor behavior. The same day can repeat with the same scenario. The system needs calibrated drainage, independent observations and professional review before operational use.

## 7. 3D interface and evidence

### 7.1 Scene composition

CityScene combines the architectural environment, resident models, route lines, issue markers and camera controls. ArchBuildings creates buildings and intervention geometry from scenario properties. Three.js supplies meshes and lighting. React Three Fiber manages the scene and frame updates. Drei supplies camera controls and HTML labels.

The camera can focus on a resident, an incident or a set of proposed assets. A selected incident draws the usual route and the calculated route in distinct colors. The map highlights a report location. The selected planning view adds outlines and changes the intervention geometry where supported.

The map legend distinguishes modeled water, reported constraints, routes and proposed changes. Colors should be read with the text labels. The map is a conceptual representation. Its shapes do not constitute construction drawings.

### 7.2 Interface controls

| Control | Behavior |
| --- | --- |
| City life | Starts or resumes the overview and shows recent reports |
| Reports | Lists observed issues and opens individual evidence |
| Investigate | Shows specialist decisions for the selected investigation |
| Compare plans | Switches proposals and baseline or proposed map views |
| Outcomes | Shows the recorded result of an approved simulation |
| Residents | Searches the directory and opens a profile |
| Activity log | Filters recorded starts, arrivals and encounters |
| Blind test | Runs a new synthetic evaluation and displays case results |
| City online | Indicates connection status and can retry |
| Hide details | Hides the side panel to expose more of the map |
| Reset view | Restores the map camera |
| Playback controls | Pause, play, change speed or scrub the clock |

### 7.3 Evidence and accessibility

The interface provides written explanations alongside map colors. Buttons have visible focus styling. The side panel scrolls independently, and the review action area remains visible while comparing a plan. Smaller screens use a bottom panel and horizontally scrollable header.

The evidence desk opens a dialog for activity and blind tests. The activity log shows event times, route lengths, destinations and recorded decision bases. An incident filter links the resident journey to the corresponding report. A case viewer steps through test cases individually.

The interface shows model summaries and evidence references. These are concise decision explanations, not hidden model reasoning. Generated summaries can be wrong. Inspect the cited evidence and model limitations.

## 8. Agent investigation

### 8.1 Roles and inputs

The planner investigation is a bounded sequence of role-specific decisions. It uses the same configured local model for live roles. Separate calls receive scoped evidence and allowed actions. The roles are not independently trained models.

| Role | Input and responsibility | Allowed decision |
| --- | --- | --- |
| Travel specialist | Resident observations and route impacts | Investigate or monitor |
| Street conditions specialist | Street and drainage evidence | Investigate or monitor |
| Accessibility specialist | Impacts on affected residents and services | Investigate or monitor |
| Parent AI | Specialist findings and issue evidence | Prioritize or defer |
| Design specialist | Priority and supported design packages | Select a package |
| Review specialist | Baseline, selected results, cost and limits | Accept or request revision |
| Planning advisor | Audit result and comparison | Recommend or request revision |

For a clinic-hours incident, the street specialist performs a labeled applicability check because there is no street measurement to evaluate. The check does not invoke the model.

### 8.2 Execution sequence

1. The planner verifies an observed issue against the scenario reference.
2. The service records an investigation and submits it to the planning worker.
3. Each specialist receives the issue, observations, action options and evidence IDs.
4. The parent receives the specialist outputs and decides whether to prioritize.
5. If prioritized, the design specialist selects a supported package.
6. The simulator evaluates all three standard packages against the same weather and period.
7. The review specialist compares the selected result with the baseline and cost assumptions.
8. The planning advisor makes a recommendation using the audit result.
9. The service stores the trace and exposes the review state to the interface.
10. The planner approves, requests changes or rejects the proposal.

The local model uses Ollama structured output. The client requests a JSON schema with an action enum and permitted evidence IDs. Pydantic validates the response. Unsupported actions or citations fail validation. Invalid JSON can trigger a shorter retry. A model call can take up to the configured request timeout in the implementation, and the code may retry once.

The fixed-rule mode uses DemoModel and produces explicitly labeled deterministic decisions. It is useful for testing the workflow without inference. Its outputs are not evidence of model reasoning.

### 8.3 Supported design packages

| Name | Typical modeled changes | Main tradeoff |
| --- | --- | --- |
| Tactical relief | Drain capacity, lane clearance and extended clinic hours | Smaller intervention with residual exposure |
| Sponge park and access | Retention storage, drainage, raised crossing, emergency access and 24-hour clinic | Uses space and requires staffing |
| Heavy civil works | Larger drainage works, wider access and 24-hour clinic | Higher capital and land requirements |

The packages are configured in the masterplan and cost definitions. The current planner selects from these packages. It does not invent a new engineered design. A separate agent-lab workflow supports custom combinations of bounded components.

### 8.4 Review rules

The review endpoint accepts approval for an investigation awaiting review. A selection different from the AI choice or a negative audit or recommendation requires an explicit human override and a written reason. The backend recalculates the selected design. A revision or rejection records a decision and leaves the baseline unchanged.

The review specialist is a separate model call using the same local model. It is not independent human validation. A model can request revision even when a fixed-rule demonstration would accept. Review the stated uncertainty and measurements before proceeding.

### 8.5 Cost interpretation

Package estimates use quantity multiplied by an assumed INR unit rate. The cost breakdown names each item, quantity, rate and reason. These are illustrative capital allowances. Recurring staffing, taxes, contingency and local engineering validation are excluded from the planner estimate. A professional quantity survey and procurement review are required for a real budget.

## 9. Evaluation and blind testing

### 9.1 What is measured

The observer score compares reported issue identifiers against the scenario's modeled constraints for periods that have begun. An unvisited constraint counts as missed. This measures coverage of the modeled city and the routes residents actually take. It cannot establish whether an actual city contains the same problems.

The separate blind observer test generates 48 synthetic street cases with random latent depth, width, closure and travel mode. It adds measurement noise, runs the route constraint rule on the observations, and reveals the latent labels after predictions are complete. The browser can inspect each case and its result.

Exact accuracy is the fraction of cases with matching labels, including cases with no issue. A correct nonempty prediction is a true positive. A wrong nonempty prediction is a false positive. A nonempty truth that was not correctly predicted is a miss. A wrong nonempty class therefore contributes both a false positive and a miss. Precision is true positives divided by true positives plus false positives. Recall is true positives divided by true positives plus misses. An undefined denominator produces no score.

### 9.2 Local model blind tests

The model test is a separate operation using newly generated synthetic observations. It records model predictions before revealing labels. The raw and guarded variants are separate runs. The guarded variant can replace a model answer with an explicit constraint rule and records corrections. Compare raw answers and corrected answers within the same guarded run to avoid comparing different random cases.

The model test evaluates a narrow classification task. It does not measure the correctness of a complete urban design, resident realism or real-world generalization. Small samples fluctuate. Report the sample size, raw results, guard corrections and errors alongside any headline score.

### 9.3 Root-cause survey

For a flood issue, the survey reruns the drainage calculation with one input changed at a time. Checks include half rainfall, half local outflow, 1.5 times local outflow, 1.5 times storage and, where mapped, changes to upstream outflow. Each check reports modeled depth and the difference from baseline. Non-flood issues receive a scope note.

Sensitivity is useful for prioritizing inspections. It cannot establish that a real inlet is blocked or that an outlet is backflowing. Those conditions require measurements and field inspection. Multiple simultaneous causes and uncertainty in parameters are not fully modeled.

## 10. API and persistence

### 10.1 Planning session lifecycle

The planning API prefix is /api/v1/planning. Create a session with POST /sessions and a weather value of clear, light_rain, monsoon or extreme_storm. The response includes a session ID, residents, legs, visible observations, issues and the incident catalog. Use GET /sessions/{session_id}?minute=... to retrieve the visible state at a city minute between 0 and 1440.

The browser submits issue_id and minute to POST /sessions/{session_id}/verify. A visible issue must match the scenario truth. POST /sessions/{session_id}/investigate accepts issue_id, minute, mode and an optional revision note. It returns HTTP 202 and a running record. Poll the session to see events and the resulting review, deferred or failed status.

POST /sessions/{session_id}/review accepts investigation_id, decision, an optional design_id, human_override and a note. Decisions are approve, revise or reject. Approval requires an explicit override and a nonempty note when the selection or review differs from the AI recommendation. The minute query parameter controls the returned visible state. A recorded approval contains a simulated outcome. The original scenario remains available.

Other endpoints return the root survey, observer score and blind tests. See Appendix A for the exact paths and handler locations. The interactive OpenAPI description is available at /docs on the backend.

### 10.2 Example requests

The following examples show the request shape. Replace SESSION_ID and ISSUE_ID with values returned by the service. The issue must already be visible at the supplied minute.

~~~http
POST /api/v1/planning/sessions
Content-Type: application/json

{"weather":"monsoon"}
~~~

~~~http
GET /api/v1/planning/sessions/SESSION_ID?minute=720
~~~

~~~http
POST /api/v1/planning/sessions/SESSION_ID/verify
Content-Type: application/json

{"issue_id":"ISSUE_ID","minute":720}
~~~

~~~http
POST /api/v1/planning/sessions/SESSION_ID/investigate
Content-Type: application/json

{"issue_id":"ISSUE_ID","minute":720,"mode":"live","revision":""}
~~~

~~~http
POST /api/v1/planning/sessions/SESSION_ID/review?minute=720
Content-Type: application/json

{"investigation_id":"INVESTIGATION_ID","decision":"approve","note":"Review complete"}
~~~

### 10.3 Storage and lifecycle

Planning sessions are stored as JSON payloads in the sessions table of backend/data/planner_sessions.sqlite3. A process lock protects the read-modify-write operations in this service. Each session retains its scenario, verified issue states, investigations, history and test results. The browser stores the active session and playback position in localStorage under civora-live-city-v2.

SQLite provides local persistence. Browser storage is separate from server storage. Clearing browser data can lose the active session reference while the database still contains the session. Restarting the service can interrupt a running worker. The current implementation does not automatically resume interrupted jobs.

### 10.4 Error handling

An unknown session or invisible issue returns 404. A verification mismatch, duplicate running investigation or invalid review state returns 409. A live investigation requires the configured local model to be installed and available and can return 503. Request validation can return 422. The UI displays connection state and retries the backend connection. Inspect the backend terminal and OpenAPI response when a request fails.

## 11. Local setup and operation

### 11.1 Requirements

Install Python 3.11 or newer and a Node.js version compatible with the checked-in Vite package. Use npm for the checked-in lockfile. Install Ollama only for live model operations. A normal browser with WebGL support is required for the 3D scene. The commands below use PowerShell from the repository root.

### 11.2 Backend

~~~powershell
Set-Location "E:\projects\refract -ai\backend"
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -e ".[dev]"
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
~~~

Keep the terminal running. The service exposes http://127.0.0.1:8000/docs. The package metadata in backend/pyproject.toml is the dependency source for these commands. Optional OSM dependencies are not required for the bundled dashboard.

### 11.3 Frontend

~~~powershell
Set-Location "E:\projects\refract -ai\civora"
npm ci
npm run dev
~~~

Open http://127.0.0.1:5380/dashboard. The Vite configuration proxies /api to the backend. CIVORA_API_URL can override the proxy target. The landing page is at /. The judge entry point redirects to the dashboard in judge mode.

### 11.4 Local model

Start the Ollama service if it is not already running. Install the model named by the backend configuration. The example environment file uses qwen2.5:1.5b, while the settings default is qwen2.5:3b. Match the installed model to the configured value.

~~~powershell
ollama list
ollama pull qwen2.5:1.5b
~~~

Use the backend environment configuration to select the installed model. Restart the backend after changing settings. A larger model may need more memory and time. The fixed-rule demo remains available when live inference is unavailable and is labeled accordingly.

### 11.5 Build and test

~~~powershell
Set-Location "E:\projects\refract -ai\backend"
.\.venv\Scripts\python.exe -m pytest -q
Set-Location "E:\projects\refract -ai\civora"
npm run build
~~~

The build runs TypeScript checking before Vite bundles the application. A bundle-size warning can occur because the 3D renderer is large. A successful build establishes compilation, not a complete interactive acceptance test. Stop each development server with Ctrl+C in its own terminal.

### 11.6 Troubleshooting

If the page says Failed to fetch, verify the backend terminal is running on port 8000 and the Vite proxy points to it. Open /docs directly to distinguish a backend failure from a frontend proxy problem. Check the browser connection indicator after retrying.

If live investigation is unavailable, check Ollama service status and the installed model name. If an investigation is waiting, allow for the single-worker queue and model response time. A failed run can be inspected in its recorded status. Start a new investigation after resolving the cause.

If approval requires an override, inspect the audit and recommendation, acknowledge the override and enter a reason. A revision can also be requested. If the map is blank, check WebGL support and the browser console, then reset the camera or reload.

## 12. Verification and acceptance

### 12.1 Automated checks

The backend tests cover the simulator, resident journeys, planning sessions, agent decisions, evaluation, older APIs and the separate agent lab. Tests use controlled inputs and test clients where appropriate. Inspect backend/tests for individual cases. Run the complete suite after changing shared model or data definitions.

The frontend build checks TypeScript and bundles the application. It does not exercise WebGL, the browser's connection recovery or all user interactions. The standalone applications have their own test instructions and are not covered by the dashboard build.

### 12.2 Manual acceptance walkthrough

1. Start the backend and frontend. Confirm that the city connects and the clock advances.
2. Select a named resident. Follow the route and inspect the explanation of a destination, a restriction or a reroute.
3. Wait for a reported incident or use the timeline to reach the encounter. Check the incident location, resident evidence and measured constraint.
4. Verify the incident. Inspect its root-cause survey and distinguish modeled sensitivity from field evidence.
5. Run a fixed-rule demo or a live investigation. Check the mode label, each specialist's evidence and any deferral or failed run.
6. Compare current and proposed conditions. Read the cost quantities, assumptions and differences in access and depth.
7. Approve an eligible recommendation or request revision. Confirm the recorded outcome and review history.
8. Run the observer blind test. Inspect incorrect cases. If a local model is available, run the raw and guarded model tests and inspect corrections.
9. Stop the backend and check that the UI reports disconnection. Restart it and check reconnection and session recovery.

### 12.3 Evidence for a demonstration

Use a specific incident and show its sequence in the map. Explain which steps came from the route algorithm, which came from an actual model call, and which are fixed-rule outputs. Show a failure or a missed case in the blind test alongside successes. Keep the original scenario and the comparison inputs visible.

## 13. Technical data flow

### 13.1 City input

The masterplan loader reads the bundled city data. Nodes carry local coordinates. Roads reference node IDs and contain access attributes. Drainage cells describe contributing area, storage, infiltration and outflow. Residents reference home and destination nodes and carry travel preferences. Buildings and other map assets supply scene geometry.

Stable identifiers link observations to assets and residents. Scenario issue identifiers are derived from period, asset and constraint type. An identifier can recur across observations of the same issue. Treat local coordinates as meters in the modeled coordinate system.

### 13.2 Server computation

The simulator evaluates rainfall and drainage storage in time steps. Rain contributes runoff to cells. Storage and discharge are bounded by the model inputs and available water. The configured overflow topology transfers a share of overflow between linked cells. Road depth and access flags feed the route graph.

The route observer constructs dry and passable graphs for walking and ambulance travel. It compares a usual route with passable alternatives, applies a water-exposure preference where configured, and records an encounter at the first constraint on the usual route. A journey can stop when no path is available. A report includes the resident, time, asset and observed constraint.

The scene endpoint supplies a simulated city snapshot for a selected period and design. The journeys endpoint supplies route legs for the baseline or a supported design. The browser interpolates movement along these legs. Rendering between endpoints is a visual representation of computed travel.

### 13.3 Client state and requests

React holds the selected resident, incident, workflow step, map layers, clock and comparison selection. The API client communicates with the planning router. Session snapshots carry only observations visible by the selected minute, alongside the route schedule used for playback. The interface polls while work is in progress and updates the relevant panels.

The 3D scene uses local coordinates to position buildings, roads, water and named residents. Camera controls allow zoom and rotation. Focus actions move the view to the selected event. CSS controls the overlay panels and responsive layout. WebGL support and browser performance affect the experience.

### 13.4 Model request and response

The local model adapter sends a role, task, allowed actions and evidence to Ollama. It requests a structured decision with a summary, evidence identifiers and uncertainty. The adapter validates the response against the allowed actions and evidence. Invalid responses can trigger a retry. The stored summary is a concise explanation supplied by the model.

Specialists have distinct prompts and evidence scopes. They share the configured model weights. The system does not expose private chain-of-thought or maintain a separately trained model for each role. Inspect the recorded evidence and action to evaluate a decision.

## 14. Configuration and operating boundaries

The backend settings live in app/config.py and environment examples in backend. Read the settings class for the supported variable names and defaults. Configuration is loaded when the service starts. The frontend proxy is defined in civora/vite.config.ts.

The dashboard uses the bundled masterplan and a local database. The default process is a single development server with a single planning worker. Multiple service processes would need coordinated job and storage design. Static hosting requires a deployed API route and compatible client configuration.

The planning database can contain resident scenario data, model summaries and review notes. Preserve it when retaining evidence. Back up a consistent copy when the service is stopped. Deleting it removes local session history. Browser storage is a separate convenience record.

## 15. Other applications in this repository

### 15.1 Earlier backend and frontend

The frontend directory contains an earlier React interface. The current civora archive view also exposes older workspace features. The backend includes city versioning, simulation runs, event records, problem reports, household and facility summaries, comparison and human approval endpoints. These use their own data and execution paths.

The older LangGraph workflow passes state through supervisor, analyst, equity, planner and critic nodes. A critic can return work to the planner. A human gate records the final decision. SQLite checkpoints support the graph's paused state. This workflow is distinct from the current planning router's specialist sequence.

### 15.2 Agent lab

The agent_lab package provides a separate structured agent workflow with its own run records, event stream, review and evaluation operations. It supports bounded design components and revisions. Its model adapter is also used by the current planner. The lab's persisted runs and the planner's session records are separate.

### 15.3 Living world and Studio

The living package implements a separate world simulation and related endpoints. Living City Studio is an independent Python application in living-city-studio. Its local web interface supports importing native city JSON or supported GeoJSON, running residents and surveyors, comparing bounded options and exporting proof.

From the repository root, run python living-city-studio/server.py and open http://127.0.0.1:8080. The Studio uses a local SQLite ledger. Its learned component is a ridge regression model trained on synthetic water-balance examples. The bundled documentation describes 160 training and 40 held-out examples. Its simulation checks candidate outcomes.

Studio's importer has assumptions about projection, connectivity and missing attributes. It does not ingest arbitrary 3D mesh files. Its proof script and unit tests can be run with python living-city-studio/proof.py --output living-city-studio/examples/demo-proof.json and python -m unittest discover -s living-city-studio/tests -v.

### 15.4 CityOS

The living-city-agent-os directory contains a standalone React frontend and FastAPI backend. Its documented development ports are 5273 and 8321. Its local Ollama endpoint is configured separately. Follow that directory's README and FEATURES_AND_TESTING.md for setup and testing.

### 15.5 Machine learning experiments

The older demo_ml endpoints use the redesign_ranker module. It trains a random-forest surrogate on synthetic simulator examples and evaluates held-out errors. Features describe rainfall and selected design changes. Targets include modeled water depth and disrupted residents. The trained artifact ranks candidates within that workflow. The current dashboard's local language model is a separate mechanism.

## 16. Limits and path to deployment

The synthetic city is useful for testing the mechanics of an investigation. The current planner cannot prove that a real planner overlooked a specific issue. It also cannot guarantee that every resident or possible root cause has been represented.

For a real deployment, obtain a verified network, elevations, drainage connectivity, operating hours and calibrated rainfall and runoff data. Validate modeled trip failures against independent field observations. Review accessibility assumptions with affected residents and transport specialists.

Use measured construction quantities, local rates, land constraints and maintenance costs. Ask qualified engineers to assess proposed interventions. Evaluate against held-out neighborhoods and incident types. Record uncertainty and compare against a conventional planning baseline.

The implementation would need import validation, durable background jobs, multi-user state management, monitoring, backup procedures and an operational deployment design for sustained city-scale use. The existing local prototype provides a starting point for that work.

## 17. Glossary

| Term | Meaning |
| --- | --- |
| Asset | A represented road, drain, facility or other city object. |
| Constraint | A condition that prevents or restricts a modeled trip. |
| Observation | A resident encounter recorded at a simulated time. |
| Incident | One or more reports grouped by period, asset and constraint. |
| Verification | A check against the scenario's modeled constraint. |
| Sensitivity | The change in output when an input is varied. |
| Counterfactual | A simulation of a proposed change under comparable conditions. |
| Precision | Correct positive predictions divided by positive predictions. |
| Recall | Correct positive predictions divided by reference positives. |
| Guard | An explicit rule that can correct a model classification. |
| Surrogate | A learned approximation of a simulator's outputs. |
| Masterplan | The bundled representation of the planned neighborhood. |

## 18. Interface behavior by component

### 18.1 Navigation and connection

App.tsx defines the browser routes. PlannerPage.tsx loads the masterplan and runtime information for PlannerStudio.tsx. The archive route opens Workspace.tsx, which contains the earlier workspace. The landing page has its own scene and navigation components. The judge route opens the planner with judge mode enabled.

PlannerStudio owns the clock, selected resident, selected issue, workflow step, investigation mode, plan and map layer. Changing a step can change the map focus and pause playback. The panel toggle leaves the map visible. The connection control retries the backend. Controls depending on a session remain disabled until a session exists.

### 18.2 Following a resident

The directory selects a resident by ID. Follow this resident starts a guided view of the person's scheduled leg. The interface follows the approach, pauses at a recorded encounter and offers Continue the journey. When a trip finishes, Next trip advances to the next scheduled leg where available. Return to live city restores the saved overview position.

The visible activity is derived from the current leg and time. The log shows the route basis, destination, timing and encountered restriction. These descriptions explain the implemented policy. They do not represent an independently generated stream of human thoughts.

### 18.3 Map layers and selection

CityScene.tsx composes the rendered scene and overlays. ArchBuildings.tsx constructs building and intervention geometry. dailyLife.ts maps the current time to a position and activity. plannerTypes.ts defines planner response types. The map supports selection, camera focus, names and route overlays. Selecting a report connects the marker to the corresponding observation.

The report detail has Approach, Encounter and Response stages. Replay approach plays the recorded interval. A report can have multiple observers. Previous and Next navigate reports in chronological order. Verification must succeed before the investigation action becomes available.

### 18.4 Specialist review

The investigation interface presents decisions in sequence. Play findings in order advances the selected finding. Previous and Next allow manual navigation. Evidence controls expose the observation references and model explanations. Choosing a source can focus the corresponding resident encounter on the map.

Local AI mode is disabled when the configured model is unavailable. Fixed rules mode is a separate execution choice. A running investigation can finish in review, deferred or failed state. A deferred or failed result cannot be approved.

### 18.5 Plan comparison and review

The comparison lists supported proposals and displays the selected plan's description. Current and Proposed switch scene inputs. Changes list asset names, field values and units. Metrics and costs are calculated from the corresponding simulation and package rates.

The review control allows approval of the selected proposal. A different selection or a negative review requires an explicit override and written reason. Request changes records a revision request. The reviewer can provide guidance and start another investigation. Reject records the decision without applying the proposal.

### 18.6 Evidence desk

Activity log filters recorded movement and encounter events. Blind test opens evaluation controls. The rule observer test runs without a model. The raw model and guarded model tests require local inference and report progress. The case viewer displays individual predictions and reference labels after a test completes.

Observer checks on the reports screen show coverage against modeled constraints. Score selected findings evaluates the chosen issue identifiers. The decision history in Outcomes lists recorded reviews and available results.

## 19. Data contracts and implementation details

### 19.1 Session response

The public session includes id, weather, city_id, residents, legs, observations, issues, investigations, history and catalog. It also includes encounter_schedule, next_observation_minute and shared_moment. Observations are filtered by the requested city minute. The schedule provides encounter timing for playback controls.

An issue groups a constraint by period, asset and kind. Observations link an issue to a resident and include time, location, facts and route information. The server marks an issue reported or verified. Verification compares it with the scenario's stored truth.

### 19.2 Investigation records

An investigation contains its ID, issue ID, mode, status, revision guidance and events. Successful results include trace, evidence, selected proposal, proposals, baseline metrics, audit and recommendation. A deferred result can contain only the trace and evidence. Failed records include an error description.

Each decision includes a role, action, summary, evidence IDs and uncertainty. Provider metadata distinguishes local inference, fixed rules and scope checks. The model adapter validates structured outputs against permitted actions and evidence identifiers.

### 19.3 Design comparison

The baseline is design_a. The three package identifiers are opt_b1_tactical, opt_b2_balanced and opt_b3_heavy_grey. The interface displays package names and descriptions. Packages change specific modeled road, drainage, crossing, corridor or clinic properties.

The comparison returns metrics, tradeoffs, cost and per-asset changes. A review outcome contains design_id, slot, before and after metrics, changes, remaining incidents and tradeoffs. These fields allow the planner to inspect which inputs changed and which constraints remain.

### 19.4 Request validation and time

The session clock is measured in minutes after midnight. The normal public session endpoint accepts 0 through 1440. Issue requests validate the same interval. Weather and investigation modes use enumerated values. Revision and review notes are limited to 1000 characters.

The root survey requires a visible issue ID and minute. Scene requests require a period and optionally a design. Journey requests return baseline or supported-design legs. Unknown designs produce a client error.

### 19.5 Configuration reference

| Setting | Default or purpose |
| --- | --- |
| APP_ENV | dev |
| SQLITE_PATH | Older workflow database under backend/data |
| CHECKPOINT_DB | LangGraph checkpoint database under backend/data |
| SEED_DATA_DIR | Backend data directory |
| LLM_PROVIDER | deterministic for the older provider adapter |
| LLM_MODEL | Optional older provider model name |
| LLM_TIMEOUT_SEC | 18 seconds for the older provider setting |
| OLLAMA_BASE_URL | http://localhost:11434 |
| OLLAMA_MODEL | qwen2.5:3b |
| CORS_ORIGINS | Local development origins in settings |
| DEFAULT_SEED | 42 |
| DEFAULT_NUM_AGENTS | 500 for older simulation defaults |
| CIVORA_API_URL | Vite proxy target override |

The planner's local model adapter has its own request handling. The older provider timeout is not the duration limit for every planner request. The planner session database path is defined in planning/api.py.

### 19.6 Tests and their focus

| Test module | Area |
| --- | --- |
| test_planning_studio.py | Planner sessions, evidence and review behavior |
| test_masterplan_v5.py | Masterplan simulation and intervention behavior |
| test_agent_lab.py | Structured agent-lab workflow |
| test_living.py | Living-world behavior |
| test_town.py | Town and resident simulation |
| test_v9_sync_and_ml.py | Synchronization and surrogate experiments |
| test_validation.py | Backend validation and workflow checks |

Tests establish behavior under their fixtures. They do not establish field accuracy or complete browser interaction coverage. Inspect test source for exact assertions and any mocked model calls.

## 20. Stable version 1 additions

Team Studio is a full-screen workspace opened from the dashboard. It shows investigation roles, recorded decisions and evidence, plus resident profiles and a link to follow a person on the map. The model status describes local availability. Individual records identify the decision provider.

Compare plans includes a rainfall sensitivity experiment and mobility-group results. The baseline and selected design are simulated at matched rainfall intensities. The ranges are illustrative and carry no probability. The separate masterplan engine supplies these metrics, which can differ from the dashboard's journey observer.

The field check accepts user-supplied road measurements with rainfall, elapsed storm time and source. It calculates depth error, bias and threshold agreement and saves the result in the session. The application cannot independently verify the measurement source.

## Appendix A. HTTP route inventory

These routes are declared in the main backend. The source location points to the handler definition. The OpenAPI page provides the complete request and response schemas. Separate applications have their own APIs and are not mounted here.

### backend/app/agent_lab/api.py

- GET /api/v1/agent-lab/status — status(), line 104.
- GET /api/v1/agent-lab/runs — list_runs(), line 109.
- POST /api/v1/agent-lab/runs — start(), line 120.
- GET /api/v1/agent-lab/runs/{run_id} — get_run(), line 141.
- GET /api/v1/agent-lab/runs/{run_id}/events — stream_events(), line 146.
- GET /api/v1/agent-lab/runs/{run_id}/scene — scene(), line 168.
- POST /api/v1/agent-lab/runs/{run_id}/review — review(), line 188.
- POST /api/v1/agent-lab/runs/{run_id}/reveal — reveal(), line 204.

### backend/app/api/demo_ml.py

- GET /api/v1/demo/past-incidents — get_past_incidents(), line 23.
- GET /api/v1/ml/status — api_ml_status(), line 73.
- POST /api/v1/ml/train — api_ml_train(), line 78.
- POST /api/v1/ml/rank-redesigns — api_ml_rank(), line 85.

### backend/app/api/judge_events.py

- GET /api/v1/incidents — get_incidents(), line 198.
- POST /api/v1/incidents/inject — inject_fault(), line 204.
- POST /api/v1/incidents/fast-forward — fast_forward_days(), line 380.
- GET /api/v1/planner/memory — get_planner_memory(), line 462.
- POST /api/v1/planner/record-lesson — record_lesson(), line 474.
- POST /api/v1/planner/advise — advise_city_design(), line 489.

### backend/app/api/masterplan.py

- GET /api/v1/masterplan — get_masterplan(), line 90.
- POST /api/v1/masterplan/simulate — post_simulate(), line 95.
- POST /api/v1/masterplan/compare — post_compare(), line 110.
- POST /api/v1/masterplan/resident-voice — post_resident_voice(), line 121.
- POST /api/v1/masterplan/investigate — post_investigate(), line 136.
- POST /api/v1/masterplan/approve — post_approve(), line 185.

### backend/app/api/resident_life.py

- GET /api/v1/life/log — get_life_log(), line 161.
- DELETE /api/v1/life/reset — reset_life_log(), line 167.
- POST /api/v1/life/decide-one — post_decide_one(), line 173.
- POST /api/v1/life/simulate-day — post_simulate_day(), line 205.
- POST /api/v1/life/think-all — post_think_all(), line 248.
- POST /api/v1/life/seed-story — post_seed_story(), line 399.
- POST /api/v1/reports/snapshot — post_snapshot(), line 445.
- GET /api/v1/reports/snapshots — get_snapshots(), line 454.
- DELETE /api/v1/reports/snapshots — delete_snapshots(), line 460.
- GET /api/v1/reports/export/csv — export_events_csv(), line 466.
- GET /api/v1/reports/export/json — export_forensic_json(), line 491.
- GET /api/v1/reports/export/html — export_printable_html(), line 508.

### backend/app/api/residents.py

- POST /api/v1/residents/think — resident_think(), line 72.
- POST /api/v1/residents/interact — resident_interact(), line 105.

### backend/app/api/routes.py

- GET /api/v1/health — health(), line 48.
- GET /api/v1/city — get_city(), line 55.
- GET /api/v1/roles — get_roles(), line 67.
- POST /api/v1/versions — create_version(), line 74.
- POST /api/v1/versions/{version_id}/simulate — simulate(), line 95.
- GET /api/v1/runs/{run_id}/frames — get_frames(), line 167.
- GET /api/v1/runs/{run_id}/heatmap — get_heatmap(), line 178.
- GET /api/v1/runs/{run_id}/problems — get_problems(), line 187.
- GET /api/v1/runs/{run_id}/events — get_events(), line 195.
- POST /api/v1/runs/{run_id}/investigate — investigate(), line 206.
- POST /api/v1/approvals — approve(), line 245.
- GET /api/v1/compare — compare(), line 310.
- GET /api/v1/audit — get_audit(), line 344.
- GET /api/v1/runs/{run_id}/households — get_households(), line 349.
- GET /api/v1/runs/{run_id}/facilities — get_facilities(), line 360.
- GET /api/v1/runs/{run_id}/bottlenecks — get_bottlenecks(), line 368.
- GET /api/v1/runs/{run_id}/utility-report — get_utility_report(), line 384.

### backend/app/living/api.py

- GET /living — page(), line 29.
- GET /living/status — status(), line 32.
- POST /living/behala — behala(), line 37.
- POST /living/load — load(), line 45.
- POST /living/step — step(), line 53.
- POST /living/block — block(), line 56.
- POST /living/disrupt — disrupt(), line 59.
- POST /living/compare — compare(), line 62.
- POST /living/benchmark — benchmark(), line 65.
- POST /living/diagnose — diagnose(), line 68.
- POST /living/ask — ask(), line 71.

### backend/app/main.py

- GET /favicon.ico — favicon(), line 61.

### backend/app/planning/api.py

- POST /api/v1/planning/sessions — deploy(), line 88.
- GET /api/v1/planning/sessions/{session_id} — session(), line 101.
- POST /api/v1/planning/sessions/{session_id}/verify — verify(), line 120.
- POST /api/v1/planning/sessions/{session_id}/investigate — start_investigation(), line 136.
- POST /api/v1/planning/sessions/{session_id}/review — review(), line 176.
- POST /api/v1/planning/sessions/{session_id}/score — score(), line 207.
- GET /api/v1/planning/sessions/{session_id}/observer-score — observer_score(), line 212.
- GET /api/v1/planning/sessions/{session_id}/root-survey — survey(), line 229.
- POST /api/v1/planning/sessions/{session_id}/blind-test — run_blind_test(), line 236.
- GET /api/v1/planning/sessions/{session_id}/blind-test — last_blind_test(), line 244.
- GET /api/v1/planning/sessions/{session_id}/model-blind-test — model_blind_status(), line 250.
- POST /api/v1/planning/sessions/{session_id}/model-blind-test — model_blind_test(), line 256.
- GET /api/v1/planning/sessions/{session_id}/scene — scene(), line 313.
- GET /api/v1/planning/sessions/{session_id}/journeys — journeys(), line 322.
- GET /api/v1/planning/sessions/{session_id}/stress-test — run_stress_test(), line 332.
- POST /api/v1/planning/sessions/{session_id}/field-check — run_field_check(), line 352.
- GET /api/v1/planning/sessions/{session_id}/field-check — last_field_check(), line 365.


## Appendix B. Source file inventory

The following inventory lists application source and test files. Generated bundles, dependency directories, local databases and environment files are excluded.

### Current browser application

- civora/src/App.tsx
- civora/src/city/ArchBuildings.tsx
- civora/src/city/CityScene.tsx
- civora/src/city/dailyLife.ts
- civora/src/city/plannerTypes.ts
- civora/src/city/preview.json
- civora/src/city/textures.ts
- civora/src/city/types.ts
- civora/src/dashboard/Dashboard.tsx
- civora/src/index.css
- civora/src/landing/CtaButton.tsx
- civora/src/landing/GiantTitle.tsx
- civora/src/landing/LandingPage.tsx
- civora/src/landing/Panel.tsx
- civora/src/landing/Scenes.tsx
- civora/src/landing/useSmoothScroll.ts
- civora/src/landing/Wordmark.tsx
- civora/src/main.tsx
- civora/src/shared/math.ts
- civora/src/shared/pointer.ts
- civora/src/shared/story.ts
- civora/src/shared/useAmbientSound.ts
- civora/src/sim/data.ts
- civora/src/sim/store.ts
- civora/src/sim/types.ts
- civora/src/three/Ambient.tsx
- civora/src/three/CameraRig.tsx
- civora/src/three/City.tsx
- civora/src/three/cityData.ts
- civora/src/three/Clouds.tsx
- civora/src/three/geometry.ts
- civora/src/three/Humans.tsx
- civora/src/three/Label.tsx
- civora/src/three/LiveScene.tsx
- civora/src/three/palette.ts
- civora/src/three/ParentAI.tsx
- civora/src/three/poses.ts
- civora/src/three/Stage.tsx
- civora/src/three/StoryScene.tsx
- civora/src/three/WorldState.tsx
- civora/src/workspace/api.ts
- civora/src/workspace/assurance.css
- civora/src/workspace/AssurancePanel.tsx
- civora/src/workspace/EvidenceGraph.tsx
- civora/src/workspace/FindingEvidence.tsx
- civora/src/workspace/GuidedStory.tsx
- civora/src/workspace/judge.css
- civora/src/workspace/JudgeMode.tsx
- civora/src/workspace/mapStudio.css
- civora/src/workspace/planner.css
- civora/src/workspace/PlannerPage.tsx
- civora/src/workspace/PlannerStudio.tsx
- civora/src/workspace/RecordFields.tsx
- civora/src/workspace/reviewTools.css
- civora/src/workspace/ReviewTools.tsx
- civora/src/workspace/teamStudio.css
- civora/src/workspace/TeamStudio.tsx
- civora/src/workspace/workspace.css
- civora/src/workspace/Workspace.tsx

### Main backend

- backend/app/__init__.py
- backend/app/agent_lab/__init__.py
- backend/app/agent_lab/api.py
- backend/app/agent_lab/workflow.py
- backend/app/agents/__init__.py
- backend/app/agents/fallback_rules.py
- backend/app/agents/graph.py
- backend/app/agents/llm_provider.py
- backend/app/agents/masterplan_agents.py
- backend/app/agents/nodes.py
- backend/app/agents/tools.py
- backend/app/api/__init__.py
- backend/app/api/demo_ml.py
- backend/app/api/judge_events.py
- backend/app/api/masterplan.py
- backend/app/api/resident_life.py
- backend/app/api/residents.py
- backend/app/api/routes.py
- backend/app/config.py
- backend/app/db/__init__.py
- backend/app/db/database.py
- backend/app/db/repo.py
- backend/app/discovery/__init__.py
- backend/app/discovery/comparator.py
- backend/app/discovery/detector.py
- backend/app/discovery/e2sfca.py
- backend/app/living/__init__.py
- backend/app/living/api.py
- backend/app/living/engine.py
- backend/app/living/replay.py
- backend/app/living/town.py
- backend/app/main.py
- backend/app/ml/__init__.py
- backend/app/ml/redesign_ranker.py
- backend/app/planning/__init__.py
- backend/app/planning/api.py
- backend/app/planning/assurance.py
- backend/app/planning/evaluation.py
- backend/app/planning/investigation.py
- backend/app/planning/scenario.py
- backend/app/schemas/__init__.py
- backend/app/schemas/contract.py
- backend/app/sim/__init__.py
- backend/app/sim/conditions.py
- backend/app/sim/graph.py
- backend/app/sim/masterplan_engine.py
- backend/app/sim/population.py
- backend/app/sim/queues.py
- backend/app/sim/routing.py
- backend/app/sim/runner.py

### Backend tests

- backend/tests/test_agent_lab.py
- backend/tests/test_living.py
- backend/tests/test_masterplan_v5.py
- backend/tests/test_planning_studio.py
- backend/tests/test_town.py
- backend/tests/test_v9_sync_and_ml.py
- backend/tests/test_validation.py

### Earlier browser application

- frontend/src/agentLab/AgentLab.tsx
- frontend/src/agentLab/lab.css
- frontend/src/agentLab/LabCity.tsx
- frontend/src/api/client.ts
- frontend/src/App.tsx
- frontend/src/components/AgentInspector.tsx
- frontend/src/components/AuditModal.tsx
- frontend/src/components/CityMap3D.tsx
- frontend/src/components/RightPanel.tsx
- frontend/src/components/TimelinePlayer.tsx
- frontend/src/components/TopBar.tsx
- frontend/src/crash/AgentAuditRail.tsx
- frontend/src/crash/AgentAvatarSvg.tsx
- frontend/src/crash/ArchBuildings.tsx
- frontend/src/crash/BeforeAfterView.tsx
- frontend/src/crash/CivicNervousSystem.tsx
- frontend/src/crash/CrashTestApp.tsx
- frontend/src/crash/DemoModePanel.tsx
- frontend/src/crash/InvestigationView.tsx
- frontend/src/crash/LifeFeedDrawer.tsx
- frontend/src/crash/LivingResidents.tsx
- frontend/src/crash/MasterplanScene.tsx
- frontend/src/crash/OsmContextDrawer.tsx
- frontend/src/crash/ProofTable.tsx
- frontend/src/crash/ReportsDrawer.tsx
- frontend/src/crash/ResidentsDrawer.tsx
- frontend/src/crash/textures.ts
- frontend/src/crash/types.ts
- frontend/src/crash/WeatherAndWater.tsx
- frontend/src/index.css
- frontend/src/LegacyApp.tsx
- frontend/src/main.tsx
- frontend/src/store/useCityStore.ts
- frontend/src/types/contract.ts
- frontend/src/vite-env.d.ts

### Standalone Studio

- living-city-studio/adapters.py
- living-city-studio/engine.py
- living-city-studio/planner.py
- living-city-studio/proof.py
- living-city-studio/server.py
- living-city-studio/tests/test_studio.py
- living-city-studio/web/app.js
- living-city-studio/web/index.html
- living-city-studio/web/style.css

### Standalone CityOS

- living-city-agent-os/backend/cityos/__init__.py
- living-city-agent-os/backend/cityos/api.py
- living-city-agent-os/backend/cityos/model.py
- living-city-agent-os/backend/cityos/store.py
- living-city-agent-os/backend/cityos/workflow.py
- living-city-agent-os/backend/cityos/world.py
- living-city-agent-os/backend/reports/live-check-prior.json
- living-city-agent-os/backend/reports/live-check.json
- living-city-agent-os/backend/scripts/live_check.py
- living-city-agent-os/backend/tests/test_world.py
- living-city-agent-os/frontend/package-lock.json
- living-city-agent-os/frontend/package.json
- living-city-agent-os/frontend/src/App.tsx
- living-city-agent-os/frontend/src/CityScene.tsx
- living-city-agent-os/frontend/src/main.tsx
- living-city-agent-os/frontend/src/style.css
- living-city-agent-os/frontend/src/types.ts
- living-city-agent-os/frontend/tsconfig.json
- living-city-agent-os/frontend/vite.config.ts


## Appendix C. Core implementation reference

Signatures and descriptions below are extracted from the current Python source. Line numbers refer to the checked-in file at generation time.

### backend/app/planning/scenario.py

- stable_id(*parts: object) — line 17.
- road_graph(city: dict, roads: list[dict], vehicle: bool, live: bool) — line 21.
- shortest(graph: nx.Graph, start: str, end: str) — line 38.
- preferred_graph(graph: nx.Graph, resident: dict) — line 45.
  Apply a transparent wet-road penalty after physical constraints are removed.
- constraint(road: dict, vehicle: bool) — line 57.
- issue_key(slot: str, asset: str, kind: str) — line 67.
- build_scenario(weather: str, design_id: str='design_a') — line 71.
- collect_issues(scenario: dict, minute: float) — line 185.
- score_findings(scenario: dict, findings: list[str], slot: str | None=None) — line 197.

### backend/app/planning/evaluation.py

- root_survey(weather: str, slot: str, issue: dict) — line 12.
  Perturb one modeled input at a time. Results are sensitivity, not field causation.
- blind_trial(count: int=48) — line 57.
  Generate latent conditions, corrupt observations, freeze predictions, then score.
- score_trial(cases: list[dict], scope: str) — line 84.

### backend/app/planning/assurance.py

- groups(residents) — line 5.
- stress_test(weather, slot, design) — line 17.
- field_check(samples) — line 34.

### backend/app/planning/investigation.py

- changes(before: dict, after: dict) — line 8.
- describe_plan(sim: dict) — line 36.
- investigate(session: dict, issue: dict, mode: str, emit, revision: str='') — line 50.
- apply_proposal(weather: str, slot: str, design: str) — line 108.
  Recalculate the approved conceptual design from the same inputs.

### backend/app/planning/api.py

- create(record: dict) — line 29.
- read(session_id: str) — line 36.
- update(session_id: str, fn) — line 46.
- public(record: dict, minute: float) — line 57.
- Class CreateRequest — line 83.
- deploy(req: CreateRequest) — line 88.
- session(session_id: str, minute: float=420) — line 101.
- Class IssueRequest — line 107.
- visible_issue(record: dict, req: IssueRequest) — line 112.
- verify(session_id: str, req: IssueRequest) — line 120.
- Class InvestigateRequest — line 130.
- start_investigation(session_id: str, req: InvestigateRequest) — line 136.
- Class ReviewRequest — line 167.
- review(session_id: str, req: ReviewRequest, minute: float=1440) — line 176.
- Class ScoreRequest — line 201.
- score(session_id: str, req: ScoreRequest) — line 207.
- observer_score(session_id: str, minute: float=1440) — line 212.
  Evaluate the scheduled rule observer against all modeled constraints.
- survey(session_id: str, issue_id: str, minute: float=1440) — line 229.
- run_blind_test(session_id: str) — line 236.
- last_blind_test(session_id: str) — line 244.
- model_blind_status(session_id: str, guarded: bool=False) — line 250.
- model_blind_test(session_id: str, guarded: bool=False) — line 256.
- scene(session_id: str, slot: Literal['morning', 'midday', 'evening', 'night'], design: str='design_a') — line 313.
- journeys(session_id: str, design: str='design_a') — line 322.
- run_stress_test(session_id: str, slot: Literal['morning', 'midday', 'evening', 'night'], design: str) — line 332.
- Class DepthSample — line 339.
- Class FieldCheckRequest — line 346.
- run_field_check(session_id: str, req: FieldCheckRequest) — line 352.
- last_field_check(session_id: str) — line 365.

### backend/app/sim/masterplan_engine.py

- load_masterplan() — line 52.
- _clinic_is_open(clinic_hours: str, hour: float) — line 56.
- _merge_patch(preset: dict[str, Any], intervention_patch: dict[str, Any] | None) — line 65.
- _effective_drain_cells(mp: dict[str, Any], cfg: dict[str, Any]) — line 102.
- _effective_roads(mp: dict[str, Any], cfg: dict[str, Any]) — line 113.
- compute_drainage_timeline(drain_cells: dict[str, dict[str, Any]], rain_mm_hr: float, duration_min: int=60, eval_minute: int=35) — line 128.
  Conserved conceptual mass-balance with upstream->downstream overland spill.
- _dist_m(a: dict[str, Any], b: dict[str, Any]) — line 222.
- _evaluate_disruption_counts_for_depths(mp: dict[str, Any], roads: list[dict[str, Any]], drain_cells_base: dict[str, dict[str, Any]], cell_depths: dict[str, float], clinic_open: bool, boardwalk_enabled: bool, blocked_set: set[str], slot_key: str) — line 226.
- simulate_masterplan(design_id: str='design_a', weather: str='monsoon', time_of_day: str='morning', blocked_road_ids: list[str] | None=None, rain_duration_min: int=35, intervention_patch: dict[str, Any] | None=None, rain_override_mm_hr: float | None=None) — line 278.
- stress_test_dual_storm(design_id: str='opt_b2_balanced', time_of_day: str='morning', blocked_road_ids: list[str] | None=None, intervention_patch: dict[str, Any] | None=None) — line 612.
  Run BOTH 88 mm/hr Monsoon AND 128 mm/hr Extreme Storm for honest residual-risk checks.
- compare_designs(weather: str='monsoon', time_of_day: str='morning', blocked_road_ids: list[str] | None=None, target_design_id: str='opt_b2_balanced') — line 635.

### backend/app/agent_lab/workflow.py

- cost_breakdown(key: str) — line 52.
- runtime_status() — line 60.
- Class Decision — line 74.
- custom_patch(components: list[str]) — line 90.
- custom_cost(components: list[str]) — line 108.
- Class LocalModel — line 115.
- Class DemoModel — line 154.
- observations(sim: dict) — line 176.
- scoped(role: str, evidence: dict) — line 190.
- run_workflow(request: dict, emit, model=None, memory=None, revision=None) — line 200.

### Bundled masterplan fields

Counts describe the bundled file. Field names come from the first record in each list.

- masterplan_id — str.
- title — str.
- subtitle — str.
- geo_anchor — lon, lat, city.
- site_bounds — min_x, max_x, min_z, max_z.
- provenance_note — str.
- buildings (18 records) — id, name, kind, x, z, w, d, floors, floor_h, color, accent, occupancy, style.
- plaza — id, name, x, z, w, d.
- nodes (17 records) — id, x, z, label.
- roads (26 records) — id, from, to, name, width_m, kind, ped_allowed, amb_allowed.
- drain_cells (4 records) — id, name, x, z, area_m2, runoff_coeff, elevation_m, storage_area_m2, outflow_m3_per_min, infiltration_mm_hr, ped_threshold_m, veh_threshold_m, radius_m.
- residents (16 records) — id, name, age, role, household, house_no, building_id, job, lifestyle, decision_priority, risk_tolerance, daily_routine, report_threshold, thinking_profile, home_node, dest_morning, dest_midday, dest_evening, dest_night, walk_speed_mps, mobility, color, coat, height.
- design_presets — design_a, opt_b1_tactical, opt_b2_balanced, opt_b3_heavy_grey.
