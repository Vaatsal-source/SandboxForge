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
2. **`execute_sandbox_code`**: the script runs in a throwaway `python:3.11-slim` Docker container. The container has no network access by default. It gets temporary network access only when packages need installing from PyPI. Memory is limited to 384 MB of RAM. On a host that has swap enabled a container can also use the same amount of swap, so the real ceiling is about 768 MB (measured, see [Performance](#performance)).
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

## Performance

Measured on 2026-12-19 and 2026-12-20 against the live deployment. The scripts and raw results are in [benchmarks/](benchmarks/).

**Setup.** One AWS EC2 `t3.small` in Sydney (2 vCPU, 1.9 GB RAM, 2 GB swap, Ubuntu 24.04, Python 3.11, Node 22, Docker 29). The Postgres database is Neon in `us-east-1`. Client-side numbers come from a developer laptop on a home connection, so they include that network. Each figure is a median (p50) unless stated, with a warm-up discarded first. "n" is the number of samples.

### Database

Every query costs one network round trip, and the round trip dominates everything else.

| From the server (Sydney to Neon, us-east-1) | p50 | p95 | n |
| --- | --- | --- | --- |
| `select 1` | 198.4 ms | 198.5 ms | 100 |
| Read the history table (8 rows) | 198.5 ms | 198.8 ms | 60 |
| Insert a row (rolled back) | 198.5 ms | 200.4 ms | 30 |
| Open a new connection (TCP, TLS, auth) | 1,267 ms | 1,293 ms | 30 |

- The spread is almost zero (standard deviation 0.1 ms), so this is distance, not database load. The query itself takes well under a millisecond.
- From the laptop the same queries take about 236 ms.
- A new connection costs about 1.3 s, so the app relies on its connection pool. After idle periods the first request pays this.

### API

| Request | Result |
| --- | --- |
| Backend `/health`, no database (server, n=100) | 1 ms |
| Next.js landing page HTML, direct (server, n=50) | 3 ms |
| Backend `GET /api/history` (server, n=50) | **604 ms** (p95 607 ms) |
| `GET /api/history` from the laptop, connection already open | about 0.9 s (a 290 ms round trip plus 604 ms) |
| `GET /api/history` from the laptop, new HTTPS connection (n=30) | 1.5 s (p95 1.6 s) |

- The history endpoint takes 604 ms, which is three database round trips (3 × 198 ms), while a bare read takes one. That is consistent with the ORM opening a transaction, running the query and rolling back, but I did not trace it.
- The round trip from the laptop to the server is about 290 ms. Cold page requests there also pay DNS: looking up the `sslip.io` hostname took a median of 674 ms and up to 7.9 s on that network, which is the main reason the cold landing-page request has a p95 of 8 s. The server itself answers static pages in 3 ms.

### Sandbox (Docker)

Measured by calling the sandbox directly, with no model or database involved.

| Scenario | p50 | p95 | n |
| --- | --- | --- | --- |
| `print('hello')`, network off | **475 ms** | 491 ms | 25 |
| Script that busy-loops for 1 s | 1,486 ms | 1,490 ms | 5 |
| Script that needs `pip install tabulate` | 2,710 ms | 3,321 ms | 5 |

- Overhead is a steady 0.47 to 0.49 s per run (create, start, poll, collect logs, remove). A 1 s script takes 1.49 s.
- A package install adds about 2.2 s.
- An infinite loop with a 5 s timeout was stopped and returned after 5.4 s.
- Memory: a script that allocated and touched 700 MB succeeded and 900 MB was killed (exit 137). The configured limit is 384 MB, but the container may use the same amount of swap again, so the effective ceiling here is about 768 MB. Setting `memswap_limit` equal to `mem_limit` in `backend/src/sandbox/docker_client.py` should enforce 384 MB (untested; I have not changed the code).
- Cleanup works: no sandbox folders were left behind after the runs.

### Concurrency

A sandbox run blocks the server. The agent graph and the Docker calls are synchronous code inside an async WebSocket handler.

| Test | Result |
| --- | --- |
| `/health` with the server idle (n=30) | p50 1.0 ms, max 5.9 ms |
| `/health` while one 4 s run is active (n=13) | p50 1.9 ms, **p95 1,762 ms, max 4,402 ms** |
| One 4 s run, start to finish | 5.2 s (script 4 s, container 0.5 s, the remaining 0.7 s is saving history and messaging) |
| Three 2 s runs started together | 9.2 s in total; they finished at 7.3, 9.1 and 9.2 s |

In practice the server handles one run at a time, at roughly 3 s each for a short script, and other requests can stall for as long as a run lasts.

### Model calls

I did not benchmark the model, to avoid using up the free Gemini quota. These figures come from one recorded session (the demo run), so treat them as a single sample, not a distribution.

| Step | Time | Tokens (in / out) |
| --- | --- | --- |
| Write the code (Gemini 2.5 Flash) | 1.04 s | 28 / 132 |
| Fix the error (Gemini 2.5 Flash) | 1.46 s | 183 / 174 |
| Sandbox run that crashed | 0.49 s | |
| Sandbox run with a package install that passed | 3.29 s | |

The whole fix cycle used 517 tokens and cost about $0.0001 at the prices the app assumes (hard-coded estimates, which may be out of date).

### Frontend

Cold load in headless Chrome (new profile each run, so nothing cached), 5 runs per page, from the laptop. Headless Chrome renders the 3D scene in software, which is slower than a real GPU.

| Page | Connect | First byte | First paint | Largest paint | Fully loaded | Requests | Transferred | JavaScript |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Landing (3D hero) | 568 ms | 985 ms | 2.03 s | 2.16 s | 2.21 s | 28 | 374 KB | 296 KB |
| Demo | 574 ms | 1,072 ms | 2.10 s | 2.10 s | 2.27 s | 24 | 236 KB | 162 KB |
| Sign in | 581 ms | 1,071 ms | 2.66 s | 2.66 s | 2.33 s | 24 | 234 KB | 162 KB |

Most of the time is waiting on the 290 ms round trip to Sydney: connecting, the first byte, then fetching the JavaScript. Browser DNS time reads as zero because the operating system had already cached the name.

### Resources and size

| | |
| --- | --- |
| Backend cold start (5 runs, includes the database check) | about 6.1 s (5.9 to 6.9 s) |
| Memory at rest | backend 129 MB, Next.js 121 MB, Caddy 44 MB, Docker 42 MB |
| Memory after the benchmarks | backend 131 MB, Next.js 130 MB, Caddy 48 MB, Docker 60 MB |
| Peak host memory during testing | 1,057 MB of 1,905 MB (a 600 MB allocation inside a sandbox) |
| Disk | 6.6 GB used of 19 GB (Node modules 740 MB, Python environment 301 MB, sandbox image 190 MB, frontend build 9.7 MB) |
| Code | about 790 lines of Python, 1,630 of TypeScript, 250 of CSS, 300 of scripts |
| Dependencies | 72 pinned Python packages, 5 runtime and 9 dev frontend packages |
| Automated tests | none |

### What this says

- **Most latency is the 200 ms between the server and the database.** Putting the database in the same region as the server (Neon has a Sydney region) should cut each query from about 200 ms to a few milliseconds. That is an estimate, not measured.
- **The history endpoint makes three round trips where one would do,** so it pays about 400 ms more than a bare read. Whether that can be cut to one depends on how the transaction is opened, which I did not test.
- **A run blocks the server.** Moving the synchronous sandbox and agent calls off the event loop is the highest-value change for anything beyond a single user.
- **Sandbox start-up is cheap** at under half a second. The loop that polls the container every 200 ms likely accounts for part of that (not isolated).
- **The memory limit is weaker than configured** on a host with swap, as noted above.

### Limitations

- One server, one region, one afternoon of measurements; results vary with network conditions and the shared database.
- Laptop numbers depend on that home network and its slow DNS. Server-side numbers are the reliable ones.
- The database figures use whatever Neon compute and connection pooler the project has (I did not check its size). I did not test a cold-started (scaled-to-zero) database.
- The model figures are a single sample.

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
