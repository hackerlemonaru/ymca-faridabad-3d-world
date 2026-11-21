#!/usr/bin/env bash
# Copy the round's review renders up to the HF Space so they can be opened in a browser.
#
# WHY NOT IN GIT: docs/renders carried ~106 MB of committed JPEGs across the history, which
# ballooned .git to 190 MB and ate the workspace snapshot budget — that is what stopped
# screenshots from loading in the UI. The game never reads these files; they are evidence
# for a human, and the Space serves them over HTTP for free.
set -uo pipefail
cd "$(dirname "$0")/.."
SPACE="${HF_SPACE:-crazylemonade/ymca-3d-world}"
set -a; . /home/user/.secrets.env; set +a
python3 -c "import huggingface_hub" 2>/dev/null || pip install -q huggingface_hub
python3 - "$SPACE" <<'PY' || exit 1
import os, sys
from huggingface_hub import HfApi
api = HfApi(token=os.environ["HF_TOKEN"])
api.upload_folder(repo_id=sys.argv[1], repo_type="space", folder_path="docs/renders",
                  path_in_repo="renders", allow_patterns=["*.jpg", "*.png"],
                  commit_message="renders: latest review round")
print("uploaded")
PY
echo "OK — https://crazylemonade-ymca-3d-world.static.hf.space/renders/"
