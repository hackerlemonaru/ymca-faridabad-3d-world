import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Edge of the spatial cluster, in metres.
 *
 * Merging by material alone gives ~1 draw call per material, which is the textbook answer and
 * was exactly wrong here: the campus has a handful of materials, so the result was a few
 * gigantic meshes spanning the whole site — one of them carrying 8.7 M triangles and drawn in
 * full from anywhere on the map, because a bounding sphere that big is never culled. Merging
 * removes draw calls; it does not remove geometry, and geometry was the cost.
 *
 * Filing every piece into a 24 m cell as well keeps most of the draw-call win and makes the
 * batches small enough for the frustum test to reject most of them every frame. Around one
 * screenful of world is where the two costs cross.
 */
const CLUSTER = 24;

export interface OptimizeResult {
  before: number;
  after: number;
  batches: number;
  mergedMeshes: number;
  skipped: number;
}

interface Bucket {
  material: THREE.Material;
  geometries: THREE.BufferGeometry[];
  castShadow: boolean;
  receiveShadow: boolean;
}

/**
 * Geometry attributes that must survive static batching.
 *
 * `uv1` is the second UV set (three r152+; historically `uv2`). Lightmaps and
 * baked AO read it via `texture.channel = 1`, so it cannot be discarded.
 */
const KEEP_ATTRIBUTES = ['position', 'normal', 'uv', 'uv1'];

/** Second-UV channels consumed by a material, if any. */
function materialUsesUv1(mat: THREE.Material): boolean {
  const m = mat as THREE.MeshStandardMaterial;
  return [m.lightMap, m.aoMap].some((t) => !!t && (t.channel ?? 0) === 1);
}

/**
 * Static-batch optimiser.
 *
 * The campus is authored as tens of thousands of individual `Mesh` objects (one per
 * window mullion, brick band, kerb stone, chair leg…). Geometry is cheap (~350k tris)
 * but each mesh costs a draw call, and 16k draw calls is what makes the preview
 * stutter.
 *
 * Every mesh here is immovable, so we bake its world transform into its geometry and
 * merge all meshes that share a material into a single buffer. That collapses the
 * scene to roughly one draw call per material.
 *
 * Meshes that must stay live are skipped:
 *  - anything the destruction system has registered (`userData.destructibleId`)
 *  - anything explicitly flagged `userData.noMerge` (animated props such as fans)
 *  - InstancedMeshes (already batched)
 *  - meshes with multi-material arrays
 */
export function optimizeStaticScene(root: THREE.Object3D): OptimizeResult {
  root.updateMatrixWorld(true);

  const buckets = new Map<string, Bucket>();
  const toRemove: THREE.Object3D[] = [];
  let considered = 0;
  let skipped = 0;

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh && !(obj as THREE.InstancedMesh).isInstancedMesh) return;
    if ((obj as THREE.InstancedMesh).isInstancedMesh) {
      skipped++;
      return;
    }
    considered++;

    if (mesh.userData.destructibleId !== undefined || mesh.userData.noMerge === true) {
      skipped++;
      return;
    }
    if (Array.isArray(mesh.material)) {
      skipped++;
      return;
    }
    const geo = mesh.geometry as THREE.BufferGeometry;
    if (!geo || !geo.attributes.position) {
      skipped++;
      return;
    }
    // Mergeable materials only — transparent/sorted surfaces keep their own pass.
    const mat = mesh.material as THREE.Material;
    if (!mat) {
      skipped++;
      return;
    }

    // Spatial cell from the piece's own centre in world space, so two identical materials
    // 200 m apart do not end up in the same uncullable mesh.
    if (!geo.boundingBox) geo.computeBoundingBox();
    const centre = (geo.boundingBox as THREE.Box3).getCenter(new THREE.Vector3())
      .applyMatrix4(mesh.matrixWorld);
    const cell = `${Math.floor(centre.x / CLUSTER)},${Math.floor(centre.z / CLUSTER)}`;
    const key = `${mat.uuid}|${cell}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        material: mat,
        geometries: [],
        castShadow: false,
        receiveShadow: false
      };
      buckets.set(key, bucket);
    }
    bucket.castShadow = bucket.castShadow || mesh.castShadow;
    bucket.receiveShadow = bucket.receiveShadow || mesh.receiveShadow;

    const clone = geo.clone();
    // Bake the world transform so the merged buffer is in world space.
    clone.applyMatrix4(mesh.matrixWorld);
    // Strip anything mergeGeometries would choke on.
    //
    // `uv1` MUST survive. It is three.js's SECOND uv channel (renamed from `uv2`
    // in r152) and it is the only channel `lightMap` / `aoMap` can read when
    // `texture.channel = 1`. Baked GI ships as a lightmap atlas on that channel,
    // so stripping it here would leave every baked building with no light on it
    // and the failure would be a silent black-lighting bug, not a crash.
    for (const name of Object.keys(clone.attributes)) {
      if (!KEEP_ATTRIBUTES.includes(name)) clone.deleteAttribute(name);
    }
    if (!clone.attributes.normal) clone.computeVertexNormals();
    if (!clone.attributes.uv) {
      const count = clone.attributes.position.count;
      clone.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    clone.morphAttributes = {};

    bucket.geometries.push(clone);
    toRemove.push(mesh);
  });

  const batchRoot = new THREE.Group();
  batchRoot.name = 'StaticBatches';
  let batches = 0;
  let mergedMeshes = 0;

  for (const bucket of buckets.values()) {
    if (bucket.geometries.length === 0) continue;

    if (bucket.geometries.length === 1) {
      const single = new THREE.Mesh(bucket.geometries[0], bucket.material);
      single.castShadow = bucket.castShadow;
      single.receiveShadow = bucket.receiveShadow;
      single.frustumCulled = true;
      batchRoot.add(single);
      batches++;
      mergedMeshes++;
      continue;
    }

    // `mergeGeometries` requires an identical attribute set across the bucket, so if
    // the material reads the second UV channel, every geometry needs one before we
    // merge. Geometry that never got a lightmap UV is filled with zeros and will
    // sample a single texel — visible as flat lighting, never as a crash.
    const needsUv1 = materialUsesUv1(bucket.material) || bucket.geometries.some((g) => !!g.attributes.uv1);
    if (needsUv1) {
      for (const g of bucket.geometries) {
        if (g.attributes.uv1) continue;
        g.setAttribute('uv1', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      }
    } else {
      for (const g of bucket.geometries) if (g.attributes.uv1) g.deleteAttribute('uv1');
    }

    let merged: THREE.BufferGeometry | null = null;
    try {
      merged = mergeGeometries(bucket.geometries, false);
    } catch {
      merged = null;
    }
    if (!merged) {
      // Material couldn't be merged (mixed index/attribute layouts) — keep as-is.
      for (const g of bucket.geometries) {
        const m = new THREE.Mesh(g, bucket.material);
        m.castShadow = bucket.castShadow;
        m.receiveShadow = bucket.receiveShadow;
        batchRoot.add(m);
        batches++;
        mergedMeshes++;
      }
      continue;
    }

    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, bucket.material);
    mesh.castShadow = bucket.castShadow;
    mesh.receiveShadow = bucket.receiveShadow;
    mesh.frustumCulled = true;
    batchRoot.add(mesh);
    batches++;
    mergedMeshes += bucket.geometries.length;

    for (const g of bucket.geometries) g.dispose();
  }

  for (const obj of toRemove) obj.removeFromParent();
  root.add(batchRoot);

  // Drop now-empty groups so traversal stays cheap.
  const empty: THREE.Object3D[] = [];
  root.traverse((o) => {
    if (o !== root && o.type === 'Group' && o.children.length === 0) empty.push(o);
  });
  for (const o of empty) o.removeFromParent();

  return {
    before: considered,
    after: batches,
    batches,
    mergedMeshes,
    skipped
  };
}
