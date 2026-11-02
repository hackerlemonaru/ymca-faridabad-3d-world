#!/usr/bin/env python3
"""Run commands on the VPS over SSH. Keeps every call short and repeatable.

Usage:
    python3 tools/vpsrun.py "command one" "command two"
    python3 tools/vpsrun.py --file local.sh /root/remote.sh     # upload then run
    python3 tools/vpsrun.py --put local/file /root/remote/file
    python3 tools/vpsrun.py --get /root/remote/file local/file
"""
from __future__ import annotations

import sys
from pathlib import Path

import paramiko

SECRETS = Path("/home/user/.secrets.env")


def env() -> dict[str, str]:
    out: dict[str, str] = {}
    for line in SECRETS.read_text().splitlines():
        if "=" in line and not line.strip().startswith("#"):
            k, v = line.strip().split("=", 1)
            out[k] = v
    return out


def connect() -> paramiko.SSHClient:
    e = env()
    c = paramiko.SSHClient()
    c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    c.connect(e["VPS_HOST"], username=e["VPS_USER"], password=e["VPS_PASS"], timeout=30)
    return c


def run(c: paramiko.SSHClient, cmd: str, timeout: int = 1800) -> tuple[int, str]:
    ch = c.get_transport().open_session()
    ch.settimeout(timeout)
    ch.exec_command(cmd)
    buf = []
    while True:
        if ch.recv_ready():
            buf.append(ch.recv(65536).decode("utf-8", "replace"))
        elif ch.exit_status_ready():
            while ch.recv_ready():
                buf.append(ch.recv(65536).decode("utf-8", "replace"))
            break
        else:
            ch.status_event.wait(0.2)
    return ch.recv_exit_status(), "".join(buf)


def main() -> int:
    args = sys.argv[1:]
    c = connect()
    try:
        if args and args[0] == "--put":
            sf = c.open_sftp()
            sf.put(args[1], args[2])
            sf.close()
            print(f"put {args[1]} -> {args[2]}")
            return 0
        if args and args[0] == "--get":
            sf = c.open_sftp()
            sf.get(args[1], args[2])
            sf.close()
            print(f"got {args[1]} -> {args[2]}")
            return 0
        if args and args[0] == "--file":
            sf = c.open_sftp()
            sf.put(args[1], args[2])
            sf.close()
            chmod_cmd = f"chmod +x {args[2]} && nohup bash {args[2]} > {args[2]}.log 2>&1 < /dev/null & echo launched"
            rc, out = run(c, chmod_cmd, timeout=60)
            print(out.strip())
            return 0
        rc_all = 0
        for cmd in args:
            rc, out = run(c, cmd)
            print("### " + cmd)
            print(out.rstrip())
            print()
            rc_all = rc_all or rc
        return rc_all
    finally:
        c.close()


if __name__ == "__main__":
    raise SystemExit(main())
