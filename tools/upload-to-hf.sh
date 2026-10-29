#!/usr/bin/env bash
# Archive heavy, non-runtime assets to Hugging Face and free workspace space.
#
# Usage:
#   set -a; . /home/user/.secrets.env; set +a
#   bash tools/upload-to-hf.sh
#
# Safe by construction: uploads via huggingface_hub, re-reads the remote tree,
# compares byte sizes, and only deletes the local copy once they match.
#
# NOTE: the files listed below were already archived and deleted in the last
# cleanup pass (see ../links.txt section 3). If they are absent this exits 0.
set -euo pipefail

HF_REPO="${HF_REPO:-crazylemonade/ymca-3d-assets}"   # private dataset repo
REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WS_ROOT="$(cd "$REPO_ROOT/.." && pwd)"

: "${HF_TOKEN:?set HF_TOKEN first (needs repo.write on ${HF_REPO})}"

export WS_ROOT HF_REPO HF_TOKEN

python3 <<'PY'
import os, sys
from huggingface_hub import HfApi

ws = os.environ["WS_ROOT"]
repo = os.environ["HF_REPO"]
api = HfApi(token=os.environ["HF_TOKEN"])

CANDIDATES = [
    "game-assets/characters/UAL1.glb",
    "game-assets/characters/Xbot.glb",
    "game-assets/characters/Soldier.glb",
]

todo = [f for f in CANDIDATES if os.path.isfile(os.path.join(ws, f))]
if not todo:
    print("nothing to upload - these files are already archived (see links.txt section 3)")
    sys.exit(0)


def remote_sizes():
    return {
        f.rfilename: f.size
        for f in api.list_repo_tree(repo, repo_type="dataset", recursive=True)
        if hasattr(f, "size") and f.size is not None
    }


api.create_repo(repo_id=repo, repo_type="dataset", private=True, exist_ok=True)
remote = remote_sizes()

for rel in todo:
    src = os.path.join(ws, rel)
    size = os.path.getsize(src)
    if remote.get(rel) == size:
        print(f"already archived: {rel}")
    else:
        print(f"uploading {rel} ({size / 1e6:.1f} MB)")
        api.upload_file(
            path_or_fileobj=src,
            path_in_repo=rel,
            repo_id=repo,
            repo_type="dataset",
            commit_message=f"add {os.path.basename(rel)}",
        )
        remote = remote_sizes()

    if remote.get(rel) == size:
        os.remove(src)
        print("   verified + removed local copy")
    else:
        print(f"   VERIFY FAILED (remote={remote.get(rel)} local={size}) - keeping local copy")

print(f"\nsource: https://huggingface.co/datasets/{repo}")
PY
