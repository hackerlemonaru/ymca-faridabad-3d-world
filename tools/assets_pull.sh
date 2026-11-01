#!/usr/bin/env bash
# Bring the offloaded asset folders back.
#
# Order of preference, cheapest first:
#   1. /tmp/ymca-assets  — instant, survives as long as the sandbox does
#   2. git working copy  — `git checkout` (the files are tracked; a fresh clone has them)
#   3. Hugging Face bucket — the authoritative mirror; needs HF_TOKEN in .secrets.env
set -uo pipefail
cd "$(dirname "$0")/.."
STASH="${YMCA_ASSET_STASH:-/tmp/ymca-assets}"
DIRS=(game-assets reference-images)

say() { printf '\033[1m%s\033[0m\n' "$*"; }

for d in "${DIRS[@]}"; do
  if [ -d "$d" ] && [ ! -L "$d" ] && [ -n "$(ls -A "$d" 2>/dev/null)" ]; then
    echo "$d: already present ($(du -sh "$d" | cut -f1))"
    continue
  fi

  if [ -d "$STASH/$d" ] && [ -n "$(ls -A "$STASH/$d" 2>/dev/null)" ]; then
    say "$d: relinking to $STASH/$d"
    [ -L "$d" ] && rm -f "$d"
    ln -s "$STASH/$d" "$d"
    continue
  fi

  # Not in /tmp: drop the symlink, clear skip-worktree, let git restore from the index.
  say "$d: restoring from git"
  [ -L "$d" ] && rm -f "$d"
  git ls-files -z -- "$d" | xargs -0 -r git update-index --no-skip-worktree
  if git checkout -- "$d" 2>/dev/null && [ -n "$(ls -A "$d" 2>/dev/null)" ]; then
    echo "  restored $(du -sh "$d" | cut -f1) from git"
    continue
  fi

  # Last resort: pull from the HF bucket.
  say "$d: pulling from the HF bucket"
  set -a; . /home/user/.secrets.env; set +a
  python3 tools/hf_media_sync.py pull "$d" || echo "  pull failed — check HF_TOKEN"
done

say "present:"
du -sh game-assets reference-images 2>/dev/null
