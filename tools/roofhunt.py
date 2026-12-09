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
  const rows = [];
  for (let x = -170; x <= -60; x += 5) {
    for (let z = -70; z <= 20; z += 5) {
      const hits = w.probe(x, z) || [];
      if (!hits.length) continue;
      const top = hits[0];
      if (top.y < 18) continue;
      rows.push([x, z, top.y, top.geo, top.mat]);
    }
  }
  return { rows: rows, blocks: (window.__ymcaBlocks || []).map(b => [b.label, b.rect]) };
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
            for row in res["rows"]:
                print("HIT", row, flush=True)
        b.close()

if __name__ == "__main__":
    main()
