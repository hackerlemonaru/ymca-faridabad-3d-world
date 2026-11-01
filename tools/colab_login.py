#!/usr/bin/env python3
"""
COLAB LOGIN — two commands, no web page, no console.

    python3 tools/colab_login.py link
        prints ONE Google link. Open it, sign in, approve.

    python3 tools/colab_login.py code <THE CODE GOOGLE SHOWS>
        exchanges it and stores the token where the Colab CLI reads it.

That is the whole thing. Afterwards `colab new --gpu T4 -s ymca` works.

Why not just run `colab new`? Because its own login flow prints a link and then waits on
`input()` in a terminal, and you do not have a terminal into this sandbox — the preview is
a browser. This script does exactly the same OAuth flow, split into two steps you can
drive from chat.

The client config is your own OAuth client at ~/.colab-cli-oauth-config.json. The CLI's
bundled one is blocked by Google (`invalid_client`), which is what started all of this.
"""

from __future__ import annotations

import base64
import hashlib
import json
import os
import secrets
import shutil
import sys
import urllib.error
import urllib.parse
import urllib.request

CONFIG = os.path.expanduser("~/.colab-cli-oauth-config.json")
STATE = os.path.expanduser("~/.colab-login-state.json")
TOKEN_URI = "https://oauth2.googleapis.com/token"
REDIRECT = "https://sdk.cloud.google.com/applicationdefaultauthcode.html"
KEYRING_SERVICE = "google-colab-cli"
KEYRING_USERNAME = "oauth_token"

SCOPES = [
    "openid",
    "https://www.googleapis.com/auth/userinfo.profile",
    "https://www.googleapis.com/auth/userinfo.email",
    "https://www.googleapis.com/auth/cloud-platform",
    "https://www.googleapis.com/auth/colaboratory",
    "https://www.googleapis.com/auth/drive.file",
]


def b64url(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).decode().rstrip("=")


def load_client() -> dict:
    if not os.path.exists(CONFIG):
        sys.exit(f"no client config at {CONFIG} — paste the OAuth JSON into the console first")
    cfg = json.load(open(CONFIG))
    section = cfg.get("web") or cfg.get("installed")
    if not section:
        sys.exit("client config has no 'web' or 'installed' section")
    return section


def cmd_link() -> None:
    cfg = load_client()
    verifier = b64url(secrets.token_bytes(48))
    challenge = b64url(hashlib.sha256(verifier.encode()).digest())
    json.dump(
        {"verifier": verifier, "challenge": challenge, "client_id": cfg["client_id"]},
        open(STATE, "w"),
    )
    os.chmod(STATE, 0o600)

    params = {
        "client_id": cfg["client_id"],
        "redirect_uri": REDIRECT,
        "response_type": "code",
        "scope": " ".join(SCOPES),
        "access_type": "offline",
        "prompt": "consent",
        "include_granted_scopes": "true",
        "code_challenge": challenge,
        "code_challenge_method": "S256",
    }
    url = "https://accounts.google.com/o/oauth2/auth?" + urllib.parse.urlencode(params)

    print("1. Open this, sign in, approve:\n")
    print(url)
    print(
        "\n2. Google then shows a page with a code like 4/0AX4XfW...\n"
        "3. Paste it here:\n\n"
        "   python3 tools/colab_login.py code PASTE_CODE_HERE\n"
    )


def cmd_code(code: str) -> None:
    cfg = load_client()
    if "code=" in code:  # they pasted the whole redirect URL
        code = urllib.parse.parse_qs(urllib.parse.urlparse(code).query).get("code", [code])[0]
    code = code.strip()

    verifier = None
    if os.path.exists(STATE):
        verifier = json.load(open(STATE)).get("verifier")

    body = {
        "client_id": cfg["client_id"],
        "client_secret": cfg["client_secret"],
        "code": code,
        "grant_type": "authorization_code",
        "redirect_uri": REDIRECT,
    }
    if verifier:
        body["code_verifier"] = verifier

    req = urllib.request.Request(
        TOKEN_URI,
        data=urllib.parse.urlencode(body).encode(),
        headers={"Content-Type": "application/x-www-form-urlencoded"},
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            tok = json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        detail = e.read().decode()[:400]
        hint = ""
        if "invalid_grant" in detail:
            hint = (
                "\n\nThe code is single-use and lasts about 10 minutes. If it has been used "
                "or has expired, run `link` again for a fresh one."
            )
        elif "invalid_client" in detail:
            hint = "\n\nThe client id/secret in the config is not accepted. Re-paste the JSON."
        sys.exit(f"exchange failed ({e.code}): {detail}{hint}")

    if "refresh_token" not in tok:
        sys.exit(
            "Google returned no refresh_token, so the login would expire within the hour. "
            "Remove the app at https://myaccount.google.com/permissions and run `link` again."
        )

    creds = {
        "token": tok["access_token"],
        "refresh_token": tok["refresh_token"],
        "token_uri": TOKEN_URI,
        "client_id": cfg["client_id"],
        "client_secret": cfg["client_secret"],
        "scopes": tok.get("scope", " ".join(SCOPES)).split(" "),
        "universe": "googleapis.com",
        "account": "",
    }

    import keyring

    keyring.set_password(KEYRING_SERVICE, KEYRING_USERNAME, json.dumps(creds))
    if keyring.get_password(KEYRING_SERVICE, KEYRING_USERNAME) != json.dumps(creds):
        sys.exit("token written but read-back did not match — keyring problem")

    email = ""
    try:
        rq = urllib.request.Request(
            "https://www.googleapis.com/oauth2/v3/userinfo",
            headers={"Authorization": f"Bearer {tok['access_token']}"},
        )
        with urllib.request.urlopen(rq, timeout=15) as r:
            email = json.loads(r.read().decode()).get("email", "")
    except Exception:  # noqa: BLE001
        pass

    try:
        os.remove(STATE)
    except OSError:
        pass

    # BACK THE TOKEN UP OUTSIDE ~/.local. keyrings.alt keeps its file under
    # ~/.local/share/python_keyring, and the workspace snapshot explicitly excludes
    # `~/.local`, so every sandbox reset silently destroys the Colab login and costs
    # another consent-code round trip. .secrets.d is inside /home/user and persists.
    backup = os.path.expanduser("~/.secrets.d")
    os.makedirs(backup, mode=0o700, exist_ok=True)
    src = os.path.expanduser("~/.local/share/python_keyring/keyring_pass.cfg")
    if os.path.exists(src):
        shutil.copy2(src, os.path.join(backup, "keyring_pass.cfg"))
        os.chmod(os.path.join(backup, "keyring_pass.cfg"), 0o600)
        print(f"backed up the token file to {backup}/keyring_pass.cfg")

    print(f"signed in{f' as {email}' if email else ''}")
    print(f"stored in keyring: {KEYRING_SERVICE}/{KEYRING_USERNAME}")
    print("\nnext:  colab new --gpu T4 -s ymca")


def main() -> None:
    if len(sys.argv) < 2 or sys.argv[1] not in ("link", "code"):
        print(__doc__)
        sys.exit(1)
    if sys.argv[1] == "link":
        cmd_link()
    else:
        if len(sys.argv) < 3:
            sys.exit("usage: python3 tools/colab_login.py code <CODE>")
        cmd_code(sys.argv[2])


if __name__ == "__main__":
    main()
