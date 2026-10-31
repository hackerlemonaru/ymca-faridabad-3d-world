#!/usr/bin/env bash
# Restore Colab CLI credentials after a sandbox reset.
# Tokens live in ~/.secrets.d/ (git-ignored, outside the repo).
set -uo pipefail
SRC="${HOME}/.secrets.d"

if [ ! -d "$SRC" ]; then
  echo "No $SRC — nothing to restore. Re-authenticate: bash tools/colab_setup.sh"
  exit 1
fi

mkdir -p "${HOME}/.config/colab-cli" "${HOME}/.local/share/python_keyring"
chmod 700 "${HOME}/.config/colab-cli" "${HOME}/.local/share/python_keyring"

restored=0
for f in settings.json keyring_pass.cfg; do
  if [ -f "$SRC/$f" ]; then
    case "$f" in
      settings.json)      cp -p "$SRC/$f" "${HOME}/.config/colab-cli/$f" ;;
      keyring_pass.cfg)   cp -p "$SRC/$f" "${HOME}/.local/share/python_keyring/$f" ;;
    esac
    chmod 600 "${HOME}/.config/colab-cli/$f" 2>/dev/null
    chmod 600 "${HOME}/.local/share/python_keyring/$f" 2>/dev/null
    echo "restored $f"
    restored=$((restored+1))
  fi
done

if [ "$restored" -eq 0 ]; then
  echo "nothing found in $SRC — re-authenticate with: bash tools/colab_setup.sh"
  exit 1
fi

if colab status >/dev/null 2>&1 || colab sessions >/dev/null 2>&1; then
  echo "credentials work — 'colab sessions' responded"
else
  echo "credentials restored but the CLI did not accept them; you may need to re-auth"
  exit 1
fi
