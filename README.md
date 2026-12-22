# Living City

## React and FastAPI Agent Studio

The default React view connects to the local multi-agent investigation backend. See [Agent Studio setup and scope](backend/app/agent_lab/README.md) for startup, live Ollama inference, demo mode and verification.

## Standalone studio

Living City Studio is the new local interactive urban planning workbench.

Run from the repository root

    python living-city-studio/server.py

Open http://127.0.0.1:8080 and select **Judge tour**.

See [Living City Studio](living-city-studio/README.md) for the simulation assumptions, city imports, tests and reproducible proof. The previous backend, frontend and civora projects remain in the repository.
