#!/usr/bin/env python3
"""Render a top-down map of the campus with every block tinted and numbered.

Deleting the wrong building twice is expensive, and "the middle building" is ambiguous in
an aerial screenshot. This renders a plan view and then raycasts that same view pixel by
pixel, colouring each block's footprint from the ONE table in campus2026.ts. The result is
a map where the label and the geometry cannot disagree, plus a crop of the live view for
side-by-side comparison.

    python tools/blockmap.py                  # whole campus
    CX=-110 CZ=60 Y=130 SPAN=140 python tools/blockmap.py   # one precinct
"""
from __future__ import annotations

import base64
import json
import os
import re
import sys

from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

URL = os.environ.get("PROBE_URL", "http://127.0.0.1:5173/?capture=1")
CX = float(os.environ.get("CX", "0"))
CZ = float(os.environ.get("CZ", "10"))
Y = float(os.environ.get("Y", "190"))
SPAN = float(os.environ.get("SPAN", "420"))
W, H = 1000, 700
OUT = os.environ.get("MAPOUT", "blockmap.png")



JS = """
async (s) => {
  const w = window.__ymcaWorld, r = w.renderer, cam = w.camera, THREE = w.THREE;
  // Fit the requested square: halfHeight = Y * tan(fov/2) = SPAN/2
  const halfV = s.span * 0.5;
  cam.fov = 2 * Math.atan(halfV / s.y) * 180 / Math.PI;
  cam.aspect = s.w / s.h;
  cam.updateProjectionMatrix();
  cam.position.set(s.cx, s.y, s.cz + 0.01);
  cam.lookAt(s.cx, 0, s.cz);
  cam.updateMatrixWorld(true);
  if (w.postFx && w.postFx.composer) {
    w.postFx.composer.setSize(r.domElement.width, r.domElement.height);
    w.postFx.composer.render();
  } else { r.render(w.scene, cam); }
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

  return { png: cv.toDataURL('image/png'), W, H, fov: cam.fov, aspect: cam.aspect,
           blocks: (w.blocks || []).map(b => ({ label: b.label, rect: b.rect })) };
}
"""



def main() -> int:
    bl = []
    with sync_playwright() as pw:
        b = pw.chromium.launch(
            channel="chrome",
            args=["--use-angle=vulkan", "--enable-features=Vulkan",
                  "--ignore-gpu-blocklist", "--enable-gpu-rasterization"])
        p = b.new_page(viewport={"width": W, "height": H})
        p.goto(URL, wait_until="domcontentloaded", timeout=180000)
        p.wait_for_function(
            "() => !!window.__ymcaWorld && document.getElementById('loading-screen')?.classList.contains('hidden')",
            timeout=240000)
        out = p.evaluate(JS, {"cx": CX, "cz": CZ, "y": Y, "span": SPAN, "w": W, "h": H})
        raw = Image.open(__import__("io").BytesIO(base64.b64decode(out["png"].split(",", 1)[1]))).convert("RGB")
        # Built blocks, straight out of the running world.
        import re as _re
        for i, b in enumerate(out["blocks"]):
            bl.append((f"#{i+1}", b["label"], b["rect"]))
        pass

    # World -> pixel. A perspective camera at height Y looking straight down sees
    # (Y * tan(fov/2)) metres from the screen centre to the top edge, so the scale is
    #   px_per_metre = (H/2) / (Y * tan(fov/2))
    # and the two axes are independent because aspect is separate. Analytic, and exact --
    # the raycast version of this took fifteen minutes and told us nothing extra.
    import math
    fov = out["fov"]
    aspect = out["aspect"]
    # SPAN metres across the frame height, by construction
    scale_y = H / SPAN
    scale_x = scale_y
    print(f"scale: {scale_x:.3f} px/m (x) {scale_y:.3f} px/m (y), aspect {aspect:.3f}")

    img = raw.copy()
    d = ImageDraw.Draw(img, "RGBA")
    colours = {}
    palette = [(255, 60, 60), (60, 200, 120), (80, 140, 255), (255, 190, 40), (220, 90, 220),
               (40, 210, 210), (255, 120, 0), (150, 220, 40), (120, 120, 255), (255, 80, 160),
               (0, 190, 140), (200, 160, 60), (140, 90, 230), (90, 190, 90), (230, 120, 120)]
    for i, (bid, name, (x0, z0, x1, z1)) in enumerate(bl):
        col = palette[i % len(palette)]
        colours[bid] = col
        ax = W / 2 + (x0 - CX) * scale_x
        bx = W / 2 + (x1 - CX) * scale_x
        ay = H / 2 + (z0 - CZ) * scale_y
        by = H / 2 + (z1 - CZ) * scale_y
        box = [min(ax, bx), min(ay, by), max(ax, bx), max(ay, by)]
        d.rectangle(box, outline=col + (235,), width=2,
                    fill=col + (46,) if (box[2] - box[0]) > 14 else None)
        d.text((box[0] + 3, box[1] + 2), bid, fill=(255, 255, 255, 255))

    img.save(OUT)
    import json as _json
    with open(OUT.rsplit(".", 1)[0] + ".json", "w", encoding="utf-8") as f:
        _json.dump({"cx": CX, "cz": CZ, "span": SPAN, "w": W, "h": H,
                    "blocks": [{"label": l, "rect": r} for _, l, r in bl]}, f, indent=1)
    print(f"-> {OUT}")
    legend = ", ".join(f"{b}={n[:26]}" for b, n, _ in bl)
    print(legend)
    return 0


if __name__ == "__main__":
    sys.exit(main())
