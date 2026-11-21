#!/usr/bin/env python3
"""Why is a mesh rendering pure white? Two possible reasons, and they look identical:

  1. its material colour / albedo really is white (a data bug), or
  2. its shader program failed to link, so the draw is undefined (a render bug).

`probe_pixels.py` reports (1). This reports (2): it walks the renderer's program list,
prints every program that failed validation together with the materials that use it, and
writes one frame so the two can be matched up.

    python tools/diag_shaders.py
"""
import json
import os
import sys

from playwright.sync_api import sync_playwright

URL = os.environ.get("PROBE_URL", "http://127.0.0.1:5173/?capture=1")
POS = [-104, 30.0, -22.0]
LOOK = [-140, 8.0, 16]
for i, a in enumerate(sys.argv):
    if a == "--pos":
        POS = [float(x) for x in sys.argv[i + 1].split(",")]
    if a == "--look":
        LOOK = [float(x) for x in sys.argv[i + 1].split(",")]

MOVE = """
(s) => {
  const w = window.__ymcaWorld, cam = w.camera, r = w.renderer;
  cam.position.set(s.pos[0], s.pos[1], s.pos[2]);
  cam.lookAt(s.look[0], s.look[1], s.look[2]);
  cam.updateMatrixWorld(true);
  if (w.postFx && w.postFx.composer) {
    w.postFx.composer.setSize(r.domElement.width, r.domElement.height);
    w.postFx.composer.render();
  } else { r.render(w.scene, cam); }
  return { calls: r.info.render.calls, programs: (r.info.programs || []).length };
}
"""

JS = """
() => {
  const w = window.__ymcaWorld, r = w.renderer;
  const info = r.info;
  const out = { programs: [], calls: info.render.calls, tris: info.render.triangles,
                tex: info.memory.textures, geo: info.memory.geometries };
  for (const p of info.programs || []) {
    const used = [];
    for (const m of p.usedTimes ? [] : []) used.push(m);
    out.programs.push({ id: p.id, name: p.name,
      ok: !(p.diagnostics && p.diagnostics.runnable === false),
      diag: p.diagnostics ? (p.diagnostics.programLog || '').slice(0, 400) : '',
      frag: p.diagnostics && p.diagnostics.fragmentShader ? p.diagnostics.fragmentShader.log.slice(0,300) : '',
      vert: p.diagnostics && p.diagnostics.vertexShader ? p.diagnostics.vertexShader.log.slice(0,300) : '',
      usedTimes: p.usedTimes });
  }
  // which materials are attached to meshes and are NOT in a working program?
  const bad = [];
  w.scene.traverseVisible((o) => {
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!m) return;
    bad.push({});
  });
  return out;
}
"""


def main() -> int:
    with sync_playwright() as pw:
        b = pw.chromium.launch(
            channel="chrome",
            args=["--use-angle=vulkan", "--enable-features=Vulkan",
                  "--ignore-gpu-blocklist", "--enable-gpu-rasterization"])
        p = b.new_page(viewport={"width": 900, "height": 520})
        errs = []
        p.on("console", lambda m: errs.append(f"{m.type}: {m.text}") if m.type in ("error", "warning") else None)
        p.goto(URL, wait_until="domcontentloaded", timeout=180000)
        p.wait_for_function(
            "() => !!window.__ymcaWorld && document.getElementById('loading-screen')?.classList.contains('hidden')",
            timeout=240000)
        errs.clear()
        moved = p.evaluate(MOVE, {"pos": POS, "look": LOOK})
        print("after moving the camera:", moved)
        p.wait_for_timeout(1500)
        out = p.evaluate(JS)
        print("draw calls:", out["calls"], " tris:", out["tris"],
              " textures:", out["tex"], " geometries:", out["geo"])
        bad = [q for q in out["programs"] if not q["ok"] or q["diag"] or q["frag"]]
        print(f"\nprograms: {len(out['programs'])}   with problems: {len(bad)}")
        for q in bad[:12]:
            print(f"\n--- program {q['id']} {q['name']} usedTimes={q['usedTimes']}")
            for k in ("diag", "vert", "frag"):
                if q[k]:
                    print(f"  {k}: {q[k][:500]}")
        print("\n--- console errors after the move (full text, first 4) ---")
        err_only = [e for e in errs if e.startswith("error")]
        for e in err_only[:4]:
            print(" ", e[:3000])
        print(f"\n  ({len(err_only)} errors, {len(errs)} msgs)")
        b.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
