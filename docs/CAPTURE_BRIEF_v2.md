# CAPTURE BRIEF v2 — G1 + B09, per-subject pilot

_Written 2026-10-30. Supersedes the capture advice in `CAMPUS_CAPTURE_FIELD_GUIDE.md`
where the two disagree. That document is still correct on **permissions, safety, the
route and the measurement list** — this one replaces its **technical capture advice**._

---

## 0. What changed and why

An external review of commit `49919b6` was right about a fundamental thing, so it is
worth stating plainly before the instructions:

> **Video is evidence, not an asset generator.**

The old plan implied that filming the campus would feed an automated pipeline that
returns finished, playable buildings. That pipeline does not exist. What exists is a
camera solve and a sparse reconstruction, and everything after that is skilled manual
work. So this brief captures **evidence for two subjects properly** instead of
everything badly.

Three specific corrections from that review, all accepted:

| Old advice | Corrected |
|---|---|
| "Low morning sun is best" | **Bright overcast is best.** Low sun is *directional*, not *soft* — long hard shadows and blown white walls. Overcast gives even light and true colour, which is what we actually need for brick and paving |
| "8 stills + a walk-around video per building" | **8 documentation stills is a checklist, not a dataset.** A reconstruction needs **100–200 overlapping frames**. These are two separate jobs and are shot separately |
| "Use 1× and 4× freely" | **Split them.** 4× optical is excellent for *reference* stills and *bad inside a reconstruction sequence* — mixing lenses breaks one shared camera calibration. **One lens, one focal length, per sequence** |

Two more, both mine to own:

- **"HDR video destroys photogrammetry"** was overstated. Keeping everything SDR is a
  sensible *simplification* so tones map predictably — not a law of physics.
- **"Red kerbs"** was wrong. Re-checking
  `reference-images/02_exteriors_campus_blocks/05_main_internal_avenue_and_ground.jpg`:
  the **roadway kerbs are black-and-white painted blocks**, and the **red is a garden
  edging** along the planting beds by the brick wall. Two different elements. Do not
  invent red kerbs.

---

## 1. Scope: two subjects only

We are proving the workflow before scaling it. Capture these properly:

| Code | Subject | Why this one |
|---|---|---|
| **G1** | Golden Jubilee main gate (NH-44 side) | Outdoors, no permission needed, the 2021 video never showed it from outside, and the "exact replica" criterion already applies to it |
| **B09** | Central Library entrance + blue portal canopy | Richest material mix on campus — glass, painted steel, brick, stone paving — so it stress-tests the material pipeline |

Everything else on the visit: **documentation stills only**, at whatever pace is
comfortable. Do not attempt reconstruction sequences for the other 21 buildings. Those
stills feed placement and reference, not geometry.

**Rough time budget:** 90–120 min on G1, 90–120 min on B09, rest of the day free for
reference passes.

---

## 2. Camera setup — changes from v1

All of `IPHONE_17_PRO_MAX_SETUP.md` still applies **except** where overridden here.

| Setting | Value | Note |
|---|---|---|
| **HDR Video** | OFF | Predictable tone mapping. A simplification, not a rule |
| **Lock Camera** | **ON** | Still the single most important one |
| **Enhanced Stabilisation** | **OFF** | It stabilises by cropping and warping. Warped frames break a solve |
| **Action Mode** | OFF | Same |
| **Resolution** | 4K 30 fps | 30, not 60 |
| **Grid + Level** | ON | Verticals vertical — this is measurement-grade now |
| **Formats** | JPEG 24 MP | |
| **Photographic Style** | Standard / Neutral | Brick colour is load-bearing |

### 2.1 The one genuinely new rule

> **Within one reconstruction sequence, never change lens, never zoom, never let the
> phone switch camera.** Pick 1× (24 mm) or 4× (100 mm) *before* you start, and hold it
> for the whole sequence.

Telephoto reference stills are fine — just shoot them as a **separate set** that never
enters a solve.

---

## 3. Three separate kinds of capture

For each of G1 and B09, capture all three. They are not interchangeable.

### 3.1 A — Architecture reference (stills)

Purpose: proportions, rhythm, signage, detail. This is what I measure against.

The 8-shot checklist, unchanged in content:

| # | Shot | How |
|---|---|---|
| 1 | `WIDE` | ¾ view, 15–20 m, eye level, whole subject with margin |
| 2 | `FRONT` | Straight-on elevation, phone level, back up — **4× optical from far back beats 1× up close**, it flattens perspective so verticals stay vertical |
| 3 | `CORNER-L` | 45° left |
| 4 | `CORNER-R` | 45° right |
| 5 | `DETAIL-ENT` | Entrance, straight on, 3–5 m, fill the frame |
| 6 | `DETAIL-TOP` | Look up — eaves, parapet, white bands, roof edge. **G1's board and B09's canopy fascia both need this** |
| 7 | `GROUND` | Straight down at the paving, ~1 m up |
| 8 | `SIGN` | Name board straight on, fill the frame. **This is how we stop inventing signage** |

Take each twice. Storage is cheap.

### 3.2 B — Reconstruction sequence

Purpose: geometry. This is the part the old brief was missing.

**Volume: 100–200 sharp, overlapping frames per subject.**

| Requirement | Detail |
|---|---|
| **Motion** | **Move, don't pivot.** Turning on the spot gives a panorama; a solve needs parallax. Walk laterally between exposures |
| **Overlap** | 70–80% between consecutive frames |
| **Lens** | **Fixed**, chosen once. 1× for B09 (you need the width), 4× is acceptable for G1's board and piers from a distance — but then the *whole* sequence is 4× |
| **Exposure** | Lock it. Half-press Camera Control. Never let the camera hunt mid-sequence |
| **Focus** | Locked, on the subject |
| **Illumination** | Consistent. If the sun comes out mid-sequence, **stop, and start a new sequence** — mixed lighting is the most common solver failure |
| **Angle** | Vary it. High, low and mid-level passes. Flat facades need oblique views to pin depth |
| **People** | Wait for the frame to clear. A person walking through becomes floating geometry |
| **Your shadow** | Keep it out of frame |

**Practical method — the "three passes" routine, ~10 min per subject:**

1. **Pass 1, wide arc.** Walk a half-circle at 12–18 m, one frame per step, lens fixed.
2. **Pass 2, high and low.** Same arc, once holding the phone up (overhead) and once
   at knee level. This is what gives the solver depth on flat walls.
3. **Pass 3, detail arc.** Half the radius, closer, on the part that matters — G1's
   wicket gate and name board; B09's canopy and glazed wall.

If your phone offers burst/interval shooting, use it and walk steadily rather than
tapping — steadier spacing between viewpoints, fewer blurred frames.

### 3.3 C — Material reference (stills)

Purpose: real albedo under neutral light. Short job, high value.

For **each distinct material you can touch** at each subject: brick, mortar, plaster,
stone paving, the painted steel of G1's gate, B09's blue canopy, glazing, concrete,
the kerb paint. Fill the frame with **texture only** — no sky, no edge, flat-on, phone
parallel to the surface. ~1 m away, 3 shots each, slightly different angles.

> **Shoot materials under overcast or open shade.** Direct sun bakes a gradient across
> the surface that has to be removed later, and removing it is guesswork.

Note in the CSV anything you can identify: is the paint gloss or matt, is the paving
sealed, does the brick have a lime wash.

---

## 4. Scale — the correction that matters most

**An A4 sheet shot at the start of a *leg* does not scale a *reconstruction*.**

Scale only transfers if the known dimension is **inside the frames being solved**, or
is chained to something measured.

So:

1. **Within every reconstruction sequence (B above),** get one known dimension in the
   frame while you walk — the A4 sheet taped to a pier for G1, against the canopy
   column for B09. It must appear in **multiple frames of that same sequence**, not one.
2. **Additionally tape-measure and write down** (this list survives from v1):
   - **G1:** total gate opening width · main pier height · pier thickness · wicket leaf
     width & height · name board height above ground and its own width/height · road
     width at the gate
   - **B09:** entrance opening width · canopy depth, width and height above ground ·
     step count, riser, tread · door width & height · one storey floor-to-floor
3. **Photograph the notebook page.** That single photo is worth more than 100 images.

Where a tape isn't practical, use a person of known height standing against the thing —
1.7 m next to a door settles arguments permanently.

---

## 5. Splats — optional, and clearly scoped

A Gaussian splat captures **appearance, not structure**. It gives no collision, no
PBR material, no breakable walls and no honest relight. It is a beautiful dead object.

So: splat **only** if you have spare time after sections 3 and 4 are done.

If you do — **Scaniverse**, Gaussian Splat mode:
walk one slow complete orbit, one step per second, phone upright and level, subject
filling the frame, 60–120 s per orbit, two orbits (one at 10–15 m, one at 5 m), export
**SPZ**. Avoid people, your shadow, and moving fans.

**G1 and B09 are the only two worth splatting.** Use it as a high-detail visual layer
behind the modelled geometry, never as a substitute for it.

---

## 6. Naming and handoff

Unchanged from v1 — folder per code, folder name is enough, don't fight the camera app
over filenames:

```
G1/
  REF/      white card + scale shots
  ARCH/     8-shot checklist
  RECON/    the 100-200 overlapping frames, one sequence per light condition
  MAT/      material close-ups
  SPL/      optional SPZ
B09/
  ...same structure
```

Then fill `capture-manifest.csv` — one row per folder, plus a sentence on anything I
can't see: what was locked, what the guard said, which floor a thing was on.

**Transfer:** originals only. A ZIP file is fine — the problem was never the container,
it was lossy exports. **No Google Photos, no WhatsApp, no email** — those silently
rescale to ~1600 px and the measurement work dies.

**Fallback if you get nothing else done:** `G1/RECON/` + `G1/ARCH/` + the notebook page.
That alone is a complete pilot.

---

## 7. What this feeds, and what I do while you're out

| Capture | Becomes |
|---|---|
| `ARCH/` stills | Photo-matched geometry — proportions, pier and board dimensions |
| `RECON/` frames | Camera solve (COLMAP/GLOMAP on an 8-core Codespace), then sparse geometry |
| `MAT/` stills | Real material maps; replaces the tinted generics |
| Notebook page | Metric scale into `campus2026.ts` |
| `SPL/` (optional) | High-detail visual layer via Spark |

Meanwhile, on the code side, in this order:

1. ✅ N8AO boot crash fixed, API smoke test added (`f0a8cbd`)
2. ✅ `SceneOptimizer` now preserves `uv1` — the lightmap channel — and normalises it
   across each batch, so baked lighting will survive batching
3. Physical texture scale: one metres-per-texture convention across the test area
4. Real overcast HDRI + a tightened, camera-following shadow region over the test area
5. Baked indirect light for **G1 only**, judged side by side against real-time
6. Matched photo/render comparison, then profile on your hardware

---

## 8. Screenshot this

```
SCOPE      G1 + B09 only. Everything else = stills only, reference-grade
LIGHT      Bright overcast is GOLD. Avoid 10:30-15:30 sun
CAMERA     HDR off · Lock Camera ON · Enhanced Stab OFF · 4K 30 · Grid+Level ON
LENS       ONE lens per sequence. Never change mid-sequence. Move, don't pivot
REF        8-shot checklist per subject: WIDE FRONT CORNER-L CORNER-R
           DETAIL-ENT DETAIL-TOP GROUND SIGN  (4x optical from far back for FRONT)
RECON      100-200 frames per subject · 70-80% overlap · locked exposure
           3 passes: wide arc / high+low / detail arc. Wait for people to clear
MATERIAL   Fill the frame with texture. Overcast or open shade. 3 angles each
SCALE      Known dimension must be INSIDE the recon sequence. Plus the tape list,
           plus photograph the notebook page
SPLATS     Optional, G1 + B09 only, Scaniverse, SPZ
TRANSFER   Originals. ZIP ok. NO Google Photos / WhatsApp / email
FALLBACK   G1/RECON + G1/ARCH + notebook page = a complete pilot
```
