"""Capture WITHOUT forcing a shadow-map redraw: the frame the game actually shows.

Every other capture tool here calls `r.shadowMap.needsUpdate = true` right before reading the
buffer back, which guarantees a freshly drawn shadow map. A live session runs with
`autoUpdate = false` and only redraws when something thaws it, so the map a player is looking
at can be the one drawn during boot. The pale dash grid on B12's roof shows up on the user's
screen and never in a forced capture, so this tool reproduces the live path instead: teleport
the camera, let the loop run, and read back whatever the last frame left in the buffer.
"""
import base64
import os
import time

from playwright.sync_api import sync_playwright

URL = os.environ.get("SHOT_URL", "http://127.0.0.1:5173/?capture=1&dpr=1")
TAG = os.environ.get("TAG", "live")
CAM = [float(v) for v in os.environ.get("CAM", "-78,40,-25,-140,24,-22,62").split(",")]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "media", "renders")

SETUP = """(s) => {
  const w = window.__ymcaWorld, cam = w.camera;
  cam.position.set(s.pos[0], s.pos[1], s.pos[2]);
  cam.lookAt(s.look[0], s.look[1], s.look[2]);
  cam.updateMatrixWorld(true);
  // Deliberately NO shadowMap.needsUpdate here. Whatever the loop drew is what we get.
  return { autoUpdate: w.renderer.shadowMap.autoUpdate, frozen: w.shadowMapStats ? w.shadowMapStats().autoUpdate : null };
}"""

GRAB = """() => {
  const w = window.__ymcaWorld, r = w.renderer;
  const gl = r.getContext();
  const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
  const buf = new Uint8Array(W * H * 4);
  gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, buf);
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) img.data.set(buf.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
  ctx.putImageData(img, 0, 0);
  return { png: cv.toDataURL('image/png'), shadow: w.shadowMapStats ? w.shadowMapStats() : null };
}"""

def main() -> None:
    shot = {"pos": CAM[0:3], "look": CAM[3:6]}
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=["--no-sandbox", "--use-angle=vulkan", "--enable-features=Vulkan",
                                     "--ignore-gpu-blocklist", "--enable-gpu-rasterization"],
                               channel="chrome")
        p = b.new_page(viewport={"width": 900, "height": 520})
        p.on("console", lambda m: print("CONSOLE", m.type, m.text[:160], flush=True))
        p.on("pageerror", lambda e: print("PAGEERROR", str(e)[:200], flush=True))
        p.goto(URL, wait_until="domcontentloaded", timeout=600000)
        p.wait_for_function(
            "() => !!window.__ymcaWorld && document.getElementById('loading-screen')?.classList.contains('hidden')",
            timeout=int(os.environ.get("SHOT_READY_TIMEOUT", "600000")))
        print("world ready", flush=True)
        print("SETUP", p.evaluate(SETUP, shot), flush=True)
        # Let the live loop settle at the new position and print what it thinks it is doing.
        for i in range(4):
            time.sleep(1.0)
            print("STATS %d" % i, p.evaluate("() => window.shadowMapStats ? window.shadowMapStats() : (window.__ymcaWorld.shadowMapStats ? window.__ymcaWorld.shadowMapStats() : null)"), flush=True)
        res = p.evaluate(GRAB)
        print("SHADOW", res.get("shadow"), flush=True)
        path = os.path.join(OUT, TAG + ".png")
        open(path, "wb").write(base64.b64decode(res["png"].split(",", 1)[1]))
        print("wrote", path, flush=True)
        b.close()

if __name__ == "__main__":
    main()
