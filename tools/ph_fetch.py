#!/usr/bin/env python3
"""Fetch every Poly Haven asset the app references, at the exact filenames it asks for.

WHY: `tools/audit_assets.py` found 34 asset paths referenced in src/ that do not exist in
the workspace — including the whole 22-file Poly Haven texture set behind MaterialLibrary
(grass, asphalt, red brick, white plaster, granite tiles, floor tiles) and 10 furniture
models. Every one of those silently fell through to a flat canvas colour, which is why the
world renders plasticky no matter how good the geometry gets.

Poly Haven names its 1k JPGs exactly as `MaterialLibrary.ts` expects
(`<id>_diff_1k.jpg`, `<id>_nor_gl_1k.jpg`, `<id>_rough_1k.jpg`), so the fetch is just
"download Diffuse / nor_gl / Rough at 1k".

    python3 tools/ph_fetch.py                  # textures + models
    python3 tools/ph_fetch.py --only textures
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
PARENT = REPO.parent
UA = "ymca-3d-world/1.0 (non-commercial educational project)"
API = "https://api.polyhaven.com"

# Poly Haven texture ids -> their naming is already what src/ references.
TEXTURES = [
    "aerial_grass_rock", "asphalt_02", "brick_pavement_02", "concrete_floor_02",
    "floor_tiles_06", "granite_tile", "painted_plaster_wall", "red_brick",
    "white_plaster_02",
]
# The model ids the app asks for, mapped to real Poly Haven asset ids.
MODELS = {
    "GreenChair_01": "green_chair_01",
    "SchoolChair_01": "school_chair_01",
    "SchoolDesk_01": "school_desk_01",
    "Shelf_01": "shelf_01",
    "WoodenChair_01": "wooden_chair_01",
    "WoodenTable_01": "wooden_table_01",
    "bench_vice_01": "bench_vice_01",
    "ceiling_fan": "ceiling_fan",
    "exterior_aircon_unit": "exterior_aircon_unit",
    "metal_office_desk": "metal_office_desk",
}


def curl_json(url: str) -> dict:
    r = subprocess.run(["curl", "-s", "-m", "60", "-A", UA, url], capture_output=True, text=True)
    return json.loads(r.stdout)


def download(url: str, dest: Path) -> bool:
    if dest.exists() and dest.stat().st_size > 2000:
        return False
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".part")
    r = subprocess.run(
        ["curl", "-sL", "-m", "300", "-A", UA, "-o", str(tmp), "-w", "%{http_code}", url],
        capture_output=True, text=True)
    if r.stdout.strip() != "200" or not tmp.exists():
        tmp.unlink(missing_ok=True)
        print(f"  FAIL {r.stdout.strip()} {url}")
        return False
    tmp.rename(dest)
    print(f"  ok {dest.name} {dest.stat().st_size // 1024} KB")
    return True


def fetch_textures() -> int:
    out = PARENT / "game-assets" / "textures_hdri"
    n = 0
    for tid in TEXTURES:
        print(f"[tex] {tid}")
        try:
            files = curl_json(f"{API}/files/{tid}")
        except Exception as e:  # noqa: BLE001
            print(f"  api error {e}")
            continue
        for kind in ("Diffuse", "nor_gl", "Rough"):
            node = files.get(kind, {}).get("1k", {}).get("jpg")
            if not node:
                print(f"  no 1k jpg for {kind}")
                continue
            if download(node["url"], out / Path(node["url"]).name):
                n += 1
    return n


def fetch_models() -> int:
    out = PARENT / "game-assets" / "props" / "ph_models"
    available = curl_json(f"{API}/assets?t=models")
    n = 0
    for want, phid in MODELS.items():
        real = phid if phid in available else None
        if real is None:
            # fuzzy: longest common token match
            words = set(re.split(r"[^a-z0-9]+", phid.lower())) - {""}
            scored = sorted(
                available, key=lambda a: -len(words & set(re.split(r"[^a-z0-9]+", a.lower()))))
            real = scored[0] if scored else None
        if not real:
            print(f"[model] {want}: no candidate")
            continue
        print(f"[model] {want} <- {real}")
        try:
            files = curl_json(f"{API}/files/{real}")
        except Exception as e:  # noqa: BLE001
            print(f"  api error {e}")
            continue
        gltf = files.get("gltf", {}).get("1k", {}).get("gltf")
        if not gltf:
            print("  no 1k gltf")
            continue
        base = out / want
        main = download(gltf["url"], base / f"{want}_1k.gltf")
        n += int(main)
        # `include` keys are paths RELATIVE TO THE GLTF and must be honoured verbatim --
        # earlier this downloaded every file into the model's root, so any gltf that points
        # at "textures/xxx.jpg" or at a second buffer (SchoolDesk_01 wants desk_lamp_arm.bin)
        # loaded with missing dependencies. 18 of them were broken that way.
        for rel, node in (gltf.get("include") or {}).items():
            download(node["url"], base / rel)
    return n


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", choices=["textures", "models"], default=None)
    a = ap.parse_args()
    got = 0
    if a.only in (None, "textures"):
        got += fetch_textures()
    if a.only in (None, "models"):
        got += fetch_models()
    print(f"\n{got} files downloaded")
    return 0


if __name__ == "__main__":
    sys.exit(main())
