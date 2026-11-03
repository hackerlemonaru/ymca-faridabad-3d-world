#!/usr/bin/env bash
# Render the verification shots ON THE VPS, in parallel.
#
# WHY: the GitHub Actions route is ~9-10 min of render plus ~2 min of dispatch, polling and
# artifact download, and it cannot be iterated on. The VPS (6 vCPU / 16 GB, no GPU) renders
# the same SwiftShader pass in about the same wall clock, but with a hot npm cache, no
# queue, and `--only` for a single frame in under a minute.
#
# Usage, on the VPS:
#   bash tools/vps_shots.sh              # FAST checkpoint set, 3 workers
#   bash tools/vps_shots.sh full         # all shots at 900x520, 4 workers
#   bash tools/vps_shots.sh fast 4       # FAST set, 4 workers
#
# Results land in media/renders/.
set -uo pipefail
cd "$(dirname "$0")/.."

MODE="${1:-fast}"
WORKERS="${2:-3}"
PORT=5173

fuser -k ${PORT}/tcp >/dev/null 2>&1
sleep 1
python3 -m http.server ${PORT} --bind 127.0.0.1 --directory dist > /tmp/serve.log 2>&1 &
SERVER=$!
sleep 2
curl -sf -o /dev/null http://127.0.0.1:${PORT}/index.html || { echo "server did not come up"; kill $SERVER; exit 1; }

rm -f media/renders/*.png
export FAST=0
[ "$MODE" = "fast" ] && export FAST=1
export SHOT_URL="http://127.0.0.1:${PORT}/?capture=1"

echo "mode=$MODE workers=$WORKERS"
START=$(date +%s)
pids=()
for i in $(seq 0 $((WORKERS - 1))); do
  SHOT_GROUP="$i/$WORKERS" python3 tools/local_shots.py > "/tmp/shot_$i.log" 2>&1 &
  pids+=($!)
done
for p in "${pids[@]}"; do wait "$p"; done
END=$(date +%s)

echo "workers finished in $((END - START))s"
grep -h "PAGEERROR" /tmp/shot_*.log 2>/dev/null | head
ls -1 media/renders/*.png | wc -l | xargs echo "frames:"
kill $SERVER 2>/dev/null
