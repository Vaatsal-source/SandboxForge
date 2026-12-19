"""Docker sandbox timings, measured by calling the sandbox directly (no model, no database).
Run from the backend folder:  python ../benchmarks/sandbox_bench.py
"""
import json, os, sys, time
sys.path.insert(0, os.path.join(os.path.dirname(__file__)))
sys.path.insert(0, os.getcwd())
from _stats import summarize
from src.sandbox.docker_client import DockerSandbox

box = DockerSandbox()
ms = lambda t0: (time.perf_counter() - t0) * 1000
out = {}

for _ in range(3):  # warm-up
    box.execute_code("print(1)", timeout_seconds=20)

samples = []
for _ in range(25):
    t0 = time.perf_counter(); r = box.execute_code("print('hello')", timeout_seconds=20); samples.append(ms(t0))
    assert r["exit_code"] == 0, r
out["trivial_script_no_network"] = summarize(samples)

samples = []
for _ in range(5):
    t0 = time.perf_counter(); r = box.execute_code("import time\nt=time.time()\nwhile time.time()-t<1: pass\nprint('busy 1s')", timeout_seconds=20); samples.append(ms(t0))
out["script_that_burns_1s_cpu"] = summarize(samples)

samples = []
for _ in range(5):
    t0 = time.perf_counter(); r = box.execute_code("from tabulate import tabulate\nprint(tabulate([[1,2]]))", timeout_seconds=60, packages=["tabulate"]); samples.append(ms(t0))
    assert r["exit_code"] == 0, r["stderr"][-300:]
out["with_pip_install_of_a_tiny_package"] = summarize(samples)

t0 = time.perf_counter(); r = box.execute_code("while True: pass", timeout_seconds=5); out["infinite_loop_killed_at_5s_timeout_ms"] = round(ms(t0), 1); out["timed_out_flag"] = r["timed_out"]
r = box.execute_code("x = ' ' * (600 * 1024 * 1024)\nprint('allocated')", timeout_seconds=20)
out["600MB_allocation_exit_code(384MB limit)"] = r["exit_code"]
print(json.dumps(out, indent=1))
