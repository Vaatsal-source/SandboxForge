// Runs the backend and restarts it when Python files in backend/src change.
//
// Why not `uvicorn --reload`: on Windows uvicorn restarts its worker by sending Ctrl+C to the
// console it shares with its siblings. Under `npm run dev` that also hit the Next.js server and
// killed it. It also watched agent_workspace, where the sandbox writes each run's script, so a run
// could restart the backend halfway through and drop its own WebSocket.
//
// Here the backend is killed and respawned directly (no console signals), and only backend/src
// is watched.
import { spawn, spawnSync } from "node:child_process";
import { watch } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const backendDir = path.join(root, "backend");
const win = process.platform === "win32";
const python = path.join(backendDir, win ? ".venv/Scripts/python.exe" : ".venv/bin/python");
const port = process.env.BACKEND_PORT || "8001";

const log = (msg) => console.log(`[backend-runner] ${msg}`);

let child = null;
let restarting = false;
let stopping = false;
let timer = null;

function start() {
  child = spawn(python, ["-m", "uvicorn", "src.main:app", "--port", port], {
    cwd: backendDir,
    stdio: "inherit",
    env: { ...process.env, PYTHONUTF8: "1", PYTHONIOENCODING: "utf-8" },
  });
  const me = child;
  me.on("exit", (code) => {
    if (me !== child || stopping) return;
    if (restarting) {
      restarting = false;
      start();
    } else {
      // e.g. a syntax error after an edit: stay alive and try again on the next save
      log(`backend exited (code ${code}). Fix the error and save a file to start it again.`);
      child = null;
    }
  });
}

function kill() {
  if (!child) return;
  if (win) spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  else child.kill("SIGTERM");
}

watch(path.join(backendDir, "src"), { recursive: true }, (_event, file) => {
  if (!file || !file.endsWith(".py")) return;
  clearTimeout(timer);
  timer = setTimeout(() => {
    log(`${file} changed, restarting...`);
    if (child) {
      restarting = true;
      kill();
    } else {
      start();
    }
  }, 300);
});

const shutdown = () => {
  stopping = true;
  kill();
  process.exit(0);
};
for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(sig, shutdown);
process.on("exit", () => {
  stopping = true;
  kill();
});

start();
