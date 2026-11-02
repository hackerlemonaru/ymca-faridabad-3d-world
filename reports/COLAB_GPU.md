# Colab GPU — how it works, what we get, and how credentials survive a reset

_Written 2026-10-31, after running into the sandbox's hard wall._

---

## 1. Why we need this at all

The build sandbox has **2 cores, ~2 GB RAM and no GPU**. Until today nobody had ever *seen*
this project render — every visual claim in the docs was static analysis.

That changed partially today: Chromium **can** run here, and WebGL 2.0 is available through
ANGLE/SwiftShader:

```
renderer: ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)
version:  WebGL 2.0 (OpenGL ES 3.0 Chromium)
```

So the world builds — `[optimizer] 18383 meshes -> 714 batches` — and reaches "world ready".
**But the renderer process is then killed on the first real frame.** Two things were ruled out:

| Attempt | Result |
|---|---|
| Full quality, 1280×720 | renderer process killed |
| `?capture=1` with post-processing disabled | **pure black canvas** — because `postFx.setEnabled(false)` disables *every* pass including the render pass, so the composer composites an empty buffer |
| `?capture=1`, composer bypassed, 960×540 | renderer process killed |
| same, 480×270 | renderer process killed |

Resolution makes no difference, so it is not framebuffer size — it is software rasterisation
of 714 draw calls with ~50 1k textures inside 2 GB. **Software WebGL is not going to render
this scene.** The fix is a GPU, and a free Colab T4 is one.

### The `?capture=1` flag is still worth keeping

It renders straight to the canvas with the renderer's own ACES tone mapping, hides the HUD,
and skips AO/bloom/vignette/SMAA. On a real GPU that is exactly what you want for judging
**geometry, materials and layout** without post-processing fooling the eye. It will work on
Colab and on your own machine:

```
http://localhost:5173/?capture=1
```

---

## 2. What the Colab CLI gives us

Google shipped the **Colab CLI on 5 June 2026**. It removes the browser and the Jupyter
kernel from the workflow entirely:

```bash
colab new --gpu T4 -s work      # provision a runtime
colab exec -s work script.py    # run a local script on it
colab upload / colab download   # move files
colab console -s work           # raw TTY shell on the VM
colab stop -s work              # release it
```

Hardware available: **T4** (free tier, when available), **L4, G4, A100, H100** (Pro/Pro+),
plus TPU v5e/v6e. The CLI does **not** unlock hardware your plan does not cover, and it does
not give priority during peak demand.

### What we would use it for, in priority order

| Job | Why it needs a GPU |
|---|---|
| **Rendering the scene for review** | the thing we cannot do at all right now (`tools/colab_render.sh`) |
| **Blender lightmap bake** | Phase 5 — `bpy.ops.object.bake(type="COMBINED")`, denoised, per building |
| **Real-ESRGAN upscale** of the 720p 2021 frames and facade textures | tile-based inference, needs VRAM |
| **COLMAP / GLOMAP camera solve** | 8 cores + 32 GB would do, but a GPU is faster still |
| **Gaussian splat training** | needs CUDA; this is the only free route |
| **Hunyuan3D prop generation** | 10–21 GB VRAM |

That list is the whole of Phase 5 plus most of Part 3's asset work. It is not a small win.

---

## 3. Authenticating — exactly what happens

There is no password to give anyone. It is standard Google OAuth:

```bash
colab new --gpu T4 -s ymca
```

The CLI prints a URL and waits:

```
https://accounts.google.com/o/oauth2/auth?response_type=code&client_id=...
  &redirect_uri=https%3A%2F%2Fsdk.cloud.google.com%2Fapplicationdefaultauthcode.html
  &scope=...colaboratory+drive.file...&code_challenge=...&access_type=offline
```

You open it in your own browser, sign in, approve, and Google **displays a code**. You paste
that code back where the CLI is waiting. Done — no browser is needed inside the sandbox at
all, because the redirect target is Google's own page rather than `localhost`.

**Scopes requested:** `openid`, `userinfo.profile`, `userinfo.email`, `cloud-platform`,
**`colaboratory`**, `drive.file`.

### The gotcha that would have logged us out every session

The CLI stores its token in the **OS keyring**. This sandbox has no keyring backend, so the
first run prints:

```
Warning: Could not read the OAuth token from the OS keyring (No recommended backend was
available. Install a recommended 3rd party backend package...)
```

— and the token is simply **not saved**. Every session would start from zero.

`tools/colab_setup.sh` fixes it by installing **`keyrings.alt`**, which provides a
file-backed keyring. Verified working:

```
backend: PlaintextKeyring
readback: <value round-trips correctly>
```

Token then lives at `~/.local/share/python_keyring/keyring_pass.cfg`, with CLI settings at
`~/.config/colab-cli/settings.json`. Both are under `/home/user`, so they persist across
sandbox resets.

---

## 4. Surviving a reset

```bash
bash tools/colab_setup.sh          # install + auth + back up the credential files
bash tools/colab_creds_restore.sh  # after a reset: copy them back and verify
```

The backup goes to **`/home/user/.secrets.d/`**, which is **git-ignored** and outside the
repository. It is copied with `chmod 600`.

### Security, stated plainly

- **The cached token is in plaintext** (`PlaintextKeyring` — the "plaintext" is the backend's
  own name). Anyone who can read this sandbox can read that token.
- **So use a secondary Google account** for Colab, not your primary one. There is no benefit
  to giving this project your main account: Colab access is the same.
- **Revoke any time** at <https://myaccount.google.com/permissions> — nothing needs to be
  deleted on this side.
- **Never paste a long-lived token or a refresh token into chat.** A one-time authorization
  *code* is different: it is single-use and short-lived, and it is the only way to complete
  an OAuth flow in a headless box. Even so, revoke afterwards if you would rather it be
  short-lived too.
- `.secrets.d/` and `media/renders/` are in `.gitignore`.

---

## 5. Running a render job

```bash
bash tools/colab_render.sh          # T4
bash tools/colab_render.sh A100     # bigger, needs Pro
bash tools/colab_render.sh T4 --keep  # leave the VM up for interactive work
```

It builds `dist/`, provisions the runtime, installs Chrome + xvfb, serves the build, runs
`tools/render_shots.mjs` against it, downloads the PNGs to `media/renders/`, and **stops the
VM in a trap handler so it is released even if something fails**. A left-running VM burns
compute units while you sleep; the default is always to stop.

You can also just browse the world interactively on the VM:

```bash
colab console -s ymca          # shell on the VM
# then in there:
cd /content/ymca && python3 -m http.server 8080 --directory dist
colab url -s ymca              # prints a browser URL that connects to the session
```

---

## 6. Free-tier reality check

| Constraint | Reality |
|---|---|
| T4 availability | Queued at peak times; the CLI does not jump the queue |
| Session length | Bounded on the free tier; long renders can be cut off |
| Compute units | Same rates as the browser UI — the CLI changes *how* you access it, not what it costs |
| RAM | T4 instances are ~12 GB, far better than our 2 GB, but not enormous |
| Idle timeout | Colab reaps idle VMs — **stop it yourself** rather than relying on the reaper |

If T4s are scarce, the honest fallback is: **you** open the preview URL and tell me what it
looks like. That is what the last three turns have relied on, and it costs nothing.
