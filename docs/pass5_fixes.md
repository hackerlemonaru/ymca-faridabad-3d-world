# Part 1 — Pass 5 fixes (from your 5 screenshots)

Reload the live preview to see these. Everything below is committed and pushed to
`hackerlemonaru/ymca-faridabad-3d-world` (`8bc6601`).

## 1. "Random grass lines" — flat green bars (img 1–5)
**Cause:** every hedge was a single flat `BoxGeometry` painted with one solid green
colour (`hedgeLeaf`). At any distance that reads as a painted stripe, not a shrub.

**Fixed:**
- New procedural hedge material — a 256×256 leaf canvas (2,600 mottled leaf ellipses
  + 320 dark gaps) used as both colour map and bump map, cached and shared.
- New hedge geometry — noise-displaced, tapered, uneven top edge, so no hedge is a
  perfect rectangle any more.
- Planter hedges shrunk (0.62 m tall, 0.78 m deep) and moved outward so the brick
  planter and its white cap still read as brick + cap.

## 2. Pink/white flat panels lying across the road (img 1, 4)
**Cause:** ground-surface zones were drawn as rectangles with no idea where the
carriageways were, so a paving panel could land straight across a road.

**Fixed:** zones now live in `src/world/groundZones.ts`, and every zone is clipped
against the road corridors with `subtractRects()` before it is drawn. 15 raw
zone/road overlaps exist in the plan; all 15 are clipped at build time. `npm run audit`
now checks this as a permanent gate.

## 3. Black "statue" figure (img 3)
Deleted — the scrap-metal rifle-robot sculpture was never a real campus object. The
last mention of it (in the landmark table text) is gone too.

## 4. Girls' hostel — "completely wrong" (img 5)
It is now a **separate walled compound**, matching the satellite plan and the
walkthrough: own 2.4 m brick boundary wall with sandstone capping, its own G4 gate
(piers + white-capped brick, steel leaves, blue "GIRLS HOSTEL / ENTRY" board), bare
compacted-earth ground, an internal paver footpath, and the internal lane passing
*through* G4 and terminating inside the compound. It no longer opens onto the
perimeter road.

## 5. Trees
Canopies were low-poly spheres reading as pale faceted blobs, and trunks were
painted in red/white candy stripes from the ground to the crown. Now: denser canopy
spheres, deeper greens (the highlight that blew out to mint is reduced), and real
grey-brown bark with only a short lime-washed band at the base — the way campus
trunks are actually painted.

## 6. HUD
The Part 2 hotbar was on screen with nine named weapons that do not exist yet, and
the "Rigged Hands + 9 Weapons in Part 2" badge was overlapping it. Both removed, dead
digit-key handling deleted. A single unobtrusive status pill sits bottom-centre,
clear of the minimap.

## 7. Repo is now independent
`game-assets/` (46 MB, 197 files), `map-data/` (5 MB) and `reference-images/` (5.3 MB)
are committed inside the repo and `vite.config.ts` resolves them repo-first. A fresh
clone runs with `npm install --legacy-peer-deps && npm run dev`. A `.gitattributes`
marks binaries so git stops trying to diff them.

---

## Still to do in Part 1
- Gate 1 door as an exact replica of the reference photo.
- Per-zone texture variety — distinct real surfaces rather than one lawn material.
- Verify the hostel compound and its road connection against the walkthrough once
  you have looked at it in the browser.
