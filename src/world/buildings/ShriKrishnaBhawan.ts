import * as THREE from 'three';
import { MaterialLibrary } from '../MaterialLibrary';
import { WalkableWorldPhysics } from '../WalkableWorldPhysics';
import { Rng } from '../SurfaceDetail';

/**
 * SHRI KRISHNA BHAWAN (B12) — the exterior replica.
 *
 * SOURCE OF TRUTH: `IMG_3074.mov` + `b12_360.mov`, both iPhone 17 Pro Max,
 * 2026-10-31 08:54/08:55 IST, 3840x2160 H.264, BT.709 full-range SDR. Key views are
 * vendored under `video-analysis/B12-360/` and catalogued in
 * `docs/VIDEO_ANALYSIS_LOG.md`.
 *
 * WHAT THE FOOTAGE SHOWS, and therefore what this file builds:
 *
 *  1. SIX storeys above the plinth, not five. Tall and narrow: roughly 3 window bays
 *     across the front elevation, ~30 m deep.
 *
 *  2. Two LARGE CIRCULAR ARC RAMPS sweeping out from a central stair. This is the
 *     detail the previous build got wrong in kind, not just in size: the ramps are not
 *     "two straight rails bolted on" — they are sweeping arcs of roughly 8 m radius
 *     that wrap around the forecourt, and on the northern side the arc is built AROUND
 *     an existing mature tree which grows straight up through the inner radius. That
 *     tree-in-the-arc is the most distinctive thing about the frontage.
 *
 *  3. A flat WHITE canopy fascia carrying "श्री कृष्णा भवन" in deep blue, supported on
 *     TWO square columns that sit proud of the facade, not cantilevered.
 *
 *  4. Ground floor: two glass double doors either side of a recessed notice alcove,
 *     flanked by louvred grille windows. Above: 3 bays per floor of windows set in
 *     CHOCOLATE/SIENNA square surrounds with vertical white security grilles.
 *
 *  5. An open-sided DOG-LEG STAIR TOWER at the north end, projecting past the building
 *     line, with solid rendered parapet bands, stainless railings and half-landings.
 *
 *  6. The rear elevation differs completely from the front: FIVE CONTINUOUS OPEN
 *     BALCONIES with slab edges and stainless railings, plus a narrow window column.
 *     The ground floor of the rear is the canteen service side, carrying a teal
 *     "CAFETERIA" sign with a yellow cup.
 *
 *  7. The ground around it, which the previous build left empty:
 *     - a BRICK-EDGED GARDEN BED running along the side and rear, ~0.5 m high, filled
 *       with soil and planted with the mature trees (this is the "boundary garden")
 *     - a red brick paver walkway wrapping the building
 *     - BEHIND the block, a large area of BARE COMPACTED SOIL with patchy grass and
 *       standing water, not lawn
 *     - the campus red-brick boundary wall with a white coping further out
 */

export interface ShriKrishnaContext {
  root: THREE.Group;
  mats: MaterialLibrary;
  physics: WalkableWorldPhysics;
}

/** Footprint and massing, all approximated from the footage. */
const B = {
  minX: -150,
  maxX: -130,
  minZ: -10,
  maxZ: 24,
  floors: 6,
  floorH: 3.5,
  plinthH: 0.9,
  /** East facade is the entrance side. */
  facadeX: -130
};

export function buildShriKrishnaBhawan(ctx: ShriKrishnaContext): void {
  const { root, mats, physics } = ctx;
  const rng = new Rng(0xb12b12);
  const fx = B.facadeX;
  const cz = (B.minZ + B.maxZ) * 0.5; // 7.0
  const depth = B.maxZ - B.minZ; // 34
  const width = B.maxX - B.minX; // 20
  const plinth = B.plinthH;
  const storeyH = B.floorH;
  const topY = plinth + B.floors * storeyH;

  const group = new THREE.Group();
  group.name = 'B12 Shri Krishna Bhawan';
  root.add(group);

  // =====================================================================
  // 1. MAIN MASS — deep 6-storey block, tan render with sienna pilasters
  // =====================================================================
  const mass = new THREE.Mesh(
    new THREE.BoxGeometry(width, B.floors * storeyH, depth),
    mats.renderTan
  );
  mass.position.set((B.minX + B.maxX) * 0.5, plinth + (B.floors * storeyH) * 0.5, cz);
  mass.castShadow = true;
  mass.receiveShadow = true;
  group.add(mass);

  // Parapet band + roof slab (the footage shows a plain rendered parapet, no tiles)
  const parapet = new THREE.Mesh(new THREE.BoxGeometry(width + 0.3, 0.85, depth + 0.3), mats.renderTan);
  parapet.position.set((B.minX + B.maxX) * 0.5, topY + 0.42, cz);
  parapet.castShadow = true;
  group.add(parapet);

  // Plinth band — dark granite skirting, seen skirting the whole base
  const plinthBand = new THREE.Mesh(new THREE.BoxGeometry(width + 0.24, plinth, depth + 0.24), mats.graniteNosing);
  plinthBand.position.set((B.minX + B.maxX) * 0.5, plinth * 0.5, cz);
  plinthBand.receiveShadow = true;
  group.add(plinthBand);
  physics.addFlatSlab(B.minX, B.minZ, B.maxX, B.maxZ, 0);

  // =====================================================================
  // 2. EAST FACADE — window bays, sienna surrounds, white grilles
  // =====================================================================
  const bayZ = [cz - 11.5, cz - 3.9, cz + 3.9, cz + 11.5];
  const winW = 4.6;
  const winH = 1.95;

  const addGrille = (cx: number, cy: number, z: number, w: number, h: number) => {
    const bays = 22;
    for (let i = 0; i < bays; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.035, h, 0.035), mats.securityGrilleWhite);
      bar.position.set(cx, cy, z - w * 0.5 + (i / (bays - 1)) * w);
      group.add(bar);
    }
    for (const yy of [cy - h * 0.5, cy + h * 0.5]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, w), mats.securityGrilleWhite);
      rail.position.set(cx, yy, z);
      group.add(rail);
    }
  };

  for (let f = 0; f < B.floors; f++) {
    const y = plinth + f * storeyH + storeyH * 0.52;
    const isGround = f === 0;
    for (const z of bayZ) {
      // Sienna surround: a proud square frame, the block's strongest facade rhythm.
      const surround = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, winH + 0.62, winW + 0.62),
        mats.columnBandRust
      );
      surround.position.set(fx + 0.08, y, z);
      surround.castShadow = true;
      group.add(surround);

      // Recessed reveal so the window sits INSIDE the frame rather than on it.
      const glass = new THREE.Mesh(new THREE.BoxGeometry(0.06, winH, winW), mats.glazingBlueTint);
      glass.position.set(fx - 0.02, y, z);
      group.add(glass);

      // Ground floor uses horizontal louvre slats; upper floors vertical security bars.
      // That difference is clearly visible in the front elevation frame.
      if (isGround) {
        for (let s = 0; s < 9; s++) {
          const slat = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, winW), mats.securityGrilleWhite);
          slat.position.set(fx + 0.05, y - winH * 0.42 + s * (winH * 0.84 / 8), z);
          group.add(slat);
        }
      } else {
        addGrille(fx + 0.05, y, z, winW, winH);
      }
    }
  }

  // Vertical sienna pilasters at the block ends — one is the stair-tower boundary.
  for (const pz of [B.minZ + 0.6, cz, B.maxZ - 0.6]) {
    const pil = new THREE.Mesh(new THREE.BoxGeometry(0.22, B.floors * storeyH, 0.9), mats.columnBandRust);
    pil.position.set(fx + 0.11, plinth + (B.floors * storeyH) * 0.5, pz);
    pil.castShadow = true;
    group.add(pil);
  }

  // =====================================================================
  // 3. ENTRANCE — porch on two columns, white fascia, dark blue board
  // =====================================================================
  const canopyY = 4.35;
  const canopyDepth = 3.3;
  const canopyW = 12.4;

  const canopy = new THREE.Mesh(
    new THREE.BoxGeometry(canopyDepth, 0.34, canopyW),
    mats.canopyFasciaWhite
  );
  canopy.position.set(fx + canopyDepth * 0.5, canopyY, cz);
  canopy.castShadow = true;
  group.add(canopy);

  // Two square columns, proud of the facade, carrying the porch — as in the footage.
  for (const pz of [cz - canopyW * 0.5 + 0.5, cz + canopyW * 0.5 - 0.5]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.62, canopyY, 0.62), mats.renderTan);
    col.position.set(fx + canopyDepth - 0.45, canopyY * 0.5, pz);
    col.castShadow = true;
    group.add(col);
    // Sienna cap and base to match the facade banding
    for (const yy of [0.22, canopyY - 0.22]) {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.2, 0.72), mats.columnBandRust);
      cap.position.set(fx + canopyDepth - 0.45, yy, pz);
      group.add(cap);
    }
  }

  // White fascia carrying the name board — deep blue lettering on white.
  const fascia = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.95, canopyW), mats.canopyFasciaWhite);
  fascia.position.set(fx + canopyDepth, canopyY + 0.3, cz);
  group.add(fascia);

  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(9.8, 0.78),
    mats.makeSignBoardMaterial(
      '\\u0936\\u094D\\u0930\\u0940 \\u0915\\u0943\\u0937\\u094D\\u0923\\u093E \\u092D\\u0935\\u0928',
      '',
      '#f6f5f1',
      '#1b3f8f',
      '#1b3f8f'
    )
  );
  board.rotation.y = Math.PI * 0.5;
  board.position.set(fx + canopyDepth + 0.06, canopyY + 0.3, cz);
  group.add(board);

  // Glazed entrance: two double doors either side of a recessed notice alcove.
  for (const dz of [-2.05, 2.05]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.55, 2.5), mats.glazingBlueTint);
    door.position.set(fx + 0.05, plinth + 1.28, cz + dz);
    group.add(door);
    // Door stiles so it reads as a framed double door, not a sheet of glass
    for (const oz of [-1.25, 0, 1.25]) {
      const stile = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.55, 0.06), mats.darkSteel);
      stile.position.set(fx + 0.1, plinth + 1.28, cz + dz + oz);
      group.add(stile);
    }
  }
  // Notice alcove between the doors — a framed board on the wall
  const alcove = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.9, 1.5), mats.champagneAcp);
  alcove.position.set(fx + 0.08, plinth + 1.5, cz);
  group.add(alcove);

  // =====================================================================
  // 4. CENTRAL STAIR — six 150 mm risers, granite treads and nosing
  // =====================================================================
  const risers = 6;
  const riserH = plinth / risers; // 0.15
  const treadD = 0.32;
  const stairHalfW = 3.1;
  const stairFootX = fx + 2.15 + risers * treadD;

  for (let k = 0; k < risers; k++) {
    const ty = (k + 1) * riserH;
    const xFront = stairFootX - k * treadD;
    const tread = new THREE.Mesh(new THREE.BoxGeometry(treadD, ty, stairHalfW * 2), mats.paverGreyLight);
    tread.position.set(xFront - treadD * 0.5, ty * 0.5, cz);
    tread.castShadow = true;
    tread.receiveShadow = true;
    group.add(tread);

    // Polished granite nosing — the dark line on every tread edge
    const nosing = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.025, stairHalfW * 2), mats.graniteNosing);
    nosing.position.set(xFront - 0.025, ty + 0.012, cz);
    group.add(nosing);

    physics.addFlatSlab(xFront - treadD, cz - stairHalfW, xFront, cz + stairHalfW, ty);
  }
  // Landing between stair head and doors
  const landing = new THREE.Mesh(new THREE.BoxGeometry(2.15, plinth, stairHalfW * 2), mats.paverGreyLight);
  landing.position.set(fx + 1.075, plinth * 0.5, cz);
  landing.receiveShadow = true;
  group.add(landing);
  physics.addFlatSlab(fx, cz - stairHalfW, fx + 2.15, cz + stairHalfW, plinth);

  // =====================================================================
  // 5. TWO CIRCULAR ARC RAMPS  ← the defining feature of the frontage
  //
  // These are true circular arcs, not flattened Béziers. Each sweeps ~85° of an
  // ~7.6 m radius circle, rising from plaza level to the 0.9 m landing. On the
  // north side the arc is built AROUND a mature tree: the tree is planted inside
  // the arc, at the centre of the circle, and grows through it.
  // =====================================================================
  const buildArcRamp = (side: number) => {
    const R = 7.6;                       // arc radius
    const rampW = 1.75;                  // clear walking width
    const centreX = fx + 3.0;            // circle centre, near the facade line
    const centreZ = cz + side * 1.0;     // slightly offset toward each flank
    const a0 = side > 0 ? -0.12 : Math.PI + 0.12; // start angle on the plaza side
    const a1 = side > 0 ? -Math.PI * 0.62 : Math.PI + Math.PI * 0.62;
    const SEGS = 26;

    const railPoints: Array<{ x: number; z: number; y: number; nx: number; nz: number }> = [];

    for (let i = 0; i < SEGS; i++) {
      const t0 = i / SEGS;
      const t1 = (i + 1) / SEGS;
      const ang0 = a0 + (a1 - a0) * t0;
      const ang1 = a0 + (a1 - a0) * t1;
      const p0 = new THREE.Vector2(centreX + Math.cos(ang0) * R, centreZ + Math.sin(ang0) * R);
      const p1 = new THREE.Vector2(centreX + Math.cos(ang1) * R, centreZ + Math.sin(ang1) * R);

      // Height rises from plaza to landing across the sweep
      const h0 = t0 * plinth;
      const h1 = t1 * plinth;

      const dx = p1.x - p0.x;
      const dz = p1.y - p0.y;
      const len = Math.hypot(dx, dz) + 0.06;

      const seg = new THREE.Mesh(new THREE.BoxGeometry(len, 0.16, rampW), mats.paverGreyLight);
      seg.position.set((p0.x + p1.x) * 0.5, (h0 + h1) * 0.5 - 0.08, (p0.y + p1.y) * 0.5);
      seg.rotation.y = -Math.atan2(dz, dx);
      seg.rotation.z = Math.atan2(h1 - h0, len);
      seg.castShadow = true;
      seg.receiveShadow = true;
      group.add(seg);

      // Dark stone band under the ramp — visible as a solid plinth in the footage
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(len, Math.max(0.1, (h0 + h1) * 0.5), rampW + 0.1), mats.graniteNosing);
      skirt.position.set((p0.x + p1.x) * 0.5, Math.max(0.05, (h0 + h1) * 0.5 * 0.5), (p0.y + p1.y) * 0.5);
      skirt.rotation.y = -Math.atan2(dz, dx);
      group.add(skirt);

      physics.addFlatSlab(
        Math.min(p0.x, p1.x) - rampW * 0.5, Math.min(p0.y, p1.y) - rampW * 0.5,
        Math.max(p0.x, p1.x) + rampW * 0.5, Math.max(p0.y, p1.y) + rampW * 0.5,
        (h0 + h1) * 0.5
      );

      const nX = Math.cos(ang0);
      const nZ = Math.sin(ang0);
      railPoints.push({ x: (p0.x + p1.x) * 0.5, z: (p0.y + p1.y) * 0.5, y: (h0 + h1) * 0.5, nx: nX, nz: nZ });
    }

    // Twin-tube stainless handrail on BOTH edges, top 1.06 m and mid 0.58 m
    for (const edge of [-1, 1]) {
      for (const [railH, r] of [[1.06, 0.032], [0.58, 0.024]] as const) {
        for (let i = 0; i < railPoints.length - 1; i++) {
          const a = railPoints[i];
          const b = railPoints[i + 1];
          const ax = a.x + a.nx * edge * rampW * 0.5;
          const az = a.z + a.nz * edge * rampW * 0.5;
          const bx = b.x + b.nx * edge * rampW * 0.5;
          const bz = b.z + b.nz * edge * rampW * 0.5;
          const len = Math.hypot(bx - ax, bz - az);
          if (len < 0.005) continue;
          const tube = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len + 0.03, 7), mats.chromeMetal);
          tube.position.set((ax + bx) * 0.5, (a.y + b.y) * 0.5 + railH, (az + bz) * 0.5);
          tube.rotation.z = Math.PI * 0.5;
          tube.rotation.y = -Math.atan2(bz - az, bx - ax);
          tube.castShadow = true;
          group.add(tube);
        }
      }
      for (let i = 0; i < railPoints.length; i += 2) {
        const a = railPoints[i];
        const px = a.x + a.nx * edge * rampW * 0.5;
        const pz = a.z + a.nz * edge * rampW * 0.5;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 1.06, 6), mats.chromeMetal);
        post.position.set(px, a.y + 0.53, pz);
        post.castShadow = true;
        group.add(post);
      }
    }

    // The tree planted at the centre of the arc, growing through it.
    // Only the northern arc has one in the footage; place it there.
    if (side < 0) {
      const trunkH = 5.4;
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.26, 0.36, trunkH, 9),
        mats.treeBarkPainted
      );
      trunk.position.set(centreX + 0.4, trunkH * 0.5, centreZ - 0.6);
      trunk.castShadow = true;
      group.add(trunk);
      for (let c = 0; c < 3; c++) {
        const canopy = new THREE.Mesh(
          new THREE.SphereGeometry(2.1 - c * 0.35, 10, 7),
          mats.foliageCanopy
        );
        canopy.position.set(centreX + 0.4 + rng.range(-0.7, 0.7), trunkH + 0.6 + c * 0.9, centreZ - 0.6 + rng.range(-0.7, 0.7));
        canopy.scale.y = 0.72;
        canopy.castShadow = true;
        group.add(canopy);
      }
    }
  };
  buildArcRamp(1);
  buildArcRamp(-1);

  // =====================================================================
  // 6. DOG-LEG STAIR TOWER at the north end, projecting past the block
  // =====================================================================
  const towerMinZ = B.maxZ - 0.4;
  const towerMaxZ = B.maxZ + 4.2;
  const towerMinX = fx - 3.6;
  const towerMaxX = fx + 0.6;
  const towerW = towerMaxX - towerMinX;
  const towerD = towerMaxZ - towerMinZ;

  // Solid rendered parapet bands, one per floor — the tower is open-sided with
  // solid spandrels, not an open steel frame.
  for (let f = 0; f < B.floors; f++) {
    const y = plinth + f * storeyH;
    for (const zz of [towerMinZ + towerD * 0.5]) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(towerW + 0.5, 0.28, towerD), mats.paverGreyLight);
      slab.position.set((towerMinX + towerMaxX) * 0.5, y + 0.14, zz);
      slab.castShadow = true;
      group.add(slab);
      // Spandrel band below the slab
      const band = new THREE.Mesh(new THREE.BoxGeometry(towerW + 0.5, 0.62, 0.18), mats.renderTan);
      band.position.set((towerMinX + towerMaxX) * 0.5, y - 0.17, towerMaxZ - 0.09);
      group.add(band);
    }
    // Two stair flights per storey: up along one side, back along the other
    for (const half of [0, 1]) {
      const flight = new THREE.Mesh(new THREE.BoxGeometry(towerW * 0.42, 0.16, towerD * 0.9), mats.paverGreyLight);
      flight.position.set(
        towerMinX + 0.35 + half * (towerW * 0.62),
        y + storeyH * (half === 0 ? 0.32 : 0.78),
        towerMinZ + towerD * 0.5
      );
      flight.rotation.x = half === 0 ? 0.38 : -0.38;
      group.add(flight);
    }
    // Stainless railing across the open edge
    for (const yy of [1.02, 0.56]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, towerD, 7), mats.chromeMetal);
      rail.rotation.x = Math.PI * 0.5;
      rail.position.set(towerMaxX, y + yy, towerMinZ + towerD * 0.5);
      group.add(rail);
    }
    for (let i = 0; i <= 4; i++) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 1.02, 6), mats.chromeMetal);
      post.position.set(towerMaxX, y + 0.51, towerMinZ + (i / 4) * towerD);
      group.add(post);
    }
  }
  physics.addFlatSlab(towerMinX, towerMinZ, towerMaxX, towerMaxZ, plinth);

  // =====================================================================
  // 7. REAR ELEVATION — five continuous open balconies
  // =====================================================================
  const rearX = B.minX;
  for (let f = 1; f < B.floors; f++) {
    const y = plinth + f * storeyH;
    // Balcony slab, full width of the rear elevation, projecting 1.5 m
    const balcony = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.22, depth - 2.0), mats.renderTan);
    balcony.position.set(rearX - 0.8, y + 0.05, cz);
    balcony.castShadow = true;
    balcony.receiveShadow = true;
    group.add(balcony);

    // Slab fascia in the sienna tone — the banded look in the rear frame
    const fasciaR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.30, depth - 2.0), mats.columnBandRust);
    fasciaR.position.set(rearX - 1.62, y - 0.05, cz);
    group.add(fasciaR);

    // Stainless balcony railing: top rail, mid rail, posts
    for (const yy of [1.02, 0.52]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.027, depth - 2.0, 7), mats.chromeMetal);
      rail.rotation.x = Math.PI * 0.5;
      rail.position.set(rearX - 1.55, y + yy, cz);
      group.add(rail);
    }
    for (let i = 0; i <= 14; i++) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.02, 6), mats.chromeMetal);
      post.position.set(rearX - 1.55, y + 0.51, cz - (depth - 2.0) * 0.5 + (i / 14) * (depth - 2.0));
      group.add(post);
    }
    // Windows behind the balcony
    for (const wz of [cz - 10, cz - 4.5, cz + 1, cz + 6.5, cz + 12]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.7, 1.9), mats.glazingBlueTint);
      win.position.set(rearX - 0.04, y + 1.35, wz);
      group.add(win);
    }
  }

  // =====================================================================
  // 8. THE TEAL "CAFETERIA" SIGN on the rear ground floor
  // =====================================================================
  const cafeSign = new THREE.Mesh(
    new THREE.PlaneGeometry(6.2, 1.5),
    mats.makeSignBoardMaterial('CAFETERIA', '', '#2fa8b8', '#ffffff', '#f2c230')
  );
  cafeSign.rotation.y = -Math.PI * 0.5;
  cafeSign.position.set(rearX - 0.06, plinth + 2.5, cz - 6.0);
  group.add(cafeSign);

  // =====================================================================
  // 9. GROUNDS — the part that was left empty
  // =====================================================================
  buildGrounds(ctx, group, rng);

  void topY;
}

/**
 * The surroundings, built from what the 360 walk actually shows rather than left
 * as blank plane:
 *  - brick-paver walkway wrapping the building
 *  - brick-edged planting beds (the "boundary garden") with soil and mature trees
 *  - bare compacted soil behind the block, with patchy grass and standing water
 *  - the campus red-brick boundary wall with a white coping beyond it
 */
function buildGrounds(ctx: ShriKrishnaContext, group: THREE.Group, rng: Rng): void {
  const { mats } = ctx;
  const cz = (B.minZ + B.maxZ) * 0.5;

  // ---- Brick paver walkway wrapping the east, north and south faces ----------
  const walkE = new THREE.Mesh(new THREE.BoxGeometry(13.0, 0.04, 46.0), mats.paverBrickRed);
  walkE.position.set(B.facadeX + 6.5, 0.02, cz);
  walkE.receiveShadow = true;
  group.add(walkE);

  // ---- BRICK-EDGED GARDEN BEDS ("boundary garden") ---------------------------
  // Low brick kerb ~0.45 m high holding soil, with trees planted in it. Runs along
  // the north side and down the west/rear, exactly as the walk shows.
  const bed = (
    [x0, z0, x1, z1]: [number, number, number, number],
    treeCount: number
  ) => {
    const w = x1 - x0;
    const d = z1 - z0;
    const h = 0.45;

    // Four brick walls around the bed
    const walls: Array<[number, number, number, number]> = [
      [(x0 + x1) * 0.5, z0, w, 0.24],
      [(x0 + x1) * 0.5, z1, w, 0.24],
      [x0, (z0 + z1) * 0.5, 0.24, d],
      [x1, (z0 + z1) * 0.5, 0.24, d]
    ];
    for (const [wx, wz, ww, wd] of walls) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(ww, h, wd), mats.redBrick);
      wall.position.set(wx, h * 0.5, wz);
      wall.castShadow = true;
      wall.receiveShadow = true;
      group.add(wall);
    }

    // Soil fill, slightly below the coping
    const soil = new THREE.Mesh(new THREE.BoxGeometry(w - 0.3, 0.1, d - 0.3), mats.bareCompactedEarth);
    soil.position.set((x0 + x1) * 0.5, h - 0.14, (z0 + z1) * 0.5);
    soil.receiveShadow = true;
    group.add(soil);

    // Mature trees standing in the bed
    for (let i = 0; i < treeCount; i++) {
      const tx = x0 + 1.2 + rng.next() * (w - 2.4);
      const tz = z0 + 1.2 + rng.next() * (d - 2.4);
      const trunkH = rng.range(4.2, 6.4);
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.34, trunkH, 9),
        mats.treeBarkPainted
      );
      trunk.position.set(tx, h + trunkH * 0.5, tz);
      trunk.castShadow = true;
      group.add(trunk);
      for (let c = 0; c < 3; c++) {
        const canopy = new THREE.Mesh(
          new THREE.SphereGeometry(rng.range(1.6, 2.5) - c * 0.3, 9, 7),
          mats.foliageCanopy
        );
        canopy.position.set(
          tx + rng.range(-0.8, 0.8),
          h + trunkH + 0.4 + c * 0.85,
          tz + rng.range(-0.8, 0.8)
        );
        canopy.scale.y = 0.7;
        canopy.castShadow = true;
        group.add(canopy);
      }
    }
  };

  // North flank bed, long and narrow, alongside the stair tower approach
  bed([B.facadeX + 2.0, B.maxZ + 6.0, B.facadeX + 22.0, B.maxZ + 10.5], 4);
  // South flank bed
  bed([B.facadeX + 2.0, B.minZ - 18.0, B.facadeX + 22.0, B.minZ - 13.5], 4);
  // Rear garden strip, along the west face
  bed([B.minX - 9.0, B.minZ + 3.0, B.minX - 4.5, B.maxZ - 3.0], 5);

  // ---- BARE COMPACTED SOIL BEHIND THE BLOCK --------------------------------
  // The 360 walk pans across a wide dusty expanse here with patchy grass and
  // standing water. It is emphatically NOT lawn, and it was previously a green
  // nothing. Large, flat, and covered in wear decals.
  const soilField = new THREE.Mesh(new THREE.PlaneGeometry(52, 40), mats.bareCompactedEarth);
  soilField.rotation.x = -Math.PI * 0.5;
  soilField.position.set(B.minX - 26, 0.006, cz);
  soilField.receiveShadow = true;
  group.add(soilField);

  // Sparse patchy grass — isolated low tufts, not a lawn layer
  for (let i = 0; i < 70; i++) {
    const px = B.minX - 50 + rng.next() * 46;
    const pz = cz - 19 + rng.next() * 38;
    const patch = new THREE.Mesh(
      new THREE.CircleGeometry(rng.range(0.7, 2.4), 7),
      mats.grassLawn
    );
    patch.rotation.x = -Math.PI * 0.5;
    patch.position.set(px, 0.012, pz);
    patch.receiveShadow = true;
    group.add(patch);
  }

  // Standing water in the low spots — the ponded puddles the walk shows clearly.
  for (let i = 0; i < 5; i++) {
    const puddle = new THREE.Mesh(new THREE.CircleGeometry(rng.range(1.4, 3.6), 14), mats.puddleWater);
    puddle.rotation.x = -Math.PI * 0.5;
    puddle.position.set(
      B.minX - 8 - rng.next() * 34,
      0.014,
      cz - 14 + rng.next() * 28
    );
    puddle.scale.set(1, rng.range(0.55, 0.9), 1);
    group.add(puddle);
  }

  // Wear decals across the soil field — dust, cracks, tyre scuff
  if (mats.groundDecals) {
    mats.groundDecals.scatter(
      group,
      [B.minX - 52, cz - 20, B.minX, cz + 20],
      { density: 1.5, y: 0.016, kinds: { patch: 0.12, crack: 0.2, oil: 0.1, dust: 0.6 } }
    );
    mats.groundDecals.scatter(
      group,
      [B.facadeX, cz - 23, B.facadeX + 13, cz + 23],
      { density: 1.8, y: 0.045, kinds: { patch: 0.2, crack: 0.28, oil: 0.18, dust: 0.34 } }
    );
  }

  // ---- CAMPUS BOUNDARY WALL beyond the soil, red brick with white coping ----
  for (const [wx, wz, ww, wd] of [
    [B.minX - 52, cz, 0.35, 44],
    [B.minX - 26, cz + 21, 52, 0.35]
  ] as Array<[number, number, number, number]>) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(ww, 2.3, wd), mats.redBrick);
    wall.position.set(wx, 1.15, wz);
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);
    const coping = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.16, 0.12, wd + 0.16), mats.champagneAcp);
    coping.position.set(wx, 2.36, wz);
    group.add(coping);
  }
}
