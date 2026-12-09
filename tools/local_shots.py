#!/usr/bin/env python3
"""Screenshot the running dev server from inside this sandbox.

No GPU here, so WebGL runs on SwiftShader: slow, but a still does not care about frame
rate. Capture works by rendering explicitly and reading the drawing buffer back with
gl.readPixels — page.screenshot() is unreliable on software GL.

Usage:  python3 tools/local_shots.py [--url http://127.0.0.1:5173] [--only NAME]
"""
import base64
import json
import os
import sys
import time

from playwright.sync_api import sync_playwright

import os
# ?dpr=2 draws the capture at the resolution a retina client actually uses, so a render
# reviewed offline is the same picture that ships.
URL = os.environ.get("SHOT_URL", "http://127.0.0.1:5173/?capture=1&dpr=2")
URL = URL + os.environ.get("SHOT_QUERY", "")
OUT = "media/renders"
# CHECKPOINT MODE. The full pass takes ~10 min on the runner because SwiftShader is
# rasterising ~4 M triangles with post-processing at 900x520 for 14 frames. When the
# question is only "is the layout right", that is 8 wasted minutes: FAST=1 halves the
# resolution and keeps only one representative frame per elevation.
FAST = os.environ.get("FAST") == "1"
FAST_KEEP = ("entrance", "stair-wide", "balconies", "rear-3q", "sidewalk", "ramp-deck", "west-road", "garden")

SHOTS = [
    # B12 v12 — FOOTPRINT 20 x 38 m (x -149..-129, z -3..35), entrance NORTH (z = -3),
    # stair on the WEST face (x = -149, projecting to x = -154.6), balconies EAST.
    {"name": "v12-entrance", "pos": [-139, 3.2, -22.0], "look": [-139, 3.4, -3]},
    {"name": "v12-entrance-3q", "pos": [-154, 4.0, -19.0], "look": [-137, 4.0, -2]},
    # the two arc ramps, seen from the steps looking along them — the "gap" shot
    {"name": "v12-ramps", "pos": [-139, 3.0, -13.5], "look": [-139, 0.6, -4.0]},
    {"name": "v12-ramps-side", "pos": [-128, 4.5, -12.0], "look": [-140, 1.2, -6.5]},
    # the stair from out on the ground, i.e. the angle of image-4
    {"name": "v12-stair-wide", "pos": [-171, 3.0, 42.0], "look": [-149, 10.5, 14]},
    {"name": "v12-stair-low", "pos": [-167, 1.7, 33.0], "look": [-149.5, 11.5, 17]},
    {"name": "v12-stair-top", "pos": [-165, 13.0, 34.0], "look": [-149, 12.0, 17]},
    {"name": "v12-stair-close", "pos": [-164, 2.6, 22.0], "look": [-149.5, 9.0, 14]},
    {"name": "v12-stair-front", "pos": [-159, 1.7, 26.0], "look": [-149.5, 11.0, 15]},
    {"name": "v12-balconies", "pos": [-141, 7.0, 56.0], "look": [-140, 10.0, 35]},
    {"name": "v12-overview", "pos": [-104, 30.0, -22.0], "look": [-140, 8.0, 16]},
    # the 0:56-1:35 side walk: red pavers, brick planter, posters, utility box
    {"name": "v12-sidewalk", "pos": [-116, 1.75, 4.0], "look": [-131, 2.2, 22]},
    {"name": "v12-ramp-deck", "pos": [-134, 2.2, -12.0], "look": [-141, 0.7, -4.5]},
    # the image-16 view: standing ON the west perimeter road at x=-161, z=+6 — the exact
    # spot the user photographed. One shot each way down the road.
    # the east garden precinct (image-17): brick planter wall, raised lawn, card-canopy trees
    # the garden, from the camera position of the 360 walk at t=50 s: standing on the
    # brick walk with the raised lawn on the left and the block on the right
    # matched to the 360 walk at t=26 s: standing on the open plaza at the block's
    # north-east corner, looking down the flank, bed a good distance ahead
    # t=26 s standing point: on the footpath at the block's north end, looking down the
    # flank with the bed/road/boundary on the near-left and the block on the right
    # FLICKER TEST: two frames 20 mm apart. Any pixel that changes between them is a
    # depth-fighting artefact, not parallax at that distance.
    {"name": "v12-flicker-a", "pos": [-131, 1.8, 83], "look": [-145, 7, 72]},
    {"name": "v12-flicker-b", "pos": [-131.02, 1.8, 83], "look": [-145.02, 7, 72]},
    # THE GARDEN PRECINCT LOOKING BACK AT THE RED BLOCK'S LONG WALL — this is the
    # composition of the user's image-1, which showed a hard-edged grey patch on the lawn
    # and a dark blot under a window. Framed to answer "is that shade real geometry?".
    {"name": "u1-lawn-shade", "pos": [-88, 4.2, 52], "look": [-60, 6.0, 90], "fov": 72},
    {"name": "u1-lawn-high", "pos": [-84, 15.0, 44], "look": [-58, 4.0, 92], "fov": 72},
    {"name": "u1-wall-close", "pos": [-72, 3.0, 86], "look": [-52, 3.4, 84], "fov": 60},
    # THE USER'S OWN STANDING POINT from image-1: the HUD read X -90, Z 2.1, Elev +17.9,
    # afternoon. Four headings, because the HUD does not record which way they faced.
    {"name": "u1-hud-n", "pos": [-90, 17.9, 2.1], "look": [-90, 15.0, -18], "fov": 78},
    {"name": "u1-hud-e", "pos": [-90, 17.9, 2.1], "look": [-70, 15.0, 2.1], "fov": 78},
    {"name": "u1-hud-s", "pos": [-90, 17.9, 2.1], "look": [-90, 15.0, 22], "fov": 78},
    {"name": "u1-hud-w", "pos": [-90, 17.9, 2.1], "look": [-110, 15.0, 2.1], "fov": 78},
    # THE USER'S NEW REPORT: X -113, Z -25, Elev 27.4, afternoon, looking down at the block
    # corner and the concrete apron, where soft grey blotches sit on the paving.
    {"name": "dust-n", "pos": [-113, 27.4, -25], "look": [-100, 0.0, -60], "fov": 80, "tod": "afternoon"},
    {"name": "dust-e", "pos": [-113, 27.4, -25], "look": [-70, 0.0, -25], "fov": 80, "tod": "afternoon"},
    {"name": "dust-s", "pos": [-113, 27.4, -25], "look": [-113, 0.0, 20], "fov": 80, "tod": "afternoon"},
    {"name": "dust-w", "pos": [-113, 27.4, -25], "look": [-150, 0.0, -25], "fov": 80, "tod": "afternoon"},
    # THE ROOF ARTEFACT (image-7): the user's viewpoint X -117, Z -24, Elev 32.7, looking down
    # at the tan block's roof where a grid of hard-edged pale rectangles appears.
    {"name": "roof7", "pos": [-117, 32.7, -24], "look": [-84, 14, -20], "fov": 80, "tod": "afternoon"},
    {"name": "roof7-close", "pos": [-104, 30, -30], "look": [-92, 19, -22], "fov": 45, "tod": "afternoon"},
    {"name": "roof7-zoom", "pos": [-108, 30, -33], "look": [-96, 23, -24], "fov": 38, "tod": "afternoon"},
    # HEADING SWEEP from the image-7 eye point, to locate that roof.
    {"name": "sweep0", "pos": [-117, 32.7, -24], "look": [-117.0, 20.0, -58.0], "fov": 80, "tod": "afternoon"},
    {"name": "sweep1", "pos": [-117, 32.7, -24], "look": [-93.0, 20.0, -48.0], "fov": 80, "tod": "afternoon"},
    {"name": "sweep2", "pos": [-117, 32.7, -24], "look": [-83.0, 20.0, -24.0], "fov": 80, "tod": "afternoon"},
    {"name": "sweep3", "pos": [-117, 32.7, -24], "look": [-93.0, 20.0, 0.0], "fov": 80, "tod": "afternoon"},
    {"name": "sweep4", "pos": [-117, 32.7, -24], "look": [-117.0, 20.0, 10.0], "fov": 80, "tod": "afternoon"},
    {"name": "sweep5", "pos": [-117, 32.7, -24], "look": [-141.0, 20.0, 0.0], "fov": 80, "tod": "afternoon"},
    {"name": "sweep6", "pos": [-117, 32.7, -24], "look": [-151.0, 20.0, -24.0], "fov": 80, "tod": "afternoon"},
    {"name": "sweep7", "pos": [-117, 32.7, -24], "look": [-141.0, 20.0, -48.0], "fov": 80, "tod": "afternoon"},
    # CLOSE-UPS. At 900x520 across a 32 m block a window is 2-3 px, which is why six
    # passes of "fixing" it produced nothing. These frame ONE element at 4-8 m.
    {"name": "v12-vk-window", "pos": [-140, 2.9, 76.5], "look": [-140, 2.9, 72]},
    {"name": "v12-vk-entrance", "pos": [-136, 2.2, 79.5], "look": [-136, 2.2, 72]},
    {"name": "v12-vk-steps", "pos": [-136, 1.35, 78.4], "look": [-136, 0.55, 72], "fov": 55},
    {"name": "v12-vk-plinth", "pos": [-143.5, 0.85, 76.2], "look": [-148, 0.75, 72.2], "fov": 60},
    {"name": "v12-garden-plaza", "pos": [-122.0, 1.65, 0.5], "look": [-124.0, 1.70, 24.0]},
    # Vishwakarma Bhawan from the road in front - the IMG_3078 standing point
    {"name": "v12-vishwakarma", "pos": [-131, 1.8, 83], "look": [-145, 7, 72]},
    {"name": "v12-vishwakarma-end", "pos": [-134, 1.7, 84], "look": [-136, 9.5, 72]},
    # ---- IOB BANK (B13), ground floor only. Block is x -150..-118, z 40..55, front faces
    # SOUTH at z = 40, with the approach road at z 30.5..37.5.
    # B13 bank: rect [-150,40,-118,55], so the bank frontage is the SOUTH face at z = 40,
    # running x -150..-118, centred x = -134. B12 fills x -150..-130, z -10..24, so the
    # camera has to sit south of z = 40 and close to the centre line, or it ends up looking
    # along the wall rather than at it (which is exactly what the first v43 shot did).
    {"name": "v13-bank-front", "pos": [-134, 4.2, 22], "look": [-134, 4.6, 40], "fov": 62},
    {"name": "v13-bank-sign", "pos": [-134, 3.4, 29.5], "look": [-134, 3.5, 40], "fov": 46},
    {"name": "v13-bank-ground", "pos": [-132, 1.8, 30.0], "look": [-133, 2.2, 40], "fov": 60},
    {"name": "v13-bank-3q", "pos": [-152, 9.0, 20], "look": [-132, 6.0, 42], "fov": 55},
    {"name": "v13-bank-right", "pos": [-116, 3.0, 28], "look": [-126, 4.4, 40], "fov": 58},
    {"name": "v13-bank-plan", "pos": [-134, 34.0, 18.0], "look": [-134, 0.0, 46], "fov": 60},
    # close on the ATM end and the shutter/ramp end, so each measured element is legible
    {"name": "v13-bank-atm", "pos": [-121.5, 2.6, 33.5], "look": [-121.5, 3.0, 40], "fov": 42},
    {"name": "v13-bank-shutter", "pos": [-140, 2.4, 34.0], "look": [-140, 2.0, 40], "fov": 42},
    # the two buildings the user flagged for bad texture: B12 (Shri Krishna) and the block
    # at -66,36, plus the grass, so the fix is verifiable in one frame each.
    {"name": "v12-b12-texture", "pos": [-170, 4.0, 20], "look": [-140, 9.0, 12]},
    {"name": "v12-ccsd-texture", "pos": [-66, 4.0, 18], "look": [-66, 6.0, 34]},
  {"name": "v12-garden", "pos": [-125.2, 1.62, 7.0], "look": [-113.0, 1.25, 11.0]},
    # across the section: modelling the same cross-section the 26 s frame shows
    {"name": "v12-garden-x", "pos": [-124.6, 1.68, 2.0], "look": [-118.0, 1.45, 30.0]},
    # plan view of the rebuilt section — building, footpath, bed, road, boundary
    {"name": "v12-garden-plan", "pos": [-114.0, 26.0, -26.0], "look": [-119.0, 0.0, 8.0]},
    {"name": "v12-garden-2", "pos": [-112, 3.0, 40.0], "look": [-113, 2.6, 6]},
    {"name": "v12-west-road-n", "pos": [-161, 2.3, 6.0], "look": [-162, 2.0, -24]},
    {"name": "v12-west-road-s", "pos": [-161, 2.3, 6.0], "look": [-160, 2.2, 44]},
    {"name": "v12-rear-3q", "pos": [-118, 6.0, 62.0], "look": [-140, 9.0, 35]},
    {"name": "v12-overview-west", "pos": [-176, 26.0, -14.0], "look": [-145, 9.0, 14]},
    # ---- MAP-LEVEL SHOTS. Everything above judges one block. These judge the campus as a
    # whole: massing, colour, planting density, road layout. Nothing else reveals "the map
    # is white boxes" or "the layout does not match the footage".
    {"name": "map-sw", "pos": [-300, 150, -230], "look": [0, 0, 25], "fov": 55},
    {"name": "map-ne", "pos": [250, 140, 200], "look": [-10, 0, 0], "fov": 55},
    {"name": "map-south", "pos": [0, 95, -260], "look": [0, 8, 20], "fov": 60},
    {"name": "map-core", "pos": [-60, 70, -110], "look": [10, 4, 20], "fov": 60},
    # THE HUD POSITION FROM THE USER'S SCREENSHOT: X -78, Z 46, elev 36.8, free-fly.
    # Rendered in eight directions so the frame can be matched to what they were looking at
    # before anything is deleted. Guessing which block they meant is exactly the failure
    # mode this project keeps paying for.
    {"name": "hud-N", "pos": [-78, 36.8, 46], "look": [-78, 11, 0], "fov": 62},
    {"name": "hud-NE", "pos": [-78, 36.8, 46], "look": [-14, 11, 14], "fov": 62},
    {"name": "hud-E", "pos": [-78, 36.8, 46], "look": [-20, 11, 46], "fov": 62},
    {"name": "hud-SE", "pos": [-78, 36.8, 46], "look": [-14, 11, 86], "fov": 62},
    {"name": "hud-S", "pos": [-78, 36.8, 46], "look": [-78, 11, 100], "fov": 62},
    {"name": "hud-SW", "pos": [-78, 36.8, 46], "look": [-142, 11, 86], "fov": 62},
    {"name": "hud-W", "pos": [-78, 36.8, 46], "look": [-146, 11, 46], "fov": 62},
    {"name": "hud-NW", "pos": [-78, 36.8, 46], "look": [-142, 11, 6], "fov": 62},
    # THE USER'S EXACT FRAME. Their screenshot is from (-78, 36.8, 46) looking down the
    # compound between Shri Krishna Bhawan (left) and Vishwakarma Bhawan (right), which is
    # the axis toward (-140, 20, 90). Used to verify the Mother Dairy / green ball deletion.
    {"name": "hud-user", "pos": [-78, 36.8, 46], "look": [-140, 18, 92], "fov": 62},
    # the compound ground itself, close, to check what the bright streaks are
    {"name": "compound-ground", "pos": [-100, 8, 44], "look": [-135, 0, 78], "fov": 62},
    # ---- VISHWAKARMA BHAWAN, four elevations + entrance + plinth + balcony, to judge the
    # 360 footage against it. Block is x -150..-118, z 57..72, 4 floors + 0.62 m plinth.
    # --- the widened west edge (2026-11-21): the user marked this gap twice.
    {"name": "west-gap", "pos": [-186, 6.5, 26], "look": [-150, 8, 50], "fov": 66},
    {"name": "westedge-air", "pos": [-196, 62, -6], "look": [-136, 4, 60], "fov": 62},
    {"name": "b12-vk-gap", "pos": [-186, 16, 24], "look": [-134, 6, 52], "fov": 64},
    # --- mechanical + civil block and its court (2026-11-21 rebuild)
    {"name": "mc-court", "pos": [-24, 2.0, 68], "look": [-44, 9, 84], "fov": 72},
    {"name": "mc-court-wide", "pos": [-22, 3.4, 66], "look": [-44, 10, 86], "fov": 80},
    {"name": "mc-front", "pos": [-24, 3.0, 70], "look": [-50, 10, 84], "fov": 70},
    {"name": "mc-stair", "pos": [-37, 2.0, 68], "look": [-44, 5.0, 84], "fov": 62},
    {"name": "mc-entrance", "pos": [-44, 4.6, 76.5], "look": [-44, 5.4, 84], "fov": 58},
    {"name": "mc-main-entrance", "pos": [-39.6, 2.4, 73], "look": [-39.6, 4.0, 84], "fov": 64},
    {"name": "mc-entrance-side", "pos": [-37.5, 3.4, 77.5], "look": [-44, 4.6, 84], "fov": 56},
    {"name": "mc-stair-top", "pos": [-41.0, 4.45, 77.4], "look": [-44.0, 6.6, 84], "fov": 66},
    {"name": "mc-inner-stair", "pos": [-42.0, 2.6, 76.0], "look": [-44.1, 8.0, 87], "fov": 68},
    {"name": "mc-roof", "pos": [-34, 40, 62], "look": [-44.0, 16, 92], "fov": 46},
    {"name": "mc-stair-up", "pos": [-31, 3.0, 73], "look": [-44.1, 7.4, 84], "fov": 40},
    # image-12: the left (west) flank seen from the forecourt, looking along the wall and up.
    # This is the exact framing of the photograph the user pointed at.
    # THE USER'S OWN VIEWPOINT: free-fly at X -96, Z 18, elev 17.9, afternoon. This is the
    # frame the "graphics got worse" complaint was illustrated with, so it is the frame the
    # fix has to be judged on.
    # The aerial the user photographed from the live build (X -44, Z 44, elev 22.3) — four
    # headings, so the exact frame can be found without guessing.
    {"name": "user-view2-n", "pos": [-44, 22.3, 44], "look": [-44, 4, 100], "fov": 68, "tod": "afternoon"},
    {"name": "user-view2-s", "pos": [-44, 22.3, 44], "look": [-44, 4, -12], "fov": 68, "tod": "afternoon"},
    {"name": "user-view2-e", "pos": [-44, 22.3, 44], "look": [12, 4, 44], "fov": 68, "tod": "afternoon"},
    {"name": "user-view2-w", "pos": [-44, 22.3, 44], "look": [-100, 4, 44], "fov": 68, "tod": "afternoon"},
    # SHADOW CONTACT CHECK. Ground level and low aerial over the lawn under the tree row:
    # if a shadow is detached from its caster (peter-panning) it is obvious here, at 1:1.
    # FULL SCAN: the user's exact viewpoint (X -84, Z 30, elev 19) in four headings, plus
    # two high overviews of the same quarter, so a "dark patch" can be located, then probed.
    # WHO IS CASTING THAT BLOB? Straight down from 60 m over the lawn between the red block
    # and the perimeter, wide enough that every tree and its shade are in the same frame.
    {"name": "shade-top", "pos": [-82, 62, 36], "look": [-82, 0, 30], "fov": 62, "tod": "afternoon"},
    {"name": "shade-oblique", "pos": [-52, 16, 62], "look": [-86, 0, 26], "fov": 62, "tod": "afternoon"},
    # THE USER'S LATEST POSITION: X -119, Z -13, elev 23.7, afternoon. Their frame has a tan
    # block filling the right half with hard window-surround shadows on the wall; these four
    # headings are how that exact wall gets identified instead of guessed at.
    # ---- NIGHT. The user asked for a beautiful night sky and every building glowing
    # equally, with no spotlight-looking fittings. These are the frames that judge it.
    {"name": "night-aerial", "pos": [-90, 60, 70], "look": [-90, 6, -10], "fov": 72, "tod": "night"},
    {"name": "night-street", "pos": [-119, 4, -13], "look": [-140, 10, 40], "fov": 70, "tod": "night"},
    {"name": "night-sky", "pos": [-90, 20, 20], "look": [-90, 70, 60], "fov": 80, "tod": "night"},
    # THE NIGHT ROUND from ground level: the avenue, the block wall seen straight on (which is
    # where the street shot was wrecked by a banana leaf), the lit windows close up, and the
    # road wash from standing height.
    {"name": "night-avenue", "pos": [-100, 2.0, 96], "look": [-40, 6.0, 60], "fov": 74, "tod": "night"},
    {"name": "night-lawn", "pos": [-88, 2.0, 52], "look": [-60, 9.0, 90], "fov": 72, "tod": "night"},
    {"name": "night-window", "pos": [-140, 3.4, 74], "look": [-140, 6.0, 72], "fov": 42, "tod": "night"},
    {"name": "night-road", "pos": [-118, 1.8, 6], "look": [-118, 0.2, 44], "fov": 68, "tod": "night"},
    {"name": "night-court", "pos": [10, 18, -10], "look": [-40, 6, 40], "fov": 70, "tod": "night"},
    {"name": "day-street119", "pos": [-119, 23.7, -13], "look": [-150, 6, -30], "fov": 70, "tod": "afternoon"},
    {"name": "u119-n", "pos": [-119, 23.7, -13], "look": [-119, 4, 60], "fov": 70, "tod": "afternoon"},
    {"name": "u119-e", "pos": [-119, 23.7, -13], "look": [-40, 4, -13], "fov": 70, "tod": "afternoon"},
    {"name": "u119-w", "pos": [-119, 23.7, -13], "look": [-180, 4, -13], "fov": 70, "tod": "afternoon"},
    {"name": "u119-sw", "pos": [-119, 23.7, -13], "look": [-165, 6, -50], "fov": 70, "tod": "afternoon"},
    {"name": "scan-84-up", "pos": [-84, 19, 30], "look": [-84, 26, 31], "fov": 74, "tod": "afternoon"},
    {"name": "scan-84-down", "pos": [-84, 19, 30], "look": [-84, 10, 28], "fov": 74, "tod": "afternoon"},
    {"name": "scan-84-ne", "pos": [-84, 19, 30], "look": [-30, 8, 84], "fov": 68, "tod": "afternoon"},
    {"name": "scan-84-nw", "pos": [-84, 19, 30], "look": [-140, 8, 84], "fov": 68, "tod": "afternoon"},
    {"name": "scan-84-n", "pos": [-84, 19, 30], "look": [-84, 6, 110], "fov": 68, "tod": "afternoon"},
    {"name": "scan-84-e", "pos": [-84, 19, 30], "look": [-10, 6, 30], "fov": 68, "tod": "afternoon"},
    {"name": "scan-84-s", "pos": [-84, 19, 30], "look": [-84, 6, -50], "fov": 68, "tod": "afternoon"},
    {"name": "scan-84-w", "pos": [-84, 19, 30], "look": [-160, 6, 30], "fov": 68, "tod": "afternoon"},
    {"name": "scan-top-a", "pos": [-90, 130, 60], "look": [-90, 0, 30], "fov": 70, "tod": "afternoon"},
    {"name": "scan-top-b", "pos": [-40, 130, 90], "look": [-40, 0, 40], "fov": 70, "tod": "afternoon"},
    {"name": "shadow-ground", "pos": [-70, 1.7, 70], "look": [-58, 3.0, 52], "fov": 62, "tod": "afternoon"},
    {"name": "shadow-lawn", "pos": [-72, 12, 66], "look": [-58, 0, 50], "fov": 62, "tod": "afternoon"},
    {"name": "user-view", "pos": [-96, 17.9, 18], "look": [-60, 4, 55], "fov": 68, "tod": "afternoon"},
    # SHADOW PROOF. The sun sits at (-125, 178, 112), so every shadow is thrown toward
    # +x/-z. This looks down that throw from the buildings' shadow side: if the map is
    # working, the ground here is half dark and the darkness starts at a base line.
    {"name": "shadow-proof", "pos": [40, 34, -44], "look": [-10, 0, 10], "fov": 62, "tod": "afternoon"},
    {"name": "shadow-ab", "pos": [-96, 17.9, 18], "look": [-60, 4, 55], "fov": 68, "tod": "afternoon", "shadowAb": "off"},
    {"name": "user-view-b", "pos": [-96, 17.9, 18], "look": [-110, 6, 60], "fov": 68, "tod": "afternoon"},
    {"name": "mc-left-flank", "pos": [-78.5, 1.85, 96], "look": [-68, 8.5, 86], "fov": 68},
    {"name": "mc-left-flank-wide", "pos": [-92, 2.4, 74], "look": [-68, 8.0, 98], "fov": 72},
    {"name": "mc-west-end", "pos": [-82, 6.5, 84], "look": [-68, 9, 94], "fov": 58},
    {"name": "mc-back", "pos": [-42, 3.0, 113], "look": [-46, 8, 102], "fov": 66},
    {"name": "mc-aerial", "pos": [-12, 44, 58], "look": [-48, 6, 90], "fov": 62},
    {"name": "mc-from-shak", "pos": [-30, 10, 68], "look": [-44, 7, 86], "fov": 64},
    {"name": "vk-south", "pos": [-134, 1.8, 40], "look": [-134, 7, 57], "fov": 62},
    {"name": "vk-west", "pos": [-168, 1.8, 64], "look": [-150, 7, 64], "fov": 62},
    {"name": "vk-east", "pos": [-100, 1.8, 64], "look": [-118, 7, 64], "fov": 62},
    {"name": "vk-north", "pos": [-134, 1.8, 88], "look": [-134, 7, 72], "fov": 62},
    {"name": "vk-entrance", "pos": [-134, 2.0, 78], "look": [-134, 2.6, 72], "fov": 55},
    {"name": "vk-window", "pos": [-138, 3.6, 76], "look": [-140, 3.8, 72], "fov": 45},
    {"name": "vk-balcony", "pos": [-146, 8.6, 79], "look": [-146, 9.2, 72], "fov": 48},
    {"name": "vk-plinth", "pos": [-141, 0.9, 76], "look": [-146, 0.7, 72], "fov": 58},
    {"name": "vk-aerial", "pos": [-170, 34, 40], "look": [-134, 8, 64], "fov": 55},
]

RENDER = """(s) => {
  const gl2W = () => window.__ymcaWorld.renderer.domElement.width;
  const gl2H = () => window.__ymcaWorld.renderer.domElement.height;
  const w = window.__ymcaWorld, r = w.renderer, cam = w.camera;
  // Match the lighting of the frame being compared: the game's own afternoon preset.
  if (s.tod && w.setTimeOfDay) { w.setTimeOfDay(s.tod); if (w.thawShadows) { w.thawShadows(); w.thawShadows(); } }
  // AFTER the preset, never before: applyTimePreset writes sunLight.position itself, so a
  // sun moved before it is silently moved back and the A/B compares two identical frames.
  if (s.sun && w.setSun) { w.setSun(s.sun[0], s.sun[1], s.sun[2]); if (w.thawShadows) w.thawShadows(); }
  cam.position.set(s.pos[0], s.pos[1], s.pos[2]);
  cam.lookAt(s.look[0], s.look[1], s.look[2]);
  cam.updateMatrixWorld(true);
  // THE LIVE FRAME, NOT A ONE-OFF RENDER.
  //
  // The sun rig follows the camera and the shadow map is redrawn when the rig steps, and
  // both of those happen in the game loop. A capture that teleports the camera and then
  // renders once bypasses the loop entirely and judges a frame the game would never show.
  // Let the loop run a few frames at this position first.
  if (w.loopAlive !== false) {
    for (let i = 0; i < 4; i++) {
      const gl0 = r.getContext();
      void gl0;
      // a full render is what advances the loop's own bookkeeping for the shadow rig
      if (w.postFx && w.postFx.composer) w.postFx.composer.render(); else r.render(w.scene, cam);
    }
  }
  // IMPORTANT: render through the PostFX composer when it exists. Rendering the scene
  // directly skips N8AO ambient occlusion and bloom -- and AO is the single effect that
  // makes blocky geometry read as solid. Every earlier capture bypassed it, which is why
  // renders looked flatter than the live game.
  console.log('POSTFX', w.postFx ? (w.postFx.composer ? 'composer' : 'object-no-composer') : 'null');
  /* ONE RENDER, NOT FOUR.
   *
   * Priming the shadow map with extra full-resolution composer passes here took the frame
   * over this GPU's device-memory budget: GL_OUT_OF_MEMORY, then CONTEXT_LOST, then a
   * zero-width drawing buffer and every capture in the pass failing. A single render is
   * enough — three rebuilds a stale shadow map as part of the same render — so ask for the
   * rebuild and draw once.
   */
  if (w.shadowFreeze) { w.shadowFreeze(false); }
  r.shadowMap.needsUpdate = true;
  if (w.postFx && w.postFx.composer) {
    w.postFx.composer.setSize(gl2W(), gl2H());
    w.postFx.composer.render();
  } else {
    r.render(w.scene, cam);
  }
  const gl = r.getContext();
  const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
  const buf = new Uint8Array(W * H * 4);
  gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, buf);
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) img.data.set(buf.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
  ctx.putImageData(img, 0, 0);
  return { W: W, H: H, png: cv.toDataURL('image/png') };
}"""


def main() -> None:
    only = None
    args = sys.argv[1:]
    for i, a in enumerate(args):
        if a == "--only":
            only = args[i + 1]
    only = os.environ.get("SHOT_ONLY") or only

    # SHOT_GROUP="i/n" renders every nth shot starting at i. The full pass is CPU-bound in
    # SwiftShader and a still does not care which process draws it, so the fastest way to
    # get a whole set is n processes in parallel — on the 6-core VPS that is a ~3x wall
    # clock win for 3x the peak RAM (each Chromium + scene is ~2 GB).
    group = os.environ.get("SHOT_GROUP") or ""
    gi = gn = None
    if "/" in group:
        gi, gn = (int(x) for x in group.split("/", 1))
    os.makedirs(OUT, exist_ok=True)
    with sync_playwright() as pw:
        # GPU if the machine has one, SwiftShader otherwise. The sandbox has no GPU, so for
        # years every capture here was software-rasterised; the user's laptop has a real
        # Radeon, and there is no reason to waste it. HARDWARE_GL=0 forces software.
        hardware = os.environ.get("HARDWARE_GL", "auto")
        use_gpu = hardware == "1" or (hardware == "auto" and os.environ.get("CI_GPU") == "1")
        args = ["--no-sandbox", "--disable-dev-shm-usage", "--ignore-gpu-blocklist"]
        # CPU_GL forces Chromium's software rasteriser with an explicit SwiftShader backend.
        # On this Radeon, headless ANGLE/Vulkan runs out of device memory part way through a
        # heavy frame (GL_OUT_OF_MEMORY, then CONTEXT_LOST, then a zero-width drawing
        # buffer) and takes the capture with it; software GL ignores physical VRAM limits
        # and is slow instead of fatal. CI_GPU=1 stays the default for speed.
        gl_env = os.environ.get("GL", "")
        if use_gpu:
            # Real Chrome, and ANGLE pointed at Vulkan. This is the combination that
            # actually reaches the Radeon on this machine:
            #   ANGLE (AMD, Vulkan 1.4.315 (Radeon RX 5500M), AMD proprietary driver)
            # measured by tools/gpucheck.py. d3d11 loses the context during world boot;
            # d3d11on12 boots but reports no WebGL context at all; plain d3d11 in a bare
            # page works yet fails on the real scene. Vulkan is stable on both.
            args += ["--use-angle=vulkan", "--enable-features=Vulkan",
                     "--ignore-gpu-blocklist", "--enable-gpu-rasterization"]
            launch_kw = {"channel": "chrome"} if os.name == "nt" else {}
            if os.environ.get("HEADLESS", "1") == "0":
                launch_kw["headless"] = False
        elif os.environ.get("CPU_GL") == "1":
            args += ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
                     "--disable-gpu-sandbox"]
            launch_kw = {"channel": "chrome"} if os.name == "nt" else {}
        else:
            # Plain --disable-gpu is the one software path that reliably creates a context
            # here. The explicit swiftshader flags fail with "Failed to create
            # WebGL2RenderingContext" on this machine, even though the same flags work in a
            # bare page — established by tools/boot_probe.py.
            args += ["--disable-gpu"]
            launch_kw = {}
        b = pw.chromium.launch(args=args, **launch_kw)
        vw, vh = (640, 370) if FAST else (900, 520)
        p = b.new_page(viewport={"width": vw, "height": vh})
        p.on("pageerror", lambda e: print("PAGEERROR", str(e)[:300], flush=True))
        # Surface the page's own console: the [pbr] line and the postfx diagnostic are how a
        # capture tells you whether it actually rendered the textured, AO'd frame.
        p.on("console", lambda m: print("CONSOLE", m.type, m.text[:300], flush=True))
        # A 404 in the page console does not say WHICH asset. This does. Any line here is a
        # real missing file, not a style complaint.
        p.on("response", lambda r: print("HTTP404", r.url.split("5173")[-1], flush=True)
             if r.status >= 400 else None)
        p.goto(URL, wait_until="domcontentloaded", timeout=600000)
        # A failed boot used to cost a full 10 minutes here. SHOT_READY_TIMEOUT makes a
        # broken configuration cheap to diagnose.
        ready_ms = int(os.environ.get("SHOT_READY_TIMEOUT", "600000"))
        p.wait_for_function(
            "() => !!window.__ymcaWorld && document.getElementById('loading-screen')?.classList.contains('hidden')",
            timeout=ready_ms,
        )
        print("world ready", flush=True)
        # SHOT_PROBE=1 answers "which surface is actually drawn there" - it raycasts down
        # at a few named points and prints the winning object and material. Three rounds of
        # changing the lawn material had no visible effect, and this is how that gets
        # settled instead of guessed at.
        if os.environ.get("SHOT_PROBE") == "1":
            pts = [float(v) for v in
                   os.environ.get("SHOT_PROBE_POINTS", "-96,18,-60,55,-40,30,-10,40").split(",")]
            pts = [(pts[i], pts[i + 1]) for i in range(0, len(pts) - 1, 2)]
            for x, z in pts:
                hits = p.evaluate("([x, z]) => window.__ymcaWorld.probe(x, z)", [x, z])
                print("PROBE", x, z, json.dumps(hits), flush=True)
            # SUN-MOVED A/B. The user's complaint is dark ground blobs with no caster in
            # frame. If a blob is a real cast shadow it moves when the sun moves; if it is
            # baked into the ground, a decal or an AO term, it does not. Same camera, same
            # tonemapping, two sun positions, one diff.
            ab_cam = {"pos": [-84, 19, 30], "look": [-84, 6, 30], "fov": 74, "tod": "afternoon"}
            # ONE FRAME PER RUN. Three 3600x2080 composer renders in a single page is over
            # this GPU's device memory (GL_OUT_OF_MEMORY, then a lost context and a
            # zero-width drawing buffer), so the A/B is driven by SHOT_AB instead.
            wanted = os.environ.get("SHOT_AB", "")
            for tag, sun in (("sunA", None), ("sunB", (-60, 240, 170)), ("sunC", (-210, 150, -40))):
                if wanted and tag != wanted:
                    continue
                shot_ab = dict(ab_cam)
                if sun:
                    shot_ab["sun"] = list(sun)
                # ONE render call, not two: each returns a full-resolution PNG, and a second
                # discarded 4K readback is what took the context out of memory.
                rr = p.evaluate(RENDER, shot_ab)
                print("SUNAUDIT", tag, json.dumps(p.evaluate(
                    "() => { const a = window.__ymcaWorld.shadowAudit(); return {sun: a.sun, auto: a.autoUpdate}; }")),
                    flush=True)
                open(os.path.join(OUT, "sunab-" + tag + ".png"), "wb").write(
                    base64.b64decode(rr["png"].split(",", 1)[1]))
                print("SUNFAB", tag, flush=True)
            shot0 = {"pos": [-96, 17.9, 18], "look": [-60, 4, 55], "fov": 68, "tod": "afternoon"}
            r0 = p.evaluate(RENDER, shot0)
            open(os.path.join(OUT, "shadow-on.png"), "wb").write(base64.b64decode(r0["png"].split(",", 1)[1]))
            print("SHADOWAUDIT", json.dumps(p.evaluate("() => window.__ymcaWorld.shadowAudit()")), flush=True)
            print("MAPREADY", p.evaluate("() => window.__ymcaWorld.mapReady()"), flush=True)
            print("FOLIAGE", json.dumps(p.evaluate("() => window.__ymcaWorld.foliageAudit()")), flush=True)
            print("BUILDID", p.evaluate("() => document.getElementById('build-stamp')?.textContent || '?'"), flush=True)
            print("HASSKY", p.evaluate("() => !!window.scene?.getObjectByName?.('procedural-sky') || !!document.getElementById('three-canvas')"), flush=True)
            # DOES THIS GROUND RECEIVE A SHADOW AT ALL? A slab over it, on and off, in the
            # same page: any difference is a real cast shadow.
            shot_ground = {"pos": [-70, 70, 108], "look": [-70, 0, 58], "fov": 68, "tod": "afternoon"}
            p.evaluate("(on) => window.__ymcaWorld.testCaster(on)", False)
            p.evaluate(RENDER, shot_ground)
            r_off = p.evaluate(RENDER, shot_ground)
            open(os.path.join(OUT, "caster-off.png"), "wb").write(base64.b64decode(r_off["png"].split(",", 1)[1]))
            p.evaluate("(on) => window.__ymcaWorld.testCaster(on)", True)
            p.evaluate(RENDER, shot_ground)
            r_on = p.evaluate(RENDER, shot_ground)
            open(os.path.join(OUT, "caster-on.png"), "wb").write(base64.b64decode(r_on["png"].split(",", 1)[1]))
            print("CASTER saved on+off", flush=True)
            # Is the shadow map EVER drawn? Unfreeze it, render twice, and look again.
            p.evaluate("() => { const w = window.__ymcaWorld; w.shadowFreeze(false); }")
            p.evaluate(RENDER, {"pos": [-96, 17.9, 18], "look": [-60, 4, 55], "fov": 68, "tod": "afternoon"})
            for ndc in [(-0.35, -0.55), (0.0, -0.6), (0.3, -0.45), (-0.1, -0.2)]:
                hits = p.evaluate("([a, b]) => window.__ymcaWorld.probeScreen(a, b)", list(ndc))
                print("SCREEN", ndc, json.dumps(hits), flush=True)
            return
        # MEASURE=1 answers "does it actually run fast now" on this machine. It runs the
        # page's own frame-timing probe, which reports the real per-frame cost plus the draw
        # calls and triangles the frame submitted. Printed, not judged: the number either is
        # or is not near a 16.7 ms budget.
        if os.environ.get("MEASURE") == "1":
            stats = p.evaluate("() => document.getElementById('perf-line')?.innerText || ''")
            print("PERFLINE", stats, flush=True)
            b = p.evaluate("async () => await window.__ymcaWorld.bench(70)")
            print("BENCH", json.dumps({k: b[k] for k in ("none","scene","post","basicMat","noShadow","submittedTris","submittedCalls","programs","materials","aniso1","texCount","callsWithShadow","callsNoShadowPass")}), flush=True)
            print("GPU", b.get("gpu"), flush=True)
            print("STAT", b.get("totalTris"), "tris in", b.get("meshes"), "meshes, biggest", b.get("biggestMeshTris"), flush=True)
            print("DIST", b.get("byDistrict"), flush=True)
            print("MAT", b.get("byMaterial"), flush=True)
            print("SHADOW", b.get("shadow"), flush=True)
            print("LEFT", b.get("leftBy"), flush=True)
            print("BIGB", b.get("bigBatches"), "| cam", b.get("cameraAt"), flush=True)
            print("SYS", b.get("totalTris"), "|", b.get("bySystem"), flush=True)
            print("BIG", b.get("biggest"), flush=True)
            q = p.evaluate("() => window.__ymcaWorld.qualityState()")
            print("QUALITY", json.dumps(q), flush=True)
            for label, pre in (("baseline", "0"),
                               ("grade-off", "() => { try { window.__ymcaWorld.grade(false); } catch (e) {} }")):
                if pre != "0":
                    p.evaluate(pre)
                m = p.evaluate("async () => await window.__ymcaWorld.measure(140)")
                print("MEASURE", label, json.dumps(m), flush=True)
        # QUERY=1 puts every frame through the same URL query the user is running, so an A/B
        # of a renderer change is two runs with two queries and nothing else different.
        # AERIAL=pos;look;fov takes an ad-hoc frame from the environment. Every question so far
        # has needed a different camera, and editing the shot table for each one is churn.
        aer = os.environ.get("AERIAL", "")
        if aer:
            pos, look, fov = aer.split(";")
            shot = {"pos": [float(v) for v in pos.split(",")],
                    "look": [float(v) for v in look.split(",")], "fov": float(fov)}
            r = p.evaluate(RENDER, shot)
            name = os.environ.get("AERIAL_NAME", "aerial")
            open(os.path.join(OUT, name + ".png"), "wb").write(
                base64.b64decode(r["png"].split(",", 1)[1]))
            print("wrote", name, flush=True)
            return
        # SUNMOVE=1..4 drives the SAME frame through four sun elevations and writes each. A
        # cast shadow slides with the sun; a baked darkening, a decal or an AO term does not.
        # This is the cheapest way to tell "that dark patch is shade" from "that dark patch is
        # paint" without guessing from a single still.
        sunmove = os.environ.get("SUNMOVE", "")
        if sunmove:
            spots = {"1": (-150, 150, 120), "2": (-60, 260, 190), "3": (40, 300, 150), "4": (150, 120, 40)}
            for tag in sunmove.split(","):
                p.evaluate("(v) => window.__ymcaWorld.setSun(v[0], v[1], v[2])", list(spots[tag]))
                r = p.evaluate(RENDER, {"pos": [-90, 17.9, 2.1], "look": [-90, 15.0, -18], "fov": 78, "tod": "afternoon"})
                open(os.path.join(OUT, "sunmove-%s.png" % tag), "wb").write(
                    base64.b64decode(r["png"].split(",", 1)[1]))
                print("wrote sunmove-%s" % tag, flush=True)
            return
        # EVAL_ON runs one expression in the page and prints the result. For questions that
        # are about renderer STATE (is the shadow map allocated, is it auto-updating, how many
        # casters) rather than about pixels, this is a second of work instead of a render pass.
        # PRE_ON runs page expressions (semicolon-separated) before any capture, so an A/B can
        # be "same frame, one subsystem off" instead of a URL soup.
        pre = os.environ.get("PRE_ON", "")
        if pre:
            for one in pre.split(";"):
                if one.strip():
                    print("PRE", one.strip(), "->", p.evaluate("() => { try { return String(%s); } catch (e) { return 'ERR ' + e.message; } }" % one), flush=True)
        ev = os.environ.get("EVAL_ON", "")
        if ev:
            import json as _json
            print("EVAL", _json.dumps(p.evaluate("() => { try { return %s; } catch (e) { return 'ERR ' + e.message; } }" % ev)), flush=True)
            return
        qq = os.environ.get("SHOT_QUERY_ON", "")
        if qq:
            p.goto(URL.split("?")[0] + "?" + qq, wait_until="load")
            p.wait_for_function(
                "() => !!window.__ymcaWorld && document.getElementById('loading-screen')?.classList.contains('hidden')",
                timeout=int(os.environ.get("SHOT_READY_TIMEOUT", "600000")))
            time.sleep(float(os.environ.get("SHOT_SETTLE", "1.5")))
        for idx, shot in enumerate(SHOTS):
            if only and only not in shot["name"]:
                continue
            if FAST and not any(k in shot["name"] for k in FAST_KEEP):
                continue
            if gi is not None and idx % gn != gi:
                continue
            res = p.evaluate(RENDER, shot)
            png = base64.b64decode(res["png"].split(",", 1)[1])
            if res.get("pngOn"):
                open(os.path.join(OUT, shot["name"] + "-shadowon.png"), "wb").write(
                    base64.b64decode(res["pngOn"].split(",", 1)[1]))
            path = os.path.join(OUT, shot["name"] + ".png")
            open(path, "wb").write(png)
            print("wrote", path, len(png), "bytes", flush=True)
        b.close()


if __name__ == "__main__":
    main()
