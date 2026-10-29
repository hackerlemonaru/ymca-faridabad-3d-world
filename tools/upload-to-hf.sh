#!/usr/bin/env bash
# Move heavy, non-runtime assets out of the workspace onto the Hugging Face bucket.
# Usage:  HF_TOKEN=hf_xxx bash tools/upload-to-hf.sh
# Safe: uploads first, verifies with a HEAD, and only then deletes the local copy.
set -euo pipefail

BUCKET="crazylemonade/storage"
REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WS_ROOT="$(cd "$REPO_ROOT/.." && pwd)"
INDEX="$WS_ROOT/links.txt"

: "${HF_TOKEN:?set HF_TOKEN first (needs write access to $BUCKET)}"

FILES=(
  "game-assets/characters/UAL1.glb"
  "game-assets/characters/Xbot.glb"
  "game-assets/characters/Soldier.glb"
  "map-data/ymca_campus_zoom19_uhd.jpg"
  "map-data/ymca_verified_2026_master_map.jpg"
  "map-data/ymca_satellite_context.jpg"
  "map-data/ymca_satellite_annotated_zones.jpg"
  "map-data/ymca_osm_centered_300m.json"
  "map-data/ymca_osm_raw.json"
  "map-data/ymca_osm_labeled_map.jpg"
  "map-data/ymca_world_blueprint.json"
)

upload() {
  local rel="$1" src="$WS_ROOT/$rel"
  [ -f "$src" ] || { echo "skip (missing): $rel"; return; }
  local url="https://huggingface.co/buckets/$BUCKET/resolve/archived/$rel"
  echo "-> $rel  ($(du -h "$src" | cut -f1))"
  curl -sSf -X PUT \
    -H "Authorization: Bearer $HF_TOKEN" \
    -H "Content-Type: application/octet-stream" \
    --data-binary "@$src" "$url" >/dev/null
  local code
  code=$(curl -s -o /dev/null -w '%{http_code}' -I -H "Authorization: Bearer $HF_TOKEN" "$url")
  if [ "$code" = "200" ]; then
    echo "$url" >> "$INDEX"
    rm -f "$src"
    echo "   uploaded + verified, local copy removed"
  else
    echo "   VERIFY FAILED (http $code) - keeping local copy" >&2
  fi
}

for f in "${FILES[@]}"; do upload "$f"; done
echo "done. URLs appended to $INDEX"
