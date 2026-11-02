#!/usr/bin/env python3
"""Read frames with Gemini, properly — crops, zoom, structured survey prompts.

WHY THIS EXISTS
The honest failure in this project has been *me reading images*. A 3840x2160 equirect frame
shown at 900 px wide is 0.23x, so a window is a smudge; I then invented proportions instead
of measuring them. Two fixes: (1) crop the region at native resolution and upscale it before
anything looks at it; (2) send it to a vision model with a survey-style prompt that forces
counts, dimensions and materials out as text I can put in a spec table.

USAGE
    # crop, upscale, and ask
    python3 tools/vision.py --crop 1200,700,2400,1400 --scale 2 \\
        --prompt "List every architectural element..." frames/f115.jpg

    # several images in one call, answer as markdown
    python3 tools/vision.py --model gemini-3.1-pro-preview --prompt-file q.txt a.jpg b.jpg

    # just make the crops, no API call
    python3 tools/vision.py --crop 1200,700,2400,1400 --scale 3 --save crops/x.jpg frames/f115.jpg
"""
from __future__ import annotations

import argparse
import base64
import json
import mimetypes
import os
import subprocess
import time
import sys
from pathlib import Path

from PIL import Image

SECRETS = Path("/home/user/.secrets.env")
API = "https://generativelanguage.googleapis.com/v1beta/models"
DEFAULT_MODEL = "gemini-3.5-flash"


def api_key() -> str:
    for line in SECRETS.read_text().splitlines():
        if line.startswith("GEMINI_API_KEY="):
            return line.split("=", 1)[1].strip()
    raise SystemExit("no GEMINI_API_KEY in .secrets.env")


def prep_image(path: Path, crop: str | None, scale: float, max_px: int = 2600) -> Path:
    """Crop at native resolution (so no detail is lost) and upscale for the model."""
    im = Image.open(path).convert("RGB")
    if crop:
        x0, y0, x1, y1 = (int(v) for v in crop.split(","))
        x0, y0 = max(0, x0), max(0, y0)
        x1, y1 = min(im.width, x1), min(im.height, y1)
        im = im.crop((x0, y0, x1, y1))
    if scale and scale != 1.0:
        im = im.resize((int(im.width * scale), int(im.height * scale)), Image.LANCZOS)
    if max(im.size) > max_px:
        k = max_px / max(im.size)
        im = im.resize((int(im.width * k), int(im.height * k)), Image.LANCZOS)
    out = Path("/tmp/vision") / f"{path.stem}_{abs(hash((crop, scale))) % 10000}.jpg"
    out.parent.mkdir(parents=True, exist_ok=True)
    im.save(out, quality=95)
    return out


def ask(paths: list[Path], prompt: str, model: str, temperature: float = 0.15) -> str:
    parts: list[dict] = [{"text": prompt}]
    for p in paths:
        mime = mimetypes.guess_type(p.name)[0] or "image/jpeg"
        parts.append({
            "inline_data": {
                "mime_type": mime,
                "data": base64.b64encode(p.read_bytes()).decode("ascii")
            }
        })
    body = {
        "contents": [{"role": "user", "parts": parts}],
        "generationConfig": {"temperature": temperature, "maxOutputTokens": 8192}
    }
    payload = Path("/tmp/vision/req.json")
    payload.parent.mkdir(parents=True, exist_ok=True)
    payload.write_text(json.dumps(body))
    r = subprocess.run([
        "curl", "-s", "-m", "300",
        f"{API}/{model}:generateContent?key={api_key()}",
        "-H", "Content-Type: application/json",
        "--data-binary", f"@{payload}"
    ], capture_output=True, text=True)
    try:
        d = json.loads(r.stdout)
    except json.JSONDecodeError:
        return "API returned non-JSON: " + r.stdout[:500]
    if "error" in d:
        return f"API error: {d['error'].get('message', d['error'])[:400]}"
    cands = d.get("candidates") or []
    if not cands:
        return "no candidates: " + json.dumps(d)[:400]
    out = []
    for c in cands:
        for part in c.get("content", {}).get("parts", []):
            if "text" in part:
                out.append(part["text"])
    return "\n".join(out).strip()


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("images", nargs="+")
    ap.add_argument("--crop", default=None, help="x0,y0,x1,y1 at native resolution")
    ap.add_argument("--scale", type=float, default=2.0)
    ap.add_argument("--model", default=DEFAULT_MODEL)
    ap.add_argument("--prompt", default="Describe this image in exhaustive technical detail.")
    ap.add_argument("--prompt-file", default=None)
    ap.add_argument("--save", default=None, help="write the prepared crop here and exit")
    ap.add_argument("--out", default=None, help="write the answer here")
    a = ap.parse_args()

    prompt = Path(a.prompt_file).read_text() if a.prompt_file else a.prompt
    prepped = [prep_image(Path(p), a.crop, a.scale) for p in a.images]

    if a.save:
        Path(a.save).parent.mkdir(parents=True, exist_ok=True)
        Image.open(prepped[0]).save(a.save, quality=95)
        for p in prepped:
            print(f"prepared -> {p} ({Image.open(p).size[0]}x{Image.open(p).size[1]})")
        return 0

    print(f"[vision] {a.model} on {len(prepped)} image(s)")
    answer = ""
    for attempt, delay in enumerate((0, 10, 25, 45)):
        if delay:
            print(f"[vision] retry {attempt} after {delay}s")
            time.sleep(delay)
        answer = ask(prepped, prompt, a.model)
        if len(answer) > 200 and "API error" not in answer[:40]:
            break
    if a.out:
        Path(a.out).parent.mkdir(parents=True, exist_ok=True)
        Path(a.out).write_text(answer)
        print(f"-> {a.out} ({len(answer)} chars)")
    else:
        print(answer)
    return 0


if __name__ == "__main__":
    raise SystemExit(sys.exit(main()))
