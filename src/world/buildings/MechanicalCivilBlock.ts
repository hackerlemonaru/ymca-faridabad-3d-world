import * as THREE from 'three';
import type { MaterialLibrary } from '../MaterialLibrary';
import { registerBlock } from '../BlockRegistry';
import { Bakery, unitBox, worldUV } from './Bakery';

/**
 * MECHANICAL ENGG. + CIVIL ENGG. — ONE BUILDING, FOUR STOREYS
 * ===========================================================
 * Replaces the old B19 'Department of Mechanical Engineering', which was deleted whole
 * (2026-11-21). Sources, read at 1 fps, 1920 px wide, 225 frames:
 *
 *   part 1  civil-and-machinal-blockis-same-shown-from-starting-infront-og-shankutlam-to-
 *           civil-block-part-1-…MOV            55 frames
 *   part 2  civil-block-full-360-view-part-2.MOV   170 frames
 *
 * A NOTE ON WHICH BUILDING IS WHICH
 * ---------------------------------
 * Two buildings stand either side of one paver court. This module is the LONG BRICK-AND-
 * WHITE one on the **east**: white pilasters, red-brick spandrels, big boxed window
 * gratings, an open-well dog-leg stair at its entrance bay and a flat entrance porch on
 * its far face. That is the one the mechanical department occupies ground-to-third, with
 * Civil on the fourth — one building, two departments, no separate Civil block anywhere.
 *
 * The other building (two storeys, rendered white with small grilles and shallow chamfered
 * corners) is the block the camera starts in front of and is NOT part of this module.
 *
 * WHAT THE FOOTAGE ACTUALLY SHOWS, AND THE ORDER THE ELEVATION IS BUILT IN
 * ----------------------------------------------------------------------
 *  PLINTH     ~0.45 m, dark rough brick, mud-splashed — it reads as a black band along the
 *             whole foot (f012, f040).
 *  GROUND     red-brick spandrel panels under the sill line, a glazed run above it, an
 *             exposed white slab band that is very HEAVY — 0.35 m and it shadows the
 *             ground floor all day. This is the strongest horizontal in the composition.
 *  PILASTERS  white, 0.42 m proud, one per bay, running the full height and crossing every
 *             slab band. They are what makes the block read as bays rather than stripes.
 *  UPPER      between the slab band and the next window head: a red-brick spandrel. The
 *             brick is a dull brown-red (#7d4436), not the bright terracotta the old
 *             material used.
 *  WINDOWS    wide and low, 2.6 x 1.5, with a steel grating of vertical bars in a tubular
 *             frame that sits proud of the opening, and a thin hood ledge over it.
 *  ROOF       flat, low parapet, terrace boards: water tanks, dish antennas, a stair head.
 *
 * Everything is baked (see Bakery) so the bay rhythm, the grille bars and the stair treads
 * all cost triangles rather than draw calls.
 */

export interface MechCivilOpts {
  root: THREE.Group;
  mats: MaterialLibrary;
  /** [minX, minZ, maxX, maxZ] */
  rect: [number, number, number, number];
  floors?: number;
  floorH?: number;
  plinthH?: number;
  /**
   * Which long face is the court / Shakuntalam side, i.e. the FRONT. 'south' means the
   * face at minZ, which is how the block is laid out here: the front faces the court and
   * Shakuntalam, the back faces the avenue.
   */
  front?: 'south' | 'north';
}

/* --------------------------------------------------------------- measured tones */

// Red-brick spandrels: dull brown-red, weathered, slightly different on every panel.
const BRICK_A = 0x8f5a4c;
const BRICK_B = 0xa4715f;
// White render: warm off-white, and it is FILTHY along the bottom of every band.
const RENDER = 0xe4e1d8;
// Exposed slab band / chhajja: cement grey, darker under the overhang.
const SLAB_BAND = 0xc3bdae;
// Steel: window grating, stair rails, grille frames — all the same dull galvanised grey.
const STEEL = 0x8b8d8a;
const STEEL_DARK = 0x6d6f6c;
// Dark brick plinth and the low retaining blocks on the court edge.
const PLINTH_BRICK = 0x5d4a40;

/* ---------------------------------------------------------------- canvas maps */

function rnd(n: number, seed: number): number {
  const v = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

/** Exposed red brick, running bond, with lime mortar and the odd dark/damp brick. */
function brickMap(seed: number, dirty = 0): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const r = (n: number) => rnd(n, seed);
  g.fillStyle = '#a89d90';           // mortar, a shade darker so the courses read as lines
  g.fillRect(0, 0, S, S);
  const rows = 24;
  const bh = S / rows;
  const bw = S / 8;
  for (let row = 0; row < rows; row++) {
    const offset = row % 2 ? bw * 0.5 : 0;
    for (let col = -1; col < 9; col++) {
      const x = col * bw + offset + 1.2;
      const y = row * bh + 1.2;
      const t = r(row * 9.1 + col * 3.7);
      // brown-red, with a few bricks gone grey or nearly black from damp
      const dark = t > 0.965 ? 58 + r(row + col) * 18 : t > 0.90 ? 92 : 0;
      /* A brick panel in the footage is one RED mass with a slight roll in it, not a
       * checkerboard. The canvas roll is deliberately narrow (134..156 red) and the bricks
       * gone grey/dark are the only outliers — at facade scale these panels sit in the
       * shadow of the ledge above, so the canvas has to be a little lighter than the target
       * on screen or the whole band drops to brown. */
      const rr = dark ? dark + 26 : 152 + r(row * 2.3 + col) * 26;
      const gg = dark ? dark + 8 : rr * 0.56;
      const bb = dark ? dark : rr * 0.46;
      g.fillStyle = `rgb(${rr | 0},${gg | 0},${bb | 0})`;
      g.fillRect(x, y, bw - 2.4, bh - 2.4);
    }
  }
  // soot, damp and a general wash of grime
  for (let i = 0; i < 160 + dirty * 160; i++) {
    const v = 40 + r(i * 3.1) * 60;
    g.fillStyle = `rgba(${v},${v - 2},${v - 6},${0.05 + dirty * 0.05})`;
    g.beginPath();
    g.ellipse(r(i * 1.7) * S, r(i * 2.9) * S, 20 + r(i * 4.1) * 90,
      10 + r(i * 5.3) * 60, r(i * 6.7) * 3, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** White render gone grey: damp at the bottom, drip tracks under every ledge. */
function renderMap(seed: number, exposure = 0): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const r = (n: number) => rnd(n, seed);
  g.fillStyle = '#e2ded4';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 40 + exposure * 50; i++) {
    const v = 178 + r(i * 5.3) * 52;
    g.fillStyle = `rgba(${v},${v - 2},${v - 9},${0.035 + exposure * 0.03})`;
    g.beginPath();
    g.ellipse(r(i * 1.3) * S, r(i * 2.7) * S, 30 + r(i * 3.9) * 130,
      20 + r(i * 7.1) * 90, r(i * 11.7) * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  /* STREAKING, NOT SURFACE FUR. The old canvas drew 13-20 mm wide vertical streaks across the
   * whole tile, which at facade scale read as a fur of grey hair over every white wall — the
   * user's "the wall is fake" was mostly this. Real staining on this building hangs off the
   * ledges as a few long, thin, soft trails with clear wall between them, and the wall between
   * them is CLEAN. Six trails per tile, half-width, low alpha, and only in the lower half of
   * the tile where a ledge is. */
  for (let cI = 0; cI < 5; cI++) {
    const cx = r(cI * 13.7 + 1.1) * S;
    const n = 1 + Math.round(r(cI * 4.1) * 2);
    for (let k = 0; k < n; k++) {
      const x = Math.min(S - 3, Math.max(0, cx + (r(cI * 7.1 + k) - 0.5) * S * 0.06));
      const top = S * (0.30 + r(cI * 3.3 + k * 1.7) * 0.45);
      const len = S * (0.10 + r(cI + k * 2.2) * 0.28);
      const dark = 128 + r(cI * 5.5 + k) * 40;
      const grad = g.createLinearGradient(0, top, 0, top + len);
      grad.addColorStop(0, `rgba(${dark},${dark - 3},${dark - 10},0.14)`);
      grad.addColorStop(1, 'rgba(226,222,212,0)');
      g.fillStyle = grad;
      g.fillRect(x, top, 1.5 + r(cI + k) * 3.5, len);
    }
  }
  // black damp rising off grade
  if (exposure > 0) {
    const h = S * (0.12 + exposure * 0.10);
    const grad = g.createLinearGradient(0, S, 0, S - h);
    grad.addColorStop(0, `rgba(32,34,30,${0.20 + exposure * 0.20})`);
    grad.addColorStop(1, 'rgba(90,88,80,0)');
    g.fillStyle = grad;
    g.fillRect(0, S - h, S, h);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** The dark, damp brick of the plinth: near-black at the foot, wet. */
function plinthMap(seed: number): THREE.CanvasTexture {
  return brickMap(seed, 3.2);
}

/* --------------------------------------------------------------- window family */

/**
 * One bay's window, as the frames show it:
 *   opening 2.6 x 1.5 in the brick spandrel, a concrete hood ledge over it standing
 *   0.30 m proud, a tubular steel grating in front of the glass — 14 vertical bars plus a
 *   mid rail and two horizontals — and a light-coloured sliding frame behind the grating.
 * On some bays a split AC condenser sits on the ledge; that is added separately.
 */
function buildWindow(
  b: Bakery,
  face: 'south' | 'north' | 'east' | 'west',
  across: number,
  y: number,
  wallAt: number,
  m: {
    glass: THREE.Material; frame: THREE.Material; steel: THREE.Material;
    slabBand: THREE.Material; dark: THREE.Material;
  },
  w = 2.6,
  h = 1.5
) {
  const dir = face === 'south' ? -1 : face === 'north' ? 1 : face === 'east' ? 1 : -1;
  const along = face === 'south' || face === 'north';

  // local (u = across the face, d = outward)
  const put = (geo: THREE.BoxGeometry, u: number, dy: number, d: number, dims: [number, number, number]) => {
    const g = geo.clone();
    const [gw, gh, gd] = dims;
    g.scale(along ? gw : gd, gh, along ? gd : gw);
    // north/south vary x, east/west vary z
    if (along) b.add(g, across + u, y + dy, wallAt + dir * d);
    else b.add(g, wallAt + dir * d, y + dy, across + u);
  };

  // recess: dark back, glazing, light sliding frame
  put(unitBox(m.dark), 0, 0, 0.02, [w, h, 0.06]);
  put(unitBox(m.glass), 0, 0, 0.05, [w - 0.06, h - 0.06, 0.02]);
  for (const [u, dy, ww, hh] of [
    [0, h / 2 - 0.05, w - 0.06, 0.10],
    [0, -h / 2 + 0.05, w - 0.06, 0.10],
    [-w / 2 + 0.05, 0, 0.10, h - 0.06],
    [w / 2 - 0.05, 0, 0.10, h - 0.06],
    [0, 0, 0.06, h - 0.06],
    [-w / 4, 0, 0.06, h - 0.06],
    [w / 4, 0, 0.06, h - 0.06]
  ] as Array<[number, number, number, number]>) {
    put(unitBox(m.frame), u, dy, 0.075, [ww, hh, 0.045]);
  }

  // concrete hood ledge over the opening: 0.30 m proud, 0.18 thick, wider than the window
  put(unitBox(m.slabBand), 0, h / 2 + 0.16, 0.15, [w + 0.6, 0.18, 0.30]);
  put(unitBox(m.slabBand), 0, h / 2 + 0.06, 0.14, [w + 0.5, 0.10, 0.26]);

  /* The grille is a light open frame on brackets, NOT a mesh wall. Modelled as a full grid
   * (18 bars each way at 0.18 m centres, which is what the previous pass effectively built)
   * it rendered as a solid grey panel and every window on the building read as a barred cell
   * — from a distance that is what turned the facade into a penal institution. The frames
   * have about 14 verticals over the full width, one mid rail, and daylight through them. */
  const gw = w + 0.12;
  const gh = h + 0.12;
  for (const [u, dy, ww, hh] of [
    [0, gh / 2, gw, 0.05],
    [0, -gh / 2, gw, 0.05],
    [-gw / 2, 0, 0.05, gh],
    [gw / 2, 0, 0.05, gh]
  ] as Array<[number, number, number, number]>) {
    put(unitBox(m.steel), u, dy, 0.20, [ww, hh, 0.05]);
  }
  const bars = Math.max(7, Math.round(w / 0.19));
  for (let i = 0; i < bars; i++) {
    const u = -gw / 2 + (gw * (i + 0.5)) / bars;
    put(unitBox(m.steel), u, 0, 0.20, [0.022, gh - 0.06, 0.022]);
  }
  // mid rail and two horizontals: the frames show a rail at sill-third and near the head
  for (const dy of [h * 0.10]) {
    put(unitBox(m.steel), 0, dy, 0.205, [gw - 0.06, 0.035, 0.035]);
  }
}

/**
 * The internal stair that actually serves the building — a DOG-LEG, in a real shaft.
 *
 * The external flight lands on the first floor, so the block's own stair has to start at
 * GROUND level, immediately inside the landing: the turning door in the first-floor front
 * wall is the way in from the external flight. Behind that door the core is hollowed out
 * into a 4.3 x 8.6 m shaft (`SHAFT_W`, cast as four pieces round it), and both the slab
 * and the slab band are cast round the same hole, so the well is a hole you can look up,
 * not a dark decal on a solid floor.
 *
 * Within the shaft the stair is a classic two-flight dog-leg: six risers up one side to a
 * half-landing at the back, turn, six risers back down the other side to the next floor —
 * arriving back at the front wall, by the door, which is why every floor's door lines up
 * with every other floor's.
 *
 * Returns nothing; it adds draws to the shared bakery.
 */
function buildInternalStair(
  group: THREE.Group,
  o: {
    x: number; shaftZ0: number; frontDir: number;
    plinthH: number; floorH: number; floors: number;
    materials: { tread: THREE.Material; steel: THREE.Material; render: THREE.Material; dark: THREE.Material };
  }
) {
  const { x, shaftZ0, frontDir, plinthH, floorH, floors, materials } = o;
  const stairW = 1.55;                 // clear width of one flight
  const halfRisers = 6;
  const rise = floorH / 2 / halfRisers;
  const going = 0.28;
  const run = going * halfRisers;      // 1.68 m per half storey
  const landD = 1.30;
  const zA = shaftZ0 + 0.35;           // foot of the ascending flight, by the front wall
  const zLand = zA + run;              // the half-landing at the back
  // the two flights sit either side of the shaft's centre line
  const xUp = x - (stairW / 2 + 0.10);
  const xDn = x + (stairW / 2 + 0.10);

  for (let f = 0; f < floors - 1; f++) {
    const y0 = plinthH + f * floorH;

    // ---- first half: up the west side, front to back
    for (let r = 0; r < halfRisers; r++) {
      const top = y0 + rise * (r + 1);
      const t = new THREE.Mesh(new THREE.BoxGeometry(stairW, rise, going + 0.01), materials.tread);
      t.position.set(xUp, top - rise / 2, zA + going * (r + 0.5));
      t.castShadow = true;
      t.receiveShadow = true;
      group.add(t);
    }
    // ---- the half-landing, full width, at the back of the shaft
    const land = new THREE.Mesh(
      new THREE.BoxGeometry(stairW * 2 + 0.32, 0.16, landD), materials.tread
    );
    land.position.set(x, y0 + floorH / 2 - 0.08, zLand + landD / 2);
    land.castShadow = true;
    land.receiveShadow = true;
    group.add(land);

    // ---- second half: back down the east side, back towards the front wall, arriving at
    // the next floor level right beside the turning door
    for (let r = 0; r < halfRisers; r++) {
      const top = y0 + floorH / 2 + rise * (r + 1);
      // treads run from the landing forwards, so the flight's top step is nearest the front
      const zc = zLand - going * (r + 0.5);
      const t = new THREE.Mesh(new THREE.BoxGeometry(stairW, rise, going + 0.01), materials.tread);
      t.position.set(xDn, top - rise / 2, zc);
      t.castShadow = true;
      t.receiveShadow = true;
      group.add(t);
    }

    // ---- handrails, following both flights
    for (const [rx, goingUp, zStart, yStart] of [
      [xUp - stairW / 2 - 0.06, true, zA, y0],
      [xDn + stairW / 2 + 0.06, false, zLand, y0 + floorH / 2]
    ] as Array<[number, boolean, number, number]>) {
      for (let q = 0; q <= 5; q++) {
        const yTop = yStart + rise * (q + 0.5) * 2;
        const zq = goingUp ? zStart + going * q * 2 : zStart - going * q * 2;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 1.0, 6), materials.steel);
        post.position.set(rx, yTop + 0.5, zq);
        group.add(post);
      }
      const railLen = Math.hypot(run, floorH / 2);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, railLen), materials.steel);
      rail.position.set(rx, yStart + floorH / 4 + 1.0,
        goingUp ? zA + run / 2 : zLand - run / 2);
      rail.rotation.x = (goingUp ? -1 : 1) * Math.atan2(floorH / 2, run);
      group.add(rail);
    }

    /* the well: the gap between the two flights, open on the side the flights are not
     * using. It is a dark plane dropped one storey so you see depth, not a lit card. */
    const well = new THREE.Mesh(
      new THREE.BoxGeometry(stairW - 0.1, floorH, run + landD), materials.dark
    );
    well.position.set(x, y0 + floorH / 2, zA + (run + landD) / 2);
    well.castShadow = false;
    group.add(well);
  }

  /* ---- the guard round the well at every floor level, and the door at the foot.
   * The frame shows a black-bar guard across the open side of every landing. */
  for (let f = 0; f < floors - 1; f++) {
    const y0 = plinthH + f * floorH;
    for (const zq of [zA - 0.02, zLand + landD + 0.02]) {
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(stairW * 2 + 0.3, 0.045, 0.045), materials.steel);
      rail.position.set(x, y0 + 1.05, zq);
      group.add(rail);
      for (let q = 0; q <= 6; q++) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.05, 0.03), materials.steel);
        bar.position.set(x - stairW + (2 * stairW * q) / 6, y0 + 0.52, zq);
        group.add(bar);
      }
    }
  }


  // the ground-floor door into the shaft, in the front wall, under the first-floor door
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.10, 0.07), materials.dark);
  door.position.set(x + 0.5, plinthH + 1.05, shaftZ0 - 0.15 * frontDir * -1);
  group.add(door);
}

/**
 * THE LEFT FLANK — the long west face, rebuilt to image-12.
 *
 * The user's correction was blunt: "see img-3 its left side one. see img-4 thats how left side
 * will be". image-12 is a photograph of that wall from the forecourt, and it is nothing like
 * the front elevation:
 *
 *   - It is FLAT RENDER, weathered white, with no brick anywhere. The front's whole rhythm of
 *     brick spandrel under a window is a front-only device.
 *   - The windows sit behind STEEL BARS over a run of several meters, not as separated punched
 *     openings: the ground floor is one long glazed band with a grille over the whole of it.
 *   - Above each upper window there is a deep WHITE HOOD that projects well clear of the wall —
 *     a slab, shadowed underneath, wider than the opening. Those hoods, at two heights, are
 *     what give that elevation its silhouette.
 *   - The top has a heavy rendered PARAPET with its coping, and the render on it and on the
 *     wall below has fallen away in patches, showing grey substrate.
 *   - There is a slim white rainwater pipe running down the face, unhidden.
 *
 * Repeating the front's bay module on this face — which is what the block did — is exactly the
 * "both side faces are the same and totally wrong" complaint. This builds it as its own thing.
 */
function buildLeftFlank(
  b: Bakery,
  boxIn: (
    mat: THREE.Material, x: number, y: number, z: number,
    w: number, h: number, d: number, ry?: number
  ) => void,
  o: {
    minX: number; minZ: number; maxZ: number;
    plinthH: number; floorH: number; floors: number;
    m: {
      render: THREE.Material; renderStained: THREE.Material; coping: THREE.Material;
      glass: THREE.Material; steel: THREE.Material; dark: THREE.Material; pipe: THREE.Material;
      renderPatch: THREE.Material; frameTone: THREE.Material;
    };
  }
) {
  const { minX, minZ, maxZ, plinthH, floorH, floors, m } = o;
  // The bakery-local helper is called `box` everywhere else in this file; alias it so the
  // flank reads like the rest of the building.
  const box = boxIn;
  const dir = -1;                       // outward is -x on this face
  const faceX = minX;                   // the wall plane
  const D = maxZ - minZ;
  const cz = (minZ + maxZ) / 2;

  /* Floors are read from the photograph as: a tall ground floor of continuous glazing under
   * one long grille, then two floors of window + projecting hood, then the parapet. */
  for (let f = 0; f < floors; f++) {
    const y0 = plinthH + f * floorH;

    if (f === 0) {
      /* THE GROUND-FLOOR GLAZED BAND.
       * One continuous opening across most of the face — 3.9 m tall in the photograph, from
       * just above the plinth to just under the first slab — rather than five separate
       * windows. Built as a recessed dark reveal, glazing, light mullions, then a steel grille
       * over the whole run at one plane, which is what makes it read as a barred band. */
      const bandZ0 = minZ + 1.9;
      const bandZ1 = maxZ - 1.9;
      const bandLen = bandZ1 - bandZ0;
      const bandMid = (bandZ0 + bandZ1) / 2;
      const sillY = y0 + 0.85;
      const headY = y0 + floorH - 0.35;
      const bandH = headY - sillY;

      // the reveal: dark, recessed 0.22 m behind the wall plane
      box(m.dark, faceX + dir * -0.10, sillY + bandH / 2, bandMid, 0.20, bandH, bandLen);
      // glazing, split into panes by light mullions
      box(m.glass, faceX + dir * 0.02, sillY + bandH / 2, bandMid, 0.04, bandH - 0.10, bandLen - 0.10);
      const panes = Math.max(4, Math.round(bandLen / 2.1));
      for (let i = 0; i <= panes; i++) {
        const z = bandZ0 + (bandLen * i) / panes;
        box(m.frameTone, faceX + dir * 0.05, sillY + bandH / 2, z, 0.06, bandH, 0.10);
      }
      box(m.frameTone, faceX + dir * 0.05, sillY + bandH * 0.62, bandMid, 0.06, 0.09, bandLen);

      // THE GRILLE: one plane of bars across the entire band, with rails top and bottom.
      const grilleX = faceX + dir * 0.26;
      box(m.steel, grilleX, sillY - 0.06, bandMid, 0.05, 0.06, bandLen + 0.2);
      box(m.steel, grilleX, headY + 0.06, bandMid, 0.05, 0.06, bandLen + 0.2);
      box(m.steel, grilleX, sillY + bandH * 0.55, bandMid, 0.04, 0.045, bandLen);
      const nBars = Math.max(30, Math.round(bandLen / 0.24));
      for (let i = 0; i <= nBars; i++) {
        const z = bandZ0 + (bandLen * i) / nBars;
        box(m.steel, grilleX, sillY + bandH / 2, z, 0.032, bandH, 0.032);
      }
      // the wall either side of the band, in render, with a shallow sill under it
      box(m.render, faceX + dir * 0.03, y0 + floorH / 2, (minZ + bandZ0) / 2,
        0.09, floorH, bandZ0 - minZ);
      box(m.render, faceX + dir * 0.03, y0 + floorH / 2, (bandZ1 + maxZ) / 2,
        0.09, floorH, maxZ - bandZ1);
      box(m.coping, faceX + dir * 0.08, sillY - 0.09, bandMid, 0.16, 0.12, bandLen + 0.3);
      continue;
    }

    /* UPPER FLOORS: a rendered wall, a window, and a deep projecting hood over it.
     *
     * In the photograph these windows are grouped in twos and threes with solid wall between
     * the groups, not spread evenly over every bay: building them evenly is what made the
     * elevation read mechanical. Groups are therefore placed at explicit fractions of the
     * face, with the hoods at two different heights, matching the picture. */
    if (f > 2) continue;
    const winY = y0 + 1.05;
    const winHeight = 1.72;
    const groups = f === 1 ? [0.22, 0.62] : [0.30, 0.74];
    const wide = 2.6;
    for (const gz of groups) {
      const z = minZ + D * gz;
      // recessed window with a light frame and its grille, same kit as the front
      box(m.dark, faceX + dir * -0.02, winY + winHeight / 2, z, 0.16, winHeight, wide + 0.12);
      box(m.glass, faceX + dir * 0.04, winY + winHeight / 2, z, 0.05, winHeight - 0.08, wide - 0.02);
      for (const dz of [-wide / 2 + 0.06, 0, wide / 2 - 0.06]) {
        box(m.frameTone, faceX + dir * 0.06, winY + winHeight / 2, z + dz, 0.055, winHeight, 0.07);
      }
      box(m.frameTone, faceX + dir * 0.06, winY + winHeight / 2, z, 0.055, 0.07, wide);
      const bars = Math.max(9, Math.round(wide / 0.22));
      for (let i = 0; i <= bars; i++) {
        box(m.steel, faceX + dir * 0.20, winY + winHeight / 2, z - wide / 2 + (wide * i) / bars,
          0.028, winHeight + 0.06, 0.028);
      }
      box(m.steel, faceX + dir * 0.20, winY - 0.02, z, 0.03, 0.04, wide + 0.1);
      box(m.steel, faceX + dir * 0.20, winY + winHeight + 0.03, z, 0.03, 0.04, wide + 0.1);

      /* THE HOOD. This is the element that makes the elevation. It projects 0.95 m clear of
       * the wall, is wider than the opening by 0.5 m each side, 0.26 m thick, and has a
       * shadowed soffit — the photograph shows the underside clearly as a dark recess. */
      const hoodX = faceX + dir * 0.50;
      box(m.render, hoodX, winY + winHeight + 0.30, z, 1.00, 0.26, wide + 1.00);
      // a thin darker lip under the leading edge
      box(m.coping, faceX + dir * 0.94, winY + winHeight + 0.19, z, 0.14, 0.09, wide + 0.96);
      // and the little cheek walls that carry it back into the wall
      for (const dz of [-(wide / 2 + 0.44), wide / 2 + 0.44]) {
        box(m.render, faceX + dir * 0.48, winY + winHeight + 0.18, z + dz, 0.92, 0.24, 0.11);
      }
      // a small square light fitting on the soffit, as in the picture
      box(m.coping, faceX + dir * 0.82, winY + winHeight + 0.14, z + wide * 0.3, 0.22, 0.06, 0.22);
    }

    // the flat rendered wall behind all of it, plus the slab line under the floor
    box(m.render, faceX + dir * 0.03, y0 + floorH / 2, cz, 0.09, floorH, D);
    box(m.renderStained, faceX + dir * 0.04, y0 + 0.05, cz, 0.12, 0.10, D);
  }

  // ---- the parapet, with its coping, and the stained render that runs under it
  const topY = plinthH + floors * floorH;
  box(m.renderStained, faceX + dir * 0.08, topY + 0.55, cz, 0.16, 1.10, D);
  box(m.coping, faceX + dir * 0.12, topY + 1.13, cz, 0.34, 0.10, D + 0.2);
  // four patches where the render has fallen away, showing the grey below — from the photo
  for (const [pz, py, pw, ph] of [
    [0.30, 0.75, 2.6, 0.55], [0.55, 0.35, 3.4, 0.40],
    [0.72, 0.80, 1.8, 0.45], [0.16, 0.45, 1.4, 0.30]
  ] as Array<[number, number, number, number]>) {
    box(m.renderPatch, faceX + dir * 0.17, topY + py, minZ + D * pz, 0.03, ph, pw);
  }

  // ---- the rainwater pipe down the face, on the bracket line
  const pipeZ = minZ + D * 0.13;
  for (const f of [0, 1, 2]) {
    box(m.pipe, faceX + dir * 0.19, plinthH + f * floorH + floorH / 2, pipeZ, 0.10, floorH, 0.10);
  }
  for (const f of [0, 1, 2, 3]) {
    box(m.steel, faceX + dir * 0.13, plinthH + f * floorH + 0.2, pipeZ, 0.12, 0.05, 0.16);
  }
}

/* ------------------------------------------------------------------- build */

export function buildMechanicalCivilBlock(opts: MechCivilOpts): {
  group: THREE.Group; label: string; floorY: number; ceilY: number;
} {
  const { root, mats, rect } = opts;
  const floors = opts.floors ?? 4;
  const floorH = opts.floorH ?? 3.85;
  const plinthH = opts.plinthH ?? 0.45;
  const front = opts.front ?? 'south';

  const [minX, minZ, maxX, maxZ] = rect;
  const W = maxX - minX;
  const D = maxZ - minZ;
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  const bodyH = floors * floorH;
  const topY = plinthH + bodyH;

  const group = new THREE.Group();
  group.name = 'MechanicalCivilBlock';
  root.add(group);
  registerBlock({
    label: 'Mechanical + Civil Engineering (4F, one block)',
    rect, floors, kind: 'mech_civil_module'
  });

  /* --------------------------------------------------------------- materials */
  const brickA = new THREE.MeshStandardMaterial({ map: brickMap(2.3), roughness: 0.95 });
  const brickB = new THREE.MeshStandardMaterial({ map: brickMap(7.9, 0.4), roughness: 0.95 });
  const renderUp = new THREE.MeshStandardMaterial({ map: renderMap(3.1, 0), roughness: 0.94 });
  const renderLo = new THREE.MeshStandardMaterial({ map: renderMap(9.7, 1.2), roughness: 0.95 });
  const plinthMat = new THREE.MeshStandardMaterial({ map: plinthMap(5.1), roughness: 0.98 });
  const slabMat = new THREE.MeshStandardMaterial({ color: SLAB_BAND, roughness: 0.95 });
  const steelMat = new THREE.MeshStandardMaterial({ color: STEEL, roughness: 0.55, metalness: 0.55 });
  const steelDarkMat = new THREE.MeshStandardMaterial({ color: STEEL_DARK, roughness: 0.5, metalness: 0.6 });
  // MEASURED: the glass in the footage is a dirty grey-green haze you cannot see through,
  // catching the sky. Near-black glazing is what made the elevation read as punched holes.
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xa9b2ac, roughness: 0.62, metalness: 0.10
  });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xd9d6cb, roughness: 0.7 });
  /* THIS BLOCK'S GLAZING JOINS THE NIGHT GLOW.
   * Each building grew its own glass material, so registering only the four shared ones left
   * whole facades dark at night — the "not every building glows" report. A block's own glass
   * registers itself the moment it is built. */
  opts.mats.registerOpeningMaterial(glassMat, 0.95);
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2b2a27, roughness: 1 });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x5d6353, roughness: 0.85 });
  /* the stair's own stone: treads AND the masonry mass under them are this dark grey */
  const treadMat = new THREE.MeshStandardMaterial({ color: 0x62625c, roughness: 0.95 });
  /* THE LEFT FLANK's own palette (image-12): weathered white render, a dirtier version of it
   * for the parapet and the slab lines, its coping, the grey substrate that shows through the
   * patches where the render has fallen off, and a slim white pipe. */
  const flankRender = new THREE.MeshStandardMaterial({ map: renderMap(11.3, 0.6), roughness: 0.96 });
  const flankStained = new THREE.MeshStandardMaterial({ map: renderMap(7.1, 1.8), roughness: 0.97 });
  const flankCoping = new THREE.MeshStandardMaterial({ color: 0xe6e3d9, roughness: 0.9 });
  const flankPatch = new THREE.MeshStandardMaterial({ color: 0x9d9a90, roughness: 1.0 });
  const flankPipe = new THREE.MeshStandardMaterial({ color: 0xe8e4da, roughness: 0.8 });
  flankRender.userData.pbrName = 'plaster_white';
  flankRender.userData.pbrKeepMap = true;
  flankStained.userData.pbrName = '!plaster_algae';
  flankCoping.userData.pbrName = '!concrete_cast';
  flankPatch.userData.pbrName = '!plaster_algae';

  // pbr tags: the renders take their relief from the scan, the bricks keep their own colour
  brickA.userData.pbrName = '!plaster_worn';
  brickB.userData.pbrName = '!plaster_worn';
  renderUp.userData.pbrName = 'plaster_white';
  renderUp.userData.pbrKeepMap = true;
  renderLo.userData.pbrName = 'plaster_algae';
  renderLo.userData.pbrKeepMap = true;
  plinthMat.userData.pbrName = '!plaster_algae';
  slabMat.userData.pbrName = '!concrete_cast';
  steelMat.userData.pbrName = '!metal_painted';
  steelDarkMat.userData.pbrName = '!metal_painted';
  frameMat.userData.pbrName = '!metal_painted';

  /* ------------------------------------------------------------------ bakery */
  const b = new Bakery();
  const box = (
    mat: THREE.Material, x: number, y: number, z: number,
    w: number, h: number, d: number, ry = 0
  ) => {
    const g = unitBox(mat).clone();
    g.scale(w, h, d);
    worldUV(g, w, h, d, 2.0);
    b.add(g, x, y, z, ry);
  };
  const mass = (
    mat: THREE.Material, x: number, y: number, z: number,
    w: number, h: number, d: number
  ) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.userData.material = mat;
    worldUV(g, w, h, d, 2.0);
    b.add(g, x, y, z);
  };

  /* ------------------------------------------------------------------ plinth */
  const plinthOut = 0.35;
  mass(plinthMat, cx, plinthH / 2, cz, W + plinthOut * 2, plinthH, D + plinthOut * 2);
  box(slabMat, cx, plinthH + 0.04, cz, W + plinthOut * 2 + 0.10, 0.08, D + plinthOut * 2 + 0.10);

  /* ------------------------------------------------------------- the massing */
  // inner mass, one box per floor band so each floor can carry its own wall treatment
  // and so the window openings never show daylight through the block.
  for (const ex of [minX + 0.25, maxX - 0.25]) {
    mass(renderUp, ex, plinthH + bodyH / 2, cz, 0.5, bodyH, D);
  }

  /* BAY LAYOUT — MEASURED off f012 / f040 / f052.
   * One bay = one window + one brick spandrel under it + one pilaster between bays.
   * 3.15 m centre-to-centre, which over a 66 m front gives 20 bays: the footage pans past
   * more than thirty window columns with the front and the far side together, so the block
   * reads long and low rather than tall. */
  const BAY = 3.15;
  const nBays = Math.max(8, Math.round(W / BAY));
  const step = W / nBays;
  const pilW = 0.55;
  const pilProud = 0.34;

  const frontZ = front === 'south' ? minZ : maxZ;
  const backZ = front === 'south' ? maxZ : minZ;
  const frontDir = front === 'south' ? -1 : 1;
  const backDir = -frontDir;

  /* MEASURED off p2/f090 at 2x: the window sits just above the brick band and runs almost to
   * the slab, and the wall above it is WHITE. The previous proportions (sill 1.20, window
   * 1.30 high, brick above the head as well) turned the elevation into a grid of brick tiles
   * with windows punched in it, which is not what the building looks like. */
  const winW = 2.45;
  const winH = 1.62;

  /* THE STAIR'S POSITION. It has to be known before the core and the slabs are cast, because
   * both now have to be built round it. `stairXc` is the centre of the entrance bay on the
   * front face; the internal stair sits in a shaft immediately behind it, starting at the
   * front wall, so the turning door opens straight from the external landing into it. */
  /* MID-FACADE, ON THE CENTRE PILASTER LINE — not a fraction of the bay count.
   *
   * The user has said "the stairs are in the centre" three times and I read it as "the
   * entrance is a prominent central feature" while still placing it at 32% of the bays, which
   * is visibly off-centre on a 15-bay front. It is literally central: the flight runs up the
   * middle of the elevation, with the same number of bays either side of it. */
  const stairBayI = Math.floor(nBays / 2);
  const stairXc = minX + step * (stairBayI + 0.5);

  /* THE CORE IS SOLID — except for the stairwell. The block is a shell around a dark mass,
   * which is fine and cheap, but it means "put an internal stair inside" is impossible until
   * there is a hole for it to live in. So the core is cast as four pieces round a shaft,
   * and the shaft is the only place in the building you can be *inside* of. */
  const SHAFT_W = 4.3;                  // x span of the stairwell: two 1.55 m flights + well
  const SHAFT_D = 8.6;                  // z span: 2 x 1.68 m runs + 1.30 m half-landing + slack
  const shaftX0 = stairXc - SHAFT_W / 2, shaftX1 = stairXc + SHAFT_W / 2;
  // it reaches the front facade wall, so the turning door opens straight off the external
  // landing into the head of the stair, with no lobby in between
  const shaftZ0 = minZ + 0.5, shaftZ1 = shaftZ0 + SHAFT_D;
  {
    const ix0 = minX + 0.5, ix1 = maxX - 0.5;
    const iz0 = minZ + 0.5, iz1 = maxZ - 0.5;
    const midY = plinthH + bodyH / 2;
    // west of the shaft
    mass(darkMat, (ix0 + shaftX0) / 2, midY, cz, shaftX0 - ix0, bodyH, iz1 - iz0);
    // east of the shaft
    mass(darkMat, (shaftX1 + ix1) / 2, midY, cz, ix1 - shaftX1, bodyH, iz1 - iz0);
    // in front of it, and behind it
    mass(darkMat, stairXc, midY, (iz0 + shaftZ0) / 2, SHAFT_W, bodyH, shaftZ0 - iz0);
    mass(darkMat, stairXc, midY, (shaftZ1 + iz1) / 2, SHAFT_W, bodyH, iz1 - shaftZ1);
  }

  // the two long faces are built BAY BY BAY (below); the two ends are plain masses with
  // a couple of small windows, as the frames show.

  /* ---- the floor slabs, with the stair's bay LEFT OUT.
   *
   * A stair inside a block is only real if you can see up the well. Building each slab as
   * one box and putting a dark panel over it gives a painted stair, which is what the first
   * pass did. Each slab is therefore cast as two pieces either side of the stair bay, so
   * there is an actual hole through every floor exactly where the internal flight runs. */
  const STAIR_BAY_FRAC = 0.32;
  const holeBayI = stairBayI;
  const holeX0 = minX + step * holeBayI;         // full bay, for the facade band
  const holeX1 = holeX0 + step;
  for (let f = 1; f < floors; f++) {
    const slabY = plinthH + f * floorH;
    const sDepth = D - 0.4;
    const sZ0 = cz - sDepth / 2, sZ1 = cz + sDepth / 2;
    // west and east of the stairwell, full depth
    mass(slabMat, (minX + shaftX0) / 2, slabY, cz, shaftX0 - minX, 0.22, sDepth);
    mass(slabMat, (shaftX1 + maxX) / 2, slabY, cz, maxX - shaftX1, 0.22, sDepth);
    // and the two strips of floor in front of and behind the well — 2.0 m of it in front,
    // which is the landing you step onto through the turning door
    mass(slabMat, stairXc, slabY, (sZ0 + shaftZ0) / 2, SHAFT_W, 0.22, shaftZ0 - sZ0);
    mass(slabMat, stairXc, slabY, (shaftZ1 + sZ1) / 2, SHAFT_W, 0.22, sZ1 - shaftZ1);
  }

  /* ---- the elevation, floor by floor.
   * Ground floor: window sits higher in its bay, brick under the sill only 0.5 m.
   * Upper floors: brick spandrel rises to meet the slab band, window head just under it.
   * Every band is drawn as: brick spandrel, window row, white slab band, pilaster. */
  for (let f = 0; f < floors; f++) {
    const y0 = plinthH + f * floorH;
    const sillY = y0 + (f === 0 ? 1.00 : 0.96);
    const winMid = sillY + winH / 2;

    // ---- slab band under this floor (the heavy white line between storeys)
    if (f > 0) {
      // the band is split round the stair bay, like the slab it belongs to
      box(slabMat, (minX + holeX0) / 2, y0 - 0.02, cz, holeX0 - minX + 0.11, 0.22, D + 0.22);
      box(slabMat, (holeX1 + maxX) / 2, y0 - 0.02, cz, maxX - holeX1 + 0.11, 0.22, D + 0.22);
    }

    for (let i = 0; i < nBays; i++) {
      const bx = minX + step * (i + 0.5);
      // skip the entrance stair bay on the front face
      /* this MUST use the same index as `stairBayI` above. It hard-coded 0.32 while the
       * stair itself moved to the centre, so the entrance bay's wall treatments stayed on the
       * old bay and the centre bay had nothing built in it at all — which is why a black slot
       * appeared beside the new stair. */
      const stairBay = i === stairBayI;

      if (stairBay) {
        /* THE ENTRANCE BAY.
         *
         * The wall exists on every floor — ground floor solid rendered, first floor with the
         * door opening cut through it, second and up with the ordinary window. Before this,
         * the bay was skipped at ground and first floor, which is why every render of the
         * entrance had a black hole in the middle of the building: you were looking straight
         * into the dark core.
         *
         * The flight itself stands OUT in the forecourt and climbs to this wall; the door is
         * at the top of it. See the entrance section below. */
        if (f === 0 || f >= 2) {
          const spandrelH = sillY - y0;
          const above = y0 + floorH - (sillY + winH);
          if (f === 0) {
            mass(renderLo, bx, y0 + floorH / 2, frontZ + frontDir * 0.05, step - 0.05, floorH, 0.10);
            mass(brickA, bx, y0 + spandrelH * 0.5, frontZ + frontDir * 0.08,
              step - 0.05, spandrelH, 0.14);
          } else {
            mass(i % 3 === 1 ? brickB : brickA, bx, y0 + spandrelH / 2, frontZ + frontDir * 0.06,
              step - 0.05, spandrelH, 0.12);
            if (above > 0.02) {
              mass(renderUp, bx, sillY + winH + above / 2, frontZ + frontDir * 0.05,
                step - 0.05, above, 0.10);
            }
            buildWindow(b, front === 'south' ? 'south' : 'north', bx, winMid,
              frontZ + frontDir * 0.12,
              { glass: glassMat, frame: frameMat, steel: steelMat, slabBand: slabMat, dark: darkMat },
              winW, winH);
          }
        }
        /* f === 1 is left for the entrance section: it builds the wall round the door
         * opening so the opening is a real hole with a real head over it. */
      } else {
        const spandrelH = sillY - y0;
        const above = y0 + floorH - (sillY + winH);
        if (f === 0) {
          /* GROUND FLOOR: rendered piers with a brick band under the sill and a rendered band
           * over the head, exactly like the upper floors — f012 and f166 show the same
           * three-part rhythm on every floor. The only difference at ground level is the
           * deeper recess and the heavier grille. */
          mass(renderLo, bx, y0 + floorH / 2, frontZ + frontDir * 0.04, step - 0.05, floorH, 0.09);
          mass(i % 3 === 1 ? brickB : brickA, bx, y0 + spandrelH / 2, frontZ + frontDir * 0.08,
            step - 0.06, spandrelH, 0.14);
        } else {
          // upper floors: ONE brick band from the slab up to the sill, and WHITE above the
          // window head. That single change is what stops the elevation reading as tiling.
          mass(i % 3 === 1 ? brickB : brickA, bx, y0 + spandrelH / 2, frontZ + frontDir * 0.06,
            step - 0.05, spandrelH, 0.12);
          if (above > 0.02) {
            mass(renderUp, bx, sillY + winH + above / 2, frontZ + frontDir * 0.05,
              step - 0.05, above, 0.10);
          }
        }
        // the window itself
        buildWindow(b, front === 'south' ? 'south' : 'north', bx, winMid, frontZ + frontDir * 0.12,
          { glass: glassMat, frame: frameMat, steel: steelMat, slabBand: slabMat, dark: darkMat },
          winW, winH);
      }

      /* ---- THE BACK FACE IS NOT THE FRONT FACE.
       *
       * The video (1:02–2:04) walks the service side and it is much plainer: long stretches of
       * plain white render between the piers, brick only as a band low down, and windows in
       * only some bays rather than every one. Building it identical to the front — which is
       * what "the same language as the front, at every bay" produced — is the reason it reads
       * as a machine-made grid from behind.
       *
       * Each bay gets: a rendered panel, a brick band under the sill (on the bays that have a
       * window), and a window on roughly two bays in three. */
      {
        const spandrelH = sillY - y0;
        mass(f === 0 ? renderLo : renderUp, bx, y0 + floorH / 2, backZ + backDir * 0.04,
          step - 0.05, floorH, 0.09);
        if (i % 3 !== 2) {
          mass(i % 4 === 0 ? brickB : brickA, bx, y0 + spandrelH / 2, backZ + backDir * 0.08,
            step - 0.06, spandrelH, 0.13);
          buildWindow(b, front === 'south' ? 'north' : 'south', bx, winMid,
            backZ + backDir * 0.12,
            { glass: glassMat, frame: frameMat, steel: steelMat, slabBand: slabMat, dark: darkMat },
            winW - 0.35, winH);
        } else {
          // a wide flat panel of brick low down instead of a window, as the frames show
          mass(brickA, bx, y0 + spandrelH * 0.5, backZ + backDir * 0.08,
            step - 0.06, spandrelH * 1.1, 0.13);
        }
      }
    }

    // ---- pilasters: white, one per bay boundary, full height, crossing the slab bands
    for (let i = 0; i <= nBays; i++) {
      const px = Math.min(maxX - pilW / 2, Math.max(minX + pilW / 2, minX + step * i));
      mass(f === 0 ? renderLo : renderUp, px, y0 + floorH / 2, frontZ + frontDir * (pilProud / 2),
        pilW, floorH, pilProud);
      mass(f === 0 ? renderLo : renderUp, px, y0 + floorH / 2, backZ + backDir * (pilProud / 2),
        pilW, floorH, pilProud * 0.8);
    }
  }

  /* ------------------------------------------------------------- THE ENTRANCE
   *
   * REBUILT FROM THE USER'S OWN CROP OF THE FOOTAGE. Every previous pass invented something
   * here and all of it was fiction: a dog-leg, a fire escape, a canopy on columns with a board
   * across it, a landing slab on pillars with a rail round it. What the frame actually shows:
   *
   *   - The flight is IN THE FACADE'S PLANE, flush with the wall — not standing out in the
   *     forecourt on a masonry plinth. The wall either side of it runs straight past.
   *   - A straight flight, one run, ~13 risers, dark grey stone treads, going from the
   *     forecourt straight up to the first floor. No half-landing, no second flight.
   *   - At the top, in the wall, a tall OPENING closed by a vertical-bar grille gate: that is
   *     the door. Above it the wall carries on with the next storey's window.
   *   - A rendered parapet on the left of the landing only.
   *   - Steel handrails on both sides: a top rail with three thinner bars beneath it, on
   *     posts, with the rails turning out and down at the foot.
   *   - A bamboo pole at the foot.
   */
  const entranceW = step;
  const risers = 13;
  const rise = (floorH - plinthH) / risers;
  const going = 0.26;
  const stairProj = going * (risers - 1);   // it lands right at the wall, as shot
  const stairW = entranceW - 0.95;
  const stairX = stairXc;

  /* ---- THE FIRST-FLOOR WALL ROUND THE DOOR.
   * The bay is filled solid up to the door head, the door opening is cut through it, and the
   * wall carries on above — so the opening is a hole with a real reveal and a real head, not
   * a missing panel over the dark core. */
  {
    const f1y = plinthH + floorH;
    const bayW = step;
    const doorW = 1.62, doorH = 2.30;
    const doorX = stairX;
    // solid wall either side of the door, and above its head
    for (const sgn of [-1, 1]) {
      mass(renderUp, doorX + sgn * (bayW / 2 - (bayW / 2 - doorW / 2) / 2), f1y + floorH / 2,
        frontZ + frontDir * 0.05, bayW / 2 - doorW / 2, floorH, 0.14);
    }
    mass(renderUp, doorX, f1y + doorH + (floorH - doorH) / 2, frontZ + frontDir * 0.05,
      doorW, floorH - doorH, 0.14);
    // a brick band across the bay under the door head, as the frames show
    mass(brickA, doorX, f1y + 0.46, frontZ + frontDir * 0.10, doorW, 0.92, 0.12);
    // the reveal and the grille gate
    mass(darkMat, doorX, f1y + doorH / 2, frontZ + frontDir * 0.20, doorW, doorH, 0.10);
    for (let q = 0; q <= 12; q++) {
      box(steelDarkMat, doorX - doorW / 2 + 0.06 + ((doorW - 0.12) * q) / 12,
        f1y + doorH / 2, frontZ + frontDir * 0.26, 0.032, doorH - 0.10, 0.032);
    }
    for (const dy of [-0.52, 0.52]) {
      box(steelDarkMat, doorX, f1y + doorH / 2 + dy, frontZ + frontDir * 0.265,
        doorW - 0.10, 0.04, 0.04);
    }
    // a rendered head over the opening
    mass(renderUp, doorX, f1y + doorH + 0.10, frontZ + frontDir * 0.14, doorW + 0.30, 0.20, 0.26);
  }

  // ---- the flight, standing IN the plane of the wall
  /* Mid-grey, not near-black. At 0x50514c the flight rendered as one solid dark slab from
   * any camera below the landing, because all you see of a rising stair from underneath is
   * the stacked riser faces. The frames show it dark but with the treads clearly separated —
   * which needs the mass a couple of stops lighter than the shadow it sits in. */
  const stairStone = new THREE.MeshStandardMaterial({ color: 0x6a6b64, roughness: 0.96 });
  const landY = plinthH + floorH;
  /* THE FLIGHT RISES TOWARDS THE WALL.
   *
   * It was built the other way round — the tallest block nearest the forecourt, the shortest
   * against the wall — so from the front you saw one full-height rectangular face with every
   * step buried behind it, which is why three renders in a row showed a black slab instead of
   * a stair. r = 0 is now the riser against the wall (the tallest) and r = risers-1 the one at
   * the foot. */
  for (let r = 0; r < risers; r++) {
    const top = plinthH + rise * (risers - r);
    const zc = frontZ + frontDir * (going * (r + 0.5));
    const h = top - plinthH;
    mass(stairStone, stairX, plinthH + h / 2, zc, stairW, h, going + 0.02);
    // a pale nosing on the tread edge, and a lighter riser face below it, so the flight reads
    // as steps and not as a ramp
    box(new THREE.MeshStandardMaterial({ color: 0xb9bab2, roughness: 0.9 }),
      stairX, top - 0.015, zc + frontDir * going * 0.44, stairW - 0.02, 0.045, 0.075);
    box(new THREE.MeshStandardMaterial({ color: 0x7a7b74, roughness: 0.96 }),
      stairX, top - rise * 0.62, zc - frontDir * going * 0.46, stairW - 0.10, rise * 0.62, 0.02);
  }

  /* ---- the parapet on the LEFT of the landing only */
  mass(renderUp, stairX - entranceW / 2 + 0.28, landY + 0.50, frontZ + frontDir * 0.34,
    0.28, 1.00, 0.72);

  /* ---- steel handrails on both sides */
  for (const sgn of [-1, 1]) {
    const rx = stairX + sgn * (stairW / 2 + 0.06);
    for (let q = 0; q <= 6; q++) {
      const t = q / 6;
      const yTop = plinthH + 1.00 + (landY - plinthH - 1.00) * t;
      box(steelMat, rx, yTop - 0.42, frontZ + frontDir * (stairProj * t + going * 0.4),
        0.045, 0.90, 0.045);
    }
    for (let q = 0; q < 6; q++) {
      const t0 = q / 6, t1 = (q + 1) / 6;
      for (const lift of [0.92, 0.66, 0.40, 0.14]) {
        const y0r = plinthH + lift + (landY - plinthH - 1.00) * t0;
        const y1r = plinthH + lift + (landY - plinthH - 1.00) * t1;
        const z0r = frontZ + frontDir * (stairProj * t0 + going * 0.4);
        const z1r = frontZ + frontDir * (stairProj * t1 + going * 0.4);
        const len = Math.hypot(z1r - z0r, y1r - y0r);
        const g = unitBox(steelMat).clone();
        g.scale(0.036, 0.036, len);
        g.rotateX(-Math.atan2(y1r - y0r, Math.abs(z1r - z0r)));
        b.add(g, rx, (y0r + y1r) / 2, (z0r + z1r) / 2);
      }
    }
    // the run-out past the foot, turning down
    const zEnd = frontZ + frontDir * (stairProj + 0.85);
    for (const lift of [0.92, 0.66, 0.40, 0.14]) {
      box(steelMat, rx, plinthH + lift, zEnd, 0.036, 0.036, 1.7);
    }
    box(steelMat, rx, plinthH + 0.50, zEnd + frontDir * 0.85, 0.045, 1.00, 0.045);
  }

  // ---- the bamboo pole at the foot
  {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.035, 4.2, 6),
      new THREE.MeshStandardMaterial({ color: 0xc8b47a, roughness: 0.9 })
    );
    pole.rotation.z = Math.PI / 2;
    pole.rotation.y = 0.16;
    pole.position.set(stairX, 0.34, frontZ + frontDir * (stairProj + 0.5));
    group.add(pole);
  }

  /* --------------------------------------------------------------- the roof
   * The head sits directly over the internal stair's shaft, which is what a stair head is. */
  const boxW = 2.6, boxD = 3.4;
  const stairHeadX = stairXc;
  const stairHeadZ = (shaftZ0 + shaftZ1) / 2;
  /* THE ROOF IS OPEN OVER THE SHAFT. The stair head has to be a real one — you climb the
   * well through the fourth floor and step out into the head box, which needs a hole in the
   * roof, not a cap with a box sitting on it. Cast the deck as four pieces round it. */
  {
    const rz0 = minZ - 0.1, rz1 = maxZ + 0.1;
    mass(slabMat, (minX + shaftX0) / 2 - 0.05, topY + 0.10, cz, shaftX0 - minX, 0.20, rz1 - rz0);
    mass(slabMat, (shaftX1 + maxX) / 2 + 0.05, topY + 0.10, cz, maxX - shaftX1, 0.20, rz1 - rz0);
    mass(slabMat, stairXc, topY + 0.10, (rz0 + shaftZ0) / 2, SHAFT_W + 0.2, 0.20, shaftZ0 - rz0);
    mass(slabMat, stairXc, topY + 0.10, (shaftZ1 + rz1) / 2, SHAFT_W + 0.2, 0.20, rz1 - shaftZ1);
  }
  const parH = 0.85;
  for (const [w, d, px, pz] of [
    [W + 0.3, 0.25, cx, minZ - 0.05],
    [W + 0.3, 0.25, cx, maxZ + 0.05],
    [0.25, D + 0.3, minX - 0.05, cz],
    [0.25, D + 0.3, maxX + 0.05, cz]
  ] as Array<[number, number, number, number]>) {
    mass(renderUp, px, topY + 0.2 + parH / 2, pz, w, parH, d);
    box(slabMat, px, topY + 0.2 + parH + 0.04, pz, w + 0.08, 0.06, d + 0.08);
  }
  // terrace boards: tanks, a stair head, dish antennas — all visible in f034 / f120
  const tankMat = new THREE.MeshStandardMaterial({ color: 0x1f2428, roughness: 0.7 });
  const tank2Mat = new THREE.MeshStandardMaterial({ color: 0xb8b2a4, roughness: 0.85 });
  for (let k = 0; k < 3; k++) {
    const t = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.4, 1.8), k === 1 ? tank2Mat : tankMat);
    t.position.set(minX + W * (0.25 + k * 0.18), topY + 0.95, cz - 3);
    t.castShadow = true;
    group.add(t);
  }
  /* the stair head — moved over the real shaft. It used to sit at the east end of the roof,
   * 40 m from the stair, which is a lift machine room, not a stair head. */
  mass(renderUp, stairHeadX, topY + 1.2, stairHeadZ, boxW + 0.4, 2.0, boxD + 0.4);
  /* Its door, on the west face, facing the roof deck: a dark recess in a rendered surround so
   * the head reads as enterable from the roof rather than as a blank lift box. A whole
   * walk-through doorway is invisible from every camera you can reach — what you can see is
   * that the head sits over the shaft and that there is a way in. */
  {
    const faceX = stairHeadX - (boxW + 0.4) / 2 - 0.02;
    mass(renderUp, faceX, topY + 1.05, stairHeadZ, 0.10, 2.30, 1.70);
    mass(new THREE.MeshStandardMaterial({ color: 0x4e4b44, roughness: 0.9 }),
      faceX - 0.06, topY + 1.00, stairHeadZ, 0.06, 2.00, 1.15);
    mass(slabMat, faceX - 0.20, topY + 0.34, stairHeadZ, 0.40, 0.16, 1.45);   // threshold step
  }
  // the stock roof ladder deck (not a stair head) moved off the shaft
  box(slabMat, maxX - 5.0, topY + 2.7, cz + 2.0, 3.4, 0.14, 3.8);
  // dish antennas on short masts
  for (const [dx, dz] of [[-6, 4], [7, -2], [12, 5]] as Array<[number, number]>) {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.5, 6), steelDarkMat);
    mast.position.set(cx + dx, topY + 0.95, cz + dz);
    group.add(mast);
    const dish = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.55, 0.06, 14, 1, false, 0, Math.PI * 2),
      new THREE.MeshStandardMaterial({ color: 0xcfd2d0, roughness: 0.6, metalness: 0.3 })
    );
    dish.rotation.z = 0.9;
    dish.position.set(cx + dx, topY + 1.75, cz + dz);
    group.add(dish);
  }

  /* ------------------------------------------------------- AC condensers
   * One split unit per bay on both upper floors, sitting on the hood ledge, with the
   * white drain pipe that runs down the wall beside it — the frames show them on nearly
   * every bay, and they are a big part of why the elevation reads as "in use". */
  const acMat = new THREE.MeshStandardMaterial({ color: 0xd7d4cb, roughness: 0.72 });
  const acFan = new THREE.MeshStandardMaterial({ color: 0x9a9c98, roughness: 0.8 });
  /* The left flank, as its own elevation. See buildLeftFlank. */
  buildLeftFlank(b, box, {
    minX, minZ, maxZ, plinthH, floorH, floors,
    m: {
      render: flankRender,
      renderStained: flankStained,
      coping: flankCoping,
      renderPatch: flankPatch,
      pipe: flankPipe,
      glass: glassMat,
      steel: steelMat,
      dark: darkMat,
      frameTone: frameMat
    }
  });

  const pipeMat = new THREE.MeshStandardMaterial({ color: 0xe8e4da, roughness: 0.8 });
  for (let f = 1; f < floors; f++) {
    const y0 = plinthH + f * floorH;
    for (let i = 0; i < nBays; i++) {
      if (i % 3 === 2) continue;                 // not every bay
      const bx = minX + step * (i + 0.5) + step * 0.28;
      const ay = y0 + 1.35;
      const ac = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.58, 0.34), acMat);
      ac.position.set(bx, ay, frontZ + frontDir * 0.30);
      ac.castShadow = true;
      group.add(ac);
      const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.03, 12), acFan);
      fan.rotation.x = Math.PI / 2;
      fan.position.set(bx, ay, frontZ + frontDir * 0.49);
      group.add(fan);
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.6, 6), pipeMat);
      pipe.position.set(bx + 0.52, ay - 0.9, frontZ + frontDir * 0.16);
      group.add(pipe);
    }
  }
  // roof-level condensers on the back face, and the rain-water downpipes at every third bay
  for (let i = 0; i < nBays; i += 3) {
    const px = Math.min(maxX - 1.0, minX + step * i + 0.6);
    const dp = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.075, bodyH, 8),
      new THREE.MeshStandardMaterial({ color: 0xc6c2b6, roughness: 0.85 })
    );
    dp.position.set(px, plinthH + bodyH / 2, frontZ + frontDir * 0.17);
    dp.castShadow = true;
    group.add(dp);
  }

  /* ------------------------------------------------------------- THE BACK OF THE BUILDING
   *
   * p2/f126-f170 walk the service side, and it is not a blank wall:
   *
   *   - A REAR ENTRANCE: a rendered step up to a service door in a white surround, with a
   *     long lean-to steel canopy on four slim posts standing clear of the wall — the canopy
   *     is the thing you notice first, a flat open frame over the door and the taps.
   *   - Big terracotta brick panels on the returns between the windows, with a rendered
   *     band between them, and a small high window in one of them.
   *   - A roof rainwater pipe running down past the door, and a drain chamber at its foot.
   *   - A low dark-brick boundary wall 20 m further back, beyond the service yard.
   *
   * None of that was modelled at all; the previous back elevation was the same bay rhythm as
   * the front, which is why it read as "hallucinated". */
  {
    const backW = W;
    const backZ = maxZ;                            // the back face is the north one
    const bDir = 1;                                // outward
    const servX = minX + backW * 0.62;             // the service door, east of centre

    // ---- the lean-to canopy: four slim posts, an open frame on top
    const canW = 5.4, canD = 2.2;
    const canY = plinthH + 2.85;
    for (const dx of [-canW / 2 + 0.25, canW / 2 - 0.25]) {
      for (const dz of [0.35, canD - 0.25]) {
        box(steelMat, servX + dx, canY / 2, backZ + bDir * dz, 0.07, canY, 0.07);
      }
    }
    // the frame: perimeter angles plus three cross members, open in the middle
    for (const dz of [0.35, canD - 0.25]) {
      box(steelMat, servX, canY, backZ + bDir * dz, canW, 0.09, 0.07);
    }
    for (const dx of [-canW / 2 + 0.25, 0, canW / 2 - 0.25]) {
      box(steelMat, servX + dx, canY, backZ + bDir * (canD / 2), 0.07, 0.09, canD - 0.3);
    }
    // a shallow GI sheet panel over part of it, because it is a canopy and not a pergola
    box(new THREE.MeshStandardMaterial({ color: 0x9aa0a2, roughness: 0.55, metalness: 0.35 }),
      servX, canY + 0.10, backZ + bDir * (canD * 0.62), canW - 0.2, 0.05, canD * 0.60);

    // ---- the rear door, in a rendered surround, on two steps
    mass(renderUp, servX, plinthH + 1.24, backZ + bDir * 0.10, 1.72, 2.48, 0.22);
    mass(doorMat, servX, plinthH + 1.08, backZ + bDir * 0.20, 1.14, 2.14, 0.07);
    for (let q = 0; q < 6; q++) {
      box(steelDarkMat, servX - 0.45 + q * 0.18, plinthH + 1.08,
        backZ + bDir * 0.25, 0.026, 2.08, 0.026);
    }
    for (const [dy, w] of [[0.10, 2.1], [0.26, 1.7]] as Array<[number, number]>) {
      box(slabMat, servX, plinthH + dy, backZ + bDir * 0.55, w, 0.16, 0.9);
    }

    // ---- the rainwater pipe, and the drain chamber at its foot
    mass(steelDarkMat, servX + 2.1, plinthH + bodyH / 2, backZ + bDir * 0.20, 0.11, bodyH, 0.11);
    mass(slabMat, servX + 2.1, plinthH + 0.16, backZ + bDir * 0.55, 0.85, 0.32, 0.85);
  }

  /* ------------------------------------------------------------ the internal stair
   * The external flight lands on the first floor; this is the building's own stair, and
   * without it four storeys would have no way up. See the note above the entrance. */
  buildInternalStair(group, {
    x: stairXc, shaftZ0, frontDir, plinthH, floorH, floors, materials: {
      tread: slabMat, steel: steelMat, render: renderUp, dark: darkMat
    }
  });

  /* ------------------------------------------------------- flush the bakery */
  b.build(group);

  return { group, label: 'Mechanical + Civil Engineering (4F)', floorY: plinthH, ceilY: topY };
}
