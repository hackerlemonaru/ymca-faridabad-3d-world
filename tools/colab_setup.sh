#!/usr/bin/env bash
# Colab GPU setup for this project — install, authenticate, persist.
#
# WHY: there is no GPU in the build sandbox, and SwiftShader (software WebGL) crashes the
# renderer process on this scene (~2 GB RAM, 18k meshes). Google Colab has free T4 GPUs
# and, since June 2026, an official CLI that drives a runtime from a terminal with no
# browser tab and no Jupyter kernel. That gives us: real GPU renders, Blender bakes,
# Real-ESRGAN upscales, COLMAP solves and splat training — all the things we could not do.
#
# Run:  bash tools/colab_setup.sh
set -uo pipefail

SECRETS_DIR="${HOME}/.secrets.d"
CRED_FILES=(
  "${HOME}/.config/colab-cli/settings.json"
  "${HOME}/.local/share/python_keyring/keyring_pass.cfg"
)

say() { printf '\n\033[1m%s\033[0m\n' "$*"; }

say "1/4  Installing the Colab CLI"
if command -v colab >/dev/null 2>&1; then
  echo "    already installed: $(colab version 2>/dev/null | head -1)"
else
  pip install --quiet "git+https://github.com/googlecolab/google-colab-cli" || {
    echo "    FAILED. Try: pip install google-colab-cli"; exit 1; }
  echo "    installed"
fi

say "2/4  Installing a file-based keyring backend"
# WITHOUT THIS THE TOKEN IS NOT SAVED AT ALL. The CLI stores its OAuth token in the OS
# keyring, and this sandbox has none, so it prints:
#   "Could not read the OAuth token from the OS keyring (No recommended backend...)"
# and every single session would need re-authenticating. keyrings.alt provides a
# file-backed keyring that persists under $HOME.
if python3 -c "import keyring, keyrings.alt" 2>/dev/null; then
  echo "    already installed"
else
  pip install --quiet keyrings.alt || { echo "    FAILED"; exit 1; }
  echo "    installed"
fi
echo "    backend: $(python3 -c 'import keyring;print(keyring.get_keyring().__class__.__name__)' 2>/dev/null)"

say "3/4  Checking authentication"
if colab sessions >/dev/null 2>&1; then
  echo "    already authenticated"
  colab usage 2>/dev/null | head -5 || true
else
  cat <<'EOF'
    NOT authenticated yet. Run this and approve in your own browser:

        colab new --gpu T4 -s ymca

    It prints a URL like:
        https://accounts.google.com/o/oauth2/auth?...&redirect_uri=...

    Open it, sign in with the Google account you want to use, approve, and Google shows
    you a CODE. Paste that code back on the command line where the CLI is waiting.

    IMPORTANT, before you do it:
      * This is standard Google OAuth. You never give anyone your password.
      * The token is cached in PLAINTEXT on this machine by the file keyring. Use a
        throwaway/secondary Google account if that bothers you.
      * You can revoke access any time at https://myaccount.google.com/permissions
EOF
  exit 0
fi

say "4/4  Persisting credentials so a sandbox reset does not log us out"
mkdir -p "$SECRETS_DIR"
chmod 700 "$SECRETS_DIR"
for f in "${CRED_FILES[@]}"; do
  if [ -f "$f" ]; then
    cp -p "$f" "$SECRETS_DIR/$(basename "$f")"
    echo "    backed up $(basename "$f")"
  fi
done
cat > "${SECRETS_DIR}/README.txt" <<EOF
Colab CLI credentials, copied out of their live locations so they survive a reset.

Live locations:
  ~/.config/colab-cli/settings.json
  ~/.local/share/python_keyring/keyring_pass.cfg

Restore after a reset:
  bash tools/colab_creds_restore.sh

Revoke access:
  https://myaccount.google.com/permissions

This directory is git-ignored and must never be committed.
EOF
echo "    restore script: tools/colab_creds_restore.sh"
