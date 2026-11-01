# Shri Krishna Bhawan (B12) — v12 status, 2026-11-01

Built from the 360° walkthrough, not from the older code. Every number below is either
measured off a frame or derived from a measurement; the frame and the timecode are named.

## What was measured, and what it changed

| Element | Measured from | Value | v12 result |
|---|---|---|---|
| Long face | t=120 s, 4 window columns, pitch 5.71 m | 36.6 m | footprint 20 × 38 m (`x -149..-129`, `z -3..35`) |
| Storey pitch | t=172 s, 4 storeys over 540 px | 3.42–3.75 m | `storeyH 3.5`, `floors 6` |
| Window frame | t=120 s | 1.8 × 2.6 m | `windowUnit` 2.3 × 1.75 clear + frame |
| Entrance board | t=2 s | ~12 m × 1.2 m, blue Devanagari on white, no border | 12.2 × 1.16 m, `textScale 2.9` |
| Canopy | t=2 s | soffit ≈ 4 m, projection ≈ 2.5–3 m | `canY 4.05`, `canProj 4.4` |
| Stair bay | t=172 s | 8.0 m between piers | `bayHalf 4.0` |
| Flight | t=172 s | 2.6 m wide, 3.4 m run, 1.75 m rise (27°) | matches |
| Stair projection | t=172 s | ≈ 3.5 m past the wall | `bayFace 3.7` |

## The five marked-up screenshots

1. **Wedge gaps between the ramp deck segments** — the old ramp was a chain of rotated
   boxes; boxes cannot close a curve. Replaced by `ribbonDeck()`, a single swept ribbon
   with mitered offsets, plus kerbs and continuous handrails.
2. **CAFETERIA board** — already absent from the geometry; the teal band in the render is
   the canteen service shutter, not a sign board.
3. **Green grass strip and red brick boundary** — the field's lawn patches and the 0.52 m
   brick kerb are deleted, and the red-brick planter + hedge that `west_exit` was drawing
   along the block's west face is switched off. The ground there is dry earth and paving.
4. **Stair** — rebuilt three times. It now projects 3.7 m, is a real full-bay zigzag with a
   landing at every half level, has a door into the block at every floor, a closed soffit
   under every flight, and four-tube stainless railings on posts.
5. **Trees against the facade** — none remain.

## Render checkpoints

`npm run check:b12` walks the built graph headlessly and fails the build on: NaN meshes,
footprint drift, a stair that stops short of the roof, a missing ramp, seating on the
forecourt, a solid plate where a window frame belongs, or anything standing on a
carriageway. It passes.

Frames: `docs/renders/v12/*.jpg`, and `docs/renders/b12-v12-footage-vs-render.jpg` for the
footage/render comparison sheet. Rendered on the GitHub Actions runner (SwiftShader, 16 GB)
— the sandbox here cannot render this scene.
