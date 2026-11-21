#!/usr/bin/env python3
"""Name whatever is in front of a given camera position, in 8 compass directions.

Used to turn a screenshot with a HUD position into a list of block names, so a report of
"that middle building is wrong" becomes "B17 at x -84..-58, z 58..73 is wrong".
"""
from __future__ import annotations

import json
import math
import os
import sys

from playwright.sync_api import sync_playwright

URL = os.environ.get("PROBE_URL", "http://127.0.0.1:5173/?capture=1")
POS = [float(v) for v in (os.environ.get("POS") or "-78,36.8,46").split(",")]
EYE = POS[1]

JS = """
async (s) => {
  const w = window.__ymcaWorld, r = w.renderer, cam = w.camera, THREE = w.THREE;
  const targets = [];
  w.scene.traverseVisible((o) => { if (o.isMesh || o.isInstancedMesh) targets.push(o); });
  const rc = new THREE.Raycaster(); rc.far = 4000;
  const out = [];
  for (const [label, dx, dz] of s.dirs) {
    cam.position.set(s.pos[0], s.pos[1], s.pos[2]);
    // aim 45 m ahead and 25 m down: a natural aerial look-down
    cam.lookAt(s.pos[0] + dx * 45, s.pos[1] - 25, s.pos[2] + dz * 45);
    cam.updateMatrixWorld(true);
    const hits = [];
    for (const uy of [0.25, 0.45, 0.62, 0.78]) {
      for (const ux of [0.25, 0.5, 0.75]) {
        rc.setFromCamera(new THREE.Vector2(ux * 2 - 1, -(uy * 2 - 1)), cam);
        const h = rc.intersectObjects(targets, false);
        if (!h.length) continue;
        const o = h[0].object;
        const chain = []; let p = o, d = 0;
        while (p && d < 5) { if (p.name && p.name !== 'Scene') chain.push(p.name); p = p.parent; d++; }
        hits.push({ d: Math.round(h[0].distance), at: [Math.round(h[0].point.x), Math.round(h[0].point.y), Math.round(h[0].point.z)],
                    who: chain.reverse().join(' < ') || '(unnamed)' });
      }
    }
    out.push({ label, dir: [dx, dz], hits });
  }
  return out;
}
"""

DIRS = [
    ("N", 0, -1), ("NE", 0.707, -0.707), ("E", 1, 0), ("SE", 0.707, 0.707),
    ("S", 0, 1), ("SW", -0.707, 0.707), ("W", -1, 0), ("NW", -0.707, -0.707),
]


def main() -> int:
    with sync_playwright() as pw:
        b = pw.chromium.launch(
            channel="chrome",
            args=["--use-angle=vulkan", "--enable-features=Vulkan",
                  "--ignore-gpu-blocklist", "--enable-gpu-rasterization"])
        p = b.new_page(viewport={"width": 640, "height": 380})
        p.goto(URL, wait_until="domcontentloaded", timeout=180000)
        p.wait_for_function(
            "() => !!window.__ymcaWorld && document.getElementById('loading-screen')?.classList.contains('hidden')",
            timeout=240000)
        out = p.evaluate(JS, {"pos": POS, "dirs": DIRS})
        seen = {}
        for v in out:
            names = []
            for h in v["hits"]:
                top = h["who"].split(" < ")[0]
                if top not in names:
                    names.append(f"{top}@{h['at']}d{h['d']}")
            print(f"{v['label']:3} -> " + ("; ".join(names[:6]) or "(nothing)"))
            for n in names:
                key = n.split("@")[0]
                seen.setdefault(key, set()).add(v["label"])
        print("\nblocks in view:", {k: "".join(sorted(v)) for k, v in sorted(seen.items())})
        b.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
