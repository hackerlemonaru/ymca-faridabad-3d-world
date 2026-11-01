#!/usr/bin/env python3
"""Restore the untracked asset library from the Hugging Face Space mirror.

The CC0 texture/HDRI/model library (`game-assets/`, 46 MB) and the reference photos
(`reference-images/`) are deliberately NOT in git: 46 MB of binaries re-committed on every
tweak is what pushed the workspace snapshot over its ~128 MB cap in the first place.

They live in two places instead:
  * /tmp/ymca-assets  — local stash, instant, but volatile (see tools/assets_pull.sh)
  * the HF Space repo — authoritative mirror; this script pulls from there

Used by .github/workflows/render.yml before `npm run build`, because a checkout alone no
longer contains the textures and every frame would render untextured.

    python3 tools/hf_assets_pull.py            # pull whatever is missing
    python3 tools/hf_assets_pull.py --force    # re-pull everything
"""
from __future__ import annotations

import argparse
import os
import shutil
import sys
from pathlib import Path

try:
    from huggingface_hub import HfApi, hf_hub_download
except ImportError:
    sys.exit("missing dependency: pip install huggingface_hub")

SPACE = os.environ.get("HF_SPACE", "crazylemonade/ymca-3d-world")
PREFIXES = ("game-assets/", "reference-images/")
ROOT = Path(__file__).resolve().parent.parent


def load_token() -> str | None:
    tok = os.environ.get("HF_TOKEN")
    if tok:
        return tok
    secrets = Path("/home/user/.secrets.env")
    if secrets.exists():
        for line in secrets.read_text().splitlines():
            if line.startswith("HF_TOKEN="):
                return line.split("=", 1)[1].strip().strip('"').strip("'")
    return None


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--force", action="store_true")
    args = ap.parse_args()

    token = load_token()
    api = HfApi(token=token)
    files = api.list_repo_files(SPACE, repo_type="space")
    want = [f for f in files if f.startswith(PREFIXES)]

    done = 0
    for rel in want:
        dest = ROOT / rel
        if dest.exists() and dest.stat().st_size > 0 and not args.force:
            done += 1
            continue
        dest.parent.mkdir(parents=True, exist_ok=True)
        src = hf_hub_download(SPACE, rel, repo_type="space", token=token)
        shutil.copyfile(src, dest)
        done += 1
    print(f"assets present: {done}/{len(want)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
