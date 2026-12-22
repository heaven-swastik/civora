# CIVORA

Civora is a cinematic landing page and a connected urban simulation workspace. The workspace uses the repository’s FastAPI backend and its local Ollama agent workflow.

## Run locally

From the repository root, start the backend.

```powershell
Set-Location backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8322
```

In a second terminal, start the frontend.

```powershell
Set-Location civora
$env:CIVORA_API_URL = "http://127.0.0.1:8322"
& .\node_modules\.bin\vite.cmd --host 127.0.0.1 --port 5380
```

Open http://127.0.0.1:5380/ or http://127.0.0.1:5380/dashboard.

The backend reads Ollama configuration from `backend/.env`. Live mode requires the configured model to be installed and the service running. The verified configuration used `qwen2.5:1.5b` on port 11434. Set `OLLAMA_BASE_URL` and `OLLAMA_MODEL` for your own service. The explicit demo mode uses deterministic policies.

If dependencies are missing, install the backend requirements in a virtual environment and run `npm install` in this directory.

## Verify

```powershell
Set-Location backend
.\.venv\Scripts\python.exe -m pytest -q
```

```powershell
Set-Location civora
npm run build
```

The Vite development and preview servers proxy `/api` to the backend. A deployed static build needs an equivalent reverse proxy, including support for server-sent events.

## Documentation

- [User guide](../docs/CIVORA_USER_GUIDE.md)
- [Hackathon presentation](../docs/CIVORA_HACKATHON_PPT_CONTENT.md)
- [Live verification](../docs/CIVORA_LIVE_VERIFICATION.json)
- [Live revision](../docs/CIVORA_LIVE_REVISION.json)

## Architecture

The landing scene is a labeled visual story. The workspace loads actual masterplan snapshots, agent decisions, review outcomes and run records through FastAPI. The agent workflow uses local model inference with structured outputs, SQLite persistence and resumable event streaming.

The city’s water model and route network are conceptual. Character route animation is illustrative. Cost rates are assumptions and require local validation. The application does not train model weights.
