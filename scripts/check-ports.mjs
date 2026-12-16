// Runs before `npm run dev`. A leftover dev server on 3000 or 8001 makes the new one
// start on another port or serve stale code, so stop early and say what to do.
import net from "node:net";
import { execSync } from "node:child_process";

const ports = [
  { port: 3000, name: "frontend" },
  { port: 8001, name: "backend" },
];

const inUse = (port) =>
  new Promise((resolve) => {
    const s = net.connect({ port, host: "127.0.0.1" });
    s.setTimeout(700);
    s.once("connect", () => (s.destroy(), resolve(true)));
    s.once("timeout", () => (s.destroy(), resolve(false)));
    s.once("error", () => resolve(false));
  });

const pidsOn = (port) => {
  try {
    const out = execSync(process.platform === "win32" ? `netstat -ano -p tcp` : `lsof -ti tcp:${port} -sTCP:LISTEN`, { encoding: "utf8" });
    if (process.platform !== "win32") return [...new Set(out.split(/\s+/).filter(Boolean))];
    return [...new Set(out.split("\n").filter((l) => l.includes(`:${port} `) && l.includes("LISTENING")).map((l) => l.trim().split(/\s+/).pop()))];
  } catch {
    return [];
  }
};

let blocked = false;
for (const { port, name } of ports) {
  if (await inUse(port)) {
    blocked = true;
    const pids = pidsOn(port);
    console.error(`\nPort ${port} (${name}) is already in use${pids.length ? ` by PID ${pids.join(", ")}` : ""}.`);
    console.error("That is probably an older copy of this app, which would serve stale code.");
    if (pids.length) {
      const kill = process.platform === "win32" ? pids.map((p) => `taskkill /PID ${p} /F`).join("  &  ") : `kill ${pids.join(" ")}`;
      console.error(`Stop it with:  ${kill}`);
    }
  }
}
if (blocked) {
  console.error("\nFree those ports, then run npm run dev again.\n");
  process.exit(1);
}
