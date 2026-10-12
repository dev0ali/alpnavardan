#!/usr/bin/env bash
# Ensures the Next.js dev server is up on :3000 (sandbox reaps it between calls).
cd /home/z/my-project
if curl -s -o /dev/null --max-time 2 http://localhost:3000/; then
  echo "dev: already up"
  exit 0
fi
setsid nohup bun run dev > /home/z/my-project/dev.log 2>&1 < /dev/null &
for i in $(seq 1 40); do
  if curl -s -o /dev/null --max-time 2 http://localhost:3000/; then
    echo "dev: started (waited ${i}x0.7s)"
    exit 0
  fi
  sleep 0.7
done
echo "dev: FAILED to start"; tail -20 /home/z/my-project/dev.log; exit 1
