# B12 Shri Krishna Bhawan — v3, built from the 360° walk

Supersedes `B12_REBUILD_V2.md` (kept in git history). v2 was built from seven stills; the
full video is now on the bucket, and the video overturned its central assumption.

Source: `shri-krishna-bhawan-whole-building-360-…` — 3840×2160, BT.709, 203.90 s, 6112
frames. Full entry, timestamps and colour table in `docs/VIDEO_ANALYSIS_LOG.md` entry 4.

Status: builds clean, `check:b12` passes, `audit` passes. **Still not rendered** — the
sandbox has no GPU, which is what the Colab session is for.

## The correction

v2 put the entrance on the 32 m face and the balconies on the 18 m face. It is the other
way round: **the 18 m faces are the ends.** The entrance is on one end wall, the plain end
on the other, and *both* 32 m faces are long elevations — five balconies on the west, the
external stair on the east. Every proportion in v2 was wrong because of that one swap.

## Elevation by elevation

**v3a correction:** the entrance was still facing the bank, i.e. the south end. It belongs
on the **north** end, facing the sports ground. The whole entrance assembly — canopy,
board, doors, steps, both ramps, forecourt tree and the plaza itself — moved to the north
end wall, and the plaza now sits in the 10.4 m pocket between the building and
main_avenue. The ramps were also rebuilt: the footage shows two runs hugging the facade
with a gentle bulge, not big arcs out in the forecourt, and an arc of that size would have
landed on the avenue.

```
north end (18 m)   canopy on three soffit beams + four soffit downlights, blue
                   Devanagari board on the white fascia, glass doors either side of
                   the notice panel, 5 granite risers × 0.18, two facade-hugging
                   ramps, one tree clear of the walk  ← FACES THE SPORTS GROUND
west face (32 m)   five balconies, chocolate fascia #513425, slim balusters, core
                   window column at the north end, CAFETERIA board on a white
                   backing at ground level, second smaller board, downpipe, shutter
east face (32 m)   paired boxed windows + the open external switchback stair in a
                   recessed bay between two full-height fins, ground to roof
south end (18 m)   plain, two windows per floor, facing the bank
```

## Detail, as measured

- **Windows** are projecting boxed frames ~0.25 m deep with a hood ledge over the head
  and a sill under it, all in the wall colour, with a dark reveal and white grille bars.
  Those boxes are the shadow rhythm of the whole elevation at t = 172 s. Each frame is
  four separate members — drawing it as one solid box is exactly the bug that made v1's
  every floor read as a blank panel.
- **Plinth** is a rough-stone rubble band 0.55 m, from `rubblePlinth` (new material,
  measured `#a08070` in sun). Not polished granite.
- **Wall** albedo `0xb0a094`, from `#a2988f` diffuse (t = 4 s) and `#c9a07d` sunlit
  (t = 124 s). The dusty rose-taupe, not the sienna of v1.
- **Stair**: switchback flights of 9 risers, alternating direction per storey, granite
  treads, landing slab at each level, three-rail SS balustrade on the open edge, roof
  guard rail. Lifted by two fins that run the full height.
- **Grounds**: brick-paver plaza 34 × 20 m south, paver paths down both flanks, grey
  paved ground with a yellow line east, low brick beds with cement coping, and the bare
  mud field west — dry earth with large weed and damp patches, kerbed in brick, bounded
  by the campus wall with its piers.

## The check is now sharper

`npm run check:b12` tests each mesh's **bounding-box corners** against the road table, not
just its centre. That change immediately found four real errors:

```
- a 34 m plaza slab overhanging west_exit by 2 m
- a garden bed starting at x = -158.6, inside the same reserve
- the north field plane dipping 0.45 m into main_avenue
- a transposed X/Z pair in the west service door that threw the whole
  bounding box to x -5, z -149 and was invisible in the extent summary
```

Current output:

```
extent  x -158.0..-101.0  z -19.5..44.3  y -0.1..23.0
external stair bay: 196 elements, highest at y = 22.95 (roof 21.90)
entrance forecourt: 336 elements west of centre / 384 east (two ramps, mirrored)
small standing objects on the forecourt: 0
solid plates at the south entrance wall: 0
meshes standing on a carriageway: 0
meshes: 2802   slabs: 43   wall boxes: 1
B12 CHECK PASSED
```

## Not yet done

The gate approach video (`main-gate-to-krishnabhawan-entry-gate`, 71.3 s) is downloaded and
logged but not re-analysed this pass — the avenue and gate geometry came from it earlier
and the B12 work does not touch them.

---

## V5 — what the GPU renders actually showed (2026-10-31)

Everything above described a building nobody had looked at. A T4 render was finally
produced (see `docs/COLAB_RENDER.md`) and the first frames exposed four defects that
were invisible in TypeScript:

1. **Every window was a black rectangle.** `windowUnit` drew an opaque
   `blackGranitePolished` panel 0.04 m *in front of* its own glazing. Fixed: glass only,
   sienna surround, real security grille with two horizontal ties.
2. **Trees rendered as black blobs.** `mats.foliageCanopy` had `vertexColors: true` and
   was used on plain `SphereGeometry` canopies, which carry no colour attribute — three
   supplies (0,0,0) per vertex. Fixed. Separately, the instanced forest's HSL lightness
   values were authored as sRGB but consumed as linear albedo, so foliage sat at ~0.03;
   all six species were lifted.
3. **The entrance steps were a black mirror** (`blackGranitePolished`: roughness 0.16,
   metalness 0.24). They have their own honed stone now, tinted up because the granite
   diffuse map is itself dark.
4. **The stair rails were three hoops per storey at one constant height.** They follow
   each flight's pitch now, from a quaternion built off the segment direction.

Plus: the ramps were 7.8 m long and touched the steps — they are 4.6 m, bulge 2.2 m,
start 6.4 m from centre, with three rails and a grey stone flank; ground wear decals on
non-road zones are dust-only, because the oil and crack quads read as black blotches;
capture mode keeps shadows on.

Colour is measured rather than guessed — see `docs/B12_MEASURED_COLOURS.json`. The
shaded entrance face is the hard part: the building's own shadow covers the whole
forecourt, so ambient hemisphere bounce is what lights it in the footage, and that is
currently still a shade too dark in the render.

---

## Elevation orientation (settled — do not re-derive)

The block is 18 m x 32 m with 6 storeys over a 0.9 m plinth.

| face | what it is |
|---|---|
| **north end (`minZ`)** | **THE ENTRANCE.** Faces the sports ground. Canopy, blue Devanagari board, glass doors, granite steps, two out-sweeping ramps, brick-paver forecourt. |
| south end (`maxZ`) | plain end wall, small windows |
| west long face (`minX`) | five balconies, the core window column, CAFETERIA sign, the bank/road side |
| east long face (`maxX`) | paired boxed windows + the open external switchback stair, projecting 3.4 m proud of the wall, running ground to roof |

This has been wrong three times (long face, then south end, then north end). The north
end is correct and matches every frame of the 360 walk: the entrance is on the side away
from the bank.

## Signing in to Colab, simply

The CLI's bundled OAuth client is blocked by Google, so ~/.colab-cli-oauth-config.json
now holds our own client. After a sandbox reset the file can vanish; it is mirrored in
`/home/user/.secrets.env` as `COLAB_OAUTH_CLIENT_JSON` (base64).

Two commands, one link, one paste:

```bash
python3 tools/colab_login.py link         # prints ONE url
python3 tools/colab_login.py code <CODE>  # paste the code Google shows
```
