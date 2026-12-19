"""Does a running sandbox job block the rest of the server?  Run on the server.
1) poll /health while one 4-second sandbox run is in flight
2) start three 2-second runs at once and compare wall time to the serial sum
"""
import asyncio, json, os, sys, time
sys.path.insert(0, os.path.dirname(__file__))
from _stats import summarize
from ws_common import run_ws, http_get

def human(seconds, tag):
    return {"action": "human_intervention", "task_description": f"BENCH {tag}",
            "code": f"import time\ntime.sleep({seconds})\nprint('done')\n", "required_packages": []}

async def main():
    out = {}
    # idle baseline
    idle = []
    for _ in range(30):
        ms, _b = await asyncio.to_thread(http_get, "/health"); idle.append(ms)
    out["health_idle"] = summarize(idle)

    # /health while a 4 s run is active
    during, stop = [], asyncio.Event()
    async def poll():
        while not stop.is_set():
            t0 = time.perf_counter()
            try:
                await asyncio.to_thread(http_get, "/health")
                during.append((time.perf_counter() - t0) * 1000)
            except Exception as e:
                during.append(60000.0)
            await asyncio.sleep(0.1)
    poller = asyncio.create_task(poll())
    await asyncio.sleep(0.5)
    _, total, _ = await run_ws(human(4, "blocking-probe"))
    stop.set(); await poller
    out["single_4s_run_total_ms"] = round(total, 1)
    out["health_during_4s_run"] = summarize(during)

    # three overlapping runs
    t0 = time.perf_counter()
    results = await asyncio.gather(*[run_ws(human(2, f"parallel-{i}")) for i in range(3)])
    wall = (time.perf_counter() - t0) * 1000
    out["three_parallel_2s_runs"] = {
        "wall_ms": round(wall, 1),
        "per_run_total_ms": [round(r[1], 1) for r in results],
        "serial_lower_bound_ms": 6000,
    }
    print(json.dumps(out, indent=1))
asyncio.run(main())
