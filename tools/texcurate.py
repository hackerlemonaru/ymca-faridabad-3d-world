#!/usr/bin/env python3
"""Build labelled contact sheets of candidate CC0 textures so they can be LOOKED AT.

Picking a material by its asset id ("Plaster001") blind is how you end up with a wall that
reads wrong. This pulls the 1024 px previews for every candidate in a category and tiles
them with the asset id printed underneath, so the choice is made by eye.

Runs anywhere with curl + Pillow (the sandbox is fine; the images are small).

    python3 tools/texcurate.py                 # all categories -> media/curate/*.jpg
    python3 tools/texcurate.py plaster brick   # just those
"""
from __future__ import annotations

import json
import subprocess
import sys
import urllib.parse
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "media" / "curate"
API = "https://ambientcg.com/api/v2/full_json"
UA = "ymca-3d-world/1.0 (texture curation)"

# category -> ambientCG search queries (union of results, de-duplicated)
CATEGORIES: dict[str, list[str]] = {
    "plaster_white": ["plaster", "painted plaster"],
    "concrete_wall": ["concrete wall", "concrete"],
    "brick": ["brick"],
    "paver": ["paving stones"],
    "terracotta_tile": ["terracotta", "tiles"],
    "asphalt": ["asphalt", "road"],
    "ground_soil": ["ground", "soil"],
    "grass": ["grass"],
    "metal_paint": ["painted metal", "metal"],
    "rust": ["rust"],
    "wood": ["wood planks", "wood floor"],
    "stone_granite": ["granite", "marble"],
}

PER_CATEGORY = 12


def curl_json(url: str) -> dict:
    out = subprocess.run(
        ["curl", "-s", "-m", "30", "-A", UA, url], capture_output=True, text=True
    ).stdout
    return json.loads(out)


def search(query: str, limit: int = 20) -> list[dict]:
    url = (
        f"{API}?type=Material&limit={limit}&q={urllib.parse.quote(query)}"
        "&include=previewData,downloadData,tagData"
    )
    return curl_json(url).get("foundAssets", [])


def fetch(url: str, dest: Path) -> bool:
    dest.parent.mkdir(parents=True, exist_ok=True)
    r = subprocess.run(["curl", "-sL", "-m", "60", "-A", UA, "-o", str(dest), url])
    return r.returncode == 0 and dest.exists() and dest.stat().st_size > 2000


def sheet(category: str, assets: list[dict]) -> Path:
    cell = 256
    pad = 22
    cols = 4
    rows = (len(assets) + cols - 1) // cols
    canvas = Image.new("RGB", (cols * cell, rows * (cell + pad)), (24, 24, 26))
    d = ImageDraw.Draw(canvas)
    tmp = OUT / "_raw" / category
    for i, a in enumerate(assets):
        aid = a["assetId"]
        prev = a.get("previewImage", {}).get("1024-PNG") or a.get("previewImage", {}).get("256-PNG")
        if not prev:
            continue
        f = tmp / f"{aid}.png"
        if not f.exists() and not fetch(prev, f):
            continue
        try:
            im = Image.open(f).convert("RGB").resize((cell, cell), Image.LANCZOS)
        except Exception:
            continue
        x = (i % cols) * cell
        y = (i // cols) * (cell + pad)
        canvas.paste(im, (x, y))
        d.text((x + 6, y + cell + 5), aid, fill=(235, 235, 235))
    path = OUT / f"{category}.jpg"
    canvas.save(path, quality=86)
    return path


def main() -> int:
    wanted = [a for a in sys.argv[1:] if not a.startswith("-")]
    OUT.mkdir(parents=True, exist_ok=True)
    for cat, queries in CATEGORIES.items():
        if wanted and cat not in wanted:
            continue
        seen: dict[str, dict] = {}
        for q in queries:
            for a in search(q):
                seen.setdefault(a["assetId"], a)
        assets = list(seen.values())[:PER_CATEGORY]
        p = sheet(cat, assets)
        print(f"{cat}: {len(assets)} candidates -> {p}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
