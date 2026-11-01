#!/usr/bin/env bash
# Keep the big asset folders OFF the workspace snapshot, without losing them.
#
# WHY THIS EXISTS
# The workspace snapshot is capped (around 128 MB / 10k files). game-assets is 46 MB,
# reference-images 16 MB, dist 52 MB. Over the cap, new files silently stop persisting —
# which is exactly what "the workspace isn't saving more files" means.
#
# THE TRICK
# The assets stay TRACKED in git (so a clone is still complete) and mirrored on the
# Hugging Face bucket (so they can be fetched fast anywhere), but the working copy lives
# in /tmp, which is not part of the snapshot. Each tracked path gets the git
# `skip-worktree` bit, so git reports a clean tree even though the files are not there.
# A single symlink in the repo keeps `npm run dev` working unchanged.
#
#   bash tools/assets_offload.sh        # move assets to /tmp, symlink, skip-worktree
#   bash tools/assets_pull.sh           # bring them back (from /tmp, git, or HF)
set -uo pipefail
cd "$(dirname "$0")/.."
REPO="$PWD"
STASH="${YMCA_ASSET_STASH:-/tmp/ymca-assets}"
DIRS=(game-assets reference-images)

say() { printf '\033[1m%s\033[0m\n' "$*"; }

mkdir -p "$STASH"

for d in "${DIRS[@]}"; do
  if [ -L "$d" ]; then
    echo "$d is already a symlink -> $(readlink "$d")"
    continue
  fi
  if [ ! -d "$d" ]; then
    echo "$d is missing — run tools/assets_pull.sh first"
    continue
  fi
  say "moving $d ($(du -sh "$d" | cut -f1)) to $STASH"
  rm -rf "$STASH/$d"
  mv "$d" "$STASH/$d"
  ln -s "$STASH/$d" "$d"
  # Hide the (now absent) working copies from git so the tree stays clean.
  git ls-files -z -- "$d" | xargs -0 -r git update-index --skip-worktree
done

say "workspace after offload"
du -sh "$REPO" "$STASH" 2>/dev/null
