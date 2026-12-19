"""WARNING: this spends Gemini API quota (one request per run). The free tier is small, so it is
NOT part of the default benchmark run. Only use it deliberately, with a small N.

Real Gemini round trips through the whole pipeline (localhost WebSocket).
usage: python llm_bench.py [N]     (default 2)
"""
import asyncio, json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from _stats import summarize
from ws_common import run_ws

N = int(sys.argv[1]) if len(sys.argv) > 1 else 2

async def main():
    rows, errors = [], []
    for i in range(N):
        ev, total, _ = await run_ws({"action": "initial_task", "task_description": "BENCH: write a python script that prints Hello, world."})
        if any(e.get("error") for e in ev) or any("QUOTA" in (e.get("latest_explanation") or "") or "Pipeline Engine Error" in (e.get("latest_explanation") or "") for e in ev):
            errors.append(next((e.get("latest_explanation") or e.get("error") for e in ev if e.get("latest_explanation", "").startswith(("⚠️", "❌")) or e.get("error")), "error")); break
        gen = next(e for e in ev if e.get("node") == "generate_initial_code")
        exe = next(e for e in ev if e.get("node") == "execute_sandbox_code")
        last_tel = [e["telemetry"] for e in ev if e.get("telemetry")][-1]
        rows.append({
            "to_first_update_ms": gen["_ms"], "model_call_ms": gen["telemetry"]["execution_time_ms"],
            "to_sandbox_result_ms": exe["_ms"], "total_ms": total, "passed_first_try": bool(exe.get("is_resolved")),
            "input_tokens": last_tel["input_tokens"], "output_tokens": last_tel["output_tokens"], "cost_usd": last_tel["total_cost_usd"],
        })
        await asyncio.sleep(1.5)
    out = {"runs_completed": len(rows), "errors": errors}
    if rows:
        for k in ("model_call_ms", "to_first_update_ms", "to_sandbox_result_ms", "total_ms"):
            out[k] = summarize([r[k] for r in rows])
        out["passed_first_try"] = f"{sum(r['passed_first_try'] for r in rows)}/{len(rows)}"
        out["avg_input_tokens"] = round(sum(r["input_tokens"] for r in rows) / len(rows), 1)
        out["avg_output_tokens"] = round(sum(r["output_tokens"] for r in rows) / len(rows), 1)
        out["avg_cost_usd"] = round(sum(r["cost_usd"] for r in rows) / len(rows), 6)
    print(json.dumps(out, indent=1))
asyncio.run(main())
