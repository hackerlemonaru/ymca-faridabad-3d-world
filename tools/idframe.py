#!/usr/bin/env python3
"""Name every block in a rendered frame, by footprint.

The static-batch optimiser merges the scene into a handful of draw calls and in doing so
throws away the per-mesh parent names, so a raycast hit cannot tell you "this is B17". It
CAN tell you the world position it hit, and every block on campus has a known rectangle, so
the position identifies the block. This renders a frame, raycasts a grid through it, and
labels each hit with the footprint it landed in -- plus the distance and the pixel colour.

That is how "the middle building is wrong" becomes "B15 CCSD at x -122..-88, z 88..101".

    POS=-78,36.8,46 LOOK=-142,11,86 python tools/idframe.py
"""
from __future__ import annotations

import base64
import os
import re
import sys

from playwright.sync_api import sync_playwright

URL = os.environ.get("PROBE_URL", "http://127.0.0.1:5173/?capture=1")
POS = [float(v) for v in (os.environ.get("POS") or "-78,36.8,46").split(",")]
LOOK = [float(v) for v in (os.environ.get("LOOK") or "-142,11,86").split(",")]
OUT = os.environ.get("IDOUT", "idframe.png")

# Read the footprints straight out of the config so this can never drift from the world.
# The script is --put into C:\Users\aryan\ymca-agent and executed there, but the repo
# lives in the sibling `ymca-world` folder. Probe the likely locations rather than assume.
CFG_CANDIDATES = [
    os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src", "config", "campus2026.ts"),
    os.path.join(os.path.dirname(os.path.abspath(__file__)), "ymca-world", "src", "config", "campus2026.ts"),
    "ymca-world/src/config/campus2026.ts",
    "src/config/campus2026.ts",
]


def find_cfg() -> str:
    for c in CFG_CANDIDATES:
        if os.path.exists(c):
            return c
    raise SystemExit("campus2026.ts not found; looked in: " + repr(CFG_CANDIDATES))


def blocks() -> list[tuple[str, str, tuple[float, float, float, float]]]:
    s = open(find_cfg(), encoding="utf-8").read()
    out = []
    for m in re.finditer(r"\{\s*id: '(B\d+)',([\s\S]*?)\n  \},", s):
        bid, body = m.group(1), m.group(2)
        r = re.search(r"rect: \[([^\]]+)\]", body)
        n = re.search(r"name: '([^']+)'", body)
        if not r:
            continue
        rect = tuple(float(v) for v in r.group(1).split(","))
        out.append((bid, (n.group(1) if n else "")[:44], rect))  # type: ignore[arg-type]
    return out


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
  const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
  const buf = new Uint8Array(W * H * 4);
  gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, buf);
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) img.data.set(buf.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
  ctx.putImageData(img, 0, 0);

  const targets = [];
  w.scene.traverseVisible((o) => { if (o.isMesh || o.isInstancedMesh) targets.push(o); });
  const rc = new THREE.Raycaster(); rc.far = 4000;
  const hits = [];
  const nx = 9, ny = 6;
  for (let iy = 0; iy < ny; iy++) {
    for (let ix = 0; ix < nx; ix++) {
      const ux = (ix + 0.5) / nx, uy = (iy + 0.5) / ny;
      rc.setFromCamera(new THREE.Vector2(ux * 2 - 1, -(uy * 2 - 1)), cam);
      const h = rc.intersectObjects(targets, false);
      const px = Math.round(ux * (W - 1)), py = Math.round(uy * (H - 1));
      const i = ((H - 1 - py) * W + px) * 4;
      const hex = '#' + [buf[i], buf[i+1], buf[i+2]].map(v => v.toString(16).padStart(2, '0')).join('');
      if (!h.length) { hits.push({ ux, uy, hex, none: true }); continue; }
      const p = h[0].point;
      hits.push({ ux, uy, hex, d: Math.round(h[0].distance),
                  x: Math.round(p.x), y: Math.round(p.y), z: Math.round(p.z),
                  geo: h[0].object.geometry ? h[0].object.geometry.type : '?' });
    }
  }
  return { png: cv.toDataURL('image/png'), W, H, hits };
}
"""


def which(x: float, z: float, bl) -> str:
    for bid, name, (x0, z0, x1, z1) in bl:
        if x0 <= x <= x1 and z0 <= z <= z1:
            return f"{bid} {name}"
    return f"— ({x},{z}) no block rect"


def main() -> int:
    bl = blocks()
    with sync_playwright() as pw:
        b = pw.chromium.launch(
            channel="chrome",
            args=["--use-angle=vulkan", "--enable-features=Vulkan",
                  "--ignore-gpu-blocklist", "--enable-gpu-rasterization"])
        p = b.new_page(viewport={"width": 900, "height": 520})
        p.goto(URL, wait_until="domcontentloaded", timeout=180000)
        p.wait_for_function(
            "() => !!window.__ymcaWorld && document.getElementById('loading-screen')?.classList.contains('hidden')",
            timeout=240000)
        out = p.evaluate(JS, {"pos": POS, "look": LOOK})
        with open(OUT, "wb") as f:
            f.write(base64.b64decode(out["png"].split(",", 1)[1]))
        tally: dict[str, int] = {}
        for h in out["hits"]:
            if h.get("none"):
                continue
            k = which(h["x"], h["z"], bl)
            tally[k] = tally.get(k, 0) + 1
            print(f"  px({h['ux']:.2f},{h['uy']:.2f}) {h['hex']} d={h['d']:>4} "
                  f"at ({h['x']:>4},{h['y']:>3},{h['z']:>4}) {h['geo']:<22} {k}")
        print(f"\nblocks in frame (sample count):")
        for k, v in sorted(tally.items(), key=lambda kv: -kv[1]):
            print(f"  {v:>3}  {k}")
        print(f"\nframe -> {OUT}")
        b.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
