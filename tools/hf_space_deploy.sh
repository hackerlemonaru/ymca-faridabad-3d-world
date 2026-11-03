#!/usr/bin/env bash
# Deploy the built game to the Hugging Face Space (the public play URL).
#
#   https://crazylemonade-ymca-3d-world.static.hf.space/index.html
#   https://ymca-game.jc-bose.workers.dev/index.html     (Cloudflare Worker in front)
#
# A static Space is served straight from the repo by HF's CDN — no container, no build,
# no cold start. That is why it suits this project: the app is a single Vite bundle plus
# loose asset folders, and it never needs a server.
#
# NOTE the `.static.` in the hostname. `crazylemonade-ymca-3d-world.hf.space` 404s for a
# static SDK Space; only the `.static.hf.space` subdomain serves the files.
#
# WHAT WENT WRONG ONCE, AND WHY THIS SCRIPT IS PARANOID NOW
# A missing `huggingface_hub` made the upload heredoc die with a traceback, but
# `set -uo pipefail` does not abort on a failed command here, so the script carried on to
# step 3, curl'd the OLD index.html, got a 200, and printed a happy green "200". The site
# kept serving a stale bundle for a whole round of work. A status code proves nothing:
# the Space cheerfully serves whatever build it already had.
#
# So now: the upload is a hard stop, and verification compares the actual bundle hash in
# the live index.html against the one just built.
set -uo pipefail
cd "$(dirname "$0")/.."
SPACE="${HF_SPACE:-crazylemonade/ymca-3d-world}"

say() { printf '\n\033[1m%s\033[0m\n' "$*"; }
fail() { printf '\n\033[31m%s\033[0m\n' "$*"; exit 1; }

say "1/3 build"
npm run build || fail "build failed"

say "2/3 upload dist -> $SPACE"
set -a; . /home/user/.secrets.env; set +a

# Preflight the dependency explicitly: inside a heredoc its absence is easy to swallow.
python3 -c "import huggingface_hub" 2>/dev/null \
  || { echo "huggingface_hub missing — installing"; pip install -q huggingface_hub; }
python3 -c "import huggingface_hub" 2>/dev/null || fail "huggingface_hub unavailable"

python3 - "$SPACE" <<'PY'
import os, sys, time
from huggingface_hub import HfApi

space = sys.argv[1]
api = HfApi(token=os.environ["HF_TOKEN"])
t0 = time.time()
api.upload_folder(
    repo_id=space,
    repo_type="space",
    folder_path="dist",
    commit_message="deploy: " + os.popen("git rev-parse --short HEAD").read().strip(),
)
print("uploaded in %.1fs" % (time.time() - t0))
PY
[ $? -eq 0 ] || fail "UPLOAD FAILED — the live site is still serving the previous build"

say "3/3 verify"
URL="https://${SPACE%/*}-${SPACE#*/}.static.hf.space/index.html"
URL=$(echo "$URL" | tr '[:upper:]' '[:lower:]' | tr '_' '-')

# The hash of the bundle we just built, straight out of dist/index.html.
LOCAL_JS=$(grep -o 'assets/index-[A-Za-z0-9_-]*\.js' dist/index.html | head -1)
[ -n "$LOCAL_JS" ] || fail "could not read the bundle name out of dist/index.html"
echo "built:  $LOCAL_JS"

# The CDN edge can hold the previous index.html for a little while, so retry for a bit
# rather than reporting a flake as a failure.
LIVE_JS=""
for i in $(seq 1 10); do
  sleep 6
  code=$(curl -sL -o /tmp/_live_index.html -w '%{http_code}' "$URL?cb=$RANDOM")
  LIVE_JS=$(grep -o 'assets/index-[A-Za-z0-9_-]*\.js' /tmp/_live_index.html 2>/dev/null | head -1)
  echo "try $i: http $code  live: ${LIVE_JS:-<none>}"
  [ "$LIVE_JS" = "$LOCAL_JS" ] && break
done

[ "$LIVE_JS" = "$LOCAL_JS" ] && say "OK — live build matches: $LIVE_JS" \
  || fail "STALE DEPLOY — built $LOCAL_JS but the site serves ${LIVE_JS:-<nothing>}"

# The Cloudflare Worker caches HTML for 120 s; report what it is serving so a stale
# preview after a successful deploy is obvious rather than mysterious.
WORKER="https://ymca-game.jc-bose.workers.dev/index.html"
W_JS=$(curl -s "$WORKER?cb=$RANDOM" | grep -o 'assets/index-[A-Za-z0-9_-]*\.js' | head -1)
echo "worker: ${W_JS:-<none>}   (HTML is cached 120 s at the edge)"
[ "$W_JS" = "$LOCAL_JS" ] || echo "  ^ if this is the old build, wait two minutes — the Worker TTL has not expired yet"
