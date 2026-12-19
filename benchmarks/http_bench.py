"""End-to-end HTTP latency with a phase breakdown, using curl so it runs the same everywhere.

usage: python http_bench.py URL [N] [user:password]
Each request opens a fresh connection (cold), so DNS, TCP and TLS are included and broken out.
"""
import json, subprocess, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from _stats import summarize

url = sys.argv[1]
n = int(sys.argv[2]) if len(sys.argv) > 2 else 30
auth = sys.argv[3] if len(sys.argv) > 3 else None
fmt = "%{time_namelookup} %{time_connect} %{time_appconnect} %{time_starttransfer} %{time_total} %{size_download} %{http_code}"

def once():
    cmd = ["curl", "-s", "-o", os.devnull, "-w", fmt, "--max-time", "60", "-H", "Accept-Encoding: gzip"]
    if auth:
        cmd += ["-u", auth]
    cmd.append(url)
    p = subprocess.run(cmd, capture_output=True, text=True)
    return [float(x) for x in p.stdout.split()[:6]] + [p.stdout.split()[6]]

once(); once()  # warm-up (DNS cache, server caches)
rows = [once() for _ in range(n)]
codes = {r[6] for r in rows}
col = lambda i: [r[i] * 1000 for r in rows]
dns, conn, tls, ttfb, total = col(0), col(1), col(2), col(3), col(4)
out = {
    "url_path": "/" + url.split("/", 3)[-1],
    "status_codes": sorted(codes),
    "bytes_downloaded": int(rows[0][5]),
    "dns_ms": summarize(dns),
    "tcp_connect_ms": summarize(conn),
    "tls_done_ms": summarize(tls),
    "first_byte_ms": summarize(ttfb),
    # server think time = first byte minus the time the TLS connection was ready
    "server_time_ms": summarize([b - a for a, b in zip(tls, ttfb)]),
    "total_ms": summarize(total),
}
print(json.dumps(out, indent=1))
