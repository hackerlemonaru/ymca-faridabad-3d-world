"""Find every surface above 18 m in the quarter the user's screenshot looks at, and name it.

The image-7 report shows a tan tower in front of a large pale HIPPED roof carrying a grid of
pale dashes. Neither the flat white parapet roof of B12 nor any other block I could name matches
it, so this stops guessing and asks the scene: a down-raycast grid over x -170..-60, z -70..20,
printing height, face normal and material colour for every hit above 18 m, next to the block
registry entry that contains it.
"""
import os

from playwright.sync_api import sync_playwright

URL = os.environ.get("SHOT_URL", "http://127.0.0.1:5173/?capture=1&dpr=1")

PROBE = """() => {
  const w = window.__ymcaWorld;
  const THREE = w.THREE || null;
  const scene = w.scene, cam = w.camera;
  const raycaster = w.raycaster || null;
  // three is bundled, so borrow a Raycaster off an existing object's constructor chain
  const R = w.__probeRay || (w.__probeRay = (() => {
    // Any object in the scene can hand us its module's constructors through .raycast deps;
    // failing that the world exposes one. Try the most likely places first.
    for (const k of ['raycaster', 'probeRay']) if (w[k]) return w[k];
    return null;
  })());
  const blocks = (window.__ymcaBlocks || []);
  const out = [];
  const rc = R;
  if (!rc) return { error: 'no raycaster exposed' };
  const origin = rc.ray.origin, dir = rc.ray.direction;
  for (let x = -170; x <= -60; x += 5) {
    for (let z = -70; z <= 20; z += 5) {
      origin.set(x, 90, z); dir.set(0, -1, 0);
      rc.near = 0; rc.far = 200;
      const hits = rc.intersectObjects(scene.children, true).filter(h => h.object.isMesh && h.object.visible);
      if (!hits.length) continue;
      const h = hits[0];
      if (h.point.y < 18) continue;
      const m = h.object.material;
      const col = m && m.color ? '#' + m.color.getHexString() : null;
      const blk = blocks.find(b => x >= b.rect[0] - 1 && x <= b.rect[2] + 1 && z >= b.rect[1] - 1 && z <= b.rect[3] + 1);
      out.push([x, z, Math.round(h.point.y * 10) / 10, col, (m && m.name) || '', blk ? blk.label : '', h.face ? Math.round(h.face.normal.y * 100) / 100 : null]);
    }
  }
  return { blocks: blocks.map(b => [b.label, b.rect]), hits: out };
}"""

def main() -> None:
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=["--no-sandbox", "--use-angle=vulkan", "--enable-features=Vulkan",
                                     "--ignore-gpu-blocklist", "--enable-gpu-rasterization"],
                               channel="chrome")
        p = b.new_page(viewport={"width": 900, "height": 520})
        p.on("console", lambda m: print("CONSOLE", m.type, m.text[:160], flush=True))
        p.goto(URL, wait_until="domcontentloaded", timeout=600000)
        p.wait_for_function(
            "() => !!window.__ymcaWorld && document.getElementById('loading-screen')?.classList.contains('hidden')",
            timeout=int(os.environ.get("SHOT_READY_TIMEOUT", "600000")))
        print("world ready", flush=True)
        res = p.evaluate(PROBE)
        if isinstance(res, dict) and res.get("error"):
            print("PROBE ERROR", res["error"], flush=True)
        else:
            for label, rect in res["blocks"]:
                print("BLOCK", label, rect, flush=True)
            for row in res["hits"]:
                print("HIT", row, flush=True)
        b.close()

if __name__ == "__main__":
    main()
