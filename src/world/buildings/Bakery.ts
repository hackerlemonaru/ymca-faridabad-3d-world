import * as THREE from 'three';

/**
 * Bakes thousands of small boxes into a handful of merged meshes, one per material.
 *
 * The campus blocks are made of door-sized and window-sized pieces: sills, chhajjas, grille
 * bars, rail posts, coping stones. As individual meshes a single block is 700+ draw-call
 * candidates for the static batcher to chew through and the elevation is made of rectangles
 * because each extra piece "costs". Merged, the same 700 pieces are five meshes, each box is
 * 36 triangles, and a window can be built the way the footage actually shows it.
 */
export class Bakery {
  /* KEYED ON THE MATERIAL, and each entry keeps the geometry it came from.
   *
   * The bucket map used to be keyed on the BufferGeometry object. Every caller does
   * `unitBox(mat).clone().scale(w, h, d)`, so each of the ~3500 boxes in one building arrived
   * as a DIFFERENT geometry object: the map produced ~3500 buckets of a single box each, and
   * `build()` emitted ~3500 separate meshes — 3500 draw calls per building, twice over once
   * shadows are counted. That was the 10 fps.
   *
   * Keying on the material collapses the building to one merged mesh per material (a dozen),
   * while the per-box size is preserved because the size lives in each piece's own geometry.
   */
  private buckets = new Map<THREE.Material, Array<[THREE.BufferGeometry, THREE.Matrix4]>>();
  private m = new THREE.Matrix4();

  add(geo: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0) {
    const mat = geo.userData.material as THREE.Material | undefined;
    if (!mat) throw new Error('Bakery.add: geometry has no userData.material');
    this.m.makeRotationY(ry);
    this.m.setPosition(x, y, z);
    const list = this.buckets.get(mat);
    const entry: [THREE.BufferGeometry, THREE.Matrix4] = [geo, this.m.clone()];
    if (list) list.push(entry);
    else this.buckets.set(mat, [entry]);
  }

  /** Merge every bucket and hand back one mesh per material. */
  build(parent: THREE.Group, castShadow = true) {
    for (const [mat, items] of this.buckets) {
      const positions: number[] = [];
      const normals: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];
      const v = new THREE.Vector3();
      const n = new THREE.Vector3();
      const nm = new THREE.Matrix3();
      for (const [geo, xf] of items) {
        const base = positions.length / 3;
        const pos = geo.attributes.position;
        const nor = geo.attributes.normal;
        const uv = geo.attributes.uv;
        const idx = geo.index;
        nm.getNormalMatrix(xf);
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(xf);
          positions.push(v.x, v.y, v.z);
          n.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
          normals.push(n.x, n.y, n.z);
          uvs.push(uv.getX(i), uv.getY(i));
        }
        if (idx) {
          for (let i = 0; i < idx.count; i++) indices.push(base + idx.getX(i));
        } else {
          for (let i = 0; i < pos.count; i++) indices.push(base + i);
        }
        // the source geometry is a throwaway clone; release it
        geo.dispose();
      }
      const merged = new THREE.BufferGeometry();
      merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      merged.setIndex(indices);
      merged.computeBoundingSphere();
      merged.computeBoundingBox();
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      parent.add(mesh);
    }
    this.buckets.clear();
  }
}

/** One unit box per material, so the bakery can share geometry across every piece. */
const unitCache = new Map<THREE.Material, THREE.BoxGeometry>();
export function unitBox(mat: THREE.Material): THREE.BoxGeometry {
  const hit = unitCache.get(mat);
  if (hit) return hit;
  const g = new THREE.BoxGeometry(1, 1, 1);
  g.userData.material = mat;
  unitCache.set(mat, g);
  return g;
}

/**
 * Rewrite box UVs so one texture tile spans `tile` METRES, not one box face.
 *
 * Every piece is a BoxGeometry with 0..1 UVs and the pieces are 0.1 m and 32 m across;
 * mapping a canvas once per face stretched a 40 mm drip track over a whole elevation.
 */
export function worldUV(g: THREE.BufferGeometry, w: number, h: number, d: number, tile: number) {
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const su = Math.max(w, d) / tile;
  const sv = h / tile;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  uv.needsUpdate = true;
}
