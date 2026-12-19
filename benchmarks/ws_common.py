import asyncio, json, time, urllib.request
import websockets

BASE_WS = "ws://127.0.0.1:8001/ws/agent"
BASE_HTTP = "http://127.0.0.1:8001"

async def run_ws(payload, label=""):
    """Send one request over the agent WebSocket and time every message. Returns (events, total_ms)."""
    t0 = time.perf_counter()
    events = []
    async with websockets.connect(BASE_WS, open_timeout=30, max_size=2**22) as ws:
        connected = (time.perf_counter() - t0) * 1000
        await ws.send(json.dumps(payload))
        while True:
            m = json.loads(await asyncio.wait_for(ws.recv(), 180))
            m["_ms"] = (time.perf_counter() - t0) * 1000
            events.append(m)
            if m.get("event") == "execution_complete" or m.get("error"):
                break
    return events, (time.perf_counter() - t0) * 1000, connected

def http_get(path):
    t0 = time.perf_counter()
    with urllib.request.urlopen(BASE_HTTP + path, timeout=60) as r:
        body = r.read()
    return (time.perf_counter() - t0) * 1000, body
