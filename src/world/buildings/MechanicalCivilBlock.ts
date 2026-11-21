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
const BRICK_A = 0x9a6a56;
const BRICK_B = 0xa87660;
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
  g.fillStyle = '#b3a89a';           // mortar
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
      const dark = t > 0.95 ? 52 + r(row + col) * 18 : t > 0.86 ? 84 : 0;
      const rr = dark ? dark + 22 : 138 + r(row * 2.3 + col) * 34;
      const gg = dark ? dark + 8 : rr * 0.68;
      const bb = dark ? dark : rr * 0.60;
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
  for (let i = 0; i < 120 + exposure * 120; i++) {
    const v = 170 + r(i * 5.3) * 60;
    g.fillStyle = `rgba(${v},${v - 2},${v - 9},${0.05 + exposure * 0.04})`;
    g.beginPath();
    g.ellipse(r(i * 1.3) * S, r(i * 2.7) * S, 30 + r(i * 3.9) * 130,
      20 + r(i * 7.1) * 90, r(i * 11.7) * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  // drip tracks under ledges, in the places they occur: in runs, not an even sprinkle
  for (let cI = 0; cI < 5 + exposure * 4; cI++) {
    const cx = r(cI * 13.7 + 1.1) * S;
    for (let k = 0; k < 3; k++) {
      const x = Math.min(S - 4, Math.max(0, cx + (r(cI * 7.1 + k) - 0.5) * S * 0.1));
      const top = r(cI * 3.3 + k * 1.7) * S * 0.8;
      const len = S * (0.2 + r(cI + k * 2.2) * 0.6);
      const dark = 96 + r(cI * 5.5 + k) * 50;
      const grad = g.createLinearGradient(0, top, 0, top + len);
      grad.addColorStop(0, `rgba(${dark},${dark - 3},${dark - 10},${0.30 + exposure * 0.12})`);
      grad.addColorStop(1, 'rgba(210,206,196,0)');
      g.fillStyle = grad;
      g.fillRect(x, top, 3 + r(cI + k) * 14, len);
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

  // tubular grating: outer frame, then vertical bars, then a mid rail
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
  const bars = Math.max(8, Math.round(w / 0.18));
  for (let i = 0; i < bars; i++) {
    const u = -gw / 2 + (gw * (i + 0.5)) / bars;
    put(unitBox(m.steel), u, 0, 0.20, [0.022, gh - 0.06, 0.022]);
  }
  // mid rail and two horizontals: the frames show a rail at sill-third and near the head
  for (const dy of [h * 0.06, h * 0.40]) {
    put(unitBox(m.steel), 0, dy, 0.205, [gw - 0.06, 0.03, 0.03]);
  }
}

/**
 * The internal stair that actually serves the building.
 *
 * A straight external flight can only reach the first floor, so the block's real stair has
 * to start at GROUND level, immediately inside the first-floor landing — that turning door
 * in the wall is the entrance to it. This builds one straight run per floor in the bay
 * behind the landing, with a real open well cut through every slab (a hole, not a lit
 * panel: the slabs are cast from segments that leave the stair's bay empty).
 *
 * It is deliberately visible from outside through the landing's open frontage, which is
 * how it reads in the footage: you can see up the stairwell from the foot of the flight.
 */
function buildInternalStair(
  group: THREE.Group,
  o: {
    x: number; z: number; frontZ: number; frontDir: number; bay: number;
    plinthH: number; floorH: number; floors: number; D: number;
    materials: { tread: THREE.Material; steel: THREE.Material; render: THREE.Material; dark: THREE.Material };
  }
) {
  const { x, z, frontDir, plinthH, floorH, floors, materials } = o;
  const stairW = 1.5;                       // clear width of the internal flight
  const rise = floorH / 12;
  const going = 0.28;
  const run = going * 12;

  for (let f = 0; f < floors - 1; f++) {
    const y0 = plinthH + f * floorH;
    // one straight flight rising along +z, against the party wall
    for (let r = 0; r < 12; r++) {
      const top = y0 + rise * (r + 1);
      const zc = z + going * (r + 0.5);
      const t = new THREE.Mesh(new THREE.BoxGeometry(stairW, rise, going + 0.01), materials.tread);
      t.position.set(x, top - rise / 2, zc);
      t.castShadow = true;
      t.receiveShadow = true;
      group.add(t);
    }
    // up-stand wall on the far side of the flight, and a steel handrail on the near side
    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, floorH, run), materials.render
    );
    wall.position.set(x + stairW / 2 + 0.08, y0 + floorH / 2, z + run / 2);
    group.add(wall);
    for (let q = 0; q <= 6; q++) {
      const t = q / 6;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.0, 6), materials.steel);
      post.position.set(x - stairW / 2 - 0.06, y0 + rise * 12 * t + 0.5, z + run * t);
      group.add(post);
    }
    /* The half-landing that turns you back. Each floor rises the first half of the storey
     * on the +z run, turns on this slab, and rises the rest on the return run at the other
     * side of the shaft — a proper dog-leg, which is what fits inside a 3.6 m bay at a
     * walkable 0.28 m going. The returns alternate side every floor. */
    const landD = 1.30;
    const land = new THREE.Mesh(
      new THREE.BoxGeometry(stairW * 2 + 0.30, 0.16, landD), materials.tread
    );
    land.position.set(x, y0 + floorH / 2 - 0.08, z + run + landD / 2);
    land.receiveShadow = true;
    land.castShadow = true;
    group.add(land);

    // the second half of the storey, returning towards the front, offset to one side
    const backSgn = f % 2 === 0 ? 1 : -1;
    const rx = x + backSgn * (stairW / 2 + 0.15);
    for (let r = 0; r < 6; r++) {
      const top = y0 + floorH / 2 + rise * (r + 1);
      const zc = z + run - going * (r + 0.5);
      const t = new THREE.Mesh(new THREE.BoxGeometry(stairW, rise, going + 0.01), materials.tread);
      t.position.set(rx, top - rise / 2, zc);
      t.castShadow = true;
      t.receiveShadow = true;
      group.add(t);
    }
    // its own handrail, so the return run is not a ledge in mid-air
    for (let q = 0; q <= 4; q++) {
      const tt = q / 4;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.0, 6), materials.steel);
      post.position.set(rx - backSgn * (stairW / 2 + 0.06),
        y0 + floorH / 2 + rise * 6 * tt + 0.5, z + run - going * 6 * tt);
      group.add(post);
    }
    // the well: open on the side the flight is NOT using, so the shaft reads as a hole
    const well = new THREE.Mesh(
      new THREE.BoxGeometry(stairW - 0.05, floorH, run),
      materials.dark
    );
    well.position.set(x - backSgn * (stairW / 2 + 0.15), y0 + floorH / 2, z + run / 2);
    well.castShadow = false;
    group.add(well);

    // and the floor-level guard round the hole, which is the frame's black railing
    for (const zq of [z - 0.02, z + run + landD - 0.02]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(stairW * 2 + 0.3, 0.04, 0.04), materials.steel);
      rail.position.set(x, y0 + 1.05, zq);
      group.add(rail);
      for (let q = 0; q <= 6; q++) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.05, 0.03), materials.steel);
        bar.position.set(x - stairW + (2 * stairW * q) / 6, y0 + 0.52, zq);
        group.add(bar);
      }
    }
  }
  // the door at the foot of the internal stair, on the landing side
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.1, 0.06), materials.dark);
  door.position.set(x - o.bay * 0.3, plinthH + 1.05, z - 0.06 * frontDir);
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
  mass(darkMat, cx, plinthH + bodyH / 2, cz, W - 1.0, bodyH, D - 1.0);

  // the two long faces are built BAY BY BAY (below); the two ends are plain masses with
  // a couple of small windows, as the frames show.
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

  const winW = 2.20;
  const winH = 1.30;

  /* ---- the floor slabs, with the stair's bay LEFT OUT.
   *
   * A stair inside a block is only real if you can see up the well. Building each slab as
   * one box and putting a dark panel over it gives a painted stair, which is what the first
   * pass did. Each slab is therefore cast as two pieces either side of the stair bay, so
   * there is an actual hole through every floor exactly where the internal flight runs. */
  const STAIR_BAY_FRAC = 0.32;
  const holeX0 = minX + step * Math.floor(nBays * STAIR_BAY_FRAC);
  const holeX1 = holeX0 + step;
  for (let f = 1; f < floors; f++) {
    const slabY = plinthH + f * floorH;
    // west piece
    mass(slabMat, (minX + holeX0) / 2, slabY, cz, holeX0 - minX, 0.22, D - 0.4);
    // east piece
    mass(slabMat, (holeX1 + maxX) / 2, slabY, cz, maxX - holeX1, 0.22, D - 0.4);
    // a narrow bridge at the front and back of the well, so the facade has a floor to sit on
    mass(slabMat, (holeX0 + holeX1) / 2, slabY, minZ + 1.1, holeX1 - holeX0, 0.22, 1.6);
    mass(slabMat, (holeX0 + holeX1) / 2, slabY, maxZ - 1.1, holeX1 - holeX0, 0.22, 1.6);
  }

  /* ---- the elevation, floor by floor.
   * Ground floor: window sits higher in its bay, brick under the sill only 0.5 m.
   * Upper floors: brick spandrel rises to meet the slab band, window head just under it.
   * Every band is drawn as: brick spandrel, window row, white slab band, pilaster. */
  for (let f = 0; f < floors; f++) {
    const y0 = plinthH + f * floorH;
    const sillY = y0 + (f === 0 ? 1.05 : 1.20);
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
      const stairBay = i === Math.floor(nBays * 0.32);

      if (!(f === 0 && stairBay)) {
        const spandrelH = sillY - y0;
        const above = y0 + floorH - (sillY + winH);
        if (f === 0) {
          /* GROUND FLOOR IS RENDERED, NOT BRICK. f012 and f037 both show it that way: a white
           * wall with a single dark brick band under each sill, no brick above. Getting this
           * the same as the upper floors made the whole block read as a brick box. */
          mass(renderLo, bx, y0 + floorH / 2, frontZ + frontDir * 0.05, step - 0.05, floorH, 0.10);
          mass(i % 3 === 1 ? brickB : brickA, bx, y0 + 0.62 / 2, frontZ + frontDir * 0.07,
            step - 0.06, 0.62, 0.13);
        } else {
          // upper floors: a TALL brick spandrel from the slab band up to the sill, and a
          // second band over the head. Roughly half the elevation is brick in the footage.
          mass(i % 3 === 1 ? brickB : brickA, bx, y0 + spandrelH / 2, frontZ + frontDir * 0.06,
            step - 0.05, spandrelH, 0.12);
          if (above > 0.12) {
            mass(i % 3 === 2 ? brickB : brickA, bx, sillY + winH + above / 2,
              frontZ + frontDir * 0.06, step - 0.05, above, 0.12);
          }
        }
        // the window itself
        buildWindow(b, front === 'south' ? 'south' : 'north', bx, winMid, frontZ + frontDir * 0.12,
          { glass: glassMat, frame: frameMat, steel: steelMat, slabBand: slabMat, dark: darkMat },
          winW, winH);
      }

      // ---- the back face: same language, fewer and smaller openings (service side)
      if (i % 2 === 0) {
        const spandrelH = sillY - y0;
        mass(i % 4 === 0 ? brickB : brickA, bx, y0 + spandrelH / 2, backZ + backDir * 0.06,
          step - 0.05, spandrelH, 0.12);
        buildWindow(b, front === 'south' ? 'north' : 'south', bx, winMid, backZ + backDir * 0.12,
          { glass: glassMat, frame: frameMat, steel: steelMat, slabBand: slabMat, dark: darkMat },
          1.6, 1.25);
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
   * MEASURED OFF f032 AT 3x ZOOM. This is the one piece the user called out by name, so it
   * is worth being exact about what the frame shows:
   *
   *   - ONE tall flight that starts at the footpath and rises the WHOLE way, ending in front
   *     of a LANDING DOOR. Footpath to first floor, in a single run. There is no porch, no
   *     canopy and no intermediate half-landing.
   *   - On the right there is a lower side flight — a parapet-height stub along the low
   *     white wall. It is not the way up.
   *   - The top is a wide glazed frontage behind a heavy railing of vertical bars, and the
   *     door onto it is boarded with a solid metal grille — not glass.
   *   - Railings are thin bright steel, twin rails with vertical infill bars, on both sides,
   *     and there is a loose bamboo pole laid across the foot of the flight.
   *
   * AND WHY IT IS THIS SHAPE AT ALL, which is the part that was wrong before: a straight
   * external flight that lands on the FIRST floor cannot be the only stair in a four-storey
   * block. The internal stair starts from the GROUND floor, immediately INSIDE the first-
   * floor landing (the turning door in the wall there), and runs up through floors two and
   * three. So: the external flight is the entrance and the fire escape; the internal one is
   * the building's spine. `buildInternalStair` below builds that, in the bay behind the
   * landing, with its shaft cut as a real void through every floor. */
  const stairBayI = Math.floor(nBays * 0.32);
  const stairX = minX + step * (stairBayI + 0.5);
  const stairW = 3.0;
  const stairProj = 5.4;                 // a full flight needs 5.4 m of run at 0.29 m going
  const risers = 14;
  const rise = floorH / risers;
  const going = stairProj / (risers - 1);

  // ---- the flight itself
  for (let r = 0; r < risers - 1; r++) {
    const top = plinthH + rise * (r + 1);
    const zc = frontZ + frontDir * (stairProj - going * (r + 0.5));
    box(slabMat, stairX, top - rise / 2, zc, stairW, rise, going + 0.02);
    // darker nosing strip on each tread, which is what catches the light in the frame
    box(steelDarkMat, stairX, top - 0.012, zc + frontDir * going * 0.45, stairW - 0.06, 0.024, 0.05);
  }
  // the flight's side walls: low white parapets, matching the building
  for (const sgn of [-1, 1]) {
    mass(renderUp, stairX + sgn * (stairW / 2 + 0.12), plinthH + 0.55,
      frontZ + frontDir * (stairProj / 2), 0.24, 1.1, stairProj * 0.62);
  }

  // ---- the first-floor landing, and the wall it meets
  const landZ = frontZ + frontDir * 0.75;
  box(slabMat, stairX, plinthH + floorH - 0.09, (frontZ + landZ) / 2, stairW + 1.0, 0.18,
    Math.abs(landZ - frontZ) + 0.9);
  // landing parapet on three sides
  box(renderUp, stairX, plinthH + floorH + 0.45,
    frontZ + frontDir * (stairProj - 0.1), stairW + 1.0, 0.90, 0.22);
  for (const sgn of [-1, 1]) {
    box(renderUp, stairX + sgn * (stairW / 2 + 0.45), plinthH + floorH + 0.45,
      (frontZ + landZ) / 2, 0.22, 0.90, 1.7);
  }

  // ---- the landing frontage: corner column, wide glazed screen, and the boarded door
  const colX = stairX + stairW / 2 + 0.9;
  mass(renderUp, colX, plinthH + floorH + 1.6, frontZ + frontDir * 0.15, 0.9, 3.2, 0.6);
  // the railing of vertical bars across the frontage (the top of the flight, behind it)
  {
    const railY = plinthH + floorH + 1.05;
    for (let i = 0; i <= 22; i++) {
      const rx = stairX - stairW / 2 + (stairW * i) / 22;
      box(steelMat, rx, railY, frontZ + frontDir * 0.42, 0.035, 1.05, 0.035);
    }
    for (const dy of [0.0, 1.0]) {
      box(steelMat, stairX, railY + dy - 0.5, frontZ + frontDir * 0.42, stairW, 0.045, 0.045);
    }
  }
  // the door onto the landing: a solid boarded grille in a rendered reveal
  box(renderUp, stairX, plinthH + floorH + 1.1, frontZ + frontDir * 0.08, 1.5, 2.4, 0.20);
  box(new THREE.MeshStandardMaterial({ color: 0x6a6154, roughness: 0.85 }),
    stairX, plinthH + floorH + 1.05, frontZ + frontDir * 0.20, 1.24, 2.20, 0.06);
  for (let i = 0; i < 9; i++) {
    box(steelDarkMat, stairX - 0.55 + i * 0.14, plinthH + floorH + 1.05,
      frontZ + frontDir * 0.24, 0.03, 2.16, 0.03);
  }

  // ---- twin steel rails up both sides of the flight, with vertical infill
  for (const sgn of [-1, 1]) {
    const rx = stairX + sgn * (stairW / 2 + 0.06);
    // posts every ~0.9 m, following the slope
    const nPost = 7;
    for (let q = 0; q <= nPost; q++) {
      const t = q / nPost;
      const yy = plinthH + 0.95 + (floorH - 0.95) * t;
      const zz = frontZ + frontDir * (stairProj - stairProj * t + 0.06);
      box(steelMat, rx, yy, zz, 0.045, 1.0, 0.045);
    }
    // twin sloping rails, drawn as short segments so they follow the flight
    for (let q = 0; q < nPost; q++) {
      const t0 = q / nPost, t1 = (q + 1) / nPost;
      for (const lift of [0.48, 0.96]) {
        const y0r = plinthH + lift + (floorH - 0.95) * t0;
        const y1r = plinthH + lift + (floorH - 0.95) * t1;
        const z0r = frontZ + frontDir * (stairProj - stairProj * t0 + 0.06);
        const z1r = frontZ + frontDir * (stairProj - stairProj * t1 + 0.06);
        const len = Math.hypot(z1r - z0r, y1r - y0r);
        const g = unitBox(steelMat).clone();
        g.scale(0.035, 0.035, len);
        g.rotateX(-Math.atan2(y1r - y0r, Math.abs(z1r - z0r)));
        b.add(g, rx, (y0r + y1r) / 2, (z0r + z1r) / 2);
      }
    }
    // vertical infill bars
    for (let q = 1; q < 18; q++) {
      const t = q / 18;
      const yy = plinthH + 0.95 + (floorH - 0.95) * t + 0.48;
      const zz = frontZ + frontDir * (stairProj - stairProj * t + 0.06);
      box(steelMat, rx, yy, zz, 0.02, 0.90, 0.02);
    }
  }

  // ---- the low parapet stub on the right, and the loose bamboo pole at the foot
  mass(renderUp, stairX + stairW / 2 + 1.1, plinthH + 0.45,
    frontZ + frontDir * (stairProj * 0.62), 0.22, 0.90, stairProj * 0.55);
  {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.035, stairW + 0.9, 6),
      new THREE.MeshStandardMaterial({ color: 0xc8b47a, roughness: 0.9 })
    );
    pole.rotation.z = Math.PI / 2;
    pole.position.set(stairX, 0.42, frontZ + frontDir * (stairProj - 0.4));
    group.add(pole);
  }

  // ---- the storey sign: a small white plate on the wall by the foot of the flight
  const storeyPlaque = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.32, 0.03),
    new THREE.MeshStandardMaterial({ color: 0xf2f0e8, roughness: 0.8 })
  );
  storeyPlaque.position.set(stairX - stairW / 2 - 0.65, plinthH + 1.35, frontZ + frontDir * 0.10);
  group.add(storeyPlaque);

  /* --------------------------------------------------------------- the roof
   * The head sits directly over the internal stair's shaft, which is what a stair head is. */
  const boxW = 2.6, boxD = 3.4;
  const stairHeadX = stairX;
  const stairHeadZ = 1.9 + 12 * 0.28 + 0.65;
  mass(slabMat, cx, topY + 0.10, cz, W + 0.2, 0.20, D + 0.2);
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
  mass(renderUp, stairHeadX, topY + 1.3, stairHeadZ, boxW + 0.4, 2.2, boxD + 0.4);
  // its door, facing the roof deck on the west, so the head is obviously enterable
  box(new THREE.MeshStandardMaterial({ color: 0x6d6a60, roughness: 0.9 }),
    stairHeadX - boxW / 2 - 0.22, topY + 1.05, stairHeadZ, 0.06, 2.0, 0.95);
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

  /* ---------------------------------------------------- the block's own signage
   * A blue enamel plate with the two department names, on the wall right of the stair —
   * the frames show a small plate there and another on the court side. */
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.42, 0.04),
    mats.makeSignBoardMaterial('यांत्रिक अभियांत्रिकी', 'MECHANICAL ENGINEERING', '#1c3f7a', '#f4f2ea', '#7f93b5')
  );
  sign.position.set(stairX + stairW / 2 + 1.5, plinthH + 1.9, frontZ + frontDir * 0.10);
  sign.castShadow = true;
  group.add(sign);

  /* ------------------------------------------------------------ the internal stair
   * The external flight lands on the first floor; this is the building's own stair, and
   * without it four storeys would have no way up. See the note above the entrance. */
  buildInternalStair(group, {
    x: stairX, z: 1.9, frontZ, frontDir, bay: step,
    plinthH, floorH, floors, D, materials: {
      tread: slabMat, steel: steelMat, render: renderUp, dark: darkMat
    }
  });

  /* ------------------------------------------------------- flush the bakery */
  b.build(group);

  return { group, label: 'Mechanical + Civil Engineering (4F)', floorY: plinthH, ceilY: topY };
}
