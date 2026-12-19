#!/usr/bin/env bash
# Time from launching a second backend instance (spare port 8002) until /health answers. Includes imports,
# the Docker connection and the database schema check. Run on the server from the backend folder.
cd /opt/sandboxforge/backend
for i in 1 2 3 4 5; do
  t0=$(date +%s.%N)
  sudo -u sandboxforge .venv/bin/python -W ignore -m uvicorn src.main:app --port 8002 >/dev/null 2>&1 &
  pid=$!
  until curl -s -o /dev/null --max-time 1 http://127.0.0.1:8002/health; do sleep 0.05; done
  t1=$(date +%s.%N)
  printf "run %d: %.2f s\n" $i "$(echo "$t1 - $t0" | bc)"
  sudo pkill -f "uvicorn src.main:app --port 8002"; sleep 1
done
