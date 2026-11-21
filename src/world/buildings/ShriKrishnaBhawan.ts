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
 * 20 m deep (X) x 38 m long (Z), six storeys. Both dimensions were measured up from the
 * grid-overlay pass: the long face in t=120 s carries four window columns inside a run
 * that reads ~5.7 m spacing, and the user's note that the left-to-right face was too
 * short was correct — 32 m was cutting a storey's worth of length off the block. Matches the canteen interior shell in
 * CampusBuilder (`furnishCafeteria(-149, -131, -9, 23, …)`), so the bespoke exterior and
 * the enterable interior cannot drift apart.
 */
const B = {
  minX: -149,
  maxX: -129,
  // The block sits FURTHER BACK from the avenue than v1–v10 had it. In the 360 the
  // forecourt between the canopy and the tree line is a wide paver apron, not a 10 m
  // strip, so the whole footprint moved 6 m away from main_avenue (z = -19.9).
  //
  // MOVED ANOTHER 8 m SOUTH (2026-11-21): z -3..35 -> -11..27. The distance to
  // Vishwakarma Bhawan (z 57..72) was measured off the footage and it is wider than the
  // model had it. Vishwakarma cannot move — its entrance is on the Gate-2 road — so this
  // block takes the change, and its south entrance plaza (z -3) is where the extra space
  // does the most good. Keep in step with campus2026.ts B12 and the cafeteria shell in
  // CampusBuilder.buildSouthWestCafeteriaIOBBankAndCCSD.
  minZ: -11,
  maxZ: 27,
  floors: 6,
  floorH: 3.5,
  plinth: 0.9
};

/**
 * Sweeps a solid deck along a horizontal centreline.
 *
 * WHY NOT BOXES: the ramps used to be 20 separate boxes, one per segment. Each box was
 * rotated to its own segment direction, so at every joint the corners splayed and left a
 * wedge-shaped hole — the gaps in image-1. Individual boxes can never close a curve.
 *
 * This builds ONE watertight ribbon instead. At every sample the offset is a MITER, not a
 * plain normal: the perpendicular is the average of the two adjacent segment directions
 * and is scaled by 1/cos(half-angle), so the deck keeps a constant width right through
 * the bend and consecutive quads share their edge exactly.
 *
 * `topAt` gives the deck's top height per sample; the flank drops from there to grade.
 */
function ribbonDeck(
  pts: THREE.Vector3[],
  halfW: number,
  topAt: (i: number) => number,
  mat: THREE.Material,
  group: THREE.Group,
  flankMat?: THREE.Material
): void {
  const n = pts.length;
  const L: THREE.Vector3[] = [];
  const R: THREE.Vector3[] = [];

  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const prev = i > 0 ? new THREE.Vector3().subVectors(p, pts[i - 1]).setY(0) : null;
    const next = i < n - 1 ? new THREE.Vector3().subVectors(pts[i + 1], p).setY(0) : null;
    let dir: THREE.Vector3;
    let miter = 1;
    if (prev && next) {
      const a = prev.clone().normalize();
      const b = next.clone().normalize();
      dir = a.clone().add(b).normalize();
      // cos of half the turn angle; clamp so a hairpin cannot launch the offset to infinity
      const cosHalf = Math.max(0.4, dir.dot(a));
      miter = 1 / cosHalf;
    } else {
      dir = (next ?? prev)!.clone().normalize();
    }
    const nrm = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(halfW * miter);
    const y = topAt(i);
    L.push(new THREE.Vector3(p.x + nrm.x, y, p.z + nrm.z));
    R.push(new THREE.Vector3(p.x - nrm.x, y, p.z - nrm.z));
  }

  const pos: number[] = [];
  const flank: number[] = [];
  const push = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  };
  const pushF = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    flank.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  };
  const foot = (v: THREE.Vector3) => new THREE.Vector3(v.x, 0, v.z);

  for (let i = 0; i < n - 1; i++) {
    // Walking surface. WINDING MATTERS: push(L[i], R[i], R[i+1]) gives a normal of
    // (0,-1,0) — the deck faced straight DOWN and was backface-culled from every camera
    // above it, which is why the ramp read as bare paving with floating handrails for
    // several rounds running. Reversed here so the face points up.
    push(L[i], R[i + 1], R[i]);
    push(L[i], L[i + 1], R[i + 1]);
    // both flanks down to grade
    const Lb0 = foot(L[i]);
    const Lb1 = foot(L[i + 1]);
    pushF(L[i], Lb0, Lb1);
    pushF(L[i], Lb1, L[i + 1]);
    const Rb0 = foot(R[i]);
    const Rb1 = foot(R[i + 1]);
    pushF(R[i], Rb1, Rb0);
    pushF(R[i], R[i + 1], Rb1);
  }
  // end caps
  pushF(L[0], foot(L[0]), foot(R[0]));
  pushF(L[0], foot(R[0]), R[0]);
  pushF(L[n - 1], foot(R[n - 1]), foot(L[n - 1]));
  pushF(L[n - 1], R[n - 1], foot(R[n - 1]));

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  // DoubleSide as a safety net — a swept ribbon is easy to wind backwards and the failure
  // mode (an invisible deck) is subtle and expensive to find.
  const deckMat = (mat as THREE.MeshStandardMaterial).clone();
  deckMat.side = THREE.DoubleSide;
  const mesh = new THREE.Mesh(geo, deckMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);

  // The flanks (and the two end caps) can carry a different material, which is how the
  // B12 ramp gets a black granite plinth under a pale deck — the arrangement in
  // 05_arc_ramp_and_tree.jpg. Building them per-segment as boxes instead splays every
  // chord corner out past the curve and reads as a row of black blocks.
  if (flankMat) {
    const fgeo = new THREE.BufferGeometry();
    fgeo.setAttribute('position', new THREE.Float32BufferAttribute(flank, 3));
    fgeo.computeVertexNormals();
    const fmat = (flankMat as THREE.MeshStandardMaterial).clone();
    fmat.side = THREE.DoubleSide;
    const fmesh = new THREE.Mesh(fgeo, fmat);
    fmesh.castShadow = true;
    fmesh.receiveShadow = true;
    group.add(fmesh);
  }
}

/**
 * STAINLESS TUBE RAILING — HORIZONTAL FILL, not vertical balusters.
 *
 * This is measured off the footage, and it is the detail that was wrong for four rounds:
 *   `video-analysis/B12-360/05_arc_ramp_and_tree.jpg` (t=23 s) shows the arc ramp railing
 *   as a THICK top tube over a stack of about six evenly spaced HORIZONTAL tubes, carried
 *   on slender vertical posts roughly every 2 m. The same construction appears on every
 *   stair landing and flight in the tower at t=154-178 s.
 *
 * Earlier versions drew a vertical bar grille (`balusterRun`), which reads as a dense white
 * picket and is what made the portico and the stair look like white piping.
 *
 * Follows an arbitrary polyline, so the same function builds a straight flight and a
 * curved ramp balustrade.
 */
function tubeRailRun(
  pts: THREE.Vector3[],
  railH: number,
  mat: THREE.Material,
  group: THREE.Group,
  opts: { topR?: number; barR?: number; bars?: number; bottomGap?: number; postGap?: number } = {}
): void {
  // MEASURED off the tower frames: a thick top tube, then FOUR thin fill bars with wide
  // clear gaps. Six bars at 150 mm read as a dense ladder in the render, which is not what
  // the footage shows.
  const topR = opts.topR ?? 0.030;
  const barR = opts.barR ?? 0.016;
  const bars = opts.bars ?? 4;
  const bottomGap = opts.bottomGap ?? 0.24;
  const postGap = opts.postGap ?? 2.0;

  const span = railH - bottomGap;
  const heights: number[] = [];
  for (let i = 0; i < bars; i++) heights.push(bottomGap + (span * i) / (bars - 1));
  heights[heights.length - 1] = railH;

  // one continuous piece per polyline segment, per height
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const len = a.distanceTo(b);
    if (len < 0.02) continue;
    const dir = new THREE.Vector3().subVectors(b, a);
    const yaw = Math.atan2(-dir.z, dir.x);
    const tilt = Math.atan2(dir.y, Math.hypot(dir.x, dir.z));

    heights.forEach((h, k) => {
      const isTop = k === heights.length - 1;
      const tube = new THREE.Mesh(
        new THREE.CylinderGeometry(isTop ? topR : barR, isTop ? topR : barR, len * 1.02, isTop ? 10 : 8),
        mat
      );
      tube.position.set(
        (a.x + b.x) * 0.5,
        (a.y + b.y) * 0.5 + h * Math.cos(tilt),
        (a.z + b.z) * 0.5
      );
      tube.rotation.order = 'YXZ';
      tube.rotation.y = yaw;
      tube.rotation.z = Math.PI * 0.5 + tilt;
      tube.castShadow = true;
      group.add(tube);
    });
  }

  // slender vertical posts
  const run: number[] = [0];
  for (let i = 1; i < pts.length; i++) run.push(run[i - 1] + pts[i].distanceTo(pts[i - 1]));
  const total = run[run.length - 1];
  const nPosts = Math.max(1, Math.round(total / postGap));
  for (let p = 0; p <= nPosts; p++) {
    const target = (total * p) / nPosts;
    let i = 1;
    while (i < run.length - 1 && run[i] < target) i++;
    const t = (target - run[i - 1]) / Math.max(1e-6, run[i] - run[i - 1]);
    const a = pts[i - 1];
    const b = pts[i];
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.026, railH, 8),
      mat
    );
    post.position.set(
      a.x + (b.x - a.x) * t,
      a.y + (b.y - a.y) * t + railH * 0.5,
      a.z + (b.z - a.z) * t
    );
    post.castShadow = true;
    group.add(post);
  }
}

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

  // Rubble plinth: the irregular stone band at the base in every view (t=84, 124, 172 s),
  // proud of the wall. IT MUST REACH THE WALLS. The walls start at y = plinth (0.9 m) and
  // this band used to stop at 0.55 m, so the whole block stood 0.35 m in the air with a
  // shadow gap under every elevation — the "building is floating from the back" report.
  box(width + 0.34, plinth, depth + 0.34, cx, plinth * 0.5, cz, mats.rubblePlinth);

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
    const t = 0.15; // frame member thickness
    const out = 0.17; // how far the frame projects from the wall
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
    place(w + t * 2, t, out, u, y + h * 0.5 + t * 0.5, out * 0.5, mats.windowSurround);
    place(w + t * 2, t, out, u, y - h * 0.5 - t * 0.5, out * 0.5, mats.windowSurround);
    place(t, h, out, u - w * 0.5 - t * 0.5, y, out * 0.5, mats.windowSurround);
    place(t, h, out, u + w * 0.5 + t * 0.5, y, out * 0.5, mats.windowSurround);
    // Hood ledge over the head of the frame — the small shadow-caster in 172 s
    place(w + t * 2 + 0.34, 0.12, out + 0.34, u, y + h * 0.5 + t + 0.06, (out + 0.34) * 0.5, mats.renderTan);
    // Sill
    place(w + t * 2 + 0.3, 0.14, out + 0.26, u, y - h * 0.5 - t - 0.07, (out + 0.26) * 0.5, mats.renderTan);

    // Recessed pane, set back inside the frame. There used to be a second, opaque BLACK
    // panel 0.04 m in FRONT of the glass; that is what made every window on the block
    // read as a black rectangle with white sticks in front of it. Glass only now.
    // Glass sits IN FRONT of the wall plane, behind the frame members. At -0.07 it was
    // buried inside the solid wall and the windows rendered as empty frames showing
    // plaster — the surround was correct, the pane simply was not there.
    place(w, h, 0.05, u, y, 0.03, mats.glazingDarkRecess, false);
    // Dark reveal: a slightly larger dark panel behind the glass so the opening reads as
    // a recess with depth rather than a sheet of glass stuck on the render.
    place(w + 0.16, h + 0.16, 0.02, u, y, 0.005, mats.darkBrownTrim, false);
    // Horizontal transom, one third down: the footage shows a top-light over a
    // lower fixed panel on every window.
    place(w, 0.1, 0.05, u, y + h * 0.5 - h * 0.34, -0.02, mats.windowSurround, false);

    if (grille) {
      // Vertical security bars, matched to the ~0.18 m pitch in the stills. They read
      // as thin light-grey lines in front of dark glass, which is exactly the texture
      // the facades were missing.
      const n = Math.max(6, Math.round(w / 0.22));
      for (let i = 0; i < n; i++) {
        place(0.012, h - 0.05, 0.03, u - w * 0.5 + (i / (n - 1)) * w, y, 0.13, mats.securityGrilleGrey);
      }
      // Two horizontal tie bars, so the grille is a grille and not a comb.
      place(w, 0.018, 0.03, u, y + h * 0.28, 0.145, mats.securityGrilleGrey);
      place(w, 0.018, 0.03, u, y - h * 0.28, 0.145, mats.securityGrilleGrey);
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
  for (const u of [cx - 6.6, cx + 6.6, B.minX + 0.5, B.maxX - 0.5]) {
    box(1.2, topY - plinth, 0.3, u, plinth + (topY - plinth) * 0.5, entryZ + entryS * 0.15, mats.columnBandRust);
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

  // The fascia board, measured off t=2 s: a plain WHITE panel with no border at all, and
  // blue Devanagari filling most of its height. v11 drew 46 px lettering on a 1024 px
  // canvas, which read as a pinprick from ten metres away, and outlined it in blue, which
  // the real board does not have.
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(12.2, 1.16),
    mats.makeSignBoardMaterial(
      '\u0936\u094D\u0930\u0940 \u0915\u0943\u0937\u094D\u0923\u093E \u092D\u0935\u0928',
      '',
      '#fbfaf7',
      '#213c8f',
      '#fbfaf7',
      false,
      2.9
    )
  );
  board.rotation.y = Math.PI;
  board.position.set(cx, canY + 0.34, entryZ + entryS * (canProj + 0.11));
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
  // 1.9 m deep, so it runs UNDER the door threshold — at 1.5 m there was a shadowed
  // slot between the platform edge and the door that read as a gap.
  box(stepHalfW * 2, plinth, 1.9, cx, plinth * 0.5, entryZ + entryS * 0.95, mats.graniteStepStone);
  physics.addFlatSlab(
    cx - stepHalfW,
    Math.min(entryZ, entryZ + entryS * 1.5),
    cx + stepHalfW,
    Math.max(entryZ, entryZ + entryS * 1.5),
    plinth
  );

  // ---- TWO RAMPS flanking the steps ---------------------------------------
  //
  // Straight run out from the porch, then a quarter circle at the outer end turning AWAY
  // from the facade, so the two arcs face each other across the steps. That is the shape
  // in t=24–26 s. The deck is ONE swept ribbon (see `ribbonDeck`), not 20 boxes: boxes
  // rotated one-per-segment leave wedge-shaped holes at every joint, which is exactly the
  // "gap left behind them" in image-1.
  const buildRamp = (side: number) => {
    const rampHalfW = 1.15;     // 2.3 m clear width
    // Shorter and steeper than v12a: 11 m of run for 0.9 m of rise read as a flat apron
    // laid on the pavers. The footage ramp climbs over about 5 m.
    const startU = 4.35;
    const straightLen = 1.9;
    const R = 2.4;

    const plan: Array<[number, number]> = [];
    for (let i = 0; i <= 6; i++) {
      const t = i / 6;
      plan.push([startU + t * straightLen, 2.0 + t * 0.4]);
    }
    const endU = startU + straightLen;
    const endLat = 2.0 + 0.4;
    for (let i = 1; i <= 16; i++) {
      const th = (i / 16) * Math.PI * 0.5;
      plan.push([endU + R * Math.sin(th), endLat + R * (1 - Math.cos(th))]);
    }

    const pts = plan.map(([u, lat]) => new THREE.Vector3(cx + side * u, 0, entryZ + entryS * lat));

    // Height falls linearly along the developed length, plinth -> grade.
    let total = 0;
    const seg: number[] = [];
    for (let i = 1; i < pts.length; i++) {
      const l = pts[i].distanceTo(pts[i - 1]);
      seg.push(l);
      total += l;
    }
    const runs: number[] = [0];
    for (let i = 1; i < pts.length; i++) runs.push(runs[i - 1] + seg[i - 1]);
    const topAt = (i: number) => Math.max(0.06, plinth * (1 - runs[i] / total));

    // One watertight deck + flanks.
    // The deck was drawn AT the slab's own level, so the 40 mm plaza slab won the
    // depth test and the ramp rendered as bare paving with floating handrails (img-2).
    // Lift the walking surface clear of the slab and let the flanks close down to it.
    ribbonDeck(
      pts,
      rampHalfW,
      (i) => topAt(i) + 0.05,
      mats.graniteStepStone,
      group,
      mats.blackGranitePolished
    );
    // A kerb along both edges so the deck reads as a ramp and not as paving.
    for (const e of [-1, 1]) {
      const kp = pts.map((p, i) => {
        const a = pts[Math.max(0, i - 1)];
        const b = pts[Math.min(pts.length - 1, i + 1)];
        const dir = new THREE.Vector3().subVectors(b, a).setY(0).normalize();
        const nrm = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar((rampHalfW - 0.05) * e);
        return new THREE.Vector3(p.x + nrm.x, topAt(i), p.z + nrm.z);
      });
      for (let i = 0; i < kp.length - 1; i++) {
        const p0 = kp[i];
        const p1 = kp[i + 1];
        const len = p0.distanceTo(p1);
        if (len < 0.02) continue;
        const kerb = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, len + 0.03), mats.graniteStepStone);
        kerb.position.set((p0.x + p1.x) * 0.5, (p0.y + p1.y) * 0.5 + 0.08, (p0.z + p1.z) * 0.5);
        kerb.rotation.order = 'YXZ';
        kerb.rotation.y = Math.atan2(-(p1.z - p0.z), p1.x - p0.x) - Math.PI * 0.5;
        kerb.rotation.x = -Math.atan2(p1.y - p0.y, Math.hypot(p1.x - p0.x, p1.z - p0.z));
        kerb.name = 'b12-ramp-kerb';
        kerb.castShadow = true;
        group.add(kerb);
      }
    }

    // Cheek wall. Real ramps have a solid face closing the space between the ramp and
    // the steps beside them. Without it you could see the paving through the void, which
    // is the "gap between the central stair and the door" in the screenshot.
    for (let i = 0; i < pts.length - 1; i++) {
      const u0 = Math.abs(pts[i].x - cx);
      const u1 = Math.abs(pts[i + 1].x - cx);
      const h0 = topAt(i) + 0.05;
      const h1 = topAt(i + 1) + 0.05;
      const segs = 3;
      for (let k = 0; k < segs; k++) {
        const t0 = k / segs;
        const uu = u0 + (u1 - u0) * t0;
        const hh = h0 + (h1 - h0) * t0;
        const inner = stepHalfW - 0.06;
        const w = Math.max(0.08, uu - rampHalfW - inner + 0.1);
        if (w < 0.1) continue;
        const segLen = (pts[i].distanceTo(pts[i + 1]) / segs) + 0.02;
        const cxx = cx + side * (inner + w * 0.5);
        const zz = pts[i].z + (pts[i + 1].z - pts[i].z) * t0;
        const cheek = box(w, hh, segLen, cxx, hh * 0.5, zz, mats.blackGranitePolished);
        cheek.name = 'b12-ramp-cheek';
      }
    }

    // Physics: one flat slab per segment, which is good enough for walking.
    for (let i = 0; i < pts.length - 1; i++) {
      physics.addFlatSlab(
        Math.min(pts[i].x, pts[i + 1].x) - rampHalfW,
        Math.min(pts[i].z, pts[i + 1].z) - rampHalfW,
        Math.max(pts[i].x, pts[i + 1].x) + rampHalfW,
        Math.max(pts[i].z, pts[i + 1].z) + rampHalfW,
        topAt(i)
      );
    }

    // Balustrades on both edges. The entrance ramps in the footage carry a stainless
    // three-tube railing on round posts, not the vertical bar grille used on the stair.
    for (const edge of [-1, 1]) {
      const railPts = pts.map((p, i) => {
        const prev = pts[Math.max(0, i - 1)];
        const next = pts[Math.min(pts.length - 1, i + 1)];
        const dir = new THREE.Vector3().subVectors(next, prev).setY(0).normalize();
        const nrm = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar((rampHalfW - 0.06) * edge);
        return new THREE.Vector3(p.x + nrm.x, topAt(i), p.z + nrm.z);
      });
      // Horizontal tube railing — see `tubeRailRun`. The arc ramp in
      // `05_arc_ramp_and_tree.jpg` (t=23 s) is a thick top tube over six evenly spaced
      // horizontal bars on slender posts, and the earlier vertical grille was wrong.
      tubeRailRun(railPts, 1.05, mats.chromeMetal, group);
    }
  };

  buildRamp(1);
  buildRamp(-1);

  // NO TREES BESIDE THE ENTRANCE. A standalone tree used to stand here, and the two
  // planting beds on the entrance side were each planted with three more. None of them
  // exist in the footage: t=0–26 s shows pavers, the ramps, and the tree line thirty
  // metres away across the plaza. Deleted.

  // =====================================================================
  // 4. THE OPEN EXTERNAL STAIR  (footage 152–176 s)
  //
  // MEASURED off the grid overlay on t=172:
  //   storey spacing on the face .... 135 px -> 3.5 m   (1 m = 38.6 px)
  //   stair bay between the piers .... 275 px -> 7.1 m
  //   each flight's clear width ...... ~95 px -> 2.4 m
  //   landing depth at each end ...... ~78 px -> 2.0 m
  // so: 6.6 m clear bay, 2.4 m flights, 2.6 m flight run. Nearly double v11's widths.
  //
  // WHAT WENT WRONG IN v11/v12a and how it is built now:
  //  * the flights floated free of the landings  -> every flight slab now buries its ends
  //    0.12 m into the landing it lands on, and is hung from a stringer under each edge
  //  * the landings cantilevered off the wall    -> two outer columns carry every landing
  //  * the "piers" were 5.6 m deep fin walls and read as a huge blank sienna slab
  //    -> 0.75 m square columns instead
  //  * rails were three floating tubes          -> tubeRailRun() horizontal tube railing
  // =====================================================================
  // PLAN, finally read off the enlarged t=172 crop rather than guessed:
  //
  //   * ONE flight per half-storey, not two side by side. The flights zigzag along the
  //     face: left landing -> up -> right landing -> up -> left landing ...
  //   * the bay between the piers is ~8.0 m long, each landing takes ~2.3 m of that, so
  //     the flight run is ~3.4 m for a 1.75 m rise (28 deg).
  //   * the whole stair projects only ~3.5 m from the wall — v12a–d had it out at 6.2 m
  //     with two parallel flights, which is why it read as a shelf rack of platforms.
  //   * the balustrade is four horizontal stainless tubes on posts, sitting straight on
  //     the flight slab. There is no solid parapet on the flights in the footage.
  // ---- WHICH LONG FACE CARRIES WHAT -------------------------------------------
  // The user asked, four times, for these two faces to swap: what the screenshots
  // labelled img-3 showed (balconies) belonged on img-4's side and vice versa. Flipping
  // this one sign moves the stair, its doors and its window bays to the other long face
  // and the balconies to the opposite one, with everything else following automatically.
  //   STAIR_SIDE = +1  ->  stair on the EAST face  (B.maxX), balconies WEST
  //   STAIR_SIDE = -1  ->  stair on the WEST face  (B.minX), balconies EAST
  // The stair belongs on the WEST long face. It was moved east in v21 and that was
  // wrong — reverted. `03_north_stair_tower.jpg` shows the stair in a bay on a LONG face
  // with ordinary windows continuing beside it, which is what this is.
  const STAIR_SIDE: 1 | -1 = -1;
  const stairSide: number = STAIR_SIDE;
  const balcSide: number = -STAIR_SIDE;
  const stairX = stairSide > 0 ? B.maxX : B.minX;
  const stairAxis: Axis = stairSide > 0 ? 'x+' : 'x-';
  const balcAxis: Axis = balcSide > 0 ? 'x+' : 'x-';
  const outX = (d: number) => stairX + stairSide * d;    // outward = away from the block
  const stairCZ = cz - 1.0;
  // ROOMIER, on the user's instruction: the bay goes 8.0 -> 10.4 m between the piers and
  // the flight goes 2.6 -> 3.3 m wide. v20 read as a cramped fire escape (img-1).
  // REBUILT DIMENSION-FIRST (v24). The old numbers were chosen to fill the bay and then
  // the flight was squeezed into whatever was left, which is why the treads came out at
  // 433 mm — a comfortable-sounding number that renders as a shallow ramp, not a stair.
  // Now the STEP is the primary measurement and the bay is derived from it:
  //   12 risers of 146 mm (1.75 m storey half-flight) on 340 mm going — the standard
  //   15/30 external-stair proportion, adjusted for a 3.5 m storey.
  // The bay then needs 2 landings of 2.9 m plus a 4.08 m flight run = 9.88 m, and the
  // flight is widened 3.8 -> 4.6 m as asked (breadth), which is a 21% wider stair.
  const bayHalf = 4.94;                      // 9.88 m bay between the piers
  const landDeep = 2.9;                      // landing depth along the face
  const flightW = 4.6;                       // 4.6 m wide flight
  const backGap = 0.35;                      // wall -> back of the stairwell
  const outerGap = 0.25;                     // outer face -> parapet line
  const slabT = 0.24;

  const zIn = stairCZ + bayHalf;             // "south" end of the bay
  const zOut = stairCZ - bayHalf;            // "north" end
  const runZ = bayHalf * 2 - landDeep * 2;   // 5.2 m flight run
  const steps = 12;                          // 12 risers of 146 mm on a 433 mm tread
  const rise = storeyH * 0.5;                // 1.75 m per flight
  const tread = runZ / steps;
  const riser = rise / steps;
  const wallX = outX(0.2);
  const pitch = Math.atan2(rise, runZ);      // 18.6 deg — a real, walkable pitch
  const flightCX = outX(backGap + flightW * 0.5);
  const bayFace = backGap + flightW + outerGap;

  // Window bays either side of the stair bay, on the same face.
  const stairFaceBays: Array<[number, number]> = [
    [cz - 18.2, 1.5],
    [cz - 16.2, 1.5],
    [cz - 13.6, 1.5],
    [cz - 11.6, 1.5],
    [cz + 6.6, 1.5],
    [cz + 8.6, 1.5],
    [cz + 11.0, 1.5],
    [cz + 13.0, 1.5],
    [cz + 15.0, 1.2]
  ];
  for (let f = 1; f < B.floors; f++) {
    const y = plinth + f * storeyH + storeyH * 0.56;
    for (const [u, w] of stairFaceBays) windowUnit(stairAxis, u, y, w, 2.05);
  }
  for (const [u, w] of stairFaceBays) windowUnit(stairAxis, u, plinth + 1.85, w, 1.9);

  // ---- The two sienna piers that frame the stairwell, grade to parapet -------
  // Piers slimmed to 0.95 m and pulled to the bay ends: at 1.25 m they ate the bay and
  // made a 10.4 m stairwell read as cramped from the ground.
  for (const zc of [zIn + 0.5, zOut - 0.5]) {
    box(0.95, topY + 0.9, 1.0, outX(bayFace - 0.5), (topY + 0.9) * 0.5, zc, mats.columnBandRust);
  }

  /** Four stainless tubes on posts between two points, sat on a base height. */
  const tubeRail = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    if (len < 0.08) return;
    const dy = y1 - y0;
    const yaw = Math.atan2(-dz, dx);
    const tilt = Math.atan2(dy, len);
    for (const h of [0.32, 0.58, 0.84, 1.1]) {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, len + 0.03, 8), mats.chromeMetal);
      tube.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5 + h * Math.cos(tilt), (z0 + z1) * 0.5);
      tube.rotation.order = 'YXZ';
      tube.rotation.y = yaw;
      tube.rotation.z = Math.PI * 0.5 + tilt;
      tube.castShadow = true;
      group.add(tube);
    }
    const n = Math.max(1, Math.round(len / 1.4));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 1.1, 8), mats.chromeMetal);
      post.position.set(x0 + dx * t, y0 + dy * t + 0.55, z0 + dz * t);
      post.castShadow = true;
      group.add(post);
    }
  };

  /**
   * One flight of real steps.
   *
   * WHY IT KEPT LOOKING LIKE A RAMP: the structure, the treads and the risers were all
   * `renderTan`, so from any distance the flight was one tan diagonal with nothing to
   * break it up — and the 0.62 m smooth fascia underneath dominated the silhouette.
   * The real stair has clearly contrasting treads, so now:
   *   tread  = grey granite (mats.graniteStepStone)  -> reads as a horizontal line
   *   riser  = tan render (mats.renderTan)           -> reads as the vertical step face
   *   soffit = thin dark band tucked well under, so it no longer swallows the profile   */
  const flight = (z0: number, z1: number, y0: number, y1: number) => {
    const sgn = Math.sign(z1 - z0) || 1;

    // ONE CAST SOLID, not a stack of boxes.
    //
    // Every previous attempt built a flight out of individual tread, riser, nosing and
    // stringer boxes, and the render showed exactly that: a comb of loose steps with the
    // treads poking out past the stringers and a pointed wedge underneath. The real thing
    // is a single poured-concrete wedge — its SIDE is a solid staircase profile and the
    // steps only exist on the top face.
    //
    // So the profile is drawn as a 2D shape in (z, y) and extruded across the flight width.
    // The underside is a straight line below the nosing line, which is what gives the clean
    // parallelogram silhouette in the footage.
    const half = flightW * 0.5;
    const soffit = 0.42;                       // thickness measured under the nosing line

    const shape = new THREE.Shape();
    shape.moveTo(0, -soffit);
    for (let i = 0; i < steps; i++) {
      const zB = tread * (i + 1);
      const yT = riser * (i + 1);
      shape.lineTo(zB, yT - riser);            // along the tread of step i
      shape.lineTo(zB, yT);                    // up the riser to step i+1
    }
    shape.lineTo(runZ, -soffit + 0.02);
    shape.lineTo(0, -soffit);

    const geo = new THREE.ExtrudeGeometry(shape, { depth: flightW, bevelEnabled: false });
    // ExtrudeGeometry builds in XY and extrudes along +Z, so rotate the profile into
    // (z, y) and lay the extrusion across X.
    geo.rotateY(-Math.PI * 0.5);

    const solid = new THREE.Mesh(geo, mats.concreteStepTread);
    // Position on the MESH, not baked into the geometry, so the mesh has a meaningful
    // position for the layout check and for anything that inspects the scene graph.
    solid.position.set(flightCX + half, y0, Math.min(z0, z1) + (sgn > 0 ? 0 : runZ));
    solid.castShadow = true;
    solid.receiveShadow = true;
    group.add(solid);

    // Nosing shadow line along the front edge of every tread — this is what makes a flight
    // read as steps from a distance. In the footage the steps are legible from shadow, not
    // from a colour change.
    for (let i = 0; i < steps; i++) {
      const yT = y0 + riser * (i + 1);
      const zc = z0 + sgn * tread * (i + 1);
      const nose = new THREE.Mesh(
        new THREE.BoxGeometry(flightW - 0.02, 0.035, 0.06),
        mats.concreteStepNosing
      );
      nose.position.set(flightCX, yT - 0.02, zc - sgn * 0.03);
      group.add(nose);
    }

    // Railing: horizontal tube railing on BOTH sides, following the pitch of the flight.
    // Measured off the tower frames (t=154-178 s): the fill bars follow the stringer line,
    // the top tube is noticeably thicker, and the posts are slender and sparse.
    for (const e of [-1, 1]) {
      const xr = flightCX + e * (half - 0.05);
      tubeRailRun(
        [new THREE.Vector3(xr, y0, z0), new THREE.Vector3(xr, y1, z1)],
        1.02,
        mats.chromeMetal,
        group,
        { bars: 4, bottomGap: 0.24, postGap: 1.9 }
      );
    }
  };

  /**
   * A landing: full stairwell depth, its drop beam, and the balustrade along the open
   * edge. The rail matters as much as the slab — in `03_north_stair_tower.jpg` every
   * landing is fenced on its open face, and a landing without one reads as a shelf.
   */
  const landing = (y: number, zMid: number, isFloor: boolean) => {
    // full stairwell depth, and a deep drop beam on the open edge
    box(bayFace - 0.15, 0.26, landDeep, outX((bayFace - 0.15) * 0.5), y - 0.13, zMid, mats.renderTan);
    box(0.26, 0.62, landDeep, outX(bayFace - 0.3), y - 0.44, zMid, mats.renderTan);
    for (const zz of [zMid - 0.85, zMid + 0.85]) {
      box(bayFace - 0.3, 0.44, 0.2, outX((bayFace - 0.3) * 0.5), y - 0.46, zz, mats.renderTan);
    }

    // THE BOX. In the footage each half-flight sits inside a deep rectangular tray formed by
    // the landing slab, and the underside of that slab is a chamfered wedge — it is the
    // single strongest feature of the tower's silhouette. A 0.34 m band cannot make that
    // shape; this is 0.72 m of fascia plus an angled soffit under it.
    box(bayFace + 0.02, 0.30, landDeep + 0.10, outX((bayFace + 0.02) * 0.5), y - 0.15, zMid, mats.renderTan);
    box(bayFace - 0.02, 0.42, landDeep + 0.02, outX((bayFace - 0.02) * 0.5), y - 0.50, zMid, mats.renderTan);
    // the wedge: a slimmer slab pushed back and tilted, so light rakes under the box
    {
      const w = new THREE.Mesh(
        new THREE.BoxGeometry(bayFace - 0.55, 0.14, landDeep - 0.10),
        mats.renderTan
      );
      w.position.set(outX((bayFace - 0.55) * 0.5), y - 0.74, zMid);
      w.rotation.x = 0.10;
      w.castShadow = true;
      group.add(w);
    }
    if (isFloor) {
      // rust-brown edge band on the slab nose, as in the footage
      box(bayFace + 0.04, 0.16, landDeep + 0.14, outX((bayFace + 0.04) * 0.5), y - 0.09, zMid, mats.columnBandRust);
    }

    // balustrade along the open edge of the landing, same horizontal-tube construction
    tubeRailRun(
      [
        new THREE.Vector3(outX(bayFace - 0.26), y, zMid - landDeep * 0.5),
        new THREE.Vector3(outX(bayFace - 0.26), y, zMid + landDeep * 0.5)
      ],
      1.05,
      mats.chromeMetal,
      group,
      { bars: 6, bottomGap: 0.15, postGap: 1.8 }
    );
  };

  // Half-level loop. k counts HALF storeys, and the landing at level k alternates ends:
  // south for even k, north for odd k, so every flight starts and ends on a real landing.
  const zS = zIn - landDeep;
  const zN = zOut + landDeep;
  for (let k = 0; k < B.floors * 2; k++) {
    const y = plinth + k * rise;
    landing(y, (k % 2 === 0) ? zIn - landDeep * 0.5 : zOut + landDeep * 0.5, k % 2 === 0);
    if (k % 2 === 0) flight(zS, zN, y, y + rise);
    else flight(zN, zS, y, y + rise);
  }

  for (let f = 0; f < B.floors; f++) {
    const y0 = plinth + f * storeyH;

    // ---- DOORWAY INTO THE BLOCK, at every floor --------------------------
    const doorW = 1.9;
    const doorH = 2.45;
    const wallSpanZ = bayHalf * 2 + 0.4;
    const wA = stairCZ - doorW * 0.5;
    const wB = stairCZ + doorW * 0.5;
    const leftLen = wA - (stairCZ - wallSpanZ * 0.5);
    const rightLen = (stairCZ + wallSpanZ * 0.5) - wB;
    if (leftLen > 0.05) box(0.4, storeyH, leftLen, wallX, y0 + storeyH * 0.5, stairCZ - wallSpanZ * 0.5 + leftLen * 0.5, mats.renderTan);
    if (rightLen > 0.05) box(0.4, storeyH, rightLen, wallX, y0 + storeyH * 0.5, stairCZ + wallSpanZ * 0.5 - rightLen * 0.5, mats.renderTan);
    const lintelH = storeyH - doorH;
    box(0.4, lintelH, doorW, wallX, y0 + doorH + lintelH * 0.5, stairCZ, mats.renderTan);
    box(0.09, doorH, doorW - 0.16, stairX + stairSide * 0.05, y0 + doorH * 0.5, stairCZ, mats.darkBrownTrim, false);
    for (const dz of [-1, 1]) {
      box(0.44, doorH, 0.1, wallX, y0 + doorH * 0.5, stairCZ + dz * (doorW * 0.5 - 0.05), mats.darkBrownTrim);
    }
    box(0.44, 0.12, doorW, wallX, y0 + doorH - 0.06, stairCZ, mats.darkBrownTrim);
  }

  // Steps up to the bay at grade.
  for (let i = 0; i < 5; i++) {
    const h = plinth * (1 - i / 5);
    box(flightW * 0.86, h, bayHalf * 2 - 1.0, outX(flightW * 0.43), h * 0.5, stairCZ, mats.graniteStepStone);
  }
  void topY;

  // =====================================================================
  // 5. THE BALCONY LONG FACE — five balconies, core window column  (90–120 s)
  // =====================================================================
  // ---- THE BALCONIES LIVE ON THE REAR END WALL -------------------------------
  // This is the correction that has been asked for repeatedly and I kept getting wrong:
  // the balconies are NOT on a long flank. `07_rear_balconies_cafeteria_sign.jpg` — the
  // file is literally named "rear" — shows them on the wall OPPOSITE the entrance, i.e.
  // the z = B.maxZ end. The entrance is on z = B.minZ, so this is the back of the block,
  // 20 m wide, and the heavy concrete balcony trays span most of that width.
  //
  // Getting the wall right also fixes the proportions: on a 20 m end wall four balcony
  // bays read the way the footage reads, where on a 38 m flank they read as a narrow
  // strip that had to be stretched to fill anything.
  const rearZ = B.maxZ;
  const balOut = (d: number) => rearZ + d;          // outward = away from the block
  // SHALLOWER AGAIN, and this is the fifth request. The trays project 0.5 m — measured off
  // `07_rear_...`: the slab nose sits about one brick-module proud of the wall while the
  // railing stands at its edge, so anything over ~0.55 m reads as a shelf.
  const balProj = 0.5;
  const balT = 0.2;
  const balX0 = cx - 6.6;
  const balX1 = cx + 6.6;
  const balSpan = balX1 - balX0;                    // 13.2 m across the end wall
  const balCX = (balX0 + balX1) * 0.5;

  for (let f = 1; f < B.floors; f++) {
    const y = plinth + f * storeyH;
    // tray
    box(balSpan, balT, balProj, balCX, y, balOut(balProj * 0.5), mats.renderTan);
    // the deep warm edge band that dominates every storey in the footage
    box(balSpan, 0.5, 0.24, balCX, y - 0.02, balOut(balProj - 0.12), mats.balconyBandTan);
    for (const u of [balX0, balX1]) {
      box(0.24, 0.5, balProj, u, y - 0.02, balOut(balProj * 0.5), mats.balconyBandTan);
    }
    // shadow line under the band
    box(balSpan - 0.1, 0.08, balProj - 0.04, balCX, y - 0.32, balOut(balProj * 0.5), mats.balconyBandMaroon, false);

    // Railing: pale grey steel, two tubes, bars at 0.3 m.
    for (const ry of [0.92, 0.1]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, balSpan, 6), mats.balconyRailSteel);
      rail.rotation.z = Math.PI * 0.5;
      rail.position.set(balCX, y + balT * 0.5 + ry, balOut(balProj - 0.06));
      group.add(rail);
    }
    const nB = Math.round(balSpan / 0.3);
    for (let i = 0; i <= nB; i++) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.04, 6), mats.balconyRailSteel);
      post.position.set(balX0 + (i / nB) * balSpan, y + balT * 0.5 + 0.51, balOut(balProj - 0.06));
      group.add(post);
    }

    // Four window groups behind the balcony, matching the footage's 4-bay rhythm.
    for (const u of [cx - 5.1, cx - 1.7, cx + 1.7, cx + 5.1]) {
      windowUnit('z+', u, y + 1.32, 2.0, 2.1);
    }
  }

  // Small dark wall vents between the window groups, as in the footage.
  for (let f = 1; f < B.floors; f++) {
    const y = plinth + f * storeyH;
    for (const u of [cx - 3.4, cx, cx + 3.4]) {
      box(0.22, 0.22, 0.04, u, y + 0.62, rearZ + 0.02, mats.darkBrownTrim, false);
    }
  }

  // ---- Ground floor, rear wall: the canteen frontage -------------------------
  // Shutters, the service door and the two grilled windows, all on the rear wall where
  // the footage puts them (the CAFETERIA board itself stays deleted on instruction).
  for (const u of [cx - 4.4, cx - 1.1]) {
    box(2.6, 2.3, 0.12, u, plinth + 1.15, rearZ + 0.06, mats.darkSteel, false);
    for (let i = 0; i < 12; i++) {
      box(2.5, 0.05, 0.1, u, plinth + 0.1 + i * 0.11, rearZ + 0.14, mats.chromeMetal);
    }
  }
  box(1.3, 2.2, 0.12, cx + 2.4, plinth + 1.1, rearZ + 0.06, mats.darkBrownTrim, false);
  windowUnit('z+', cx + 4.9, plinth + 1.85, 1.5, 1.3);
  windowUnit('z+', cx - 6.4, plinth + 1.85, 1.3, 1.3);

  // Downpipe on the rear corner, as in the footage.
  {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, topY - plinth, 8), mats.darkSteel);
    pipe.position.set(cx + 6.9, plinth + (topY - plinth) * 0.5, rearZ + 0.16);
    group.add(pipe);
  }

  // ---- The east long face is now plain: four window groups per storey ----------
  // It used to carry the balconies. With those moved to the rear end wall this face is
  // the quiet elevation the footage shows, with ordinary grilled windows.
  for (let f = 1; f < B.floors; f++) {
    const y = plinth + f * storeyH;
    for (const u of [cz - 12.5, cz - 8.4, cz - 4.3, cz - 0.2, cz + 3.9, cz + 8.0]) {
      windowUnit('x+', u, y + 1.33, 1.5, 2.1);
    }
  }
  for (const u of [cz - 10.4, cz - 2.3, cz + 5.8]) {
    windowUnit('x+', u, plinth + 1.85, 1.6, 1.5);
  }

  // Core window column at the north end of the east face: six small grilled windows.
  for (let f = 1; f < B.floors; f++) {
    windowUnit('x+', cz + 12.4, plinth + f * storeyH + storeyH * 0.5, 1.5, 1.3);
  }

  // NOTE: the CAFETERIA boards are gone, on the user's instruction. The footage does
  // carry a teal CAFETERIA board on the rear wall (the frame file is even named
  // `07_rear_balconies_cafeteria_sign.jpg`), so this is a deliberate departure from the
  // footage, not an oversight — and it now sits on the correct wall.

  // =====================================================================
  // 6. SOUTH END — the rear wall now carries the balconies (section 5 above), so this
  // only adds the flank windows the footage shows beside them.
  //
  // These were being drawn on 'z-' — the NORTH wall — which is the entrance face, so the
  // block had two sets of windows fighting for the same wall. The rear is the south end.
  // =====================================================================
  for (let f = 1; f < B.floors; f++) {
    const y = plinth + f * storeyH + storeyH * 0.56;
    windowUnit('z+', cx - 8.1, y, 1.7, 1.8);
    windowUnit('z+', cx + 8.1, y, 1.7, 1.8);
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
  // NO LAWN ANYWHERE. These used `grassLawn` for every third patch, which put green
  // discs on the ground beside the block — the "green grass strip" in image-3. The real
  // ground there is dry mud and compacted earth, so the patches are earth-only now.
  for (let i = 0; i < 14; i++) {
    const patch = new THREE.Mesh(
      new THREE.CircleGeometry(rng.range(1.2, 3.6), 9),
      i % 3 === 0 ? mats.flowerBedSoil : mats.bareCompactedEarth
    );
    patch.rotation.x = -Math.PI * 0.5;
    patch.position.set(B.minX - 5.0 + rng.next() * 4.0, 0.05, cz - 13 + rng.next() * 26);
    patch.scale.set(1, rng.range(0.45, 0.8), 1);
    patch.receiveShadow = true;
    group.add(patch);
  }

  // NO RED BRICK KERB. v11 ringed the field with a 0.52 m red-brick wall on a concrete
  // coping; from the ground it read as a "red brick boundary" round the building, which
  // does not exist on site (image-3). Deleted — the field is open to the paving.

  // ---- THE SIDE WALK, 0:56–1:35 of the 360 walk -----------------------------
  // `06_south_side_garden_bed.jpg` is this stretch: red-brick paving running along the
  // block, a low red-brick planter wall (~0.5 m) holding a raised soil bed with the big
  // trees in it, posters fixed to the render, a utility/AC box on the paving and a drain
  // lid. This is the "lot more detailing" the side has been missing — it is what makes
  // that side read as a real service walk instead of a grey plane.
  {
    // local box helper — `box` lives inside buildShriKrishnaBhawan, not in buildGrounds
    const bx = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      group.add(m);
      return m;
    };
    const sideX = B.maxX + 2.0;              // the paved walk runs along the east flank

    // The raised brick bed, its soil fill and the 9 x 28 m paver slab that used to live
    // here are DELETED. The soil box was 0.5 m thick with its top face proud of everything
    // around it, so from any distance it read as a brown slab lying in the garden — the
    // thing flagged in image-2 and again in image-3. The east garden below replaces it.

    // posters on the render, as in 06_south_side_garden_bed.jpg
    for (const [pz, pw, ph, col] of [
      [cz - 6.2, 0.62, 0.86, mats.cvRamanPlum],
      [cz - 1.0, 0.54, 0.74, mats.royalBlueAcp]
    ] as Array<[number, number, number, THREE.Material]>) {
      bx(0.03, ph, pw, B.maxX + 0.02, B.plinth + 2.3, pz, col);
    }

    // The concrete utility box with its dark steel lid is DELETED. In the footage it sits
    // tight against the wall under the service window; here it ended up standing in the
    // middle of the walk and reads as a stray crate (image-6). If it comes back it belongs
    // flush against the render, not out on the paving.
  }

  // =====================================================================
  // THE EAST GARDEN — measured off the 360 walk, t=38-54 s
  // =====================================================================
  // What the footage shows (frames cut straight from the source video and kept in
  // video-analysis/B12-360/frames/):
  //   * a red-brick paver walk about 5 m wide, running along the flank
  //   * a LOW red-brick RETAINING wall, ~0.6 m, weathered whitewash at the base, broken
  //     into runs by square piers
  //   * a RAISED lawn behind it, 12-14 m deep, patchy and dry in places
  //   * tall mature trees standing IN that lawn, irregular spacing
  //   * a glazed floor light and a concrete service box set into the paving
  // It runs the length of the flank and stops with the building: the first pass was 34 m
  // (a stub) and the second 56 m, which ran past both ends of the block.
  {
    // =================================================================
    // THE EAST GARDEN — corrected against image-2 (360 walk, the person on the wall)
    // =================================================================
    // The section, exactly as photographed and as the user described it twice:
    //
    //   B12  |  brick footpath / plaza  |  LOW BRICK WALL -> raised bed with the trees  |
    //        |                          |                                              |
    //        |                          |   ...and the boundary wall + road are on the  |
    //        |                          |   FAR side of the bed, beyond it.            |
    //
    // "the boundary is near to road and footpath in mid" = footpath in the MIDDLE (between
    // the block and the garden), boundary out by the road on the far side.
    //
    // v31 put a carriageway BETWEEN the footpath and the bed. That was wrong and is
    // deleted: in the photograph the paving runs straight up to the garden's retaining
    // wall, and you sit on that wall with the lawn behind your back.
    const walkX0 = B.maxX + 2.2;       // -126.8  footpath against the block
    const bedX0  = B.maxX + 6.4;       // -122.6  retaining wall — hard against the paving
    const bedX1  = bedX0 + 21.0;       // -101.6  back of the bed (21 m deep)
    const bndX   = bedX1;              // -101.6  boundary wall on the far side
    const roadX0 = bedX1 + 0.9;        // -100.7
    const roadX1 = roadX0 + 7.0;       //  -93.7
    const lawnX1 = roadX1 + 16.0;      //  -77.7

    // THE BED MOVED FORWARD 14 m. It used to start 1 m from the block's north-east
    // corner, so the retaining wall stood in the near foreground the moment you walked
    // out of the entrance. In the 360 walk (t=26-34 s) the near ground is OPEN PAVED
    // PLAZA and the wall does not begin until you have walked well along the flank.
    // The bed keeps its 23 m length; it is translated, not shrunk.
    const gz0 = B.minZ + 15.0;         // 12
    const gz1 = B.maxZ;                // 35   (23 m of bed)
    // the side road, boundary wall and far lawn are NOT tied to the bed: they keep their
    // original extent so the road does not get shorter when the bed moves.
    const roadZ0 = B.minZ + 1.0;       // -2
    const roadZ1 = roadZ0 + 44.0;      // 42
    const wallH = 0.62;
    const wallT = 0.36;

    // --- the footpath: paving that runs right up to the garden wall -----------------
    slab(bedX0 - walkX0, gz1 - gz0,
         (walkX0 + bedX0) * 0.5, (gz0 + gz1) * 0.5, 0.02, mats.paverBrickRed);
    // --- the OPEN PLAZA in front of the bed: brick paving across the full depth the bed
    // used to occupy, running from the footpath out to the side road. This is the ground
    // the entrance walk-out actually stands on.
    slab(roadX0 - walkX0, gz0 - roadZ0,
         (walkX0 + roadX0) * 0.5, (roadZ0 + gz0) * 0.5, 0.021, mats.paverBrickRed);

    // --- the raised bed: soil body, patchy lawn top, low brick wall on the walk side --
    const bedW = bedX1 - bedX0;
    const soil = new THREE.Mesh(new THREE.BoxGeometry(bedW, wallH, gz1 - gz0), mats.flowerBedSoil);
    soil.position.set((bedX0 + bedX1) * 0.5, wallH * 0.5, (gz0 + gz1) * 0.5);
    soil.receiveShadow = true;
    group.add(soil);

    const lawnCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    if (lawnCanvas) lawnCanvas.width = lawnCanvas.height = 512;
    const lg = lawnCanvas?.getContext('2d');
    if (lg) { lg.fillStyle = '#4e672e'; lg.fillRect(0, 0, 512, 512); }
    const lr = (n: number) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
    for (let i = 0; lg && i < 2600; i++) {
      const x = lr(i * 1.7) * 512, y = lr(i * 2.3) * 512, dry = lr(i * 5.1);
      const g0 = 92 + lr(i * 3.1) * 70;
      const r0 = dry > 0.8 ? 96 + lr(i * 7.7) * 40 : g0 * 0.55;
      const b0 = 34 + lr(i * 9.7) * 30;
      lg.fillStyle = `rgba(${r0 | 0},${g0 | 0},${b0 | 0},${0.35 + lr(i * 11.3) * 0.45})`;
      lg.beginPath();
      lg.ellipse(x, y, 3 + lr(i * 13.1) * 9, 2 + lr(i * 17.3) * 6, lr(i * 19.7) * Math.PI, 0, Math.PI * 2);
      lg.fill();
    }
    const lawnTex = lawnCanvas ? new THREE.CanvasTexture(lawnCanvas) : null;
    if (lawnTex) {
      lawnTex.wrapS = lawnTex.wrapT = THREE.RepeatWrapping;
      lawnTex.repeat.set(5, 6);
      lawnTex.colorSpace = THREE.SRGBColorSpace;
      lawnTex.anisotropy = 4;
    }
    const lawnMat = lawnTex
      ? new THREE.MeshStandardMaterial({ map: lawnTex, roughness: 0.97, metalness: 0, emissive: 0x0d1a06, emissiveIntensity: 0.12 })
      : mats.grassLawn;
    const lawn = new THREE.Mesh(new THREE.PlaneGeometry(bedW, gz1 - gz0), lawnMat);
    lawn.rotation.x = -Math.PI * 0.5;
    lawn.position.set((bedX0 + bedX1) * 0.5, wallH + 0.012, (gz0 + gz1) * 0.5);
    lawn.receiveShadow = true;
    group.add(lawn);

    // retaining wall along the paving — the one you can sit on — with piers and a gap
    const wallRun = (x: number, z0: number, z1: number) => {
      const len = z1 - z0;
      if (len < 0.6) return;
      const m = new THREE.Mesh(new THREE.BoxGeometry(wallT, wallH, len), mats.redBrick);
      m.position.set(x, wallH * 0.5, (z0 + z1) * 0.5);
      m.castShadow = true; m.receiveShadow = true;
      group.add(m);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(wallT + 0.10, 0.07, len), mats.concrete);
      cap.position.set(x, wallH + 0.035, (z0 + z1) * 0.5);
      cap.receiveShadow = true;
      group.add(cap);
      const nPiers = Math.max(2, Math.round(len / 9));
      for (let k = 0; k <= nPiers; k++) {
        const z = z0 + (len * k) / nPiers;
        const pier = new THREE.Mesh(new THREE.BoxGeometry(wallT + 0.16, wallH + 0.18, 0.46), mats.redBrick);
        pier.position.set(x, (wallH + 0.18) * 0.5, z);
        pier.castShadow = true;
        group.add(pier);
      }
    };
    wallRun(bedX0, gz0, cz - 4.5);
    wallRun(bedX0, cz + 3.5, gz1);

    // brick returns across both ends of the bed
    const returnRun = (z: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(bedW, wallH - 0.06, wallT), mats.redBrick);
      m.position.set((bedX0 + bedX1) * 0.5, (wallH - 0.06) * 0.5, z);
      m.castShadow = true; m.receiveShadow = true;
      group.add(m);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(bedW + 0.08, 0.07, wallT + 0.1), mats.concrete);
      cap.position.set(m.position.x, wallH - 0.06 + 0.035, z);
      cap.receiveShadow = true;
      group.add(cap);
    };
    returnRun(gz0); returnRun(gz1);

    // --- the FAR side: boundary wall + hedge, screened trees, then the road ---------
    const bwall = new THREE.Mesh(new THREE.BoxGeometry(wallT, 1.05, gz1 - gz0), mats.redBrick);
    bwall.position.set(bndX, 0.525, (gz0 + gz1) * 0.5);   // follows the bed it screens
    bwall.castShadow = true; bwall.receiveShadow = true;
    group.add(bwall);
    const bcop = new THREE.Mesh(new THREE.BoxGeometry(wallT + 0.12, 0.09, gz1 - gz0), mats.concrete);
    bcop.position.set(bndX, 1.095, (gz0 + gz1) * 0.5);
    bcop.receiveShadow = true;
    group.add(bcop);

    slab(roadX1 - roadX0, roadZ1 - roadZ0,
         (roadX0 + roadX1) * 0.5, (roadZ0 + roadZ1) * 0.5, 0.015, mats.roadAsphalt);
    const edgeLine = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.012, roadZ1 - roadZ0), mats.roadPaintWhite);
    edgeLine.position.set(roadX0 + 0.55, 0.035, (roadZ0 + roadZ1) * 0.5);
    edgeLine.receiveShadow = true;
    group.add(edgeLine);

    const farLawn = new THREE.Mesh(
      new THREE.PlaneGeometry(lawnX1 - roadX1, roadZ1 - roadZ0), mats.grassLawn);
    farLawn.rotation.x = -Math.PI * 0.5;
    farLawn.position.set((roadX1 + lawnX1) * 0.5, 0.03, (roadZ0 + roadZ1) * 0.5);
    farLawn.receiveShadow = true;
    group.add(farLawn);

    // service lids in the footpath
    const lid = (x: number, z: number, w: number, mat: THREE.Material, y = 0.05) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.03, w), mat);
      m.position.set(x, y, z);
      m.receiveShadow = true;
      group.add(m);
    };
    lid(walkX0 + 2.1, cz + 1.0, 0.70, mats.concrete, 0.05);
    lid(walkX0 + 2.1, cz + 1.0, 0.52, mats.chromeMetal, 0.065);
    lid(walkX0 + 1.4, gz0 + 6.0, 0.62, mats.concrete);
    lid(walkX0 + 3.6, roadZ0 + 5.0, 0.70, mats.concrete, 0.05);
  }

  // NO BOUNDARY WALL HERE. A 2.2 m red-brick wall with a champagne coping used to be
  // drawn 20 m south of the block. The real campus boundary is a long way off across the
  // field (t=26–44 s), and drawing a second one beside the building was pure invention.


}
