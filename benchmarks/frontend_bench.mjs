// Page-load metrics in a real (headless) Chrome. A brand-new browser profile per run, so DNS, connection
// and HTTP caches are all cold. usage: BASE=https://host N=5 PAGES=home,/demo,/auth node frontend_bench.mjs
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const CHROME = process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const BASE = process.env.BASE;
const N = +(process.env.N || 5);
const PAGES = (process.env.PAGES || "home,/demo,/auth").split(","); // "home" = the landing page (a bare "/" gets rewritten by Git Bash)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const METRICS = `(async()=>{
  const nav=performance.getEntriesByType("navigation")[0];
  const paint=Object.fromEntries(performance.getEntriesByType("paint").map(p=>[p.name,p.startTime]));
  const lcp=await new Promise(res=>{let v=null;new PerformanceObserver(l=>{const e=l.getEntries();v=e[e.length-1].startTime}).observe({type:"largest-contentful-paint",buffered:true});setTimeout(()=>res(v),400)});
  const res=performance.getEntriesByType("resource");
  const sum=a=>a.reduce((s,e)=>s+(e.transferSize||0),0);
  const js=res.filter(e=>/\\.js(\\?|$)/.test(e.name));
  return {dns:nav.domainLookupEnd-nav.domainLookupStart,connect:nav.connectEnd-nav.connectStart,
    ttfb:nav.responseStart,dcl:nav.domContentLoadedEventEnd,load:nav.loadEventEnd,fcp:paint["first-contentful-paint"]??null,lcp,
    requests:res.length+1,bytes:nav.transferSize+sum(res),js_bytes:sum(js),js_files:js.length};
})()`;

async function run(url, port) {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), "fb-"));
  const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, "--window-size=1440,900",
    "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-first-run", "about:blank"], { stdio: "ignore" });
  try {
    let target;
    for (let i = 0; i < 60 && !target; i++) {
      try { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === "page"); } catch {}
      if (!target) await sleep(250);
    }
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((r) => (ws.onopen = r));
    let id = 0; const pend = {};
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) { pend[m.id](m.result ?? m.error); delete pend[m.id]; } };
    const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
    await send("Page.enable");
    await send("Page.navigate", { url });
    for (let i = 0; i < 120; i++) { // wait for the load event (max 60 s)
      const r = await send("Runtime.evaluate", { expression: "document.readyState + ':' + (performance.getEntriesByType('navigation')[0]?.loadEventEnd>0)", returnByValue: true });
      if (r?.result?.value === "complete:true") break;
      await sleep(500);
    }
    await sleep(2000); // let late paints settle
    const r = await send("Runtime.evaluate", { expression: METRICS, awaitPromise: true, returnByValue: true });
    ws.close();
    return r.result.value;
  } finally {
    spawnSync("taskkill", ["/PID", String(chrome.pid), "/T", "/F"], { stdio: "ignore" });
    await sleep(500);
    try { fs.rmSync(prof, { recursive: true, force: true }); } catch {}
  }
}

const med = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const out = {};
let port = 9400;
for (const p of PAGES) {
  const runs = [];
  for (let i = 0; i < N; i++) { runs.push(await run(BASE + (p === "home" ? "/" : p), port++)); console.error(`${p} run ${i + 1}/${N} load=${Math.round(runs.at(-1).load)}ms`); }
  const keys = Object.keys(runs[0]);
  out[p] = { runs: N, median: Object.fromEntries(keys.map((k) => [k, Math.round(med(runs.map((r) => r[k] ?? 0)) * 10) / 10])),
             worst_load_ms: Math.round(Math.max(...runs.map((r) => r.load))), best_load_ms: Math.round(Math.min(...runs.map((r) => r.load))) };
}
console.log(JSON.stringify(out, null, 1));
