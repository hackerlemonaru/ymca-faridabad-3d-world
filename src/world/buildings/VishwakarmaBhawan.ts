import * as THREE from 'three';
import type { MaterialLibrary } from '../MaterialLibrary';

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

const MAROON = 0x5a2f38;
const CREAM_FRAME = 0xdcd6c6;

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
  g.strokeStyle = '#c9bda2';
  g.lineWidth = 4;
  for (let x = 10; x < W; x += 17) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, H);
    g.stroke();
  }
  // horizontal mid-rail and top/bottom rails, as in image-14
  g.lineWidth = 7;
  for (const y of [4, H * 0.52, H - 4]) {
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
  const plinthH = opts.plinthH ?? 1.05;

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
  const grilleTex = grilleMap();
  const grilleMat = new THREE.MeshStandardMaterial({
    map: grilleTex, transparent: true, alphaTest: 0.3, roughness: 0.65,
    metalness: 0.4, side: THREE.DoubleSide
  });
  const plinthFaceMat = new THREE.MeshStandardMaterial({
    map: plinthMap(), roughness: 0.97, metalness: 0
  });
  const tileMat = new THREE.MeshStandardMaterial({
    map: tileMap(), roughness: 0.9, metalness: 0
  });
  tileMat.map!.repeat.set(W / 3, D / 3);

  /* ---------------------------------------------------------------- plinth */
  // Face: whitewashed, peeled, dark at the bottom. Top: red terracotta tiles.
  const plinthFace = add(new THREE.Mesh(new THREE.BoxGeometry(W + 0.34, plinthH, D + 0.34), plinthFaceMat));
  plinthFace.position.set(cx, plinthH / 2, cz);

  const ledge = add(new THREE.Mesh(new THREE.BoxGeometry(W + 0.44, 0.05, D + 0.44), tileMat));
  ledge.position.set(cx, plinthH + 0.025, cz);

  /* ------------------------------------------------------- walls with voids */
  // The NORTH face carries the gate, so it is built as segmented panels around the
  // entrance and around the recessed balconies. The other three are plain masses.
  const wallT = 0.30;
  const bayW = 3.9;
  const nBays = Math.max(4, Math.round(W / bayW));
  const step = W / nBays;

  // balcony bays (indices) — recessed openings on the north face, floors 2 and 3
  const balconyBays = new Set([1, 3].filter((b) => b < nBays));
  const entranceBay = Math.min(nBays - 1, Math.floor(nBays * 0.36));

  const balconyDepth = 1.45;
  const balconyW = step * 0.86;

  // --- north wall: one panel per floor, split around the voids
  for (let f = 0; f < floors; f++) {
    const y0 = plinthH + f * floorH;
    const openings: Array<[number, number]> = [];
    if (f === 0) {
      openings.push([minX + entranceBay * step + 0.4, minX + entranceBay * step + step - 0.4]);
    }
    if (f >= 1) {
      for (const b of balconyBays) {
        const bx0 = minX + b * step + (step - balconyW) / 2;
        openings.push([bx0, bx0 + balconyW]);
      }
    }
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
  const winW = 1.35;
  const winH = 1.75;
  const sillY = (f: number) => plinthH + f * floorH + 0.95;

  /**
   * Window exactly as image-14: recessed opening, thick MAROON surround band proud of
   * the plaster, cream sub-frame, sliding sash, vertical-bar grille in front.
   * `facing` is +1 for the north (+z) face, -1 for south, +2 west, -2 east.
   */
  const windowUnit = (x: number, y: number, facing: 1 | -1 | 2 | -2) => {
    const t = 0.16;                     // surround band width
    const proj = 0.045;                 // how far the band stands off the plaster
    const depth = 0.22;                 // reveal depth
    const isX = facing === 1 || facing === -1;
    const faceZ = maxZ;
    const dir = isX ? facing : 0;

    const place = (mesh: THREE.Mesh, off: number, hw: number, hh: number, depthD: number) => {
      if (isX) {
        mesh.position.set(x, y, faceZ + dir * off);
        mesh.scale.set(hw / (hw || 1), hh / (hh || 1), 1);
      }
      return mesh;
    };

    // dark reveal box behind the frame
    if (isX) {
      const reveal = add(new THREE.Mesh(new THREE.BoxGeometry(winW, winH, depth),
        new THREE.MeshStandardMaterial({ color: 0x2a2724, roughness: 1 })));
      reveal.position.set(x, y, faceZ - dir * depth / 2);
    }

    // maroon surround: four bars, proud of the wall
    const barT = 0.06;
    const outerW = winW + t * 2;
    const outerH = winH + t * 2;
    const surroundParts: Array<[number, number, number, number]> = [
      [outerW, t, 0, winH / 2 + t / 2],
      [outerW, t, 0, -(winH / 2 + t / 2)],
      [t, winH, -(winW / 2 + t / 2), 0],
      [t, winH, winW / 2 + t / 2, 0]
    ];
    for (const [w, h, dx, dy] of surroundParts) {
      const m = add(new THREE.Mesh(new THREE.BoxGeometry(w, h, barT), maroon));
      m.position.set(x + dx, y + dy, faceZ + dir * proj);
    }

    // cream sub-frame just inside the surround
    const subW = winW;
    const subH = winH;
    for (const [w, h, dx, dy] of [
      [subW, 0.07, 0, subH / 2 - 0.035],
      [subW, 0.07, 0, -subH / 2 + 0.035],
      [0.07, subH, -subW / 2 + 0.035, 0],
      [0.07, subH, subW / 2 - 0.035, 0],
      [0.05, subH, 0, 0] // centre mullion, sliding sash
    ] as Array<[number, number, number, number]>) {
      const m = add(new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.05), creamFrame));
      m.position.set(x + dx, y + dy, faceZ - dir * 0.06);
    }
    // glass
    const glass = add(new THREE.Mesh(new THREE.BoxGeometry(subW - 0.1, subH - 0.1, 0.02), mats.glassWindow));
    glass.position.set(x, y, faceZ - dir * 0.10);

    // vertical-bar grille, in front of the glass
    const gr = add(new THREE.Mesh(new THREE.PlaneGeometry(winW, winH), grilleMat));
    gr.position.set(x, y, faceZ + dir * 0.015);
    gr.rotation.y = dir === 1 ? 0 : Math.PI;

    // maroon sill band under the opening, projecting like the surround
    const sill = add(new THREE.Mesh(new THREE.BoxGeometry(outerW + 0.12, 0.08, 0.20), maroon));
    sill.position.set(x, y - winH / 2 - t - 0.02, faceZ + dir * 0.10);
  };

  // windows over the north (road) face, skipping balconies and the entrance bay
  for (let f = 0; f < floors; f++) {
    for (let b = 0; b < nBays; b++) {
      if (f === 0 && b === entranceBay) continue;
      if (f >= 1 && balconyBays.has(b)) continue;
      const x = minX + b * step + step / 2;
      windowUnit(x, sillY(f), 1);
    }
  }
  // rear face — same rhythm, simpler
  for (let f = 0; f < floors; f++) {
    for (let b = 0; b < nBays; b++) {
      const x = minX + b * step + step / 2;
      const m = add(new THREE.Mesh(new THREE.BoxGeometry(winW, winH, 0.12),
        new THREE.MeshStandardMaterial({ color: 0x33302c, roughness: 1 })));
      m.position.set(x, sillY(f), minZ + 0.06);
      const g2 = add(new THREE.Mesh(new THREE.PlaneGeometry(winW, winH), grilleMat));
      g2.position.set(x, sillY(f), minZ - 0.02);
      g2.rotation.y = Math.PI;
    }
  }

  /* --------------------------------------------------------------- balconies */
  // Recessed (inward), as in image-15: the opening is cut back a full bay, the floor
  // and soffit are deep white slabs, and a solid parapet with a steel tube railing
  // closes the front.
  for (let f = 1; f < floors; f++) {
    for (const b of balconyBays) {
      const bx0 = minX + b * step + (step - balconyW) / 2;
      const by = plinthH + f * floorH;

      // floor slab
      const floorSlab = add(new THREE.Mesh(new THREE.BoxGeometry(balconyW, 0.18, balconyDepth), mats.concrete));
      floorSlab.position.set(bx0 + balconyW / 2, by + 0.09, maxZ - balconyDepth / 2);
      // soffit slab
      const soffit = add(new THREE.Mesh(new THREE.BoxGeometry(balconyW, 0.20, balconyDepth), mats.concrete));
      soffit.position.set(bx0 + balconyW / 2, by + floorH - 0.10, maxZ - balconyDepth / 2);
      // side cheeks
      for (const dx of [0, balconyW]) {
        const cheek = add(new THREE.Mesh(new THREE.BoxGeometry(0.16, floorH, balconyDepth), plasterUpper));
        cheek.position.set(bx0 + dx, by + floorH / 2, maxZ - balconyDepth / 2);
      }
      // solid parapet at the face
      // back panel so the recess reads as a room, not a hole onto a white filler
      const back = add(new THREE.Mesh(new THREE.BoxGeometry(balconyW, floorH, 0.06),
        new THREE.MeshStandardMaterial({ color: 0x8a857c, roughness: 1 })));
      back.position.set(bx0 + balconyW / 2, by + floorH / 2, maxZ - balconyDepth + 0.03);
      const par = add(new THREE.Mesh(new THREE.BoxGeometry(balconyW, 0.92, 0.16), plasterUpper));
      par.position.set(bx0 + balconyW / 2, by + 0.18 + 0.46, maxZ - 0.08);
      // steel tube railing on top of the parapet
      const railY = by + 0.18 + 0.92 + 0.40;
      const top = add(new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, balconyW, 8), mats.chromeMetal));
      top.rotation.z = Math.PI / 2;
      top.position.set(bx0 + balconyW / 2, railY, maxZ - 0.08);
      for (let k = 0; k <= 4; k++) {
        const px = bx0 + (balconyW * k) / 4;
        const post = add(new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 0.45, 6), mats.chromeMetal));
        post.position.set(px, by + 0.18 + 0.92 + 0.20, maxZ - 0.08);
      }
      // grille infill panel on some balconies (the "balcony with grills" in the footage)
      if (b % 2 === 1) {
        const inf = add(new THREE.Mesh(new THREE.PlaneGeometry(balconyW - 0.1, 0.95), grilleMat));
        inf.position.set(bx0 + balconyW / 2, by + 0.18 + 0.5, maxZ - 0.2);
      }
    }
  }

  /* ----------------------------------------------------------- roof + parapet */
  const roof = add(new THREE.Mesh(new THREE.BoxGeometry(W + 0.3, 0.26, D + 0.3), mats.concrete));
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
  const porchD = 2.4;

  // steps up to the plinth
  for (let s = 0; s < 4; s++) {
    const step = add(new THREE.Mesh(new THREE.BoxGeometry(porchW + 1.2, 0.26, 0.34), mats.concrete));
    step.position.set(entX, 0.13 + s * 0.26, maxZ + porchD + (4 - s) * 0.34 - 0.17);
  }

  // canopy slab on two columns
  const canopy = add(new THREE.Mesh(new THREE.BoxGeometry(porchW + 1.6, 0.28, porchD + 0.5), mats.concrete));
  canopy.position.set(entX, plinthH + 3.15, maxZ + porchD / 2);
  for (const dx of [-(porchW / 2 + 0.5), porchW / 2 + 0.5]) {
    const col = add(new THREE.Mesh(new THREE.BoxGeometry(0.30, plinthH + 3.15, 0.30), mats.concrete));
    col.position.set(entX + dx, (plinthH + 3.15) / 2, maxZ + porchD - 0.2);
  }

  // dark recessed doorway + shutter
  const doorway = add(new THREE.Mesh(new THREE.BoxGeometry(porchW - 0.6, 2.5, 0.2),
    new THREE.MeshStandardMaterial({ color: 0x241f1c, roughness: 1 })));
  doorway.position.set(entX, plinthH + 1.25, maxZ + 0.05);
  const shut = add(new THREE.Mesh(new THREE.PlaneGeometry(porchW - 0.8, 2.35), grilleMat));
  shut.position.set(entX, plinthH + 1.2, maxZ + 0.18);

  // the fire-hose reel: red drum + red riser pipe, as at the entrance in the footage
  const reel = add(new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.22, 16), mats.fireHydrantRed));
  reel.rotation.x = Math.PI / 2;
  reel.position.set(entX - porchW / 2 - 0.9, plinthH + 2.3, maxZ + 0.16);
  const riser = add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, plinthH + 2.3, 8), mats.fireHydrantRed));
  riser.position.set(entX - porchW / 2 - 0.9, (plinthH + 2.3) / 2, maxZ + 0.14);

  // notice board beside the door
  const board = add(new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.15, 0.05), mats.royalBlueAcp));
  board.position.set(entX - porchW / 2 - 0.75, plinthH + 1.55, maxZ + 0.06);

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
