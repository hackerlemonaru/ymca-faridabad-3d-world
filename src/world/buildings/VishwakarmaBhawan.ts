import * as THREE from 'three';
import type { MaterialLibrary } from '../MaterialLibrary';

/**
 * VISHWAKARMA BHAWAN — Community College of Skill Development (B.Voc / D.Voc)
 * ==========================================================================
 *
 * Source: IMG_3078.mov (360 view shot from the road in front of the block, 231 s,
 * 4K). Frames cut on the VPS and kept in video-analysis/vishwakarma/.
 *
 * WHAT THE FOOTAGE ACTUALLY SHOWS — and none of it was in the generic block that
 * stood here before:
 *
 *  - FOUR storeys over a raised plinth. Not five, not three with a decorative top.
 *  - White-to-bone plaster, filthy. Every face is streaked with grey-brown water
 *    staining running down from the parapet, from under the window heads and from the
 *    pipes; the bottom 1.2 m is a dark decayed band where the plinth has been wet for
 *    years. This weathering is the single most recognisable thing about the building.
 *  - A terracotta-red painted skirting strip along the base of the walls.
 *  - Windows are SMALL and high-set, with steel security grilles (horizontal bars) and
 *    a thin concrete chajja hood over each. They are NOT framed in dark timber — the
 *    old model's heavy brown surrounds appear nowhere in the footage.
 *  - Long stretches of wall are simply BLANK. The end elevations are almost solid
 *    plaster with a few windows grouped by the stair core, which is where the pipes
 *    are and where the staining is worst.
 *  - Big AC outdoor units stand on the ground against the wall, with their cables.
 *  - A plain concrete-coped parapet with no cornice, no banding, no frills.
 *
 * The old block is deleted rather than edited: it was a generic 1969-brick-palette
 * classroom shell with invented brown window surrounds, and no amount of colour
 * correction makes that read as this building.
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

const FLOORS = 4;
const FLOOR_H = 3.55;
const PLINTH = 0.95;

/** Weathered white plaster: base coat, blotches, and vertical rain streaks. */
function plasterMaterial(seed: number, grime = 0): THREE.MeshStandardMaterial {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;

  g.fillStyle = grime > 0 ? '#d6d2c8' : '#e4e0d7';
  g.fillRect(0, 0, S, S);

  const rnd = (n: number) => {
    const v = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
    return v - Math.floor(v);
  };

  // broad tonal blotches — a wall this old is never one white
  for (let i = 0; i < 220 + grime * 260; i++) {
    const x = rnd(i * 1.3) * S;
    const y = rnd(i * 2.7) * S;
    const r = 18 + rnd(i * 3.9) * 90;
    const grey = 198 + rnd(i * 5.3) * 42;
    g.fillStyle = `rgba(${grey},${grey - 4},${grey - 12},0.10)`;
    g.beginPath();
    g.ellipse(x, y, r, r * (0.5 + rnd(i * 7.1)), rnd(i * 11.7) * Math.PI, 0, Math.PI * 2);
    g.fill();
  }

  // vertical rain streaks — the dominant mark on the real elevations
  for (let i = 0; i < 90 + grime * 90; i++) {
    const x = rnd(i * 2.1) * S;
    const w = 1.5 + rnd(i * 4.3) * 7;
    const top = rnd(i * 6.1) * S * 0.7;
    const len = S * (0.15 + rnd(i * 8.9) * 0.6);
    const grad = g.createLinearGradient(0, top, 0, top + len);
    const dark = 120 + rnd(i * 9.7) * 60;
    grad.addColorStop(0, `rgba(${dark},${dark - 6},${dark - 14},0.22)`);
    grad.addColorStop(1, 'rgba(150,146,138,0)');
    g.fillStyle = grad;
    g.fillRect(x, top, w, len);
  }

  // vertical pipes shadow-lines are modelled separately, but a few dark drips read well
  for (let i = 0; i < 40; i++) {
    const x = rnd(i * 13.7) * S;
    g.fillStyle = `rgba(120,116,108,${0.06 + rnd(i * 17.3) * 0.12})`;
    g.fillRect(x, rnd(i * 19.1) * S * 0.4, 0.8 + rnd(i * 23.9) * 2, S * (0.3 + rnd(i * 29.3) * 0.6));
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, metalness: 0 });
}

/** Dark, wet, spalled band along the bottom of every wall. */
function decayedBaseMaterial(): THREE.MeshStandardMaterial {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  g.fillStyle = '#a8a49b';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 900; i++) {
    const v = Math.sin(i * 12.9898) * 43758.5453;
    const r = v - Math.floor(v);
    const v2 = Math.sin(i * 78.233) * 43758.5453;
    const r2 = v2 - Math.floor(v2);
    const dark = 70 + r * 70;
    g.fillStyle = `rgba(${dark},${dark - 3},${dark - 8},${0.25 + r2 * 0.4})`;
    g.beginPath();
    g.ellipse(r2 * S, r * S, 4 + r2 * 26, 3 + r * 16, 0, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.97, metalness: 0 });
}

/** Horizontal-bar security grille, drawn as a texture so it costs no geometry. */
function grilleMaterial(): THREE.MeshStandardMaterial {
  const W = 128;
  const H = 128;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, W, H);
  g.strokeStyle = '#6b6a67';
  g.lineWidth = 5;
  for (let y = 12; y < H; y += 22) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(W, y);
    g.stroke();
  }
  g.lineWidth = 6;
  for (const x of [5, W - 5]) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, H);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({
    map: tex,
    transparent: true,
    alphaTest: 0.35,
    roughness: 0.7,
    metalness: 0.35,
    side: THREE.DoubleSide
  });
}

export function buildVishwakarmaBhawan(opts: VishwakarmaOpts): { group: THREE.Group; label: string } {
  const { root, mats, rect } = opts;
  const floors = opts.floors ?? FLOORS;
  const floorH = opts.floorH ?? FLOOR_H;
  const plinthH = opts.plinthH ?? PLINTH;

  const [minX, minZ, maxX, maxZ] = rect;
  const W = maxX - minX;
  const D = maxZ - minZ;
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;

  const group = new THREE.Group();
  group.name = 'VishwakarmaBhawan';
  group.position.set(0, 0, 0);
  root.add(group);

  const add = (m: THREE.Mesh) => {
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };

  const plaster = plasterMaterial(3.1);
  const plasterEnd = plasterMaterial(7.7);
  const decay = decayedBaseMaterial();
  const grille = grilleMaterial();

  // clamp texture repeats to world size so the plaster does not look pixel-doubled
  plaster.map!.repeat.set(W / 6, floors * floorH / 4);
  plasterEnd.map!.repeat.set(D / 6, floors * floorH / 4);
  decay.map!.repeat.set(W / 3, 1);

  // ---------------------------------------------------------------------------
  // BODY — one mass, split into three vertical zones so the wall gets a stained
  // base, a clean middle and a slightly grey top. All three share the plaster map.
  // ---------------------------------------------------------------------------
  const bodyTop = plinthH + floors * floorH;

  // The real block is two clean storeys on top of two filthy ones - the wet, spalled
  // lower half is where every bit of the staining lives. Splitting the mass lets the
  // lower half take a grubbier plaster map without a decal or a second material pass.
  const lowerH = 1.6 * floorH;
  const upperH = floors * floorH - lowerH;
  const lower = add(new THREE.Mesh(new THREE.BoxGeometry(W, lowerH, D), plasterMaterial(5.3, 1)));
  lower.position.set(cx, plinthH + lowerH / 2, cz);
  const upper = add(new THREE.Mesh(new THREE.BoxGeometry(W, upperH, D), plaster));
  upper.position.set(cx, plinthH + lowerH + upperH / 2, cz);

  // plinth — grey, one step proud of the wall
  const plinth = add(new THREE.Mesh(new THREE.BoxGeometry(W + 0.22, plinthH, D + 0.22), mats.rubblePlinth));
  plinth.position.set(cx, plinthH / 2, cz);

  // decayed band sitting on the plinth: the wet, spalled 1.2 m the footage is soaked in
  const decayBand = add(new THREE.Mesh(new THREE.BoxGeometry(W + 0.05, 1.2, D + 0.05), decay));
  decayBand.position.set(cx, plinthH + 0.6, cz);

  // terracotta-red painted skirting, ~0.35 m, right along the base of the plaster
  const skirtMat = new THREE.MeshStandardMaterial({ color: 0x8f3b2a, roughness: 0.9 });
  for (const [w, d, x, z] of [
    [W + 0.06, 0.06, cx, minZ - 0.03],
    [W + 0.06, 0.06, cx, maxZ + 0.03]
  ] as Array<[number, number, number, number]>) {
    const s = add(new THREE.Mesh(new THREE.BoxGeometry(w, 0.35, d), skirtMat));
    s.position.set(x, plinthH + 0.175, z);
  }

  // roof slab + parapet — plain concrete coping, no cornice
  const roof = add(new THREE.Mesh(new THREE.BoxGeometry(W + 0.3, 0.28, D + 0.3), mats.concrete));
  roof.position.set(cx, bodyTop + 0.14, cz);
  const parapetH = 0.85;
  for (const [w, d, x, z] of [
    [W + 0.3, 0.22, cx, minZ - 0.15],
    [W + 0.3, 0.22, cx, maxZ + 0.15],
    [0.22, D + 0.3, minX - 0.15, cz],
    [0.22, D + 0.3, maxX + 0.15, cz]
  ] as Array<[number, number, number, number]>) {
    const p = add(new THREE.Mesh(new THREE.BoxGeometry(w, parapetH, d), plasterEnd));
    p.position.set(x, bodyTop + 0.28 + parapetH / 2, z);
  }

  // ---------------------------------------------------------------------------
  // WINDOWS
  // Small, high-set, grilled, with a thin chajja over each. Laid out along the two
  // long faces and sparsely on the ends, which is what the footage shows — the long
  // elevations are regular, the ends are nearly blank.
  // ---------------------------------------------------------------------------
  const winW = 1.55;
  const winH = 1.35;
  const sillAboveFloor = 0.95;
  const grilleMat = grille;
  const glassMat = mats.glassWindow;

  const windowAt = (side: 'n' | 's' | 'e' | 'w', along: number, y: number) => {
    // frame recess
    if (side === 'n' || side === 's') {
      const z = side === 'n' ? minZ - 0.06 : maxZ + 0.06;
      const glass = add(new THREE.Mesh(new THREE.BoxGeometry(winW, winH, 0.06), glassMat));
      glass.position.set(along, y, z);
      const gr = add(new THREE.Mesh(new THREE.PlaneGeometry(winW, winH), grilleMat));
      gr.position.set(along, y, z + (side === 'n' ? -0.05 : 0.05));
      gr.rotation.y = side === 'n' ? Math.PI : 0;
      // chajja hood
      const hood = add(new THREE.Mesh(new THREE.BoxGeometry(winW + 0.5, 0.10, 0.62), mats.concrete));
      hood.position.set(along, y + winH / 2 + 0.16, z + (side === 'n' ? -0.28 : 0.28));
    } else {
      const x = side === 'w' ? minX - 0.06 : maxX + 0.06;
      const glass = add(new THREE.Mesh(new THREE.BoxGeometry(0.06, winH, winW), glassMat));
      glass.position.set(x, y, along);
      const gr = add(new THREE.Mesh(new THREE.PlaneGeometry(winW, winH), grilleMat));
      gr.position.set(x + (side === 'w' ? -0.05 : 0.05), y, along);
      gr.rotation.y = side === 'w' ? -Math.PI / 2 : Math.PI / 2;
      const hood = add(new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.10, winW + 0.5), mats.concrete));
      hood.position.set(x + (side === 'w' ? -0.28 : 0.28), y + winH / 2 + 0.16, along);
    }
  };

  // long faces: a regular rhythm, 2.6 m centres
  // Bays are 3.9 m, not the 2.9 m first used: at 2.9 m the elevation read as an office
  // curtain wall. The footage has wide piers between windows, and whole bays with nothing
  // in them at all — the blank stretches are what make it look institutional and old.
  const nLong = Math.max(4, Math.floor(W / 3.9));
  const blankBay = (i: number) => {
    const v = Math.sin(i * 91.7 + 4.2) * 43758.5453;
    return (v - Math.floor(v)) < 0.22;
  };
  for (let f = 1; f <= floors; f++) {
    const y = plinthH + (f - 1) * floorH + sillAboveFloor + winH / 2;
    for (let i = 0; i < nLong; i++) {
      if (blankBay(i) && f !== 2) continue;
      const x = minX + (W / nLong) * (i + 0.5);
      windowAt('n', x, y);
      windowAt('s', x, y);
    }
  }

  // end walls: two small windows per floor, pushed to one side (the stair core),
  // leaving a large blank field — exactly the asymmetry in the footage
  for (let f = 1; f <= floors; f++) {
    const y = plinthH + (f - 1) * floorH + sillAboveFloor + winH / 2;
    for (const frac of [0.28, 0.46]) {
      windowAt('w', minZ + D * frac, y);
    }
  }

  // ---------------------------------------------------------------------------
  // STAIR CORE on the west end — the pipe riser and the worst of the staining.
  // ---------------------------------------------------------------------------
  const pipe = add(new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, floors * floorH, 8), mats.paintedPipeWhite));
  pipe.position.set(minX - 0.22, plinthH + (floors * floorH) / 2, minZ + D * 0.37);

  const stainC = document.createElement('canvas');
  stainC.width = 128;
  stainC.height = 512;
  const sg = stainC.getContext('2d')!;
  sg.clearRect(0, 0, 128, 512);
  const grad2 = sg.createLinearGradient(0, 0, 0, 512);
  grad2.addColorStop(0, 'rgba(96,90,80,0.55)');
  grad2.addColorStop(0.55, 'rgba(110,104,94,0.35)');
  grad2.addColorStop(1, 'rgba(120,114,104,0.05)');
  sg.fillStyle = grad2;
  sg.fillRect(28, 0, 72, 512);
  const stainTex = new THREE.CanvasTexture(stainC);
  stainTex.colorSpace = THREE.SRGBColorSpace;
  const stain = add(
    new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, floors * floorH * 0.92),
      new THREE.MeshStandardMaterial({ map: stainTex, transparent: true, roughness: 1, depthWrite: false })
    )
  );
  stain.position.set(minX - 0.03, plinthH + (floors * floorH * 0.92) / 2, minZ + D * 0.37);
  stain.rotation.y = -Math.PI / 2;
  stain.castShadow = false;

  // ---------------------------------------------------------------------------
  // GROUND-FLOOR ENTRANCE — recessed porch, grille shutter, modest sign board.
  // The footage has a plain opening with a security shutter, not a branded frontage.
  // ---------------------------------------------------------------------------
  const entX = minX + W * 0.34;
  const porchW = 5.2;
  const porchD = 2.2;

  const recess = add(new THREE.Mesh(new THREE.BoxGeometry(porchW, 2.6, 0.45), mats.darkSteel));
  recess.position.set(entX, plinthH + 1.3, minZ - 0.2);

  const shutter = add(new THREE.Mesh(new THREE.PlaneGeometry(porchW - 0.4, 2.35), grilleMat));
  shutter.position.set(entX, plinthH + 1.2, minZ - 0.44);
  shutter.rotation.y = Math.PI;

  // canopy slab over the entrance
  const canopy = add(new THREE.Mesh(new THREE.BoxGeometry(porchW + 1.4, 0.22, porchD), mats.concrete));
  canopy.position.set(entX, plinthH + 2.95, minZ - porchD / 2);

  // two columns carrying the canopy
  for (const dx of [-(porchW / 2 + 0.3), porchW / 2 + 0.3]) {
    const col = add(new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.95, 0.28), mats.concrete));
    col.position.set(entX + dx, plinthH + 1.475, minZ - porchD + 0.2);
  }

  // entrance steps up to the plinth
  for (let s = 0; s < 3; s++) {
    const stepD = 0.34;
    const step = add(new THREE.Mesh(new THREE.BoxGeometry(porchW + 1.0, 0.24, stepD), mats.concrete));
    step.position.set(entX, 0.12 + s * 0.24, minZ - porchD - (3 - s) * stepD + stepD / 2);
  }

  // the one piece of signage: a plain board over the entrance
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(4.6, 0.62, 0.09),
    mats.makeSignBoardMaterial(
      'विश्वकर्मा भवन',
      'VISHWAKARMA BHAWAN  •  Community College of Skill Development',
      '#f2efe8',
      '#1e3a6e',
      '#5b6b86'
    )
  );
  sign.position.set(entX, plinthH + 3.35, minZ - 0.06);
  sign.rotation.y = Math.PI;
  add(sign);

  // ---------------------------------------------------------------------------
  // CLUTTER that makes it read as a working building: AC units, cables, a bench.
  // ---------------------------------------------------------------------------
  const acMat = new THREE.MeshStandardMaterial({ color: 0xd8d6cf, roughness: 0.7 });
  for (const [ax, az] of [
    [minX + W * 0.18, maxZ + 0.55],
    [minX + W * 0.30, maxZ + 0.55],
    [minX + W * 0.62, maxZ + 0.55]
  ] as Array<[number, number]>) {
    const ac = add(new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.68, 0.34), acMat));
    ac.position.set(ax, 0.42, az);
    const fan = add(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.04, 12), mats.darkSteel));
    fan.rotation.x = Math.PI / 2;
    fan.position.set(ax, 0.42, az + 0.19);
  }

  return { group, label: 'Vishwakarma Bhawan (CCSD — B.Voc / D.Voc)' };
}
