"""How much memory can a sandboxed script really use? The container is created with mem_limit=384m.
Run from the backend folder on the server:  python ../benchmarks/mem_probe.py
"""
import os, sys
sys.path.insert(0, os.getcwd())
from src.sandbox.docker_client import DockerSandbox

box = DockerSandbox()
for mb in (300, 500, 700, 900):
    code = f"x = bytearray({mb} * 1024 * 1024)\nfor i in range(0, len(x), 4096):\n    x[i] = 1\nprint('ok {mb}MB')\n"
    r = box.execute_code(code, timeout_seconds=40)
    print(f"allocate and touch {mb:4d} MB -> exit code {r['exit_code']:>4}  {r['stdout'].strip() or '(killed)'}")
