# Using the Planning Studio

Open the dashboard at `/dashboard`. The judge entry at `/judge` opens the same simulation with a shortcut to a shared issue.

1. **City life** — the Behala scenario starts automatically. Select a resident on the map to inspect their routine and current destination while the city continues running.
2. **Resident reports** — select a live report or use **Present an encounter** for a guided journey. Play, pause or change speed. Select an issue to see its location, affected people, detection rule and route overlays.
3. **Investigate** — choose the local model or explicitly labelled fixed rules. Inspect the specialists’ recorded findings and their supporting evidence.
4. **Compare plans** — select an alternative and switch between current and proposed conditions. Review changed assets, estimated costs and travel impacts. Approve, request changes or reject the recommended plan.
5. **Outcomes** — after approval, inspect recalculated results and the recorded decision. Approval affects the simulated design only.

## Reading the map

The city starts in a live overview. Residents follow their scheduled trips and the scenario repeats each day. **Present an encounter** opens an optional guided journey. The camera follows a resident and playback slows short trips so the approach remains visible. At a reported problem it pauses and explains the cause and calculated response. Select **Continue the journey** to watch the response. At the destination, **Wait until next trip** skips stationary time while keeping the resident in place. **Return to live city** restores the overview clock.

Use **Residents → Follow this resident** to choose someone else. Normal, Slow and Fast control the playback pace. The guided explanations describe the route calculation and configured priorities. They do not expose private thoughts or imply that residents run a language model.

After an investigation starts, specialist findings play in order on the map. Pause or use Previous and Next to read a finding at your own pace. Each finding includes the model's decision summary, evidence and uncertainty.

Use **Residents** to search the directory. Select a nameplate or a person to open their profile. The profile shows the scheduled activity, destination, configured priority, exposure preference and any recorded encounter.

In **Discover**, select a report. The coral route shows the usual path and the mint route shows the calculated passable path. Use **Approach**, **Encounter** and **Response** to inspect the recorded times, or **Replay approach** to animate the journey. Some reports occur at departure, so their approach has no travel time.

In **Investigate**, move through findings with **Next finding**. The map highlights the referenced encounter and route. Select an evidence chip to focus a particular report. Findings are model-generated summaries when the local model is selected. The interface identifies fixed-rule output and applicability checks separately.

In **Compare plans**, select an intervention and switch between **Current city** and **Proposed city**. Amber marks planned changes on the current map and mint marks changes in the proposed simulation. The cost breakdown uses illustrative rates.

## How decisions are produced

The city, residents and schedules are synthetic. A road encounter follows the usual route to the first blocked junction, then calculates a passable route from there. Clinic hours are checked before departure. The route solver weights passable roads by distance and water exposure. Low, medium and high exposure sensitivity use different penalties. These are simulation assumptions, not personal language-model conversations. Reporting thresholds are displayed as configured profile information and are not all enforced by the route solver.

Specialist summaries come from Ollama when **Local AI model** is selected. Clinic-hours reports have no street measurements, so the street specialist uses an explicitly labelled applicability check. Model summaries can contain errors. Inspect the linked evidence before approving a plan. Fixed rules provide a labelled offline demonstration.

The current city adapter reads `backend/data/behala_masterplan.json`. Supporting another city requires a compatible network of nodes and roads, buildings, drainage cells, residents and destination schedules, plus calibrated simulation parameters. General-purpose 3D import and validation remain future work.

The discovery check scores the scheduled rule-based observer against modeled constraints, including those no resident visited. The optional candidate exercise scores a manually selected set of findings. Neither is reinforcement learning.

## Evidence desk

- **Activity log** shows recorded journey starts, arrivals and encounters up to the city clock. Filter by resident or incident and open an incident from its log entry.
- **Reports** opens individual incidents. Previous and Next move between them. **Run cause survey** reruns the drainage model with one input changed at a time. These sensitivity checks suggest what to inspect on site. Blocked inlets and backflow require field investigation and are not directly modeled.
- **Blind test** offers a 48-case route-observer test, a six-case local-model test and a six-case model test with rule checks. Each run generates new synthetic surveys. Reference labels are withheld from the model. The checked test reports raw model matches and corrections. Small samples do not establish real-world accuracy.
- **Compare plans** lists asset changes and units, estimated costs and remaining risk. Mint overlays indicate proposed changes, amber indicates planned changes on the current map and blue indicates modeled water. The approval controls remain visible in the review panel. Approval requires the audit and recommendation to accept the selected recommendation. If either requests revision, the panel explains why and offers a revision path.

## Scope

The default scenario uses 16 synthetic residents, four scheduled periods and a simplified road and drainage model. Facility capacity and detailed indoor jobs are not simulated in this workspace. A verification confirms a constraint within the model. Field surveys are needed to validate real conditions.

The workspace supports the supplied masterplan. General 3D file import and arbitrary city conversion are not implemented. Proposal costs use illustrative rates and exclude recurring staffing, taxes and contingency. Local model inference requires a running Ollama instance with the configured model installed.

## Run locally

From the project root, start the backend in one PowerShell window.

```powershell
Set-Location "E:\projects\refract -ai\backend"
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Start the frontend in another window.

```powershell
Set-Location "E:\projects\refract -ai\civora"
node .\node_modules\vite\bin\vite.js --host 127.0.0.1 --port 5380
```

Open `http://127.0.0.1:5380/dashboard` or `http://127.0.0.1:5380/judge`. Stop each server with Ctrl+C.
