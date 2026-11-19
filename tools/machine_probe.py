#!/usr/bin/env python3
"""Report the machine's real capabilities — CPU, RAM, disk, GPU, and toolchain.

Written because the first version returned null/false for most fields on Windows: it shelled
out to `sysctl`/`lscpu`/`lspci`, which do not exist there. This one detects the platform and
uses the right interface, so Windows gives real numbers instead of command-not-found text.

Pure standard library, no installs, read-only. Safe to run on someone's personal machine.

    python machine_probe.py          # human-readable
    python machine_probe.py --json   # machine-readable
"""
from __future__ import annotations

import json
import os
import platform
import shutil
import subprocess
import sys
from pathlib import Path

WIN = sys.platform.startswith("win")


def sh(cmd: list[str], timeout: int = 25, shell: bool = False) -> str:
    """Run a command and return stdout, or '' on any failure. Never raises."""
    try:
        p = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout,
                           shell=shell, errors="replace")
        return (p.stdout or "").strip()
    except Exception:  # noqa: BLE001 - a probe must never fail the caller
        return ""


def ps(script: str) -> str:
    """Run PowerShell and return stdout. Used only on Windows."""
    if not WIN:
        return ""
    return sh(["powershell", "-NoProfile", "-NonInteractive", "-Command", script], timeout=40)


def ps_json(script: str):
    """Run PowerShell returning JSON and parse it; None if it fails."""
    raw = ps(script)
    if not raw:
        return None
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        return None


# --------------------------------------------------------------------------- CPU
def cpu_info() -> dict:
    info: dict = {
        "arch": platform.machine(),
        "os": f"{platform.system()} {platform.release()}",
        "python": platform.python_version(),
        "logical_cpus": os.cpu_count(),
    }
    if WIN:
        data = ps_json(
            "Get-CimInstance Win32_Processor | "
            "Select-Object -First 1 Name,NumberOfCores,NumberOfLogicalProcessors,MaxClockSpeed | "
            "ConvertTo-Json -Compress")
        if isinstance(data, dict):
            info["model"] = (data.get("Name") or "").strip()
            info["cores"] = data.get("NumberOfCores")
            info["threads"] = data.get("NumberOfLogicalProcessors")
            info["threads_per_core"] = (
                round(data["NumberOfLogicalProcessors"] / data["NumberOfCores"], 2)
                if data.get("NumberOfCores") else None)
            info["max_mhz"] = data.get("MaxClockSpeed")
    else:
        cpuinfo = Path("/proc/cpuinfo")
        if cpuinfo.exists():
            for line in cpuinfo.read_text(errors="replace").splitlines():
                if line.startswith("model name"):
                    info["model"] = line.split(":", 1)[1].strip()
                    break
        mhz = sh(["bash", "-lc",
                  "lscpu 2>/dev/null | awk -F: '/Model name/{print $2; exit}'"])
        if mhz:
            info.setdefault("model", mhz)
    return info


# --------------------------------------------------------------------------- memory
def memory_info() -> dict:
    if WIN:
        data = ps_json("Get-CimInstance Win32_ComputerSystem | "
                       "Select-Object TotalPhysicalMemory | ConvertTo-Json -Compress")
        total = data.get("TotalPhysicalMemory") if isinstance(data, dict) else None
        return {"total_gb": round(total / 1024 ** 3, 1) if total else None}
    meminfo = Path("/proc/meminfo")
    if meminfo.exists():
        for line in meminfo.read_text().splitlines():
            if line.startswith("MemTotal"):
                kb = int(line.split()[1])
                return {"total_gb": round(kb / 1024 ** 2, 1)}
    return {"total_gb": None}


# --------------------------------------------------------------------------- disk
def disk_info() -> list[dict]:
    vols: list[dict] = []
    if WIN:
        data = ps_json(
            "Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' | "
            "Select-Object DeviceID,Size,FreeSpace | ConvertTo-Json -Compress")
        if isinstance(data, dict):
            data = [data]
        for d in data or []:
            size = d.get("Size") or 0
            free = d.get("FreeSpace") or 0
            vols.append({"mount": d.get("DeviceID"),
                         "total_gb": round(size / 1024 ** 3, 1) if size else None,
                         "free_gb": round(free / 1024 ** 3, 1) if free else None})
    else:
        try:
            st = os.statvfs("/")
            vols.append({"mount": "/",
                         "total_gb": round(st.f_blocks * st.f_frsize / 1024 ** 3, 1),
                         "free_gb": round(st.f_bavail * st.f_frsize / 1024 ** 3, 1)})
        except Exception:  # noqa: BLE001
            pass
    return vols


# --------------------------------------------------------------------------- GPU
def gpu_info() -> dict:
    info: dict = {"nvidia": None, "adapters": [], "cuda": None, "opencl": None}
    smi = shutil.which("nvidia-smi")
    if smi:
        out = sh([smi, "--query-gpu=name,memory.total,driver_version",
                  "--format=csv,noheader"])
        if out:
            info["nvidia"] = out.replace("\n", " | ")
            info["cuda"] = sh([smi, "--query-gpu=cuda_version", "--format=csv,noheader"]) or None
    if WIN:
        data = ps_json(
            "Get-CimInstance Win32_VideoController | "
            "Select-Object Name,@{n='VRAM_MB';e={[math]::Round($_.AdapterRAM/1MB)}},"
            "DriverVersion,CurrentHorizontalResolution,CurrentVerticalResolution | "
            "ConvertTo-Json -Compress")
        if isinstance(data, dict):
            data = [data]
        for d in data or []:
            info["adapters"].append({
                "name": (d.get("Name") or "").strip(),
                "vram_mb": d.get("VRAM_MB"),
                "driver": d.get("DriverVersion"),
                "mode": (f"{d.get('CurrentHorizontalResolution')}x"
                         f"{d.get('CurrentVerticalResolution')}"
                         if d.get("CurrentHorizontalResolution") else None),
            })
    else:
        out = sh(["bash", "-lc",
                  "lspci 2>/dev/null | grep -Ei 'vga|3d|display' || true"])
        for line in out.splitlines():
            info["adapters"].append({"name": line.strip()})
    # OpenCL matters here: no CUDA on an AMD laptop, so Blender/Cycles must go through HIP
    for probe in (["clinfo", "-l"],):
        if shutil.which(probe[0]):
            info["opencl"] = sh(probe).splitlines()[0] if sh(probe) else "present"
    return info


# --------------------------------------------------------------------------- tools
TOOLS = ["git", "python", "python3", "node", "npm", "ffmpeg", "ffprobe",
         "blender", "colmap", "magick", "convert", "7z", "cmake", "ninja",
         "nvidia-smi", "clinfo", "cloudflared", "zstd", "code"]


def software_info() -> dict:
    found: dict = {}
    for t in TOOLS:
        p = shutil.which(t)
        found[t] = p or None
    # version strings for the ones that matter to rendering
    for t, args in (("ffmpeg", ["-version"]), ("node", ["--version"]),
                    ("npm", ["--version"]), ("git", ["--version"])):
        if found.get(t):
            found[f"{t}_version"] = sh([found[t]] + args).splitlines()[0] if sh(
                [found[t]] + args) else None
    return found


def main() -> int:
    report = {
        "hostname": platform.node(),
        "cwd": os.getcwd(),
        "cpu": cpu_info(),
        "memory": memory_info(),
        "disk": disk_info(),
        "gpu": gpu_info(),
        "software": software_info(),
        "environment": {
            "virtualenv": os.environ.get("VIRTUAL_ENV"),
            "home": str(Path.home()),
            "is_windows": WIN,
            "has_cuda": bool(shutil.which("nvidia-smi")),
        },
    }
    if "--json" in sys.argv:
        print(json.dumps(report, indent=2))
        return 0

    c, m, g = report["cpu"], report["memory"], report["gpu"]
    print(f"host      {report['hostname']}   ({c['os']}, {c['arch']})")
    print(f"cpu       {c.get('model', '?')}")
    print(f"          {c.get('cores')}C / {c.get('threads')}T  @ {c.get('max_mhz')} MHz")
    print(f"memory    {m['total_gb']} GB")
    for v in report["disk"]:
        print(f"disk      {v['mount']}  {v['total_gb']} GB total, {v['free_gb']} GB free")
    if g["nvidia"]:
        print(f"gpu       NVIDIA: {g['nvidia']}  CUDA {g['cuda']}")
    for a in g["adapters"]:
        vram = f"{a.get('vram_mb')} MB" if a.get("vram_mb") else ""
        print(f"gpu       {a['name']} {vram} {a.get('driver') or ''}".rstrip())
    have = [t for t, p in report["software"].items() if p and not t.endswith("_version")]
    miss = [t for t, p in report["software"].items() if not p and not t.endswith("_version")]
    print(f"tools     have: {', '.join(have)}")
    print(f"          missing: {', '.join(miss)}")
    print(f"cuda      {'yes' if report['environment']['has_cuda'] else 'no'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
