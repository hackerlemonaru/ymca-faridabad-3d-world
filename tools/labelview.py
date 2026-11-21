#!/usr/bin/env python3
"""Render an arbitrary camera view and label every built block IN THE FRAME.

Same idea as blockmap.py, but for a perspective view at eye or aerial height: each built
block's footprint is projected to screen space and its label drawn at the centroid, so a
screenshot can be read off directly. This is the tool that settles "which building is the
one you mean".

    POS=-78,36.8,46 LOOK=-140,18,92 python tools/labelview.py
"""
from __future__ import annotations

import base64
import json
import os
import sys

from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

URL = os.environ.get("PROBE_URL", "http://127.0.0.1:5173/?capture=1")
POS = [float(v) for v in (os.environ.get("POS") or "-78,36.8,46").split(",")]
LOOK = [float(v) for v in (os.environ.get("LOOK") or "-140,18,92").split(",")]
OUT = os.environ.get("LVOUT", "labelview.png")
W, H = 1100, 640

JS = """
async (s) => {
  const w = window.__ymcaWorld, r = w.renderer, cam = w.camera, THREE = w.THREE;
  cam.position.set(s.pos[0], s.pos[1], s.pos[2]);
  cam.lookAt(s.look[0], s.look[1], s.look[2]);
  cam.updateMatrixWorld(true);
  if (w.postFx && w.postFx.composer) {
    w.postFx.composer.setSize(r.domElement.width, r.domElement.height);
    w.postFx.composer.render();
  } else { r.render(w.scene, cam); }
  const gl = r.getContext();
  const W2 = gl.drawingBufferWidth, H2 = gl.drawingBufferHeight;
  const buf = new Uint8Array(W2 * H2 * 4);
  gl.readPixels(0, 0, W2, H2, gl.RGBA, gl.UNSIGNED_BYTE, buf);
  const cv = document.createElement('canvas');
  cv.width = W2; cv.height = H2;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(W2, H2);
  for (let y = 0; y < H2; y++) img.data.set(buf.subarray((H2 - 1 - y) * W2 * 4, (H2 - y) * W2 * 4), y * W2 * 4);
  ctx.putImageData(img, 0, 0);

  // Project the top-centre of every built block into screen space.
  const out = [];
  for (const b of (w.blocks || [])) {
    const [x0, z0, x1, z1] = b.rect;
    const v = new THREE.Vector3((x0 + x1) / 2, 4, (z0 + z1) / 2);
    v.project(cam);
    if (v.z > 1 || v.z < -1) continue;
    const sx = (v.x * 0.5 + 0.5) * W2, sy = (-v.y * 0.5 + 0.5) * H2;
    out.push({ label: b.label, rect: b.rect, sx, sy, behind: v.z > 1 });
  }
  return { png: cv.toDataURL('image/png'), W: W2, H: H2, blocks: out };
}
"""


def main() -> int:
    with sync_playwright() as pw:
        br = pw.chromium.launch(
            channel="chrome",
            args=["--use-angle=vulkan", "--enable-features=Vulkan",
                  "--ignore-gpu-blocklist", "--enable-gpu-rasterization"])
        p = br.new_page(viewport={"width": W, "height": H})
        p.goto(URL, wait_until="domcontentloaded", timeout=180000)
        p.wait_for_function(
            "() => !!window.__ymcaWorld && document.getElementById('loading-screen')?.classList.contains('hidden')",
            timeout=240000)
        out = p.evaluate(JS, {"pos": POS, "look": LOOK})
        br.close()
    img = Image.open(__import__("io").BytesIO(base64.b64decode(out["png"].split(",", 1)[1]))).convert("RGB")
    d = ImageDraw.Draw(img, "RGBA")
    # Only label blocks whose centroid is on screen, nearest first so far ones do not cover
    vis = [b for b in out["blocks"]
           if 0 <= b["sx"] < out["W"] and 0 <= b["sy"] < out["H"]]
    seen = set()
    for b in vis:
        key = b["label"]
        if key in seen:
            continue
        seen.add(key)
        txt = b["label"][:34]
        tw = 7 * len(txt) + 10
        x, y = b["sx"], b["sy"]
        d.rectangle([x - 2, y - 9, x + tw, y + 9], fill=(0, 0, 0, 170))
        d.ellipse([x - 12, y - 3, x - 6, y + 3], fill=(255, 220, 0, 255))
        d.text((x + 4, y - 6), txt, fill=(255, 255, 0, 255))
    img.save(OUT)
    print(f"-> {OUT}  ({len(vis)} labels)")
    for b in sorted(vis, key=lambda q: q["rect"][1]):
        print(f"  ({b['sx']:6.0f},{b['sy']:5.0f})  {b['label'][:48]:50} {b['rect']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
