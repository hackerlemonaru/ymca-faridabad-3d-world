# IMG_3076.mov — the bank walk (IOB / B13)

Everything below is measured off the footage itself. Raw vision-model answers are kept
verbatim in `reports/vision/`; this file is the considered reading.

## The clip

| | |
|---|---|
| file | `/root/video/IMG_3076.mov` on the VPS (not committed — 215 MB) |
| format | 3840 x 2160, equirectangular 360, 85.44 s |
| what it is | a hand-held 360 walk that **starts in the IOB bank forecourt**, beside Shri Krishna Bhawan (B12), and **turns round the building's left side** |
| extraction | `ffmpeg -ss $t -i /root/video/IMG_3076.mov -frames:v 1 out.png` for full frames, and `-vf "v360=e:flat:h_fov=90:v_fov=90:yaw=$Y:pitch=$P:w=1600:h=1600"` for directed views |
| pitfall found | in this ffmpeg build **negative pitch looks down** and `yaw` alone often stays at the ground; the reliable way to read an elevation out of this clip is to take the full equirect frame and crop the upper band, which is what `reports/vision/` was built from |

## Timeline

| t | what the camera does |
|---|---|
| 0–20 s | stands in the open **concrete-slab apron** between B12's frontage and the bank; broad cracked slabs, trees along the far edge, a white car parked |
| 20–50 s | turns right along the apron; single-storey brick outbuilding with a **teal steel door** on the right |
| 50–62 s | the outbuilding passes on the right; a **blue kiosk** appears ahead |
| 62–72 s | **paver court** takes over from concrete; the bank block comes into frame on the left |
| 72–85 s | walks toward the bank, ending close to its frontage, with the road and the black-and-white kerb off to its right |

## The bank block — what it actually is

**Four storeys. The bank is the GROUND FLOOR ONLY.** The three floors above are ordinary
academic offices with the same wall and the same windows and no bank branding whatsoever.
This is the single biggest correction: the previous B13 put "Indian Overseas Bank" on a whole
academic block and the user's verdict on it was "totally wrong".

| element | reading |
|---|---|
| footprint | long axis **east–west** (horizontal in plan), front elevation facing the approach from B12 |
| storeys | 4; ground floor taller than the rest (~3.9 m vs ~3.3 m) |
| ground floor | a **colonnade of square white piers** carrying the first floor, with the premises set back behind them, so the shopfront sits in shade |
| opening order, left to right | steel **rolling shutter** → **glass bank door** → dark recessed **passage with a dark metal gate** → **ATM**, to the RIGHT of the entrance |
| fascia | long **navy blue** board, ~5.5 x 1.1 m, bottom edge ~2.5 m up, spanning roughly two bays, projecting off the wall on a frame. Devanagari "इण्डियन ओवरसीज़ बैंक" on the top line, "Indian Overseas Bank" under it, branch line beneath, IOB mark at the left, "ए टी एम / ATM" block at the right |
| corner sign | small projecting square blue board on a bracket past the last pier |
| upper windows | set in **projecting plaster box surrounds** ~0.30 m wide, ~0.18 m proud, window recessed ~0.25 m behind the box face, **horizontal-bar** grille, the box head acting as the chajja. 8 bays on the long facade; this rhythm is the elevation |
| wall | painted plaster, light grey-white `#d9dbdc` |
| condition | severe and must be modelled — large sheets of paint gone exposing grey render, long vertical rain streaks, black mould at the base, stained plinth |
| right of the frontage | past the corner pier the ground is open paver up to a **black-and-white kerbed road**, with a whitewashed compound wall and gate beyond |
| left of the frontage | more of the same block, then trees |

## What this corrected in the model — and what I got wrong doing it

**First attempt (rejected).** I deleted the existing B13 and wrote a bespoke
`BankBlock.ts` with its own colonnade, box windows and patina, and dropped it onto the
campus. The user's verdict: *"you placed a new building somewhere … you spoiled it all."*
That was the right call on their part. The request was **keep the original academic block,
make it horizontal, and put the bank on its ground floor** — not invent a second, differently
styled block. `BankBlock.ts` is deleted.

**What stands now:**

1. B13 is the **same generic enterable academic block** every other block on campus uses —
   same cream finish, same brown window surrounds and chajjas, 4 floors.
2. Its long axis is **east-west** (horizontal in plan), front facing south down the approach
   road from Shri Krishna Bhawan.
3. The bank is the **ground floor only**: projecting navy fascia with Devanagari over Latin,
   the ATM and its machine **to the right of the door**, a rolling shutter to the left, and
   nothing but plain academic windows on the three floors above.
4. **Site.** A 32 x 15 m rectangle cannot sit immediately north of Vishwakarma: the T&P block
   (z 91..102), the CCSD block (z 88..101) and the Gate-2 driveway (z 81.6..87.4) occupy all
   of that ground, and Vishwakarma itself ends at z = 72. A clearance search over the whole
   SW quadrant returns exactly one clear 32 x 15 site within 40 m of Vishwakarma — the apron
   south of it. The bank is there: `x -150..-118, z 40..55`.
5. The old B13 rect `[-150, 66, -118, 81]` **overlapped Vishwakarma Bhawan by 6 m in z**.
   Vishwakarma's own footprint is untouched.
6. The west perimeter road moved 14 m west in total (`-172.5..-158.5` → `-186.5..-172.5`) —
   the "road on the right of the bank" the user asked to push aside. Both blocks now keep a
   22.5 m setback instead of 8.5 m.
7. A new **`bank_approach`** carriageway runs along the bank's front elevation, with
   black-and-white kerbs, which is what IMG_3076 shows between the paver court and the frontage.

## Still open on this building

- The forecourt surface in the footage is **grey interlocking pavers in a zigzag pattern**;
  the model uses `paver_block` tinted — needs a dedicated zigzag paver texture.
- The single-storey **brick outbuilding with the teal door** (t ≈ 30–50 s) is not modelled.
- The whitewashed compound wall + gate on the right of the frontage is not modelled.
- Long rain streaks and sheet-scale peeling need the decal layer; a 2 m tiling map bands.
