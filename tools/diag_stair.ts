/** Prints the stair members at the lowest two half-storeys, so their fit can be checked
 *  without a render. Run: npx rolldown tools/diag_stair.ts --format cjs --file .diag.cjs --platform node --log-level silent && node .diag.cjs */
import * as THREE from 'three';
import { buildShriKrishnaBhawan } from '../src/world/buildings/ShriKrishnaBhawan';

const fakeMat = new THREE.MeshBasicMaterial();
const mats: any = new Proxy({ makeSignBoardMaterial: () => fakeMat }, {
  get(t, k) { if (k in (t as object)) return (t as any)[k]; return fakeMat; }
});
const physics: any = { addFlatSlab() {}, addWallBox() {}, addRamp() {} };
const root = new THREE.Group();
buildShriKrishnaBhawan({ root, mats, physics });
root.updateMatrixWorld(true);

const rows: string[] = [];
root.traverse((o) => {
  const m = o as THREE.Mesh;
  if (!m.isMesh) return;
  const b = new THREE.Box3().setFromObject(m);
  if (b.max.x > -149.0) return;                 // only the stair, west of the wall
  if (b.min.y > 4.6 || b.max.y < 0.9) return;   // ground + first two half-flights
  const g: any = (m.geometry as any).parameters ?? {};
  rows.push(
    `y ${b.min.y.toFixed(2)}..${b.max.y.toFixed(2)}  z ${b.min.z.toFixed(2)}..${b.max.z.toFixed(2)}` +
    `  x ${b.min.x.toFixed(2)}..${b.max.x.toFixed(2)}` +
    `  rotX ${(m.rotation.x * 180 / Math.PI).toFixed(1)}  ${g.width?.toFixed(2)}x${g.height?.toFixed(2)}x${g.depth?.toFixed(2)}`
  );
});
rows.sort();
console.log(rows.join('\n'));
