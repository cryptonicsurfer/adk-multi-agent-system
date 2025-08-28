# ADK Multi‑Agent App

A compact reference that pushes Google ADK features:
- **Multi‑agent tree** with **LLM‑driven delegation** and **workflow agents** (Sequential/Parallel)
- Pipelines exposed via **AgentTool** → callable like a single tool
- **Shared session state** with `output_key` (no copy/paste between agents)
- **Artifacts** for large blobs (zero‑copy handoff to UI)
- **File tools** (`file_read`, `file_write`, `file_edit`, `mkdir`)
- **FastAPI** backend to stream ADK events (easy UI wiring)

## Install
```bash
uv sync
```

Create your `.env` from `adk_app/config/.env.example` and set either
`GOOGLE_API_KEY` (AI Studio) or Vertex project vars.

## Run examples
```bash
# Programmatic demo
python -m adk_app.main

# Using ADK CLI
adk web

# Start API manually (for your UI)
uvicorn adk_app.server.api:app --reload --port 8080
# then GET /stream?message=... for NDJSON events
```

## How data flows (no wasted tokens)
- **State handoff:** earlier agents write with `output_key`; later agents read via `{state_key}` placeholders.
- **Artifacts:** tools store files/blobs; agents reference keys instead of echoing content.
- **Parallel fan‑out:** sub‑agents write to distinct keys (`research_notes`, `idea_list`), then `Synthesizer` reads them.

## Customize
- Swap `InMemory*Service` with Vertex services for durability.
- Add more pipelines and export them in `PipelinesToolset` to keep the Coordinator lean.