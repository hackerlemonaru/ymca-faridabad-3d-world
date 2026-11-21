import * as THREE from 'three';
import type { MaterialLibrary } from '../MaterialLibrary';
import { registerBlock } from '../BlockRegistry';

/**
 * VISHWAKARMA BHAWAN — Community College of Skill Development (B.Voc / D.Voc)
 * ==========================================================================
 * Rebuilt 2026-11-21 from `vishwakarma-bhawan-building-full-360-coverage-top-bottom-
 * full-building-shown.MOV`, 40 frames at /home/user/campus-frames/. Everything below that
 * says "MEASURED" is off those frames; everything that says "OLD" is what the previous
 * pass did and why it was wrong.
 *
 * THE LOOK, in one paragraph
 * --------------------------
 * A plain, cheap, four-storey institutional block: whitewash over plaster, gone grey and
 * black where water runs off it. There is no architectural decoration anywhere except
 *
 *   - a shallow COPING BAND over every window and over the floor at roof level;
 *   - WINDOW SURROUNDS that project about a hand's width, painted, and grimy on the head;
 *   - RECESSED shallow balconies on one flank, with solid white parapets and thin steel
 *     rails on top;
 *   - a PLINTH of painted render, ~0.6 m, that is green-black with algae and mud splash
 *     along its whole length, with a projecting red coping line at the top.
 *
 * The staining is not a tint. It is the subject: black damp blooming up from the plinth,
 * vertical brown-grey drip tracks under every window and every pipe, and a grey wash over
 * the hot faces. The previous pass used a white base with six grey blotches, which reads
 * as a clean building with a shadow on it.
 *
 * ORIENTATION — the correction that mattered, kept from the earlier pass
 * ---------------------------------------------------------------------
 * The GATE IS ON THE ROAD SIDE. `gate2_drive` (z 81.6 … 87.4) runs along the north face,
 * so the entrance porch, fire hose reel and notice boards are on z = maxZ.
 *
 * WHY THE GEOMETRY IS MERGED
 * --------------------------
 * This module used to emit ~700 individual meshes. Under the static batcher that is fine
 * per-frame, but it means every window is its own box and the elevation is made of
 * rectangles. Baking all the white cement/plaster pieces into ONE merged geometry and all
 * the frames into another (see `Bakery`) costs nothing at draw time and lets the window
 * be built the way the footage shows it: a projecting surround with a moulded lip, a
 * recessed reveal, a sill that drips, and a grille — 40-odd pieces, freely spent.
 */

export interface VishwakarmaOpts {
  root: THREE.Group;
  mats: MaterialLibrary;
  /** [minX, minZ, maxX, maxZ] */
  rect: [number, number, number, number];
  floors?: number;
  floorH?: number;
  plinthH?: number;
}

/* ------------------------------------------------------------------ measured */

// Window surround: the frames are yellow-tan/khaki in the footage (f019, f034), not the
// dark maroon plaster the earlier pass measured off a different, older block. #a68a5c is
// the mid-tone; the sunlit lit edge goes to ~#c8a870 and the shaded edge to ~#6b583a.
const FRAME = 0xa68a5c;
// Sills and the coping bands are the same cement render as the wall, only dirtier.
const CEMENT = 0xb9b3a5;
// The plinth's red coping line, measured under the north face at 2 m: #8d3a2c.
const COPING_RED = 0x8d3a2c;
// Rail steel.
const RAIL = 0x3b3b3c;

const WIN_W = 1.25;
const WIN_H = 1.55;
const WIN_SILL = 0.95;      // above the floor slab
const WIN_SPACING = 3.15;   // MEASURED f019: centre-to-centre, one per room bay
const BAND_H = 0.22;        // the coping/lintel band over each window
const SLAB_BAND = 0.55;     // the white band at each floor line

/* -------------------------------------------------------------- canvas maps */

/** Deterministic noise. */
function rnd(n: number, seed: number): number {
  const v = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

/**
 * Whitewashed plaster, stained.
 *
 * `exposure` scales the whole thing: 0 is the sheltered upper wall, 1 is the wall a metre
 * above grade, 2 is the plinth, which is green with algae. The stain is laid down in the
 * order it actually accumulates — broad grey wash, then vertical drip tracks under every
 * horizontal edge, then black damp creeping up from the bottom.
 */
function plasterMap(seed: number, exposure = 0): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const r = (n: number) => rnd(n, seed);

  // base: warm whitewash. The wall in the footage is still mostly WHITE — the grime is in
  // patches, not a wash over everything. This is the correction to the previous attempt,
  // which stained every square metre and read as a grey curtain.
  g.fillStyle = '#e3ded3';
  g.fillRect(0, 0, S, S);

  // 1. broad tonal drift — damp and sun, at a scale bigger than the wall detail
  for (let i = 0; i < 90 + exposure * 90; i++) {
    const v = 190 + r(i * 5.3) * 55;
    g.fillStyle = `rgba(${v},${v - 3},${v - 11},${0.07 + exposure * 0.045})`;
    g.beginPath();
    g.ellipse(r(i * 1.3) * S, r(i * 2.7) * S,
      60 + r(i * 3.9) * 190, 40 + r(i * 7.1) * 130,
      r(i * 11.7) * Math.PI, 0, Math.PI * 2);
    g.fill();
  }

  // 2. drip tracks. The real thing: a handful of long, soft, dirty runs, confined to a
  //    few places on the wall, each with a wet-looking head and a long fade.
  /* Stain sources, not an even sprinkle.
   *
   * A first attempt multiplied two randoms together for the x position, which piles every
   * run up against zero and left the other 95 % of the wall clean. Stains emanate from
   * PLACES — a window head, a pipe, a joint — so they are generated as a handful of clusters
   * with a couple of runs each a metre or two apart. */
  const clusters = 5 + Math.round(exposure * 5);
  const tracks = clusters * 3;
  for (let i = 0; i < tracks; i++) {
    const cluster = Math.floor(i / 3);
    const cx = r(cluster * 13.7 + 1.1) * S;
    const x = Math.min(S - 3, Math.max(0, cx + (r(i * 17.3) - 0.5) * S * 0.13));
    const top = r(i * 6.1) * S * 0.9;
    const len = S * (0.25 + r(i * 8.9) * 0.7);
    const wide = 6 + r(i * 4.3) * 46;
    const dark = 104 + r(i * 9.7) * 44;
    const grad = g.createLinearGradient(0, top, 0, top + len);
    grad.addColorStop(0, `rgba(${dark},${dark - 4},${dark - 12},${0.34 + exposure * 0.14})`);
    grad.addColorStop(0.35, `rgba(${dark + 26},${dark + 20},${dark + 6},${0.22 + exposure * 0.10})`);
    grad.addColorStop(1, 'rgba(214,209,198,0)');
    g.fillStyle = grad;
    g.fillRect(x, top, wide, len);
    // a thinner, darker core in the middle of each run
    const g2 = g.createLinearGradient(0, top, 0, top + len * 0.7);
    g2.addColorStop(0, `rgba(${dark - 24},${dark - 26},${dark - 30},${0.30 + exposure * 0.12})`);
    g2.addColorStop(1, 'rgba(200,196,186,0)');
    g.fillStyle = g2;
    g.fillRect(x + wide * 0.3, top, Math.max(2, wide * 0.18), len * 0.7);
  }

  // 3. black damp and algae, rising from grade — only on the lower walls and the plinth
  if (exposure > 0) {
    const h = S * (0.10 + exposure * 0.12);
    const grad = g.createLinearGradient(0, S, 0, S - h);
    grad.addColorStop(0, `rgba(30,33,27,${0.22 + exposure * 0.22})`);
    grad.addColorStop(0.5, `rgba(70,70,60,${0.10 + exposure * 0.10})`);
    grad.addColorStop(1, 'rgba(90,88,78,0)');
    g.fillStyle = grad;
    g.fillRect(0, S - h, S, h);
  }

  // 4. spatter and scuffs at hand height: a low, mottled band
  for (let i = 0; i < 260 + exposure * 320; i++) {
    const y = S * (0.62 + r(i * 7.7) * 0.38);
    const v = 120 + r(i * 8.8) * 90;
    g.fillStyle = `rgba(${v},${v - 4},${v - 14},${0.05 + exposure * 0.05})`;
    g.beginPath();
    g.ellipse(r(i * 1.9) * S, y, 4 + r(i * 2.8) * 26, 3 + r(i * 5.1) * 12, 0, 0, Math.PI * 2);
    g.fill();
  }

  // 5. grain
  for (let i = 0; i < 2000; i++) {
    const v = 196 + r(i * 1.7) * 55;
    g.fillStyle = `rgba(${v},${v - 2},${v - 8},0.04)`;
    g.fillRect(r(i * 3.1) * S, r(i * 4.7) * S, 1 + r(i * 5.5) * 3, 1 + r(i * 6.3) * 3);
  }

  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/**
 * The plinth: painted render, algae-green at the bottom, mud-splashed, peeling.
 * MEASURED f016/f019: a horizontal band of white paint over grey-green cement, flaking in
 * long horizontal scabs, with black water staining along the whole foot.
 */
function plinthMap(seed: number): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const r = (n: number) => rnd(n, seed);

  g.fillStyle = '#b8b3a4';
  g.fillRect(0, 0, S, S);
  // the bottom half is green-black: water, moss, oil
  const grad = g.createLinearGradient(0, S, 0, S * 0.35);
  grad.addColorStop(0, 'rgba(30,34,28,0.85)');
  grad.addColorStop(0.4, 'rgba(64,68,54,0.45)');
  grad.addColorStop(1, 'rgba(150,146,130,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  // peeling whitewash scabs, long and thin along the band
  for (let i = 0; i < 130; i++) {
    g.fillStyle = `rgba(228,225,214,${0.25 + r(i * 2.2) * 0.45})`;
    g.beginPath();
    g.ellipse(r(i * 3.3) * S, r(i * 4.4) * S * 0.75,
      10 + r(i * 5.5) * 70, 3 + r(i * 6.6) * 9, 0, 0, Math.PI * 2);
    g.fill();
  }
  // spatter from the ground
  for (let i = 0; i < 260; i++) {
    const y = S * (0.55 + r(i * 7.7) * 0.45);
    g.fillStyle = `rgba(${44 + r(i * 8.8) * 50},${42 + r(i * 9.9) * 44},${34},0.22)`;
    g.beginPath();
    g.arc(r(i * 1.9) * S, y, 1 + r(i * 2.8) * 5, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Vertical-bar security grille as a cut-out plane. Bars, not mesh. */
function grilleMap(): THREE.CanvasTexture {
  const W = 128;
  const H = 128;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, W, H);
  g.fillStyle = '#4a4744';
  const bars = 7;
  for (let i = 0; i < bars; i++) {
    const x = ((i + 0.5) / bars) * W;
    g.fillRect(x - 1.6, 0, 3.2, H);
  }
  for (const y of [8, H * 0.5, H - 8]) g.fillRect(0, y - 1.6, W, 3.2);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** The dark, dirty glazing behind every grille: no reflection, you cannot see in. */
function glassMap(): THREE.CanvasTexture {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  g.fillStyle = '#2b3033';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 40; i++) {
    const v = 34 + rnd(i, 4.4) * 22;
    g.fillStyle = `rgba(${v},${v + 4},${v + 6},0.22)`;
    g.fillRect(rnd(i * 2.2, 4.4) * S, rnd(i * 3.3, 4.4) * S,
      3 + rnd(i * 4.4, 4.4) * 20, 2 + rnd(i * 5.5, 4.4) * 12);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* --------------------------------------------------------------- the bakery */

/**
 * Accumulates transformed boxes and pushes them out as ONE merged geometry per material.
 *
 * The module is ~1500 boxes. As individual meshes that is 1500 draw-call candidates for
 * the batcher to chew on; merged, the whole building is five meshes and the boxes cost
 * about 36 triangles each. No normals/uv maths to get wrong here: `BoxGeometry` already
 * has all three, and applying a matrix to it is all that is needed.
 */
class Bakery {
  private buckets = new Map<THREE.BufferGeometry, THREE.Matrix4[]>();
  private m = new THREE.Matrix4();

  add(geo: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0) {
    this.m.makeRotationY(ry);
    this.m.setPosition(x, y, z);
    const list = this.buckets.get(geo);
    if (list) list.push(this.m.clone());
    else this.buckets.set(geo, [this.m.clone()]);
  }

  /** Merge every bucket and hand back one mesh per distinct geometry. */
  build(parent: THREE.Group, castShadow = true) {
    for (const [geo, mats] of this.buckets) {
      const positions: number[] = [];
      const normals: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];
      const v = new THREE.Vector3();
      const n = new THREE.Vector3();
      const nm = new THREE.Matrix3();
      const pos = geo.attributes.position;
      const nor = geo.attributes.normal;
      const uv = geo.attributes.uv;
      const idx = geo.index;
      for (const mat of mats) {
        const base = positions.length / 3;
        nm.getNormalMatrix(mat);
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(mat);
          positions.push(v.x, v.y, v.z);
          n.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
          normals.push(n.x, n.y, n.z);
          uvs.push(uv.getX(i), uv.getY(i));
        }
        if (idx) {
          for (let i = 0; i < idx.count; i++) indices.push(base + idx.getX(i));
        } else {
          for (let i = 0; i < pos.count; i++) indices.push(base + i);
        }
      }
      const merged = new THREE.BufferGeometry();
      merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      merged.setIndex(indices);
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, geo.userData.material as THREE.Material);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      parent.add(mesh);
    }
    this.buckets.clear();
  }
}

/**
 * Rewrite box UVs so one texture tile spans `tile` METRES, not one box face.
 *
 * This is the difference between staining and blancmange. Every piece here is a
 * BoxGeometry with 0..1 UVs, and the pieces are 0.1 m and 32 m across; mapping the canvas
 * once per face stretched a 40 mm drip track over a whole elevation and it read as a faint
 * grey wash. At 2.5 m/tile the tracks are the size the footage shows them.
 */
function worldUV(g: THREE.BufferGeometry, w: number, h: number, d: number, tile: number) {
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const su = Math.max(w, d) / tile;
  const sv = h / tile;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  }
  uv.needsUpdate = true;
}

/** One unit box per material, so the bakery can share geometry across every piece. */
const unitCache = new Map<THREE.Material, THREE.BoxGeometry>();
function unitBox(mat: THREE.Material): THREE.BoxGeometry {
  const hit = unitCache.get(mat);
  if (hit) return hit;
  const g = new THREE.BoxGeometry(1, 1, 1);
  g.userData.material = mat;
  unitCache.set(mat, g);
  return g;
}

/**
 * The stain that runs down the wall from under a window head.
 *
 * f019 and f027 are unambiguous about this: there is a dark, soft-edged run below every
 * head, every sill, and beside every downpipe, and it is the thing that makes the block
 * look like a 30-year-old building. A tiled noise canvas cannot line up with the window
 * rhythm, so each window gets its own quad with an alpha gradient, sized to the window.
 */
function stainMap(): THREE.CanvasTexture {
  const W = 64;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, W, H);
  // two overlapping runs, slightly offset, so a row of windows does not look stamped
  for (const [x0, w, a] of [[W * 0.22, W * 0.34, 0.55], [W * 0.55, W * 0.26, 0.35]]) {
    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, `rgba(58,56,50,${a})`);
    grad.addColorStop(0.45, `rgba(74,72,64,${a * 0.5})`);
    grad.addColorStop(1, 'rgba(90,88,80,0)');
    g.fillStyle = grad;
    g.fillRect(x0, 0, w, H);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ----------------------------------------------------------- window family */

type Face = 'north' | 'south' | 'east' | 'west';

/**
 * The window, as it is in the footage.
 *
 * Outward from the wall, in order: a RECESS (dark back panel, glazing, grille), then a
 * projecting SURROUND — jambs and a head, about 0.16 m proud, with a moulded lip at the
 * head — a SILL that projects 0.10 m further and has a drip groove under it, and a
 * slightly wider coping band standing over the whole thing. The surround and the sill are
 * what catch the sun and give the elevation its rhythm at f019 and f027.
 */
function buildWindow(
  b: Bakery,
  face: Face,
  across: number,
  y: number,
  wallAt: number,
  m: {
    frame: THREE.Material; cement: THREE.Material; glass: THREE.Material;
    grille: THREE.Material; dark: THREE.Material; stain: THREE.Material;
    floorHeight: number;
  },
  opts: {
    w?: number; h?: number; sill?: boolean; grille?: boolean;
    stains?: Bakery;
  } = {}
) {
  const w = opts.w ?? WIN_W;
  const h = opts.h ?? WIN_H;
  const dir = face === 'north' ? 1 : face === 'south' ? -1 : face === 'east' ? 1 : -1;
  const stainMaterial = m.stain;
  const floorHeight = m.floorHeight;
  const along = face === 'north' || face === 'south' ? 0.0 : 0.0;
  void along;

  // local frame: `u` runs across the face, `d` runs outward, `y` runs up.
  const put = (geo: THREE.BoxGeometry, u: number, dy: number, out: number, dims: [number, number, number]) => {
    const g = geo.clone();
    g.scale(face === 'north' || face === 'south' ? dims[0] : dims[2],
            dims[1],
            face === 'north' || face === 'south' ? dims[2] : dims[0]);
    worldUV(g, dims[0], dims[1], dims[2], 1.2);
    // position: north/south vary x, east/west vary z
    if (face === 'north' || face === 'south') b.add(g, across + u, y + dy, wallAt + dir * out);
    else b.add(g, wallAt + dir * out, y + dy, across + u);
  };

  const T = 0.16;              // surround projection
  const frameW = 0.14;         // surround width
  const outerW = w + frameW * 2;

  // ---- recess: dark back panel, glazing, vertical bars. Only 60 mm deep, but it is the
  //      contrast between this and the proud surround that reads as thickness.
  put(unitBox(m.dark), 0, 0, 0.02, [w, h, 0.05]);
  put(unitBox(m.glass), 0, 0, 0.045, [w - 0.05, h - 0.05, 0.02]);
  // timber sub-frame: head, sill, jambs, one mullion, one transom — cheap sliding windows
  for (const [u, dy, ww, hh] of [
    [0, h / 2 - 0.035, w - 0.05, 0.07],
    [0, -h / 2 + 0.035, w - 0.05, 0.07],
    [-w / 2 + 0.035, 0, 0.07, h - 0.05],
    [w / 2 - 0.035, 0, 0.07, h - 0.05],
    [0, 0, 0.045, h - 0.05],
    [0, h * 0.12, w - 0.05, 0.045]
  ] as Array<[number, number, number, number]>) {
    put(unitBox(m.frame), u, dy, 0.06, [ww, hh, 0.04]);
  }
  if (opts.grille !== false) {
    const bars = Math.max(4, Math.round(w / 0.16));
    for (let i = 0; i < bars; i++) {
      const u = -w / 2 + (w * (i + 0.5)) / bars;
      put(unitBox(m.grille), u, 0, 0.085, [0.022, h - 0.04, 0.022]);
    }
    for (const dy of [h * 0.3, -h * 0.1, -h * 0.38]) {
      put(unitBox(m.grille), 0, dy, 0.085, [w - 0.04, 0.022, 0.022]);
    }
    // two anchor straps
    for (const u of [-w / 2 + 0.06, w / 2 - 0.06]) {
      put(unitBox(m.grille), u, 0, 0.10, [0.05, h, 0.05]);
    }
  }

  // ---- surround: jambs + head, projecting T
  put(unitBox(m.frame), -(w / 2 + frameW / 2), 0, T / 2, [frameW, h + frameW, T]);
  put(unitBox(m.frame), w / 2 + frameW / 2, 0, T / 2, [frameW, h + frameW, T]);
  put(unitBox(m.frame), 0, h / 2 + frameW / 2, T / 2, [outerW, frameW, T]);
  // moulded lip on the head: wider, thinner, 40 mm further out than the surround face
  put(unitBox(m.frame), 0, h / 2 + frameW + 0.02, T + 0.02, [outerW + 0.10, 0.06, T + 0.04]);

  // ---- sill: projects further than the surround, and drips.
  if (opts.sill !== false) {
    put(unitBox(m.cement), 0, -(h / 2 + frameW / 2), T / 2 + 0.04, [outerW + 0.16, 0.07, T + 0.08]);
    put(unitBox(m.cement), 0, -(h / 2 + frameW + 0.035), T / 2 + 0.02, [outerW + 0.10, 0.05, T + 0.04]);
  }

  // ---- the damp run down the wall, from the coping head to just above the floor below
  if (opts.stains) {
    const sh = Math.min(floorHeight * 0.75, 2.4);
    const sw = outerW + 0.30;
    const q = new THREE.PlaneGeometry(sw, sh);
    q.userData.material = stainMaterial;
    const yMid = y + h / 2 + frameW + BAND_H - sh / 2 - 0.04;
    if (face === 'north' || face === 'south') {
      opts.stains.add(q, across, yMid, wallAt + dir * 0.012, face === 'south' ? Math.PI : 0);
    } else {
      opts.stains.add(q, wallAt + dir * 0.012, yMid, across,
        face === 'east' ? Math.PI * 0.5 : -Math.PI * 0.5);
    }
  }

  // ---- coping band over the head, on the wall, wider than the window
  put(unitBox(m.cement), 0, h / 2 + frameW + BAND_H / 2 + 0.09, 0.035, [outerW + 0.42, BAND_H, 0.07]);
  put(unitBox(m.cement), 0, h / 2 + frameW + BAND_H + 0.11, 0.05, [outerW + 0.48, 0.05, 0.10]);
}

/* ------------------------------------------------------------------- build */

export function buildVishwakarmaBhawan(opts: VishwakarmaOpts): { group: THREE.Group; label: string } {
  const { root, mats, rect } = opts;
  const floors = opts.floors ?? 4;
  const floorH = opts.floorH ?? 3.55;
  // MEASURED: the plinth is a painted band ~0.6 m with a red coping line on top.
  const plinthH = opts.plinthH ?? 0.62;

  const [minX, minZ, maxX, maxZ] = rect;
  const W = maxX - minX;
  const D = maxZ - minZ;
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  const bodyH = floors * floorH;
  const topY = plinthH + bodyH;

  const group = new THREE.Group();
  group.name = 'VishwakarmaBhawan';
  root.add(group);
  registerBlock({
    label: 'Vishwakarma Bhawan (CCSD) — custom module',
    rect, floors, kind: 'vishwakarma_module'
  });

  /* --------------------------------------------------------------- materials */
  const plasterUpper = new THREE.MeshStandardMaterial({
    map: plasterMap(3.1, 0), roughness: 0.95, metalness: 0
  });
  const plasterMid = new THREE.MeshStandardMaterial({
    map: plasterMap(5.3, 0.55), roughness: 0.96, metalness: 0
  });
  const plasterLower = new THREE.MeshStandardMaterial({
    map: plasterMap(7.7, 1.4), roughness: 0.97, metalness: 0
  });

  const plinthMat = new THREE.MeshStandardMaterial({
    map: plinthMap(11.3), roughness: 0.98, metalness: 0
  });

  const cementMat = new THREE.MeshStandardMaterial({ color: CEMENT, roughness: 0.95, metalness: 0 });
  const frameMat = new THREE.MeshStandardMaterial({ color: FRAME, roughness: 0.78, metalness: 0.02 });
  const copingMat = new THREE.MeshStandardMaterial({ color: COPING_RED, roughness: 0.86 });
  const railMat = new THREE.MeshStandardMaterial({ color: RAIL, roughness: 0.5, metalness: 0.45 });
  // MEASURED f019: you can see the sky and the opposite wall in the glass — it is dirty
  // but not black. A near-black panel is what made the elevation read as a punched card.
  const glassMat = new THREE.MeshStandardMaterial({
    map: glassMap(), color: 0x646a70, roughness: 0.7, metalness: 0.12
  });
  const grilleMat = new THREE.MeshStandardMaterial({
    map: grilleMap(), transparent: true, alphaTest: 0.35, roughness: 0.6, metalness: 0.4,
    side: THREE.DoubleSide
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2c2925, roughness: 1 });
  const soffitMat = new THREE.MeshStandardMaterial({ color: 0x8d887c, roughness: 1 });
  soffitMat.userData.pbrName = '!concrete_cast';
  const lightMat = new THREE.MeshStandardMaterial({
    color: 0xf6efe0, emissive: 0xffe8c4, emissiveIntensity: 1.1, roughness: 0.5
  });
  const stainMat = new THREE.MeshBasicMaterial({
    map: stainMap(), transparent: true, opacity: 0.62, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    toneMapped: true, side: THREE.DoubleSide
  });
  // stains are a lighting-independent darkening of the wall; basic material with alpha
  // keeps them from glowing under the sun like a decal on a mirror.
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x3f2b1d, roughness: 0.7 });
  const graniteMat = new THREE.MeshStandardMaterial({ color: 0x2a2321, roughness: 0.35, metalness: 0.06 });

  /* ---- photoscanned surfaces (tags read by PbrLibrary.applyTagged) ---- */
  /* pbrKeepMap is essential here, not a detail.
   *
   * Without it PbrLibrary.apply replaces the material's map with the scan's albedo, and the
   * damp, the drip tracks and the algae — which are painted into these canvases from the
   * footage — are thrown away at boot. The building then renders as a clean white block
   * with the scan's faint mottling, which is precisely what the previous pass looked like.
   * The scan is still wanted for its NORMAL and ROUGHNESS. So: keep the canvas albedo, take
   * the relief. */
  plasterUpper.userData.pbrName = 'plaster_white';
  plasterUpper.userData.pbrKeepMap = true;
  plasterMid.userData.pbrName = 'plaster_white';
  plasterMid.userData.pbrKeepMap = true;
  plasterLower.userData.pbrName = 'plaster_algae';
  plasterLower.userData.pbrKeepMap = true;
  plinthMat.userData.pbrName = 'plaster_algae';
  plinthMat.userData.pbrKeepMap = true;
  // '!' = relief only, so the authored cement grey survives.
  cementMat.userData.pbrName = '!concrete_cast';
  // '!' = take the scan's relief, keep the authored khaki. Without the prefix the
  // painted-metal scan's rust blotches multiply onto the frames as orange patches.
  frameMat.userData.pbrName = '!metal_painted';
  copingMat.userData.pbrName = 'plaster_fine';
  copingMat.userData.pbrKeepColor = true;
  graniteMat.userData.pbrName = 'granite';
  graniteMat.userData.pbrKeepColor = true;

  const winMats = {
    frame: frameMat, cement: cementMat, glass: glassMat, grille: grilleMat, dark: darkMat,
    stain: stainMat, floorHeight: floorH
  };

  /* ----------------------------------------------------------------- bakery */
  const b = new Bakery();
  // helper: box(centre, size, material)
  const box = (
    mat: THREE.Material,
    x: number, y: number, z: number,
    w: number, h: number, d: number,
    ry = 0
  ) => {
    const g = unitBox(mat).clone();
    g.scale(w, h, d);
    worldUV(g, w, h, d, 3.4);
    b.add(g, x, y, z, ry);
  };
  /** A box given its own material instance that is NOT shared (textured masses). */
  const mass = (
    mat: THREE.Material,
    x: number, y: number, z: number,
    w: number, h: number, d: number
  ) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.userData.material = mat;
    worldUV(g, w, h, d, 3.4);
    b.add(g, x, y, z);
  };

  /* ------------------------------------------------------------------ plinth */
  const plinthOut = 0.45;
  mass(plinthMat, cx, plinthH / 2, cz, W + plinthOut * 2, plinthH, D + plinthOut * 2);
  // the red coping line round the top of the plinth — the one piece of colour on the base
  box(copingMat, cx, plinthH + 0.03, cz, W + plinthOut * 2 + 0.14, 0.07, D + plinthOut * 2 + 0.14);
  // tiled/painted walk surface on top of the plinth
  box(cementMat, cx, plinthH + 0.07, cz, W + plinthOut * 2 - 0.06, 0.03, D + plinthOut * 2 - 0.06);

  /* ------------------------------------------------------------------- walls */
  const wallT = 0.30;

  /* ---- the three faces that are not the road: solid masses, plain.
   * The north face is built separately below because it has to have REAL HOLES in it —
   * the recessed balconies were the single worst thing in the previous pass, because a
   * tray bolted onto a flat wall with a black panel behind it reads as a tray bolted onto
   * a flat wall, no matter how it is coloured. */
  mass(plasterMid, cx, plinthH + floorH / 2, cz, W - 2.4, floorH, D);
  mass(plasterUpper, cx, plinthH + floorH + (bodyH - floorH) / 2, cz, W - 2.4, bodyH - floorH, D);
  // side walls, so the north mass can be cut to pieces around the openings
  for (const sx of [minX + 0.3, maxX - 0.3]) {
    mass(plasterUpper, sx, plinthH + bodyH / 2, cz, 0.6, bodyH, D - 0.6);
  }
  // The interior: a dark box, so a balcony void never shows daylight through the building.
  box(darkMat, cx, plinthH + bodyH / 2, cz, W - 1.4, bodyH - 0.1, D - 0.8);

  /* ---- floor bands: the two-tone the footage shows at every slab level.
   * MEASURED f007/f019: a hard shadow line at each floor, then a 0.35-0.55 m lighter band
   * of fresh paint below it, then the wall again. This is a painted band on the wall, not a
   * projecting slab — on the road face only the top floor shows any projection at all. */
  for (let f = 1; f < floors; f++) {
    const y = plinthH + f * floorH;
    box(cementMat, cx, y - 0.03, cz, W + 0.06, 0.06, D + 0.06);       // shadow drip line
    box(cementMat, cx, y - 0.03 - SLAB_BAND / 2, cz, W + 0.04, SLAB_BAND, D + 0.04);
  }
  /* ---- roof: flat deck, and a PARAPET RING round it.
   * The previous pass built one 0.9 m slab covering the whole roof plan, so from the air
   * the block was a white box with a white lid. It is a flat roof with a plain rendered
   * parapet, a projecting coping, two water tanks and a stair head — nothing more. */
  box(cementMat, cx, topY + 0.10, cz, W - 0.2, 0.20, D - 0.2);          // deck
  for (const [w, d, px, pz] of [
    [W + 0.16, 0.22, cx, minZ - 0.02],
    [W + 0.16, 0.22, cx, maxZ + 0.02],
    [0.22, D + 0.16, minX - 0.02, cz],
    [0.22, D + 0.16, maxX + 0.02, cz]
  ] as Array<[number, number, number, number]>) {
    box(cementMat, px, topY + 0.55, pz, w, 0.90, d);                     // parapet
    box(copingMat, px, topY + 1.02, pz, w + 0.10, 0.08, d + 0.10);       // coping
  }
  // rainwater tanks and the stair head, both visible in the aerial frames
  for (const [tx, tz] of [[minX + 5.5, cz - 2.2], [minX + 8.2, cz + 1.6]] as Array<[number, number]>) {
    const tank = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.5, 1.9), new THREE.MeshStandardMaterial({
      color: 0x22262a, roughness: 0.72
    }));
    tank.position.set(tx, topY + 0.95, tz);
    tank.castShadow = true;
    group.add(tank);
  }
  box(plasterUpper, maxX - 4.2, topY + 1.3, cz, 3.0, 2.3, 3.4);          // stair head
  box(cementMat, maxX - 4.2, topY + 2.5, cz, 3.3, 0.14, 3.7);            // its slab

  /* ---------------------------------------------------------------- windows */
  const bays = Math.max(4, Math.round(W / WIN_SPACING));
  const step = W / bays;
  const faces: Array<{ face: Face; at: number; len: number; n: number; start: number }> = [
    { face: 'north', at: maxZ, len: W, n: bays, start: minX },
    { face: 'south', at: minZ, len: W, n: bays, start: minX },
    { face: 'east', at: maxX, len: D, n: Math.max(2, Math.round(D / WIN_SPACING)), start: minZ },
    { face: 'west', at: minX, len: D, n: Math.max(2, Math.round(D / WIN_SPACING)), start: minZ }
  ];

  // North (road) face: the entrance bay on the ground floor, balconies above.
  const entranceBay = Math.floor((bays - 1) / 2);
  const balconyBays = new Set<number>([1, 2].filter((i) => i < bays && i !== entranceBay));

  const sillY = (f: number) => plinthH + f * floorH + WIN_SILL + WIN_H / 2;
  // the entrance is centred in its bay; its x is needed by the elevation above, the porch
  // and the signage below, so it is defined here rather than with the porch.
  const entX = minX + step * (entranceBay + 0.5);

  for (const fc of faces) {
    const n = fc.n;
    const st = fc.len / n;
    for (let f = 0; f < floors; f++) {
      for (let i = 0; i < n; i++) {
        const ac = fc.start + st * (i + 0.5);
        // keep the corners clear
        const edge = Math.min(ac - fc.start, fc.start + fc.len - ac);
        if (edge < 1.25) continue;
        // The entrance bay and its two neighbours are blank wall on the ground floor: that
        // is where the door, the granite portal and the housekeeping boards are (f013),
        // and a window behind a notice board is what made the last pass look pasted on.
        if (fc.face === 'north' && f === 0 && Math.abs(i - entranceBay) <= 1) continue;
        // the west face has fewer openings: the footage (f007) shows long blank stretches
        if (fc.face === 'west' && i % 2 === 1) continue;
        // the east flank is where the balconies are; windows sit behind them
        buildWindow(b, fc.face, ac, sillY(f), fc.at, winMats, { stains: b });
      }
    }
  }

  /* ------------------------------------------------------------- balconies */
  /* MEASURED f007/f010/f031: shallow RECESSED balconies, one per bay, on the EAST flank —
   * two bays, all three upper floors, each with a solid white parapet about a metre high
   * and a thin dark steel rail over it, and a deep shadow under the slab above. The
   * previous pass ran one continuous balcony the full width of the north face, which the
   * footage does not show. */
  /* ---- the road elevation, built as piers around real openings.
   * The mass above leaves the whole north strip inside x -150 .. -118 as one slab; the
   * balcony bays are then cut by NOT drawing wall there, which means the face is built
   * bay by bay: a pier between every pair of openings, a spandrel over the windows, and
   * nothing at all where a balcony void is. */
  for (let f = 0; f < floors; f++) {
    const y0 = plinthH + f * floorH;
    let cursor = minX;
    const voids: Array<[number, number]> = [];
    if (f === 0) {
      // ground floor: no balcony voids, but the DOORWAY is a real opening, cut only as
      // wide as the granite portal so the portal covers its edges.
      voids.push([entX - 1.22, entX + 1.22]);
    } else {
      for (const bayIdx of balconyBays) {
        const ac = minX + step * (bayIdx + 0.5);
        voids.push([ac - step * 0.36, ac + step * 0.36]);
      }
    }
    voids.sort((a, bb) => a[0] - bb[0]);
    for (const [vx0, vx1] of voids) {
      if (vx0 > cursor) {
        const w = vx0 - cursor;
        box(f <= 1 ? plasterMid : plasterUpper, cursor + w / 2, y0 + floorH / 2,
            maxZ - 0.16, w, floorH, 0.32);
      }
      cursor = vx1;
    }
    if (cursor < maxX) {
      const w = maxX - cursor;
      box(f <= 1 ? plasterMid : plasterUpper, cursor + w / 2, y0 + floorH / 2,
          maxZ - 0.16, w, floorH, 0.32);
    }
  }

  /* MEASURED f007/f010/f031: the balcony void is cut INTO the block about 1.5 m deep, its
   * slab is flush with the wall below and its soffit is in shadow all day. The parapet is
   * SOLID white render, ~1.0 m, standing at the building line with a thin steel rail on
   * top — you never see the void from the ground, only its shadow. There is no projecting
   * tray anywhere on this building. */
  const balcD = 1.55;
  const cutFaceZ0 = maxZ;                 // the building line
  const cutFaceZ1 = maxZ - balcD;         // the back of the recess
  for (const bayIdx of balconyBays) {
    const ac = minX + step * (bayIdx + 0.5);
    const bw = step * 0.72;
    const x0 = ac - bw / 2;
    const x1 = ac + bw / 2;
    for (let f = 1; f < floors; f++) {
      const by = plinthH + f * floorH;
      // floor of the recess, and its ceiling (the soffit of the slab above)
      box(cementMat, ac, by + 0.05, (cutFaceZ0 + cutFaceZ1) / 2, bw, 0.10, balcD);
      // the pier faces either side of the cut, cut back to the back of the recess
      for (const px of [x0 - 0.15, x1 + 0.15]) {
        box(plasterUpper, px, by + floorH / 2, cz + 0, 0.30, floorH, D - 0.1);
      }
      // parapet at the building line: solid, 1.0 m, with a coping
      box(plasterUpper, ac, by + 0.10 + 0.50, cutFaceZ0 - 0.09, bw, 1.00, 0.16);
      box(cementMat, ac, by + 1.12, cutFaceZ0 - 0.09, bw + 0.12, 0.06, 0.24);
      // steel rail over the parapet
      box(railMat, ac, by + 1.26, cutFaceZ0 - 0.09, bw, 0.045, 0.045);
      box(railMat, ac, by + 1.17, cutFaceZ0 - 0.09, bw, 0.030, 0.030);
      const posts = Math.max(3, Math.round(bw / 0.85));
      for (let k = 0; k <= posts; k++) {
        const px = x0 + (bw * k) / posts;
        box(railMat, px, by + 1.21, cutFaceZ0 - 0.09, 0.035, 0.16, 0.035);
      }
      // the door from the corridor into the recess, in its back wall
      box(frameMat, ac, by + 1.05, cutFaceZ1 + 0.06, 0.95, 2.05, 0.08);
      box(darkMat, ac, by + 1.05, cutFaceZ1 + 0.12, 0.85, 1.95, 0.05);
    }
    // the cut has to be filled above and below the balcony bays on the top floor
    box(plasterUpper, ac, plinthH + floors * floorH + 0.5, (cutFaceZ0 + cutFaceZ1) / 2,
        bw, 0.9, balcD);
  }

  /* ------------------------------------------------------------- entrance */
  const porchW = 4.8;
  const porchD = 2.6;

  // steps: the plinth is only 0.62 m, so three risers
  const rises = 3;
  const rise = plinthH / rises;
  const going = 0.32;
  const landZ1 = maxZ + 1.10;
  const stepZ1 = landZ1 + rises * going;
  for (let s = 0; s < rises; s++) {
    const top = rise * (s + 1);
    const zFront = stepZ1 - s * going;
    box(cementMat, entX, top / 2, (landZ1 + zFront) / 2, 3.9, top, zFront - landZ1);
  }
  box(cementMat, entX, plinthH - 0.03, maxZ + (landZ1 - maxZ) / 2 + 0.5, 4.3, plinthH, landZ1 - maxZ + 1.0);

  // porch: two columns and a deep slab, the soffit of which is in shadow all day
  for (const dx of [-(porchW / 2 - 0.45), porchW / 2 - 0.45]) {
    box(cementMat, entX + dx, plinthH + 1.5, maxZ + porchD - 0.45, 0.34, 3.0, 0.34);
  }
  box(cementMat, entX, plinthH + 3.15, maxZ + porchD / 2, porchW, 0.36, porchD + 0.6);
  // The soffit is the face you actually look at from the steps, and it has to read as
  // shadow — a flat slab underside lit from below by bounce made the porch look like a
  // white box on stilts. A darker, inset ceiling does the job in one piece.
  box(soffitMat, entX, plinthH + 2.955, maxZ + porchD / 2 - 0.02, porchW - 0.5, 0.03, porchD + 0.5);
  box(plasterUpper, entX, plinthH + 2.92, maxZ + porchD + 0.25, porchW + 0.24, 0.62, 0.14);
  // downlights in the soffit, as the footage shows 4 of them over the door
  for (const dx of [-1.5, -0.5, 0.5, 1.5]) {
    box(lightMat, entX + dx, plinthH + 2.93, maxZ + 0.95, 0.16, 0.02, 0.16);
  }

  // doorway: dark granite portal, timber double leaf
  const doorW = 1.95;
  const doorH = 2.55;
  box(graniteMat, entX, plinthH + doorH / 2, maxZ + 0.07, doorW + 0.44, doorH + 0.30, 0.14);
  box(darkMat, entX, plinthH + doorH / 2, maxZ + 0.20, doorW, doorH, 0.06);
  for (const side of [-1, 1]) {
    box(doorMat, entX + (side * doorW) / 4, plinthH + doorH / 2, maxZ + 0.25, doorW / 2 - 0.04, doorH - 0.05, 0.05);
  }
  box(railMat, entX, plinthH + 1.05, maxZ + 0.30, 0.05, 0.30, 0.05);

  /* The signage, as in f013: a white board with dark lettering over the door, and the
   * blue housekeeping board with white lettering on the wall beside it. The previous pass
   * had one small board hung at an odd height, which read as a scrap of paper. */
  // Over the door, in the band between the door head (3.17) and the porch soffit.
  const nameBoard = new THREE.Mesh(
    new THREE.BoxGeometry(2.40, 0.40, 0.05),
    mats.makeSignBoardMaterial('विश्वकर्मा भवन', 'VISHWAKARMA BHAWAN', '#f7f4ec', '#16233a', '#6f7a8c')
  );
  nameBoard.position.set(entX, plinthH + doorH + 0.24, maxZ + 0.05);
  nameBoard.castShadow = true;
  group.add(nameBoard);

  // The blue housekeeping board, on the free wall of the entrance bay. Dark blue ground,
  // white lettering — the colours were inverted in the previous pass, which is why it read
  // as a sheet of paper taped to the wall.
  const blueBoard = new THREE.Mesh(
    new THREE.BoxGeometry(0.74, 0.54, 0.04),
    mats.makeSignBoardMaterial('विश्वकर्मा भवन', 'VISHWAKARMA BHAWAN', '#1e3a6e', '#f4f1e9', '#8fa4c4')
  );
  blueBoard.position.set(entX - doorW / 2 - 1.45, plinthH + 1.95, maxZ + 0.06);
  group.add(blueBoard);
  // maroon-framed notice board, f013 to the left of the door
  const notice = new THREE.Mesh(
    new THREE.BoxGeometry(1.05, 0.78, 0.04),
    new THREE.MeshStandardMaterial({ color: 0x233a63, roughness: 0.78 })
  );
  notice.position.set(entX + doorW / 2 + 1.45, plinthH + 1.85, maxZ + 0.06);
  group.add(notice);

  // fire hose reel on the other side of the door
  const fx = entX + doorW / 2 + 1.05;
  const reel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.30, 0.30, 0.16, 18),
    new THREE.MeshStandardMaterial({ color: 0x9a2b22, roughness: 0.8 })
  );
  reel.rotation.x = Math.PI / 2;
  reel.position.set(fx, plinthH + 1.25, maxZ + 0.18);
  group.add(reel);

  /* -------------------------------------------------------------- clutter */
  // AC condenser units on the wall, and the split-unit pipes that stain below them
  const acMat = new THREE.MeshStandardMaterial({ color: 0xd6d4cc, roughness: 0.7 });
  for (const [ax, ay, faceZ] of [
    [minX + 2.6, plinthH + 3.0, minZ - 0.20],
    [maxX - 3.1, plinthH + 3.0, minZ - 0.20]
  ] as Array<[number, number, number]>) {
    const ac = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.66, 0.36), acMat);
    ac.position.set(ax, ay, faceZ);
    ac.castShadow = true;
    group.add(ac);
  }
  // downpipes on the road face: every one of them is a stain source in the footage
  for (const px of [minX + 1.1, maxX - 1.1, entX - step * 1.4, entX + step * 1.4]) {
    const dp = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.075, bodyH, 8),
      new THREE.MeshStandardMaterial({ color: 0xb9b6ad, roughness: 0.8 })
    );
    dp.position.set(px, plinthH + bodyH / 2, maxZ + 0.13);
    dp.castShadow = true;
    group.add(dp);
  }
  // a service pipe bundle running up the west flank (f007)
  for (let k = 0; k < 3; k++) {
    const pp = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, bodyH * 0.85, 6),
      new THREE.MeshStandardMaterial({ color: 0x8d8a80, roughness: 0.85 })
    );
    pp.position.set(minX - 0.12, plinthH + bodyH * 0.45, minZ + 2.2 + k * 0.18);
    group.add(pp);
  }

  /* ---------------------------------------------------- flush the bakery */
  b.build(group);

  return { group, label: 'Vishwakarma Bhawan (CCSD — B.Voc / D.Voc)' };
}
