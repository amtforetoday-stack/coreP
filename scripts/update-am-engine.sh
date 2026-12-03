#!/bin/sh
# Refresh the pinned copy of Vichaya's AM Core Perf scripts from the live dashboard.
# Run when the Core Performance page says the dashboard logic changed, then commit vendor/am-core-perf.
set -e
cd "$(dirname "$0")/../vendor/am-core-perf"
BASE=https://foretoday-dashboard.vichaya.workers.dev
for f in staff shared departures am-core-perf; do curl -fsS -o "$f.js" "$BASE/js/$f.js"; done
curl -fsS "$BASE/am-core-perf" | python3 -c "import re,sys; sys.stdout.write(re.sub(r'<script\b[\s\S]*?</script>', '', sys.stdin.read()))" > page.html
shasum -a 256 *.js
