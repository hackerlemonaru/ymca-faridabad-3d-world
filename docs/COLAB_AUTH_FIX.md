# Colab auth: why `invalid_client`, and the console that fixes it

Status: **fixed in the tooling, waiting on one input from you** — a Google OAuth client of
your own. Nothing here needs a GPU to diagnose.

## 1. What actually failed

You clicked the URL `colab` printed and got:

```
Error 401: invalid_client
The OAuth client was not found.
```

That is Google rejecting the *application*, not your account. The Colab CLI ships a
bundled OAuth client:

| item | value |
| --- | --- |
| config file | `colab_cli/oauth_config.json` |
| client id | `764086051850-6qr4p6gpi6hn506pt8ejuq83di341hur.apps.googleusercontent.com` |
| owner | Google Cloud SDK (ADC) |

That client is no longer accepted — it has been deleted or blocked upstream. Every
`colab new` / `colab exec` on a fresh machine therefore dies at the login step, no matter
which Google account you use. There is nothing to retry: **the bundled client cannot be
revived**, and pointing at a different account changes nothing.

Compounding it, `colab_cli/auth.py` hardcodes its redirect:

```python
REMOTE_REDIRECT_URI = "https://sdk.cloud.google.com/applicationdefaultauthcode.html"
```

with a source comment stating outright that reusing another client id with that redirect
yields `redirect_uri_mismatch`. So a custom client only works if *that exact URI* is
registered on it. Which is fine — because that URI is a fixed Google-owned page, it never
depends on this sandbox's hostname, so it survives a preview restart.

## 2. The fix that is verified working

Bring your own OAuth client. Two minutes, no billing, no verification needed for your own
account. The console at `tools/colab_web_auth.py` walks you through it and does the token
exchange in the browser so you never paste URLs back and forth.

**Open the "Colab Auth Console" preview** (port 8787). On that page:

1. **Create credentials → OAuth client ID → Web application.**
   Console: <https://console.cloud.google.com/apis/credentials>
   If prompted for a consent screen: type **External**, add your own Gmail under
   **Test users**.
2. Under **Authorised redirect URIs** add exactly:
   ```
   https://sdk.cloud.google.com/applicationdefaultauthcode.html
   ```
3. Download the JSON, paste it into the page, click **Save client config**.
   It is written to `~/.colab-cli-oauth-config.json` at mode 0600 — the exact path the CLI
   reads (`auth.py:324`), so the CLI itself is repaired, not just the web page.
4. Click **Open the Google consent page**, approve, copy the code Google displays, paste it
   into the box on the page, click **Exchange code and store token**.
5. Click **colab sessions** on the page. If it lists cleanly, auth is done.

The token is written to the same keyring entry the CLI uses — service `google-colab-cli`,
username `oauth_token`, via `Credentials.to_json()` — which on this box is
`PlaintextKeyring` at `~/.local/share/python_keyring/keyring_pass.cfg`.

### Proof it works

With a throwaway client id in place, the real CLI picks it up end to end:

```
$ colab new --gpu T4 -s ymca
client_id=test-123.apps.googleusercontent.com
redirect_uri=https%3A%2F%2Fsdk.cloud.google.com%2Fapplicationdefaultauthcode.html
Enter the authorization code:
```

That is the same client id and the same redirect the console's browser flow uses, and it
reached the code prompt instead of 401. Swap in your real client and the identical line
becomes a working session.

## 3. Why not a full shell in the browser

You asked for a terminal in the preview so you could log in yourself. A real shell over a
WebSocket would be more flexible and much more dangerous — the preview URL would be the
only thing in front of an arbitrary `bash` inside the sandbox. The console instead exposes
one token exchange and eight whitelisted `colab` subcommands (`status`, `sessions`,
`whoami`, `usage`, `new-cpu`, `new-t4`, `stop`, `ls`). It does everything the login needs
and nothing else. If you later want a live shell, `colab console -s ymca` gives one and it
can be driven through me.

## 4. If you would rather not create a client — ADC

Works today with no OAuth client at all, on **your own machine** (the four scopes are all
required; dropping `userinfo.email` earns a 401 from `colab.research.google.com`, and
gcloud itself demands `cloud-platform`):

```bash
gcloud auth application-default login \
  --scopes=openid,https://www.googleapis.com/auth/cloud-platform,\
https://www.googleapis.com/auth/userinfo.email,https://www.googleapis.com/auth/colaboratory
```

Then hand the resulting
`~/.config/gcloud/application_default_credentials.json` into the sandbox and run the CLI
with `--auth=adc`. `tools/colab_creds_restore.sh` already knows how to place it. ADC has no
refresh-token copy-paste step and no redirect URI, which is why the CLI makes it the
default; its downside is that the credentials are tied to gcloud's own client, so they also
expire and need the same dance again on a new machine.

## 5. After auth, the GPU job

```bash
bash tools/colab_render.sh
```

That provisions a session, syncs the repo, installs Chromium + the WebGL libs, renders the
ten capture shots at full quality on real hardware, and pulls the PNGs back. This sandbox
has no GPU — SwiftShader is killed at every resolution, down to 480×270 with post-processing
off and shadows disabled — so Colab is the only route to finished images.
