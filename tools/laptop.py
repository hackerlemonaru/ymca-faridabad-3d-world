#!/usr/bin/env python3
"""Run commands on the user's own laptop over SSH, confined to one working folder.

The VPS this project used is gone; the user's laptop (Windows, `MSI`) replaces it. That is
their personal machine, so this tool is deliberately conservative:

  * every command runs inside ONE corner folder (default `C:\\Users\\aryan\\ymca-agent`);
  * nothing is installed system-wide, nothing needs Admin, no shell profile is touched;
  * auth is key-only — the account is a Microsoft Account, so no password can exist;
  * the key lives at ~/.ssh/ymca_laptop, outside the repo, and is never committed.

The laptop is behind CGNAT, published by a Cloudflare named tunnel at
`laptop.aryandevv.space`. Cloudflare will not pass raw TCP on the edge, so each connection
goes through `cloudflared access ssh`, exactly as the sshd side documents.

USAGE
    python3 tools/laptop.py "hostname"
    python3 tools/laptop.py --put local.png shots/local.png
    python3 tools/laptop.py --get shots/out.png local.png
    python3 tools/laptop.py --file script.ps1            # upload then run it
    python3 tools/laptop.py --timeout 1800 "blender -b scene.blend -f 1"
"""
from __future__ import annotations

import argparse
import os
import re
import shlex
import socket
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

SECRETS = Path("/home/user/.secrets.env")
KEY_PATH = Path.home() / ".ssh" / "ymca_laptop"
CF_BIN = Path("/tmp/cloudflared")
SSH_CONFIG = Path("/tmp/ymca_ssh_config")
CF_PROXY_PORT = 2223
CF_PROXY_LOG = Path("/tmp/cf_proxy.log")

# Where work happens on the laptop. Everything this tool does stays inside it.
DEFAULT_WORK = r"C:\Users\aryan\ymca-agent"


def secret(key: str, default: str | None = None) -> str:
    for line in SECRETS.read_text().splitlines():
        if line.startswith(f"{key}="):
            # values may carry a trailing "# comment"; strip it so the host stays clean
            val = line.split("=", 1)[1].split("#", 1)[0].strip()
            if val:
                return val
    if default is not None:
        return default
    raise SystemExit(f"{key} missing from .secrets.env")


def host() -> str:
    return secret("LAPTOP_HOST", "laptop.aryandevv.space")


def user() -> str:
    return secret("LAPTOP_USER", "aryan")


def work() -> str:
    return os.environ.get("LAPTOP_WORK", DEFAULT_WORK)


def ensure_cloudflared() -> None:
    if CF_BIN.exists():
        return
    print("fetching cloudflared ...", flush=True)
    url = ("https://github.com/cloudflare/cloudflared/releases/latest/download/"
           "cloudflared-linux-amd64")
    req = urllib.request.Request(url, headers={"User-Agent": "curl/8"})
    with urllib.request.urlopen(req, timeout=180) as r:
        CF_BIN.write_bytes(r.read())
    CF_BIN.chmod(0o755)


def ensure_proxy() -> int:
    """Keep one `cloudflared access ssh` listener alive and reuse it for every call.

    Spawning cloudflared per command adds ~3 s of handshake each time; a long-lived local
    listener keeps interactive work snappy.
    """
    ensure_cloudflared()
    with socket.socket() as s:
        if s.connect_ex(("127.0.0.1", CF_PROXY_PORT)) == 0:
            return CF_PROXY_PORT
    with open(CF_PROXY_LOG, "ab") as log:
        subprocess.Popen(
            [str(CF_BIN), "access", "ssh", "--hostname", host(),
             "--url", f"127.0.0.1:{CF_PROXY_PORT}"],
            stdout=log, stderr=log, start_new_session=True)
    for _ in range(60):
        time.sleep(0.5)
        with socket.socket() as s:
            if s.connect_ex(("127.0.0.1", CF_PROXY_PORT)) == 0:
                return CF_PROXY_PORT
    raise SystemExit(f"cloudflared proxy did not come up; see {CF_PROXY_LOG}")


def write_ssh_config(port: int) -> Path:
    """A private ssh config, so nothing in the user's environment is touched."""
    SSH_CONFIG.write_text(
        "Host ymca-laptop\n"
        f"  HostName 127.0.0.1\n"
        f"  Port {port}\n"
        f"  User {user()}\n"
        f"  IdentityFile {KEY_PATH}\n"
        "  IdentitiesOnly yes\n"
        "  PubkeyAuthentication yes\n"
        "  PasswordAuthentication no\n"
        "  StrictHostKeyChecking no\n"
        "  UserKnownHostsFile /dev/null\n"
        "  LogLevel ERROR\n"
        "  ServerAliveInterval 15\n"
        "  ServerAliveCountMax 8\n"
        "  Compression no\n"
    )
    SSH_CONFIG.chmod(0o600)
    return SSH_CONFIG


def ssh_base() -> list[str]:
    if not KEY_PATH.exists():
        raise SystemExit(f"ssh key missing at {KEY_PATH}")
    port = ensure_proxy()
    cfg = write_ssh_config(port)
    return ["ssh", "-F", str(cfg), "-o", "BatchMode=yes", "ymca-laptop"]


def win_quote(s: str) -> str:
    return '"' + s.replace('"', r"\"") + '"'


def wrap_remote(command: str) -> str:
    """Run everything inside the corner folder, creating it if needed.

    The remote shell is cmd.exe (Windows OpenSSH default). Two hard-won details:

      * it must be ONE line — Windows OpenSSH mangles a multi-line command and the
        `if exist` form silently produces no output at all;
      * `mkdir ... 2>nul` is used because `mkdir` on an existing folder exits non-zero and
        that status would swallow the rest of the chain.
    """
    w = win_quote(work())
    return f"mkdir {w} 2>nul & cd /d {w} && {command}"


def run(command: str, timeout: int) -> int:
    wrapped = wrap_remote(command)
    p = subprocess.run(ssh_base() + [wrapped], capture_output=True, text=True,
                       encoding="utf-8", errors="replace", timeout=timeout)
    out = p.stdout.replace("\r\n", "\n")
    err = p.stderr.replace("\r\n", "\n")
    if out.strip():
        sys.stdout.write(out if out.endswith("\n") else out + "\n")
    # Windows sshd prepends a harmless host-key warning; keep real errors only
    err = "\n".join(l for l in err.splitlines()
                    if "Permanently added" not in l and "Warning:" not in l)
    if err.strip():
        sys.stderr.write(err + "\n")
    return p.returncode


def scp_base() -> list[str]:
    port = ensure_proxy()
    probe = f"127.0.0.1:{port}"
    return ["scp", "-r",
            "-o", f"IdentityFile={KEY_PATH}",
            "-o", "IdentitiesOnly=yes",
            "-o", "StrictHostKeyChecking=no",
            "-o", "UserKnownHostsFile=/dev/null",
            "-o", "LogLevel=ERROR",
            "-P", str(port)]


def to_windows_path(p: str) -> str:
    """Accept forward-slash paths and make them absolute inside the corner folder."""
    if re.match(r"^[A-Za-z]:", p) or p.startswith("/"):
        return p
    return work().replace("\\", "/") + "/" + p


def put(local: str, remote: str) -> int:
    dest = f"{user()}@127.0.0.1:{to_windows_path(remote)}"
    run(f'mkdir {win_quote(Path(remote).parent.as_posix())} 2>nul', 60)
    p = subprocess.run(scp_base() + [local, dest], capture_output=True, text=True,
                       encoding="utf-8", errors="replace", timeout=900)
    if p.returncode == 0:
        print(f"put {local} -> {to_windows_path(remote)}")
    else:
        sys.stderr.write(p.stderr)
    return p.returncode


def get(remote: str, local: str) -> int:
    Path(local).parent.mkdir(parents=True, exist_ok=True)
    src = f"{user()}@127.0.0.1:{to_windows_path(remote)}"
    p = subprocess.run(scp_base() + [src, local], capture_output=True, text=True,
                       encoding="utf-8", errors="replace", timeout=900)
    if p.returncode == 0:
        print(f"got {to_windows_path(remote)} -> {local}")
    else:
        sys.stderr.write(p.stderr)
    return p.returncode


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("command", nargs="?", default=None)
    ap.add_argument("args", nargs=argparse.REMAINDER, help="args for --file")
    ap.add_argument("--put", nargs=2, metavar=("LOCAL", "REMOTE"))
    ap.add_argument("--get", nargs=2, metavar=("REMOTE", "LOCAL"))
    ap.add_argument("--file", metavar="LOCAL", help="upload a script and run it")
    ap.add_argument("--timeout", type=int, default=600)
    a = ap.parse_args()

    print(f"### {user()}@{host()} : {work()}")
    if a.put:
        return put(a.put[0], a.put[1])
    if a.get:
        return get(a.get[0], a.get[1])
    if a.file:
        name = Path(a.file).name
        rc = put(a.file, name)
        if rc:
            return rc
        low = name.lower()
        if low.endswith(".ps1"):
            # extra args after `--` are forwarded to the script. Strip the bare `--`, and
            # double-quote (not shlex): the remote side is cmd.exe, which does not
            # understand single-quoted arguments.
            extra_args = [x for x in a.args if x != "--"]
            extra = " ".join(win_quote(x) if " " in x else x for x in extra_args)
            return run(f'powershell -NoProfile -ExecutionPolicy Bypass -File "{name}" {extra}',
                       a.timeout)
        if low.endswith(".bat") or low.endswith(".cmd"):
            return run(f'call "{name}"', a.timeout)
        return run(f'python "{name}"', a.timeout)
    if a.command:
        return run(a.command, a.timeout)
    ap.print_help()
    return 0


if __name__ == "__main__":
    sys.exit(main())
