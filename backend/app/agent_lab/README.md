# Living City Agent Studio

The React studio is the default view at http://127.0.0.1:5173. It connects to the FastAPI service at http://127.0.0.1:8000/api/v1. The original city views remain available through Other city views.

## Run locally

From the repository root, start the backend in one PowerShell terminal.

    Set-Location backend
    .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000

Start the frontend in another terminal.

    Set-Location frontend
    npm install
    npm run dev

For live inference, install Ollama, start its service and pull the configured model.

    ollama pull qwen2.5:3b

The backend reads OLLAMA_BASE_URL and OLLAMA_MODEL from its environment or backend/.env. Defaults are http://localhost:11434 and qwen2.5:3b. Restart the backend after changing them. Refresh runtime in the studio to check availability. Live runs stop if inference fails. Select Deterministic demo to exercise the workflow without a model. Demo decisions are labeled and count as zero model calls.

## Workflow

1. Choose weather, time and an optional blind road closure. The simulator computes conceptual water depths and network routes for the bundled Behala masterplan.
2. Representative affected residents decide whether to report, monitor or defer using their own profile and observed incident. The simulation supplies movement and physical conditions.
3. Mobility, environmental and equity specialists select an inspection tool, receive its scoped observations and issue a decision. The parent prioritizes an issue.
4. Engineering selects a design package or composes a custom package from supported interventions. The simulator tests all standard packages and any custom selection under matched conditions and an extreme storm.
5. A separate auditor evaluates measured results. The planner recommends or requests revision. Human approval requires both audit and planner support. A revision run carries the review note and preserves the scenario.
6. The evidence ledger exports decisions, observations, measurements, cost assumptions and review records. A blind challenge reveals the injected road after the run and scores whether any agent cited it.

Approved non-challenge runs supply role-specific historical context for matching future scenarios and decision modes. This context is labeled unverified. Agents share a model runtime and use separate prompts and scoped inputs. Model calls execute sequentially to suit a single local model.

## Scope and evidence

The model selects actions and may assemble supported components. It does not create arbitrary geometry or train model weights. Physical effects come from the existing conceptual simulator. The 3D scene visualizes the bundled masterplan and computed paths. The resident markers illustrate those paths. Costs are illustrative INR allowances and exclude recurring staffing, taxes and contingency. No calibrated engineering accuracy is claimed. The blind score measures citation coverage, not causal diagnosis accuracy. The independent audit is a separate model invocation using the same configured model.

The application uses SQLite at backend/data/agent_lab.sqlite3 for run records. The current implementation supports the bundled masterplan. Existing city-loading tools remain available in the other views.

## Verification

    Set-Location backend
    .\.venv\Scripts\python.exe -m pytest -q

    Set-Location ..\frontend
    npm run build

Tests cover deterministic execution, custom composition, persistence, review and challenge reveal, and a mocked Ollama response. Live inference requires an installed running model and must be verified on that machine.

## Technical references

- [Ollama structured outputs](https://docs.ollama.com/capabilities/structured-outputs) describes JSON schema responses and Pydantic validation used by the local model adapter.
- [NetworkX shortest paths](https://networkx.org/documentation/stable/reference/algorithms/shortest_paths.html) documents weighted routing used by the existing masterplan simulator.

