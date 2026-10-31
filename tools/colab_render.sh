#!/usr/bin/env bash
# Render this project's scene on a Colab GPU, pull the stills back, release the VM.
#
# The problem it solves: this sandbox has no GPU, and software WebGL (ANGLE/SwiftShader)
# dies on the scene — 18,383 meshes batched to 714 draw calls, ~50 1k textures, in 2 GB of
# RAM. Chromium reaches "world ready" and then the renderer process is killed on the first
# real frame. So the only way to actually LOOK at the build is a GPU.
#
# What this does, in order:
#   1. build the site locally (vite produces a static dist/)
#   2. provision a Colab VM with a GPU
#   3. install Chrome + xvfb there
#   4. serve dist/ and run tools/render_shots.mjs against it
#   5. download the PNGs, then stop the VM
#
# A VM left running burns compute units. The script always stops it, including on error.
#
# Usage:
#   bash tools/colab_render.sh              # T4
#   bash tools/colab_render.sh A100         # bigger (needs Pro)
#   bash tools/colab_render.sh T4 --keep    # leave the session up for interactive work
set -uo pipefail

GPU="${1:-T4}"
KEEP="${2:-}"
SESSION="ymca"
OUT="media/renders"

cleanup() {
  if [ "$KEEP" != "--keep" ]; then
    echo "stopping session ${SESSION}…"
    colab stop -s "$SESSION" >/dev/null 2>&1 || true
  else
    echo "session ${SESSION} left running (--keep). Connect with: colab console -s ${SESSION}"
    echo "REMEMBER TO STOP IT: colab stop -s ${SESSION}"
  fi
}
trap cleanup EXIT

echo "1/5  building the site"
npm run build || { echo "build failed"; exit 1; }

echo "2/5  provisioning Colab ${GPU}"
# Reuse a live session if one is already up. Free Colab allows one GPU runtime, so a
# blind `colab new` fails with "Allocation refused" whenever a session exists.
if colab sessions 2>/dev/null | grep -q "\[${SESSION}\]"; then
  echo "     reusing the existing '${SESSION}' session"
else
  colab new --gpu "$GPU" -s "$SESSION" || { echo "could not get a ${GPU} runtime"; exit 1; }
fi
colab status -s "$SESSION" || true

echo "3/5  installing browser + xvfb on the VM"
colab exec -s "$SESSION" --timeout 900 -- \
  'sudo apt-get update -qq && sudo apt-get install -y -qq xvfb libnss3 libatk1.0-0 \
   libatk-bridge2.0-0 libcups2 libdrm2 libxkbcommon0 libxcomposite1 libxdamage1 \
   libxfixes3 libxrandr2 libgbm1 libpango-1.0-0 libcairo2 libasound2 > /dev/null && \
   nvidia-smi && python3 -m pip install -q playwright && \
   python3 -m playwright install chromium' || { echo "VM setup failed"; exit 1; }

echo "4/5  uploading the build and the shot script"
colab exec -s "$SESSION" --timeout 300 -- 'mkdir -p /content/ymca'
colab upload -s "$SESSION" "$(pwd)/dist"         /content/ymca/dist         || exit 1
colab upload -s "$SESSION" "$(pwd)/tools/render_shots.mjs" /content/ymca/render_shots.mjs || exit 1
colab upload -s "$SESSION" "$(pwd)/package.json"  /content/ymca/package.json || true

echo "5/5  rendering on the GPU"
# --use-gl=angle with the real GL backend: on a Colab T4 this is hardware GL, not SwiftShader
colab exec -s "$SESSION" --timeout 1800 -- '
set -e
cd /content/ymca
python3 -m http.server 8080 --directory dist > /tmp/srv.log 2>&1 &
sleep 2
node render_shots.mjs \
  --url http://127.0.0.1:8080/ \
  --out /content/ymca/renders \
  --w 1600 --h 900 \
  --args "--use-gl=angle --use-angle=gl --no-sandbox"
tar czf /content/ymca/renders.tgz -C /content/ymca renders
' || { echo "render failed on the VM"; exit 1; }

mkdir -p "$OUT"
colab download -s "$SESSION" /content/ymca/renders.tgz "$(pwd)/${OUT}/" || exit 1
tar xzf "${OUT}/renders.tgz" -C "$OUT" && rm -f "${OUT}/renders.tgz"
echo
echo "renders in ${OUT}:"
ls -la "$OUT"/*.png 2>/dev/null | tail -20
