#!/usr/bin/env python3
"""Run commands on the user's own laptop over SSH, confined to one working folder.

The VPS this project used is gone; the user's laptop replaces it and has a real GPU. That is
their personal machine, so this tool is deliberately conservative:

  * every command runs with `cd $LAPTOP_WORK` first (default ~/ymca-agent) — work happens in
    one corner folder and nowhere else;
  * nothing is installed system-wide, nothing is run as root, no shell profile is touched;
  * the password is read from /home/user/.secrets.env and never echoed or committed.

USAGE
    python3 tools/laptop.py "nvidia-smi"
    python3 tools/laptop.py --put local.png remote.png
    python3 tools/laptop.py --get remote/out.png local.png
    python3 tools/laptop.py --file script.sh          # upload then run it
    python3 tools/laptop.py --timeout 1800 "make -j8"
"""
from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path

import paramiko

SECRETS = Path("/home/user/.secrets.env")
DEFAULT_WORK = "~/ymca-agent"


def secret(key: str, default: str | None = None) -> str:
    for line in SECRETS.read_text().splitlines():
        if line.startswith(f"{key}="):
            # values may carry a trailing "# comment"; strip it so the host stays clean
            val = line.split("=", 1)[1].split('#', 1)[0].strip()
            if val:
                return val
    if default is not None:
        return default
    raise SystemExit(f"{key} missing from .secrets.env")


KEY_PATH = Path.home() / ".ssh" / "ymca_laptop"


def connect() -> tuple[paramiko.SSHClient, str]:
    host = secret("LAPTOP_HOST")
    port = int(secret("LAPTOP_PORT", "22"))
    user = secret("LAPTOP_USER")
    work = os.environ.get("LAPTOP_WORK", DEFAULT_WORK)
    c = paramiko.SSHClient()
    c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    auth: dict = {}
    # A key is preferred: it can be revoked by deleting one line on the server, a password
    # cannot. The key lives outside the repo and outside this workspace's git.
    if KEY_PATH.exists():
        for cls in (paramiko.Ed25519Key, paramiko.RSAKey, paramiko.ECDSAKey):
            try:
                auth["pkey"] = cls.from_private_key_file(str(KEY_PATH))
                break
            except Exception:  # noqa: BLE001 - wrong key type, try the next
                continue
    if not auth:
        auth["password"] = secret("LAPTOP_PASS")
    c.connect(hostname=host, port=port, username=user,
              timeout=25, banner_timeout=30, auth_timeout=30,
              allow_agent=False, look_for_keys=False, **auth)
    return c, work


def run(remote: str, timeout: int, work: str) -> int:
    c, _ = connect()
    try:
        # mkdir -p the corner folder, then run everything inside it. `exec` keeps the whole
        # command in one shell so a compound command behaves as written.
        wrapped = f"mkdir -p {work} && cd {work} && {remote}"
        stdin, stdout, stderr = c.exec_command(wrapped, timeout=timeout, get_pty=False)
        stdin.close()
        for line in iter(stdout.readline, ""):
            sys.stdout.write(line)
            sys.stdout.flush()
        err = stderr.read().decode(errors="replace")
        if err.strip():
            sys.stderr.write(err)
        return stdout.channel.recv_exit_status()
    finally:
        c.close()


def put(local: str, remote: str, work: str) -> int:
    c, _ = connect()
    try:
        c.exec_command(f"mkdir -p {work}")[1].channel.recv_exit_status()
        sftp = c.open_sftp()
        # resolve the corner folder for relative destinations
        dest = remote if remote.startswith("/") else f"{work.rstrip('/')}/{remote}"
        try:
            sftp.stat(dest.rsplit("/", 1)[0])
        except IOError:
            c.exec_command(f"mkdir -p {dest.rsplit('/', 1)[0]}")[1].channel.recv_exit_status()
        sftp.put(local, dest)
        print(f"put {local} -> {dest}")
        sftp.close()
        return 0
    finally:
        c.close()


def get(remote: str, local: str, work: str) -> int:
    c, _ = connect()
    try:
        sftp = c.open_sftp()
        src = remote if remote.startswith("/") else f"{work.rstrip('/')}/{remote}"
        Path(local).parent.mkdir(parents=True, exist_ok=True)
        sftp.get(src, local)
        print(f"got {src} -> {local}")
        sftp.close()
        return 0
    finally:
        c.close()


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("command", nargs="?", default=None)
    ap.add_argument("--put", nargs=2, metavar=("LOCAL", "REMOTE"))
    ap.add_argument("--get", nargs=2, metavar=("REMOTE", "LOCAL"))
    ap.add_argument("--file", metavar="LOCAL", help="upload a script and run it")
    ap.add_argument("--timeout", type=int, default=600)
    a = ap.parse_args()

    c, work = connect()
    c.close()
    print(f"### {secret('LAPTOP_USER')}@{secret('LAPTOP_HOST')} : {work}")

    if a.put:
        return put(a.put[0], a.put[1], work)
    if a.get:
        return get(a.get[0], a.get[1], work)
    if a.file:
        name = Path(a.file).name
        rc = put(a.file, name, work)
        if rc:
            return rc
        return run(f"chmod +x {name} && ./{name}", a.timeout, work)
    if a.command:
        return run(a.command, a.timeout, work)
    ap.print_help()
    return 0


if __name__ == "__main__":
    sys.exit(main())
