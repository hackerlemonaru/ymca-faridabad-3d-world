"""Capture one frame from a URL at a fixed camera. Used for URL-parameter A/Bs.

Some things (shadow bias, normal bias, shadow map size) are read from the query string at
boot, so they can only be compared across page loads. This renders exactly one frame per
load, at a camera given in CAM as "px,py,pz,tx,ty,tz,fov", and writes media/renders/<TAG>.png.
"""
import base64
import os

from playwright.sync_api import sync_playwright

URL = os.environ.get("SHOT_URL", "http://127.0.0.1:5173/?capture=1&dpr=1")
TAG = os.environ.get("TAG", "oneframe")
CAM = [float(v) for v in os.environ.get(
    "CAM", "-78,40,-25,-140,24,-22,62").split(",")]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "media", "renders")

RENDER = """(s) => {
  const w = window.__ymcaWorld, r = w.renderer, cam = w.camera;
  cam.position.set(s.pos[0], s.pos[1], s.pos[2]);
  cam.lookAt(s.look[0], s.look[1], s.look[2]);
  cam.updateMatrixWorld(true);
  // The live loop steps the sun rig in 1 m increments and dirties the map when it moves, so
  // let it run at the final position before reading the buffer back.
  for (let i = 0; i < 3; i++) {
    if (w.postFx && w.postFx.composer) w.postFx.composer.render(); else r.render(w.scene, cam);
  }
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
  return { png: cv.toDataURL('image/png'), shadow: w.shadowMapStats ? w.shadowMapStats() : null };
}"""

def main() -> None:
    shot = {"pos": CAM[0:3], "look": CAM[3:6], "fov": CAM[6]}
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
        res = p.evaluate(RENDER, shot)
        print("SHADOW", res.get("shadow"), flush=True)
        path = os.path.join(OUT, TAG + ".png")
        open(path, "wb").write(base64.b64decode(res["png"].split(",", 1)[1]))
        print("wrote", path, flush=True)
        b.close()

if __name__ == "__main__":
    main()
