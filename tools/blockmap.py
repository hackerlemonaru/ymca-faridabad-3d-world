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

CFG_CANDIDATES = [
    os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src", "config", "campus2026.ts"),
    os.path.join(os.path.dirname(os.path.abspath(__file__)), "ymca-world", "src", "config", "campus2026.ts"),
    "ymca-world/src/config/campus2026.ts",
    "src/config/campus2026.ts",
]


def blocks():
    path = next((c for c in CFG_CANDIDATES if os.path.exists(c)), None)
    if not path:
        raise SystemExit("campus2026.ts not found")
    s = open(path, encoding="utf-8").read()
    out = []
    for m in re.finditer(r"\{\s*id: '(B\d+)',([\s\S]*?)\n  \},", s):
        body = m.group(2)
        r = re.search(r"rect: \[([^\]]+)\]", body)
        n = re.search(r"name: '([^']+)'", body)
        if not r:
            continue
        out.append((m.group(1), (n.group(1) if n else ""),
                    [float(v) for v in r.group(1).split(",")]))
    return out


JS = """
async (s) => {
  const w = window.__ymcaWorld, r = w.renderer, cam = w.camera, THREE = w.THREE;
  cam.fov = 30; cam.updateProjectionMatrix();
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

  // Raycast the same frame to recover, per pixel block, the world position it shows.
  const targets = [];
  w.scene.traverseVisible((o) => { if (o.isMesh || o.isInstancedMesh) targets.push(o); });
  const rc = new THREE.Raycaster(); rc.far = 4000;
  const pts = [];
  const gx = 40, gy = 28;
  for (let iy = 0; iy < gy; iy++) {
    for (let ix = 0; ix < gx; ix++) {
      const ux = (ix + 0.5) / gx, uy = (iy + 0.5) / gy;
      rc.setFromCamera(new THREE.Vector2(ux * 2 - 1, -(uy * 2 - 1)), cam);
      const h = rc.intersectObjects(targets, false);
      if (!h.length) continue;
      pts.push({ ux, uy, x: h[0].point.x, z: h[0].point.z, y: h[0].point.y });
    }
  }
  // world-per-pixel scale, read off the ground plane: project two known screen points
  const p0 = new THREE.Vector3(s.cx - 10, 0, s.cz), p1 = new THREE.Vector3(s.cx + 10, 0, s.cz);
  p0.project(cam); p1.project(cam);
  const sx = Math.abs(p1.x - p0.x) / 2; // ndc per metre
  return { png: cv.toDataURL('image/png'), W, H, ndcPerMetre: sx, pts };
}
"""


def main() -> int:
    bl = blocks()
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
        out = p.evaluate(JS, {"cx": CX, "cz": CZ, "y": Y})
        raw = Image.open(__import__("io").BytesIO(base64.b64decode(out["png"].split(",", 1)[1]))).convert("RGB")
        b.close()

    # world -> pixel, using the measured ndcPerMetre at the ground plane
    def to_px(x: float, z: float) -> tuple[float, float]:
        # camera looks straight down; screen centre is (CX, CZ)
        s = (W * 0.5 * out["ndcPerMetre"])
        return (W * 0.5 + (x - CX) * s / (W * 0.5) * (W * 0.5) / (1) * 1, 0)

    # Simpler and exact enough: derive px/metre from a hit pair near the centre.
    pts = out["pts"]
    if pts:
        a = min(pts, key=lambda q: (q["x"] - CX) ** 2 + (q["z"] - CZ) ** 2)
        bpt = max(pts, key=lambda q: (q["x"] - CX) ** 2 + (q["z"] - CZ) ** 2)
        px_a = (a["ux"] * W, a["uy"] * H)
        px_b = (bpt["ux"] * W, bpt["uy"] * H)
        # least squares on the two independent axes using several samples
        num, den = 0.0, 0.0
        for q in pts:
            dx = q["x"] - CX
            px = q["ux"] * W - W / 2
            num += dx * px
            den += dx * dx
        scale = num / den if den else 1.0
        if scale <= 0:
            scale = (px_b[0] - px_a[0]) / (bpt["x"] - a["x"])
        offx = 0.0
        numz, denz = 0.0, 0.0
        for q in pts:
            dz = q["z"] - CZ
            py = q["uy"] * H - H / 2
            numz += dz * py
            denz += dz * dz
        scalez = numz / denz if denz else scale
    else:
        scale = scalez = 3.0

    img = raw.copy()
    d = ImageDraw.Draw(img, "RGBA")
    colours = {}
    palette = [(255, 60, 60), (60, 200, 120), (80, 140, 255), (255, 190, 40), (220, 90, 220),
               (40, 210, 210), (255, 120, 0), (150, 220, 40), (120, 120, 255), (255, 80, 160),
               (0, 190, 140), (200, 160, 60), (140, 90, 230), (90, 190, 90), (230, 120, 120)]
    for i, (bid, name, (x0, z0, x1, z1)) in enumerate(bl):
        col = palette[i % len(palette)]
        colours[bid] = col
        ax = W / 2 + (x0 - CX) * scale
        bx = W / 2 + (x1 - CX) * scale
        ay = H / 2 + (z0 - CZ) * scalez
        by = H / 2 + (z1 - CZ) * scalez
        box = [min(ax, bx), min(ay, by), max(ax, bx), max(ay, by)]
        d.rectangle(box, outline=col + (235,), width=2,
                    fill=col + (46,) if (box[2] - box[0]) > 14 else None)
        d.text((box[0] + 3, box[1] + 2), bid, fill=(255, 255, 255, 255))

    img.save(OUT)
    print(f"scale: {scale:.3f} px/m  -> {OUT}")
    legend = ", ".join(f"{b}={n[:26]}" for b, n, _ in bl)
    print(legend)
    return 0


if __name__ == "__main__":
    sys.exit(main())
