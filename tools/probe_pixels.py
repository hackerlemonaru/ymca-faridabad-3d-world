#!/usr/bin/env python3
"""Ask the running world what it is actually made of, instead of guessing from a render.

Loads the capture page, points the camera at a place, and raycasts a grid through the frame
reporting, for every hit, the owner mesh's name, material name and material colour. That turns
"the buildings look white" into "these 40 pixels are material X with colour Y", which is the
only way to fix it without another round of guesswork.

    python tools/probe_pixels.py                 # default overview camera
    python tools/probe_pixels.py --pos -134,6,20 --look -134,6,40
"""
from __future__ import annotations

import base64
import json
import os
import sys

from playwright.sync_api import sync_playwright

URL = os.environ.get("PROBE_URL", "http://127.0.0.1:5173/?capture=1")
POS = [-134, 6, 20]
LOOK = [-134, 6, 42]
for i, a in enumerate(sys.argv):
    if a == "--pos":
        POS = [float(x) for x in sys.argv[i + 1].split(",")]
    if a == "--look":
        LOOK = [float(x) for x in sys.argv[i + 1].split(",")]

PROBE = """
(s) => {
  const w = window.__ymcaWorld;
  const THREE = w.THREE || window.THREE;
  const cam = w.camera;
  cam.position.set(s.pos[0], s.pos[1], s.pos[2]);
  cam.lookAt(s.look[0], s.look[1], s.look[2]);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();

  // A raycaster over the whole scene: for each sample point in the frame, what is there?
  const R = new (w.__THREE__ ? w.__THREE__.Raycaster : Object)();
  const rc = w.raycaster || null;
  const results = [];

  function describe(o) {
    let m = null, col = null, name = '';
    if (o.material) {
      m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (m && m.color) col = '#' + m.color.getHexString();
      if (m) name = m.name || '';
    }
    return { type: o.type, name: o.name || '', mat: name, color: col };
  }

  // Walk visible meshes and test them one by one with a ray from the camera through the
  // sample direction. Doing it per mesh avoids needing three's Raycaster internals.
  const meshes = [];
  w.scene.traverseVisible((o) => { if (o.isMesh || o.isInstancedMesh) meshes.push(o); });
  return { meshCount: meshes.length, sample: meshes.slice(0, 3).map(describe) };
}
"""

# Simpler, robust approach: read the framebuffer and report the most common colours in the
# upper half of the frame, plus find which materials have colours matching them.
COLOURS = """
async () => {
  const w = window.__ymcaWorld, r = w.renderer, cam = w.camera;
  window.__pbr = window.__pbr || null;
  cam.position.set(S_POS); cam.lookAt(S_LOOK[0], S_LOOK[1], S_LOOK[2]);
  cam.updateMatrixWorld(true);
  if (w.postFx && w.postFx.composer) {
    w.postFx.composer.setSize(r.domElement.width, r.domElement.height);
    w.postFx.composer.render();
  } else { r.render(w.scene, cam); }
  const gl = r.getContext();
  const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
  const buf = new Uint8Array(W * H * 4);
  gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, buf);

  // gl.readPixels origin is BOTTOM-left, so "upper 60%" is the LAST 60% of the rows.
  const counts = new Map();
  for (let y = Math.floor(H * 0.4); y < H; y += 3) {
    for (let x = 0; x < W; x += 3) {
      const i = (y * W + x) * 4;
      const R_ = buf[i], G_ = buf[i + 1], B_ = buf[i + 2];
      if (R_ + G_ + B_ < 12) continue;   // pure black = the unlit sky dome in capture mode
      const k = (R_ >> 3) + ',' + (G_ >> 3) + ',' + (B_ >> 3);
      counts.set(k, (counts.get(k) || 0) + 1);
    }
  }
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12)
    .map(([k, n]) => {
      const [a, b, c] = k.split(',').map(Number);
      const r8 = a * 8, g8 = b * 8, b8 = c * 8;
      return { rgb: [r8, g8, b8], hex: '#' + [r8, g8, b8].map(v => v.toString(16).padStart(2, '0')).join(''), px: n };
    });

  // and every distinct material colour in the scene, so the two lists can be compared
  const mats = new Map();
  const byMesh = new Map();
  w.scene.traverseVisible((o) => {
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!m || !m.color) return;
    const hex = '#' + m.color.getHexString();
    mats.set(hex, (mats.get(hex) || 0) + 1);
    const key = m.uuid;
    let scan = null;
    try { if (w.pbr && w.pbr.appliedName) scan = w.pbr.appliedName.get(m) || null; } catch (e) { scan = null; }
    const chain = [];
    let p = o.parent, depth = 0;
    while (p && depth < 4) { if (p.name) chain.push(p.name); p = p.parent; depth++; }
    const e = byMesh.get(key) || { hex, name: (scan ? 'pbr:' + scan : (m.name || '(unnamed)')),
                                   map: !!m.map, mapSrc: m.map ? (m.map.name || m.map.image?.src || '').split('/').slice(-2).join('/') : '',
                                   nrm: !!m.normalMap, rgh: !!m.roughnessMap, n: 0,
                                   where: chain.join(' < ') || '(no named ancestor)',
                                   at: [Math.round(o.position.x), Math.round(o.position.y), Math.round(o.position.z)] };
    e.n++;
    byMesh.set(key, e);
  });
  const matList = [...mats.entries()].sort((a, b) => b[1] - a[1]).slice(0, 24)
    .map(([hex, n]) => ({ hex, meshes: n }));
  const unique = [...byMesh.values()].sort((a, b) => b.n - a.n).slice(0, 26);
  const pbrSets = w.pbr ? Array.from(w.pbr.applied).length : -1;
  return { frame: top, materials: matList, unique, pbrSets,
           exposure: r.toneMappingExposure };
}
"""


def main() -> int:
    with sync_playwright() as pw:
        b = pw.chromium.launch(
            channel="chrome",
            args=["--use-angle=vulkan", "--enable-features=Vulkan",
                  "--ignore-gpu-blocklist", "--enable-gpu-rasterization"])
        p = b.new_page(viewport={"width": 900, "height": 520})
        p.on("pageerror", lambda e: print("PAGEERROR", str(e)[:200], flush=True))
        p.goto(URL, wait_until="domcontentloaded", timeout=180000)
        p.wait_for_function(
            "() => !!window.__ymcaWorld && document.getElementById('loading-screen')?.classList.contains('hidden')",
            timeout=240000)
        js = COLOURS.replace("S_POS", json.dumps(POS)).replace("S_LOOK", json.dumps(LOOK))
        out = p.evaluate(js)
        print("exposure:", out["exposure"])
        print("\ndominant rendered colours in the building band:")
        for c in out["frame"]:
            print(f"  {c['hex']}  rgb{tuple(c['rgb'])}  {c['px']:>6} samples")
        print(f"\ndistinct materials touched by PBR: {out['pbrSets']}")
        print("\nunique materials (most meshes first) -- hex / albedo map / normal / rough:")
        for m in out["unique"]:
            print(f"  {m['hex']}  {m['n']:>5}  map={int(m['map'])} nrm={int(m['nrm'])} "
                  f"rgh={int(m['rgh'])}  {m['name']}\n          {m['where']}  @{m['at']}"
                  + (f"  map={m['mapSrc']}" if m.get('mapSrc') else ""))
        b.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
