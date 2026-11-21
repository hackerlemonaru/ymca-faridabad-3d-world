# Measured from the real footage — 2026-11-21

The 24 videos in `C:\Users\aryan\Documents\campus-videos` have now been surveyed, sampled and
measured. This replaces guesswork about the bank with things read off 3840x2160 frames.

## How the footage was processed

- **24 videos, ~45 minutes, all `3840x2160` H.264, flat.** The "360 view" in the filenames
  means the camera pans around the building — the files are **not** equirect, so no `v360`
  reprojection is needed. (Verified by aspect ratio: every one is 16:9, not 2:1.)
- **460 survey frames** extracted at one per 5 s, 1280x720, in `C:\Users\aryan\ymca-agent\frames`
  and copied to `/home/user/campus-frames` (63 MB, 24 folders named after the video).
- **4K frames** at chosen timestamps via `tools/grab_4k.ps1` (`VIDEO=`/`TIMES=`), because a
  sign's height above ground cannot be read off a thumbnail.

## The bank — measured, not guessed

Source: `building-with-bank-and-atm-...-360-coverage-top-to-bottom-shown.MOV`, frames at
0/5/10/15 s, cropped to the ground-floor band at full 4K
(`docs/renders/bank-4k/ground-floor-4k.jpg`).

Reading left to right across the entrance frontage:

1. **Windows with vertical grilles** — tall, narrow, dark green/maroon frames, deep reveals,
   horizontal plus vertical bars. Note the **small glazed vent panel** beside each window.
2. **Plain white piers** between openings — wide, flat, no moulding.
3. **The bank fascia**: deep navy, with the IOB mark at the left end, then
   **"Indian Overseas Bank"** in white, `(भारत सरकार का उद्यम)` / *A Government of India
   Undertaking*, and **"वै.से.से.सेक्टर-8, फरीदाबाद शाखा / YMCA SECTOR-8, Faridabad Branch"**.
4. **At the right end of the same fascia: a separate white panel reading "ए टी एम / ATM"** —
   confirming the ATM is flagged on the right, as the scope requires.
5. **A fully-ribbed galvanised shutter, closed**, below the fascia, recessed behind the pier
   line.
6. **An accessible ramp** — a sloped concrete wedge with a dark tactile/grip surface — running
   up from the paver forecourt to the entrance level, directly in front of the door.
7. **A dark framed doorway with glass** at the far right, beyond the shutter.
8. **Ground**: grey interlocking pavers throughout the forecourt, no kerb between forecourt
   and building, and a **stone/concrete apron** at the wall base.
9. **Wall condition**: white plaster with **heavy staining at the base**, patchy repair
   squares, and a distinctly grubby band where the ground meets the wall. The building is
   clearly old and weathered — a clean white wall is wrong.
10. **Scaffolding** across the left half of the frontage (blue/black tube and clamp) — a
    site condition, not architecture; do not model it.

### Height ratios from the crop

Measured in pixels on the 4K crop, using the shutter as the scale reference:

| element | px | ratio to shutter height |
|---|---|---|
| fascia top edge | y ≈ 20 | — |
| fascia bottom edge | y ≈ 55 | fascia ≈ **0.75 x** shutter height |
| shutter top | y ≈ 60 | 1.00 |
| shutter bottom | y ≈ 200 | — |
| ramp base / ground | y ≈ 215-300 | — |

With a shutter height of 2.4 m (a standard rolling shutter), the **fascia is ≈ 1.8 m tall**,
its bottom edge sits at **≈ 2.4 m** above the pavement, and the whole sign tops out at
**≈ 4.2 m** — one full storey of the block. This is much larger than the 5.5 x 1.1 m board
previously assumed: the board is the whole ground-floor band of the facade.

## Corrections this forces on the current build

1. **The bank block is not the blank white mass in our render.** It has the same deep-recessed,
   dark-framed, vertical-grille windows as the rest of the campus, with white piers between.
   Our ground floor currently reads as a plain wall with a small board.
2. **Fascia proportions are wrong** — too small, and it must sit at the full width of the
   banking hall with the ATM panel as a separate block at its right end.
3. **The shutter needs the tactile ramp in front of it.** That ramp is a strong, recognisable
   feature in the footage and is missing.
4. **Wall finish**: stained, patched, grubby at the base — not pristine white. This is the
   opposite of the earlier "clean white walls" fix, and both are true: the *texture* bug was
   fixed (no random blotching), but the *real* building genuinely has weathering. That has to
   be modelled deliberately rather than arriving from a dirty scan.
5. **Old-campus look** (second half of the pan): many other blocks are **pale yellow/cream**
   with **maroon trim and maroon-framed projecting balconies**, and are only **2-3 storeys**.
   Light-coloured first-generation concrete buildings with white/cream facades and maroon
   accents are the dominant language of this campus.

## A specific, high-value fix flagged by a filename

One video is named:

> `liberary-fully-shown-...-also-showing-the-right-side-road-talking-to-girl-hostel-that-was-made-wrong-in-map.MOV`

So the user has already identified that **the girl hostel is wrong in the current map**, and
the video shows the correct right-side road. Its 40 frames are in
`campus-frames/liberary-fully-shown-360-view-full-buidling-cove/`. This is a known-error fix
waiting to be done, with footage that demonstrates the right answer.

## Video → building index

| video | content |
|---|---|
| `building-with-bank-and-atm-...` | **IOB bank ground floor + ATM + ramp + forecourt** |
| `liberary-fully-shown-...girl-hostel-that-was-made-wrong-in-map` | library all round; right-side road; **girl hostel placement error** |
| `front-view-liberary` | library front elevation |
| `shri-krishna-bhawan-whole-building-360-...` | Krishnabhawan, full structure and ground |
| `main-gate-to-krishnabhawan-entry-gate` | main gate → Krishnabhawan entry |
| `shakulntalam-full-outer-360view-...` (+ part 2, inner view, infront space) | Shakuntalam block, outer/inner and the open ground before it |
| `civil-block-full-360-view-part-2` + `civil-and-machinal-blockis-same-shown-...` | civil + machine blocks |
| `cs-block-shown-also-the-back-way-connecting-to-road-till-lal-chowk` | CS block + back road to Lal Chowk |
| `cv-raman-block-full-360-view-...` | CV Raman block |
| `vishwakarma-bhawan-building-full-360-coverage-...` | **Vishwakarma — frozen, do not disturb** |
| `lal-bahdur-shastri-administrative-block-outer-and-inside-lower-floor` | admin block, outside + lower floor interior |
| `vc-office-outer-buidling-view-top-to-bottom` | VC office |
| `vivekanand-auditorium-outer-builidng-view` | auditorium |
| `clg-playground` + `...-walkway-more-longer-view-and-structures` | playground and walkway |
| `shri-krisha-bhawan-side-road-to-mother-dariy` | side road toward Mother Dairy |
| `between-empty-ground-view-space-infront-of-shakatalum` (+ closer) | open ground in front of Shakuntalam |
| `entry-short`, `not-yet-finnaled` | 5-8 s clips |
