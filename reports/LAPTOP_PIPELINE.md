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
