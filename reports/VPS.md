# The VPS render box

A dedicated Ubuntu 24.04 box has replaced the GitHub Actions render workflow for day-to-day
visual verification.

| | |
|---|---|
| **Host** | `45.79.122.45` (root) |
| **Spec** | 6 vCPU · 15 GB RAM · 297 GB free · **no GPU** (QEMU/Bochs VGA) |
| **OS** | Ubuntu 24.04.4 LTS, kernel 6.8 |
| **Repo** | `/root/ymca/repo` (clone of `hackerlemonaru/ymca-faridabad-3d-world`) |
| **Assets** | `/root/ymca/repo/game-assets` (97 MB) + `reference-images` (5.3 MB), pulled from the HF mirror |
| **Credentials** | `/home/user/.secrets.env` → `VPS_HOST` / `VPS_USER` / `VPS_PASS` |

**Never commit the password.** It is in `.secrets.env` only.

## Why it is faster than CI even though the CPU is slower per core

The render is pure SwiftShader — CPU bound, and a still does not care which process draws
it. Measured on this box (FAST checkpoint set, 11 frames):

| setup | wall clock |
|---|---|
| 1 worker, sequential | 7 m 36 s |
| 3 workers in parallel | 5 m 36 s |
| GitHub Actions, same 11 frames | 6–9 min **plus** dispatch/poll/artifact download |

Per-frame cost is ~110 s at 640×370 and ~16-20 s per frame more at 900×520, and it scales
almost linearly with workers because each Chromium + scene is only ~2 GB. 4 workers on the
full 19-shot set (900×520) took 9 m 41 s end to end.

The real win is iteration: a single frame with `--only` comes back in **under 3 minutes**
including sync and build, which is what makes it possible to check a fix inside one turn
instead of queueing a job and waiting for an artifact.

## Usage

From the workspace:

```bash
python3 tools/vps_render.py                     # FAST set, 3 workers
python3 tools/vps_render.py --full --workers 4  # all 19 shots at 900x520
python3 tools/vps_render.py --only garden       # one shot
python3 tools/vps_render.py --no-sync           # render whatever is on the box
```

The script syncs the repo (`git reset --hard origin/main`), rebuilds, renders, clears the
remote `media/renders`, and SFTPs the frames back into `media/renders/`.

On the box directly:

```bash
cd /root/ymca/repo && bash tools/vps_shots.sh full 4
```

## First-time setup (already done — for reference)

```bash
apt-get install -y nodejs python3-pip git          # Node 22 via NodeSource
pip3 install --break-system-packages huggingface_hub playwright paramiko
python3 -m playwright install --with-deps chromium
git clone https://<token>@github.com/hackerlemonaru/ymca-faridabad-3d-world.git /root/ymca/repo
cd /root/ymca/repo && HF_TOKEN=... python3 tools/hf_assets_pull.py
```

Notes:
* `pip3 install` needs `--break-system-packages` on 24.04, and `huggingface_hub` needs
  `--ignore-installed typing_extensions` because the Debian copy has no RECORD file.
* `pkill -f "http.server 5173"` **kills the SSH session** — the pattern matches sshd's own
  command line. Use `fuser -k 5173/tcp`.
