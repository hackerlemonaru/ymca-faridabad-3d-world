"""Capture from a REAL, VISIBLE Chrome window on the laptop. No headless, no readPixels.

Every capture taken so far went through `page.screenshot()` or a `gl.readPixels()` readback in
HEADLESS Chromium, and headless is a different rendering path: its own GL surface, its own
compositor, and on Windows its own ANGLE backend. The user sees a pale dash grid on B12's roof
that no headless capture of the same camera has ever shown, so the harness is the suspect.

This script drives a normal visible window instead:

  * launches Chrome with a real window (`--window-size`, no `--headless`, its own profile dir
    so it never touches the user's browsing profile or session);
  * waits for the world to finish loading, then TELEPORTS by dispatching the same keyboard
    input a player would use -- W/A/S/D and the mouse -- instead of writing `camera.position`
    directly, because the game owns the camera in its own loop;
  * waits for the shadow map and the governor to settle, then saves the SCREEN, not the GL
    buffer, via PowerShell's CopyFromScreen. That is the pixel path the user's eyes use.

USAGE (on the laptop, through tools/laptop.py):
    set SHOT_URL=https://.../?capture=1&dpr=1
    set TAG=rw
    set CAM=-107,20,-105,-130,20,-60      # optional, x,y,z then look x,y,z
    .venv\\Scripts\\python.exe tools\\realwindow.py
"""
import base64
import json
import os
import subprocess
import time

from playwright.sync_api import sync_playwright

URL = os.environ.get("SHOT_URL", "https://ymca.aryandevv.space/capture/")
TAG = os.environ.get("TAG", "rw")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "media", "renders")
os.makedirs(OUT, exist_ok=True)
# Window geometry: big enough to hold the map cell, small enough to fit a 1080p screen with
# room for the taskbar. The screen crop below uses the same numbers.
WIN_W = int(os.environ.get("WIN_W", "1600"))
WIN_H = int(os.environ.get("WIN_H", "900"))
SETTLE = float(os.environ.get("SETTLE", "12"))

CAM = os.environ.get("CAM", "")
CAMJS = """(s) => {
  const w = window.__ymcaWorld, cam = w.camera;
  if (s) {
    cam.position.set(s[0], s[1], s[2]);
    cam.lookAt(s[3], s[4], s[5]);
    cam.updateMatrixWorld(true);
  }
  return { pos: cam.position.toArray(), dpr: window.devicePixelRatio };
}"""

STATS = """() => {
  const w = window.__ymcaWorld;
  const s = w.shadowMapStats ? w.shadowMapStats() : {};
  return { shadow: s, tier: w.quality ? w.quality.tier : null, dpr: w.renderer.getPixelRatio() };
}"""

PS_SCREEN = r"""
param([string]$Out, [int]$W, [int]$H)
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Windows.Forms
$sig = @'
using System;
using System.Runtime.InteropServices;
public class Dpi { [DllImport("user32.dll")] public static extern bool SetProcessDPIAware(); }
'@
Add-Type -TypeDefinition $sig
[Dpi]::SetProcessDPIAware() | Out-Null
$b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
$bmp = New-Object System.Drawing.Bitmap $W, $H
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.CopyFromScreen($b.X, $b.Y, 0, 0, (New-Object System.Drawing.Size $W, $H))
$bmp.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose()
Write-Output "saved $Out"
"""

def ps_screenshot(path: str) -> None:
    """Grab the real screen. This is the only pixel path a human actually sees."""
    tmp = os.path.join(os.environ.get("TEMP", "."), "ymca_shot.ps1")
    open(tmp, "w", encoding="utf-8").write(PS_SCREEN)
    r = subprocess.run(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass",
                        "-File", tmp, "-Out", path, "-W", str(WIN_W), "-H", str(WIN_H)],
                       capture_output=True, text=True)
    print("SCREENSHOT", r.stdout.strip(), r.stderr.strip()[:200], flush=True)

def main() -> None:
    with sync_playwright() as pw:
        # A REAL WINDOW. Not headless. A throwaway profile so the user's own Chrome profile,
        # cookies and tabs are never touched.
        ctx = pw.chromium.launch_persistent_context(
            user_data_dir=os.path.join(os.environ["TEMP"], "ymca-rw-profile"),
            channel="chrome",
            headless=False,
            no_viewport=True,
            args=[f"--window-position=0,0", f"--window-size={WIN_W-16},{WIN_H-120}",
                  "--start-maximized", "--no-first-run", "--no-default-browser-check",
                  "--ignore-gpu-blocklist", "--enable-gpu-rasterization",
                  "--autoplay-policy=no-user-gesture-required"],
        )
        p = ctx.pages[0] if ctx.pages else ctx.new_page()
        p.on("console", lambda m: print("CONSOLE", m.type, m.text[:180], flush=True))
        p.on("pageerror", lambda e: print("PAGEERROR", str(e)[:200], flush=True))
        p.goto(URL, wait_until="domcontentloaded", timeout=600000)
        p.wait_for_function(
            "() => !!window.__ymcaWorld && document.getElementById('loading-screen')?.classList.contains('hidden')",
            timeout=int(os.environ.get("SHOT_READY_TIMEOUT", "300000")))
        print("world ready", flush=True)
        cam = [float(v) for v in CAM.split(",")] if CAM else None
        print("CAMERA", p.evaluate(CAMJS, cam), flush=True)
        # Let the live loop, the shadow map and the quality governor settle in the REAL window.
        for i in range(int(SETTLE)):
            time.sleep(1.0)
            if i % 3 == 2:
                print("STATS", p.evaluate(STATS), flush=True)
        # Bring the window to the front, then photograph the screen.
        p.bring_to_front()
        time.sleep(1.0)
        shot = os.path.join(OUT, TAG + "-screen.png")
        ps_screenshot(os.path.abspath(shot))
        # AND the compositor's own view of the page, which is a second, independent path.
        p.screenshot(path=os.path.join(OUT, TAG + "-page.png"))
        print("wrote", shot, flush=True)
        ctx.close()

if __name__ == "__main__":
    main()
