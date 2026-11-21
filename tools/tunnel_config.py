#!/usr/bin/env python3
"""Work out what ingress the existing Cloudflare named tunnel already has.

Cloudflare's tunnel configuration lives server-side; the on-disk `config.yml` only mirrors
whatever was uploaded. The token in `C:\\ProgramData\\cloudflared\\token` identifies the
tunnel (account + tunnel id), so this prints the ids and, if a Cloudflare API token is
available, fetches the live configuration so a new hostname can be added without guessing.

    python3 tools/tunnel_config.py
    CF_API_TOKEN=xxx python3 tools/tunnel_config.py --fetch
"""
from __future__ import annotations

import base64
import json
import os
import sys
import urllib.request

# Read from `.secrets.d/cloudflare.env` if present, so the token is never typed on a
# command line (and never lands in shell history or a process listing).
SECRETS = os.path.expanduser("~/ymca-3d-world/.secrets.d/cloudflare.env")


def decode_token(raw: str) -> dict:
    raw = raw.strip()
    if raw.startswith("{"):
        return json.loads(raw)
    pad = "=" * (-len(raw) % 4)
    return json.loads(base64.b64decode(raw + pad))


def fetch_config(account: str, tunnel: str, api_token: str) -> dict:
    url = (f"https://api.cloudflare.com/client/v4/accounts/{account}"
           f"/cfd_tunnel/{tunnel}/configurations")
    req = urllib.request.Request(url, headers={"Authorization": f"Bearer {api_token}"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def main() -> int:
    tok = sys.argv[1] if len(sys.argv) > 1 else os.environ.get("CF_TOKEN", "")
    if not tok:
        print("usage: python3 tools/tunnel_config.py <tunnel-token>")
        return 2
    info = decode_token(tok)
    account, tunnel = info.get("a"), info.get("t")
    print(f"account id : {account}")
    print(f"tunnel id  : {tunnel}")
    print(f"secret     : {'*' * 12} ({len(info.get('s', ''))} chars)")

    api = ""
    if os.path.exists(SECRETS):
        for line in open(SECRETS, encoding="utf-8"):
            if line.startswith("CF_API_TOKEN="):
                api = line.split("=", 1)[1].strip()
    if not api:
        print("\nNo CF_API_TOKEN, so the live ingress cannot be read.")
        print("The tunnel's public hostnames are configured in the Cloudflare dashboard:")
        print(f"  https://one.dash.cloudflare.com -> Networks -> Tunnels -> {tunnel}")
        return 0

    cfg = fetch_config(account, tunnel, api)
    print("\nlive ingress:")
    print(json.dumps(cfg.get("result", {}).get("config", {}), indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
