#!/usr/bin/env python3
"""Find a Chromium launch configuration that can create a WebGL2 context on this machine.

Written after two blind attempts at a GPU capture both failed with "A WebGL context could
not be created" and each cost 10 minutes of waiting on a 600 s timeout. This tries every
plausible launch configuration in a few seconds each and reports which one works, so the
capture script can be pointed at a known-good combination instead of a guess.

    python tools/webgl_matrix.py
"""
from __future__ import annotations

import json
import sys

from playwright.sync_api import sync_playwright

PAGE = """<!doctype html><html><body><pre id="out">pending</pre><script>
var out = document.getElementById('out');
try {
  var c = document.createElement('canvas');
  c.width = 512; c.height = 288;
  var gl = c.getContext('webgl2', {antialias: true});
  if (!gl) { out.textContent = 'NO_CONTEXT'; }
  else {
    var d = gl.getExtension('WEBGL_debug_renderer_info');
    var a = gl.getExtension('EXT_texture_filter_anisotropic');
    gl.clearColor(0.2, 0.4, 0.6, 1.0); gl.clear(gl.COLOR_BUFFER_BIT);
    var px = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    out.textContent = JSON.stringify({
      renderer: d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : '?',
      version: gl.getParameter(gl.VERSION),
      pixel: Array.from(px),
      aniso: !!a,
      depthStencil: !!gl.getParameter(gl.DEPTH_BITS)
    });
  }
} catch (e) { out.textContent = 'THREW ' + e.message; }
</script></body></html>"""

# (label, launch kwargs). Ordered cheapest-first; the first hit wins in practice.
CONFIGS: list[tuple[str, dict]] = [
    ("chrome default",
     dict(channel="chrome", args=[])),
    ("chrome swiftshader",
     dict(channel="chrome", args=["--use-gl=angle", "--use-angle=swiftshader",
                                  "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])),
    ("chrome d3d11",
     dict(channel="chrome", args=["--use-angle=d3d11", "--ignore-gpu-blocklist",
                                  "--enable-gpu-rasterization", "--disable-gpu-sandbox"])),
    ("chrome headed",
     dict(channel="chrome", headless=False, args=["--ignore-gpu-blocklist"])),
    ("chrome headed swiftshader",
     dict(channel="chrome", headless=False,
          args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"])),
    ("chromium default",
     dict(args=["--no-sandbox"])),
    ("chromium swiftshader",
     dict(args=["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader",
                "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])),
]


def try_config(pw, label: str, kwargs: dict) -> str:
    b = None
    try:
        b = pw.chromium.launch(**kwargs)
        p = b.new_page(viewport={"width": 640, "height": 360})
        errs: list[str] = []
        p.on("console", lambda m: errs.append(m.text[:120]) if m.type == "error" else None)
        p.set_content(PAGE, wait_until="domcontentloaded")
        p.wait_for_function(
            "() => document.getElementById('out').textContent !== 'pending'", timeout=12000)
        txt = p.inner_text("#out")
        if txt.startswith("NO_CONTEXT") or txt.startswith("THREW"):
            return f"FAIL  {txt[:70]}  {errs[:1]}"
        return f"OK    {txt[:150]}"
    except Exception as e:  # noqa: BLE001 - a failed config is data, not an error
        return f"FAIL  {type(e).__name__}: {str(e).splitlines()[0][:90]}"
    finally:
        if b is not None:
            try:
                b.close()
            except Exception:  # noqa: BLE001
                pass


def main() -> int:
    results: dict[str, str] = {}
    with sync_playwright() as pw:
        for label, kwargs in CONFIGS:
            print(f"--- {label}", flush=True)
            r = try_config(pw, label, kwargs)
            results[label] = r
            print(f"    {r}", flush=True)
    print("\n=== summary")
    for label, r in results.items():
        print(f"{'PASS' if r.startswith('OK') else 'fail'}  {label}")
    ok = [k for k, v in results.items() if v.startswith("OK")]
    print(f"\nusable: {ok[0] if ok else 'NONE'}")
    print(json.dumps({"usable": ok, "detail": results}, indent=2))
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
