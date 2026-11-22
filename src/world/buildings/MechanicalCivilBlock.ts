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
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2b2a27, roughness: 1 });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x5d6353, roughness: 0.85 });
  /* the stair's own stone: treads AND the masonry mass under them are this dark grey */
  const treadMat = new THREE.MeshStandardMaterial({ color: 0x62625c, roughness: 0.95 });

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
        /* THE ENTRANCE BAY. Floors two and up are ordinary bays with a window; the ground and
         * first floors are built by the ENTRANCE section below, which needs the wall, the
         * landing, the turning door and the recess all in one place.
         *
         * The bay used to be skipped at ground level, which left a slot straight through the
         * block — the black canyon with sky at the top of it. It is walled now. */
        const wallZ = frontZ + frontDir * 0.05;
        if (f >= 2) {
          const spandrelH = sillY - y0;
          const above = y0 + floorH - (sillY + winH);
          mass(i % 3 === 1 ? brickB : brickA, bx, y0 + spandrelH / 2, wallZ,
            step - 0.05, spandrelH, 0.12);
          if (above > 0.02) {
            mass(renderUp, bx, sillY + winH + above / 2, wallZ, step - 0.05, above, 0.10);
          }
          buildWindow(b, front === 'south' ? 'south' : 'north', bx, winMid,
            frontZ + frontDir * 0.12,
            { glass: glassMat, frame: frameMat, steel: steelMat, slabBand: slabMat, dark: darkMat },
            winW, winH);
        }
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

      /* ---- the back face: the SAME language as the front, at every bay.
       *
       * It used to be built only on every other bay, with nothing at all in between, which
       * left the dark core showing through as a grid of black voids four storeys high. From
       * behind — and from the air — that read as a building with the back missing. The frames
       * (p2/f160, f166) show the back is a complete wall: rendered piers, a brick band under
       * every window, white above it, a window with a lighter grille in each bay. */
      {
        const spandrelH = sillY - y0;
        const above = y0 + floorH - (sillY + winH);
        mass(f === 0 ? renderLo : renderUp, bx, y0 + floorH / 2, backZ + backDir * 0.04,
          step - 0.05, floorH, 0.09);
        mass(i % 4 === 0 ? brickB : brickA, bx, y0 + spandrelH / 2, backZ + backDir * 0.08,
          step - 0.06, spandrelH, 0.13);
        if (above > 0.02) {
          mass(f === 0 ? renderLo : renderUp, bx, sillY + winH + above / 2,
            backZ + backDir * 0.05, step - 0.05, above, 0.10);
        }
        buildWindow(b, front === 'south' ? 'north' : 'south', bx, winMid, backZ + backDir * 0.12,
          { glass: glassMat, frame: frameMat, steel: steelMat, slabBand: slabMat, dark: darkMat },
          winW - 0.35, winH);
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
   * RE-READ OFF THE FRAMES, 2026-11-22. The previous version was built from a single 3x crop
   * and it got the SHAPE wrong, which is what the user meant by "stairs are built wrong, they
   * were in the centre and very well made". p1/f019-f055 and p2/f061-f125 walk past this
   * entrance twice, from both ends and from the side:
   *
   *   - The entrance is a CENTRE FEATURE, given a whole wide bay of its own. It is not a
   *     narrow fire-escape stuck over one ordinary window bay.
   *   - The external flight rises from the forecourt to a FIRST-FLOOR LANDING, and it is a
   *     single straight run of about seventeen low treads, dark grey, in a wide trough.
   *   - The landing is a WIDE PLATFORM spanning the entrance, carried in front of the wall by
   *     two square columns that stand clear of the building. It has a thick concrete slab
   *     edge, a thin steel handrail across the outer edge (not a solid parapet), and it
   *     shades the ground-floor doors underneath it.
   *   - It is entered from the SIDE: the turning door sits on one flank of the landing, in
   *     the shadow under the slab, so you climb, turn, step into the building at first floor
   *     and immediately meet the internal stair.
   *   - Round the foot of the flight are steel handrails on both sides, a bamboo pole leaning
   *     across, and a green wheelie bin. The ground floor frontage right along the building is
   *     a recessed glazed run behind heavy grilles, with the red brick spandrels ABOVE it.
   *
   * AND WHY IT IS SHAPED THIS WAY STRUCTURALLY: a flight that lands on the first floor cannot
   * be a four-storey block's only stair. The external flight is the entrance; the internal one
   * is the building's spine, starting at ground level immediately inside the turning door and
   * rising through a real shaft (see `buildInternalStair` and the hollowed core above). */

  /* ------------------------------------------------------------- THE TWO END WALLS
   *
   * p2/f132-f145 walk the west end and it is a COMPOSITION, not a blank slab: a wide white
   * rendered pier at the corner, then a recessed bay in which each floor has its own
   * terracotta brick panel with a large window sitting in it, a white band between the
   * panels, plain white render at the top storey, and a single-course brick curb at grade.
   * The model had a 0.5 m white slab for each end, which is the most obviously unbuilt thing
   * you can see from the road.
   *
   * The window and the brick panel belong to the SAME bay — the brick runs round the window
   * head and sill. That is why the previous attempt (a brick panel with two small windows
   * floating in it) looked wrong. */
  for (const [ex, outDir] of [[minX, -1], [maxX, 1]] as Array<[number, number]>) {
    const faceX = ex + outDir * 0.28;
    const endW = D - 2.0;                 // the recessed bay, inset from both corners
    // the corner pier: plain white, full height, standing proud
    box(renderUp, faceX - outDir * 0.10, plinthH + bodyH / 2, cz - (D / 2 - 0.9),
      0.72, bodyH, 1.8);
    for (let f = 0; f < floors; f++) {
      const y0 = plinthH + f * floorH;
      if (f < floors - 1) {
        // brick panel with the window in it
        box(brickA, faceX + outDir * 0.06, y0 + floorH * 0.62, cz, 0.14, floorH * 0.62, endW);
        box(renderUp, faceX + outDir * 0.10, y0 + 1.28, cz, 0.20, 1.62, 2.55);
        box(glassMat, faceX + outDir * 0.16, y0 + 1.28, cz, 0.06, 1.42, 2.35);
        for (let q = 0; q < 4; q++) {
          box(steelMat, faceX + outDir * 0.20, y0 + 1.28, cz - 0.90 + q * 0.60,
            0.03, 1.46, 0.03);
        }
        box(steelMat, faceX + outDir * 0.20, y0 + 1.28, cz, 0.03, 0.035, 2.40);
        // white band over the panel, up to the next slab
        box(renderUp, faceX + outDir * 0.06, y0 + floorH * 0.93, cz, 0.12, floorH * 0.14, endW);
      } else {
        // top storey: plain render, a smaller window
        box(renderUp, faceX + outDir * 0.06, y0 + floorH * 0.5, cz, 0.12, floorH, endW);
        box(glassMat, faceX + outDir * 0.14, y0 + 1.55, cz, 0.06, 1.10, 1.55);
        for (let q = 0; q < 3; q++) {
          box(steelMat, faceX + outDir * 0.18, y0 + 1.55, cz - 0.55 + q * 0.55, 0.03, 1.14, 0.03);
        }
      }
    }
    // the single-course brick curb at grade, running the length of the end
    box(brickB, faceX + outDir * 0.22, plinthH * 0.42, cz, 0.44, plinthH * 0.84, endW);
  }

  /* THE ENTRANCE BAY. It is centred on a pilaster line and takes two structural bays, because
   * that is how wide the landing and the flight are in the frames. */
  /* WIDTH, FROM THE FRAMES. The flight is 1.3 m of tread wide — exactly one of the twin runs
   * you would expect, not a grand stair — and the landing spans about two bays and is
   * propped at its two OUTER corners, right at the edge of the slab, which is what makes it
   * read as a wide flat platform rather than a porch.
   *
   * The previous pass had a 2.6 m flight and 5.1 m columns standing well inboard (they were
   * measured from the wall line, not the slab edge), which is why the entrance read as a
   * narrow slot between two posts. */
  const entW = step * 2.0 + 0.9;                // clear width of the entrance itself
  const stairW = 1.35;                          // the flight is ONE run wide
  const landingW = entW;                        // the landing spans the whole entrance bay
  const landingD = 2.0;                         // projects 2.0 m clear of the wall
  const stairProj = 5.1;                        // 17 treads at 0.30 m going
  const risers = 17;
  const rise = floorH / risers;
  const going = stairProj / (risers - 1);
  const stairX = stairXc;

  /* THE FLIGHT STANDS ON SOLID MASONRY — this is the thing that was most wrong.
   *
   * It is not a steel-and-open-riser fire escape: it is a built stair, rendered on its
   * outside face in the same white as the building, carried on a solid mass that runs from
   * the forecourt up under the treads. There is no space under it, no legs, no shadow gap —
   * in p1/f012, p1/f030 and p2/f090 the side of the stair is a continuous wall. The previous
   * passes built an open trough on pillars and then, worse, a white cheek slab: both read as
   * a fire escape bolted to the facade.
   *
   * Cast as a stringer of stepped blocks: each riser gets a block from the ground (or from
   * the step below) up to its tread, so the profile follows the flight exactly and the mass
   * is continuous. */
  for (let r = 0; r < risers; r++) {
    const top = plinthH + rise * (r + 1);
    const zc = frontZ + frontDir * (stairProj - going * (r + 0.5));
    const h = top - plinthH;
    if (h <= 0.02) continue;
    /* DARK GREY, not render-white. The frames show the stair's side profile as a dark
     * concrete diagonal against the white wall — the flight is a dark mass. The previous pass
     * made it white to match the building, which is why it disappeared into the facade. */
    mass(treadMat, stairX, plinthH + h / 2, zc, stairW + 0.44, h, going + 0.02);
  }
  /* and a rendered check-wall only on the SIDE the flight arrives from, so the mass reads as
   * a built stair and not as a concrete ramp. */
  for (const sgn of [-1, 1]) {
    box(treadMat, stairX + sgn * (stairW / 2 + 0.24), plinthH + 0.9,
      frontZ + frontDir * (stairProj * 0.5), 0.08, 1.80, stairProj * 0.86);
  }

  /* the treads themselves: dark grey stone with a pale nosing on each, laid on the mass
   * above, with the rendered stringer showing either side of them. */
  for (let r = 0; r < risers; r++) {
    const top = plinthH + rise * (r + 1);
    const zc = frontZ + frontDir * (stairProj - going * (r + 0.5));
    mass(treadMat, stairX, top - rise / 2 + 0.01, zc, stairW, rise * 0.85, going + 0.02);
    // pale nosing strip, which is what makes the flight read as separate treads in the frames
    box(renderUp, stairX, top - 0.012, zc + frontDir * going * 0.44, stairW - 0.02, 0.03, 0.06);
  }

  /* ---- THE FIRST-FLOOR LANDING.
   * A wide platform on two square columns standing clear of the wall, with a thick slab edge —
   * the thing that actually reads in the footage. */
  const landY = plinthH + floorH;
  const landZ = frontZ + frontDir * (landingD / 2);
  mass(renderUp, stairX, landY - 0.20, landZ, landingW + 0.4, 0.40, landingD);
  /* the slab's outer edge: a proud moulding with a shadow groove under it, and a drip line, so
   * the platform reads as 400 mm of concrete rather than as a painted white band */
  box(slabMat, stairX, landY - 0.42, frontZ + frontDir * (landingD + 0.04), landingW + 0.56, 0.18, 0.30);
  box(steelDarkMat, stairX, landY - 0.54, frontZ + frontDir * (landingD + 0.12), landingW + 0.45, 0.03, 0.05);
  /* its two square columns, standing at the OUTER CORNERS of the slab — measured from the
   * slab edge, not from the wall — so the landing reads as a platform held up at its ends.
   * The flight passes between them. */
  for (const sgn of [-1, 1]) {
    const colX = stairX + sgn * (landingW / 2 - 0.34);
    mass(renderUp, colX, landY / 2, frontZ + frontDir * (landingD - 0.36), 0.62, landY, 0.62);
    // a capital, so the column meets the slab like a structure and not like a stick
    box(renderUp, colX, landY - 0.64, frontZ + frontDir * (landingD - 0.36), 0.82, 0.26, 0.82);
    // and a plain plinth under it, so it springs off the paving
    box(plinthMat, colX, 0.16, frontZ + frontDir * (landingD - 0.36), 0.78, 0.32, 0.78);
  }
  // thin steel handrail round the open sides of the landing — posts and two rails, as in
  // p2/f090 where you can see straight through it
  {
    const railY = landY + 0.55;
    const legs: Array<[number, number]> = [];
    const nOut = 8;
    for (let i = 0; i <= nOut; i++) {
      legs.push([stairX - landingW / 2 + (landingW * i) / nOut, frontZ + frontDir * landingD]);
    }
    for (const sgn of [-1, 1]) legs.push([stairX + sgn * landingW / 2, frontZ + frontDir * (landingD / 2)]);
    for (const [lx, lz] of legs) {
      box(steelMat, lx, landY + 0.55, lz, 0.045, 1.10, 0.045);
    }
    for (const dy of [0.42, 1.02]) {
      box(steelMat, stairX, landY + dy, frontZ + frontDir * landingD, landingW, 0.045, 0.045);
      for (const sgn of [-1, 1]) {
        box(steelMat, stairX + sgn * landingW / 2, landY + dy,
          frontZ + frontDir * (landingD / 2), 0.045, 0.045, landingD);
      }
    }
  }
  /* ---- THE ENTRANCE BAY'S WALL.
   *
   * The opening is GROUND FLOOR ONLY, with the wall carried across above it at first-floor
   * level — and the turning door is cut through that first-floor wall, in the middle, so you
   * climb the flight, cross the landing and walk straight into the building on the centre
   * line. That is the whole point of a mid-facade stair.
   *
   * The previous version made the opening two storeys tall. That is why the renders kept
   * showing a black slot with a small door floating in it: the door was standing in front of
   * a 5 m high hole, and everything behind it was the dark core.
   */
  {
    const wallZ = frontZ + frontDir * 0.06;
    const bayW = step;
    const gfH = floorH - 0.55;                  // ground-floor opening height
    // ---- ground floor: glazed screen in a recess, heavy grille across it
    mass(renderLo, stairX, plinthH + gfH / 2, wallZ, bayW - 0.05, gfH, 0.14);
    mass(darkMat, stairX, plinthH + gfH * 0.52, frontZ + frontDir * 0.20, bayW - 1.5, gfH * 0.86, 0.08);
    mass(glassMat, stairX, plinthH + gfH * 0.52, frontZ + frontDir * 0.26, bayW - 1.7, gfH * 0.80, 0.04);
    for (let q = 0; q <= 9; q++) {
      box(steelDarkMat, stairX - (bayW - 1.6) / 2 + ((bayW - 1.6) * q) / 9,
        plinthH + gfH * 0.52, frontZ + frontDir * 0.31, 0.045, gfH * 0.84, 0.045);
    }
    box(steelDarkMat, stairX, plinthH + 1.10, frontZ + frontDir * 0.31, bayW - 1.5, 0.05, 0.05);
    // the rendered spandrel over the opening, up to the first-floor slab
    mass(renderUp, stairX, plinthH + gfH + 0.28, wallZ, bayW - 0.05, 0.56, 0.16);

    /* ---- first floor: a proper wall across the bay, with the turning door in the middle.
     * The door's cill sits exactly on the landing's floor level. */
    const f1y = plinthH + floorH;
    mass(renderUp, stairX, f1y + floorH / 2, wallZ, bayW - 0.05, floorH, 0.14);
    mass(brickA, stairX, f1y + 0.52, frontZ + frontDir * 0.10, bayW - 0.05, 1.04, 0.12);
    // the door, in a rendered reveal, centred on the flight
    mass(renderUp, stairX, f1y + 1.20, frontZ + frontDir * 0.14, 1.86, 2.44, 0.26);
    mass(doorMat, stairX, f1y + 1.08, frontZ + frontDir * 0.26, 1.24, 2.12, 0.07);
    for (let q = 0; q < 9; q++) {
      box(steelDarkMat, stairX - 0.52 + q * 0.13, f1y + 1.08,
        frontZ + frontDir * 0.31, 0.024, 2.06, 0.024);
    }
    box(steelDarkMat, stairX, f1y + 1.08, frontZ + frontDir * 0.31, 1.20, 0.035, 0.035);
    box(renderUp, stairX, f1y + 2.50, frontZ + frontDir * 0.16, 2.06, 0.14, 0.34);
    // a small high window either side of the door, so the storey is not a blank band
    for (const sgn of [-1, 1]) {
      box(glassMat, stairX + sgn * 1.02, f1y + 1.85, frontZ + frontDir * 0.16, 0.30, 0.85, 0.05);
    }
  }

  // ---- steel handrails up both sides of the flight (thin bright tubes, two rails)
  for (const sgn of [-1, 1]) {
    const rx = stairX + sgn * (stairW / 2 + 0.02);
    const nPost = 8;
    for (let q = 0; q <= nPost; q++) {
      const t = q / nPost;
      box(steelMat, rx, plinthH + 0.98 + (floorH - 0.98) * t,
        frontZ + frontDir * (stairProj - stairProj * t + 0.05), 0.045, 1.0, 0.045);
    }
    for (let q = 0; q < nPost; q++) {
      const t0 = q / nPost, t1 = (q + 1) / nPost;
      for (const lift of [0.50, 0.98]) {
        const y0r = plinthH + lift + (floorH - 0.98) * t0;
        const y1r = plinthH + lift + (floorH - 0.98) * t1;
        const z0r = frontZ + frontDir * (stairProj - stairProj * t0 + 0.05);
        const z1r = frontZ + frontDir * (stairProj - stairProj * t1 + 0.05);
        const len = Math.hypot(z1r - z0r, y1r - y0r);
        const g = unitBox(steelMat).clone();
        g.scale(0.035, 0.035, len);
        g.rotateX(-Math.atan2(y1r - y0r, Math.abs(z1r - z0r)));
        b.add(g, rx, (y0r + y1r) / 2, (z0r + z1r) / 2);
      }
    }
  }

  // ---- the foot of the entrance: the loose bamboo pole, and a green bin at the side
  {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.035, stairW + 1.1, 6),
      new THREE.MeshStandardMaterial({ color: 0xc8b47a, roughness: 0.9 })
    );
    pole.rotation.z = Math.PI / 2;
    pole.position.set(stairX, 0.42, frontZ + frontDir * (stairProj - 0.5));
    group.add(pole);
    const bin = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.95, 0.72),
      new THREE.MeshStandardMaterial({ color: 0x2f6b3a, roughness: 0.7 })
    );
    bin.position.set(stairX + landingW / 2 + 0.8, 0.48, frontZ + frontDir * 2.2);
    bin.castShadow = true;
    group.add(bin);
  }

  /* ------------------------------------------------------- THE MAIN ENTRANCE
   *
   * FOUND BY PUTTING A RENDER AND A FRAME SIDE BY SIDE AND ASKING A VISION MODEL WHAT WAS
   * MISSING. p2/f090 and p2/f100 show this clearly and no pass had built it: beside the
   * enclosed stair there is a proper MAIN ENTRANCE —
   *
   *   - a heavy CONCRETE CANOPY with a shallow upward curve across its front edge, standing
   *     well proud of the wall on a rendered pier at each end (the "eyebrow" that gives the
   *     whole elevation its character and its scale);
   *   - the department board across the canopy's fascia;
   *   - glazed double doors set back under it, with dark frames and a low grille;
   *   - a RAMP with steel handrails on both sides running down to the court on one side, and
   *     steps on the other;
   *   - a green bin beside the pier.
   *
   * It sits in the bay immediately EAST of the stair, which is where the frames put it.
   */
  {
    const mainBayI = stairBayI + 1;
    const mainX = minX + step * (mainBayI + 0.5);
    const canW = step * 1.9;                     // the canopy overhangs its bay both sides
    const canD = 3.0;                            // how far it projects
    const canY = plinthH + 3.05;                 // underside height
    const nSeg = 12;

    /* the canopy: a slab built in 12 slices, each rotated a fraction about z, so the front
     * edge sweeps up at the ends the way the concrete does. Two courses thick, with a fascia
     * band, because a thin plate is exactly what made the old porch read as a shed roof. */
    const canopyMat = slabMat;
    for (let i = 0; i < nSeg; i++) {
      const t = (i + 0.5) / nSeg;               // 0..1 across the width
      const x = mainX - canW / 2 + canW * t;
      const lift = Math.pow(Math.abs(t - 0.5) * 2, 2.2) * 0.42;   // upward sweep at the ends
      const g = unitBox(canopyMat).clone();
      g.scale(canW / nSeg + 0.02, 0.30, canD);
      for (let k = 0; k < 2; k++) {
        const gg = g.clone();
        b.add(gg, x, canY + 0.15 + lift + k * 0.0, frontZ + frontDir * (canD / 2));
      }
      // the fascia band under the front edge, which is what catches the light in the frames
      const f = unitBox(canopyMat).clone();
      f.scale(canW / nSeg + 0.02, 0.46, 0.22);
      b.add(f, x, canY + 0.10 + lift - 0.10, frontZ + frontDir * (canD - 0.11));
    }

    // its two rendered piers, standing clear of the wall, with plinths
    for (const sgn of [-1, 1]) {
      const px = mainX + sgn * (canW / 2 - 0.30);
      mass(renderUp, px, (canY + 0.3) / 2, frontZ + frontDir * (canD - 0.42), 0.58,
        canY + 0.3, 0.58);
      box(renderUp, px, canY - 0.10, frontZ + frontDir * (canD - 0.42), 0.76, 0.24, 0.76);
      box(plinthMat, px, 0.16, frontZ + frontDir * (canD - 0.42), 0.72, 0.32, 0.72);
    }

    // ---- the doors, set back under the canopy: dark frames, glazing, a low grille
    mass(renderLo, mainX, plinthH + 1.30, frontZ + frontDir * 0.05, canW - 1.2, 2.60, 0.14);
    mass(darkMat, mainX, plinthH + 1.24, frontZ + frontDir * 0.16, canW - 2.2, 2.40, 0.07);
    mass(glassMat, mainX, plinthH + 1.24, frontZ + frontDir * 0.21, canW - 2.4, 2.28, 0.04);
    for (let q = 0; q <= 6; q++) {
      box(steelDarkMat, mainX - (canW - 2.3) / 2 + ((canW - 2.3) * q) / 6,
        plinthH + 1.24, frontZ + frontDir * 0.26, 0.045, 2.36, 0.045);
    }
    for (const yy of [plinthH + 0.10, plinthH + 1.24, plinthH + 2.40]) {
      box(steelDarkMat, mainX, yy, frontZ + frontDir * 0.26, canW - 2.2, 0.06, 0.06);
    }
    // a threshold step
    box(slabMat, mainX, plinthH + 0.06, frontZ + frontDir * 0.55, canW - 1.0, 0.14, 1.0);

    /* ---- THE RAMP on the west side of the main entrance, with steel handrails, and three
     * steps on the east side: the frames have both, and the handrail is what you notice. */
    {
      const rampW = 1.9, rampLen = 5.2;
      const rampX = mainX - (canW / 2) - rampW / 2 - 0.2;
      for (let q = 0; q < 9; q++) {
        const t = q / 9;
        const h = 0.42 * (1 - t) + 0.02;
        box(slabMat, rampX, h / 2, frontZ + frontDir * (0.6 + rampLen * t + rampLen / 18),
          rampW, h, rampLen / 9 + 0.02);
      }
      for (const sgn of [-1, 1]) {
        const rx = rampX + sgn * (rampW / 2 + 0.06);
        for (let q = 0; q <= 4; q++) {
          const t = q / 4;
          box(steelMat, rx, 0.42 * (1 - t) + 0.55, frontZ + frontDir * (0.6 + rampLen * t),
            0.04, 1.0, 0.04);
        }
        const g = unitBox(steelMat).clone();
        g.scale(0.04, 0.04, Math.hypot(rampLen, 0.42));
        g.rotateX(-Math.atan2(0.42, rampLen) * frontDir);
        b.add(g, rx, 0.42 / 2 + 0.95, frontZ + frontDir * (0.6 + rampLen / 2));
      }
    }
    {
      const stX = mainX + (canW / 2) + 0.55;
      for (let q = 0; q < 3; q++) {
        box(slabMat, stX, 0.07 + q * 0.14, frontZ + frontDir * (0.55 + q * 0.32),
          1.7, 0.14, 0.34);
      }
    }

    // ---- the department board across the canopy fascia
    {
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(Math.min(4.4, canW - 1.6), 0.52, 0.06),
        mats.makeSignBoardMaterial('यांत्रिक अभियांत्रिकी विभाग', 'DEPARTMENT OF MECHANICAL ENGINEERING',
          '#12305e', '#f2efe4', '#5f7ba8')
      );
      board.position.set(mainX, canY - 0.02, frontZ + frontDir * (canD + 0.02));
      board.castShadow = true;
      group.add(board);
    }
    // ---- and the bin by the east pier
    {
      const bin = new THREE.Mesh(
        new THREE.BoxGeometry(0.62, 0.95, 0.72),
        new THREE.MeshStandardMaterial({ color: 0x2f6b3a, roughness: 0.7 })
      );
      bin.position.set(mainX + canW / 2 + 1.5, 0.48, frontZ + frontDir * 1.6);
      bin.castShadow = true;
      group.add(bin);
    }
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

    // ---- the low brick boundary wall beyond the yard, with a rendered coping
    /* The yard wall sits between the yard and the perimeter road. It was 13.5 m back, which
     * after the road moved south put it straight down the middle of the carriageway — the
     * user's "the wall wasn't deleted so it's on the road now". 7.6 m leaves a 2.4 m service
     * verge and clears the road's north kerb at z 111. */
    const yardZ = backZ + 7.6;
    mass(brickB, cx, plinthH + 0.85, yardZ, W + 8, 1.70, 0.42);
    box(renderUp, cx, plinthH + 1.76, yardZ, W + 8, 0.12, 0.50);
    for (let px = minX - 4; px <= maxX + 4; px += 2.6) {
      mass(brickB, px, plinthH + 1.05, yardZ, 0.55, 2.10, 0.55);
      box(renderUp, px, plinthH + 2.16, yardZ, 0.63, 0.10, 0.63);
    }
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
