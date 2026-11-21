#!/usr/bin/env bash
# Copy the round's review renders up to the HF Space so they can be looked at in a browser.
#
# WHY NOT IN GIT: docs/renders held ~106 MB of committed JPEGs across the history, which
# ballooned .git and ate the workspace snapshot budget. The game does not read these files;
# they are evidence for a human. The Space serves them over HTTP for free.
set -uo pipefail
cd "$(dirname "$0")/.."
SPACE="${HF_SPACE:-crazylemonade/ymca-3d-world}"
command -v huggingface-cli >/dev/null || { echo "huggingface-cli missing"; exit 1; }
huggingface-cli upload "$SPACE" docs/renders renders --repo-type space --include "*.jpg" || exit 1
echo "OK — renders live at https://crazylemonade-ymca-3d-world.static.hf.space/renders/"
