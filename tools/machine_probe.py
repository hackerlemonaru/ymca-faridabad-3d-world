#!/usr/bin/env python3
"""Report the hardware of whichever machine this runs on, so work is sized to it.

Usage:  python3 tools/machine_probe.py
It is deliberately dependency-free (stdlib + optional torch/nvidia-smi) so it can be piped
straight into a shell on the user's laptop and run without installing anything.
"""
from __future__ import annotations

import json
import os
import platform
import shutil
import subprocess
import sys


def sh(cmd: str, timeout: int = 20) -> str:
    try:
        r = subprocess.run(cmd, shell=True, capture_output=True, text=True, timeout=timeout)
        return (r.stdout or r.stderr).strip()
    except Exception as e:  # noqa: BLE001
        return f"<{type(e).__name__}>"


def cpu() -> dict:
    d: dict = {
        "arch": platform.machine(),
        "os": f"{platform.system()} {platform.release()}",
        "python": platform.python_version(),
        "logical_cpus": os.cpu_count(),
    }
    d["model"] = (sh("sysctl -n machdep.cpu.brand_string")
                  or sh("lscpu | grep -m1 'Model name' | cut -d: -f2")
                  or sh("wmic cpu get name /value")).strip()
    d["cores_per_socket"] = sh("lscpu | grep -m1 'Core(s) per socket' | cut -d: -f2").strip()
    d["threads_per_core"] = sh("lscpu | grep -m1 'Thread(s) per core' | cut -d: -f2").strip()
    d["max_mhz"] = sh("lscpu | grep -m1 'CPU max MHz' | cut -d: -f2").strip()
    if platform.system() == "Darwin":
        d["p_cores"] = sh("sysctl -n hw.perflevel0.logicalcpu")
        d["e_cores"] = sh("sysctl -n hw.perflevel1.logicalcpu")
        d["chip"] = sh("sysctl -n hw.model") or sh("system_profiler SPHardwareDataType | "
                                                   "grep -m1 'Chip'")
    return d


def mem() -> dict:
    if platform.system() == "Darwin":
        total = sh("sysctl -n hw.memsize")
    else:
        total = sh("awk '/MemTotal/{print $2*1024}' /proc/meminfo")
    try:
        total_gb = round(int(total) / 1e9, 1)
    except ValueError:
        total_gb = None
    return {"total_gb": total_gb}


def disk() -> list[dict]:
    out = []
    r = sh("df -k . 2>/dev/null | tail -1").split()
    if len(r) >= 4:
        try:
            out.append({"mount": r[-1], "total_gb": round(int(r[1]) / 1e6, 1),
                        "free_gb": round(int(r[3]) / 1e6, 1)})
        except ValueError:
            pass
    return out


def gpu() -> dict:
    d: dict = {}
    if shutil.which("nvidia-smi"):
        q = ("name,memory.total,driver_version,compute_cap,utilization.gpu,temperature.gpu")
        raw = sh(f"nvidia-smi --query-gpu={q} --format=csv,noheader")
        d["nvidia"] = [line.split(", ") for line in raw.splitlines() if line.strip()]
        d["cuda_version"] = sh("nvidia-smi | grep -o 'CUDA Version: [0-9.]*'").split(": ")[-1]
        d["max_cores_sm"] = None
        try:
            import torch  # noqa: PLC0415
            d["torch"] = torch.__version__
            d["torch_cuda"] = torch.cuda.is_available()
            if torch.cuda.is_available():
                d["cuda_device"] = torch.cuda.get_device_name(0)
                d["cuda_capability"] = torch.cuda.get_device_capability(0)
        except Exception:  # noqa: BLE001
            d["torch"] = "not installed"
    elif platform.system() == "Darwin":
        d["apple"] = sh("system_profiler SPDisplaysDataType | grep -E 'Chipset Model|Cores|Vendor|Metal'")
        d["metal"] = sh("system_profiler SPDisplaysDataType | grep -m1 Metal")
    else:
        d["nvidia"] = "none found"
        d["lspci_vga"] = sh("lspci 2>/dev/null | grep -i 'vga\\|3d\\|display' | head -3")
    return d


def software() -> dict:
    tools = ["git", "ffmpeg", "blender", "python3", "node", "npm", "nvidia-smi", "colmap",
             "convert", "magick", "zstd", "colab"]
    return {t: (shutil.which(t) or None) for t in tools}


def main() -> int:
    report = {
        "hostname": platform.node(),
        "cpu": cpu(),
        "memory": mem(),
        "disk": disk(),
        "gpu": gpu(),
        "software": software(),
        "load": sh("uptime"),
    }
    print(json.dumps(report, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
