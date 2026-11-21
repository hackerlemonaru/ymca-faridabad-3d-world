# Laptop pipeline — it renders

Written after the laptop was successfully connected and driven end to end. This supersedes
the "SSH is down" sections of `SSH_HANDOFF.md`.

## Connection

| item | value |
|---|---|
| endpoint | `laptop.aryandevv.space` (Cloudflare named tunnel → laptop:22) |
| user | `aryan` — a **Microsoft Account**, so password auth is impossible; key only |
| key | `~/.ssh/ymca_laptop` (ed25519, `ai-agent@aryandevv.space`) |
| runner | `python3 tools/laptop.py "<cmd>"` |

Cloudflare will not pass raw TCP on the edge, so every connection goes through
`cloudflared access ssh`. `tools/laptop.py` starts that listener once on `127.0.0.1:2223`
and reuses it; it fetches `cloudflared` itself if it is missing.

## The machine

```
MSI — Windows 11, AMD64
CPU     AMD Ryzen 5 5600H   6C / 12T @ 3301 MHz
RAM     31.4 GB
Disk    C: 458.5 GB, 60.6 GB free
GPU     Radeon RX 5500M (4 GB)  +  Radeon iGPU (512 MB)     no CUDA
Have    git, python 3.12, node 24.19, npm 11.17, ffmpeg 9.0.1, Chrome, clinfo, zstd, VS Code
Missing blender, colmap, ImageMagick, cmake, ninja
```

**No CUDA, so Colab is not needed for stills.** Renders run locally in headless Chrome.

## Ground rules honoured

Everything lives in `C:\Users\aryan\ymca-agent`. Python deps go in a venv at
`ymca-world\.venv`. No system installs, no Admin, no shell-profile edits. The project itself
is a git clone of the private repo; `game-assets/` (gitignored) was pushed over separately.

## How to render

```bash
# one shot
python3 tools/laptop.py "set SHOT_ONLY=v13-bank-front&& set HARDWARE_GL=0&& powershell -NoProfile -ExecutionPolicy Bypass -File render_shots.ps1"

# the FAST checkpoint set (14 frames, one per elevation)
python3 tools/laptop.py "set SHOT_FAST=1&& set HARDWARE_GL=0&& powershell -NoProfile -ExecutionPolicy Bypass -File render_shots.ps1"

# bring the PNGs back
python3 tools/laptop.py --get ymca-world/media/renders/v13-bank-front.png docs/renders/v41/bank-front.png
```

`render_shots.ps1` owns the dev server for the duration of one command: it starts Vite,
waits for port 5173, captures, then kills Vite. It has to — Windows sshd puts each session in
a job object, so a server started in one command is dead by the next.

**Speed: ~26 s for one frame, ~30 s for the whole 14-frame FAST set**, including Vite boot.
The old VPS took 90–130 s per frame.

## What had to be fixed to make headless rendering work

1. **Wrong browser.** Playwright's bundled Chromium is not installed here. Every launch now
   passes `channel="chrome"` and drives the real Chrome.
2. **`getContext` rejected with explicit attributes.** Three.js requests a context with its
   own attribute object and this driver refuses it —
   "A WebGL context could not be created. Reason: OES_packed_depth_stencil support is
   required" — while a plain `canvas.getContext('webgl2')` on the same page succeeds.
   `src/main.ts` now has `createRenderer()`, which catches that and retries with a
   self-created bare WebGL2 context. Only these drivers take the fallback.
3. **Swiftshader flags made it worse.** `--use-gl=angle --use-angle=swiftshader` fails with
   "Failed to create WebGL2RenderingContext". The software path that actually works is plain
   **`--disable-gpu`**.
4. **GPU path is unusable headless.** Headless Chrome + ANGLE/D3D11 creates a context for a
   bare page but not for the world (context lost, then "page caused context loss and was
   blocked"). `tools/webgl_matrix.py` and `tools/attr_probe.py` are the two probes that
   established this. Do not assume the GPU is being used — check.
5. **Command framing.** Windows OpenSSH mangles multi-line commands; `if not exist … mkdir`
   silently produced no output. Use one line, `mkdir … 2>nul & cd /d …`.
6. **Detached processes do not survive.** See above: use the one-session scripts.
7. **Console encoding.** npm emits cp1252; the runner decodes with `errors="replace"`.

## Boot facts worth knowing

```
[vegetation] 96 trees — 6 species
[optimizer]  22327 meshes -> 809 batches (21698 merged, 666 kept live)
[pbr]        17 sets, 33/34 library materials, 8 tagged, 82 meshes re-UV'd
[postFx]     composer present (capture uses the composer, so N8AO + bloom are in the frame)
world ready ~156 s under software GL at 1280x720
```

## Asset gap found and closed

`game-assets/weapons/` was missing — a casualty of the earlier workspace cleanup. It is
gitignored, so it was never in git, and `WeaponSystem` throws if a weapon model is missing,
which aborted the whole boot. Recovered all nine from the still-deployed HF Space into
`/home/user/game-assets/weapons/`. **The HF copy is currently the only complete copy — worth
folding into a durable backup.**

## Security notes for the user

1. `172.105.34.57` (the Minecraft VPS) accepts **8000, 3000, 5000, 8080, 18789, 11434**
   from the whole internet. Firewall to 22 + 443.
2. Laptop sshd is key-only now, which is right. Rotate the key by deleting the line in
   `C:\ProgramData\ssh\administrators_authorized_keys` when it is no longer needed.


---

# Toolchain installed (2026-11-19)

Everything below is inside `C:\Users\aryan\ymca-agent`. No Admin, no MSI, no services, no
machine-wide PATH. `install_tools.ps1` is idempotent and resumable; `verify_tools.ps1`
exercises each tool with a real invocation.

## Verified working (16/16)

| tool | version | how it is used |
|---|---|---|
| Python (venv) | 3.12.10 | every script in `tools/` |
| Node / npm | 24.19.0 / 11.17.0 | Vite, the world build |
| git | 2.55.0 | pull, commit |
| ffmpeg / ffprobe | 9.0.1 | frame extraction, video re-scan, PNG->JPEG |
| ImageMagick | 7.1.2-36 Q16-HDRI | contact sheets, colour sampling, montages |
| **Blender** | **4.5.9 LTS** | GLB cleanup, decimation, tree geometry |
| **COLMAP** | **4.2.1 (nocuda)** | photogrammetry from the 360 footage |
| playwright | 1.65.2 + bundled Chromium | drives headless capture |
| numpy / scipy | 2.5.5 / latest | numeric work |
| opencv-python | 5.1.0 | undistortion, measurement |
| trimesh / pygltflib | 5.2.1 | GLB inspection, bounds, decimation checks |
| pyproj | 3.8.0 | metres <-> lat/lon around the campus origin |

COLMAP is the **nocuda** build on purpose: no CUDA device here, and it is 122 MB instead of
415 MB for the same features minus CUDA.

## Disk

```
corner folder total   2,247 MB
  tools\blender         883 MB
  tools\colmap          339 MB
  tools\imagemagick     251 MB
  ymca-world            774 MB
playwright cache        746 MB   (user scope, outside the corner folder)
free on C:            65.0 GB of 458.5 GB
```

`_downloads/` (the 500 MB of archives) is deleted once extraction succeeds — re-running the
installer re-fetches only what is missing.

## Honest note on the GPU

`verify_tools.ps1` reports the renderer string, and with the d3d11 flags it prints
**`no-context`**. The Radeon *is* reachable (a bare page gets a context, and
`docs/renders/v41` was first produced while probing this), but the world's boot reliably
loses the context on the headless ANGLE/D3D11 path. **Captures therefore run software GL via
`--disable-gpu`, and that is stable.** One frame now takes ~25 s wall clock including Vite
boot; the 14-frame FAST set takes ~30 s. The old VPS took 90-130 s per frame.

## Two traps worth remembering

1. **PowerShell 5.1 reads `.ps1` as ANSI.** A single em-dash in a comment is a parse error
   when the file has crossed SSH. Every `.ps1` in `tools/` is kept pure ASCII.
2. **Never pass switch-style parameters through this runner.** cmd.exe hands a
   comma-separated value to PowerShell as one token, so `-Only python,playwright` binds to
   `$Root` and the install lands in a folder named after the list. Scripts take configuration
   from environment variables (`TOOLS_ONLY`, `SHOT_ONLY`, `SHOT_FAST`, `HARDWARE_GL`).
