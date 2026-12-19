"""Raw Postgres latency from wherever this runs, using asyncpg directly.
The write test runs inside a transaction that is rolled back, so no rows are left behind.

usage: python db_bench.py [path-to-.env]   -> prints JSON
"""
import asyncio, json, os, sys, time
import asyncpg
from dotenv import dotenv_values
sys.path.insert(0, os.path.dirname(__file__))
from _stats import summarize

ms = lambda t0: (time.perf_counter() - t0) * 1000

async def main():
    env = dotenv_values(sys.argv[1] if len(sys.argv) > 1 else ".env")
    url = env["DATABASE_URL"].strip().strip('"').replace("postgresql+asyncpg://", "postgresql://").split("?")[0]
    out = {}

    # New connection: TCP + TLS + auth (what a cold request pays)
    samples = []
    for _ in range(30):
        t0 = time.perf_counter(); c = await asyncpg.connect(url, ssl="require"); samples.append(ms(t0)); await c.close()
    out["connect_new"] = summarize(samples)

    c = await asyncpg.connect(url, ssl="require")
    for _ in range(10):  # warm-up, discarded
        await c.fetchval("select 1")

    samples = []
    for _ in range(100):
        t0 = time.perf_counter(); await c.fetchval("select 1"); samples.append(ms(t0))
    out["select_1"] = summarize(samples)

    out["rows_in_history"] = await c.fetchval("select count(*) from agent_session_history")
    q = "select id, task_description, final_code, explanation, input_tokens, output_tokens, total_cost_usd, execution_time_ms, is_resolved, created_at from agent_session_history order by created_at desc"
    for _ in range(5):
        await c.fetch(q)
    samples = []
    for _ in range(60):
        t0 = time.perf_counter(); await c.fetch(q); samples.append(ms(t0))
    out["history_list_query"] = summarize(samples)

    samples = []
    for _ in range(30):
        tr = c.transaction(); await tr.start()
        t0 = time.perf_counter()
        await c.execute("insert into agent_session_history (task_description, final_code, created_at) values ($1, $2, now())", "BENCH rollback", "print(1)")
        samples.append(ms(t0))
        await tr.rollback()
    out["insert_in_rolled_back_tx"] = summarize(samples)
    await c.close()
    print(json.dumps(out, indent=1))

asyncio.run(main())
