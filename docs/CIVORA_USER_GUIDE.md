# Civora User Guide

## What is Civora?

Civora is a city-planning simulation workspace. It lets you explore how a proposed neighborhood responds to rain and road disruption, follow the evidence used by AI specialists, and compare possible improvements.

The current city is a conceptual masterplan for Behala, Kolkata. The model helps investigate simulated conditions. Results need engineering review before any real project decision.

## Start the workspace

From the repository root, start the API in one PowerShell window.

```powershell
Set-Location backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8322
```

Start the frontend in another window.

```powershell
Set-Location civora
$env:CIVORA_API_URL = "http://127.0.0.1:8322"
& .\node_modules\.bin\vite.cmd --host 127.0.0.1 --port 5380
```

Open http://127.0.0.1:5380/ for the landing page and choose **Enter workspace**. You can also open http://127.0.0.1:5380/dashboard directly.

Live decisions require Ollama and the model named by `OLLAMA_MODEL` in the backend configuration. The repository configuration used for verification selected `qwen2.5:1.5b`. Check that the local Ollama service is running and the model is installed. The workspace shows the configured model when it is available. **Deterministic demo** is an explicit alternative for testing the interface without inference.

## The complete journey

1. Explore the city and select a resident or infrastructure location.
2. Inspect the resident’s destination, route status and extra travel time.
3. Run an investigation for the chosen weather, time, decision engine and budget.
4. Follow the live agent events and inspect cited records.
5. Open the consequence graph to trace a recorded incident to its location, resident and citing decisions.
6. Compare tested designs in Engineering Studio.
7. Review the independent audit, numerical budget check and remaining risks.
8. Approve an eligible design or request a revision.
9. Run a blind road-closure challenge and reveal its stored ground truth.
10. Export the run as JSON for inspection.

## Living City

Drag the scene to orbit and scroll to zoom. Select a building, road, water area or person. The resident cards below the scene also focus the camera on a person. **Reset view** returns to the city overview.

The storm slider displays recorded water snapshots. The road and resident statuses describe the evaluation snapshot, even when the water slider is at an earlier minute. **Preview routes** illustrates the computed paths with moving characters. It is a visual route preview and does not represent a recorded position at each minute.

## Citizen Experience

Open **Citizen Experience** to inspect the same shared city and resident roster. Each card shows a person’s role and journey status. Choose a card to see the starting point, destination, travel time and extra delay.

- **At home** means the simulated schedule does not require a trip.
- **On route** means the route is available.
- **Taking a detour** means the computed route differs from the normal route.
- **Route unavailable** means the simulator could not find an available route.

A resident decision appears when that resident has a recorded decision in the current run. The workflow asks a representative subset of residents to report, so every displayed person does not receive a model call.

## Urban Forensics

Choose weather, time, budget and decision engine, then select **Run investigation**. Live runs can take several minutes on a CPU. The activity stream records steps as they happen. A failed run displays its error.

Select an agent card to read its decision and uncertainty. Select a citation to inspect the underlying record. Open decision metadata for provider and timing details. The Parent AI receives specialist outputs and chooses a priority. The design specialist chooses a tested package or supported components.

## Urban Consequence Graph

Choose an incident to see its linked drain, resident and citing decisions when those records are available. Select a card to inspect the record or locate it in the city. Links represent recorded associations and citations. An agent inference remains an inference until independently validated.

## Engineering Studio

Inspect each tested alternative. The comparison shows baseline and proposed measurements from matched simulation conditions. **View proposed city** opens the selected design in the scene.

The cost breakdown lists quantities, assumed unit rates and reasons. Costs are illustrative capital allowances in INR. Recurring staffing, tax and contingency are excluded.

The independent auditor’s narrative and the deterministic budget check are separate. The check compares the selected estimate with the entered budget. Approval requires the agent-selected design, an accepting audit, a recommending planner and a passing budget check. If a gate fails, request a revision and run the revision after recording a note.

## Blind City Challenge

Open **Blind Challenge** and start a challenge run. The server injects a road closure and stores its identity. A dedicated predictor chooses a road from observed conditions and the result is locked before reveal. The predictor does not receive the hidden label.

After the run completes, reveal the ground truth. The score reports whether the prediction matched and whether any decision cited the injected road. These measures do not establish root-cause accuracy. A missing road citation produces no prediction to compare.

## Evidence export

Use **Export** in the header or **Export evidence** at the bottom of a run. The JSON includes recorded events, decisions, evidence, measurements and review status. Challenge ground truth appears in the exported score after reveal.

## Reading the measurements

- **Peak water** is the largest modeled depth at the evaluation point, in meters.
- **Trip delay** is the sum of extra modeled travel minutes across residents.
- **Incidents** count recorded simulation incidents.
- **Residents cut off** counts residents with no available route.
- **Model calls** count recorded Ollama decisions.
- **Observed** describes a simulation record. **Inference** describes an agent’s interpretation.
- **Awaiting review** means the run is ready for a human decision. **Revision requested** records the review decision.

## Limitations

The drainage calculation and route network are conceptual. The simulation has not been validated for real-world engineering use. Water snapshots and route previews have different time semantics. Model outputs can be incomplete, inconsistent or mistaken. The budget check only verifies arithmetic against assumed costs. Blind challenges currently cover one injected road closure and a limited prediction method.

## Troubleshooting

- **Model offline** means the configured Ollama service or model is unavailable. Check the backend configuration and start the local service. Choose deterministic demo only when you intend to use fixed rules.
- If the city does not load, check the FastAPI window and the frontend’s `CIVORA_API_URL`.
- If streaming reconnects, leave the page open or reload. Persisted events replay from the run record.
- If approval is disabled, inspect the audit, planner recommendation and budget check.
- If 3D rendering is unavailable, try a browser with WebGL support. The resident cards and evidence views remain available.
