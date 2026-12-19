# Benchmarks

Scripts used for the numbers in the main README's Performance section. Raw results are in `results/`.

| Script | Measures | Where it ran | Spends Gemini quota? |
| --- | --- | --- | --- |
| `db_bench.py` | Raw Postgres round trips (new connection, `select 1`, the history query, an insert that is rolled back) | server and laptop | no |
| `http_bench.py` | HTTP latency with a DNS / TCP / TLS / first-byte breakdown, fresh connection each request | laptop (public internet) and server (localhost) | no |
| `sandbox_bench.py` | Docker sandbox start, run and cleanup time, with and without a pip install, plus timeout behaviour | server | no |
| `mem_probe.py` | How much memory a sandboxed script can really use | server | no |
| `concurrency_bench.py` | Whether a running sandbox job blocks other requests, and what overlapping runs do | server | no (scripts always pass) |
| `startup_bench.sh` | Backend cold start, on a spare port | server | no |
| `frontend_bench.mjs` | Page load in real Chrome, new profile per run | laptop | no |
| `llm_bench.py` | Real Gemini calls through the whole pipeline | server | **yes. Not part of the default run** |

Server-side scripts expect the backend's virtualenv, for example:

```bash
cd /opt/sandboxforge/backend
sudo -u sandboxforge .venv/bin/python /tmp/bench/db_bench.py .env
```

`cleanup_bench_rows.py` deletes any history rows the concurrency and LLM scripts created (their task text starts with `BENCH`).
