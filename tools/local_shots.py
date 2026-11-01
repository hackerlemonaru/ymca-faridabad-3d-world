#!/usr/bin/env python3
"""Screenshot the running dev server from inside this sandbox.

No GPU here, so WebGL runs on SwiftShader: slow, but a still does not care about frame
rate. Capture works by rendering explicitly and reading the drawing buffer back with
gl.readPixels — page.screenshot() is unreliable on software GL.

Usage:  python3 tools/local_shots.py [--url http://127.0.0.1:5173] [--only NAME]
"""
import base64
import json
import os
import sys

from playwright.sync_api import sync_playwright

import os
URL = os.environ.get("SHOT_URL", "http://127.0.0.1:5173/?capture=1")
OUT = "media/renders"
SHOTS = [
    {"name": "v11-entrance", "pos": [-140, 4.0, -20.0], "look": [-140, 3.0, -3]},
    {"name": "v11-entrance-3q", "pos": [-153, 4.5, -18.0], "look": [-138, 3.5, -2]},
    {"name": "v11-stair", "pos": [-160, 6.0, 16.0], "look": [-149, 9.0, 11]},
    {"name": "v11-stair-low", "pos": [-156, 2.0, 4.0], "look": [-149, 10.0, 12]},
    {"name": "v11-balconies", "pos": [-118, 8.0, 13.0], "look": [-131, 10.0, 8]},
    {"name": "v11-overview", "pos": [-108, 28.0, -18.0], "look": [-140, 8.0, 12]},
]

RENDER = """(s) => {
  const w = window.__ymcaWorld, r = w.renderer, cam = w.camera;
  cam.position.set(s.pos[0], s.pos[1], s.pos[2]);
  cam.lookAt(s.look[0], s.look[1], s.look[2]);
  cam.updateMatrixWorld(true);
  r.render(w.scene, cam);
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
  return { W: W, H: H, png: cv.toDataURL('image/png') };
}"""


def main() -> None:
    only = None
    args = sys.argv[1:]
    for i, a in enumerate(args):
        if a == "--only":
            only = args[i + 1]
    os.makedirs(OUT, exist_ok=True)
    with sync_playwright() as pw:
        b = pw.chromium.launch(
            args=[
                "--no-sandbox",
                "--disable-dev-shm-usage",
                "--use-gl=angle",
                "--use-angle=swiftshader",
                "--enable-unsafe-swiftshader",
                "--ignore-gpu-blocklist",
            ]
        )
        p = b.new_page(viewport={"width": 900, "height": 520})
        p.on("pageerror", lambda e: print("PAGEERROR", str(e)[:300], flush=True))
        p.goto(URL, wait_until="domcontentloaded", timeout=600000)
        p.wait_for_function(
            "() => !!window.__ymcaWorld && document.getElementById('loading-screen')?.classList.contains('hidden')",
            timeout=600000,
        )
        print("world ready", flush=True)
        for shot in SHOTS:
            if only and only not in shot["name"]:
                continue
            res = p.evaluate(RENDER, shot)
            png = base64.b64decode(res["png"].split(",", 1)[1])
            path = os.path.join(OUT, shot["name"] + ".png")
            open(path, "wb").write(png)
            print("wrote", path, len(png), "bytes", flush=True)
        b.close()


if __name__ == "__main__":
    main()
