# GPU render on Colab — the working procedure

This is the only way anything about this world gets visually verified. Reading the
TypeScript proves nothing; four separate defects survived typechecking and a passing
`check:b12` and only showed up in the first real frames.

## Signing in (once)

The CLI's bundled OAuth client is blocked by Google (`invalid_client`), so the CLI uses
our own OAuth client at `~/.colab-cli-oauth-config.json` (a Web client with
`https://sdk.cloud.google.com/applicationdefaultauthcode.html` registered as its
redirect). Google then shows a plain page containing a code, which we exchange for a
token in the keyring.

```bash
python3 tools/colab_login.py link        # prints one URL
python3 tools/colab_login.py code 4/0... # paste the code Google shows
```

The client JSON is mirrored into `/home/user/.secrets.env` as `COLAB_OAUTH_CLIENT_JSON`
(base64), because a sandbox reset deletes `~/.colab-cli-oauth-config.json` and that cost
an hour once already.

## Running a render

```bash
colab new --gpu T4 -s ymca      # once; a second `new` fails with "Allocation refused"
bash tools/colab_render.sh      # builds, uploads, renders, downloads to media/renders/
colab stop -s ymca              # when done — an idle session still bills units
```

## Things that cost hours to learn

* `colab exec` runs a **Python file in a kernel**. It has no positional command
  argument, it cannot run shell commands, and `-f` is a local path that gets uploaded.
* `colab upload` to a remote path that **already exists is a silent no-op**. Upload as
  `/content/dist-<md5>.tgz`; `tools/colab_readpixels.py` extracts the newest match.
* `page.screenshot()` returns a **near-black frame** on this VM: Chromium's compositor
  and the WebGL surface live in different processes under SwiftShader. Capture by
  rendering explicitly and reading the drawing buffer with `gl.readPixels()`.
* Playwright's sync API cannot run inside the kernel's asyncio loop, so the capture half
  is written to its own file and run as a plain `python3` subprocess.
* The exec channel **drops executions longer than roughly 5 minutes** with
  `Connection was lost`. Keep runs short; a persistent Chromium profile
  (`/content/chrome-profile`) keeps SwiftShader's program cache warm so the first frame
  costs ~4 min instead of every frame.
* `--env` does not reliably reach the kernel. Put the shot list in `/content/shots.json`
  and upload it.
* The browser gets **llvmpipe/SwiftShader, not the T4**, whatever GL flags are passed.
  The T4 is still useful — it means the render runs on Colab's CPU allotment instead of
  this sandbox's 2 GB.
