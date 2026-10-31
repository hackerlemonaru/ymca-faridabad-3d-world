/**
 * Headless structural check for the B12 module.
 *
 * This sandbox cannot draw (no GPU: SwiftShader is killed on this scene), so the render
 * cannot be inspected here. What CAN be checked is the geometry the builder emits, and
 * that is where the last complaints came from — a plate where a window frame should be,
 * a stair that did not reach the roof, furniture standing in the forecourt. This walks
 * the built graph and asserts the things that were wrong.
 *
 * Run: npm run check:b12
 */
import * as THREE from 'three';
import { buildShriKrishnaBhawan } from '../src/world/buildings/ShriKrishnaBhawan';
import { insideRoad } from '../src/world/campusPlanting';

const fakeMat = new THREE.MeshBasicMaterial();
const mats: any = new Proxy(
  { makeSignBoardMaterial: () => fakeMat, groundDecals: null },
  {
    get(t, k) {
      if (k in (t as object)) return (t as any)[k];
      return fakeMat;
    }
  }
);

const slabs: number[][] = [];
const walls: number[][] = [];
const physics: any = {
  addFlatSlab: (a: number, b: number, c: number, d: number, e: number) => slabs.push([a, b, c, d, e]),
  addWallBox: (...n: number[]) => walls.push(n),
  addRamp: () => undefined
};

const root = new THREE.Group();
buildShriKrishnaBhawan({ root, mats, physics });

const meshes: THREE.Mesh[] = [];
root.traverse((o) => {
  if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh);
});

const fails: string[] = [];
const note = (m: string) => console.log('  ' + m);

// ---- 1. nothing NaN -------------------------------------------------------
let nan = 0;
for (const m of meshes) {
  const p = m.position;
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z)) nan++;
}
if (nan) fails.push(`${nan} mesh(es) with non-finite position`);

// ---- 2. overall extents stay inside the plot we claim --------------------
const bbox = new THREE.Box3().setFromObject(root);
const B = { minX: -149, maxX: -131, minZ: -9, maxZ: 23 };
note(
  `extent  x ${bbox.min.x.toFixed(1)}..${bbox.max.x.toFixed(1)}  ` +
    `z ${bbox.min.z.toFixed(1)}..${bbox.max.z.toFixed(1)}  y ${bbox.min.y.toFixed(1)}..${bbox.max.y.toFixed(1)}`
);
if (bbox.max.y < 21.5) fails.push('roof line below the six-storey height');
if (bbox.max.y > 30) fails.push('something pokes more than 8 m above the parapet');

// ---- 3. the stair tower must actually reach the roof ---------------------
const towerMeshes = meshes.filter(
  (m) => m.position.z < B.minZ && m.position.z > B.minZ - 7 && m.position.x > B.maxX - 7
);
const towerTop = Math.max(...towerMeshes.map((m) => m.position.y));
note(`stair tower: ${towerMeshes.length} elements, highest at y = ${towerTop.toFixed(2)} (roof 21.90)`);
if (!Number.isFinite(towerTop) || towerTop < 21.4) fails.push('stair tower does not reach the roof');

// ---- 4. both arc ramps present -------------------------------------------
const forecourt = meshes.filter((m) => m.position.x > B.maxX && m.position.z > B.minZ - 4 && m.position.z < B.maxZ + 4);
const northSide = forecourt.filter((m) => m.position.z < 7).length;
const southSide = forecourt.filter((m) => m.position.z > 7).length;
note(`forecourt elements east of facade: ${northSide} on the north arc / ${southSide} on the south arc`);
if (!northSide || !southSide) fails.push('an arc ramp is missing on one side');

// ---- 5. NO SEATING in the forecourt --------------------------------------
const seating = forecourt.filter(
  (m) =>
    m.position.x > B.maxX + 2 &&
    m.position.x < B.maxX + 10 &&
    m.position.z > 1 &&
    m.position.z < 13 &&
    m.position.y > 0.1 &&
    m.position.y < 1.3 &&
    m.geometry.type === 'BoxGeometry' &&
    (m.geometry as THREE.BoxGeometry).parameters.height < 1.0 &&
    // A bench is shallow and short. These bounds also exclude the entrance treads
    // (9 m wide) and the arc-ramp decks (1.75 m deep), which are not seating.
    (m.geometry as THREE.BoxGeometry).parameters.depth < 1.2 &&
    (m.geometry as THREE.BoxGeometry).parameters.width < 2.2
);
note(`small standing objects on the forecourt: ${seating.length}`);
for (const m of seating) {
  const g = (m.geometry as THREE.BoxGeometry).parameters;
  note(`   at (${m.position.x.toFixed(1)}, ${m.position.y.toFixed(2)}, ${m.position.z.toFixed(1)}) size ${g.width.toFixed(2)}x${g.height.toFixed(2)}x${g.depth.toFixed(2)}`);
}
if (seating.length) fails.push(`${seating.length} small object(s) still stand on the forecourt`);

// ---- 6. window frames must not be solid plates ---------------------------
const plates = meshes.filter((m) => {
  if (m.geometry.type !== 'BoxGeometry') return false;
  const { width, height, depth } = (m.geometry as THREE.BoxGeometry).parameters;
  // The notice alcove on the ground floor IS a solid board (a framed notice panel
  // between the two doors), so it is the one legitimate plate at this face.
  const isNoticeBoard =
    Math.abs(m.position.x - (B.maxX + 0.02)) < 0.2 &&
    Math.abs(m.position.z - 7.0) < 0.2 &&
    Math.abs(m.position.y - 2.3) < 0.2;
  if (isNoticeBoard) return false;
  return (
    m.position.x > B.maxX - 0.6 &&
    m.position.x < B.maxX + 0.6 &&
    depth > 1.6 &&
    height > 1.4 &&
    // > 0.12 excludes the glazing pane (0.06) and its dark backing (0.02), which are
    // meant to be there; only a frame drawn as one solid box lands in this band.
    width > 0.12 &&
    width < 0.35
  );
});
note(`solid plates at the east facade (frames are 4 members, so this should be 0): ${plates.length}`);
for (const m of plates.slice(0, 6)) {
  const g = (m.geometry as THREE.BoxGeometry).parameters;
  note(`   at y ${m.position.y.toFixed(1)} z ${m.position.z.toFixed(1)} size ${g.width.toFixed(2)}x${g.height.toFixed(2)}x${g.depth.toFixed(2)}`);
}
if (plates.length) fails.push(`${plates.length} solid window plate(s) at the east facade — frames must be open`);

// ---- 7. nothing of B12 may stand on a carriageway ------------------------
// This is the check that would have caught the tree and the boundary wall standing in
// the avenue. The margin is small: a coping may touch the kerb line, but no part of
// the module may sit on the tarmac.
const onRoad = meshes.filter((m) => insideRoad(m.position.x, m.position.z, -0.2));
note(`meshes standing on a carriageway: ${onRoad.length}`);
for (const m of onRoad.slice(0, 5)) {
  note(`   at (${m.position.x.toFixed(1)}, ${m.position.z.toFixed(1)}) y ${m.position.y.toFixed(2)}`);
}
if (onRoad.length) fails.push(`${onRoad.length} mesh(es) of B12 stand on a road`);

// ---- summary -------------------------------------------------------------
console.log(`\nmeshes: ${meshes.length}   slabs: ${slabs.length}   wall boxes: ${walls.length}`);
if (fails.length) {
  console.log('\nB12 CHECK FAILED');
  for (const f of fails) console.log('  x ' + f);
  process.exit(1);
}
console.log('\nB12 CHECK PASSED');
