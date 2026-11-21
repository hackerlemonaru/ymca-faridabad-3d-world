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
  private buckets = new Map<THREE.BufferGeometry, THREE.Matrix4[]>();
  private m = new THREE.Matrix4();

  add(geo: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0) {
    this.m.makeRotationY(ry);
    this.m.setPosition(x, y, z);
    const list = this.buckets.get(geo);
    if (list) list.push(this.m.clone());
    else this.buckets.set(geo, [this.m.clone()]);
  }

  /** Merge every bucket and hand back one mesh per distinct geometry. */
  build(parent: THREE.Group, castShadow = true) {
    for (const [geo, mats] of this.buckets) {
      const positions: number[] = [];
      const normals: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];
      const v = new THREE.Vector3();
      const n = new THREE.Vector3();
      const nm = new THREE.Matrix3();
      const pos = geo.attributes.position;
      const nor = geo.attributes.normal;
      const uv = geo.attributes.uv;
      const idx = geo.index;
      for (const mat of mats) {
        const base = positions.length / 3;
        nm.getNormalMatrix(mat);
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(mat);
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
      }
      const merged = new THREE.BufferGeometry();
      merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      merged.setIndex(indices);
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, geo.userData.material as THREE.Material);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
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
