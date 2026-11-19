#!/usr/bin/env python3
"""Which WebGL context attribute set can this browser actually create?

The whole-page capture kept dying on "OES_packed_depth_stencil support is required", and
that message is not in three.js's installed build — so it is coming from ANGLE, in response
to the attribute set three.js asks for. This tries the attributes one at a time to find
which flag is responsible, instead of guessing again.

    python tools/attr_probe.py
"""
from __future__ import annotations

import json
import sys

from playwright.sync_api import sync_playwright

# attribute sets, cheapest-first, each one flipping a single axis away from the previous
CASES: list[tuple[str, dict]] = [
    ("bare", {}),
    ("depth only", {"depth": True}),
    ("depth+stencil", {"depth": True, "stencil": True}),
    ("three defaults", {"alpha": True, "depth": True, "stencil": True, "antialias": True,
                        "premultipliedAlpha": True, "preserveDrawingBuffer": False,
                        "powerPreference": "high-performance",
                        "failIfMajorPerformanceCaveat": False}),
    ("three, no stencil", {"alpha": True, "depth": True, "stencil": False, "antialias": True,
                           "premultipliedAlpha": True, "preserveDrawingBuffer": False,
                           "powerPreference": "high-performance",
                           "failIfMajorPerformanceCaveat": False}),
    ("three, no stencil, no aa", {"alpha": True, "depth": True, "stencil": False,
                                  "antialias": False, "premultipliedAlpha": True,
                                  "preserveDrawingBuffer": False,
                                  "powerPreference": "high-performance",
                                  "failIfMajorPerformanceCaveat": False}),
    ("three, low power", {"alpha": True, "depth": True, "stencil": False, "antialias": True,
                          "powerPreference": "low-power"}),
]

JS = """
([attrs, w, h]) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const errors = [];
  const origErr = console.error;
  c.addEventListener('webglcontextcreationerror', (e) => errors.push(e.statusMessage));
  const gl = c.getContext('webgl2', attrs) || c.getContext('webgl', attrs);
  if (!gl) return {ok: false, errors};
  const d = gl.getExtension('WEBGL_debug_renderer_info');
  const px = new Uint8Array(4);
  gl.clearColor(1, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  return {
    ok: true,
    errors,
    renderer: d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : '?',
    depthBits: gl.getParameter(gl.DEPTH_BITS),
    stencilBits: gl.getParameter(gl.STENCIL_BITS),
    samples: gl.getParameter(gl.SAMPLES),
    pixel: Array.from(px),
  };
}
"""

LAUNCH = [
    ("headless d3d11", {"channel": "chrome", "args": ["--use-angle=d3d11",
                                                      "--disable-gpu-sandbox",
                                                      "--ignore-gpu-blocklist"]}),
    ("headed d3d11", {"channel": "chrome", "headless": False,
                      "args": ["--use-angle=d3d11", "--ignore-gpu-blocklist"]}),
    ("headless swiftshader", {"channel": "chrome",
                              "args": ["--use-angle=swiftshader",
                                       "--enable-unsafe-swiftshader",
                                       "--ignore-gpu-blocklist"]}),
]


def main() -> int:
    out: dict = {}
    with sync_playwright() as pw:
        for label, kwargs in LAUNCH:
            print(f"=== {label}", flush=True)
            b = None
            try:
                b = pw.chromium.launch(**kwargs)
                p = b.new_page(viewport={"width": 1280, "height": 720})
                p.goto("about:blank")
                for name, attrs in CASES:
                    try:
                        r = p.evaluate(JS, [attrs, 1280, 720])
                    except Exception as e:  # noqa: BLE001
                        r = {"ok": False, "errors": [str(e)[:80]]}
                    flag = "PASS" if r.get("ok") else "fail"
                    detail = (f"depth={r.get('depthBits')} stencil={r.get('stencilBits')} "
                              f"samples={r.get('samples')} {r.get('renderer', '')[:46]}"
                              if r.get("ok") else "; ".join(r.get("errors") or [])[:90])
                    print(f"  {flag}  {name:<26} {detail}", flush=True)
                    out[f"{label} / {name}"] = r
            except Exception as e:  # noqa: BLE001
                print(f"  launch failed: {str(e).splitlines()[0][:100]}", flush=True)
            finally:
                if b is not None:
                    try:
                        b.close()
                    except Exception:  # noqa: BLE001
                        pass
    print(json.dumps(out, indent=1)[:2000])
    good = [k for k, v in out.items() if v.get("ok") and v.get("stencilBits") == 0]
    print("\nusable (no stencil):", good[:3] or "NONE")
    return 0


if __name__ == "__main__":
    sys.exit(main())
