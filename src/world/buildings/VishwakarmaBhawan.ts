import * as THREE from 'three';
import type { MaterialLibrary } from '../MaterialLibrary';
import { registerBlock } from '../BlockRegistry';

/**
 * VISHWAKARMA BHAWAN — Community College of Skill Development (B.Voc / D.Voc)
 * ==========================================================================
 * Source: IMG_3078.mov, 231 s of 4K 360 shot standing on the road in front of the
 * block. Frames kept in video-analysis/vishwakarma/.
 *
 * ORIENTATION — the correction that mattered
 * ------------------------------------------
 * The GATE IS ON THE ROAD SIDE. The Gate-2 exit driveway (`gate2_drive` in
 * RoadNetwork.ts, z 81.6 … 87.4) runs along the block's NORTH face, so the entrance
 * porch, the fire-hose reel and the notice board all belong on the z = maxZ face.
 * Earlier passes put them on z = minZ, which is the back of the building — that is
 * why the gate was facing away from the road in image-13.
 *
 * DETAIL, taken off the photographs rather than guessed
 * ----------------------------------------------------
 *  WINDOW (image-14, close-up): a recessed opening framed by a THICK DARK-MAROON
 *    surround band, a cream timber sub-frame inside it, a window with a sliding sash,
 *    and a VERTICAL-bar steel security grille in front. Not horizontal bars, and not
 *    a floating concrete hood — the maroon surround IS the frame, and it projects
 *    slightly proud of the plaster.
 *  BALCONIES: recessed (inward) — the wall is cut back a full bay and the balcony sits
 *    inside it, closed by a solid white parapet with a steel tube railing on top, and
 *    a deep white slab band over. Some bays are open, some carry grilles.
 *  FIRE BOX: a red hose reel on the wall by the entrance, with its pipe running down.
 *  PLINTH (image-16): the plinth top is laid in RED TERRACOTTA TILES, and its face is
 *    whitewashed concrete, heavily peeled and grey-mottled, dark where it stays wet.
 *  PLASTER: white, streaked brown-grey beneath every window head and every pipe.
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

// Measured off frame f95 at native resolution: dark muted plum-brown, NOT the bright
// oxblood the first passes used. #423238.
const MAROON = 0x423238;
// Reads gold in low sun, but the survey says off-white/cream render: #D6D3C9.
const CREAM_FRAME = 0xd6d3c9;

/* ---------------------------------------------------------------- textures */

function plasterMap(seed: number, grime = 0): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  g.fillStyle = grime ? '#d8d4ca' : '#e6e2d9';
  g.fillRect(0, 0, S, S);

  const rnd = (n: number) => {
    const v = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
    return v - Math.floor(v);
  };

  for (let i = 0; i < 200 + grime * 300; i++) {
    const grey = 190 + rnd(i * 5.3) * 46;
    g.fillStyle = `rgba(${grey},${grey - 5},${grey - 13},0.10)`;
    g.beginPath();
    g.ellipse(rnd(i * 1.3) * S, rnd(i * 2.7) * S, 18 + rnd(i * 3.9) * 90, 12 + rnd(i * 7.1) * 60,
      rnd(i * 11.7) * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  // rain streaks
  for (let i = 0; i < 90 + grime * 110; i++) {
    const x = rnd(i * 2.1) * S;
    const top = rnd(i * 6.1) * S * 0.7;
    const len = S * (0.15 + rnd(i * 8.9) * 0.6);
    const dark = 118 + rnd(i * 9.7) * 60;
    const grad = g.createLinearGradient(0, top, 0, top + len);
    grad.addColorStop(0, `rgba(${dark},${dark - 6},${dark - 14},0.24)`);
    grad.addColorStop(1, 'rgba(150,146,138,0)');
    g.fillStyle = grad;
    g.fillRect(x, top, 1.5 + rnd(i * 4.3) * 7, len);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Vertical-bar security grille, as a cutout plane. */
function grilleMap(): THREE.CanvasTexture {
  const W = 256;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, W, H);
  // MEASURED off the f95 native crop: 22 vertical bars across the opening, ~48 mm apart
  // centre to centre, 12 mm square — dense and thin, which is why the old 15 cm spacing
  // read as a fence rather than a window grille. Colour #5E5652, dusty brown-grey.
  const BARS = 22;
  g.strokeStyle = '#5e5652';
  g.lineWidth = (12 / 48) * (W / BARS);   // keeps bar:gap ratio true at any canvas size
  for (let i = 0; i < BARS; i++) {
    const x = ((i + 0.5) / BARS) * W;
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, H);
    g.stroke();
  }
  // two PAIRS of flat tie bars, at ~0.35 and ~0.75 of the height (not a single mid-rail)
  g.lineWidth = (W / BARS) * 0.55;
  for (const pair of [0.34, 0.72]) {
    for (const dy of [0, 0.035]) {
      const y = H * (1 - pair - dy);
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(W, y);
      g.stroke();
    }
  }
  // top and bottom fixing rails
  g.lineWidth = (W / BARS) * 0.7;
  for (const y of [2, H - 2]) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(W, y);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Peeling whitewash over concrete — the plinth face in image-16. */
function plinthMap(): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  g.fillStyle = '#cfcbc2';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 700; i++) {
    const v = Math.sin(i * 12.9898) * 43758.5453;
    const r = v - Math.floor(v);
    const v2 = Math.sin(i * 78.233) * 43758.5453;
    const r2 = v2 - Math.floor(v2);
    const dark = 88 + r * 80;
    g.fillStyle = `rgba(${dark},${dark - 3},${dark - 9},${0.18 + r2 * 0.4})`;
    g.beginPath();
    g.ellipse(r2 * S, r * S, 3 + r2 * 22, 2 + r * 12, r * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Worn terracotta tile paving for the plinth ledge (image-16). */
function tileMap(): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  g.fillStyle = '#8d4a3a';
  g.fillRect(0, 0, S, S);
  g.strokeStyle = 'rgba(60,32,26,0.55)';
  g.lineWidth = 2;
  for (let i = 0; i <= S; i += 32) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i, S);
    g.stroke();
    g.beginPath();
    g.moveTo(0, i);
    g.lineTo(S, i);
    g.stroke();
  }
  for (let i = 0; i < 260; i++) {
    const v = Math.sin(i * 91.7) * 43758.5453;
    const r = v - Math.floor(v);
    const v2 = Math.sin(i * 47.3) * 43758.5453;
    const r2 = v2 - Math.floor(v2);
    g.fillStyle = r > 0.5 ? 'rgba(180,150,140,0.18)' : 'rgba(70,40,34,0.20)';
    g.fillRect(Math.floor(r2 * 8) * 32, Math.floor(r * 8) * 32, 32, 32);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ---------------------------------------------------------------- builder */

export function buildVishwakarmaBhawan(opts: VishwakarmaOpts): { group: THREE.Group; label: string } {
  const { root, mats, rect } = opts;
  const floors = opts.floors ?? 4;
  const floorH = opts.floorH ?? 3.55;
  // MEASURED (frame f115, scaled to the 0.20 m paver): the plinth is ~0.55-0.62 m of
  // white stained render with a red coping line on top. The old 1.05 m tall red tiled
  // band was a misread of that coping line and made the whole base wrong.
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
  registerBlock({ label: 'Vishwakarma Bhawan (CCSD) — custom module', rect, floors, kind: 'vishwakarma_module' });

  const add = (m: THREE.Mesh) => {
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };

  const plasterUpper = new THREE.MeshStandardMaterial({
    map: plasterMap(3.1, 0), roughness: 0.95, metalness: 0
  });
  plasterUpper.map!.repeat.set(2, 2);
  const plasterLower = new THREE.MeshStandardMaterial({
    map: plasterMap(5.3, 1), roughness: 0.96, metalness: 0
  });
  plasterLower.map!.repeat.set(2, 1);

  const maroon = new THREE.MeshStandardMaterial({ color: MAROON, roughness: 0.82 });
  const creamFrame = new THREE.MeshStandardMaterial({ color: CREAM_FRAME, roughness: 0.8 });
  // MATTE glazing. `mats.glassWindow` is a semi-reflective material and on a wall of
  // windows it made the whole elevation shimmer and crawl as the camera moved. The real
  // windows here are dark and dirty — you cannot see a reflection in them at all.
  const matteGlass = new THREE.MeshStandardMaterial({
    color: 0x2f3439, roughness: 0.88, metalness: 0.0,
    polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2
  });
  const grilleTex = grilleMap();
  const grilleMat = new THREE.MeshStandardMaterial({
    map: grilleTex, transparent: true, alphaTest: 0.3, roughness: 0.65,
    metalness: 0.4, side: THREE.DoubleSide,
    // Pulled 12 mm toward the camera in depth so it can never z-fight the glass behind
    // it. Combined with the camera near/far fix, this is what stops the shimmer.
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4
  });
  const plinthFaceMat = new THREE.MeshStandardMaterial({
    map: plinthMap(), roughness: 0.97, metalness: 0
  });
  // mats.concrete reads as olive wood grain at these sizes; everything cast in situ
  // (slabs, steps, hoods, roof) uses this instead.
  const cementMat = new THREE.MeshStandardMaterial({ color: 0xb9b4a8, roughness: 0.95, metalness: 0 });
  const treadMat = new THREE.MeshStandardMaterial({ color: 0xa9a396, roughness: 0.92, metalness: 0 });
  const nosingMat = new THREE.MeshStandardMaterial({ color: 0x8d8579, roughness: 0.9, metalness: 0 });

  const tileMat = new THREE.MeshStandardMaterial({
    map: tileMap(), roughness: 0.9, metalness: 0
  });
  tileMat.map!.repeat.set(W / 1.2, D / 1.2);

  /* ---------------------------------------------------------------- plinth */
  // Face: whitewashed, peeled, dark at the bottom. Top: red terracotta tiles.
  // 1.15 m projection on the road side, 0.45 elsewhere: the plinth in the footage is a
  // real podium you can walk round, not a 300 mm skirting. The first pass had it at
  // 0.34 m all round, which is why the base "came out very less".
  const plinthOut = 0.45;
  const copingH = 0.09;
  const baseH = plinthH - copingH;
  const plinthBase = add(new THREE.Mesh(
    new THREE.BoxGeometry(W + plinthOut * 2, baseH, D + plinthOut * 2), plinthFaceMat));
  plinthBase.position.set(cx, baseH / 2, cz);
  // Dirt skirt: the bottom 0.16 m of the plinth is mud-splashed and near-black in the
  // footage, fading up into the white. A separate proud strip rather than one flat tint.
  const skirtMat = new THREE.MeshStandardMaterial({ map: plasterMap(7.7, 2), roughness: 1 });
  skirtMat.userData.pbrName = 'plaster_algae';
  const skirt = add(new THREE.Mesh(
    new THREE.BoxGeometry(W + plinthOut * 2 + 0.012, 0.16, D + plinthOut * 2 + 0.012), skirtMat));
  skirt.position.set(cx, 0.08, cz);

  /* ---- photoscanned surfaces (tags read by PbrLibrary.applyTagged) ----
   * The building keeps its own local materials so it still works standalone, but each one
   * declares what it IS. The scan library then supplies albedo/normal/roughness at runtime;
   * painted elements keep their tint because `pbrKeepColor` makes the map multiply it. */
  plasterUpper.userData.pbrName = 'plaster_white';
  plasterLower.userData.pbrName = 'plaster_algae';      // darker, stained at grade
  maroon.userData.pbrName = 'plaster_fine';
  maroon.userData.pbrKeepColor = true;
  creamFrame.userData.pbrName = 'metal_painted';
  creamFrame.userData.pbrKeepColor = true;
  cementMat.userData.pbrName = 'concrete_cast';
  treadMat.userData.pbrName = 'concrete_cast';
  nosingMat.userData.pbrName = 'granite';
  // projecting red coping, the dark line you see running round the base in the footage
  const coping = add(new THREE.Mesh(
    new THREE.BoxGeometry(W + plinthOut * 2 + 0.14, 0.09, D + plinthOut * 2 + 0.14),
    new THREE.MeshStandardMaterial({ color: 0x8d3a2c, roughness: 0.85 })));
  coping.position.set(cx, plinthH + 0.045, cz);

  const podium = add(new THREE.Mesh(
    new THREE.BoxGeometry(W + 0.5, plinthH, 1.15), plinthFaceMat));
  podium.position.set(cx, plinthH / 2, maxZ + 0.5 + 0.575);

  const ledge = add(new THREE.Mesh(
    new THREE.BoxGeometry(W + plinthOut * 2, 0.05, D + plinthOut * 2), tileMat));
  ledge.position.set(cx, plinthH + 0.025, cz);
  // The podium ledge is 1.27 m deep against the main ledge's 16 m, so sharing one tiled
  // material turned it into stripes. It gets its own material at its own repeat.
  const podiumTileMat = new THREE.MeshStandardMaterial({
    map: tileMap(), roughness: 0.9, metalness: 0
  });
  podiumTileMat.map!.repeat.set(W / 1.2, 1.27 / 1.2);
  podiumTileMat.userData.pbrName = 'paver_aged';
  const podiumLedge = add(new THREE.Mesh(
    new THREE.BoxGeometry(W + 0.62, 0.06, 1.27), podiumTileMat));
  podiumLedge.position.set(cx, plinthH + 0.03, maxZ + 0.5 + 0.575);

  /* ------------------------------------------------------- walls with voids */
  // The NORTH face carries the gate, so it is built as segmented panels around the
  // entrance and around the recessed balconies. The other three are plain masses.
  const wallT = 0.30;
  const bayW = 3.9;
  const nBays = Math.max(4, Math.round(W / bayW));
  const step = W / nBays;

  // balcony bays (indices) — recessed openings on the north face, floors 2 and 3
  const balconyBays = new Set([1, 3].filter((b) => b < nBays));
  // CENTRE of the elevation, as image-22 and the footage both show — not 36 % along,
  // which is where it sat and read as "towards the corner".
  const entranceBay = Math.floor((nBays - 1) / 2);

  const balconyDepth = 1.45;
  const balconyW = step * 0.86;

  // --- north wall: one panel per floor, split around the voids
  for (let f = 0; f < floors; f++) {
    const y0 = plinthH + f * floorH;
    const openings: Array<[number, number]> = [];
    if (f === 0) {
      openings.push([minX + entranceBay * step + 0.4, minX + entranceBay * step + step - 0.4]);
    }
    // no voids for balconies: they CANTILEVER off a continuous wall (75 s frame)
    // build vertical piers between openings, full storey height
    let cursor = minX;
    const sorted = openings.slice().sort((a, b) => a[0] - b[0]);
    for (const [ox0, ox1] of sorted) {
      if (ox0 > cursor) {
        const w = ox0 - cursor;
        const p = add(new THREE.Mesh(new THREE.BoxGeometry(w, floorH, wallT),
          f === 0 ? plasterLower : plasterUpper));
        p.position.set(cursor + w / 2, y0 + floorH / 2, maxZ - wallT / 2);
      }
      cursor = ox1;
    }
    if (cursor < maxX) {
      const w = maxX - cursor;
      const p = add(new THREE.Mesh(new THREE.BoxGeometry(w, floorH, wallT),
        f === 0 ? plasterLower : plasterUpper));
      p.position.set(cursor + w / 2, y0 + floorH / 2, maxZ - wallT / 2);
    }
    // spandrel above each balcony opening (lintel band)
    for (const [ox0, ox1] of sorted) {
      if (f === 0) continue;
      const sp = add(new THREE.Mesh(new THREE.BoxGeometry(ox1 - ox0, 0.55, wallT),
        f === 0 ? plasterLower : plasterUpper));
      sp.position.set((ox0 + ox1) / 2, y0 + floorH - 0.275, maxZ - wallT / 2);
    }
  }

  // --- south, east, west walls: plain masses (with the rear getting sparse windows)
  const southWall = add(new THREE.Mesh(new THREE.BoxGeometry(W, bodyH, wallT), plasterUpper));
  southWall.position.set(cx, plinthH + bodyH / 2, minZ + wallT / 2);
  const westWall = add(new THREE.Mesh(new THREE.BoxGeometry(wallT, bodyH, D), plasterUpper));
  westWall.position.set(minX + wallT / 2, plinthH + bodyH / 2, cz);
  const eastWall = add(new THREE.Mesh(new THREE.BoxGeometry(wallT, bodyH, D), plasterUpper));
  eastWall.position.set(maxX - wallT / 2, plinthH + bodyH / 2, cz);

  // interior filler so the box is not hollow when seen through openings
  const filler = add(new THREE.Mesh(new THREE.BoxGeometry(W - wallT * 2, bodyH, D - wallT * 2),
    new THREE.MeshStandardMaterial({ color: 0x6d6860, roughness: 1 })));
  filler.position.set(cx, plinthH + bodyH / 2, cz);
  filler.castShadow = false;

  /* ---------------------------------------------------------------- windows */
  // MEASURED (f95 native crop, scaled to the 1.0 m clear opening): clear opening
  // 1.15 x 1.45, surround band 0.12 all round and 0.15 at the sill, reveal ~0.25.
  const winW = 1.15;
  const winH = 1.45;
  const sillY = (f: number) => plinthH + f * floorH + 0.95;

  /**
   * Window exactly as image-14: recessed opening, thick MAROON surround band proud of
   * the plaster, cream sub-frame, sliding sash, vertical-bar grille in front.
   * `facing` is +1 for the north (+z) face, -1 for south, +2 west, -2 east.
   */
  const windowUnit = (x: number, y: number) => {
    // DEPTH ORDER, outward from the wall face. A window cannot be a cavity inside a solid
    // box: the box is opaque, so anything placed "inside" it is invisible and what showed
    // through the frame was the wall's own plaster. Every layer therefore sits slightly
    // PROUD of the wall, and the recess is sold by the dark back panel plus the shadow the
    // projecting surround casts.
    // Depths now follow the measured section: glass sits well back, the surround band
    // stands 0.11 proud, and the grille sits just 15 mm in front of the band face — so it
    // reads as INSIDE the opening instead of floating off the wall.
    const L_BACK = 0.006;
    const L_GLASS = 0.030;
    const L_FRAME = 0.060;
    const L_SURROUND = 0.110;
    const L_GRILLE = 0.125;
    const barT = 0.12;
    const outerW = winW + barT * 2;
    const outerH = winH + barT * 2;

    // dark back panel: this is what reads as the opening
    const back = add(new THREE.Mesh(new THREE.BoxGeometry(winW, winH, 0.02),
      new THREE.MeshStandardMaterial({ color: 0x241f1c, roughness: 1 })));
    back.position.set(x, y, maxZ + L_BACK);

    // glazing, dirty and matte
    const gl = add(new THREE.Mesh(new THREE.BoxGeometry(winW - 0.10, winH - 0.10, 0.02), matteGlass));
    gl.position.set(x, y, maxZ + L_GLASS);

    // cream timber sub-frame with a sliding-sash centre mullion
    for (const [w, h, dx, dy] of [
      [winW, 0.08, 0, winH / 2 - 0.04],
      [winW, 0.08, 0, -winH / 2 + 0.04],
      [0.08, winH, -winW / 2 + 0.04, 0],
      [0.08, winH, winW / 2 - 0.04, 0],
      [0.055, winH, 0, 0],                       // central vertical mullion
      [winW - 0.10, 0.055, 0, winH * 0.06]       // transom near the head -> 4 panes
    ] as Array<[number, number, number, number]>) {
      const m = add(new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.05), creamFrame));
      m.position.set(x + dx, y + dy, maxZ + L_FRAME);
    }

    // the maroon surround: four bars, the heaviest thing on the elevation
    for (const [w, h, dx, dy] of [
      [outerW, barT, 0, winH / 2 + barT / 2],
      [outerW, barT, 0, -(winH / 2 + barT / 2)],
      [barT, winH, -(winW / 2 + barT / 2), 0],
      [barT, winH, winW / 2 + barT / 2, 0]
    ] as Array<[number, number, number, number]>) {
      const m = add(new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.11), maroon));
      m.position.set(x + dx, y + dy, maxZ + 0.055);
    }
    // the moulded profile: a thinner, wider drip strip standing 25 mm proud of the head
    // band. This stepped edge is the thing that makes the trim read as cast plaster.
    const drip = add(new THREE.Mesh(
      new THREE.BoxGeometry(outerW + 0.05, 0.055, 0.14),
      maroon));
    drip.position.set(x, y + winH / 2 + barT - 0.02, maxZ + 0.07);

    // vertical-bar grille, outermost
    const gr = add(new THREE.Mesh(new THREE.PlaneGeometry(winW, winH), grilleMat));
    gr.position.set(x, y, maxZ + L_GRILLE);

    // maroon sill band under the opening
    const sill = add(new THREE.Mesh(new THREE.BoxGeometry(outerW + 0.10, 0.15, 0.26), maroon));
    sill.position.set(x, y - winH / 2 - barT + 0.015, maxZ + 0.13);
  };

  // windows over the north (road) face, skipping balconies and the entrance bay
  for (let f = 0; f < floors; f++) {
    for (let b = 0; b < nBays; b++) {
      if (f === 0 && b === entranceBay) continue;
      if (f >= 1 && balconyBays.has(b)) continue;
      const x = minX + b * step + step / 2;
      windowUnit(x, sillY(f));
    }
  }
  // REAR / SIDE faces use a DIFFERENT window: wider, shorter, rust-brown framed, with a
  // thin concrete chajja hood over it (135 s and 155 s frames). The building really does
  // have two treatments, and using the entrance treatment everywhere is what made the
  // first pass look wrong from every angle.
  const rustFrame = new THREE.MeshStandardMaterial({ color: 0x7a5c46, roughness: 0.85 });
  const rearW = 1.75;
  const rearH = 1.25;
  for (let f = 0; f < floors; f++) {
    const y = plinthH + f * floorH + 1.15 + rearH / 2;
    for (let b = 0; b < nBays; b++) {
      const x = minX + b * step + step / 2;
      const hole = add(new THREE.Mesh(new THREE.BoxGeometry(rearW, rearH, 0.10),
        new THREE.MeshStandardMaterial({ color: 0x272421, roughness: 1 })));
      hole.position.set(x, y, minZ + 0.05);
      const gl = add(new THREE.Mesh(new THREE.BoxGeometry(rearW - 0.16, rearH - 0.16, 0.02), matteGlass));
      gl.position.set(x, y, minZ - 0.01);
      for (const [w, h, dx, dy] of [
        [rearW, 0.09, 0, rearH / 2 - 0.045],
        [rearW, 0.09, 0, -rearH / 2 + 0.045],
        [0.09, rearH, -rearW / 2 + 0.045, 0],
        [0.09, rearH, rearW / 2 - 0.045, 0]
      ] as Array<[number, number, number, number]>) {
        const fr = add(new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06), rustFrame));
        fr.position.set(x + dx, y + dy, minZ - 0.03);
      }
      const g2 = add(new THREE.Mesh(new THREE.PlaneGeometry(rearW - 0.1, rearH - 0.1), grilleMat));
      g2.position.set(x, y, minZ - 0.09);
      g2.rotation.y = Math.PI;
      // the hood
      const hood = add(new THREE.Mesh(new THREE.BoxGeometry(rearW + 0.55, 0.09, 0.55), cementMat));
      hood.position.set(x, y + rearH / 2 + 0.20, minZ - 0.26);
    }
  }

  /* --------------------------------------------------------------- balconies */
  // ONE CONTINUOUS BALCONY PER FLOOR, not one per bay. The 75 s frame looks straight up
  // at three long white balconies running the width of the elevation with a continuous
  // steel tube rail. The previous pass put six short trays on the face, which is not what
  // is there and is why it read as a motel rather than this building.
  const balcProj = 0.95;   // shallow: the footage shows a modest projection, not a tray
  const balcX0 = minX + 1.25;
  const balcX1 = maxX - 1.25;
  const balcW = balcX1 - balcX0;

  for (let f = 1; f < floors; f++) {
    const by = plinthH + f * floorH;

    // slab
    const slab = add(new THREE.Mesh(new THREE.BoxGeometry(balcW, 0.16, balcProj), cementMat));
    slab.position.set((balcX0 + balcX1) / 2, by + 0.08, maxZ + balcProj / 2);
    // solid low parapet, then the steel tube above it
    const par = add(new THREE.Mesh(new THREE.BoxGeometry(balcW, 0.45, 0.10), plasterUpper));
    par.position.set((balcX0 + balcX1) / 2, by + 0.16 + 0.225, maxZ + balcProj - 0.05);

    // white fascia along the front edge — this is the bright horizontal band you see
    const fascia = add(new THREE.Mesh(new THREE.BoxGeometry(balcW, 0.46, 0.12), plasterUpper));
    fascia.position.set((balcX0 + balcX1) / 2, by + 0.10, maxZ + balcProj - 0.06);

    // end returns
    for (const ex of [balcX0, balcX1]) {
      const ret = add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.46, balcProj), plasterUpper));
      ret.position.set(ex, by + 0.10, maxZ + balcProj / 2);
    }

    // steel tube railing: continuous top rail, mid rail, posts every ~1.15 m
    const railY = by + 0.26 + 0.98;
    const railMat = new THREE.MeshStandardMaterial({ color: 0x3b3b3c, roughness: 0.55, metalness: 0.4 });
    const topRail = add(new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, balcW, 8), railMat));
    topRail.rotation.z = Math.PI / 2;
    topRail.position.set((balcX0 + balcX1) / 2, by + 0.16 + 0.95, maxZ + balcProj - 0.06);
    const midRail = add(new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.030, balcW, 8), railMat));
    midRail.rotation.z = Math.PI / 2;
    midRail.position.set((balcX0 + balcX1) / 2, by + 0.16 + 0.62, maxZ + balcProj - 0.06);
    const nPosts = Math.max(4, Math.round(balcW / 1.15));
    for (let k = 0; k <= nPosts; k++) {
      const px = balcX0 + (balcW * k) / nPosts;
      const post = add(new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.030, 0.50, 6), railMat));
      post.position.set(px, by + 0.16 + 0.70, maxZ + balcProj - 0.06);
    }
  }

  /* ------------------------------------------------- ceilings + fittings */
  // Downlights under the balcony soffits and the entrance canopy, as at 75 s.
  const lightMat = new THREE.MeshStandardMaterial({
    color: 0xfff3d6, emissive: 0xffe9c0, emissiveIntensity: 1.6, roughness: 0.4
  });
  for (let f = 1; f < floors; f++) {
    const by = plinthH + f * floorH;
    const n = Math.max(3, Math.round(balcW / 4.2));
    for (let k = 0; k < n; k++) {
      const lx = balcX0 + balcW * ((k + 0.5) / n);
      const dl = add(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 10), lightMat));
      dl.position.set(lx, by + 0.30, maxZ + balcProj * 0.55);
      dl.castShadow = false;
    }
  }

  /* ----------------------------------------------------------- roof + parapet */
  const roof = add(new THREE.Mesh(new THREE.BoxGeometry(W + 0.3, 0.26, D + 0.3), cementMat));
  roof.position.set(cx, topY + 0.13, cz);
  const parapetH = 0.95;
  for (const [w, d, x, z] of [
    [W + 0.3, 0.22, cx, minZ - 0.15],
    [W + 0.3, 0.22, cx, maxZ + 0.15],
    [0.22, D + 0.3, minX - 0.15, cz],
    [0.22, D + 0.3, maxX + 0.15, cz]
  ] as Array<[number, number, number, number]>) {
    const p = add(new THREE.Mesh(new THREE.BoxGeometry(w, parapetH, d), plasterUpper));
    p.position.set(x, topY + 0.26 + parapetH / 2, z);
  }

  /* ------------------------------------------------------------- the entrance */
  // On the NORTH face, facing the Gate-2 road.
  const entX = minX + entranceBay * step + step / 2;
  const porchW = 4.6;
  const porchD = 2.4;   // canopy projection

  // ---- steps. Five risers to the 1.05 m plinth; 0.30 m goings, 3.6 m wide, centred on the
  // door with side cheeks. The first pass had four 0.26 m treads in `mats.concrete`, which
  // rendered as a flight of timber blocks -- hence "the staircase is not in the video".
  const stepW = 3.6;
  // 0.155 m risers, so the flight follows the plinth instead of being hard-coded to a
  // 1.05 m base that no longer exists.
  const rises = Math.max(3, Math.round(plinthH / 0.155));
  const rise = plinthH / rises;
  const going = 0.30;
  const landZ1 = maxZ + 1.20;              // front edge of the tiled landing
  const stepZ1 = landZ1 + rises * going;   // front edge of the bottom tread
  for (let s = 0; s < rises; s++) {
    const top = rise * (s + 1);
    const zFront = stepZ1 - s * going;   // lowest tread furthest out
    const t = add(new THREE.Mesh(new THREE.BoxGeometry(stepW, top, zFront - landZ1), treadMat));
    t.position.set(entX, top / 2, (landZ1 + zFront) / 2);
    const nos = add(new THREE.Mesh(new THREE.BoxGeometry(stepW, 0.045, 0.06), nosingMat));
    nos.position.set(entX, top - 0.022, zFront - 0.03);
  }
  // side cheeks, following the flight
  for (const sx of [-(stepW / 2 + 0.13), stepW / 2 + 0.13]) {
    const ck = add(new THREE.Mesh(
      new THREE.BoxGeometry(0.26, plinthH + 0.08, rises * going + 0.1), plasterLower));
    ck.position.set(entX + sx, (plinthH + 0.08) / 2, landZ1 + (rises * going) / 2);
  }

  // ---- porch. The canopy is the first-floor balcony slab, so it is a deep shadowed
  // soffit, not a free-standing carport roof; two square columns, both inside the porch.
  const canopy = add(new THREE.Mesh(new THREE.BoxGeometry(porchW, 0.34, porchD + 0.4), cementMat));
  canopy.position.set(entX, plinthH + 3.15 - 0.17, maxZ + porchD / 2);
  const canopyFascia = add(new THREE.Mesh(new THREE.BoxGeometry(porchW + 0.20, 0.46, 0.12), plasterUpper));
  canopyFascia.position.set(entX, plinthH + 3.15 - 0.23, maxZ + porchD + 0.14);
  for (const dx of [-(porchW / 2 - 0.42), porchW / 2 - 0.42]) {
    const colH = 3.15 - 0.34;
    const col = add(new THREE.Mesh(new THREE.BoxGeometry(0.30, colH, 0.30), plasterUpper));
    col.position.set(entX + dx, plinthH + colH / 2, maxZ + 1.05);
    // column plinth block
    const pl = add(new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.18, 0.40), cementMat));
    pl.position.set(entX + dx, plinthH + 0.09, maxZ + 1.05);
  }
  // soffit downlights
  for (const dx of [-1.5, -0.75, 0, 0.75, 1.5]) {
    const dl = add(new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.03, 12), lightMat));
    dl.position.set(entX + dx, plinthH + 3.15 - 0.36, maxZ + 1.05);
  }

  // ---- doorway. A 1.9 m double leaf in a painted reveal, 2.45 m head, with a sill.
  const doorW = 1.85;
  const doorH = 2.45;
  const doorY = plinthH;
  // MEASURED: the entrance is framed in POLISHED DARK GRANITE (#2A2321), a 0.30 m band
  // standing 0.15 m proud — not the maroon plaster used elsewhere. This is the single most
  // recognisable thing about the entrance and it was missing entirely.
  const graniteMat = new THREE.MeshStandardMaterial({ color: 0x2a2321, roughness: 0.35, metalness: 0.05 });
  graniteMat.userData.pbrName = 'granite';
  // Granite002A averages rgb(180,177,172) -- it must MULTIPLY the near-black tint, or the
  // portal comes out pale grey instead of polished black granite.
  graniteMat.userData.pbrKeepColor = true;
  const gBand = 0.30;
  for (const [w, h, dx, dy] of [
    [gBand, doorH, -(doorW / 2 + gBand / 2), doorH / 2],       // left jamb
    [gBand, doorH, doorW / 2 + gBand / 2, doorH / 2],          // right jamb
    [doorW + gBand * 2, gBand, 0, doorH + gBand / 2]           // head band
  ] as Array<[number, number, number, number]>) {
    const m = add(new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.15), graniteMat));
    m.position.set(entX + dx, doorY + dy, maxZ + 0.075);
  }
  const reveal = add(new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.04, doorH + 0.04, 0.10), graniteMat));
  reveal.position.set(entX, doorY + doorH / 2, maxZ + 0.05);
  const opening = add(new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.06),
    new THREE.MeshStandardMaterial({ color: 0x1d1916, roughness: 1 })));
  opening.position.set(entX, doorY + doorH / 2, maxZ + 0.09);
  // timber leaves: two panels each, plus handles and a threshold
  for (const side of [-1, 1]) {
    const leaf = add(new THREE.Mesh(new THREE.BoxGeometry(doorW / 2 - 0.03, doorH - 0.04, 0.05),
      new THREE.MeshStandardMaterial({ color: 0x4a2f1e, roughness: 0.72, metalness: 0 })));
    leaf.position.set(entX + side * doorW / 4, doorY + doorH / 2, maxZ + 0.13);
    for (const py of [0.55, 1.35]) {
      const pan = add(new THREE.Mesh(new THREE.BoxGeometry(doorW / 2 - 0.26, 0.55, 0.02),
        new THREE.MeshStandardMaterial({ color: 0x3a2417, roughness: 0.75 })));
      pan.position.set(entX + side * doorW / 4, doorY + doorH / 2 + (py - 0.95), maxZ + 0.16);
    }
    const handle = add(new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.28, 8),
        new THREE.MeshStandardMaterial({ color: 0xb08d3f, roughness: 0.45, metalness: 0.7 })));
    handle.position.set(entX + side * 0.13, doorY + 1.05, maxZ + 0.18);
  }
  const thresh = add(new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.35, 0.06, 0.34), cementMat));
  thresh.position.set(entX, doorY + 0.03, maxZ + 0.16);
  // the blue-and-white name plate over the door
  const namePlate = new THREE.Mesh(
    new THREE.BoxGeometry(1.20, 0.40, 0.04),
    mats.makeSignBoardMaterial('विश्वकर्मा भवन', '', '#f2efe8', '#1e3a6e', '#5b6b86'));
  namePlate.position.set(entX, doorY + doorH + 0.32, maxZ + 0.12);
  add(namePlate);

  // ---- fire hose reel: a red drum on a bracket, RIGHT of the door, at waist height,
  // with its riser pipe. Was a red sphere on a post.
  const fx = entX + doorW / 2 + 1.15;
  const reelDrum = add(new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 0.16, 20), mats.fireHydrantRed));
  reelDrum.rotation.x = Math.PI / 2;
  reelDrum.position.set(fx, plinthH + 1.25, maxZ + 0.17);
  for (const yy of [plinthH + 1.25]) {
    const collar = add(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.10, 12), mats.darkSteel));
    collar.rotation.x = Math.PI / 2;
    collar.position.set(fx, yy, maxZ + 0.12);
  }
  const riser = add(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, plinthH + 1.25, 8), mats.fireHydrantRed));
  riser.position.set(fx, (plinthH + 1.25) / 2, maxZ + 0.10);
  // hose reel cabinet behind the drum
  const cab = add(new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 0.18),
    new THREE.MeshStandardMaterial({ color: 0x9a2b22, roughness: 0.8 })));
  cab.position.set(fx, plinthH + 1.25, maxZ + 0.09);

  // ---- notice board: on free wall inside the entrance bay, clear of every opening
  const board = add(new THREE.Mesh(new THREE.BoxGeometry(1.00, 0.70, 0.04), mats.royalBlueAcp));
  board.position.set(entX - 1.62, plinthH + 1.55, maxZ + 0.07);
  // the small blue directory board under it, as measured (0.50 x 0.75)
  const dirBoard = add(new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.75, 0.035), mats.royalBlueAcp));
  dirBoard.position.set(entX + 1.62, plinthH + 1.55, maxZ + 0.065);

  // sign board over the canopy
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(5.0, 0.66, 0.10),
    mats.makeSignBoardMaterial(
      'विश्वकर्मा भवन',
      'VISHWAKARMA BHAWAN  •  Community College of Skill Development',
      '#f2efe8',
      '#1e3a6e',
      '#5b6b86'
    )
  );
  sign.position.set(entX, plinthH + 3.7, maxZ + 0.10);
  add(sign);

  /* ------------------------------------------------------------------ clutter */
  const acMat = new THREE.MeshStandardMaterial({ color: 0xd8d6cf, roughness: 0.7 });
  for (const ax of [minX + W * 0.2, minX + W * 0.72]) {
    const ac = add(new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.68, 0.34), acMat));
    ac.position.set(ax, plinthH + 0.34, minZ - 0.28);
    const fan = add(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.04, 12), mats.darkSteel));
    fan.rotation.x = Math.PI / 2;
    fan.position.set(ax, plinthH + 0.34, minZ - 0.46);
  }
  // downpipes on the north face
  for (const px of [minX + 0.4, maxX - 0.4]) {
    const dp = add(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, bodyH, 8), mats.paintedPipeWhite));
    dp.position.set(px, plinthH + bodyH / 2, maxZ + 0.14);
  }

  return { group, label: 'Vishwakarma Bhawan (CCSD — B.Voc / D.Voc)' };
}
