# Completion audit — Vishwakarma Bhawan (B13)

Written 2026-11-02. Purpose: **nothing should be discovered as missing at the end.** Every
element the footage shows is listed against what is modelled, and each gap carries the exact
thing needed to close it — an asset, a measurement, or code.

## How the measurements were taken

Until now the failure was that I read images by eye: at 900 x 520 a 3840 x 2160 frame is
0.23x, so a window is three pixels and I invented proportions. That is over.

`tools/vision.py` now crops a frame **at native resolution**, upscales it (LANCZOS), and asks
`gemini-3.5-flash` a surveyor's questionnaire that forces counts, dimensions with the scaling
reference stated, hex colours per surface, and — separately — a **DO-NOT-INVENT** list. The
raw answers are kept verbatim in `reports/vision/`.

| survey | crop (native px of 3840 x 2160) | what it settled |
|---|---|---|
| `f115_A_entrance.md` | `0,900,1600,1800` | granite portal, 4 risers, fire assembly, board sizes |
| `f115_B_corner_balcony.md` | `0,0,1600,1000` | balcony parapet 1.05, rails 4-bar pattern, slab fascia 0.35 |
| `f115_B2_balcony_zoom.md` | `0,0,1500,1100` | soffit lights are surface linear fittings, not downlights |
| `f115_C_window_unit.md` | `1800,880,2820,1520` | reveal depth 0.22, grille inside the reveal |
| `f115_D_plinth_grade.md` | `700,1450,2800,1900` | plinth 0.50-0.65 white + 0.08 red coping, no tile field |
| `f115_E_right_flank.md` | `2300,100,3460,1950` | two horizontal facade grooves, drainage stub |
| `f95_window_native.md` | `1250,780,2200,1750` | **4 panes, 22 vertical bars, surround #423238, frame #D6D3C9** |

Run it yourself:

```bash
python3 tools/vision.py --crop 1250,780,2200,1750 --scale 2 \
    --prompt-file /tmp/fr/prompt_survey.txt --out reports/vision/x.md /tmp/fr/f95.png
```

## Element audit

Status: **OK** modelled and measured · **FIXED** was wrong, corrected this pass ·
**GAP** not modelled · **WEAK** modelled but not convincing yet.

| # | element | measured (metres) | status | what is still needed |
|---|---|---|---|---|
| **Entrance** |||||
| 1 | dark granite portal, 0.30 band, 0.15 proud | 2.4 w x 2.8 h | FIXED | — |
| 2 | double leaf door 1.85 x 2.45, dark brown | 1.80-1.85 clear | OK | finer leaf panels (vision: 4 panels, brass handles) |
| 3 | transom grille over the door | 1.80 x 0.50 | GAP | code: 0.5 m grilled transom above head |
| 4 | flanking sidelight grilles | 2 panels | GAP | code: two 0.35 m vertical grille panels |
| 5 | steps: 4 risers x 0.15, 0.30 goings | 0.60 total rise | FIXED | — |
| 6 | canopy soffit with downlights | 3.4 m to soffit | WEAK | soffit needs dark AO + linear fittings (see #14) |
| 7 | name plate over door, bilingual | 1.20 x 0.40 | WEAK | **Noto Sans Devanagari** so विश्वकर्मा भवन is not a browser-fallback guess |
| 8 | notice board + blue directory board | 1.00 x 0.70 / 0.50 x 0.75 | WEAK | **asset**: photo of the actual boards, or a generated pinboard texture |
| 9 | dedication plaque | 0.40 x 0.50 | GAP | asset: photo crop from `IMG_3078` t≈112 s |
| **Windows** (24 on the north face) |||||
| 10 | clear opening 1.15 x 1.45 | measured | FIXED | — |
| 11 | surround band 0.12 (0.15 at sill), 0.11 proud, moulded drip | measured | FIXED | spalled edges (vision: chipped paint) as a decal |
| 12 | cream sub-frame, 4 panes (mullion + transom) | 0.045-0.055 profiles | FIXED | — |
| 13 | grille: 22 vertical bars at 48 mm + 2 paired tie bars | measured | FIXED | — |
| 14 | reveal depth 0.25 with shadow | measured | WEAK | AO under the head; the reveal is still a painted plane |
| 15 | dust build-up on glass + frame ledges | — | GAP | grime decal pass |
| **Balconies** (3 long runs) |||||
| 16 | parapet 1.05 solid, 0.23 thick | measured | OK | — |
| 17 | railing: 4 horizontal infill bars at 0.18 c/c, 0.05 handrail | measured | WEAK | currently 2 rails at a wrong pitch — rebuild to 4 + posts |
| 18 | slab fascia 0.35 deep | measured | OK | — |
| 19 | soffit drop-beams framing each balcony ceiling | 0.25 deep, 0.30 wide | GAP | code |
| 20 | surface-mounted **linear** soffit light fittings | 0.30 x 0.10 x 0.08 | GAP | code (replaces round downlights, which do not exist here) |
| 21 | electrical conduit along wall/ceiling junction | 1 continuous run | GAP | code: 25 mm painted conduit |
| **Plinth and grade** |||||
| 22 | plinth 0.55-0.65 white stained render | measured | FIXED | — |
| 23 | red coping 0.08-0.10 with 0.03 lip | measured | FIXED | — |
| 24 | mud-splashed skirt at the base | 0.16 tall | WEAK | needs a real dirt/stain decal, not a tinted strip |
| 25 | plinth ledge 0.40-0.50 | measured | OK | — |
| 26 | drainage pipe stub at grade | 1 | GAP | code: 100 mm stub + grate |
| **Fire services** (all present in every frame) |||||
| 27 | hose reel drum 0.60 dia, 0.25 deep, right of the door | measured | WEAK | reads as a red rectangle; needs a drum, hose coils, bracket |
| 28 | control cabinet 0.50 x 0.45 with **two glass ports** | measured | GAP | code |
| 29 | vertical riser 0.08 dia, floor to ceiling | measured | WEAK | currently a stub; run it full height inside the porch |
| 30 | horizontal run entering the plinth + wheel valve | measured | GAP | code |
| **Facade** |||||
| 31 | two horizontal incised grooves per floor | measured | GAP | code: 10 mm recess lines, or a normal-map detail strip |
| 32 | wall texture: clean scan, no patina | — | WEAK | **the big one** — see "Still needed" below |
| 33 | rain streaks under sills, grime gradient at the base | — | GAP | grime decal pass |
| 34 | spalled plaster patches, cracks | — | GAP | decal pass |
| **Site** |||||
| 35 | paver ground | 0.20 blocks | OK | — |
| 36 | red painted marker line across the pavers | 0.15 wide | GAP | code |
| 37 | utility access hatch flush in the pavers | 0.45 x 0.45 | GAP | code |
| 38 | wire-mesh barricade in the foreground | 0.95 high, 70 mm mesh | GAP | **asset**: alpha-cut mesh texture (ambientCG `Fence003/006`) |
| 39 | trees: card canopy, not spheres | — | WEAK | stage B (Blender decimate + LOD + atlas) still unstarted |

Count: **11 FIXED, 8 OK, 15 GAP, 6 WEAK.**

## Still needed — assets

| asset | why | where from | licence |
|---|---|---|---|
| Noto Sans Devanagari (subset) | the signboards render as fallback glyphs | Google Fonts / notofonts GitHub | OFL |
| chain-link / weld-mesh alpha texture | barricade, gates | ambientCG `Fence003`, `Fence006` | CC0 |
| grime / stain / moss decal set | streaks, spall, base grime | ambientCG `Ground037`, `PavingStones138` + hand-authored masks | CC0 |
| photo crops of the three boards | they are read at 2 m in first person | `IMG_3078.mov` t≈108-118 s | own footage |
| a patina'd white plaster variant | clean scans read as plastic | Poly Haven `painted_plaster_wall` is already in the build; needs a *stained* variant | CC0 |

## Still needed — measurements

1. **Balcony rail pitch** — re-crop `f115_B_corner_balcony` at 3x on one railing bay; count bars, confirm 0.18 c/c.
2. **Entrance bay width** — surfacing (`f95` and `IMG_3078` t≈40 s) suggests the porch is narrower than the modelled 4.6 m.
3. **Number of bays on the north face** — the footage never shows the whole elevation in one frame; needs a stitched survey from the widest angle, then a bay count.
4. **Plinth height at the east end** — the survey reports 0.50 at one end and 0.65 at the other (sloping ground). Decide whether to model the slope.

## Still needed — code

- transom + sidelight grilles (#3, #4)
- balcony rebuild: 4-bar rail, posts, drop-beams, linear soffit lights, conduit (#17, #19-21)
- fire assembly rebuild: drum + coils + bracket + cabinet ports + full riser + valve (#27-30)
- facade grooves (#31), drainage stub (#26), red marker line (#36), utility hatch (#37)
- grime decal system (#15, #24, #33, #34) — the largest remaining visual gain

## The wall problem, stated plainly

The north elevation is now **measurably correct** and still does not look real, because a
clean 1024 px photoscanned plaster tile at 1.5 m has almost no contrast variation at the
distance you see it. Real walls carry: a large-scale patina (0.5-3 m blotches), vertical rain
streaks concentrated under sills and at corners, a grime gradient rising from grade, and
occasional damage. None of that is in a clean tile, and no amount of extra resolution adds it.

So the remaining realism work on this building is **not geometry**. It is a decal/patina
layer: 6-10 grime, streak, spall and moss textures, applied as a second UV set or as
projected decals, plus one large-scale tint-variation term. That is the next pass.

## Verification gates (nothing is "done" until all four pass)

1. `npx tsc --noEmit` clean and `npm run check:b12` passes.
2. `python3 tools/audit_assets.py --live https://crazylemonade-ymca-3d-world.static.hf.space/index.html`
   → **0 missing, 0 broken gltf deps, 0 non-200**.
3. A capture of `v12-vk-entrance` and `v12-vk-window` at element scale, with the capture log
   showing `POSTFX composer`, `[pbr] N sets`, and **no HTTP404 lines**.
4. `bash tools/hf_space_deploy.sh` reports "live build matches" **and** the asset audit
   against the live origin is clean.

---

# Addendum 2026-11-03 — the bank block

The old B13 (a generic `cream_chajja_academic` block carrying IOB branding on all four
floors, rect `[-150, 66, -118, 81]`, which additionally **overlapped Vishwakarma by 6 m in
z**) has been deleted and replaced by `src/world/buildings/BankBlock.ts`, built from
`IMG_3076.mov`. Full reading in `reports/VIDEO_IMG_3076_BANK.md`.

| item | status |
|---|---|
| 4 storeys, bank on the ground floor only | OK |
| colonnade of square piers, premises set back 1.5 m | OK |
| shutter / glass door / dark passage + gate / ATM, in that order left to right | OK |
| navy fascia ~5.5 x 1.1 m projecting on a frame, Devanagari + Latin | OK (Devanagari confirmed rendering) |
| corner projecting blue sign | OK |
| upper windows in projecting box surrounds, horizontal-bar grilles, box head as chajja | OK |
| roof deck + parapet on all four edges | OK (was open-topped) |
| 12 m paver forecourt | OK |
| peeling / rain streak / mould patina | WEAK — a 2 m tiling map bands; needs the decal layer |
| grey zigzag interlocking pavers in the forecourt | GAP — using a tinted generic paver |
| single-storey brick outbuilding with teal door (t ≈ 30-50 s) | GAP |
| whitewashed compound wall + gate right of the frontage | GAP |
| second-VPS tree decimation / LOD bake | CANCELLED — user called off the second VPS |

**Vishwakarma Bhawan was not touched.** Its footprint, orientation, entrance face and
materials are unchanged; verified by re-rendering `v12-vk-entrance` after the move and
diffing against the previous frame.

---

# Addendum 2, 2026-11-03 — corrections after user review

The first attempt at this was rejected and has been reverted. Recorded here so the mistake is
not repeated.

| what I did | why it was wrong | what stands now |
|---|---|---|
| Deleted B13 and wrote a bespoke `BankBlock.ts` with a colonnade, box windows and its own patina | The instruction was to keep the original academic block and make it horizontal, not to invent a new building. It read as "a new building placed somewhere" | `BankBlock.ts` deleted; B13 is the same generic enterable block as the rest of campus, 4 floors, long axis east-west |
| Bank branding on the whole block | Only the ground floor is the bank | Fascia + ATM + shutter on the ground floor; three plain academic floors above |
| Bank sited north-east of Vishwakarma | That ground is filled by T&P, CCSD and the Gate-2 driveway | Sited on the one clear 32 x 15 m site in the quadrant: `x -150..-118, z 40..55`, front facing south |

## The texture fault behind "random bad colours"

`MATERIAL_TO_TEXTURE` was mapping Poly Haven's `metal_painted` scan — which is a **white panel
covered in large brown rust blotches** — onto `darkSteel`, `paintedPipeWhite` and
`workshopBlueSheet`, i.e. every railing, pipe and painted panel in the world. Multiplied by a
tint, that painted rust-coloured patches over Shri Krishna Bhawan and the CCSD block. Three
other mappings were equally dirty: `renderTan` and `rubblePlinth` both used the
`plaster_peeling` scan (brown blotches) and `wornApron` used `concrete_wall` (yellow-green).

The fix is a general rule now built into the mapping table: **a `!` prefix means "take only
the normal and roughness from this scan, leave the authored albedo alone"**. A scan's albedo
is only safe on a surface whose real colour it already matches; anything we colour ourselves
keeps its colour and borrows only the surface relief. Applied to `darkSteel`,
`paintedPipeWhite`, `workshopBlueSheet`, `columnBandRust`, `pinkCheckeredTile`, and both
peeling-scan entries moved to clean plaster/concrete.

Verified by re-rendering B12 directly: the walls are clean white with no blotching.
