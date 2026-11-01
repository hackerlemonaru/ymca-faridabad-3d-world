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
    # B12 v12 — FOOTPRINT 20 x 38 m (x -149..-129, z -3..35), entrance NORTH (z = -3),
    # stair on the WEST face (x = -149, projecting to x = -154.6), balconies EAST.
    {"name": "v12-entrance", "pos": [-139, 3.2, -22.0], "look": [-139, 3.4, -3]},
    {"name": "v12-entrance-3q", "pos": [-154, 4.0, -19.0], "look": [-137, 4.0, -2]},
    # the two arc ramps, seen from the steps looking along them — the "gap" shot
    {"name": "v12-ramps", "pos": [-139, 3.0, -13.5], "look": [-139, 0.6, -4.0]},
    {"name": "v12-ramps-side", "pos": [-128, 4.5, -12.0], "look": [-140, 1.2, -6.5]},
    # the stair from out on the ground, i.e. the angle of image-4
    {"name": "v12-stair-wide", "pos": [-106, 8.5, 44.0], "look": [-129, 9.0, 14]},
    {"name": "v12-stair-low", "pos": [-110, 2.2, 34.0], "look": [-128, 11.0, 19]},
    {"name": "v12-stair-top", "pos": [-112, 17.0, 40.0], "look": [-128, 12.0, 18]},
    {"name": "v12-stair-close", "pos": [-119.5, 5.0, 25.0], "look": [-128.5, 8.0, 13]},
    {"name": "v12-stair-front", "pos": [-126.5, 1.8, 30.0], "look": [-127.5, 12.0, 12]},
    {"name": "v12-balconies", "pos": [-160, 8.0, 16.0], "look": [-150, 10.0, 12]},
    {"name": "v12-overview", "pos": [-104, 30.0, -22.0], "look": [-140, 8.0, 16]},
    {"name": "v12-overview-west", "pos": [-176, 26.0, -14.0], "look": [-145, 9.0, 14]},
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
    only = os.environ.get("SHOT_ONLY") or only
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
