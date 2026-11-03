#!/usr/bin/env python3
"""Render the verification shots on the VPS and pull them back into the workspace.

WHY THIS EXISTS
The GitHub Actions route works but costs a full cycle per look: dispatch, queue, a fresh
`npm ci`, a 409-file asset pull from HF, Playwright install, render, then an artifact
download that needs a redirect dance on top. Measured 6-9 minutes per cycle, and the
sandbox cannot iterate inside it.

The VPS (6 vCPU / 16 GB, no GPU) runs the same SwiftShader pass with a hot npm cache, a
warm asset library, Chromium already installed and a server already running. A single
frame comes back in under two minutes; the whole FAST set in ~5.

Usage (from the workspace):
    python3 tools/vps_render.py                 # FAST set, 3 workers
    python3 tools/vps_render.py --full          # all shots at 900x520
    python3 tools/vps_render.py --only garden   # one shot
    python3 tools/vps_render.py --no-sync       # render what is already on the box

Credentials come from /home/user/.secrets.env (VPS_HOST / VPS_USER / VPS_PASS). Never
committed.
"""
from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path

import paramiko

ROOT = Path(__file__).resolve().parent.parent
SECRETS = Path("/home/user/.secrets.env")
REMOTE = "/root/ymca/repo"
LOCAL_OUT = ROOT / "media" / "renders"


def secrets() -> dict[str, str]:
    out: dict[str, str] = {}
    if SECRETS.exists():
        for line in SECRETS.read_text().splitlines():
            if "=" in line and not line.strip().startswith("#"):
                k, v = line.strip().split("=", 1)
                out[k] = v
    for k in ("VPS_HOST", "VPS_USER", "VPS_PASS", "GITHUB_TOKEN"):
        if k in os.environ:
            out[k] = os.environ[k]
    return out


def connect(env: dict[str, str]) -> paramiko.SSHClient:
    c = paramiko.SSHClient()
    c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    c.connect(env["VPS_HOST"], username=env["VPS_USER"], password=env["VPS_PASS"], timeout=25)
    return c


def run(c: paramiko.SSHClient, cmd: str, timeout: int = 1800) -> int:
    ch = c.get_transport().open_session()
    ch.exec_command(cmd)
    while True:
        if ch.recv_ready():
            sys.stdout.write(ch.recv(65536).decode("utf-8", "replace"))
            sys.stdout.flush()
        if ch.recv_stderr_ready():
            sys.stdout.write(ch.recv_stderr(65536).decode("utf-8", "replace"))
            sys.stdout.flush()
        if ch.exit_status_ready() and not ch.recv_ready() and not ch.recv_stderr_ready():
            return ch.recv_exit_status()


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--full", action="store_true")
    ap.add_argument("--only", default="")
    ap.add_argument("--workers", type=int, default=3)
    ap.add_argument("--no-sync", action="store_true")
    args = ap.parse_args()

    env = secrets()
    if "VPS_HOST" not in env:
        sys.exit("VPS_HOST not in /home/user/.secrets.env")

    c = connect(env)

    if not args.no_sync:
        tok = env.get("GITHUB_TOKEN", "")
        print(f"--- syncing {REMOTE}")
        run(c, f"cd {REMOTE} && git remote set-url origin https://{tok}@github.com/"
               "hackerlemonaru/ymca-faridabad-3d-world.git 2>/dev/null; "
               f"cd {REMOTE} && git fetch -q origin main && git reset -q --hard origin/main "
               "&& git log --oneline -1")
        print("--- building")
        run(c, f"cd {REMOTE} && npm install --silent >/dev/null 2>&1; npm run build 2>&1 | tail -2")

    print("--- rendering")
    run(c, f"rm -f {REMOTE}/media/renders/*.png")
    mode = "full" if args.full else "fast"
    if args.only:
        run(c, f"cd {REMOTE} && fuser -k 5173/tcp 2>/dev/null; "
               "(python3 -m http.server 5173 --bind 127.0.0.1 --directory dist >/tmp/serve.log 2>&1 &); "
               "sleep 2; "
               f"FAST={0 if args.full else 1} SHOT_ONLY={args.only} SHOT_URL='http://127.0.0.1:5173/?capture=1' "
               "python3 tools/local_shots.py")
    else:
        run(c, f"cd {REMOTE} && bash tools/vps_shots.sh {mode} {args.workers}")

    print("--- pulling frames back")
    LOCAL_OUT.mkdir(parents=True, exist_ok=True)
    sftp = c.open_sftp()
    remote_dir = f"{REMOTE}/media/renders"
    got = 0
    for name in sftp.listdir(remote_dir):
        if name.endswith(".png"):
            sftp.get(f"{remote_dir}/{name}", str(LOCAL_OUT / name))
            got += 1
    sftp.close()
    c.close()
    print(f"pulled {got} frames -> {LOCAL_OUT}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
