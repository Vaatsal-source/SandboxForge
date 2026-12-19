# Sandbox Forge

An autonomous coding agent. Describe a task in plain language and the agent writes the code, runs it in an isolated Docker sandbox, reads any errors, and fixes the code, repeating until it runs cleanly. You can step in at any point: edit the code yourself, re-run it, or send new instructions.

## Live demo

**[Watch a recorded demo run](https://16-179-11-167.sslip.io/demo)** (hosted on AWS during my free-plan credits; the link may stop working after April 2027).

It replays a real session recorded from the live backend: the agent writes code that imports a library the sandbox does not have, the run crashes with `ModuleNotFoundError`, the debugger reads the error and rewrites the code, and the second run passes. Nothing on that page executes code. Running your own tasks happens in the live workspace, which runs code on a server and is therefore invite-only.

![The recorded demo paused right after the first run crashed with ModuleNotFoundError](docs/screenshots/demo-replay-failure.png)

![The finished replay: the fixed code, the full pipeline log and the table printed by the sandbox](docs/screenshots/demo-replay-passed.png)

## Screenshots

![Sandbox Forge landing page with a 3D core over hazard tape](docs/screenshots/landing-hero.png)

![The how-it-works section: describe, generate, run it for real, fix and repeat](docs/screenshots/landing-how-it-works.png)

![The create account page](docs/screenshots/auth-signup.png)

![The workspace: prompt box, code editor, pipeline log and sandbox output](docs/screenshots/workspace-empty.png)

![Editing the code and running it in the sandbox: the factorials appear in the sandbox output](docs/screenshots/workspace-edit-run.png)

![The history drawer listing saved sessions with status, cost and token counts](docs/screenshots/workspace-history.png)

## How it works

The backend runs a [LangGraph](https://langchain-ai.github.io/langgraph/) workflow with three nodes:

1. **`generate_initial_code`**: the orchestrator model (Gemini) drafts the script and lists the packages it needs.
2. **`execute_sandbox_code`**: the script runs in a throwaway `python:3.11-slim` Docker container. The container has no network access by default. It gets temporary network access only when packages need installing from PyPI. Memory is capped at 384 MB.
3. **`debug_failed_code`**: if the run fails, a second Gemini model reads stderr and patches the code, then the loop goes back to step 2.

You stay in control of the code:

- **Run in sandbox** runs whatever is in the editor exactly as written, with no model call. If it fails, the debugger takes over and fixes it as usual.
- **Refine code** sends your instruction together with the current code, so the model edits your script instead of starting over.
- **Stop** ends a run in progress. The editor is only locked while a run is active, and it unlocks if the connection drops.

Progress streams to the browser over a WebSocket. Every session is saved to Postgres with its task, final code, explanation, token counts, cost and latency, and you can reopen any of them from the history drawer.

```
Browser (Next.js)  <-- WebSocket / REST -->  FastAPI  -->  LangGraph agent  -->  Docker sandbox
                                                |
                                                +--> Postgres (session history)
```

## Requirements

- **Node.js** 20 or newer
- **Python** 3.11
- **Docker Desktop**, running, because the sandbox needs it
- **Two Gemini API keys** from [Google AI Studio](https://aistudio.google.com/apikey), ideally from separate projects
- **A Postgres database**, for example a free [Neon](https://neon.tech) project

## Setup

```bash
# 1. Python environment for the backend
cd backend
python -m venv .venv
.venv\Scripts\activate          # macOS/Linux: source .venv/bin/activate
cd ..

# 2. Install everything (root, frontend and backend dependencies)
npm run install:all

# 3. Configure the backend
copy backend\.env.example backend\.env      # macOS/Linux: cp backend/.env.example backend/.env
# then open backend/.env and fill in your keys and database URL
```

### Configuration

All backend settings live in `backend/.env`. This file is ignored by git.

| Variable | What it is |
| --- | --- |
| `ORCHESTRATOR_GEMINI_API_KEY` | Gemini key for the model that plans and writes code |
| `DEBUGGER_GEMINI_API_KEY` | Gemini key for the model that fixes failed runs |
| `DATABASE_URL` | Postgres connection string. Plain `postgresql://...` works, and query parameters like `sslmode` are stripped automatically |

The frontend needs no configuration by default. To point it at a different backend, set `NEXT_PUBLIC_API_URL` (default `http://127.0.0.1:8001`).

## Running

From the repository root:

```bash
npm run dev
```

This starts both servers together:

| Service | URL |
| --- | --- |
| Frontend (Next.js) | http://localhost:3000 |
| Backend (FastAPI) | http://127.0.0.1:8001 |
| API docs | http://127.0.0.1:8001/docs |

Open http://localhost:3000, create an account, and you land in the workspace.

Other scripts:

| Command | What it does |
| --- | --- |
| `npm run dev:backend` | Backend only |
| `npm run dev:frontend` | Frontend only |
| `npm run install:all` | Install root, frontend and backend dependencies |

The backend uses port 8001 because Docker Desktop commonly holds port 8000 on Windows.

The backend restarts by itself when you save a `.py` file in `backend/src`. This is handled by `scripts/run-backend.mjs` instead of `uvicorn --reload`, for two reasons. On Windows, uvicorn's reload sends Ctrl+C to the whole console and could kill the frontend. And it also watched `backend/agent_workspace`, where the sandbox writes each run's script, so a run could restart the backend halfway through. The runner only watches `backend/src` and restarts the backend without touching anything else. If a save introduces a syntax error, the runner keeps going and starts the backend again on your next save.

## Deploying

A runbook for a single AWS EC2 instance is in [docs/DEPLOY.md](docs/DEPLOY.md), with setup scripts in `deploy/`. You can put a login in front of the whole site during setup, or leave it open. Read the note in that document first: the app runs arbitrary code and spends your API keys.

## Backend API

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Liveness check |
| `GET` | `/api/history` | List saved sessions |
| `DELETE` | `/api/history/{session_id}` | Delete a saved session |
| `WebSocket` | `/ws/agent` | Run the agent and stream node updates |

## Project structure

```
.
├── package.json            # root scripts: starts frontend and backend together
├── scripts/                # check-ports.mjs (pre-flight), run-backend.mjs (backend + auto-restart)
├── backend/
│   ├── src/
│   │   ├── main.py         # FastAPI app, REST routes, WebSocket endpoint
│   │   ├── dns_fallback.py # falls back to public DNS if the system resolver fails
│   │   ├── agent/          # LangGraph workflow: graph, nodes, state
│   │   ├── sandbox/        # Docker execution client
│   │   └── database/       # SQLAlchemy engine and models
│   ├── agent_workspace/    # scratch files mounted into the sandbox (git-ignored, not watched)
│   ├── Dockerfile
│   └── requirements.txt
└── frontend/
    └── src/
        ├── app/
        │   ├── page.tsx    # landing page (Three.js hero)
        │   ├── auth/       # sign in and sign up
        │   └── app/        # the workspace
        ├── components/     # nav, wordmark, 3D scene
        └── lib/session.ts  # browser-local accounts
```

## Things to know

- **Sign-in is browser-local, not real authentication.** The backend has no user system. Accounts are stored in your browser's `localStorage` with salted, hashed passwords. This gates the interface only. It does not protect the backend API, and accounts do not carry over to another browser or device. Treat this as a placeholder until the backend gets real accounts.
- **Generated code runs in Docker, but treat it with care.** The sandbox is network-less by default and memory-limited, but Docker is not a perfect security boundary. Do not point this at a Docker host you cannot afford to lose.
- **Costs.** Every run calls Gemini. Token counts and cost are shown in the workspace header.

## Troubleshooting

**`WinError 10013` when starting the backend.** Another program is using the port. Check with `netstat -ano | findstr :8001`.

**`getaddrinfo failed` connecting to the database.** Your network's DNS resolver is refusing the Neon hostname. The backend already retries through public DNS (1.1.1.1, then 8.8.8.8) via `dns_fallback.py`. If it still fails, set your adapter's DNS to 1.1.1.1 and 8.8.8.8.

**The page says `localhost refused to connect`, or the app behaves like an old version.** The frontend (port 3000) and backend (port 8001) are separate processes, so a healthy backend does not mean the site is up. Leftover servers from earlier runs can also keep serving old code. `npm run dev` now checks both ports first and tells you which PID to stop (`taskkill /PID <pid> /F` on Windows). If a server crashes on its own, it restarts up to three times. Saving a Python file restarts only the backend, never the frontend.

**`Another next dev server is already running`.** Next.js allows one dev server per project folder. Stop the existing one, or use the one already running.

**The sandbox cannot connect to Docker.** Start Docker Desktop and wait for it to report that it is running.

**`ModuleNotFoundError: No module named 'src...'`.** The backend must be started from the `backend` folder as `src.main:app`, not from inside `src`. `npm run dev` does this for you.
