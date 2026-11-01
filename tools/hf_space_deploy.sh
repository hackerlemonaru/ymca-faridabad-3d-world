#!/usr/bin/env bash
# Deploy the built game to the Hugging Face Space (the public play URL).
#
#   https://crazylemonade-ymca-3d-world.static.hf.space/index.html
#
# A static Space is served straight from the repo by HF's CDN — no container, no build,
# no cold start. That is why it suits this project: the app is a single Vite bundle plus
# loose asset folders, and it never needs a server.
#
# NOTE the `.static.` in the hostname. `crazylemonade-ymca-3d-world.hf.space` 404s for a
# static SDK Space; only the `.static.hf.space` subdomain serves the files.
set -uo pipefail
cd "$(dirname "$0")/.."
SPACE="${HF_SPACE:-crazylemonade/ymca-3d-world}"

say() { printf '\n\033[1m%s\033[0m\n' "$*"; }

say "1/3 build"
npm run build || { echo "build failed"; exit 1; }

say "2/3 upload dist -> $SPACE"
set -a; . /home/user/.secrets.env; set +a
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

say "3/3 verify"
URL="https://${SPACE%/*}-${SPACE#*/}.static.hf.space/index.html"
URL=$(echo "$URL" | tr '[:upper:]' '[:lower:]' | tr '_' '-')
sleep 5
code=$(curl -sL -o /dev/null -w '%{http_code}' "$URL")
echo "$code  $URL"
[ "$code" = "200" ] || echo "WARNING: expected 200 — give the CDN a minute and retry"
