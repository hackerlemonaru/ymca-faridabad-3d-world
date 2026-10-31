# COLAB RENDER — runs ON the Colab VM as a Jupyter kernel script.
#
# `colab exec` executes a Python file in a kernel; it cannot run a shell command line.
# This is the whole render pipeline as one Python script.
#
# Expects /content/dist.tgz to have been uploaded already. Leaves /content/renders.tgz
# behind for the caller to download.
#
# NOTE ON THE SPLIT BELOW: Playwright's sync API cannot be used inside a running asyncio
# loop, and a Jupyter kernel always has one. So the capture half is written to its own
# file and executed as a plain `python3` subprocess.

import json
import os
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

CAPTURE_SRC = '''
import json, os, subprocess, sys, time

RENDERS = "%(renders)s"
URL = "http://127.0.0.1:%(port)d/?capture=1"

xvfb = subprocess.Popen(["Xvfb", ":99", "-screen", "0", "1600x900x24", "-nolisten", "tcp"],
                        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
os.environ["DISPLAY"] = ":99"
time.sleep(2)

from playwright.sync_api import sync_playwright

errors, made = [], []
with sync_playwright() as pw:
    browser = pw.chromium.launch(
        headless=False,
        args=["--no-sandbox", "--disable-dev-shm-usage", "--enable-gpu",
              "--ignore-gpu-blocklist", "--enable-gpu-rasterization",
              # Try the real T4 first via ANGLE-over-Vulkan; if the VM has no usable
              # GLX this falls back to Mesa llvmpipe, which still renders correctly,
              # just slowly — hence the long screenshot timeouts below.
              "--use-angle=vulkan", "--enable-features=Vulkan",
              "--use-gl=angle",
              "--force-device-scale-factor=1", "--window-size=1280,720"],
    )
    page = browser.new_page(viewport={"width": 1280, "height": 720})
    page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
    page.on("console", lambda m: errors.append("console: " + m.text) if m.type == "error" else None)

    print("loading", URL, flush=True)
    page.goto(URL, wait_until="domcontentloaded", timeout=240000)
    page.wait_for_function(
        "() => !!window.__ymcaWorld && "
        "document.getElementById('loading-screen')?.classList.contains('hidden')",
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
    slow = "llvmpipe" in gl or "SwiftShader" in gl
    print("software rasteriser" if slow else "hardware GL", flush=True)

    def settle(n=10):
        page.evaluate(
            "(n) => new Promise(res => { let i = 0;"
            "const t = () => (++i >= n ? res() : requestAnimationFrame(t)); requestAnimationFrame(t); })",
            n,
        )

    for shot in json.load(open("%(content)s/shots.json")):
        page.evaluate(
            "(s) => { const c = window.__ymcaWorld.camera;"
            "c.position.set(s.pos[0], s.pos[1], s.pos[2]);"
            "c.lookAt(s.look[0], s.look[1], s.look[2]); c.updateMatrixWorld(true); }",
            shot,
        )
        settle(6)
        out = os.path.join(RENDERS, shot["name"] + ".png")
        page.screenshot(path=out, timeout=180000)
        made.append(out)
        print("  wrote", out, os.path.getsize(out), "bytes", flush=True)

    browser.close()

xvfb.terminate()
print("errors:", json.dumps(errors[:12], indent=1) if errors else "none")
print("CAPTURED", len(made))
'''


def sh(cmd, timeout=1800, check=True):
    print(f"$ {cmd}", flush=True)
    p = subprocess.run(cmd, shell=True, capture_output=True, text=True, timeout=timeout)
    tail = (p.stdout or "")[-1200:] + (("\n[stderr]\n" + p.stderr[-800:]) if p.stderr else "")
    if tail.strip():
        print(tail, flush=True)
    if check and p.returncode != 0:
        raise RuntimeError(f"command failed ({p.returncode}): {cmd}")
    return p


# --------------------------------------------------------------------- 1. GPU?
sh("nvidia-smi --query-gpu=name,memory.total --format=csv")

# --------------------------------------------------------------------- 2. dist
sh(f"rm -rf {DIST} && mkdir -p {DIST} && tar -xzf {CONTENT}/dist.tgz -C {DIST}")
print("dist ok:", os.path.isdir(f"{DIST}/assets"), flush=True)

# --------------------------------------------------------------------- 3. browser
have = sh("python3 -c 'import playwright, sys; print(\"yes\")' || echo MISSING",
          check=False).stdout
if "yes" not in have:
    sh("python3 -m pip install -q playwright", timeout=900)
    sh("python3 -m playwright install chromium", timeout=1800)
    sh("python3 -m playwright install-deps chromium", timeout=1800, check=False)
elif not os.path.exists("/usr/bin/Xvfb"):
    sh("apt-get install -y -qq xvfb > /dev/null", timeout=900, check=False)

# --------------------------------------------------------------------- 4. server
os.makedirs(RENDERS, exist_ok=True)
srv = subprocess.Popen(
    [sys.executable, "-m", "http.server", str(PORT), "--bind", "127.0.0.1", "--directory", DIST],
    stdout=subprocess.DEVNULL,
    stderr=subprocess.DEVNULL,
)
time.sleep(2)
print("static server up on", PORT, flush=True)

json.dump(SHOTS, open(f"{CONTENT}/shots.json", "w"))
capture_py = f"{CONTENT}/capture.py"
open(capture_py, "w").write(CAPTURE_SRC % {"renders": RENDERS, "port": PORT, "content": CONTENT})

# --------------------------------------------------------------------- 5. capture
try:
    # Capture the child's output: `colab exec` only streams the kernel's own stdout, so
    # a bare subprocess run would swallow the traceback and report nothing but the code.
    sh("pkill -f 'Xvfb :99' || true", check=False)
    p = subprocess.run([sys.executable, capture_py], text=True, timeout=1500,
                       capture_output=True)
    print("---- capture stdout ----", flush=True)
    print((p.stdout or "")[-4000:], flush=True)
    print("---- capture stderr ----", flush=True)
    print((p.stderr or "")[-4000:], flush=True)
    print("capture exit:", p.returncode, flush=True)
finally:
    srv.terminate()

made = sorted(f for f in os.listdir(RENDERS) if f.endswith(".png")) if os.path.isdir(RENDERS) else []
print("renders on disk:", len(made), made[:12], flush=True)
sh(f"cd {CONTENT} && tar -czf renders.tgz -C {RENDERS} . && ls -l renders.tgz")
print("DONE")
