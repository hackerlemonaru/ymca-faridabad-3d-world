import * as THREE from 'three';
import type { MaterialLibrary } from '../MaterialLibrary';
import type { TreePlacement, TreeSpecies } from '../VegetationLibrary';

/**
 * THE COURT BETWEEN SHAKUNTALAM AND THE MECHANICAL BLOCK
 * ======================================================
 * Source: part 1 of the civil & mechanical pair, frames 1-55 at 1 fps, plus part 2's
 * opening pan. This is the space the camera walks through, and it was built wrong twice
 * over: as a narrow alley, and with a long solid grass block in the middle of it.
 *
 * WHAT IS ACTUALLY THERE
 * ----------------------
 * A broad paved court, roughly 16 m across, running the length of the block between the
 * two buildings. Not grass: a coarse brick-on-edge paver in a sand/near-white colour with
 * a yellow-brown band running through it, worn through to the bedding in patches and
 * carrying big pale-brown damp marks where water stands.
 *
 * Along the middle of it, parallel to the block, a LOW DARK-BRICK WALL about 0.9 m high
 * **with a white rendered coping** — thick, ~0.7 m, top wide enough to sit on, and that is
 * exactly what it is for: students sit along it in the shade. It is not continuous; it runs
 * in long segments with gaps at the cross-walks, and there are grey concrete bollards and
 * paving slabs where the gaps are.
 *
 * The trees are the other half of the space: a double row of thin-trunked, high-canopy
 * trees — neem and similar — with pale grey bark, thin trunks (0.18-0.28 m), sparse low
 * branches and the canopy starting 3 m up, so the court is shaded but not filled. A few
 * are thicker and shorter. White-painted collars on the two nearest the camera.
 *
 * Also present: green wheelie bins, a couple of white stone benches set into the wall line,
 * an open drain channel with square covers, and the stub of a service path to the far end.
 */

export interface CourtOpts {
  /** x of the stair bay, so the court keeps the approach clear */
  stairX?: number;
  root: THREE.Group;
  mats: MaterialLibrary;
  /** court rectangle [minX, minZ, maxX, maxZ] */
  rect: [number, number, number, number];
  /** x of the sitting wall */
  wallX: number;
  /** z range the wall runs over */
  wallZ: [number, number];
}

function rnd(n: number, seed: number): number {
  const v = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

/** Coarse brick-on-edge paving: sand ground, brick courses, wear and standing water. */
function courtPavingMap(): THREE.CanvasTexture {
  const S = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const r = (n: number) => rnd(n, 3.7);

  /* The joints are dark and 4-5 px wide, and the bricks swing a long way from pale cream to
   * wet ochre. Without that range the canvas averages out to flat sand at 10 m, which is
   * exactly how the court was reading: you could not tell it was brick on edge at all. */
  g.fillStyle = '#4c4438';                       // joint sand / bedding in shadow
  g.fillRect(0, 0, S, S);

  // bricks laid in running bond; colour drifts between sand, cream, dull ochre and wet brown
  const bh = 26;
  for (let row = 0; row * bh < S; row++) {
    const offset = row % 2 ? 34 : 0;
    for (let col = -1; col * 68 < S + 68; col++) {
      const x = col * 68 + offset;
      const y = row * bh;
      const t = r(row * 5.3 + col * 2.1);
      const base = t > 0.88 ? [106, 84, 62] : t > 0.72 ? [140, 116, 86]
        : t > 0.42 ? [188, 168, 136] : [206, 190, 158];
      const v = 0.74 + r(row + col * 3.3) * 0.42;
      g.fillStyle = `rgb(${Math.min(255, (base[0] * v) | 0)},${Math.min(255, (base[1] * v) | 0)},${Math.min(255, (base[2] * v) | 0)})`;
      g.fillRect(x + 2.5, y + 2.5, 63, bh - 5);
      // a worn top edge on some bricks, so the surface is not a flat grid
      if (t > 0.55) {
        g.fillStyle = 'rgba(255,248,230,0.10)';
        g.fillRect(x + 2.5, y + 2.5, 63, 4);
      }
    }
  }
  // the yellow-ochre band that runs across the court, and the darker bands
  g.fillStyle = 'rgba(190,146,64,0.52)';
  g.fillRect(0, S * 0.42, S, S * 0.10);
  g.fillStyle = 'rgba(104,86,62,0.34)';
  g.fillRect(0, S * 0.78, S, S * 0.06);
  // standing water: big soft pale-brown stains, not puddles with edges
  for (let i = 0; i < 22; i++) {
    const v = 128 + r(i * 3.1) * 40;
    g.fillStyle = `rgba(${v},${v - 12},${v - 34},0.20)`;
    g.beginPath();
    g.ellipse(r(i * 1.7) * S, r(i * 2.9) * S, 60 + r(i * 4.1) * 210,
      40 + r(i * 5.3) * 130, r(i * 6.7) * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  /* BROAD MOTTLING. Brick-by-brick contrast is invisible from 8 m; what reads at that
   * distance is patch-to-patch variation — patches where the mortar has washed out pale,
   * patches dark with damp, a wide soft sweep of wear across the middle. */
  for (let i = 0; i < 26; i++) {
    const dark = r(i * 7.7) > 0.5;
    const v = dark ? 96 + r(i * 2.2) * 26 : 196 + r(i * 2.2) * 40;
    g.fillStyle = `rgba(${v},${v - 10},${v - 30},${dark ? 0.16 : 0.20})`;
    g.beginPath();
    g.ellipse(r(i * 1.1) * S, r(i * 3.3) * S, 90 + r(i * 4.4) * 320,
      60 + r(i * 5.5) * 200, r(i * 6.6) * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  // grit and joint sand
  for (let i = 0; i < 3000; i++) {
    const v = 150 + r(i * 1.3) * 90;
    g.fillStyle = `rgba(${v},${v - 6},${v - 22},0.22)`;
    g.fillRect(r(i * 2.3) * S, r(i * 3.7) * S, 1 + r(i * 4.9) * 2.5, 1 + r(i * 5.1) * 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Dull red-brown brick for the sitting wall, mortar-heavy. */
function sittingWallBrickMap(): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const r = (n: number) => rnd(n, 9.1);
  g.fillStyle = '#8e8478';
  g.fillRect(0, 0, S, S);
  const bh = 16, bw = 42;
  for (let row = 0; row * bh < S; row++) {
    const off = row % 2 ? bw / 2 : 0;
    for (let col = -1; col * bw < S + bw; col++) {
      const t = r(row * 3.7 + col * 1.9);
      const rr = t > 0.88 ? 62 : 96 + t * 40;
      g.fillStyle = `rgb(${rr | 0},${(rr * 0.55) | 0},${(rr * 0.47) | 0})`;
      g.fillRect(col * bw + off + 1.2, row * bh + 1.2, bw - 2.4, bh - 2.4);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildMechCivilCourt(opts: CourtOpts): {
  group: THREE.Group;
  trees: TreePlacement[];
} {
  const { root, mats, rect, wallX, wallZ } = opts;
  const STAIR_X = opts.stairX ?? wallX;
  const [minX, minZ, maxX, maxZ] = rect;

  const group = new THREE.Group();
  group.name = 'MechCivilCourt';
  root.add(group);

  /* ---------------------------------------------------------------- the paving */
  /* The colour multiplies the canvas, and it is deliberately below white: the court is the
   * brightest, flattest surface in the whole campus under this sun, and at 1.0 it clipped to
   * cream and lost all its texture. 0.72 keeps the brick reading. */
  const paving = new THREE.MeshStandardMaterial({
    map: courtPavingMap(), color: 0xb8b2a4, roughness: 0.98, metalness: 0
  });
  // 3.2 m per tile: at 7 m the brick courses blurred into flat sand, which is exactly how
  // the old court read. The yellow band and the wet stains are in the canvas, so they now
  // recur every 3.2 m along the court the way they do in the footage.
  paving.map!.repeat.set((maxX - minX) / 2.6, (maxZ - minZ) / 2.6);
  /* '!' = relief and roughness only, keep the authored colour AND the canvas. Without the
   * '!' the library forces the tint to white, which quietly undid the knock-back below. */
  paving.userData.pbrName = '!paver_aged';
  paving.userData.pbrKeepMap = true;
  const cw = maxX - minX, cd = maxZ - minZ;
  const slab = new THREE.Mesh(new THREE.PlaneGeometry(cw, cd), paving);
  slab.rotation.x = -Math.PI / 2;
  slab.position.set((minX + maxX) / 2, 0.004, (minZ + maxZ) / 2);
  slab.receiveShadow = true;
  group.add(slab);

  /* ----------------------------------------------------------- the sitting wall
   * Dark brick, 0.9 m high, 0.7 m thick, with a white rendered coping that overhangs
   * 80 mm on each side. Built in four long segments with gaps at the cross-walks, and
   * each gap closed with a pair of grey bollards — which is exactly how it reads in the
   * footage, and what the students sit on. */
  const wallMat = new THREE.MeshStandardMaterial({
    map: sittingWallBrickMap(), roughness: 0.95
  });
  wallMat.map!.repeat.set(6, 0.6);
  wallMat.userData.pbrName = '!plaster_worn';
  const copingMat = new THREE.MeshStandardMaterial({ color: 0xe6e3d9, roughness: 0.86 });
  const bollardMat = new THREE.MeshStandardMaterial({ color: 0xcfcbc1, roughness: 0.9 });

  const seatH = 0.88;
  const seatT = 0.70;
  const segLen = (wallZ[1] - wallZ[0]) / 4.4;
  let z = wallZ[0];
  let seg = 0;
  while (z < wallZ[1] - 0.5) {
    const len = Math.min(segLen, wallZ[1] - z);
    if (seg % 4 !== 3) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(seatT, seatH, len), wallMat);
      w.position.set(wallX, seatH / 2, z + len / 2);
      w.castShadow = true;
      w.receiveShadow = true;
      group.add(w);
      // rendered coping, 80 mm proud, with a chamfered bead
      const cop = new THREE.Mesh(new THREE.BoxGeometry(seatT + 0.16, 0.09, len + 0.02), copingMat);
      cop.position.set(wallX, seatH + 0.045, z + len / 2);
      cop.castShadow = true;
      group.add(cop);
      const bead = new THREE.Mesh(new THREE.BoxGeometry(seatT + 0.20, 0.035, len + 0.02), copingMat);
      bead.position.set(wallX, seatH + 0.005, z + len / 2);
      group.add(bead);
    } else {
      // gap: two bollards and a level change in the paving
      for (const dz of [len * 0.3, len * 0.7]) {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.75, 8), bollardMat);
        b.position.set(wallX, 0.375, z + dz);
        b.castShadow = true;
        group.add(b);
      }
    }
    z += len;
    seg++;
  }

  /* ------------------------------------------------------------------ benches
   * White stone benches continuing the wall line: a slab on two short块 legs. */
  const benchMat = new THREE.MeshStandardMaterial({ color: 0xdedbd0, roughness: 0.88 });
  for (const bz of [wallZ[0] + segLen * 0.55, wallZ[0] + segLen * 2.55]) {
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.10, 2.4), benchMat);
    top.position.set(wallX - 1.35, 0.46, bz);
    top.castShadow = true;
    group.add(top);
    for (const dz of [-0.85, 0.85]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.28), benchMat);
      leg.position.set(wallX - 1.35, 0.21, bz + dz);
      group.add(leg);
    }
  }

  /* -------------------------------------------------------------- the trees
   * A double row either side of the wall line, thin trunks, high sparse canopy. The
   * species pick and the scale range are deliberate: neem/ashoka read thin and tall, and
   * the occasional peepal is the thick one. Trunks get a white painted collar at the foot,
   * which is in every frame. */
  const trees: TreePlacement[] = [];
  const collarMat = new THREE.MeshStandardMaterial({ color: 0xf0ede4, roughness: 0.85 });
  /* THIN AND SPARSE, which is what the user asked for and what the footage shows: pale
   * thin trunks, the canopy starting 3-4 m up, and enough gap between them that the block
   * behind is visible from the court. The first pass at 6.5-9.5 m spacing with scale ~1.4
   * produced a solid wall of canopy and hid the building completely. */
  const rows = [wallX - 3.0, wallX + 3.2];
  let k = 0;
  for (const rx of rows) {
    for (let z = wallZ[0] + 4; z < wallZ[1] - 3; z += 11.5 + rnd(k * 1.7, 2.2) * 4.0) {
      k++;
      const thin = rnd(k * 3.3, 5.1) > 0.18;
      const species = rnd(k * 7.7, 1.3) > 0.78 ? 'peepal' : rnd(k * 2.9, 4.4) > 0.5 ? 'neem' : 'ashoka';
      const scale = thin ? 0.78 + rnd(k * 4.1, 6.6) * 0.30 : 1.05 + rnd(k * 5.3, 8.8) * 0.25;
      const tx = rx + (rnd(k * 6.1, 3.3) - 0.5) * 1.8;
      const tz = z + (rnd(k * 8.3, 9.9) - 0.5) * 2.2;
      // never in front of the stair: the court has to stay open where the flight lands
      /* The approach to the entrance must stay open. The landing and its columns project
       * 2.4 m and the flight 5.6 m, and a canopy in front of them is what turned the previous
       * render into a picture of a tree with a building behind it. */
      if (Math.abs(tx - STAIR_X) < 7.5 && tz > wallZ[1] - 15) continue;
      // Instanced by the caller: the court only decides WHERE and WHAT, so the whole
      // campus keeps one instanced forest rather than a second unbatched one.
      trees.push({
        x: tx, z: tz, species: species as TreeSpecies, scale,
        rotation: rnd(k * 9.1, 7.7) * Math.PI * 2
      });
      // painted collar at the foot of the trunk
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.30, 0.55, 8), collarMat);
      collar.position.set(tx, 0.27, tz);
      group.add(collar);
    }
  }

  /* ------------------------------------------------------------ the clutter
   * Green wheelie bins by the stair, drain covers, and the white kerb blocks that edge
   * the court where it meets the tarmac. */
  const binMat = new THREE.MeshStandardMaterial({ color: 0x2f6b3a, roughness: 0.7 });
  const binLid = new THREE.MeshStandardMaterial({ color: 0x27572f, roughness: 0.65 });
  for (const [bx, bz] of [
    [wallX + 3.6, wallZ[0] + 11],
    [wallX + 3.6, wallZ[0] + 11.9],
    [wallX - 3.8, wallZ[0] + 26]
  ] as Array<[number, number]>) {
    const bin = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.95, 0.72), binMat);
    bin.position.set(bx, 0.475, bz);
    bin.castShadow = true;
    group.add(bin);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.10, 0.76), binLid);
    lid.position.set(bx, 1.0, bz);
    group.add(lid);
  }
  // drain covers down the middle of the court
  const drainMat = new THREE.MeshStandardMaterial({ color: 0x5d5b56, roughness: 0.9, metalness: 0.3 });
  for (let z = wallZ[0] + 8; z < wallZ[1]; z += 14) {
    const d = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.03, 0.7), drainMat);
    d.position.set(wallX + 1.9, 0.02, z);
    group.add(d);
  }
  // white-painted kerb blocks along the tarmac edge
  const kerbMat = new THREE.MeshStandardMaterial({ color: 0xe9e6dc, roughness: 0.9 });
  for (let z = wallZ[0]; z < wallZ[1]; z += 1.6) {
    const kb = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.24, 0.42), kerbMat);
    kb.position.set(minX + 0.5, 0.12, z + 0.8);
    kb.castShadow = true;
    group.add(kb);
  }

  return { group, trees };
}
