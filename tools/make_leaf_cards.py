#!/usr/bin/env python3
"""Compose an alpha-card foliage texture per species from the Poly Haven leaf atlas.

WHY THIS STEP EXISTS
Poly Haven's `leaves_diff` / `leaves_alpha` pair is an ATLAS in the tree's own UV space:
the leaf sprigs occupy roughly the left half, the trunk and fronds the right half, and the
rest is UV-shell filler. Mapped straight onto a quad you get a big opaque rectangle, not a
leaf card.

So this script composes a proper card: it samples a dozen sprigs out of the leafy region
of the atlas, rotates and scales each one, and composites them onto a transparent canvas.
The result is a single 768x768 RGBA tile that can be drawn on crossed quads and alpha-
tested — the standard open-world foliage solution, and the difference between the green
blobs and a tree that reads as a tree.

    python3 tools/make_leaf_cards.py
"""
from __future__ import annotations

import random
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
TREES = ROOT / "game-assets" / "props" / "trees"

# species -> (atlas region holding the leaf sprigs, as u0, u1, v0, v1)
REGIONS = {
    "neem": (0.00, 0.56, 0.00, 1.00),
    "gulmohar": (0.00, 0.55, 0.00, 0.62),
    "peepal": (0.00, 0.60, 0.00, 0.65),
}

CARD = 768
SPRIGS = 14


def card_for(species: str, seed: int) -> Image.Image | None:
    d = TREES / species
    diff_p, alpha_p = d / "leaves_diff.jpg", d / "leaves_alpha.jpg"
    if not diff_p.exists() or not alpha_p.exists():
        print(f"{species}: no atlas, skipped")
        return None

    diff = Image.open(diff_p).convert("RGBA")
    alpha = Image.open(alpha_p).convert("L").resize(diff.size)
    diff.putalpha(alpha)

    u0, u1, v0, v1 = REGIONS[species]
    W, H = diff.size
    box = (int(u0 * W), int(v0 * H), int(u1 * W), int(v1 * H))

    rng = random.Random(seed)
    out = Image.new("RGBA", (CARD, CARD), (0, 0, 0, 0))
    for _ in range(SPRIGS):
        s = rng.randint(190, 330)
        sx = rng.randint(box[0], max(box[0] + 1, box[2] - s))
        sy = rng.randint(box[1], max(box[1] + 1, box[3] - s))
        sprig = diff.crop((sx, sy, sx + s, sy + s)).rotate(
            rng.uniform(-32, 32), resample=Image.BICUBIC, expand=True
        )
        # subtle per-sprig value variation so the canopy is not one flat green
        k = rng.uniform(0.86, 1.14)
        px = sprig.split()
        sprig = Image.merge(
            "RGBA",
            (
                px[0].point(lambda v: min(255, int(v * k))),
                px[1].point(lambda v: min(255, int(v * k))),
                px[2].point(lambda v: min(255, int(v * k))),
                px[3],
            ),
        )
        sprig.thumbnail((CARD, CARD), Image.LANCZOS)
        ox = rng.randint(0, max(0, CARD - sprig.width))
        oy = rng.randint(0, max(0, CARD - sprig.height))
        out.alpha_composite(sprig, (ox, oy))

    # Kill the UV-shell filler: anything that came from outside the sprig region is
    # opaque white in the atlas alpha and would render as a solid block.
    mask = out.split()[3].point(lambda v: 255 if v > 110 else 0)
    out.putalpha(mask)
    out.save(TREES / species / "card.png")
    print(f"{species}: card.png {out.size} {(TREES / species / 'card.png').stat().st_size // 1024} KB")
    return out


def main() -> int:
    for i, sp in enumerate(REGIONS):
        img = card_for(sp, seed=1000 + i)
        if img is not None:
            img.resize((256, 256)).save(Path("/tmp") / f"card_{sp}.png")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
