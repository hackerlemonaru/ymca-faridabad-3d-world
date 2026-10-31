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
  minZ: -9,
  maxZ: 23,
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

  // ---- Canopy: white slab on three soffit beams, blue board on the fascia
  const canY = plinth + storeyH * 0.9; // 4.05
  const canProj = 3.4;
  const canSpan = 11.0;
  const canCZ = entryZ + entryS * canProj * 0.5;

  for (const u of [cx - canSpan * 0.5 + 0.8, cx, cx + canSpan * 0.5 - 0.8]) {
    box(0.4, 0.4, canProj - 0.2, u, canY - 0.2, canCZ, mats.renderTan);
  }
  box(canSpan, 0.28, canProj, cx, canY, canCZ, mats.canopyFasciaWhite);
  box(canSpan, 0.95, 0.14, cx, canY + 0.2, entryZ + entryS * canProj, mats.canopyFasciaWhite);
  for (const u of [cx - canSpan * 0.5, cx + canSpan * 0.5]) {
    box(0.14, 0.95, canProj, u, canY + 0.2, canCZ, mats.canopyFasciaWhite);
  }
  for (const u of [-4.1, -1.4, 1.4, 4.1]) {
    for (const dd of [1.0, 2.4]) {
      box(0.26, 0.02, 0.26, cx + u, canY - 0.15, entryZ + entryS * dd, mats.champagneAcp, false);
    }
  }

  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(9.4, 0.72),
    mats.makeSignBoardMaterial(
      '\u0936\u094D\u0930\u0940 \u0915\u0943\u0937\u094D\u0923\u093E \u092D\u0935\u0928',
      '',
      '#f8f7f3',
      '#1b3f8f',
      '#1b3f8f'
    )
  );
  board.rotation.y = Math.PI;
  board.position.set(cx, canY + 0.2, entryZ + entryS * (canProj + 0.09));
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

  // ---- TWO RAMPS flanking the steps
  //
  // The footage (t = 4 s) shows two ramps leaving the porch landing, sweeping OUT away
  // from the wall and coming back to grade — a C opening toward the building. They were
  // built with Euler angles before, which mis-aligned the handrails into disconnected
  // white sticks; the deck and rails are now oriented with a quaternion from the segment
  // direction, which cannot get that wrong.
  const Y_AXIS = new THREE.Vector3(0, 1, 0);
  const X_AXIS = new THREE.Vector3(1, 0, 0);

  const buildRamp = (side: number) => {
    // Measured off `05_arc_ramp_and_tree.jpg`: the ramp is a COMPACT C wrapped around a
    // tree, not a long flier. 7.8 m of run splayed it right across the ground-floor
    // windows; 5.0 m keeps it inside the porch bay.
    const rampW = 1.3;
    const runLen = 4.6;
    const bulge = 2.2; // how far the arc swings out from the wall at mid-run
    const SEGS = 20;
    const hAt = (t: number) => plinth * (1 - t);
    const pt = (t: number) => {
      const u = cx + side * (6.4 + t * runLen);
      const lat = 2.4 + bulge * Math.sin(Math.PI * t);
      return new THREE.Vector3(u, hAt(t), entryZ + entryS * lat);
    };

    for (let i = 0; i < SEGS; i++) {
      const t0 = i / SEGS;
      const t1 = (i + 1) / SEGS;
      const p0 = pt(t0);
      const p1 = pt(t1);
      const dir = new THREE.Vector3().subVectors(p1, p0);
      const len = dir.length();
      if (len < 1e-4) continue;
      const mid = new THREE.Vector3().addVectors(p0, p1).multiplyScalar(0.5);

      // Deck: a box whose local +X follows the run
      const deck = new THREE.Mesh(new THREE.BoxGeometry(len + 0.05, 0.12, rampW), mats.paverGreyLight);
      deck.position.copy(mid).setY(Math.max(0.05, mid.y - 0.07));
      deck.quaternion.setFromUnitVectors(X_AXIS, dir.clone().normalize());
      deck.castShadow = true;
      deck.receiveShadow = true;
      group.add(deck);

      // Solid stone base down to grade. It was `rubblePlinth` (a pink-brown rough
      // stone), which at this size turned the whole ramp into a brown wing; the
      // footage shows a grey concrete/stone flank.
      const skirtH = Math.max(0.06, mid.y);
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(len + 0.05, skirtH, rampW + 0.06), mats.graniteStepStone);
      skirt.position.copy(mid).setY(skirtH * 0.5);
      skirt.quaternion.setFromUnitVectors(X_AXIS, dir.clone().normalize());
      group.add(skirt);

      physics.addFlatSlab(
        Math.min(p0.x, p1.x) - rampW * 0.5,
        Math.min(p0.z, p1.z) - rampW * 0.5,
        Math.max(p0.x, p1.x) + rampW * 0.5,
        Math.max(p0.z, p1.z) + rampW * 0.5,
        mid.y
      );

      // Handrails: a cylinder whose local +Y follows the run, offset to each edge
      const uDir = new THREE.Vector3().subVectors(p1, p0).normalize();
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

  // One tree beside the eastern ramp, and one clear of the walk — no grove in front.
  const treeU = cx + 9.6;
  const treeZ = entryZ + entryS * 6.4;
  {
    const trunkH = 7.2;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.46, trunkH, 10), mats.treeBarkPainted);
    trunk.position.set(treeU, trunkH * 0.5, treeZ);
    trunk.castShadow = true;
    group.add(trunk);
    for (let c = 0; c < 4; c++) {
      const canopy = new THREE.Mesh(new THREE.SphereGeometry(2.7 - c * 0.38, 10, 8), mats.foliageCanopy);
      canopy.position.set(treeU + rng.range(-0.9, 0.9), trunkH + 0.3 + c * 1.05, treeZ + rng.range(-0.9, 0.9));
      canopy.scale.y = 0.72;
      canopy.castShadow = true;
      group.add(canopy);
    }
    physics.addWallBox(treeU - 0.5, 0, treeZ - 0.5, treeU + 0.5, 6, treeZ + 0.5);
  }

  // =====================================================================
  // 4. EAST LONG FACE — paired boxed windows + THE OPEN EXTERNAL STAIR
  //    (footage 152–176 s)
  // =====================================================================
  const eastX = B.maxX;
  const stairCZ = cz - 1.0;
  const bayHalfW = 2.35; // half-width of the stair bay along Z

  // Two window groups either side of the stair bay
  const eastBays: Array<[number, number]> = [
    [cz - 13.0, 2.4],
    [cz - 9.6, 2.4],
    [cz + 4.4, 2.4],
    [cz + 7.8, 2.4],
    [cz + 11.6, 1.6]
  ];
  for (let f = 1; f < B.floors; f++) {
    const y = plinth + f * storeyH + storeyH * 0.56;
    for (const [u, w] of eastBays) windowUnit('x+', u, y, w, 1.75);
  }
  for (const [u, w] of eastBays) windowUnit('x+', u, plinth + 1.8, w, 1.5);

  // The bay: two full-height fins either side, projecting past the wall line, and the
  // stair sitting between them, open to the sky and to the east.
  // OUT, not in. The flights used to straddle the wall plane, so half the stair was
  // buried inside the building. The bay now projects 3.4 m clear of the facade and both
  // flights sit entirely outboard of it.
  const finProj = 3.4;
  const stairOuterLimit = eastX + finProj; // -127.6
  for (const u of [stairCZ - bayHalfW, stairCZ + bayHalfW]) {
    box(finProj, topY + 0.9, 0.55, eastX + finProj * 0.5, (topY + 0.9) * 0.5, u, mats.renderTan);
  }
  // Projecting landings + a back wall flush with the facade, so every flight is fully
  // outside the building envelope.
  box(0.3, topY, bayHalfW * 2 - 0.55, eastX + 0.15, topY * 0.5, stairCZ, mats.renderTan);

  // Landing slab at every level + the switchback flights between them.
  const flightW = 1.55;
  const risersPerFlight = 9;
  const riserH2 = storeyH / (risersPerFlight * 2);

  /**
   * One balustrade tube between two 3-D points. The ramps taught us that setting
   * `rotation.z` from the pitch leaves the tube pointing nowhere; orienting by the
   * segment's own direction is the only reliable way to build a sloped rail.
   */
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

  /** Three horizontal stainless rails plus posts, following a flight's pitch. */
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
      box(flightW, riserH2 * 0.9, 0.03, u, top - riserH2 * 0.55, z - Math.sign(zB - zA) * stepRun * 0.5, mats.renderTan);
    }
    // Rails on BOTH sides of every flight, following the pitch to the tread.
    flightRail(u - flightW * 0.5 - 0.07, zA, zB, y0, y1);
    flightRail(u + flightW * 0.5 + 0.07, zA, zB, y0, y1);
  };

  for (let f = 0; f < B.floors; f++) {
    const y0 = plinth + f * storeyH;
    const yMid = y0 + storeyH * 0.5;
    const y1 = y0 + storeyH;

    // Two parallel flight lines, side by side, both clear of the wall.
    const innerU = eastX + 0.95;
    const outerU = eastX + 2.55;
    const zIn = stairCZ + bayHalfW - 0.45; // south end of the bay
    const zOut = stairCZ - bayHalfW + 0.7; // north end

    // A half-landing spans the full bay depth at the end you turn at.
    const halfLandingAt = (z: number, y: number) =>
      box(finProj - 0.35, 0.16, 1.45, eastX + finProj * 0.5, y, z, mats.renderTan);

    if (f % 2 === 0) {
      halfLandingAt(zOut, yMid);
      flight(innerU, zIn, zOut, y0, yMid);
      flight(outerU, zOut, zIn, yMid, y1);
    } else {
      halfLandingAt(zIn, yMid);
      flight(outerU, zIn, zOut, y0, yMid);
      flight(innerU, zOut, zIn, yMid, y1);
    }

    // Full-width landing at the floor level, on the turn side.
    box(finProj - 0.2, 0.2, 1.6, eastX + finProj * 0.5, y0, f % 2 === 0 ? zIn : zOut, mats.renderTan);

    // Flat rails at the OUTER edge of each landing, at that landing's own level. (The
    // old code put three rings at one constant height for the whole storey, which read
    // as hoops floating beside the stair instead of a balustrade following it.)
    const railX = eastX + finProj - 0.14;
    const landZ = f % 2 === 0 ? zIn : zOut;
    for (const h of [1.02, 0.68, 0.34]) {
      railTube(
        new THREE.Vector3(railX, y0 + h, landZ - 1.0),
        new THREE.Vector3(railX, y0 + h, landZ + 1.0),
        0.021,
        mats.chromeMetal
      );
    }
    railTube(
      new THREE.Vector3(eastX + 0.3, y0 + 1.02, landZ),
      new THREE.Vector3(railX, y0 + 1.02, landZ),
      0.021,
      mats.chromeMetal
    );
  }
  // Roof-level guard rail so the stair visibly arrives
  for (const ry of [1.05, 0.6]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, bayHalfW * 2, 8), mats.chromeMetal);
    rail.rotation.x = Math.PI * 0.5;
    rail.position.set(eastX + finProj - 0.2, topY + ry, stairCZ);
    group.add(rail);
  }

  // =====================================================================
  // 5. WEST LONG FACE — five balconies, core window column, CAFETERIA  (120–140 s)
  // =====================================================================
  const westX = B.minX;
  const balProj = 1.5;
  const balZ0 = cz - 13.0;
  const balZ1 = cz + 7.6;
  const balSpan = balZ1 - balZ0;
  const balCZ = (balZ0 + balZ1) * 0.5;

  for (let f = 1; f < B.floors; f++) {
    const y = plinth + f * storeyH;
    box(balProj, 0.22, balSpan, westX - balProj * 0.5, y, balCZ, mats.renderTan);
    // Dark chocolate fascia band along the slab edge (measured #513425)
    box(0.16, 0.4, balSpan, westX - balProj + 0.08, y - 0.1, balCZ, mats.darkBrownTrim);
    for (const u of [balZ0, balZ1]) {
      box(balProj, 0.4, 0.16, westX - balProj * 0.5, y - 0.1, u, mats.darkBrownTrim);
    }
    // Slim vertical-baluster railing, ~1.0 m
    for (const ry of [1.0, 0.02]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, balSpan, 6), mats.chromeMetal);
      rail.rotation.x = Math.PI * 0.5;
      rail.position.set(westX - balProj + 0.07, y + ry, balCZ);
      group.add(rail);
    }
    const nB = Math.round(balSpan / 0.55);
    for (let i = 0; i <= nB; i++) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 1.0, 5), mats.chromeMetal);
      post.position.set(westX - balProj + 0.07, y + 0.5, balZ0 + (i / nB) * balSpan);
      group.add(post);
    }
    // Windows behind the balcony
    for (const u of [cz - 10.5, cz - 5.6, cz - 0.7, cz + 4.2]) {
      windowUnit('x-', u, y + 1.5, 2.1, 1.6);
    }
  }

  // Core window column at the north end of the west face: six small grilled windows,
  // no balcony, exactly the vertical strip in 07 and 124 s.
  for (let f = 1; f < B.floors; f++) {
    windowUnit('x-', cz + 12.4, plinth + f * storeyH + storeyH * 0.5, 1.5, 1.3);
  }

  // Downpipe between the balconies and the core column
  {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, topY - plinth, 8), mats.darkSteel);
    pipe.position.set(westX - 0.2, plinth + (topY - plinth) * 0.5, cz + 9.8);
    group.add(pipe);
  }

  // ---- Ground floor, west face: canteen service side
  box(0.12, 2.4, 3.0, westX - 0.08, plinth + 1.2, cz - 9.0, mats.darkSteel, false);
  for (let i = 0; i < 12; i++) {
    box(0.1, 0.055, 2.95, westX - 0.14, plinth + 0.08 + i * 0.11, cz - 9.0, mats.chromeMetal);
  }
  // Service door on the west face: thin in X, spanning Z. (v3 first draft had the X and
  // Z arguments transposed here, which threw the whole bounding box to x -5, z -149.)
  box(0.12, 2.25, 1.15, westX - 0.06, plinth + 1.12, cz - 12.0, mats.darkBrownTrim, false);
  windowUnit('x-', cz - 2.6, plinth + 1.85, 1.5, 1.3);
  windowUnit('x-', cz + 1.6, plinth + 1.85, 1.5, 1.3);

  // CAFETERIA: teal board on a white backing, yellow cup — mounted at ground level near
  // the north end of the west face (t=124 s).
  {
    const signCX = cz + 8.6;
    box(0.08, 1.75, 6.3, westX - 0.05, plinth + 2.5, signCX, mats.champagneAcp);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(5.9, 1.4),
      mats.makeSignBoardMaterial('CAFETERIA', '', '#35a8ad', '#ffffff', '#f6c33a')
    );
    sign.rotation.y = -Math.PI * 0.5;
    sign.position.set(westX - 0.12, plinth + 2.5, signCX);
    group.add(sign);
    // The second, smaller board below it
    const sign2 = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 0.7),
      mats.makeSignBoardMaterial('CAFETERIA', '', '#35a8ad', '#ffffff', '#f6c33a')
    );
    sign2.rotation.y = -Math.PI * 0.5;
    sign2.position.set(westX - 0.12, plinth + 1.2, cz + 10.6);
    group.add(sign2);
  }

  // =====================================================================
  // 6. NORTH END — plain, a few windows (the back of the block)
  // =====================================================================
  for (let f = 1; f < B.floors; f++) {
    const y = plinth + f * storeyH + storeyH * 0.56;
    windowUnit('z-', cx - 4.6, y, 2.4, 1.7);
    windowUnit('z-', cx + 1.2, y, 2.4, 1.7);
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
  // The entrance is on the north end wall, so the apron is north too. It is bounded by
  // main_avenue at z = -19.9 and the building at z = -9, so it is 10.4 m deep, and its
  // west edge is held east of west_exit's reserve at x = -158.
  slab(34, 10.4, cx + 1.0, B.minZ - 5.2, 0.02, mats.paverBrickRed);
  // ---- Paver paths down both flanks ----------------------------------------
  slab(4.0, 34, B.maxX + 2.0, cz, 0.021, mats.paverBrickRed);
  slab(4.0, 34, B.minX - 2.0, cz, 0.021, mats.paverBrickRed);

  // ---- Broad grey paved ground east of the block (152–176 s) --------------
  slab(26, 36, B.maxX + 17, cz, 0.012, mats.concrete);
  // Yellow line marking on it
  for (let i = 0; i < 8; i++) {
    slab(1.8, 0.16, B.maxX + 7 + i * 2.6, cz + 12.5, 0.028, mats.champagneAcp);
  }

  // ---- Low brick beds with cement coping (48–72 s, 76 s) ------------------
  const bed = (
    [x0, z0, x1, z1]: [number, number, number, number],
    treeCount: number,
    grassy = false
  ) => {
    const w = x1 - x0;
    const d = z1 - z0;
    const h = 0.5;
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
      const cop = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.07, 0.055, wd + 0.07), mats.concrete);
      cop.position.set(wx, h + 0.028, wz);
      group.add(cop);
    }
    const fill = new THREE.Mesh(
      new THREE.BoxGeometry(w - 0.3, 0.08, d - 0.3),
      grassy ? mats.grassLawn : mats.bareCompactedEarth
    );
    fill.position.set((x0 + x1) * 0.5, h - 0.1, (z0 + z1) * 0.5);
    fill.receiveShadow = true;
    group.add(fill);

    for (let i = 0; i < treeCount; i++) {
      const tx = x0 + 1.5 + rng.next() * Math.max(0.3, w - 3.0);
      const tz = z0 + 1.5 + rng.next() * Math.max(0.3, d - 3.0);
      const trunkH = rng.range(5.2, 7.8);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.42, trunkH, 9), mats.treeBarkPainted);
      trunk.position.set(tx, h + trunkH * 0.5, tz);
      trunk.castShadow = true;
      group.add(trunk);
      for (let c = 0; c < 3; c++) {
        const canopy = new THREE.Mesh(new THREE.SphereGeometry(2.4 - c * 0.3, 9, 7), mats.foliageCanopy);
        canopy.position.set(tx + rng.range(-0.7, 0.7), h + trunkH + 0.3 + c * 0.95, tz + rng.range(-0.7, 0.7));
        canopy.scale.y = 0.72;
        canopy.castShadow = true;
        group.add(canopy);
      }
    }
  };

  bed([B.maxX + 4.6, cz - 15.0, B.maxX + 9.0, cz - 4.0], 3);
  bed([B.maxX + 4.6, cz + 2.0, B.maxX + 9.0, cz + 13.0], 3);
  bed([B.minX - 7.4, cz - 13.0, B.minX - 2.6, cz - 2.0], 2, true);
  bed([cx - 10, B.maxZ + 15.0, cx + 10, B.maxZ + 18.5], 3, true);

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

  // ---- Campus boundary wall beyond the plaza (36 s, 40 s) ----------------
  const wallRun = ([x0, z0, x1, z1]: [number, number, number, number]) => {
    const w = Math.max(0.36, x1 - x0);
    const d = Math.max(0.36, z1 - z0);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 2.2, d), mats.redBrick);
    wall.position.set((x0 + x1) * 0.5, 1.1, (z0 + z1) * 0.5);
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);
    const coping = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.12, d + 0.14), mats.champagneAcp);
    coping.position.set((x0 + x1) * 0.5, 2.26, (z0 + z1) * 0.5);
    group.add(coping);
    const span = Math.max(w, d);
    const n = Math.max(1, Math.round(span / 11));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.5, 0.5), mats.redBrick);
      pier.position.set(x0 + (x1 - x0) * t, 1.25, z0 + (z1 - z0) * t);
      pier.castShadow = true;
      group.add(pier);
    }
  };
  wallRun([-157, cz + 15, -157, B.maxZ + 21]);
  wallRun([-157, B.maxZ + 21, B.maxX + 12, B.maxZ + 21]);
}
