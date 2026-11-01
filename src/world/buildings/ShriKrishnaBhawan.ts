import * as THREE from 'three';
import { MaterialLibrary } from '../MaterialLibrary';
import { WalkableWorldPhysics } from '../WalkableWorldPhysics';
import { Rng } from '../SurfaceDetail';

/**
 * SHRI KRISHNA BHAWAN (B12) — exterior replica, v3.
 *
 * v2 was built from seven stills. The full 360° video is now available, so this version
 * is built from the footage itself (203.9 s, 3840x2160, BT.709, 30 fps) and corrects the
 * thing the stills could not show: WHICH FACE IS WHICH.
 *
 *   t=0–20 s     south end: canopy, blue board, glass doors, granite steps, TWO RAMPS
 *   t=24–44 s    the brick-paver plaza in front of it, tree lines, boundary wall
 *   t=48–72 s    the east flank: narrow paver path, brick beds, rough-stone plinth
 *   t=72–116 s   the north end: soil field, low brick kerb, the CAFETERIA sign, green bins
 *   t=120–140 s  the WEST long face: five balconies, core window column, CAFETERIA sign
 *   t=152–176 s  the EAST long face: paired boxed windows + the open external stair
 *
 * WHAT v2 HAD WRONG
 *  - Orientation. v2 put the entrance on the 32 m face and the balconies on the 18 m
 *    face. The 18 m faces are the ENDS: the entrance is on one end wall and the plain
 *    end on the other. Both 32 m faces are long elevations, one with balconies and one
 *    with the stair. That single error made every proportion read wrong.
 *  - The stair. It is not a projecting tower at a corner. It is an EXTERNAL SWITCHBACK
 *    occupying a recessed bay in the middle of the east face, between two full-height
 *    fins, open to the air, running ground to roof.
 *  - The entrance approaches. t=4 s shows TWO ramps flanking the central steps, with
 *    stainless rails, not one arc out in the forecourt. Still 05's curvature is the
 *    corner sweep of the eastern ramp, which is reproduced as a shallow arc.
 *  - Windows. They are not flat surrounds. Each sits in a PROJECTING BOXED FRAME about
 *    0.25 m deep with a hood ledge on top, the same dusty rose as the wall, with a dark
 *    reveal and white grille bars. Those boxes are what give the elevations their
 *    shadow rhythm at 172 s.
 *  - The plinth. It is a ROUGH-STONE RUBBLE band ~0.55 m high, not polished granite.
 *  - Wall colour. Dusty rose-taupe: measured #a2988f in diffuse light (t=4 s),
 *    #c9a07d under direct sun (t=124 s). Not the sienna/tan of v2.
 */

export interface ShriKrishnaContext {
  root: THREE.Group;
  mats: MaterialLibrary;
  physics: WalkableWorldPhysics;
}

/**
 * 18 m deep (X) x 32 m long (Z), six storeys. Matches the canteen interior shell in
 * CampusBuilder (`furnishCafeteria(-149, -131, -9, 23, …)`), so the bespoke exterior and
 * the enterable interior cannot drift apart.
 */
const B = {
  minX: -149,
  maxX: -131,
  // The block sits FURTHER BACK from the avenue than v1–v10 had it. In the 360 the
  // forecourt between the canopy and the tree line is a wide paver apron, not a 10 m
  // strip, so the whole footprint moved 6 m away from main_avenue (z = -19.9).
  minZ: -3,
  maxZ: 29,
  floors: 6,
  floorH: 3.5,
  plinth: 0.9
};

export function buildShriKrishnaBhawan(ctx: ShriKrishnaContext): void {
  const { root, mats, physics } = ctx;
  const rng = new Rng(0xb12b13);

  const cx = (B.minX + B.maxX) * 0.5; // -140
  const cz = (B.minZ + B.maxZ) * 0.5; // 7
  const width = B.maxX - B.minX; // 18, X
  const depth = B.maxZ - B.minZ; // 32, Z
  const plinth = B.plinth;
  const storeyH = B.floorH;
  const bodyH = B.floors * storeyH; // 21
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
    cast = true
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };

  // =====================================================================
  // 1. MASS, ROUGH-STONE PLINTH, CORNICE
  // =====================================================================
  box(width, bodyH, depth, cx, plinth + bodyH * 0.5, cz, mats.renderTan);

  // Rubble plinth: the irregular pink-brown stone band at the base in every view
  // (t=84 s, 124 s, 172 s). 0.55 m of it, proud of the wall.
  box(width + 0.3, 0.55, depth + 0.3, cx, 0.275, cz, mats.rubblePlinth);

  // Flat roof: proud cornice slab + low parapet, both visible against the sky at 120 s.
  box(width + 0.62, 0.28, depth + 0.62, cx, topY + 0.14, cz, mats.renderTan);
  box(width + 0.34, 0.62, depth + 0.34, cx, topY + 0.28 + 0.31, cz, mats.renderTan);
  box(width + 0.44, 0.1, depth + 0.44, cx, topY + 0.9, cz, mats.whitePlaster);

  physics.addFlatSlab(B.minX, B.minZ, B.maxX, B.maxZ, plinth);

  // =====================================================================
  // 2. WINDOW UNIT — a projecting boxed frame with a hood ledge
  //
  // `axis` is the wall normal: 'z+' south end wall, 'z-' north end wall,
  // 'x-' west long face, 'x+' east long face. `u` is the coordinate across the face.
  // =====================================================================
  type Axis = 'z+' | 'z-' | 'x-' | 'x+';

  const windowUnit = (axis: Axis, u: number, y: number, w: number, h: number, grille = true) => {
    const t = 0.2; // frame member thickness
    const out = 0.25; // how far the frame projects from the wall
    const wallPos = axis === 'z+' ? B.maxZ : axis === 'z-' ? B.minZ : axis === 'x-' ? B.minX : B.maxX;
    const sgn = axis === 'z+' || axis === 'x+' ? 1 : -1;

    const place = (
      ww: number,
      hh: number,
      dd: number,
      uu: number,
      yy: number,
      offset: number,
      mat: THREE.Material,
      cast = true
    ) => {
      if (axis === 'z+' || axis === 'z-') {
        box(ww, hh, dd, uu, yy, wallPos + sgn * offset, mat, cast);
      } else {
        box(dd, hh, ww, wallPos + sgn * offset, yy, uu, mat, cast);
      }
    };

    // Frame: four members, so the opening stays open. (v1 drew this as one solid box,
    // which covered the glass and made every floor read as a blank panel.)
    //
    // Sienna-brown surround, not wall render: in `01_east_elevation_entrance.jpg` every
    // window on both long faces sits in a dark red-brown band ~0.2 m wide that stands
    // ~0.1 m proud of the tan wall.
    place(w + t * 2, t, out, u, y + h * 0.5 + t * 0.5, out * 0.5, mats.columnBandRust);
    place(w + t * 2, t, out, u, y - h * 0.5 - t * 0.5, out * 0.5, mats.columnBandRust);
    place(t, h, out, u - w * 0.5 - t * 0.5, y, out * 0.5, mats.columnBandRust);
    place(t, h, out, u + w * 0.5 + t * 0.5, y, out * 0.5, mats.columnBandRust);
    // Hood ledge over the head of the frame — the small shadow-caster in 172 s
    place(w + t * 2 + 0.3, 0.09, out + 0.22, u, y + h * 0.5 + t + 0.045, (out + 0.22) * 0.5, mats.renderTan);
    // Sill
    place(w + t * 2 + 0.24, 0.1, out + 0.16, u, y - h * 0.5 - t - 0.05, (out + 0.16) * 0.5, mats.renderTan);

    // Recessed pane, set back inside the frame. There used to be a second, opaque BLACK
    // panel 0.04 m in FRONT of the glass; that is what made every window on the block
    // read as a black rectangle with white sticks in front of it. Glass only now.
    place(w, h, 0.06, u, y, -0.07, mats.glazingBlueTint, false);
    // Horizontal transom, one third down: the footage shows a top-light over a
    // lower fixed panel on every window.
    place(w, 0.1, 0.05, u, y + h * 0.5 - h * 0.34, -0.02, mats.columnBandRust, false);

    if (grille) {
      // Vertical security bars, matched to the ~0.18 m pitch in the stills. They read
      // as thin light-grey lines in front of dark glass, which is exactly the texture
      // the facades were missing.
      const n = Math.max(7, Math.round(w / 0.18));
      for (let i = 0; i < n; i++) {
        place(0.022, h - 0.05, 0.03, u - w * 0.5 + (i / (n - 1)) * w, y, 0.13, mats.securityGrilleWhite);
      }
      // Two horizontal tie bars, so the grille is a grille and not a comb.
      place(w, 0.03, 0.03, u, y + h * 0.28, 0.145, mats.securityGrilleWhite);
      place(w, 0.03, 0.03, u, y - h * 0.28, 0.145, mats.securityGrilleWhite);
    }
  };

  // =====================================================================
  // 3. NORTH END — THE ENTRANCE
  //
  // Facing the sports ground, NOT the bank. The block's long faces are east and west
  // (balconies / stair), so the entrance sits on an 18 m END wall, and the end that
  // faces the open ground is the north one. This was wrong twice: v2 faced the bank,
  // v3 still did. entryS is the outward normal along Z.
  // =====================================================================
  const entryZ = B.minZ; // -9
  const entryS = -1; // outward from the building, toward the ground

  // Four window bays over the canopy, two ground-floor windows either side of the doors.
  const bayU = [cx - 6.8, cx - 2.3, cx + 2.3, cx + 6.8];
  for (let f = 1; f < B.floors; f++) {
    const y = plinth + f * storeyH + storeyH * 0.58;
    for (const u of bayU) windowUnit('z-', u, y, 2.8, 1.85);
  }
  windowUnit('z-', cx - 6.9, plinth + 1.75, 3.3, 1.6);
  windowUnit('z-', cx + 6.9, plinth + 1.75, 3.3, 1.6);

  // Corner pilaster bands
  for (const u of [B.minX + 0.35, B.maxX - 0.35]) {
    box(0.7, bodyH, 0.14, u, plinth + bodyH * 0.5, entryZ - 0.07, mats.renderTan);
  }

  // ---- Sienna pilasters flanking the entrance -------------------------------
  // In 01/14 s the facade is broken by two full-height sienna-brown bands either side of
  // the porch, plus the corner piers. They are the strongest vertical line on the block
  // and without them the elevation reads as an unbroken sheet of plaster.
  for (const u of [cx - 6.6, cx + 6.6, B.minX + 0.55, B.maxX - 0.55]) {
    box(1.5, topY - plinth, 0.34, u, plinth + (topY - plinth) * 0.5, entryZ + entryS * 0.17, mats.columnBandRust);
  }

  // ---- Canopy: white slab on three soffit beams, blue board on the fascia
  const canY = plinth + storeyH * 0.9; // 4.05
  const canProj = 4.4;
  const canSpan = 13.6;
  const canCZ = entryZ + entryS * canProj * 0.5;

  for (const u of [cx - canSpan * 0.5 + 0.8, cx, cx + canSpan * 0.5 - 0.8]) {
    box(0.4, 0.4, canProj - 0.2, u, canY - 0.2, canCZ, mats.renderTan);
  }
  box(canSpan, 0.28, canProj, cx, canY, canCZ, mats.canopyFasciaWhite);
  box(canSpan, 1.25, 0.18, cx, canY + 0.32, entryZ + entryS * canProj, mats.canopyFasciaWhite);
  for (const u of [cx - canSpan * 0.5, cx + canSpan * 0.5]) {
    box(0.18, 1.25, canProj, u, canY + 0.32, canCZ, mats.canopyFasciaWhite);
  }
  for (const u of [-4.1, -1.4, 1.4, 4.1]) {
    for (const dd of [1.0, 2.4]) {
      box(0.26, 0.02, 0.26, cx + u, canY - 0.15, entryZ + entryS * dd, mats.champagneAcp, false);
    }
  }

  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(12.2, 1.02),
    mats.makeSignBoardMaterial(
      '\u0936\u094D\u0930\u0940 \u0915\u0943\u0937\u094D\u0923\u093E \u092D\u0935\u0928',
      '',
      '#f8f7f3',
      '#1b3f8f',
      '#1b3f8f'
    )
  );
  board.rotation.y = Math.PI;
  board.position.set(cx, canY + 0.32, entryZ + entryS * (canProj + 0.11));
  group.add(board);

  // ---- Glass doors either side of the notice panel
  const doorZ = entryZ + entryS * 0.06;
  for (const u of [cx - 2.35, cx + 2.35]) {
    box(2.55, 2.8, 0.1, u, plinth + 1.4, doorZ, mats.glazingBlueTint, false);
    box(2.7, 0.16, 0.14, u, plinth + 2.8, doorZ + entryS * 0.01, mats.darkSteel);
    for (const ou of [-1.28, 0, 1.28]) {
      box(0.07, 2.8, 0.12, u + ou, plinth + 1.4, doorZ + entryS * 0.03, mats.darkSteel);
    }
  }
  box(1.5, 2.05, 0.1, cx, plinth + 1.42, entryZ + entryS * 0.05, mats.champagneAcp);
  box(1.66, 2.2, 0.14, cx, plinth + 1.42, entryZ + entryS * 0.02, mats.darkBrownTrim);

  // Wall notices
  box(0.9, 1.45, 0.08, cx - 8.2, plinth + 2.3, entryZ + entryS * 0.05, mats.royalBlueAcp);
  box(0.75, 1.1, 0.06, cx + 8.3, plinth + 2.4, entryZ + entryS * 0.05, mats.creamPlaster);
  box(0.6, 0.85, 0.06, cx + 8.3, plinth + 1.2, entryZ + entryS * 0.05, mats.cvRamanPlum);

  // ---- Central granite steps, descending away from the doors
  const risers = 5;
  const riserH = plinth / risers;
  const treadD = 0.34;
  const stepHalfW = 4.3;
  const stepFoot = entryZ + entryS * (1.5 + risers * treadD);

  for (let k = 0; k < risers; k++) {
    const ty = (k + 1) * riserH;
    const zFront = stepFoot - entryS * (k * treadD);
    box(stepHalfW * 2, ty, treadD, cx, ty * 0.5, zFront + entryS * treadD * 0.5, mats.graniteStepStone);
    box(stepHalfW * 2, 0.03, 0.06, cx, ty + 0.015, zFront + entryS * 0.03, mats.graniteNosing);
    physics.addFlatSlab(
      cx - stepHalfW,
      Math.min(zFront, zFront + entryS * treadD),
      cx + stepHalfW,
      Math.max(zFront, zFront + entryS * treadD),
      ty
    );
  }
  box(stepHalfW * 2, plinth, 1.5, cx, plinth * 0.5, entryZ + entryS * 0.75, mats.graniteStepStone);
  physics.addFlatSlab(
    cx - stepHalfW,
    Math.min(entryZ, entryZ + entryS * 1.5),
    cx + stepHalfW,
    Math.max(entryZ, entryZ + entryS * 1.5),
    plinth
  );

  // ---- TWO RAMPS flanking the steps ---------------------------------------
  //
  // Straight from the porch, then a QUARTER CIRCLE at the outer end that turns AWAY
  // from the facade and lands on the plaza — so the two arcs face each other across the
  // steps, which is what "the circular stair should come outwards, both facing towards
  // each other" asks for and what t=24–26 s of the 360 shows.
  //
  // Everything earlier used `lat = 2.4 + bulge·sin(πt)`, an S-shaped belly in the
  // MIDDLE of the run: that is why the ramps read as bent wings hugging the wall
  // instead of ramps turning out to the plaza.
  const Y_AXIS = new THREE.Vector3(0, 1, 0);
  const X_AXIS = new THREE.Vector3(1, 0, 0);

  const buildRamp = (side: number) => {
    const rampW = 1.35;
    const startU = 4.6;         // from the centre line, just outside the steps
    const straightLen = 3.4;
    const R = 2.9;              // quarter-circle radius at the outer end

    // Centreline in (u, lat) space: u across the facade, lat = distance OFF the facade.
    const plan: Array<[number, number]> = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      plan.push([startU + t * straightLen, 1.9 + t * 0.5]);
    }
    const endU = startU + straightLen;
    const endLat = 1.9 + 0.5;
    for (let i = 1; i <= 14; i++) {
      const th = (i / 14) * Math.PI * 0.5;
      plan.push([endU + R * Math.sin(th), endLat + R * (1 - Math.cos(th))]);
    }

    const pts = plan.map(([u, lat]) =>
      new THREE.Vector3(cx + side * u, 0, entryZ + entryS * lat)
    );
    // Height falls linearly along the developed length, plinth -> grade.
    let total = 0;
    const seg = [];
    for (let i = 1; i < pts.length; i++) {
      const l = pts[i].distanceTo(pts[i - 1]);
      seg.push(l);
      total += l;
    }
    let run = 0;
    for (let i = 0; i < pts.length; i++) {
      if (i > 0) run += seg[i - 1];
      pts[i].y = plinth * (1 - run / total);
    }

    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const dir = new THREE.Vector3().subVectors(p1, p0);
      const len = dir.length();
      if (len < 1e-4) continue;
      const mid = new THREE.Vector3().addVectors(p0, p1).multiplyScalar(0.5);
      const uDir = dir.clone().normalize();

      const deck = new THREE.Mesh(new THREE.BoxGeometry(len + 0.04, 0.14, rampW), mats.paverGreyLight);
      deck.position.copy(mid).setY(Math.max(0.06, mid.y - 0.06));
      deck.quaternion.setFromUnitVectors(X_AXIS, uDir);
      deck.castShadow = true;
      deck.receiveShadow = true;
      group.add(deck);

      // Solid flank down to grade — grey stone, not the pink rubble that read as a wing.
      const flankH = Math.max(0.06, mid.y);
      const flank = new THREE.Mesh(new THREE.BoxGeometry(len + 0.04, flankH, rampW + 0.05), mats.graniteStepStone);
      flank.position.copy(mid).setY(flankH * 0.5);
      flank.quaternion.setFromUnitVectors(X_AXIS, uDir);
      group.add(flank);

      physics.addFlatSlab(
        Math.min(p0.x, p1.x) - rampW * 0.5,
        Math.min(p0.z, p1.z) - rampW * 0.5,
        Math.max(p0.x, p1.x) + rampW * 0.5,
        Math.max(p0.z, p1.z) + rampW * 0.5,
        mid.y
      );

      const sideDir = new THREE.Vector3(-uDir.z, 0, uDir.x).normalize();
      for (const edge of [-1, 1]) {
        for (const [rh, r] of [[1.06, 0.028], [0.72, 0.024], [0.38, 0.022]] as const) {
          const tube = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len + 0.06, 7), mats.chromeMetal);
          tube.position
            .copy(mid)
            .addScaledVector(sideDir, edge * (rampW * 0.5 - 0.06))
            .setY(mid.y + rh);
          tube.quaternion.setFromUnitVectors(Y_AXIS, uDir);
          group.add(tube);
        }
        if (i % 2 === 0) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 1.06, 6), mats.chromeMetal);
          post.position
            .copy(p0)
            .addScaledVector(sideDir, edge * (rampW * 0.5 - 0.06))
            .setY(p0.y + 0.53);
          group.add(post);
        }
      }
    }
  };

  buildRamp(1);
  buildRamp(-1);

  // NO TREES BESIDE THE ENTRANCE. A standalone tree used to stand here, and the two
  // planting beds on the entrance side were each planted with three more. None of them
  // exist in the footage: t=0–26 s shows pavers, the ramps, and the tree line thirty
  // metres away across the plaza. Deleted.

  // =====================================================================
  // 4. WEST LONG FACE — THE OPEN EXTERNAL STAIR  (footage 152–176 s)
  //
  // THE STAIR MOVED FACES. Reading the 360 walk in order, the camera leaves the
  // entrance at t≈24 s and turns round the block's RIGHT-hand corner, and the faces
  // arrive in this sequence: paver plaza (24–44 s) -> balconies + CAFETERIA (90–120 s)
  // -> stair (152–176 s). The entrance faces north, so "round the right-hand corner"
  // means heading along +X, which puts the BALCONIES on the east face and the STAIR on
  // the WEST face. Every previous version had those two the wrong way round, which is
  // what "the stairs are on the left, they should be on the right" means.
  //
  // The bay is also wider and stands further proud than before, and every storey has a
  // real doorway into the block — the flights used to arrive at a blank wall.
  // =====================================================================
  const stairX = B.minX;                     // west wall plane
  const out = (d: number) => stairX - d;     // outward = away from the block
  const stairCZ = cz - 1.0;
  const bayHalfW = 3.0;                      // bay is 6 m wide along Z
  const finProj = 4.2;                       // how far the bay stands off the facade

  // Window bays either side of the stair, on the same (west) face.
  const stairFaceBays: Array<[number, number]> = [
    [cz - 14.5, 2.3],
    [cz - 11.2, 2.3],
    [cz + 4.8, 2.3],
    [cz + 8.1, 2.3],
    [cz + 12.0, 1.6]
  ];
  for (let f = 1; f < B.floors; f++) {
    const y = plinth + f * storeyH + storeyH * 0.56;
    for (const [u, w] of stairFaceBays) windowUnit('x-', u, y, w, 1.75);
  }
  for (const [u, w] of stairFaceBays) windowUnit('x-', u, plinth + 1.8, w, 1.5);

  // Two full-height fins either side of the bay, projecting past the wall line.
  for (const u of [stairCZ - bayHalfW, stairCZ + bayHalfW]) {
    box(finProj, topY + 0.9, 0.55, out(finProj * 0.5), (topY + 0.9) * 0.5, u, mats.renderTan);
  }

  const flightW = 1.75;
  const risersPerFlight = 9;
  const riserH2 = storeyH / (risersPerFlight * 2);
  const zIn = stairCZ + bayHalfW - 0.55;     // south end of the bay
  const zOut = stairCZ - bayHalfW + 0.9;     // north end
  const wallX = out(0.18);                   // the bay's own back wall

  /** One balustrade tube between two 3-D points (quaternion from the direction). */
  const railTube = (
    a: THREE.Vector3,
    b: THREE.Vector3,
    r: number,
    mat: THREE.Material
  ) => {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    if (len < 1e-4) return;
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 7), mat);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    mesh.position.copy(a).addScaledVector(dir, 0.5);
    mesh.castShadow = true;
    group.add(mesh);
  };

  /** Three stainless rails plus posts, following a flight's pitch. */
  const flightRail = (u: number, zA: number, zB: number, y0: number, y1: number) => {
    for (const h of [1.02, 0.68, 0.34]) {
      railTube(
        new THREE.Vector3(u, y0 + h, zA),
        new THREE.Vector3(u, y1 + h, zB),
        0.021,
        mats.chromeMetal
      );
    }
    const posts = Math.max(3, Math.round(Math.abs(zB - zA) / 1.15));
    for (let i = 0; i <= posts; i++) {
      const t = i / posts;
      const y = y0 + (y1 - y0) * t;
      const z = zA + (zB - zA) * t;
      railTube(new THREE.Vector3(u, y, z), new THREE.Vector3(u, y + 1.05, z), 0.019, mats.chromeMetal);
    }
  };

  const flight = (u: number, zA: number, zB: number, y0: number, y1: number) => {
    const n = risersPerFlight;
    const stepRun = Math.abs(zB - zA) / n;
    for (let i = 0; i < n; i++) {
      const top = y0 + (y1 - y0) * ((i + 1) / n);
      const z = zA + (zB - zA) * ((i + 0.5) / n);
      box(flightW, 0.055, stepRun + 0.02, u, top - 0.027, z, mats.graniteStepStone);
      box(
        flightW,
        riserH2 * 0.9,
        0.03,
        u,
        top - riserH2 * 0.55,
        z - Math.sign(zB - zA) * stepRun * 0.5,
        mats.renderTan
      );
    }
    // Solid spandrel under the flight, as in 172 s — the flights read as slabs.
    const midY = (y0 + y1) * 0.5;
    const spandrel = new THREE.Mesh(
      new THREE.BoxGeometry(flightW, 0.24, Math.abs(zB - zA) + 0.2),
      mats.renderTan
    );
    const dir = new THREE.Vector3(0, y1 - y0, zB - zA);
    spandrel.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.clone().normalize());
    spandrel.position.set(u, midY - 0.30, (zA + zB) * 0.5);
    spandrel.castShadow = true;
    group.add(spandrel);

    flightRail(u - flightW * 0.5 - 0.08, zA, zB, y0, y1);
    flightRail(u + flightW * 0.5 + 0.08, zA, zB, y0, y1);
  };

  for (let f = 0; f < B.floors; f++) {
    const y0 = plinth + f * storeyH;
    const yMid = y0 + storeyH * 0.5;
    const y1 = y0 + storeyH;

    const innerU = out(1.05);
    const outerU = out(2.95);

    const halfLandingAt = (z: number, y: number) =>
      box(finProj - 0.45, 0.18, 1.7, out(finProj * 0.5), y, z, mats.renderTan);

    if (f % 2 === 0) {
      halfLandingAt(zOut, yMid);
      flight(innerU, zIn, zOut, y0, yMid);
      flight(outerU, zOut, zIn, yMid, y1);
    } else {
      halfLandingAt(zIn, yMid);
      flight(outerU, zIn, zOut, y0, yMid);
      flight(innerU, zOut, zIn, yMid, y1);
    }

    // Floor landing at y0, on the turn side, full bay depth.
    const landZ = f % 2 === 0 ? zIn : zOut;
    box(finProj - 0.25, 0.22, 2.0, out(finProj * 0.5), y0, landZ, mats.renderTan);

    // ---- DOORWAY INTO THE BLOCK ----------------------------------------
    // None of the earlier versions had one, so the stair climbed six floors and arrived
    // at a blank wall. Each storey now gets a real opening: two wall pieces with a
    // lintel over a 1.5 m door, a dark reveal behind it, and a frame.
    const doorW = 1.5;
    const doorH = 2.35;
    const wallSpanZ = bayHalfW * 2 - 0.3;
    const zA = stairCZ - wallSpanZ * 0.5;
    const zB = stairCZ + wallSpanZ * 0.5;
    const leftLen = landZ - doorW * 0.5 - zA;
    const rightLen = zB - (landZ + doorW * 0.5);
    if (leftLen > 0.05) {
      box(0.36, storeyH, leftLen, wallX, y0 + storeyH * 0.5, zA + leftLen * 0.5, mats.renderTan);
    }
    if (rightLen > 0.05) {
      box(0.36, storeyH, rightLen, wallX, y0 + storeyH * 0.5, zB - rightLen * 0.5, mats.renderTan);
    }
    const lintelH = storeyH - doorH;
    box(0.36, lintelH, doorW, wallX, y0 + doorH + lintelH * 0.5, landZ, mats.renderTan);
    // Dark reveal: the block's interior, read through the opening.
    box(0.05, doorH, doorW - 0.1, stairX + 0.06, y0 + doorH * 0.5, landZ, mats.darkBrownTrim, false);
    // Frame
    for (const dz of [-1, 1]) {
      box(0.42, doorH, 0.1, wallX, y0 + doorH * 0.5, landZ + dz * (doorW * 0.5 - 0.05), mats.darkBrownTrim);
    }
    box(0.42, 0.1, doorW, wallX, y0 + doorH - 0.05, landZ, mats.darkBrownTrim);

    // Rails at the open outer edge of the landing.
    const railX = out(finProj - 0.16);
    for (const h of [1.02, 0.68, 0.34]) {
      railTube(
        new THREE.Vector3(railX, y0 + h, landZ - 1.15),
        new THREE.Vector3(railX, y0 + h, landZ + 1.15),
        0.021,
        mats.chromeMetal
      );
    }
    railTube(
      new THREE.Vector3(out(0.45), y0 + 1.02, landZ),
      new THREE.Vector3(railX, y0 + 1.02, landZ),
      0.021,
      mats.chromeMetal
    );
  }

  // Steps up to the stair bay at grade (172 s shows three grey treads at the base).
  for (let i = 0; i < 4; i++) {
    const h = plinth * (1 - i / 4);
    box(2.6, h, 3.4, out(1.4), h * 0.5, stairCZ, mats.graniteStepStone);
  }
  // Roof-level guard rail so the stair visibly arrives.
  for (const ry of [1.05, 0.6]) {
    railTube(
      new THREE.Vector3(out(finProj - 0.16), topY + ry, stairCZ - bayHalfW),
      new THREE.Vector3(out(finProj - 0.16), topY + ry, stairCZ + bayHalfW),
      0.028,
      mats.chromeMetal
    );
  }

  // =====================================================================
  // 5. EAST LONG FACE — five balconies, core window column  (90–120 s)
  // =====================================================================
  const balX = B.maxX;
  const balProj = 1.5;
  const balZ0 = cz - 13.0;
  const balZ1 = cz + 7.6;
  const balSpan = balZ1 - balZ0;
  const balCZ = (balZ0 + balZ1) * 0.5;

  for (let f = 1; f < B.floors; f++) {
    const y = plinth + f * storeyH;
    box(balProj, 0.22, balSpan, balX + balProj * 0.5, y, balCZ, mats.renderTan);
    // Dark chocolate fascia band along the slab edge (measured #513425)
    box(0.16, 0.4, balSpan, balX + balProj - 0.08, y - 0.1, balCZ, mats.darkBrownTrim);
    for (const u of [balZ0, balZ1]) {
      box(balProj, 0.4, 0.16, balX + balProj * 0.5, y - 0.1, u, mats.darkBrownTrim);
    }
    // Slim vertical-baluster railing, ~1.0 m
    for (const ry of [1.0, 0.02]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, balSpan, 6), mats.chromeMetal);
      rail.rotation.x = Math.PI * 0.5;
      rail.position.set(balX + balProj - 0.07, y + ry, balCZ);
      group.add(rail);
    }
    const nB = Math.round(balSpan / 0.55);
    for (let i = 0; i <= nB; i++) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 1.0, 5), mats.chromeMetal);
      post.position.set(balX + balProj - 0.07, y + 0.5, balZ0 + (i / nB) * balSpan);
      group.add(post);
    }
    // Windows behind the balcony
    for (const u of [cz - 10.5, cz - 5.6, cz - 0.7, cz + 4.2]) {
      windowUnit('x+', u, y + 1.5, 2.1, 1.6);
    }
  }

  // Core window column at the north end of the east face: six small grilled windows.
  for (let f = 1; f < B.floors; f++) {
    windowUnit('x+', cz + 12.4, plinth + f * storeyH + storeyH * 0.5, 1.5, 1.3);
  }

  // Downpipe between the balconies and the core column
  {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, topY - plinth, 8), mats.darkSteel);
    pipe.position.set(balX + 0.2, plinth + (topY - plinth) * 0.5, cz + 9.8);
    group.add(pipe);
  }

  // ---- Ground floor, east face: canteen service side
  box(0.12, 2.4, 3.0, balX + 0.08, plinth + 1.2, cz - 9.0, mats.darkSteel, false);
  for (let i = 0; i < 12; i++) {
    box(0.1, 0.055, 2.95, balX + 0.14, plinth + 0.08 + i * 0.11, cz - 9.0, mats.chromeMetal);
  }
  box(0.12, 2.25, 1.15, balX + 0.06, plinth + 1.12, cz - 12.0, mats.darkBrownTrim, false);
  windowUnit('x+', cz - 2.6, plinth + 1.85, 1.5, 1.3);
  windowUnit('x+', cz + 1.6, plinth + 1.85, 1.5, 1.3);

  // NOTE: the CAFETERIA boards are gone, on the user's instruction. The footage does
  // carry a teal CAFETERIA board on this face (t=90 s and t=120 s), so this is a
  // deliberate departure from the footage, not an oversight.

  // =====================================================================
  // 6. SOUTH END — plain, a few windows (the back of the block)
  //
  // These were being drawn on 'z-' — the NORTH wall — which is the entrance face, so the
  // block had two sets of windows fighting for the same wall. The rear is the south end.
  // =====================================================================
  for (let f = 1; f < B.floors; f++) {
    const y = plinth + f * storeyH + storeyH * 0.56;
    windowUnit('z+', cx - 4.6, y, 2.4, 1.7);
    windowUnit('z+', cx + 1.2, y, 2.4, 1.7);
  }

  // =====================================================================
  // 7. GROUNDS
  // =====================================================================
  buildGrounds(ctx, group, rng, cx, cz);
  void topY;
}

/**
 * The surrounds, from the 360° walk:
 *  - t=24–44 s: a wide red-brick paver plaza in front of the entrance, tree lines, a
 *    low brick kerb, and the campus boundary wall beyond
 *  - t=48–72 s: a narrow paver path down the flanks with low brick beds and their
 *    cement coping, and a rough-stone base course on the building
 *  - t=72–116 s: the bare soil field behind the west face — dry mud, weed patches,
 *    litter, standing water, bounded by a low red brick kerb
 *  - t=152–176 s: a broad grey paved ground east of the block, with a yellow line
 *
 * No seating. v1 dropped four picnic benches and four metal chairs onto the forecourt;
 * the footage shows pavers, ramps and trees, and they have been deleted.
 */
function buildGrounds(
  ctx: ShriKrishnaContext,
  group: THREE.Group,
  rng: Rng,
  cx: number,
  cz: number
): void {
  const { mats } = ctx;

  const slab = (w: number, d: number, x: number, z: number, y: number, mat: THREE.Material) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, d), mat);
    m.position.set(x, y, z);
    m.receiveShadow = true;
    group.add(m);
  };

  // ---- Plaza in front of the entrance, on the GROUND side ------------------
  // The entrance is on the north end wall, so the apron is north too. It runs from the
  // building at z = B.minZ out to main_avenue at z = -19.9 — a 17 m paver apron, which is
  // what the footage shows (t=24–44 s), not the 10 m strip v1–v10 had. The west edge is
  // held east of west_exit's reserve at x = -158.
  slab(34, 15.0, cx + 1.0, B.minZ - 7.5, 0.02, mats.paverBrickRed);
  // ---- Paver paths down both flanks ----------------------------------------
  slab(4.0, 34, B.maxX + 2.0, cz, 0.021, mats.paverBrickRed);
  slab(4.0, 34, B.minX - 2.0, cz, 0.021, mats.paverBrickRed);

  // ---- Broad grey paved ground east of the block (152–176 s) --------------
  slab(26, 36, B.maxX + 17, cz, 0.012, mats.concrete);
  // Yellow line marking on it
  for (let i = 0; i < 8; i++) {
    slab(1.8, 0.16, B.maxX + 7 + i * 2.6, cz + 12.5, 0.028, mats.champagneAcp);
  }

  // NO PLANTING BEDS ON THE FORECOURT. These were 0.5 m red-brick boxes filled with
  // `grassLawn`, planted with six invented trees, and from ground level they read as a
  // long green-and-red band running along the building — the "grass and red brick
  // boundary" that does not exist on site. Deleted. What the footage actually has is
  // brick pavers and grey concrete paving, which the slabs above already lay.

  // ---- The bare soil field behind the west face (72–116 s) ----------------
  // Dry mud with weed patches and standing water, NOT lawn. Bounded to the west by
  // west_exit's reserve at x = -158, so it stops at -157.
  // West edge held at x = -157, clear of west_exit's reserve (x -165.5..-158).
  const field = new THREE.Mesh(new THREE.PlaneGeometry(8.0, 30), mats.bareCompactedEarth);
  field.rotation.x = -Math.PI * 0.5;
  field.position.set(B.minX - 4.5, 0.006, cz);
  field.receiveShadow = true;
  group.add(field);

  // Weed / damp / worn patches: FEW and LARGE, each lifted clear of the ground plane.
  // v1 laid 70 grass discs, 5 puddle discs and a decal scatter inside 12 mm of each
  // other, which z-fought into the black blotches seen from the air.
  for (let i = 0; i < 14; i++) {
    const patch = new THREE.Mesh(
      new THREE.CircleGeometry(rng.range(1.2, 3.6), 9),
      i % 3 === 0 ? mats.bareCompactedEarth : mats.grassLawn
    );
    patch.rotation.x = -Math.PI * 0.5;
    patch.position.set(B.minX - 5.0 + rng.next() * 4.0, 0.05, cz - 13 + rng.next() * 26);
    patch.scale.set(1, rng.range(0.45, 0.8), 1);
    patch.receiveShadow = true;
    group.add(patch);
  }

  // ---- Low red brick kerb bounding the field (76 s) -----------------------
  const kerb = (x0: number, z0: number, x1: number, z1: number) => {
    const w = Math.max(0.3, x1 - x0);
    const d = Math.max(0.3, z1 - z0);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 0.52, d), mats.redBrick);
    wall.position.set((x0 + x1) * 0.5, 0.26, (z0 + z1) * 0.5);
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);
    const cop = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.05, d + 0.06), mats.concrete);
    cop.position.set((x0 + x1) * 0.5, 0.545, (z0 + z1) * 0.5);
    group.add(cop);
  };
  kerb(-157, cz - 15, -157, cz + 15);
  kerb(-157, cz + 15, B.minX - 9.6, cz + 15);
  kerb(-157, cz - 15, B.minX - 9.6, cz - 15);

  // NO BOUNDARY WALL HERE. A 2.2 m red-brick wall with a champagne coping used to be
  // drawn 20 m south of the block. The real campus boundary is a long way off across the
  // field (t=26–44 s), and drawing a second one beside the building was pure invention.


}
