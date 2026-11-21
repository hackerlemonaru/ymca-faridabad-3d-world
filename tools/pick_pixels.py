#!/usr/bin/env python3
"""Render one frame, then raycast back through it and name the material behind every sample.

The recurring question in this project is "why is that surface that colour?". A render alone
cannot answer it, and a material inventory cannot say which material is where. This does
both in one pass: it draws the frame, reads the framebuffer, then fires the same camera rays
through a grid of screen points and reports, for each, the rendered pixel, the mesh, its
owning block, and the material's albedo source -- so a wrong colour is traced to a line of
code, not guessed at.

    python tools/pick_pixels.py --pos -104,30,-22 --look -140,8,16
"""
from __future__ import annotations

import base64
import json
import os
import sys

from playwright.sync_api import sync_playwright

URL = os.environ.get("PROBE_URL", "http://127.0.0.1:5173/?capture=1")
POS = [-104, 30.0, -22.0]
LOOK = [-140, 8.0, 16]
OUT = os.environ.get("PICK_OUT", "pick.png")
if os.environ.get("PICK_POS"):
    POS = [float(x) for x in os.environ["PICK_POS"].split(",")]
if os.environ.get("PICK_LOOK"):
    LOOK = [float(x) for x in os.environ["PICK_LOOK"].split(",")]
for i, a in enumerate(sys.argv):
    if a == "--pos":
        POS = [float(x) for x in sys.argv[i + 1].split(",")]
    if a == "--look":
        LOOK = [float(x) for x in sys.argv[i + 1].split(",")]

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

  const calls = r.info.render.calls, tris = r.info.render.triangles;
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

  // mean luma of a texture, by drawing it into a small canvas
  const luma = (tex) => {
    try {
      const img2 = tex.image; if (!img2) return -1;
      const c = document.createElement('canvas'); c.width = c.height = 16;
      const cc = c.getContext('2d', { willReadFrequently: true });
      cc.drawImage(img2, 0, 0, 16, 16);
      const d = cc.getImageData(0, 0, 16, 16).data;
      let sum = 0; for (let i = 0; i < d.length; i += 4) sum += (0.2126*d[i] + 0.7152*d[i+1] + 0.0722*d[i+2]) / 255;
      return sum / (d.length / 4);
    } catch (e) { return -2; }
  };

  const names = w.pbrNames || {};
  const targets = [];
  w.scene.traverseVisible((o) => { if (o.isMesh || o.isInstancedMesh) targets.push(o); });
  const rc = new THREE.Raycaster();
  rc.far = 4000;
  const samples = [];
  const gx = [0.20, 0.35, 0.5, 0.65, 0.8], gy = [0.25, 0.45, 0.62, 0.78];
  for (const uy of gy) {
    for (const ux of gx) {
      const ndc = new THREE.Vector2(ux * 2 - 1, -(uy * 2 - 1));
      rc.setFromCamera(ndc, cam);
      const hits = rc.intersectObjects(targets, false);
      const px = Math.round(ux * (W - 1)), py = Math.round(uy * (H - 1));
      const i = ((H - 1 - py) * W + px) * 4;
      const pixel = '#' + [buf[i], buf[i+1], buf[i+2]].map(v => v.toString(16).padStart(2, '0')).join('');
      if (!hits.length) { samples.push({ ux, uy, pixel, hit: null }); continue; }
      const h = hits[0], o = h.object;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      const chain = []; let p = o, d = 0;
      while (p && d < 4) { if (p.name) chain.push(p.name); p = p.parent; d++; }
      samples.push({
        ux, uy, pixel, dist: Math.round(h.distance),
        geo: o.type, where: chain.join(' < '),
        scan: names[m.uuid] || null,
        hex: '#' + m.color.getHexString(),
        mapSrc: m.map ? ((m.map.image && m.map.image.src) || m.map.name || '?').split('/').slice(-2).join('/') : '-',
        mapLuma: m.map ? +luma(m.map).toFixed(3) : -1,
        matLuma: +((0.2126*m.color.r + 0.7152*m.color.g + 0.0722*m.color.b)).toFixed(3),
        rough: m.roughness, metal: m.metalness
      });
    }
  }
  const used = new Set(samples.filter(x => x.hit !== null).map(x => x.scan + '|' + x.hex + '|' + x.mapSrc));
  return { png: cv.toDataURL('image/png'), W, H, calls, tris, samples,
           nTargets: targets.length, distinct: [...used] };
}
"""


def main() -> int:
    with sync_playwright() as pw:
        b = pw.chromium.launch(
            channel="chrome",
            args=["--use-angle=vulkan", "--enable-features=Vulkan",
                  "--ignore-gpu-blocklist", "--enable-gpu-rasterization"])
        p = b.new_page(viewport={"width": 900, "height": 520})
        p.on("pageerror", lambda e: print("PAGEERROR", str(e)[:300], flush=True))
        p.goto(URL, wait_until="domcontentloaded", timeout=180000)
        p.wait_for_function(
            "() => !!window.__ymcaWorld && document.getElementById('loading-screen')?.classList.contains('hidden')",
            timeout=240000)
        out = p.evaluate(JS, {"pos": POS, "look": LOOK})
        png = base64.b64decode(out["png"].split(",", 1)[1])
        with open(OUT, "wb") as f:
            f.write(png)
        print(f"frame {out['W']}x{out['H']}  targets={out['nTargets']} calls={out['calls']} "
              f"tris={out['tris']}  -> {OUT}")
        print(f"\n{'ndc':>10} {'dist':>6} {'pixel':>9}  {'mat.color':>9} {'mapLuma':>7} {'matLuma':>7}  scan / map / block")
        for s in out["samples"]:
            if "dist" not in s:
                print(f"  {s['ux']:.2f},{s['uy']:.2f}   {s['pixel']}  (no hit)")
                continue
            print(f"  {s['ux']:.2f},{s['uy']:.2f} {s['dist']:>6} {s['pixel']:>9}  {s['hex']:>9} "
                  f"{s['mapLuma']:>7} {s['matLuma']:>7}  {s['scan']} / {s['mapSrc']} / {s['where'][:70]}")
        print("\ndistinct (scan | colour | map):")
        for d in out["distinct"]:
            print("  ", d)
        b.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
