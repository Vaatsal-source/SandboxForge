"""Delete the history rows the benchmarks created (task text starts with BENCH). Run on the server."""
import json, urllib.request
base = "http://127.0.0.1:8001"
rows = json.load(urllib.request.urlopen(base + "/api/history"))
ids = [r["id"] for r in rows if r["task_description"].startswith("BENCH")]
for i in ids:
    urllib.request.urlopen(urllib.request.Request(f"{base}/api/history/{i}", method="DELETE")).read()
print(f"deleted {len(ids)} benchmark rows; {len(rows) - len(ids)} real rows untouched")
