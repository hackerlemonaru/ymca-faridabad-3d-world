#!/usr/bin/env python3
"""Ask a vision model about the walkthrough frames instead of squinting at crops.

WHY THIS EXISTS. Four review rounds in a row the same complaint came back — "the stair is
wrong, the faces don't look like the video" — and every time the fix was made by eyeballing a
240x135 thumbnail or a single hand-picked crop. The frames are 1920x1080 and there are 225 of
them; the detail that keeps getting missed is in them, and the right way to read it is to give
a multimodal model the actual pixels and ask it a narrow question.

USAGE
    python3 tools/vision_analyze.py --frames /tmp/civil3/p2/f088.jpg /tmp/civil3/p1/f030.jpg \
        --prompt "Describe the entrance stair exactly" --out /tmp/ans.json

    python3 tools/vision_analyze.py --sheet /tmp/sheet_p2_3.jpg --prompt "..." 

The key lives in ~/.secrets.d/gemini.key (chmod 600, never committed, never printed).
"""
import argparse
import base64
import json
import os
import sys
import time
import urllib.request
from pathlib import Path

KEY_PATH = Path.home() / ".secrets.d" / "gemini.key"
API = "https://generativelanguage.googleapis.com/v1beta/models"
DEFAULT_MODEL = "gemini-2.5-pro"


def key() -> str:
    if not KEY_PATH.exists():
        sys.exit(f"missing {KEY_PATH}")
    return KEY_PATH.read_text().strip()


def b64(path: str) -> tuple[str, str]:
    p = Path(path)
    mime = "image/png" if p.suffix.lower() == ".png" else "image/jpeg"
    return base64.b64encode(p.read_bytes()).decode(), mime


def ask(model: str, prompt: str, images: list[str], temperature: float = 0.1,
        retries: int = 3) -> str:
    parts: list[dict] = [{"text": prompt}]
    for img in images:
        data, mime = b64(img)
        parts.append({"inline_data": {"mime_type": mime, "data": data}})
    body = json.dumps({
        "contents": [{"role": "user", "parts": parts}],
        "generationConfig": {"temperature": temperature, "maxOutputTokens": 8192}
    }).encode()
    url = f"{API}/{model}:generateContent?key={key()}"
    last = ""
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, data=body,
                                         headers={"Content-Type": "application/json"})
            with urllib.request.urlopen(req, timeout=180) as r:
                doc = json.load(r)
            cand = doc["candidates"][0]
            return "".join(p.get("text", "") for p in cand["content"]["parts"])
        except Exception as e:  # noqa: BLE001 - we want the message, whatever it is
            last = str(e)
            time.sleep(3 * (attempt + 1))
    return f"__ERROR__ {last}"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--frames", nargs="*", default=[])
    ap.add_argument("--sheet", default=None, help="one contact sheet instead of frames")
    ap.add_argument("--prompt", required=True)
    ap.add_argument("--model", default=DEFAULT_MODEL)
    ap.add_argument("--out", default=None)
    a = ap.parse_args()

    images = list(a.frames)
    if a.sheet:
        images.append(a.sheet)
    if not images:
        sys.exit("no images")
    # a sanity check on size: the API takes ~20 MB of inline data comfortably
    total = sum(os.path.getsize(p) for p in images)
    print(f"{len(images)} image(s), {total/1e6:.1f} MB, model {a.model}", file=sys.stderr)

    ans = ask(a.model, a.prompt, images)
    if a.out:
        Path(a.out).write_text(ans)
        print(f"-> {a.out}", file=sys.stderr)
    print(ans)


if __name__ == "__main__":
    main()
