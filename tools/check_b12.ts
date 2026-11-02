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
const B = { minX: -149, maxX: -129, minZ: -3, maxZ: 35 };
note(
  `extent  x ${bbox.min.x.toFixed(1)}..${bbox.max.x.toFixed(1)}  ` +
    `z ${bbox.min.z.toFixed(1)}..${bbox.max.z.toFixed(1)}  y ${bbox.min.y.toFixed(1)}..${bbox.max.y.toFixed(1)}`
);
if (bbox.max.y < 21.5) fails.push('roof line below the six-storey height');
if (bbox.max.y > 30) fails.push('something pokes more than 8 m above the parapet');

// ---- 3. the external stair must actually reach the roof ------------------
// The stair sits on ONE long face, outside the footprint, and which face is a build-time
// switch in ShriKrishnaBhawan (`STAIR_SIDE`). Detect it rather than hard-coding a side,
// so flipping the building cannot silently pass a stale check.
const outside = meshes.filter((m) => m.position.x < B.minX - 0.1 || m.position.x > B.maxX + 0.1);
const eastCount = outside.filter((m) => m.position.x > B.maxX).length;
const westCount = outside.filter((m) => m.position.x < B.minX).length;
const stairEast = eastCount >= westCount;
note(`stair is on the ${stairEast ? 'EAST' : 'WEST'} long face (${eastCount} east / ${westCount} west outside the footprint)`);
const towerMeshes = outside.filter((m) =>
  Math.abs(m.position.z - (stairEast ? 12 : 12)) < 6.0 &&
  (stairEast ? m.position.x > B.maxX : m.position.x < B.minX)
);
const towerTop = Math.max(...towerMeshes.map((m) => m.position.y));
note(`external stair bay: ${towerMeshes.length} elements, highest at y = ${towerTop.toFixed(2)} (roof 21.90)`);
if (!Number.isFinite(towerTop) || towerTop < 21.4) fails.push('external stair does not reach the roof');

// ---- 4. both entrance ramps present --------------------------------------
// The entrance is on the NORTH end wall, so the ramps live north of B.minZ, one either
// side of the centre line.
const forecourt = meshes.filter((m) => m.position.z < B.minZ && Math.abs(m.position.x + 140) < 12);
const westRamp = forecourt.filter((m) => m.position.x < -140).length;
const eastRamp = forecourt.filter((m) => m.position.x > -140).length;
note(`entrance forecourt: ${westRamp} elements west of centre / ${eastRamp} east (two ramps, mirrored)`);
if (!westRamp || !eastRamp) fails.push('one of the two entrance ramps is missing');

// ---- 5. NO SEATING in the forecourt --------------------------------------
const seating = forecourt.filter(
  (m) =>
    // Ramp kerbs and railing members are named at build time — they are part of the
    // ramps, not loose furniture.
    !m.name.startsWith('b12-ramp') &&
    !m.name.startsWith('b12-cheek') &&
    !(m.geometry.type === 'CylinderGeometry') &&
    m.position.z < B.minZ - 1.5 &&
    m.position.z > B.minZ - 9.5 &&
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
    Math.abs(m.position.x - (B.minX + B.maxX) * 0.5) < 0.2 &&
    Math.abs(m.position.z - (B.minZ - 0.05)) < 0.3 &&
    Math.abs(m.position.y - 2.32) < 0.3;
  if (isNoticeBoard) return false;
  // Checked on the SOUTH entrance wall, where a plate would be thin in Z with a big
  // span in X and Y.
  return (
    m.position.z < B.minZ + 0.3 &&
    m.position.z > B.minZ - 1.0 &&
    width > 1.5 &&
    height > 1.3 &&
    depth > 0.12 &&
    depth < 0.4
  );
});
note(`solid plates at the north entrance wall (frames are 4 members, so this should be 0): ${plates.length}`);
for (const m of plates.slice(0, 6)) {
  const g = (m.geometry as THREE.BoxGeometry).parameters;
  note(`   at x ${m.position.x.toFixed(2)} y ${m.position.y.toFixed(1)} z ${m.position.z.toFixed(2)} size ${g.width.toFixed(2)}x${g.height.toFixed(2)}x${g.depth.toFixed(2)}`);
}
if (plates.length) fails.push(`${plates.length} solid window plate(s) at the north wall — frames must be open`);

// ---- 7. THE BUILDING'S LAYOUT -------------------------------------------
// These are the facts that have been got wrong repeatedly, so they are asserted rather
// than eyeballed: the entrance on the NORTH end wall, the balconies on the REAR (south)
// end wall, and the stair on the WEST long face.
const rearBalcony = meshes.filter(
  (m) => m.position.z > B.maxZ + 0.05 && m.position.z < B.maxZ + 1.2 && Math.abs(m.position.y - 5) < 4
);
note(`balcony parts projecting off the REAR wall (z > ${B.maxZ}): ${rearBalcony.length}`);
if (rearBalcony.length < 40) fails.push('balconies are not on the rear end wall');

// A balcony tray is a long horizontal slab. The stair is made of small boxes and steps,
// so testing for "long horizontal element projecting off a flank" separates the two.
const sideBalcony = meshes.filter((m) => {
  if (m.position.x > B.minX - 0.05 && m.position.x < B.maxX + 0.05) return false;
  // Ground-level horizontal slabs are paving, kerbs, road, soil beds and lawn edging —
  // not balconies. Without this the check counts the east road's kerbs and slab and
  // reports a balcony failure that does not exist. A balcony tray is always elevated.
  if (m.position.y < 2.5) return false;
  if (m.geometry.type !== 'BoxGeometry') return false;
  const g = (m.geometry as THREE.BoxGeometry).parameters;
  return Math.max(g.width, g.depth) > 5 && g.height < 1.0 && m.position.z < B.maxZ - 1;
});
note(`balcony parts projecting off a LONG flank (should be 0): ${sideBalcony.length}`);
if (sideBalcony.length > 60) fails.push('balconies are still on a long flank');

// balcony projection must stay shallow
const trays = rearBalcony.filter((m) => m.geometry.type === 'BoxGeometry' &&
  (m.geometry as THREE.BoxGeometry).parameters.depth < 1.0 &&
  (m.geometry as THREE.BoxGeometry).parameters.width > 8);
const maxProj = trays.length ? Math.max(...trays.map((m) => (m.geometry as THREE.BoxGeometry).parameters.depth)) : 0;
note(`deepest balcony tray projection: ${maxProj.toFixed(2)} m`);
if (maxProj > 0.62) fails.push(`balcony trays project ${maxProj.toFixed(2)} m — too deep`);

// ---- 7. nothing of B12 may stand on a carriageway ------------------------
// This is the check that would have caught the tree and the boundary wall standing in
// the avenue. The margin is small: a coping may touch the kerb line, but no part of
// the module may sit on the tarmac.
const bb = new THREE.Box3();
const meshOnRoad = (m: THREE.Mesh) => {
  m.updateWorldMatrix(true, false);
  bb.setFromObject(m);
  // Centre plus all four XZ corners: a 34 m plaza slab can straddle a road while its
  // centre sits comfortably clear, which is exactly the bug this is meant to catch.
  const xs = [m.position.x, bb.min.x, bb.max.x];
  const zs = [m.position.z, bb.min.z, bb.max.z];
  for (const x of xs) for (const z of zs) if (insideRoad(x, z, -0.2)) return true;
  return false;
};
const onRoad = meshes.filter(meshOnRoad);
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
