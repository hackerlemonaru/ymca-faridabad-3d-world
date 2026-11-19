#!/usr/bin/env python3
"""Load the world in a real browser and report, in detail, why it does or does not boot.

Every attempt to make an offline capture has so far ended in "WebGL context could not be
created", yet a bare context with three.js's exact attributes works fine on this GPU. That
means the problem is in the page's boot, not in the attributes — so this script just watches
the boot and dumps everything it can see: console lines, page errors, failed requests, and
the resulting state of `window.__ymcaWorld`.

    python tools/boot_probe.py [url]
"""
from __future__ import annotations

import os
import sys
import time

from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:5173/?capture=1"

STATE = """() => {
  const w = window.__ymcaWorld;
  const ls = document.getElementById('loading-screen');
  const cv = document.querySelector('canvas');
  let gl = null;
  try { gl = cv ? (cv.getContext('webgl2') || cv.getContext('webgl')) : null; } catch (e) {}
  return {
    world: !!w,
    keys: w ? Object.keys(w).slice(0, 18) : [],
    loadingHidden: ls ? ls.classList.contains('hidden') : null,
    canvas: cv ? [cv.width, cv.height] : null,
    contextLost: gl ? gl.isContextLost() : null,
    renderer: w && w.renderer ? (w.renderer.getContext().getParameter(
        w.renderer.getContext().VERSION)) : null,
  };
}"""


def main() -> int:
    with sync_playwright() as pw:
        # Minimal by default; CHROME_EXTRA lets us bisect which extra flag breaks context
        # creation, since a bare context with the same attributes works fine.
        base = os.environ.get("CHROME_BASE", "--use-angle=d3d11,--disable-gpu-sandbox")
        args = [x for x in base.split(",") if x]
        extra = [x for x in os.environ.get("CHROME_EXTRA", "").split(",") if x]
        args += extra
        print(f"launch args: {args}", flush=True)
        b = pw.chromium.launch(channel="chrome", args=args)
        p = b.new_page(viewport={"width": 1280, "height": 720})
        # Record EVERY getContext call the page makes, with its attributes and outcome.
        # three.js reports the browser's own statusMessage verbatim, so seeing the request
        # that actually fails is the only way to know what the app asked for.
        p.add_init_script("""
          window.__ctxLog = [];
          const orig = HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext = function (type, attrs) {
            let res = null, err = null;
            try {
              res = orig.call(this, type, attrs);
            } catch (e) { err = String(e); }
            if (type && (type.includes('webgl') || type === '2d') && type !== '2d') {
              window.__ctxLog.push({
                type, attrs: attrs || null, ok: !!res, err,
                size: [this.width, this.height],
                inDom: !!this.parentNode
              });
            }
            return res;
          };
        """)
        p.on("console", lambda m: print(f"CONSOLE {m.type}: {m.text[:400]}", flush=True))
        p.on("pageerror", lambda e: print(f"PAGEERROR {str(e)[:400]}", flush=True))
        p.on("crash", lambda: print("PAGE CRASHED", flush=True))
        p.on("requestfailed",
             lambda r: print(f"REQFAIL {r.url[-70:]} {r.failure}", flush=True))

        t0 = time.time()
        p.goto(URL, wait_until="domcontentloaded", timeout=120000)
        print(f"navigated in {time.time() - t0:.1f}s", flush=True)

        last = None
        for _ in range(int(os.environ.get("BOOT_WAIT", "60"))):  # 2 s per iteration
            time.sleep(2)
            try:
                st = p.evaluate(STATE)
            except Exception as e:  # noqa: BLE001
                print(f"  evaluate failed: {type(e).__name__}", flush=True)
                break
            line = str(st)
            if line != last:
                print(f"  t+{time.time() - t0:5.1f}s  {line}", flush=True)
                last = line
            if st.get("world") and st.get("loadingHidden"):
                print("BOOT OK", flush=True)
                break
        try:
            log = p.evaluate("() => window.__ctxLog || []")
            print(f"getContext calls: {len(log)}", flush=True)
            for i, c in enumerate(log):
                print(f"  [{i}] {c['type']} ok={c['ok']} size={c['size']} "
                      f"inDom={c['inDom']} attrs={c['attrs']}", flush=True)
        except Exception as e:  # noqa: BLE001
            print(f"ctx log failed: {type(e).__name__}", flush=True)
        try:
            p.screenshot(path="boot_probe.png", timeout=60000)
            print("screenshot -> boot_probe.png", flush=True)
        except Exception as e:  # noqa: BLE001
            print(f"screenshot failed: {type(e).__name__}: {str(e)[:120]}", flush=True)
        b.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
