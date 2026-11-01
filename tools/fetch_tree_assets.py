#!/usr/bin/env python3
"""Fetch CC0 foliage textures from Poly Haven and install them as a campus tree pack.

WHY
The campus trees were procedural blobs: eleven displaced spheres per canopy, flat green,
no leaf structure. From 20 m they read as green rocks, which is exactly the "current look
trees" complaint.

RESEARCH (Poly Haven is CC0, no attribution required, direct CDN download)
  * Full tree models (`jacaranda_tree`, `tree_small_02`, ...) are photoreal but 5 M tris
    each and tens of MB of maps — instantiable only ~20 times before a browser gives up.
  * What is reusable at scale is the *look*: each Poly Haven tree ships a `leaves_alpha`
    cutout plus `leaves_diff`, which is exactly the material an alpha-card canopy needs.
    Thirty crossed leaf cards (60 triangles) per tree, one InstancedMesh per variant, is
    the standard open-world solution and it is what this script feeds.

The textures land in game-assets/props/trees/<species>/ and are pulled back by
tools/hf_assets_pull.py, so they survive a workspace reset without living in git.

    python3 tools/fetch_tree_assets.py
"""
from __future__ import annotations

import json
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "game-assets" / "props" / "trees"
API = "https://api.polyhaven.com/files/{}"

# campus species -> (polyhaven model, which maps to pull)
SPECIES = {
    "neem": ("tree_small_02", ["leaves_alpha", "leaves_diff", "leaves_nor_gl", "branch_diff"]),
    "gulmohar": ("jacaranda_tree", ["leaves_alpha", "leaves_diff", "leaves_nor_gl", "trunk_diff"]),
    "peepal": ("island_tree_01", ["leaves_alpha", "leaves_diff", "leaves_nor_gl", "trunk_diff"]),
}


UA = {"User-Agent": "ymca-3d-world/1.0 (asset fetch; contact: arena agent)"}


def get_json(url: str):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


def download(url: str, dest: Path) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() and dest.stat().st_size > 0:
        print(f"  have {dest.name}")
        return
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=120) as r:
        dest.write_bytes(r.read())
    print(f"  {dest.name}  {dest.stat().st_size // 1024} KB")


def main() -> int:
    ok = 0
    for species, (model, maps) in SPECIES.items():
        print(f"{species} <- polyhaven/{model}")
        try:
            files = get_json(API.format(model))
        except Exception as exc:  # noqa: BLE001
            print(f"  skipped ({exc})")
            continue
        for m in maps:
            node = files.get(m, {}).get("1k", {}).get("jpg")
            if not node:
                print(f"  no 1k jpg for {m}")
                continue
            download(node["url"], OUT / species / f"{m}.jpg")
            ok += 1
    print(f"done: {ok} maps -> {OUT}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
