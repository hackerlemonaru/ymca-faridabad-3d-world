# Diagnostic capture that never relies on browser compositing.
#
# page.screenshot() on this VM returns a near-black frame even though the scene is drawn,
# because Chromium's compositor and the WebGL surface live in different processes under
# SwiftShader. So instead: render explicitly, read the drawing buffer back with
# gl.readPixels() in the same JS task, and encode the PNG in-page.

import base64
import json
import os
import subprocess
import sys
import time

DIST = "/content/ymca/dist"
PORT = 8766

INNER = r'''
import base64, json, os, sys, time
from playwright.sync_api import sync_playwright

OUT = "/content/renders"
os.makedirs(OUT, exist_ok=True)
shots = json.load(open(os.path.exists("/content/shots5.json") and "/content/shots5.json" or "/content/shots.json")) if os.path.exists("/content/shots.json") else json.loads(os.environ.get("SHOTS", "[{\"name\":\"t-entrance\",\"pos\":[-140,2.1,-17.5],\"look\":[-140,3.4,-9]}]"))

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
  let nonblack = 0;
  for (let i = 0; i < buf.length; i += 4) if (buf[i] + buf[i+1] + buf[i+2] > 12) nonblack++;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) img.data.set(buf.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
  ctx.putImageData(img, 0, 0);
  return { W: W, H: H, nonblack: nonblack, glerr: gl.getError(), png: cv.toDataURL('image/png') };
}"""

with sync_playwright() as pw:
    # Persistent profile: SwiftShader's compiled-program cache lives in it, so the first
    # render pays ~4 minutes of shader compilation and later ones are far cheaper. Colab's
    # exec channel also drops long-running executions, which this keeps us under.
    ctx = pw.chromium.launch_persistent_context(
        "/content/chrome-profile",
        headless=True,
        viewport={"width": 860, "height": 484},
        args=["--no-sandbox", "--disable-dev-shm-usage",
              "--use-gl=angle", "--use-angle=swiftshader",
              "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist",
              "--disable-features=CalculateNativeWinOcclusion"],
    )
    b = ctx
    p = ctx.pages[0] if ctx.pages else ctx.new_page()
    t0 = time.time()
    p.goto("http://127.0.0.1:__PORT__/?capture=1", wait_until="domcontentloaded", timeout=600000)
    print("page loaded %.1fs" % (time.time() - t0), flush=True)
    p.wait_for_function("() => !!window.__ymcaWorld && document.getElementById('loading-screen')?.classList.contains('hidden')", timeout=600000)
    print("ready %.1fs" % (time.time() - t0), flush=True)
    print("GL", p.evaluate("""() => { const c=document.createElement('canvas');
        const g=c.getContext('webgl2'); const d=g.getExtension('WEBGL_debug_renderer_info');
        return d ? g.getParameter(d.UNMASKED_RENDERER_WEBGL) : 'n/a'; }"""), flush=True)
    for s in shots:
        t1 = time.time()
        res = p.evaluate(RENDER, s)
        png = base64.b64decode(res.pop("png").split(",", 1)[1])
        open(os.path.join(OUT, s["name"] + ".png"), "wb").write(png)
        print("%-22s %dx%d nonblack=%d/%.0f glerr=%d %.1fs %d bytes" % (
            s["name"], res["W"], res["H"], res["nonblack"],
            100.0 * res["nonblack"] / (res["W"] * res["H"]), res["glerr"], time.time() - t1, len(png)), flush=True)
    ctx.close()
'''

# `colab upload` to an existing remote path is a silent no-op in this CLI version — every
# re-render was serving the 17:08 bundle because /content/dist.tgz never got replaced.
# So the build is uploaded under a versioned name and the newest one wins here.
import glob as _glob

tars = sorted(_glob.glob("/content/dist*.tgz"), key=os.path.getmtime)
if not tars:
    raise SystemExit("no /content/dist*.tgz uploaded")
tarball = tars[-1]
print("using build", tarball, os.path.getsize(tarball), "bytes", flush=True)
subprocess.run(f"rm -rf {DIST} && mkdir -p {DIST} && tar -xzf {tarball} -C {DIST}", shell=True, check=True)
print("dist assets:", os.listdir(f"{DIST}/assets")[:3], flush=True)

srv = subprocess.Popen(
    [sys.executable, "-m", "http.server", str(PORT), "--bind", "127.0.0.1", "--directory", DIST],
    stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(2)
open("/content/inner_rp.py", "w").write(INNER.replace("__PORT__", str(PORT)))
# The shot list comes from /content/shots.json (uploaded next to dist.tgz), because
# `colab exec --env` does not reliably reach the kernel's os.environ.
try:
    p = subprocess.run([sys.executable, "/content/inner_rp.py"], timeout=1000,
                       capture_output=True, text=True)
    print("---- out ----")
    print((p.stdout or "")[-5000:])
    print("---- err ----")
    print((p.stderr or "")[-2500:])
    print("exit", p.returncode)
    subprocess.run("cd /content && tar -czf renders.tgz -C /content/renders . && ls -l renders.tgz",
                   shell=True)
finally:
    srv.terminate()
