"""Find the frame that matches a user's report by sweeping headings from their HUD position.

The image-7 report (X -117, Z -24, Elev +32.7, "Afternoon") shows a tan block with a HIPPED
roof carrying a grid of pale dashes. Sweeping whole headings and eye heights is the only
reliable way to land on it: the position alone does not disambiguate the direction, and the
built world is not the survey table.
"""
import base64
import math
import os

from playwright.sync_api import sync_playwright

URL = os.environ.get("SHOT_URL", "http://127.0.0.1:5173/?capture=1&dpr=1")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "media", "renders")
os.makedirs(OUT, exist_ok=True)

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

def main() -> None:
    px, py, pz = (-117.0, 32.7, -24.0)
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
        for i in range(8):
            a = math.radians(i * 45.0)
            # look 40 m out on the heading, tilted down 12 degrees (a HUD pitch like image-7)
            look = [px + 40 * math.sin(a), py - 8.5, pz - 40 * math.cos(a)]
            shot = {"pos": [px, py, pz], "look": look}
            data = p.evaluate(RENDER, shot)
            tag = "vm%d" % i
            path = os.path.join(OUT, tag + ".png")
            open(path, "wb").write(base64.b64decode(data.split(",", 1)[1]))
            print("wrote", tag, "heading", i * 45, flush=True)
        b.close()

if __name__ == "__main__":
    main()
