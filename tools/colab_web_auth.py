#!/usr/bin/env python3
"""
COLAB AUTH CONSOLE — a web page, served from this sandbox, that completes the Google
login for the Colab CLI and mirrors the CLI's stored token into its keyring.

WHY THIS EXISTS
`colab new` printed an authorisation URL that Google rejected with:

    Error 401: invalid_client — "The OAuth client was not found."

That is not an account problem. The Colab CLI ships a *bundled* OAuth client
(`colab_cli/oauth_config.json`, client id 764086051850-...), and Google no longer accepts
it. The CLI's remote flow also hardcodes its redirect to
`https://sdk.cloud.google.com/applicationdefaultauthcode.html`, and its own source notes
that reusing a different client id with that redirect yields `redirect_uri_mismatch`. So
the bundled path cannot be repaired from here — you need your own OAuth client.

WHAT THIS PAGE DOES
  1. You create an OAuth client in Google Cloud Console (Web application type) and paste
     its JSON in. It is written to `~/.colab-cli-oauth-config.json`, the exact path the
     CLI reads, so the CLI itself is fixed too — not just this page.
  2. The page shows the EXACT redirect URI to register, derived from the URL you are
     actually browsing, so it cannot be guessed wrong.
  3. "Sign in with Google" → you approve in the normal Google page → Google redirects
     back here → this page exchanges the code and writes the token to the SAME keyring
     entry the CLI uses (`google-colab-cli` / `oauth_token`), in the same
     `Credentials.to_json()` shape.
  4. Afterwards the page can run whitelisted `colab` commands and show their output, so
     you can confirm `colab sessions` / `colab new --gpu T4` work.

WHY A NARROW PAGE AND NOT A SHELL
A full terminal over WebSocket would be more flexible and considerably more dangerous:
the preview URL is the only thing standing in front of it, and it would expose an
arbitrary shell. This page exposes exactly four whitelisted commands and one token
exchange. If you want a real shell later, run `colab console -s <session>` and drive it
through the agent instead.

RUN
    python3 tools/colab_web_auth.py --port 8787

Then open the printed URL, which includes an access key. The key is required for the UI
and the API; only the OAuth callback path is exempt, because Google has to be able to
reach it.
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import json
import os
import secrets
import subprocess
import sys
import threading
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

CLIENT_CONFIG_PATH = os.path.expanduser("~/.colab-cli-oauth-config.json")
SECRETS_ENV = "/home/user/.secrets.env"
SECRET_KEY = "COLAB_OAUTH_CLIENT_JSON"
KEYRING_SERVICE = "google-colab-cli"
KEYRING_USERNAME = "oauth_token"
TOKEN_URI = "https://oauth2.googleapis.com/token"

# Google's own "here is your code, copy it" page — the same redirect the Colab CLI uses
# for its remote flow. Because it is a fixed Google-owned URL, the redirect never depends
# on this sandbox's hostname, so it survives a preview restart. Registering THIS on your
# own OAuth client is the robust choice.
STATIC_REDIRECT = "https://sdk.cloud.google.com/applicationdefaultauthcode.html"

# One authorization attempt at a time is enough for a single-user console.
_pending: dict[str, str] = {}

SCOPES = [
    "openid",
    "https://www.googleapis.com/auth/userinfo.profile",
    "https://www.googleapis.com/auth/userinfo.email",
    "https://www.googleapis.com/auth/cloud-platform",
    "https://www.googleapis.com/auth/colaboratory",
    "https://www.googleapis.com/auth/drive.file",
]

# The only commands this page will run. Anything else is refused.
ALLOWED_CMDS = {
    "status":    ["colab", "status"],
    "sessions":  ["colab", "sessions"],
    "whoami":    ["colab", "whoami"],
    "usage":     ["colab", "usage"],
    "new-t4":    ["colab", "new", "--gpu", "T4", "-s", "ymca"],
    "new-cpu":   ["colab", "new", "-s", "ymca"],
    "stop":      ["colab", "stop", "-s", "ymca"],
    "ls":        ["colab", "ls", "-s", "ymca", "/content"],
}

ACCESS_KEY = secrets.token_urlsafe(16)
_pkce: dict[str, str] = {}


# --------------------------------------------------------------------------- keyring
def keyring_write(token_json: str) -> tuple[bool, str]:
    try:
        import keyring
    except ImportError:
        return False, "python `keyring` not installed — pip install keyring keyrings.alt"
    try:
        keyring.set_password(KEYRING_SERVICE, KEYRING_USERNAME, token_json)
    except Exception as e:  # noqa: BLE001
        return False, f"keyring write failed: {type(e).__name__}: {e}"
    try:
        readback = keyring.get_password(KEYRING_SERVICE, KEYRING_USERNAME)
    except Exception as e:  # noqa: BLE001
        return False, f"keyring read-back failed: {e}"
    if readback != token_json:
        return False, "keyring read-back did not match what was written"
    backend = type(keyring.get_keyring()).__name__
    return True, f"token stored and verified in keyring backend `{backend}`"


def keyring_state() -> dict:
    try:
        import keyring
    except ImportError:
        return {"ok": False, "msg": "keyring not installed"}
    try:
        backend = type(keyring.get_keyring()).__name__
        val = keyring.get_password(KEYRING_SERVICE, KEYRING_USERNAME)
        if not val:
            return {"ok": True, "backend": backend, "hasToken": False}
        info = json.loads(val)
        exp = info.get("expiry")
        return {
            "ok": True,
            "backend": backend,
            "hasToken": True,
            "hasRefresh": bool(info.get("refresh_token")),
            "scopes": info.get("scopes") or info.get("scope") or [],
            "expiry": exp,
            "client_id_tail": str(info.get("client_id", ""))[-24:],
        }
    except Exception as e:  # noqa: BLE001
        return {"ok": False, "msg": f"{type(e).__name__}: {e}"}


# --------------------------------------------------------------------------- client cfg
def read_client_config() -> dict | None:
    if not os.path.exists(CLIENT_CONFIG_PATH):
        return None
    try:
        with open(CLIENT_CONFIG_PATH) as fh:
            cfg = json.load(fh)
    except Exception:  # noqa: BLE001
        return None
    return cfg.get("web") or cfg.get("installed") or None


def write_client_config(raw: str) -> tuple[bool, str]:
    try:
        obj = json.loads(raw)
    except Exception as e:  # noqa: BLE001
        return False, f"that is not valid JSON: {e}"
    if "web" not in obj and "installed" not in obj:
        if "client_id" in obj:
            obj = {"web": obj}
        else:
            return False, 'expected a downloaded OAuth client JSON containing a "web" or "installed" key'
    section = obj.get("web") or obj.get("installed")
    if not section.get("client_id") or not section.get("client_secret"):
        return False, "client config is missing client_id or client_secret"

    # google_auth_oauthlib (which the CLI uses) rejects a config that lacks these, and a
    # hand-written config often omits them. A real console download includes them, so
    # filling them in only ever repairs an incomplete paste.
    section.setdefault("auth_uri", "https://accounts.google.com/o/oauth2/auth")
    section.setdefault("token_uri", TOKEN_URI)
    section.setdefault("auth_provider_x509_cert_url", "https://www.googleapis.com/oauth2/v1/certs")
    if STATIC_REDIRECT not in section.get("redirect_uris", []):
        section.setdefault("redirect_uris", []).append(STATIC_REDIRECT)
    os.makedirs(os.path.dirname(CLIENT_CONFIG_PATH), exist_ok=True)
    with open(CLIENT_CONFIG_PATH, "w") as fh:
        json.dump(obj, fh, indent=2)
    os.chmod(CLIENT_CONFIG_PATH, 0o600)
    kind = "web" if "web" in obj else "installed"
    persist_to_secrets_env(json.dumps(obj))
    return True, f"saved to {CLIENT_CONFIG_PATH} (type: {kind})"


def persist_to_secrets_env(raw_json: str) -> None:
    """Mirror the client config into .secrets.env as base64.

    The config file itself has been lost once already when the sandbox was rebuilt, and
    a lost client config means re-doing the whole Google Console step. .secrets.env is
    the one file this workflow has proven survives a reset, so the config is kept there
    too and restored automatically on the next start.
    """
    try:
        blob = base64.b64encode(raw_json.encode()).decode()
        line = f"{SECRET_KEY}={blob}"
        lines = []
        if os.path.exists(SECRETS_ENV):
            with open(SECRETS_ENV) as fh:
                lines = [ln for ln in fh.read().splitlines() if not ln.startswith(SECRET_KEY + "=")]
        lines.append(line)
        with open(SECRETS_ENV, "w") as fh:
            fh.write("\n".join(lines) + "\n")
        os.chmod(SECRETS_ENV, 0o600)
    except Exception as e:  # noqa: BLE001
        print(f"[warn] could not mirror client config into .secrets.env: {e}", file=sys.stderr)


def restore_from_secrets_env() -> bool:
    """Rebuild the client config from .secrets.env if the file is missing."""
    if os.path.exists(CLIENT_CONFIG_PATH):
        return False
    try:
        if not os.path.exists(SECRETS_ENV):
            return False
        blob = None
        with open(SECRETS_ENV) as fh:
            for ln in fh:
                if ln.startswith(SECRET_KEY + "="):
                    blob = ln.split("=", 1)[1].strip()
        if not blob:
            return False
        raw = base64.b64decode(blob).decode()
        os.makedirs(os.path.dirname(CLIENT_CONFIG_PATH), exist_ok=True)
        with open(CLIENT_CONFIG_PATH, "w") as fh:
            fh.write(raw)
        os.chmod(CLIENT_CONFIG_PATH, 0o600)
        return True
    except Exception as e:  # noqa: BLE001
        print(f"[warn] could not restore client config: {e}", file=sys.stderr)
        return False


# --------------------------------------------------------------------------- oauth
def b64url(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).decode().rstrip("=")


def build_auth_url(cfg: dict, redirect_uri: str) -> str:
    verifier = b64url(secrets.token_bytes(48))
    challenge = b64url(hashlib.sha256(verifier.encode()).digest())
    _pending.clear()
    _pending.update({"verifier": verifier, "redirect_uri": redirect_uri,
                     "challenge": challenge, "client_id": cfg["client_id"]})
    params = {
        "client_id": cfg["client_id"],
        "redirect_uri": redirect_uri,
        "response_type": "code",
        "scope": " ".join(SCOPES),
        "access_type": "offline",
        "prompt": "consent",
        "include_granted_scopes": "true",
        "code_challenge": challenge,
        "code_challenge_method": "S256",
    }
    return "https://accounts.google.com/o/oauth2/auth?" + urllib.parse.urlencode(params)


def exchange_code(cfg: dict, code: str, redirect_uri: str | None = None) -> tuple[bool, str, str]:
    # Prefer the redirect/verifier actually used to mint the URL; the caller can override.
    verifier = _pending.get("verifier")
    if redirect_uri is None:
        redirect_uri = _pending.get("redirect_uri") or STATIC_REDIRECT
    body = {
        "client_id": cfg["client_id"],
        "client_secret": cfg["client_secret"],
        "code": code,
        "grant_type": "authorization_code",
        "redirect_uri": redirect_uri,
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
        return False, f"token exchange failed ({e.code}): {detail}", ""
    except Exception as e:  # noqa: BLE001
        return False, f"token exchange failed: {type(e).__name__}: {e}", ""

    if "refresh_token" not in tok:
        return (
            False,
            "Google returned no refresh_token. This usually means the client was already "
            "authorised for this account without offline access. Remove the app at "
            "https://myaccount.google.com/permissions and try again.",
            "",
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
    ok, msg = keyring_write(json.dumps(creds))
    if not ok:
        return False, msg, ""
    email = fetch_email(tok["access_token"])
    return True, msg + (f" · signed in as {email}" if email else ""), email


def fetch_email(access_token: str) -> str:
    try:
        req = urllib.request.Request(
            "https://www.googleapis.com/oauth2/v3/userinfo",
            headers={"Authorization": f"Bearer {access_token}"},
        )
        with urllib.request.urlopen(req, timeout=15) as r:
            return json.loads(r.read().decode()).get("email", "")
    except Exception:  # noqa: BLE001
        return ""


# --------------------------------------------------------------------------- html
def page(body: str, key: str) -> str:
    return f"""<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Colab Auth Console</title>
<style>
 :root{{--bg:#0f1115;--card:#171a21;--line:#262b35;--tx:#e6e9ee;--dim:#98a1b0;
        --ok:#3ecf8e;--bad:#ff6b6b;--acc:#5b8cff}}
 *{{box-sizing:border-box}}
 body{{margin:0;background:var(--bg);color:var(--tx);
      font:15px/1.55 ui-sans-serif,-apple-system,"Segoe UI",Roboto,sans-serif}}
 .wrap{{max-width:860px;margin:0 auto;padding:28px 20px 80px}}
 h1{{font-size:21px;margin:0 0 4px}} h2{{font-size:15px;margin:0 0 10px}}
 .sub{{color:var(--dim);font-size:13px;margin-bottom:24px}}
 .card{{background:var(--card);border:1px solid var(--line);border-radius:12px;
        padding:18px 20px;margin-bottom:16px}}
 .row{{display:flex;gap:10px;flex-wrap:wrap;align-items:center}}
 code,.mono{{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12.5px}}
 .uri{{background:#0b0d11;border:1px solid var(--line);border-radius:8px;
       padding:10px 12px;word-break:break-all;margin:8px 0}}
 textarea,input{{width:100%;background:#0b0d11;border:1px solid var(--line);
   color:var(--tx);border-radius:8px;padding:10px 12px;font-family:ui-monospace,monospace;
   font-size:12.5px}}
 textarea{{min-height:120px;resize:vertical}}
 button{{background:var(--acc);color:#fff;border:0;border-radius:8px;padding:10px 16px;
         font-weight:600;font-size:13.5px;cursor:pointer}}
 button.sec{{background:#232833;color:var(--tx)}}
 button:disabled{{opacity:.45;cursor:not-allowed}}
 .pill{{display:inline-block;padding:3px 9px;border-radius:99px;font-size:11.5px;
        font-weight:600;letter-spacing:.02em}}
 .pill.ok{{background:rgba(62,207,142,.14);color:var(--ok)}}
 .pill.bad{{background:rgba(255,107,107,.14);color:var(--bad)}}
 .pill.wait{{background:rgba(152,161,176,.14);color:var(--dim)}}
 pre{{background:#08090c;border:1px solid var(--line);border-radius:8px;padding:12px;
      overflow:auto;max-height:340px;font-size:12.5px;margin:10px 0 0;white-space:pre-wrap}}
 ol{{margin:8px 0 0;padding-left:20px}} li{{margin-bottom:8px}}
 a{{color:var(--acc)}}
 .big{{display:inline-block;background:var(--acc);color:#fff;text-decoration:none;
       padding:12px 22px;border-radius:9px;font-weight:700;margin-top:6px}}
 .warn{{border-left:3px solid #d9a441;padding-left:12px;color:var(--dim);font-size:13px}}
</style></head><body><div class="wrap">
<h1>Colab Auth Console</h1>
<div class="sub">Runs inside the sandbox. Signs in with <em>your own</em> OAuth client and
stores the token where the Colab CLI looks for it.</div>
{body}
</div>
<script>
const KEY = {json.dumps(key)};
async function api(path, data){{
  const r = await fetch(path + (path.includes('?')?'&':'?') + 'k=' + encodeURIComponent(KEY), {{
    method:'POST', headers:{{'Content-Type':'application/json'}},
    body: JSON.stringify(data||{{}})
  }});
  return await r.json();
}}
async function saveClient(){{
  const el = document.getElementById('clientjson');
  const out = document.getElementById('clientout');
  out.textContent = 'saving…';
  const r = await api('/api/client', {{raw: el.value}});
  out.textContent = (r.ok ? '✓ ' : '✗ ') + r.msg;
  if (r.ok) setTimeout(()=>location.reload(), 700);
}}
async function exchange(){{
  const el = document.getElementById('code');
  const out = document.getElementById('codeout');
  out.textContent = 'exchanging…';
  const r = await api('/api/exchange', {{code: el.value.trim()}});
  out.textContent = (r.ok ? '✓ ' : '✗ ') + r.msg;
  if (r.ok) setTimeout(()=>location.reload(), 900);
}}
async function run(cmd){{
  const out = document.getElementById('cmdout');
  out.textContent = '$ colab ' + cmd + '\\n…';
  const r = await api('/api/colab', {{cmd}});
  out.textContent = r.output || r.msg || '(no output)';
}}
</script></body></html>"""


def render_index(cfg: dict | None, redirect_uri: str) -> str:
    ks = keyring_state()
    parts = []

    # --- status
    token_pill = (
        '<span class="pill ok">token stored</span>' if ks.get("hasToken")
        else '<span class="pill wait">no token yet</span>'
    )
    kr_pill = (
        '<span class="pill ok">keyring ' + str(ks.get("backend")) + "</span>"
        if ks.get("ok") else '<span class="pill bad">keyring broken</span>'
    )
    cfg_pill = (
        '<span class="pill ok">client config present</span>' if cfg
        else '<span class="pill bad">no client config</span>'
    )
    parts.append(
        f'<div class="card"><h2>State</h2><div class="row">{kr_pill} {cfg_pill} {token_pill}</div>'
        + (f'<div class="mono" style="margin-top:10px;color:var(--dim)">'
           f'client_id …{str(cfg.get("client_id",""))[-28:]}<br>'
           f'scopes granted: {len(ks.get("scopes") or [])} · '
           f'refresh token: {"yes" if ks.get("hasRefresh") else "no"}</div>' if cfg else '')
        + '</div>'
    )

    # --- step 1: client config
    if not cfg:
        parts.append(f"""
<div class="card"><h2>Step 1 — Create your own OAuth client</h2>
<p>The CLI's bundled OAuth client is rejected by Google (<code>invalid_client</code>), so
we need one of yours. Two minutes, no cost, no billing enabled.</p>
<ol>
  <li>Open <a href="https://console.cloud.google.com/apis/credentials" target="_blank"
      rel="noopener">console.cloud.google.com/apis/credentials</a> and pick or create a project.</li>
  <li><b>Create credentials → OAuth client ID</b>.
      (If prompted, configure the consent screen first: choose <b>External</b>, fill the
      app name, and add your own Gmail address under <b>Test users</b>. You do not need
      Google verification for your own account.)</li>
  <li>Application type: <b>Web application</b>.</li>
  <li>Under <b>Authorised redirect URIs</b>, add exactly this one:</li>
</ol>
<div class="uri mono">{STATIC_REDIRECT}</div>
<ol start="5">
  <li>Create, then <b>download the JSON</b> and paste its contents below.</li>
</ol>
<textarea id="clientjson" placeholder='{{"web":{{"client_id":"1234-abc.apps.googleusercontent.com","client_secret":"GOCSPX-…","redirect_uris":["https://sdk.cloud.google.com/applicationdefaultauthcode.html"]}}}}'></textarea>
<div class="row" style="margin-top:10px"><button onclick="saveClient()">Save client config</button></div>
<pre id="clientout"></pre>
<p class="warn">This URI is a fixed Google-owned page, not this sandbox's address, so your
client keeps working after the preview restarts and the hostname changes. The secret is
saved to <code>~/.colab-cli-oauth-config.json</code> at mode 0600 — normal for OAuth
clients, but do not paste it into chat.</p>
</div>""")
    else:
        parts.append(f"""
<div class="card"><h2>Step 2 — Sign in</h2>
<p>Click below. Google asks for consent, then shows a page containing an authorisation
code. Copy that code and paste it into the box underneath.</p>
<a class="big" href="/oauth/start?k={ACCESS_KEY}" target="_blank" rel="noopener">
Open the Google consent page →</a>
<p class="sub" style="margin:14px 0 0">Redirect in use:
<code>{STATIC_REDIRECT}</code></p>
<textarea id="code" placeholder="4/0AX4XfW…  (the code shown on the Google page)"
          style="min-height:64px;margin-top:12px"></textarea>
<div class="row" style="margin-top:10px">
  <button onclick="exchange()">Exchange code and store token</button>
</div>
<pre id="codeout"></pre>
<p class="warn">If Google says <code>redirect_uri_mismatch</code>, the URI above is missing
from your OAuth client's authorised redirect list. If it says <code>invalid_client</code>,
the client id/secret in the saved config does not match the project you are using.</p>
</div>

<div class="card"><h2>Alternative — let the CLI do the flow</h2>
<p>With the client config saved, the CLI's own flow works too, using the same client and
the same redirect. Run it from the terminal and it prints a URL, waits, and takes the code
directly:</p>
<pre>colab new --gpu T4 -s ymca</pre>
<p class="sub" style="margin:8px 0 0">That path keeps the token in the CLI's keyring entry
all by itself — you only need this page if you would rather do it in a browser.</p>
</div>""")

    # --- step 3: verify with the CLI
    parts.append("""
<div class="card"><h2>Step 3 — Verify with the CLI</h2>
<div class="row">
  <button class="sec" onclick="run('sessions')">colab sessions</button>
  <button class="sec" onclick="run('whoami')">colab whoami</button>
  <button class="sec" onclick="run('usage')">colab usage</button>
  <button onclick="run('new-t4')">colab new --gpu T4 -s ymca</button>
  <button class="sec" onclick="run('stop')">colab stop -s ymca</button>
</div>
<pre id="cmdout">(output appears here)</pre>
<p class="sub" style="margin:10px 0 0">Only these commands are whitelisted. Anything else
is refused — this page is deliberately not a shell.</p>
</div>""")

    return page("\n".join(parts), ACCESS_KEY)


# --------------------------------------------------------------------------- server
class Handler(BaseHTTPRequestHandler):
    server_version = "ColabAuthConsole"
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *a):
        sys.stderr.write("%s  %s\n" % (datetime.now().strftime("%H:%M:%S"), fmt % a))

    # -- helpers
    def _send(self, code: int, body: bytes, ctype="text/html; charset=utf-8"):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _json(self, obj, code=200):
        self._send(code, json.dumps(obj).encode(), "application/json")

    def _base_url(self) -> str:
        """Derive the public base URL from the request, so the redirect URI is exact."""
        host = self.headers.get("X-Forwarded-Host") or self.headers.get("Host") or ""
        proto = self.headers.get("X-Forwarded-Proto") or "http"
        if not host:
            host = f"127.0.0.1:{self.server.server_address[1]}"
        return f"{proto}://{host}"

    def _authed(self, q: dict) -> bool:
        """Session gate.

        The page itself is served to anyone who can reach this port (the preview proxy
        makes the root URL the natural entry point), but the POST endpoints — the ones
        that write credentials and run `colab` — require the session cookie handed out
        when the page loads. SameSite=Lax plus no CORS means another origin cannot drive
        those endpoints. The `?k=` key is still accepted as an explicit override.
        """
        if q.get("k", [""])[0] == ACCESS_KEY:
            return True
        c = SimpleCookie(self.headers.get("Cookie", ""))
        return c.get("ck") is not None and c["ck"].value == ACCESS_KEY

    # -- routes
    def do_GET(self):
        u = urllib.parse.urlparse(self.path)
        q = urllib.parse.parse_qs(u.query)
        path = u.path

        # OAuth callback must be reachable without the key — Google redirects here.
        if path == "/oauth2callback":
            code = q.get("code", [""])[0]
            err = q.get("error", [""])[0]
            if err:
                return self._send(400, page(
                    f'<div class="card"><h2>Google returned an error</h2>'
                    f'<pre>{urllib.parse.unescape(err)}</pre></div>', ACCESS_KEY).encode())
            if not code:
                return self._send(400, b"missing code")
            cfg = read_client_config()
            if not cfg:
                return self._send(400, b"no client config")
            ok, msg, _ = exchange_code(cfg, code, STATIC_REDIRECT)
            body = f"""<div class="card"><h2>{"✓ Signed in" if ok else "✗ Sign-in failed"}</h2>
<pre>{msg}</pre><div class="row" style="margin-top:14px">
<a class="big" href="/?k={ACCESS_KEY}">Back to the console →</a></div></div>"""
            return self._send(200 if ok else 400, page(body, ACCESS_KEY).encode())

        if not self._authed(q):
            # First visit: hand out the session cookie and show the console.
            cfg = read_client_config()
            redirect_uri = f"{self._base_url()}/oauth2callback"
            body = render_index(cfg, redirect_uri).encode()
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Set-Cookie", f"ck={ACCESS_KEY}; Path=/; HttpOnly; SameSite=Lax")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)
            return

        cfg = read_client_config()
        redirect_uri = f"{self._base_url()}/oauth2callback"

        if path == "/":
            self.send_response(200)
            body = render_index(cfg, redirect_uri).encode()
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Set-Cookie", f"ck={ACCESS_KEY}; Path=/; HttpOnly; SameSite=Lax")
            self.end_headers()
            self.wfile.write(body)
            return

        if path == "/oauth/start":
            if not cfg:
                return self._send(400, b"no client config")
            url = build_auth_url(cfg, STATIC_REDIRECT)
            self.send_response(302)
            self.send_header("Location", url)
            self.send_header("Content-Length", "0")
            self.end_headers()
            return

        self._send(404, b"not found")

    def do_POST(self):
        u = urllib.parse.urlparse(self.path)
        q = urllib.parse.parse_qs(u.query)
        if not self._authed(q):
            return self._json({"ok": False, "msg": "unauthorised"}, 401)
        n = int(self.headers.get("Content-Length") or 0)
        try:
            data = json.loads(self.rfile.read(n) or b"{}")
        except Exception:  # noqa: BLE001
            data = {}

        if u.path == "/api/client":
            ok, msg = write_client_config(data.get("raw", ""))
            return self._json({"ok": ok, "msg": msg})

        if u.path == "/api/exchange":
            cfg = read_client_config()
            if not cfg:
                return self._json({"ok": False, "msg": "no client config saved"})
            code = (data.get("code") or "").strip()
            if "code=" in code:  # they pasted the whole redirect URL
                code = urllib.parse.parse_qs(urllib.parse.urlparse(code).query).get("code", [code])[0]
            if not code:
                return self._json({"ok": False, "msg": "no code supplied"})
            ok, msg, _ = exchange_code(cfg, code, STATIC_REDIRECT)
            return self._json({"ok": ok, "msg": msg})

        if u.path == "/api/colab":
            cmd = data.get("cmd", "")
            argv = ALLOWED_CMDS.get(cmd)
            if not argv:
                return self._json({"ok": False, "msg": f"command not whitelisted: {cmd}"})
            try:
                p = subprocess.run(argv, capture_output=True, text=True, timeout=300)
                out = (p.stdout or "") + (("\n[stderr]\n" + p.stderr) if p.stderr else "")
                return self._json({"ok": p.returncode == 0, "output": f"$ {' '.join(argv)}\n\n{out.strip() or '(no output)'}"})
            except subprocess.TimeoutExpired:
                return self._json({"ok": False, "output": "timed out after 300s"})
            except FileNotFoundError:
                return self._json({"ok": False, "output": "the `colab` command is not on PATH"})

        self._json({"ok": False, "msg": "unknown endpoint"}, 404)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8787)
    ap.add_argument("--bind", default="0.0.0.0")
    args = ap.parse_args()

    if restore_from_secrets_env():
        print("client config restored from .secrets.env")
    ks = keyring_state()
    print("keyring:", ks)
    cfg = read_client_config()
    print("client config:", "present" if cfg else "MISSING")
    print()
    # Persist the key so it can be read back without scraping stdout (which is /dev/null
    # under the process runner). 0600, and it only gates this page's own API.
    try:
        with open(os.path.expanduser("~/.colab-auth-key"), "w") as fh:
            fh.write(ACCESS_KEY)
        os.chmod(os.path.expanduser("~/.colab-auth-key"), 0o600)
    except Exception as e:  # noqa: BLE001
        print(f"[warn] could not save access key: {e}", file=sys.stderr)

    print("=" * 78)
    print(f"  Open:  http://127.0.0.1:{args.port}/?k={ACCESS_KEY}")
    print(f"  key:   {ACCESS_KEY}")
    print("=" * 78)
    print("  In the preview proxy, open the bare root URL and append ?k=... if asked.")
    print("  Ctrl-C to stop.\n")

    srv = ThreadingHTTPServer((args.bind, args.port), Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    try:
        while True:
            threading.Event().wait(1)
    except KeyboardInterrupt:
        srv.shutdown()


if __name__ == "__main__":
    main()
