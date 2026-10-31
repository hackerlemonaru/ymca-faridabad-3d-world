#!/usr/bin/env bash
# GPU render of the B12 building on a Colab VM, end to end.
#
# WHAT LEARNS FROM WHAT FAILED:
#   * `colab exec` runs a PYTHON FILE IN A KERNEL. It has no positional command argument
#     and it cannot run shell commands; `-f` is a LOCAL path that gets uploaded to the
#     kernel. So the whole pipeline lives in tools/colab_readpixels.py.
#   * page.screenshot() on this VM returns a near-black frame: Chromium's compositor and
#     the WebGL surface are in different processes under SwiftShader. The capture script
#     therefore renders explicitly and reads the drawing buffer back with gl.readPixels.
#   * A session can only be created once. `colab new` while one exists fails with
#     "Allocation refused (precondition failed)", so this reuses a live session.
#   * `colab exec --env` does not reliably reach the kernel, so the shot list is uploaded
#     as /content/shots.json instead.
#
# Usage:  bash tools/colab_render.sh [T4] [--keep] [--only name]
set -uo pipefail
cd "$(dirname "$0")/.."

GPU="${1:-T4}"
SESSION="${COLAB_SESSION:-ymca}"
KEEP=0
ONLY=""
shift || true
while [[ $# -gt 0 ]]; do
  case "$1" in
    --keep) KEEP=1 ;;
    --only) ONLY="$2"; shift ;;
  esac
  shift
done

say() { printf '\n\033[1m== %s\033[0m\n' "$*"; }

say "1/5 build the site"
npm run build >/dev/null || { echo "build failed"; exit 1; }
tar -czf /tmp/dist.tgz -C dist .

say "2/5 session"
if ! colab sessions 2>/dev/null | grep -q "\[$SESSION\]"; then
  colab new --gpu "$GPU" -s "$SESSION" || { echo "could not start a session"; exit 1; }
else
  echo "reusing live session [$SESSION]"
fi

say "3/5 upload the build"
colab upload -s "$SESSION" /tmp/dist.tgz /content/dist.tgz

say "4/5 render"
# Shot list: edit tools/render_shots.mjs, which is the single source of truth for views.
node -e '
  const fs = require("fs");
  const src = fs.readFileSync("tools/render_shots.mjs", "utf8");
  const m = src.match(/^const SHOTS = (\[[\s\S]*?\n\]);/m);
  const shots = eval(m[1]).map(({ name, pos, look }) => ({ name, pos, look }));
  fs.writeFileSync("/tmp/shots.json", JSON.stringify(shots, null, 1));
  console.log(shots.length + " shots -> /tmp/shots.json");
'
if [[ -n "$ONLY" ]]; then
  node -e '
    const fs = require("fs");
    const s = JSON.parse(fs.readFileSync("/tmp/shots.json", "utf8"));
    fs.writeFileSync("/tmp/shots.json",
      JSON.stringify(s.filter((x) => x.name.includes(process.argv[1])), null, 1));
  ' "$ONLY"
fi
colab upload -s "$SESSION" /tmp/shots.json /content/shots.json
colab exec -s "$SESSION" -f tools/colab_readpixels.py --timeout 1700

say "5/5 download"
mkdir -p media/renders
colab download -s "$SESSION" /content/renders.tgz /tmp/renders.tgz
tar -xzf /tmp/renders.tgz -C media/renders
ls -l media/renders/*.png | tail -20

if [[ $KEEP -eq 0 ]]; then
  say "stopping the session (compute units are billed)"
  colab stop -s "$SESSION"
else
  say "session [$SESSION] left running"
fi
