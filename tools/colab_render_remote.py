# COLAB RENDER — runs ON the Colab VM as a Jupyter kernel script.
#
# `colab exec` executes a Python file in a kernel; it cannot run a shell command line.
# This is the whole render pipeline as one Python script.
#
# Expects /content/dist.tgz to have been uploaded already. Leaves /content/renders.tgz
# behind for the caller to download.

import json
import os
import shutil
import subprocess
import sys
import time

CONTENT = "/content"
DIST = f"{CONTENT}/ymca/dist"
RENDERS = f"{CONTENT}/renders"
PORT = 8765

SHOTS = [
    {"name": "b12-entrance", "pos": [-140, 2.1, -17.5], "look": [-140, 3.4, -9]},
    {"name": "b12-entrance-3q", "pos": [-152.5, 3.0, -16.5], "look": [-138, 3.0, -8.5]},
    {"name": "b12-ramp-close", "pos": [-127.5, 1.9, -14.5], "look": [-136, 0.9, -11.5]},
    {"name": "b12-front-north", "pos": [-140, 9.0, -19], "look": [-140, 9.0, -9]},
    {"name": "b12-balconies-west", "pos": [-164, 9.0, 7], "look": [-149, 11.5, 7]},
    {"name": "b12-stair-east", "pos": [-113, 7.5, 15.5], "look": [-128.5, 12.0, 6.5]},
    {"name": "b12-stair-low", "pos": [-119, 2.0, 1.5], "look": [-128.5, 9.0, 6.0]},
    {"name": "b12-soil-field", "pos": [-163, 5.0, 7], "look": [-152, 0.8, 7]},
    {"name": "b12-overview", "pos": [-108, 30, -28], "look": [-140, 8, 7]},
    {"name": "avenue-road-low", "pos": [-95, 0.55, 88], "look": [-140, 0.35, 84]},
]


def sh(cmd, timeout=1800, check=True):
    print(f"$ {cmd}", flush=True)
    p = subprocess.run(cmd, shell=True, capture_output=True, text=True, timeout=timeout)
    tail = (p.stdout or "")[-1500:] + (("\n[stderr]\n" + p.stderr[-1500:]) if p.stderr else "")
    if tail.strip():
        print(tail, flush=True)
    if check and p.returncode != 0:
        raise RuntimeError(f"command failed ({p.returncode}): {cmd}")
    return p


# --------------------------------------------------------------------- 1. GPU?
sh("nvidia-smi --query-gpu=name,memory.total,driver_version --format=csv")

# --------------------------------------------------------------------- 2. dist
sh(f"rm -rf {DIST} && mkdir -p {DIST} && tar -xzf {CONTENT}/dist.tgz -C {DIST}")
print("dist files:", len(os.listdir(f"{DIST}/assets")) if os.path.isdir(f"{DIST}/assets") else "?")

# --------------------------------------------------------------------- 3. browser
# Hand-written apt lists break on Ubuntu 24.04 (libasound2 is libasound2t64 there), so
# let Playwright resolve its own dependencies, then add Xvfb separately. Headless Chrome
# on a Colab VM tends to fall back to SwiftShader; a headed browser on a virtual display
# gets the real T4 through ANGLE/GL.
sh("python3 -m pip install -q playwright", timeout=900)
sh("python3 -m playwright install chromium", timeout=1800)
sh("python3 -m playwright install-deps chromium", timeout=1800, check=False)
sh("apt-get install -y -qq xvfb > /dev/null", timeout=900, check=False)
sh("which Xvfb xvfb-run || true", check=False)

# --------------------------------------------------------------------- 4. server
os.makedirs(RENDERS, exist_ok=True)
srv = subprocess.Popen(
    [sys.executable, "-m", "http.server", str(PORT), "--bind", "127.0.0.1", "--directory", DIST],
    stdout=subprocess.DEVNULL,
    stderr=subprocess.DEVNULL,
)
time.sleep(2)
print("static server up on", PORT, "pid", srv.pid, flush=True)

# --------------------------------------------------------------------- 5. capture
import os as _os

xvfb = subprocess.Popen(
    ["Xvfb", ":99", "-screen", "0", "1600x900x24", "-nolisten", "tcp"],
    stdout=subprocess.DEVNULL,
    stderr=subprocess.DEVNULL,
)
_os.environ["DISPLAY"] = ":99"
time.sleep(2)
print("Xvfb up on :99", flush=True)

from playwright.sync_api import sync_playwright

URL = f"http://127.0.0.1:{PORT}/?capture=1"
errors = []
made = []

try:
    with sync_playwright() as pw:
        # Headless Chrome gets the real GPU through ANGLE/GL here (SwiftShader is the
        # fallback that kept dying on the 2 GB sandbox).
        browser = pw.chromium.launch(
            headless=False,  # headed on the Xvfb display, so the real GPU is used
            args=[
                "--no-sandbox",
                "--disable-dev-shm-usage",
                "--enable-gpu",
                "--ignore-gpu-blocklist",
                "--enable-gpu-rasterization",
                "--use-gl=angle",
                "--use-angle=gl",
                "--force-device-scale-factor=1",
                "--window-size=1600,900",
            ],
        )
        page = browser.new_page(viewport={"width": 1600, "height": 900})
        page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
        page.on("console", lambda m: errors.append(f"console: {m.text}") if m.type == "error" else None)

        print("loading", URL, flush=True)
        page.goto(URL, wait_until="domcontentloaded", timeout=240000)
        page.wait_for_function(
            "() => !!window.__ymcaWorld && document.getElementById('loading-screen')?.classList.contains('hidden')",
            timeout=240000,
        )
        print("world ready", flush=True)

        gl = page.evaluate(
            "() => { const c = document.createElement('canvas');"
            "const g = c.getContext('webgl2'); if (!g) return 'no webgl2';"
            "const d = g.getExtension('WEBGL_debug_renderer_info');"
            "return d ? g.getParameter(d.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER); }"
        )
        print("GL renderer:", gl, flush=True)

        def settle(n=10):
            page.evaluate(
                "(n) => new Promise(res => { let i = 0;"
                "const t = () => (++i >= n ? res() : requestAnimationFrame(t)); requestAnimationFrame(t); })",
                n,
            )

        for shot in SHOTS:
            page.evaluate(
                "(s) => { const c = window.__ymcaWorld.camera;"
                "c.position.set(s.pos[0], s.pos[1], s.pos[2]);"
                "c.lookAt(s.look[0], s.look[1], s.look[2]); c.updateMatrixWorld(true); }",
                shot,
            )
            settle(10)
            out = f"{RENDERS}/{shot['name']}.png"
            page.screenshot(path=out)
            made.append(out)
            print("  wrote", out, os.path.getsize(out), "bytes", flush=True)

        browser.close()
finally:
    srv.terminate()
    try:
        xvfb.terminate()
    except Exception:
        pass

print("errors:", json.dumps(errors[:12], indent=1) if errors else "none")
sh(f"cd {CONTENT} && tar -czf renders.tgz -C {RENDERS} . && ls -l renders.tgz")
print("DONE", len(made), "shots")
