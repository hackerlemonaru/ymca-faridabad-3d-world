"""Shot the image-7 roof with one subsystem switched off at a time.

Same camera, same hour, one variable. Writes roofdiag-<tag>.png to media/renders so the
frames can be pulled back and compared. Built because the dash grid on B12's roof had to be
attributed to a mechanism instead of guessed at, and the game's own A/B hooks
(shadowFreeze / decals / ao / mats.tuneGround) make that a one-page-load job.
"""
import base64
import os
import sys

from playwright.sync_api import sync_playwright

URL = os.environ.get("SHOT_URL", "http://127.0.0.1:5173/?capture=1&dpr=1")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "media", "renders")
os.makedirs(OUT, exist_ok=True)

# Looking WEST, at B12 Shri Krishna (-149..-129 x, -131..-9 z) from the eye point in
# the report. The first version of this looked east, at the track, and diagnosed nothing.
# Backed off so the WHOLE roof of B12 is in frame: from the east at 38 m up, looking west
# and down. At 29 m the roof fell off the top-left corner and the A/B compared pavement.
CAM = {"pos": [-78, 40, -25], "look": [-140, 24, -22], "fov": 62}

RENDER = """(s) => {
  const w = window.__ymcaWorld, r = w.renderer, cam = w.camera;
  cam.position.set(s.pos[0], s.pos[1], s.pos[2]);
  cam.lookAt(s.look[0], s.look[1], s.look[2]);
  cam.updateMatrixWorld(true);
  r.shadowMap.needsUpdate = true;
  if (w.postFx && w.postFx.composer) w.postFx.composer.render(); else r.render(w.scene, cam);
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
  return cv.toDataURL('image/png');
}"""

# tag -> JS that turns one thing off ('' = the untouched frame)
VARIANTS = [
    ("base", ""),
    ("shadowsOff", "w.renderer.shadowMap.enabled = false;"),
    ("decalsOff", "w.decals && w.decals(false)"),
    ("aoOff", "w.ao && w.ao(false)"),
]

def main() -> None:
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=["--no-sandbox", "--use-angle=vulkan", "--enable-features=Vulkan",
                                     "--ignore-gpu-blocklist", "--enable-gpu-rasterization"],
                               channel="chrome")
        p = b.new_page(viewport={"width": 900, "height": 520})
        p.on("console", lambda m: print("CONSOLE", m.type, m.text[:200], flush=True))
        p.on("pageerror", lambda e: print("PAGEERROR", str(e)[:200], flush=True))
        p.goto(URL, wait_until="domcontentloaded", timeout=600000)
        p.wait_for_function(
            "() => !!window.__ymcaWorld && document.getElementById('loading-screen')?.classList.contains('hidden')",
            timeout=int(os.environ.get("SHOT_READY_TIMEOUT", "600000")))
        print("world ready", flush=True)
        for tag, js in VARIANTS:
            if js:
                print("APPLY", tag, p.evaluate("() => { const w = window.__ymcaWorld; try { %s; return 'ok'; } catch (e) { return 'ERR ' + e.message; } }" % js), flush=True)
            data = p.evaluate(RENDER, CAM)
            path = os.path.join(OUT, "roofdiag-%s.png" % tag)
            open(path, "wb").write(base64.b64decode(data.split(",", 1)[1]))
            print("wrote", path, flush=True)
        b.close()

if __name__ == "__main__":
    main()
