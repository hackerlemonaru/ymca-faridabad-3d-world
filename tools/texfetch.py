#!/usr/bin/env python3
"""Fetch the CC0 PBR palette, convert to web-friendly maps, emit a manifest.

WHY
Every surface in the build is a 256 px canvas drawn in TypeScript. That is why walls read
as painted cardboard: at 5 m a 256 px tile on a 2 m repeat is 128 px/m, and it has no
normal, no roughness variation and no AO. This pulls real photoscanned sets instead.

SOURCE
ambientCG (CC0, no key, no attribution). Each zip carries Color + NormalGL + NormalDX +
Roughness + Displacement + AO(ARM) + .blend/.mtlx. We keep **Color, NormalGL, Roughness**
— three maps, which is what MeshStandardMaterial can actually use (three cannot split an
ORM/ARM pack without a custom shader, and AO is already handled by N8AO).

OUTPUT
    /root/assets/textures_pbr/<name>/{albedo,normal,rough}.webp  +  meta.json
and a single `manifest.json` listing every material with its tile size in metres, so the
runtime knows how many times to repeat without hard-coding it in TypeScript.

WebP, not KTX2, for the first pass: universally supported, ~10x smaller than PNG, and it
removes a dependency (the `ktx` binary) from the critical path. KTX2 is a later upgrade —
see reports/RESEARCH_TOOLING_2026.md.

    python3 tools/texfetch.py                 # everything in the manifest
    python3 tools/texfetch.py plaster_white   # one material
"""
from __future__ import annotations

import io
import json
import os
import subprocess
import sys
import urllib.parse
import zipfile
from pathlib import Path

from PIL import Image

API = "https://ambientcg.com/api/v2/full_json"
UA = "ymca-3d-world/1.0 (texture fetch)"
OUT = Path(os.environ.get("TEX_OUT", "/root/assets/textures_pbr"))
RES = "2K"          # download resolution: 1K | 2K | 4K
MAX_PX = 2048       # downscale anything larger; 2K is the web sweet spot

# name -> (ambientCG asset id, metres per texture repeat, what it is for)
PALETTE: dict[str, tuple[str, float, str]] = {
    # --- plaster / render -------------------------------------------------------
    "plaster_white":      ("Plaster001",         2.0, "clean white plaster, campus walls"),
    "plaster_fine":       ("Plaster003",         2.0, "finer, smoother render"),
    "plaster_algae":      ("Plaster007",         2.0, "algae + lichen at grade"),
    "plaster_worn":       ("PaintedPlaster017",  2.0, "cracked, weathered plaster"),
    "plaster_peeling":    ("PaintedPlaster016",  2.0, "paint peeling off brick"),
    "concrete_cast":      ("Concrete034",        2.0, "cast concrete, light grey"),
    "concrete_wall":      ("Concrete046",        2.5, "board-marked concrete wall"),
    # --- masonry ---------------------------------------------------------------
    "brick_weathered":    ("Bricks097",          2.4, "weathered red brick, boundary walls"),
    "brick_whitewashed":  ("Bricks060",          2.4, "whitewashed brick"),
    "brick_pink":         ("Bricks042",          2.4, "pink/grey mixed brick"),
    # --- paving ----------------------------------------------------------------
    "paver_grey":         ("PavingStones147",    1.6, "fine grey cobble paving"),
    "paver_aged":         ("PavingStones151",    2.0, "aged brick paving, fan pattern"),
    "paver_slab":         ("PavingStones128",    2.0, "grey stone slab paving"),
    "paver_block":        ("PavingStones146",    1.6, "small pale block pavers"),
    # --- ground ----------------------------------------------------------------
    "asphalt":            ("Asphalt031",         3.0, "worn asphalt"),
    "soil":               ("Ground048",          2.0, "bare soil / bed earth"),
    "grass":              ("Grass004",           2.0, "lawn grass"),
    "gravel":             ("Gravel023",          1.5, "gravel / aggregate"),
    # --- other -----------------------------------------------------------------
    "wood_planks":        ("Planks023A",         2.0, "timber door / panelling"),
    "metal_painted":      ("PaintedMetal010",    1.5, "painted steel, railings - NEUTRAL;\n                                             PaintedMetal004 is pure RED (246,61,59) and turned every\n                                             window frame, railing and gate in the world orange"),
    "metal_red":          ("PaintedMetal005",    1.5, "fire reel, hydrant pipe, red steel"),
    "metal_rusted":       ("Metal041B",          1.5, "rusted steel, frames"),
    "granite":            ("Granite002A",        1.5, "honed granite, steps"),
    # --- small detail: cladding, trim, kerbs, roof sheet ------------------------
    # These exist because every surface in the world shared a 1.5-3 m tile, and at that
    # scale a 6 cm window bar, a kerb nose or a corrugated roof sheet gets a few
    # centimetres of one texture - a flat colour. Small scans mean the trim has its own
    # aggregate, joints and rust the way the real thing does.
    "paint_white":        ("PaintedPlaster001",  0.6, "smooth painted white trim, window bars"),
    "paint_cream":        ("PaintedPlaster004",  0.7, "cream painted trim, sills and ledges"),
    "concrete_small":     ("Concrete048",        0.5, "fine-pored concrete, kerbs and nosings"),
    "asphalt_small":      ("Asphalt026C",        0.6, "coarse asphalt aggregate, close up"),
    "gravel_small":       ("Gravel025",          0.8, "small gravel / grit"),
    "pebbles":            ("Ground037",          0.7, "mixed pebble and grit, drainage"),
    "corrugated_rust":    ("CorrugatedSteel005", 0.9, "corrugated sheet, weathered rust"),
    "brick_small":        ("Bricks024",          0.35, "small-format brick, close up"),
    "plaster_small":      ("Plaster004",         0.8, "fine plaster grain, close up"),
    "leaf_litter":        ("Ground067",          1.0, "dry leaf litter under trees"),
    "metal_galv":         ("Metal032",           0.7, "galvanised steel, railings and frames"),
    "concrete_stain":     ("Concrete016",        1.2, "stained concrete, plinth and walls"),
}


def curl(url: str, dest: Path | None = None) -> bytes | None:
    cmd = ["curl", "-sL", "-m", "300", "-A", UA]
    if dest:
        cmd += ["-o", str(dest)]
    cmd.append(url)
    r = subprocess.run(cmd, capture_output=dest is None)
    if dest:
        return b"ok" if dest.exists() and dest.stat().st_size > 1000 else None
    return r.stdout


def resolve(asset_id: str, res: str | None = None) -> str:
    """Return the zip download URL for RES resolution of this asset."""
    res = res or RES
    # the `id=` form is an exact lookup; `q=` is fuzzy and misses ids with digits
    url = f"{API}?type=Material&id={urllib.parse.quote(asset_id)}&include=downloadData"
    data = json.loads(curl(url) or b"{}")
    for a in data.get("foundAssets", []):
        if a["assetId"].lower() != asset_id.lower():
            continue
        zips = a["downloadFolders"]["default"]["downloadFiletypeCategories"]["zip"]["downloads"]
        for d in zips:
            if d["attribute"] == f"{res}-JPG":
                return d["downloadLink"]
        # fall back to whatever resolution is offered
        return zips[0]["downloadLink"]
    raise RuntimeError(f"asset not found: {asset_id}, api hits {len(data.get('foundAssets') or [])}")


def pick(zf: zipfile.ZipFile, suffix: str) -> str | None:
    """Case-insensitive suffix match — the zips are `X_2K-JPG_Color.jpg`, not `_color.jpg`."""
    want = suffix.lower()
    for n in zf.namelist():
        if n.lower().endswith(want):
            return n
    return None


def save_webp(src_bytes: bytes, dest: Path, max_px: int = MAX_PX, quality: int = 88) -> None:
    im = Image.open(io.BytesIO(src_bytes))
    if im.mode not in ("RGB", "L"):
        im = im.convert("RGB")
    if max(im.size) > max_px:
        im = im.resize((max_px, max_px), Image.LANCZOS)
    dest.parent.mkdir(parents=True, exist_ok=True)
    im.save(dest, "WEBP", quality=quality, method=6)


# SMALL SCANS ARE FETCHED AT 1K. A 0.35 m brick tile does not need 2048 px (that would be
# 5850 px/m and 4x the VRAM of every other map), and the whole point of this batch is that
# it is detail, not wallpaper.
SMALL = {"paint_white", "paint_cream", "concrete_small", "asphalt_small", "gravel_small",
         "pebbles", "corrugated_rust", "brick_small", "plaster_small", "leaf_litter",
         "metal_galv", "concrete_stain"}


def build(name: str, asset_id: str, tile_m: float, note: str) -> dict | None:
    dest = OUT / name
    if (dest / "albedo.webp").exists() and (dest / "normal.webp").exists():
        print(f"  {name}: cached")
        return {"name": name, "asset": asset_id, "tile_m": tile_m, "note": note,
                "cached": True}
    url = resolve(asset_id, "1K" if name in SMALL else RES)
    tmp = Path("/tmp/tex") / f"{asset_id}.zip"
    tmp.parent.mkdir(parents=True, exist_ok=True)
    if not tmp.exists():
        print(f"  {name}: downloading {url}")
        if not curl(url, tmp):
            print(f"  {name}: DOWNLOAD FAILED")
            return None
    with zipfile.ZipFile(tmp) as zf:
        names = zf.namelist()
        color = pick(zf, "_Color.jpg") or pick(zf, "_Color.png")
        normal = pick(zf, "_NormalGL.jpg") or pick(zf, "_NormalGL.png")
        rough = pick(zf, "_Roughness.jpg") or pick(zf, "_Roughness.png")
        arm = pick(zf, "_ARM.jpg") or pick(zf, "_ARM.png")
        if not color:
            print(f"  {name}: no colour map in {names[:4]}")
            return None
        save_webp(zf.read(color), dest / "albedo.webp", quality=86)
        if normal:
            # normals keep more bits: quality 96, and never let the encoder smooth them
            save_webp(zf.read(normal), dest / "normal.webp", quality=96)
        if rough:
            save_webp(zf.read(rough), dest / "rough.webp", max_px=1024, quality=85)
        elif arm:
            save_webp(zf.read(arm), dest / "rough.webp", max_px=1024, quality=85)
    # The zip is ~30 MB and the working tmpfs is under 1 GB, so it goes as soon as it has
    # been read. This is what made the first run die with ENOSPC half way through.
    try:
        tmp.unlink()
    except OSError:
        pass
    meta = {
        "name": name,
        "asset": asset_id,
        "source": f"https://ambientcg.com/view?id={asset_id}",
        "license": "CC0 1.0 (public domain)",
        "tile_m": tile_m,
        "note": note,
    }
    (dest / "meta.json").write_text(json.dumps(meta, indent=2))
    print(f"  {name}: ok  tile {tile_m} m")
    return meta


def main() -> int:
    global OUT
    args = [a for a in sys.argv[1:] if not a.startswith("-")]
    for a in sys.argv[1:]:
        if a.startswith("--out="):
            OUT = Path(a.split("=", 1)[1])
    wanted = args
    OUT.mkdir(parents=True, exist_ok=True)
    metas = []
    for name, (asset_id, tile_m, note) in PALETTE.items():
        if wanted and name not in wanted:
            continue
        try:
            m = build(name, asset_id, tile_m, note)
        except Exception as e:                     # noqa: BLE001 - report and continue
            print(f"  {name}: FAILED {e}")
            m = None
        if m:
            metas.append({k: v for k, v in m.items() if k != "cached"})
    # MERGE, never overwrite. A partial run (`texfetch.py corrugated_rust`) used to write a
    # manifest describing only the material it had just fetched, which silently deleted
    # every other material from the project's own asset list.
    mf = OUT / "manifest.json"
    have: dict[str, dict] = {}
    if mf.exists():
        try:
            have = {m["name"]: m for m in json.loads(mf.read_text()).get("materials", [])}
        except Exception:                                        # noqa: BLE001
            have = {}
    for m in metas:
        have[m["name"]] = m
    (OUT / "manifest.json").write_text(json.dumps(
        {"generated_by": "tools/texfetch.py", "resolution": RES,
         "materials": sorted(have.values(), key=lambda m: m["name"])},
        indent=2))
    total = sum(f.stat().st_size for f in OUT.rglob("*.webp"))
    print(f"\n{len(metas)} materials, {total/1e6:.1f} MB of WebP in {OUT}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
