import * as THREE from 'three';
import { MaterialLibrary } from '../MaterialLibrary';
import { WalkableWorldPhysics } from '../WalkableWorldPhysics';
import { Rng } from '../SurfaceDetail';

/**
 * SHRI KRISHNA BHAWAN (B12) — exterior replica, v2.
 *
 * v1 got the massing roughly right and the *reading* of it wrong, so this file is a
 * rebuild rather than a patch. Everything below is traceable to a still in
 * `video-analysis/B12-360/`, and the still is named at each element.
 *
 *  01_east_elevation_entrance.jpg   porch, canopy, blue name board, doors, granite steps
 *  02_east_elevation_wide.jpg       full east frontage, pier rhythm, banner wall
 *  03_north_stair_tower.jpg         long elevation + OPEN DOG-LEG STAIR, full height
 *  05_arc_ramp_and_tree.jpg         the sweeping arc ramp, tree in the arc, brick pavers
 *  06_south_side_garden_bed.jpg     brick-edged bed + coping, walkway, poster wall
 *  07_rear_balconies_cafeteria_sign.jpg  5 balconies, core window column, CAFETERIA sign
 *
 * WHAT CHANGED FROM v1, and why
 *  - Blocks are 18 x 32 m, not 20 x 34. The entrance elevation in 01 is ~18 m: four
 *    window bays with narrow piers. At 34 m the front read as a slab, not a facade.
 *  - Glazing is real. v1 drew a tinted plane flush with a sienna frame and the frame
 *    dominated, so every floor read as a blank recessed panel. Now each window is a
 *    recessed dark pane behind a proud sienna surround with individual white vertical
 *    grille bars, which is the actual rhythm of 01 and 03.
 *  - The canopy is CANTILEVERED on two soffit beams. 01 shows no columns: the slab is
 *    carried off the facade and the blue board hangs on its fascia.
 *  - The stair is an open switchback in its own projecting tower, and it runs from the
 *    plinth to the roof, with a solid sienna parapet on the closed side. v1's version
 *    read as a stub because the flights were implied, not built.
 *  - Two arc ramps, mirrored, each wrapping a tree. v1 built them but the landing edge
 *    and the second arc did not resolve.
 *  - The bare field behind is soil with a few large irregular worn patches. v1 laid
 *    coplanar grass discs, puddle discs AND ground-decals all within 12 mm of each
 *    other, which z-fought into the black blotches visible from the air.
 */

export interface ShriKrishnaContext {
  root: THREE.Group;
  mats: MaterialLibrary;
  physics: WalkableWorldPhysics;
}

/**
 * Footprint matches the interior shell in CampusBuilder.ts (`furnishCafeteria(-149,
 * -131, -9, 23, …)`), so the bespoke exterior and the enterable interior cannot drift
 * apart. Approximated from 01/03: ~18 m frontage, ~32 m deep, ground + five upper
 * storeys.
 */
const B = {
  minX: -149,
  maxX: -131,
  minZ: -9,
  maxZ: 23,
  floors: 6,
  floorH: 3.5,
  plinth: 0.9,
  /** East facade is the entrance side. */
  facadeX: -131
};

export function buildShriKrishnaBhawan(ctx: ShriKrishnaContext): void {
  const { root, mats, physics } = ctx;
  const rng = new Rng(0xb12b12);

  const fx = B.facadeX;
  const cx = (B.minX + B.maxX) * 0.5;
  const cz = (B.minZ + B.maxZ) * 0.5; // 7
  const width = B.maxX - B.minX; // 18
  const depth = B.maxZ - B.minZ; // 32
  const plinth = B.plinth;
  const storeyH = B.floorH;
  const bodyH = B.floors * storeyH; // 21.0
  const topY = plinth + bodyH; // 21.9

  const group = new THREE.Group();
  group.name = 'B12 Shri Krishna Bhawan';
  root.add(group);

  const box = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    shadow = true
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    if (shadow) {
      m.castShadow = true;
      m.receiveShadow = true;
    } else {
      m.receiveShadow = true;
    }
    group.add(m);
    return m;
  };

  // =====================================================================
  // 1. MASS
  // =====================================================================
  box(width, bodyH, depth, cx, plinth + bodyH * 0.5, cz, mats.renderTan);

  // Dark granite plinth band — a continuous skirting in every still (01, 03, 06).
  box(width + 0.26, plinth, depth + 0.26, cx, plinth * 0.5, cz, mats.darkGranite);

  // Roof: cornice slab + parapet. 03 and 07 both show a plain rendered parapet with a
  // projecting cornice, no roof tile overhang.
  box(width + 0.5, 0.22, depth + 0.5, cx, topY + 0.11, cz, mats.whitePlaster);
  box(width + 0.1, 0.95, depth + 0.1, cx, topY + 0.22 + 0.475, cz, mats.renderTan);

  physics.addFlatSlab(B.minX, B.minZ, B.maxX, B.maxZ, plinth);

  // =====================================================================
  // 2. EAST ELEVATION — the frontage that 01 and 02 frame head-on
  // =====================================================================
  // Six bays over the 32 m frontage. The entrance face is the LONG face (the building
  // is 18 m deep x 32 m wide), which is why 01 shows four windows above the canopy and
  // more running off both edges of the frame.
  const bayZ = [cz - 11.2, cz - 6.8, cz - 2.4, cz + 2.4, cz + 6.8, cz + 11.2];
  const winW = 3.0;
  const winH = 1.95;
  const surroundD = 0.18;

  /**
   * A proud sienna surround built from FOUR members around an open reveal, the dark
   * recessed pane inside it, and individual white vertical grille bars.
   *
   * The four-member frame is the whole point: v1 drew the surround as one solid box,
   * which covered the pane behind it, so every window rendered as a blank sienna panel.
   */
  const windowUnit = (z: number, y: number, w: number, h: number, bars: boolean) => {
    const t = 0.17; // frame thickness
    const outX = fx + surroundD * 0.5;
    // Head and cill members
    box(surroundD, t, w + t * 2, outX, y + h * 0.5 + t * 0.5, z, mats.columnBandRust);
    box(surroundD, t, w + t * 2, outX, y - h * 0.5 - t * 0.5, z, mats.columnBandRust);
    // Jamb members
    box(surroundD, h, t, outX, y, z - w * 0.5 - t * 0.5, mats.columnBandRust);
    box(surroundD, h, t, outX, y, z + w * 0.5 + t * 0.5, mats.columnBandRust);
    // Recessed reveal (dark) — this is what makes a window read as a hole.
    box(0.06, h, w, fx + 0.03, y, z, mats.glazingBlueTint, false);
    box(0.02, h, w, fx + 0.06, y, z, mats.blackGranitePolished, false);

    if (bars) {
      const n = Math.max(8, Math.round(w / 0.17));
      for (let i = 0; i < n; i++) {
        const bz = z - w * 0.5 + (i / (n - 1)) * w;
        box(0.05, h - 0.04, 0.03, fx + 0.12, y, bz, mats.securityGrilleWhite);
      }
    }
    for (const yy of [y - h * 0.5 - 0.02, y + h * 0.5 + 0.02]) {
      box(0.06, 0.05, w + 0.1, fx + 0.14, yy, z, mats.securityGrilleWhite);
    }
    // Sill
    box(0.24, 0.08, w + 0.36, fx + 0.12, y - h * 0.5 - 0.09, z, mats.darkGranite);
  };

  for (let f = 1; f < B.floors; f++) {
    const y = plinth + f * storeyH + storeyH * 0.55;
    for (const z of bayZ) windowUnit(z, y, winW, winH, true);
  }

  // Ground floor: two louvred windows flanking the entrance, per 01.
  for (const z of [cz - 6.6, cz + 6.6]) {
    windowUnit(z, plinth + 1.85, 3.4, 1.7, true);
  }

  // Full-height sienna pilasters: the corners and the two piers that break the bays.
  for (const pz of [B.minZ + 0.5, cz - 9.0, cz - 4.6, cz + 4.6, cz + 9.0, B.maxZ - 0.5]) {
    box(0.26, bodyH, 0.85, fx + 0.13, plinth + bodyH * 0.5, pz, mats.columnBandRust);
  }
  // Corner quoin bands, reading as the darker vertical edge in 01 and 03.
  for (const pz of [B.minZ + 0.06, B.maxZ - 0.06]) {
    box(0.16, bodyH, 0.16, B.minX + 0.08, plinth + bodyH * 0.5, pz, mats.columnBandRust);
  }

  // =====================================================================
  // 3. PORCH — cantilevered white canopy, blue Devanagari board
  // =====================================================================
  const canY = plinth + storeyH * 0.92; // ~4.1 m, just under the first floor band
  const canProj = 3.5;
  const canSpan = 11.2;

  // Soffit beams first (nothing hangs in mid-air visually if these are present).
  for (const bz of [cz - canSpan * 0.5 + 0.7, cz + canSpan * 0.5 - 0.7]) {
    box(canProj - 0.2, 0.42, 0.42, fx + canProj * 0.5, canY - 0.21, bz, mats.renderTan);
  }
  // Slab
  box(canProj, 0.3, canSpan, fx + canProj * 0.5, canY, cz, mats.canopyFasciaWhite);
  // Fascia on the three exposed edges + the white board under it
  box(0.12, 0.98, canSpan, fx + canProj, canY + 0.2, cz, mats.canopyFasciaWhite);
  for (const side of [-1, 1]) {
    box(canProj, 0.98, 0.12, fx + canProj * 0.5, canY + 0.2, cz + side * canSpan * 0.5, mats.canopyFasciaWhite);
  }

  // The board: white ground, deep blue Devanagari, as in 01.
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(9.6, 0.72),
    mats.makeSignBoardMaterial(
      '\u0936\u094D\u0930\u0940 \u0915\u0943\u0937\u094D\u0923\u093E \u092D\u0935\u0928',
      '',
      '#f7f6f2',
      '#1b3f8f',
      '#1b3f8f'
    )
  );
  board.rotation.y = Math.PI * 0.5;
  board.position.set(fx + canProj + 0.075, canY + 0.2, cz);
  group.add(board);

  // =====================================================================
  // 4. ENTRANCE — glazed doors either side of the notice panel
  // =====================================================================
  for (const dz of [-2.5, 2.5]) {
    box(0.1, 2.75, 2.6, fx + 0.06, plinth + 1.375, cz + dz, mats.glazingBlueTint, false);
    box(0.14, 0.16, 2.7, fx + 0.07, plinth + 2.75, cz + dz, mats.darkSteel);
    for (const oz of [-1.3, 0, 1.3]) {
      box(0.12, 2.75, 0.07, fx + 0.09, plinth + 1.375, cz + dz + oz, mats.darkSteel);
    }
  }
  // Central notice alcove: a sand-coloured framed board, the thing the eye lands on.
  box(0.1, 2.05, 1.55, fx + 0.05, plinth + 1.4, cz, mats.champagneAcp);
  box(0.14, 2.2, 1.7, fx + 0.02, plinth + 1.4, cz, mats.darkBrownTrim);

  // Two small wall boards flanking the porch, seen in 01 and 03.
  for (const [pz, mat] of [
    [cz - 8.4, mats.royalBlueAcp],
    [cz + 8.4, mats.stoneDadoTile]
  ] as Array<[number, THREE.Material]>) {
    box(0.08, 1.5, 0.95, fx + 0.05, plinth + 2.2, pz, mat);
  }

  // ---- NORTH ELEVATION (still 03): two wide bays per upper floor ----------
  // This is the elevation the stair tower projects from, and 03 shows it carrying two
  // grille-fronted windows per floor between the corner and the tower.
  const northWindow = (x: number, y: number, w: number, h: number) => {
    const t = 0.17;
    const outZ = B.minZ - 0.09;
    box(w + t * 2, t, 0.18, x, y + h * 0.5 + t * 0.5, outZ, mats.columnBandRust);
    box(w + t * 2, t, 0.18, x, y - h * 0.5 - t * 0.5, outZ, mats.columnBandRust);
    box(t, h, 0.18, x - w * 0.5 - t * 0.5, y, outZ, mats.columnBandRust);
    box(t, h, 0.18, x + w * 0.5 + t * 0.5, y, outZ, mats.columnBandRust);
    box(w, h, 0.06, x, y, B.minZ - 0.03, mats.glazingBlueTint, false);
    box(w, h, 0.02, x, y, B.minZ - 0.06, mats.blackGranitePolished, false);
    const n = Math.max(8, Math.round(w / 0.17));
    for (let i = 0; i < n; i++) {
      box(0.03, h - 0.04, 0.05, x - w * 0.5 + (i / (n - 1)) * w, y, B.minZ - 0.12, mats.securityGrilleWhite);
    }
    box(w + 0.3, 0.08, 0.24, x, y - h * 0.5 - 0.09, B.minZ - 0.12, mats.darkGranite);
  };

  for (let f = 1; f < B.floors; f++) {
    const y = plinth + f * storeyH + storeyH * 0.55;
    northWindow(B.minX + 4.2, y, 2.9, 1.8);
    northWindow(B.minX + 8.6, y, 2.9, 1.8);
  }
  northWindow(B.minX + 4.2, plinth + 1.8, 2.6, 1.5);
  northWindow(B.minX + 8.6, plinth + 1.8, 2.6, 1.5);

  // =====================================================================
  // 5. GRANITE ENTRANCE STEPS + stainless handrails
  // =====================================================================
  const risers = 5;
  const riserH = plinth / risers; // 0.18
  const treadD = 0.34;
  const stepHalfW = 4.5;
  const stepFoot = fx + 1.6 + risers * treadD;

  for (let k = 0; k < risers; k++) {
    const ty = (k + 1) * riserH;
    const xFront = stepFoot - k * treadD;
    box(treadD, ty, stepHalfW * 2, xFront - treadD * 0.5, ty * 0.5, cz, mats.blackGranitePolished);
    box(0.06, 0.03, stepHalfW * 2, xFront - 0.03, ty + 0.015, cz, mats.graniteNosing);
    physics.addFlatSlab(xFront - treadD, cz - stepHalfW, xFront, cz + stepHalfW, ty);
  }
  // Landing at the doors
  box(1.6, plinth, stepHalfW * 2, fx + 0.8, plinth * 0.5, cz, mats.blackGranitePolished);
  physics.addFlatSlab(fx, cz - stepHalfW, fx + 1.6, cz + stepHalfW, plinth);

  // Handrails: uprights + two tubes, both sides of the steps (01 foreground).
  for (const side of [-1, 1]) {
    const rz = cz + side * (stepHalfW - 0.12);
    for (let i = 0; i <= 3; i++) {
      const x = stepFoot - 0.2 - i * 1.15;
      box(0.05, 1.0, 0.05, x, plinth * 0.5 + 0.5, rz, mats.chromeMetal);
    }
    for (const ry of [1.0, 0.55]) {
      const tube = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.03, risers * treadD + 0.5, 8),
        mats.chromeMetal
      );
      tube.rotation.z = Math.PI * 0.5;
      tube.position.set(stepFoot - 0.2 - (risers * treadD) * 0.5, plinth * 0.5 + ry + 0.12, rz);
      group.add(tube);
    }
  }

  // =====================================================================
  // 6. TWO ARC RAMPS, mirrored, each wrapping a mature tree  (still 05)
  //
  // Polar sweep about a centre out in the forecourt: the deck leaves the landing at
  // plinth height, sweeps ~90 deg away from the facade and comes down to the pavers.
  // The tree stands just outside the arc, so the ramp visibly curves around it.
  // =====================================================================
  const buildArcRamp = (side: number) => {
    const R = 6.2;
    const rampW = 1.75;
    const centreX = fx + 7.4;
    const centreZ = cz + side * 4.5;
    const SEGS = 24;
    const a0 = Math.PI; // at the landing, against the facade
    const a1 = Math.PI * 0.5; // out in the forecourt, at grade

    const pt = (a: number) => new THREE.Vector2(centreX + Math.cos(a) * R, centreZ + Math.sin(a) * R * side);
    const hAt = (t: number) => plinth * (1 - t);

    for (let i = 0; i < SEGS; i++) {
      const t0 = i / SEGS;
      const t1 = (i + 1) / SEGS;
      const p0 = pt(a0 + (a1 - a0) * t0);
      const p1 = pt(a0 + (a1 - a0) * t1);
      const h0 = hAt(t0);
      const h1 = hAt(t1);
      const dx = p1.x - p0.x;
      const dz = p1.y - p0.y;
      const len = Math.hypot(dx, dz) + 0.05;

      const seg = new THREE.Mesh(new THREE.BoxGeometry(len, 0.14, rampW), mats.concrete);
      seg.position.set((p0.x + p1.x) * 0.5, (h0 + h1) * 0.5 - 0.07, (p0.y + p1.y) * 0.5);
      seg.rotation.y = -Math.atan2(dz, dx);
      seg.rotation.z = Math.atan2(h1 - h0, len);
      seg.castShadow = true;
      seg.receiveShadow = true;
      group.add(seg);

      // Dark stone skirt: the solid band under the deck in 05.
      const skirtH = Math.max(0.06, (h0 + h1) * 0.5);
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(len, skirtH, rampW + 0.08), mats.darkGranite);
      skirt.position.set((p0.x + p1.x) * 0.5, skirtH * 0.5, (p0.y + p1.y) * 0.5);
      skirt.rotation.y = -Math.atan2(dz, dx);
      group.add(skirt);

      physics.addFlatSlab(
        Math.min(p0.x, p1.x) - rampW * 0.5,
        Math.min(p0.y, p1.y) - rampW * 0.5,
        Math.max(p0.x, p1.x) + rampW * 0.5,
        Math.max(p0.y, p1.y) + rampW * 0.5,
        (h0 + h1) * 0.5
      );

      // Twin-tube stainless handrail along both edges, angled with the deck.
      for (const edge of [-1, 1]) {
        const nx = Math.cos(a0 + (a1 - a0) * t0) * edge * rampW * 0.5;
        const nz = Math.sin(a0 + (a1 - a0) * t0) * side * edge * rampW * 0.5;
        for (const [rh, r] of [[1.06, 0.028], [0.56, 0.022]] as const) {
          const tube = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len + 0.04, 7), mats.chromeMetal);
          tube.position.set(
            (p0.x + p1.x) * 0.5 + nx,
            (h0 + h1) * 0.5 + rh,
            (p0.y + p1.y) * 0.5 + nz
          );
          tube.rotation.y = -Math.atan2(dz, dx);
          tube.rotation.z = Math.PI * 0.5 - Math.atan2(h1 - h0, len);
          group.add(tube);
        }
        if (i % 4 === 0) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 1.06, 6), mats.chromeMetal);
          post.position.set(p0.x + nx, h0 + 0.53, p0.y + nz);
          group.add(post);
        }
      }
    }

    // The tree the arc is built around — planted just outside the deck at mid-sweep.
    const tm = a0 + (a1 - a0) * 0.55;
    const tx = centreX + Math.cos(tm) * (R + 1.0);
    const tz = centreZ + Math.sin(tm) * (R + 1.0) * side;
    const trunkH = 6.8;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.42, trunkH, 10), mats.treeBarkPainted);
    trunk.position.set(tx, trunkH * 0.5, tz);
    trunk.castShadow = true;
    group.add(trunk);
    for (let c = 0; c < 4; c++) {
      const canopy = new THREE.Mesh(
        new THREE.SphereGeometry(2.5 - c * 0.35, 10, 8),
        mats.foliageCanopy
      );
      canopy.position.set(tx + rng.range(-0.9, 0.9), trunkH + 0.3 + c * 1.0, tz + rng.range(-0.9, 0.9));
      canopy.scale.y = 0.72;
      canopy.castShadow = true;
      group.add(canopy);
    }
    physics.addWallBox(tx - 0.45, 0, tz - 0.45, tx + 0.45, 6, tz + 0.45);
  };

  buildArcRamp(1);
  buildArcRamp(-1);

  // =====================================================================
  // 7. OPEN DOG-LEG STAIR TOWER — projecting past the north face  (still 03)
  //
  // The single most recognisable thing on the long elevation: an open switchback
  // climbing the full six storeys, solid sienna parapet on the closed side, stainless
  // railings on the open side, granite steps on the ground flight.
  // =====================================================================
  {
    const tMinX = B.maxX - 5.2; // sits at the north-east corner
    const tMaxX = B.maxX - 0.6;
    const tMinZ = B.minZ - 4.6; // projects 4.6 m past the building line
    const tMaxZ = B.minZ + 0.4;
    const tz0 = (tMinZ + tMaxZ) * 0.5;
    const towerD = tMaxZ - tMinZ; // 5.0
    const towerW = tMaxX - tMinX; // 4.6
    const tx0 = (tMinX + tMaxX) * 0.5;

    // Solid parapet + rear wall of the tower, full height, sienna render.
    box(0.2, topY, towerD, tMinX + 0.1, topY * 0.5, tz0, mats.columnBandRust);
    box(towerW, topY, 0.2, tx0, topY * 0.5, tMinZ + 0.1, mats.columnBandRust);
    // Slab bands at each floor tying the tower into the mass.
    for (let f = 0; f <= B.floors; f++) {
      box(towerW + 0.2, 0.26, towerD + 0.2, tx0, plinth + f * storeyH, tz0, mats.renderTan);
    }

    // Switchback flights: two per storey, alternating direction.
    const flightW = 1.25;
    const risersPerFlight = 10;
    const rh = storeyH / (risersPerFlight * 2);

    const flight = (x: number, zA: number, zB: number, y0: number, y1: number) => {
      const n = risersPerFlight;
      for (let i = 0; i < n; i++) {
        const t = (i + 1) / n;
        const z = zA + (zB - zA) * ((i + 0.5) / n);
        const top = y0 + (y1 - y0) * t;
        const step = new THREE.Mesh(
          new THREE.BoxGeometry(flightW, 0.07, Math.abs(zB - zA) / n + 0.02),
          mats.blackGranitePolished
        );
        step.position.set(x, top - 0.035, z);
        step.castShadow = true;
        step.receiveShadow = true;
        group.add(step);
        // Riser face
        const riser = new THREE.Mesh(
          new THREE.BoxGeometry(flightW, 0.03, 0.02),
          mats.darkSteel
        );
        riser.position.set(x, top - 0.09, z - Math.sign(zB - zA) * (Math.abs(zB - zA) / n) * 0.5);
        group.add(riser);
      }
    };

    const landings: Array<[number, number]> = [];
    for (let f = 0; f < B.floors; f++) {
      const y0 = plinth + f * storeyH;
      const yMid = y0 + storeyH * 0.5;
      const y1 = y0 + storeyH;
      const westX = tMinX + 0.75;
      const eastX = tMaxX - 0.75;
      const zSouth = tMaxZ - 0.35; // against the building
      const zNorth = tMinZ + 1.5; // at the parapet end

      if (f % 2 === 0) {
        flight(westX, zSouth, zNorth, y0, yMid);
        flight(eastX, zNorth, zSouth, yMid, y1);
      } else {
        flight(eastX, zSouth, zNorth, y0, yMid);
        flight(westX, zNorth, zSouth, yMid, y1);
      }
      // Half-landing at the north end of each storey
      box(towerW - 0.3, 0.16, 1.25, tx0, yMid, tMinZ + 0.85, mats.blackGranitePolished);

      // Stainless railing on the open (east) side of each flight run.
      for (const [x, za, yb] of [
        [eastX + flightW * 0.5, zSouth, y0],
        [eastX - flightW * 0.5, zSouth, y0]
      ] as Array<[number, number, number]>) {
        for (let i = 0; i <= 5; i++) {
          const p = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.0, 6), mats.chromeMetal);
          const tz = za + (zNorth - za) * (i / 5);
          p.position.set(x, yb + storeyH * 0.25 + 0.5, tz);
          group.add(p);
        }
        for (const ry of [0.98, 0.5]) {
          const rail = new THREE.Mesh(
            new THREE.CylinderGeometry(0.026, 0.026, Math.abs(zNorth - zSouth), 7),
            mats.chromeMetal
          );
          rail.rotation.x = Math.PI * 0.5;
          rail.position.set(x, yb + storeyH * 0.25 + ry, (zSouth + zNorth) * 0.5);
          group.add(rail);
        }
      }
      landings.push([y1, f]);
    }

    // Roof-level guard rail so the stair visibly arrives somewhere.
    for (const ry of [1.02, 0.52]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, towerW, 8), mats.chromeMetal);
      rail.rotation.z = Math.PI * 0.5;
      rail.position.set(tx0, topY + ry, tMinZ + 0.15);
      group.add(rail);
    }

    // Ground flight arrives on three granite steps, as in 03's foreground.
    for (let k = 0; k < 3; k++) {
      box(0.36, (k + 1) * 0.17, 2.2, tMaxX + 0.9 - k * 0.36, ((k + 1) * 0.17) * 0.5, tMaxZ - 1.1, mats.blackGranitePolished);
    }
    physics.addFlatSlab(tMinX, tMinZ, tMaxX, tMaxZ, plinth);
    void landings;
  }

  // =====================================================================
  // 8. WEST ELEVATION — five continuous balconies + core window column (still 07)
  // =====================================================================
  const rearX = B.minX;
  const balProj = 1.45;
  const balSpanZ = depth - 7.0; // leaves the core column clear at the south end
  const balCZ = cz - 3.2;

  for (let f = 1; f < B.floors; f++) {
    const y = plinth + f * storeyH;
    // Slab
    box(balProj, 0.2, balSpanZ, rearX - balProj * 0.5, y, balCZ, mats.renderTan);
    // Dark chocolate fascia band — the banded look that gives 07 its rhythm
    box(0.14, 0.34, balSpanZ, rearX - balProj + 0.07, y - 0.11, balCZ, mats.darkBrownTrim);
    for (const side of [-1, 1]) {
      box(balProj, 0.34, 0.14, rearX - balProj * 0.5, y - 0.11, balCZ + side * balSpanZ * 0.5, mats.darkBrownTrim);
    }

    // Slim horizontal-bar railing, ~1.0 m
    for (const ry of [1.0, 0.66, 0.32]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, balSpanZ, 6), mats.chromeMetal);
      rail.rotation.x = Math.PI * 0.5;
      rail.position.set(rearX - balProj + 0.06, y + ry, balCZ);
      group.add(rail);
    }
    const nPosts = Math.round(balSpanZ / 1.6);
    for (let i = 0; i <= nPosts; i++) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.0, 6), mats.chromeMetal);
      post.position.set(
        rearX - balProj + 0.06,
        y + 0.5,
        balCZ - balSpanZ * 0.5 + (i / nPosts) * balSpanZ
      );
      group.add(post);
    }
  }

  /**
   * Rear-facing window bay. windowUnit() is hard-wired to the east face, so the rear
   * is built from the same primitives with x mirrored — duplicated deliberately rather
   * than parameterised, because the two faces differ in depth and grille count.
   */
  const rearWindow = (z: number, y: number, w: number, h: number) => {
    const t = 0.15;
    box(0.14, t, w + t * 2, rearX - 0.07, y + h * 0.5 + t * 0.5, z, mats.columnBandRust);
    box(0.14, t, w + t * 2, rearX - 0.07, y - h * 0.5 - t * 0.5, z, mats.columnBandRust);
    box(0.14, h, t, rearX - 0.07, y, z - w * 0.5 - t * 0.5, mats.columnBandRust);
    box(0.14, h, t, rearX - 0.07, y, z + w * 0.5 + t * 0.5, mats.columnBandRust);
    box(0.06, h, w, rearX - 0.02, y, z, mats.glazingBlueTint, false);
    box(0.02, h, w, rearX - 0.04, y, z, mats.blackGranitePolished, false);
    const n = Math.max(7, Math.round(w / 0.18));
    for (let i = 0; i < n; i++) {
      box(0.04, h - 0.04, 0.028, rearX - 0.1, y, z - w * 0.5 + (i / (n - 1)) * w, mats.securityGrilleWhite);
    }
    box(0.2, 0.07, w + 0.4, rearX - 0.1, y - h * 0.5 - 0.08, z, mats.darkGranite);
  };

  for (let f = 1; f < B.floors; f++) {
    const y = plinth + f * storeyH + storeyH * 0.55;
    for (const wz of [balCZ - 8.6, balCZ - 3.0, balCZ + 2.6, balCZ + 8.2]) {
      rearWindow(wz, y, 2.3, 1.6);
    }
  }

  // Core window column at the south end of the rear face: six small grilled windows
  // stacked with no balcony, exactly the vertical strip in 07.
  for (let f = 1; f < B.floors; f++) {
    const y = plinth + f * storeyH + storeyH * 0.5;
    rearWindow(cz + 12.4, y, 1.5, 1.25);
  }

  // Rainwater downpipe between balconies and the core column (07 shows it clearly).
  {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, topY - plinth, 8), mats.darkSteel);
    pipe.position.set(rearX - 0.22, plinth + (topY - plinth) * 0.5, balCZ + balSpanZ * 0.5 + 1.1);
    group.add(pipe);
    const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.0, 7), mats.darkSteel);
    branch.rotation.z = Math.PI * 0.5;
    branch.position.set(rearX - 1.4, plinth + 2.6, balCZ + balSpanZ * 0.5 + 1.1);
    group.add(branch);
  }

  // =====================================================================
  // 9. GROUND FLOOR, REAR — canteen service side + teal CAFETERIA sign
  // =====================================================================
  {
    // Rolling shutter, half-open, on the service bay
    const shX = rearX - 0.1;
    box(0.12, 2.4, 3.2, shX, plinth + 1.2, cz - 9.6, mats.darkSteel, false);
    for (let i = 0; i < 14; i++) {
      box(0.16, 0.06, 3.15, shX - 0.03, plinth + 0.05 + i * 0.11, cz - 9.6, mats.chromeMetal);
    }
    // Service door + two small grilled windows
    box(0.1, 2.2, 1.1, shX, plinth + 1.1, cz - 13.2, mats.darkBrownTrim, false);
    for (const wz of [cz - 2.0, cz + 2.4]) rearWindow(wz, plinth + 1.9, 1.5, 1.3);

    // CAFETERIA sign: teal board, yellow cup, white letters (07).
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(6.0, 1.45),
      mats.makeSignBoardMaterial('CAFETERIA', '', '#2ba7b5', '#ffffff', '#f2c230')
    );
    sign.rotation.y = -Math.PI * 0.5;
    sign.position.set(rearX - 0.12, plinth + 2.65, cz + 4.2);
    group.add(sign);
    box(0.1, 1.6, 6.15, rearX - 0.06, plinth + 2.65, cz + 4.2, mats.champagneAcp);
  }

  // =====================================================================
  // 10. GROUNDS
  // =====================================================================
  buildGrounds(ctx, group, rng, cz);
  void topY;
}

/**
 * The surrounds, from stills 05 and 06:
 *  - red brick paver forecourt and walkway wrapping the block
 *  - L-shaped brick-edged planting beds (0.55 m) with cement coping and full trees
 *  - bare compacted earth beyond, with a handful of LARGE worn patches only
 *  - the campus red brick boundary wall with a white coping
 *
 * No seating of any kind. v1 dropped four picnic benches and four metal chairs onto
 * the forecourt; the footage shows nothing there but pavers and trees, and they have
 * been deleted from the caller too.
 */
function buildGrounds(ctx: ShriKrishnaContext, group: THREE.Group, rng: Rng, cz: number): void {
  const { mats } = ctx;
  const fx = B.facadeX;

  const slab = (w: number, d: number, x: number, z: number, y: number, mat: THREE.Material) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, d), mat);
    m.position.set(x, y, z);
    m.receiveShadow = true;
    group.add(m);
  };

  // ---- Brick paver forecourt east of the building (05) ----------------------
  slab(17, 30, fx + 8.5, cz, 0.02, mats.paverBrickRed);
  // ---- Walkway wrapping the north and south flanks (06) --------------------
  slab(6.5, 40, fx + 3.0, cz, 0.021, mats.paverBrickRed);
  slab(20, 5.5, (B.minX + B.maxX) * 0.5, B.minZ - 2.75, 0.019, mats.paverBrickRed);
  slab(5.5, 34, B.minX - 2.75, cz, 0.019, mats.paverBrickRed);

  // ---- BRICK-EDGED BEDS ----------------------------------------------------
  const bed = (
    [x0, z0, x1, z1]: [number, number, number, number],
    treeCount: number
  ) => {
    const w = x1 - x0;
    const d = z1 - z0;
    const h = 0.55;

    const walls: Array<[number, number, number, number]> = [
      [(x0 + x1) * 0.5, z0, w, 0.26],
      [(x0 + x1) * 0.5, z1, w, 0.26],
      [x0, (z0 + z1) * 0.5, 0.26, d],
      [x1, (z0 + z1) * 0.5, 0.26, d]
    ];
    for (const [wx, wz, ww, wd] of walls) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(ww, h, wd), mats.redBrick);
      wall.position.set(wx, h * 0.5, wz);
      wall.castShadow = true;
      wall.receiveShadow = true;
      group.add(wall);
      // Flat cement coping — clearly visible in 06
      const cop = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.08, 0.06, wd + 0.08), mats.concrete);
      cop.position.set(wx, h + 0.03, wz);
      group.add(cop);
    }

    const soil = new THREE.Mesh(new THREE.BoxGeometry(w - 0.4, 0.1, d - 0.4), mats.bareCompactedEarth);
    soil.position.set((x0 + x1) * 0.5, h - 0.16, (z0 + z1) * 0.5);
    soil.receiveShadow = true;
    group.add(soil);
    const grass = new THREE.Mesh(new THREE.BoxGeometry(w - 0.5, 0.04, d - 0.5), mats.grassLawn);
    grass.position.set((x0 + x1) * 0.5, h - 0.1, (z0 + z1) * 0.5);
    grass.receiveShadow = true;
    group.add(grass);

    for (let i = 0; i < treeCount; i++) {
      const tx = x0 + 1.4 + rng.next() * Math.max(0.2, w - 2.8);
      const tz = z0 + 1.4 + rng.next() * Math.max(0.2, d - 2.8);
      const trunkH = rng.range(5.0, 7.6);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.4, trunkH, 9), mats.treeBarkPainted);
      trunk.position.set(tx, h + trunkH * 0.5, tz);
      trunk.castShadow = true;
      group.add(trunk);
      for (let c = 0; c < 3; c++) {
        const canopy = new THREE.Mesh(new THREE.SphereGeometry(2.3 - c * 0.3, 9, 7), mats.foliageCanopy);
        canopy.position.set(tx + rng.range(-0.7, 0.7), h + trunkH + 0.3 + c * 0.95, tz + rng.range(-0.7, 0.7));
        canopy.scale.y = 0.72;
        canopy.castShadow = true;
        group.add(canopy);
      }
    }
  };

  // L-shaped bed along the south flank then down the rear — exactly 06's corner.
  // Kept inside the plot: main_avenue ends at z = -19.9 and west_exit starts at
  // x = -158, so neither bed may cross those lines.
  bed([fx + 1.0, B.maxZ + 1.5, fx + 15.0, B.maxZ + 6.0], 4);
  bed([B.minX - 7.6, B.minZ + 2.0, B.minX - 2.4, B.maxZ - 2.0], 5);
  // Narrow bed along the north flank in front of the stair tower
  bed([B.minX + 4.0, B.minZ - 5.6, B.minX + 13.0, B.minZ - 2.2], 3);

  // ---- BARE APRON NORTH OF THE BLOCK ---------------------------------------
  // Photo 03's foreground: a wide, wet, bare concrete/soil apron between the long
  // elevation and the avenue. It is bounded by real roads, so it is drawn to the
  // pocket that actually exists — main_avenue ends at z = -19.9 and the building
  // starts at z = -9 — rather than as a field that runs over the carriageway.
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(38, 9.8), mats.concrete);
  apron.rotation.x = -Math.PI * 0.5;
  apron.position.set(-137, 0.006, -14.6);
  apron.receiveShadow = true;
  group.add(apron);

  // Worn / damp / greened patches. FEW and LARGE, each one a single disc lifted clear
  // of the apron plane. v1 laid 70 grass discs, 5 puddle discs and a decal scatter all
  // within 12 mm of each other, which z-fought into black blotches from the air.
  for (let i = 0; i < 9; i++) {
    const patch = new THREE.Mesh(
      new THREE.CircleGeometry(rng.range(1.6, 4.2), 9),
      i % 3 === 0 ? mats.grassLawn : mats.bareCompactedEarth
    );
    patch.rotation.x = -Math.PI * 0.5;
    patch.position.set(-155 + rng.next() * 36, 0.05, -19.2 + rng.next() * 9.0);
    patch.scale.set(1, rng.range(0.45, 0.8), 1);
    patch.receiveShadow = true;
    group.add(patch);
  }

  // ---- CAMPUS BOUNDARY WALL: red brick, white coping, ~2.3 m ----------------
  // Runs along the west and south edges of the plot, set inside the road reserves:
  // west_exit occupies x -165.5..-158 and the south service road starts at z = 81.6,
  // so a wall at x = -157 and z = 30 touches neither.
  const wallRun = (
    [x0, z0, x1, z1]: [number, number, number, number]
  ) => {
    const w = Math.max(0.36, x1 - x0);
    const d = Math.max(0.36, z1 - z0);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 2.3, d), mats.redBrick);
    wall.position.set((x0 + x1) * 0.5, 1.15, (z0 + z1) * 0.5);
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);
    const coping = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.12, d + 0.14), mats.champagneAcp);
    coping.position.set((x0 + x1) * 0.5, 2.36, (z0 + z1) * 0.5);
    group.add(coping);
    // Piers every ~12 m break up the run, as on the real campus wall.
    const span = Math.max(w, d);
    const n = Math.max(1, Math.round(span / 12));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.6, 0.55), mats.redBrick);
      pier.position.set(x0 + (x1 - x0) * t, 1.3, z0 + (z1 - z0) * t);
      pier.castShadow = true;
      group.add(pier);
    }
  };

  wallRun([-157, -18.5, -157, 30]); // west, inside west_exit's reserve
  wallRun([-157, 30, -116, 30]); // south, clear of the south service road
  wallRun([-157, -18.5, -120, -18.5]); // north, clear of main_avenue at z -19.9
}
