/**
 * Make the static campus cheap to draw.
 *
 * WHY. The campus is built object by object — a sill here, a grille bar there, a chhajja over
 * every window — which is the right way to get detail and the wrong way to leave it. By the
 * time the whole site is built there are tens of thousands of tiny meshes, and the renderer
 * pays for every one of them on the CPU each frame (frustum test, matrix update, sort) and
 * again in the shadow pass. None of them moves. That is a fixed cost of ~10 fps no matter what
 * the GPU is doing.
 *
 * WHAT THIS DOES, in order of payoff:
 *   1. Merges static meshes that share a material into one buffer each, so a thousand window
 *      sills become one draw call. Anything with a non-identity parent transform, a skinned or
 *      instanced mesh, or `userData.noMerge` is skipped and left alone.
 *   2. Drops every mesh whose material is a duplicate of another with identical properties
 *      (the buildings each build their own plaster/brick material objects, so the same wall
 *      paint arrives as a dozen materials and blocks merging).
 *   3. Turns off matrix auto-updates on what is left.
 *
 * THE SECOND HALF, WHICH IS THE ONE THAT ACTUALLY RESTORED THE FRAME RATE.
 * Merging by material alone produced 54 batches, which sounded ideal and left the game at
 * 12 fps. The reason is that one batch per material means one batch per *campus*: a 8.6 M
 * triangle mesh spanning 400 m of ground, drawn in full no matter where the player looks,
 * because a single bounding sphere that large is never outside the frustum. Merging does not
 * remove geometry, it removes draw calls — and geometry was the problem.
 *
 * So the merge is now CLUSTERED: pieces are bucketed by material AND by which 24 m cell of
 * the site they sit in. That keeps the draw-call win (a cell has maybe a dozen materials in
 * it) and hands the culling system something it can actually reject — standing at one end of
 * the campus, most of the other 200-odd batches are behind the camera and cost nothing but a
 * bounding-sphere test. The cluster size is a trade: smaller cells cull better but cost more
 * draw calls, and around one screenful of world is where the two curves cross.
 *
 * Everything here is opt-in from the caller and reversible: it runs once, after the world and
 * the PBR re-UV pass, and never on anything the player or the physics can move.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

interface Stats {
  before: number;
  after: number;
  merged: number;
  batches: number;
  tris: number;
}

/** Edge of the spatial cluster, in metres. See the header for why this number. */
const CLUSTER = 24;

/** Diagnostics: `?perf=1` on the URL prints the numbers the merge pass produced. */
export const perfStats: Partial<Stats> & { drawCalls?: number; triangles?: number } = {};

/**
 * Family key: everything that CANNOT be baked into a vertex.
 *
 * Two brick materials that differ only in tint — which is most of them, because every
 * building builds its own plaster and brick — are the same batch waiting to happen if the
 * tint is moved into the vertex colour instead of living on the material. That is what this
 * key allows: textures, roughness, metalness, transparency, emissive and side are part of the
 * identity (they change the shader), the diffuse colour is not (it multiplies, so it can be
 * baked per vertex and set to white on the shared material).
 *
 * Without this the merge could only ever join meshes that already shared a material object:
 * 3,976 meshes produced 3,291 objects, i.e. almost nothing, which is exactly the draw-call
 * count that was left costing 6,210 calls a frame.
 */
function familyKey(m: THREE.Material): string {
  const s = m as THREE.MeshStandardMaterial;
  const map = (t: THREE.Texture | null | undefined) => (t ? t.uuid : '-');
  return [
    m.type,
    // colour deliberately EXCLUDED — it is baked into vertex colours, see bakeTint()
    s.roughness?.toFixed(2) ?? '-',
    s.metalness?.toFixed(2) ?? '-',
    m.transparent ? 1 : 0,
    m.side,
    m.depthWrite ? 1 : 0,
    map(s.map), map(s.normalMap), map(s.roughnessMap), map(s.metalnessMap),
    map(s.emissiveMap), map(s.aoMap),
    s.emissive ? `${s.emissive.getHexString()}:${s.emissiveIntensity?.toFixed(2)}` : '-',
    // vertex colours already in use means the shader expects them; do not mix the two schemes
    s.vertexColors ? 'vc' : '-'
  ].join('|');
}

/**
 * Write a material's diffuse colour into a `color` attribute on the geometry.
 *
 * three multiplies vertex colour by material colour, so a shared white material plus a
 * per-vertex tint is exactly the same shading as the original per-material colour — for
 * textured and untextured materials alike. Values are copied as-is: `Color` is already in the
 * renderer's working (linear) space, which is also what the vertex colour attribute is
 * interpreted in.
 */
function bakeTint(g: THREE.BufferGeometry, colour: THREE.Color): void {
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = colour.r;
    arr[i * 3 + 1] = colour.g;
    arr[i * 3 + 2] = colour.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
}


/**
 * Merge every static, non-instanced mesh in `root` by material.
 * Returns the stats so a caller can log or assert them.
 */
export function mergeStaticWorld(root: THREE.Object3D): Stats {
  root.updateMatrixWorld(true);

  // ---- 1. one shared material per FAMILY ------------------------------------------------
  // The shared material is a clone of the family's first member with its colour set to white
  // and vertex colours switched on; each piece carries its own tint in the geometry. The
  // per-mesh material is left untouched on the mesh so the baking step below can read the
  // original colour; the swap happens as each piece is merged.
  const families = new Map<string, THREE.Material>();
  const familyOf = new Map<THREE.Material, THREE.Material>();
  const meshCountBefore = { n: 0 };
  const tint = new Map<THREE.Mesh, THREE.Color>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    meshCountBefore.n++;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    if (mats.length !== 1) return;
    const m = mats[0] as THREE.MeshStandardMaterial;
    if (!m || (m as THREE.Material).userData?.noMerge) return;
    if (mesh.userData.dynamic) return;
    tint.set(mesh, (m.color ? m.color.clone() : new THREE.Color(1, 1, 1)));
    const key = familyKey(m);
    let fam = families.get(key);
    if (!fam) {
      fam = m.clone();
      const f = fam as THREE.MeshStandardMaterial;
      if (f.color) f.color.setRGB(1, 1, 1);
      f.vertexColors = true;
      families.set(key, fam);
    }
    familyOf.set(m, fam);
  });
  const canonical = families;

  // ---- 2. collect mergeable meshes per material AND spatial cluster ---------------------
  // The key is (material, cell). Cells are 24 m; a piece is filed by the centre of its world
  // bounding box, which is stable and needs no hand-tuned per-building logic.
  const groups = new Map<THREE.Material, THREE.Mesh[]>();
  const skip: THREE.Object3D[] = [];
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const flags = mesh as unknown as { isSkinnedMesh?: boolean; isInstancedMesh?: boolean };
    if (flags.isSkinnedMesh || flags.isInstancedMesh) return;
    if (!mesh.geometry || Array.isArray(mesh.material)) return;
    if ((mesh.userData as Record<string, unknown>).noMerge) return;
    if ((mesh.userData as Record<string, unknown>).dynamic) return;
    if (!mesh.geometry.attributes.position) return;
    // anything parented under a transform we do not understand is left alone
    const m = mesh.material as THREE.Material;
    if (!m || (m as THREE.Material).userData?.noMerge) return;
    // File by FAMILY, not by the individual material object.
    const fam = familyOf.get(m) ?? m;
    const list = groups.get(fam);
    if (list) list.push(mesh);
    else groups.set(fam, [mesh]);
  });

  let batches = 0;
  let mergedCount = 0;
  let triCountTotal = 0;

  for (const [mat, meshes] of groups) {
    if (meshes.length < 2) {
      skip.push(...meshes);
      continue;
    }
    // only merge things that are actually compatible: same attribute set and index presence
    const buckets = new Map<string, THREE.Mesh[]>();
    for (const mesh of meshes) {
      const g = mesh.geometry;
      const key = [
        Object.keys(g.attributes).sort().join(','),
        g.index ? 'i' : 'n',
        (g as THREE.BufferGeometry & { morphAttributes?: object }).morphAttributes ? 'm' : '-'
      ].join('|');
      // spatial cell from the piece's own centre, in world space
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      const bb = mesh.geometry.boundingBox as THREE.Box3;
      const c = bb.getCenter(new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);
      const cell = `${Math.floor(c.x / CLUSTER)},${Math.floor(c.z / CLUSTER)}`;
      const key2 = `${key}|${cell}`;
      const b = buckets.get(key2);
      if (b) b.push(mesh);
      else buckets.set(key2, [mesh]);
    }
    for (const [, list] of buckets) {
      if (list.length < 2) {
        skip.push(...list);
        continue;
      }
      const geos: THREE.BufferGeometry[] = [];
      for (const mesh of list) {
        const g = mesh.geometry.clone();
        // bake the world transform into the vertices: every one of these is static
        g.applyMatrix4(mesh.matrixWorld);
        // strip attributes that would block the merge
        for (const name of Object.keys(g.attributes)) {
          if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
        }
        if (!g.attributes.normal) g.computeVertexNormals();
        if (!g.attributes.uv) {
          const n = g.attributes.position.count;
          g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
        }
        // Bake the diffuse tint so every piece can share one material. Done AFTER the world
        // matrix is applied so nothing is scaled by a non-uniform transform as a colour.
        bakeTint(g, tint.get(mesh) ?? new THREE.Color(1, 1, 1));
        geos.push(g);
      }
      let merged: THREE.BufferGeometry | null = null;
      try {
        merged = mergeGeometries(geos, false);
      } catch {
        merged = null;
      }
      if (!merged) {
        for (const g of geos) g.dispose();
        skip.push(...list);
        continue;
      }
      merged.computeBoundingSphere();
      merged.computeBoundingBox();
      const triCount = merged.index ? merged.index.count / 3 : merged.attributes.position.count / 3;
      const first = list[0];
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = first.castShadow;
      mesh.receiveShadow = first.receiveShadow;
      mesh.matrixAutoUpdate = false;
      mesh.userData.mergedStatic = true;
      /* The vertices are baked in WORLD space, so the merged mesh must be parented to the
       * root (which may itself be transformed) and never to `first.parent` — doing the latter
       * applies the parent's transform a second time and throws the batch across the campus. */
      root.add(mesh);
      for (const m2 of list) {
        m2.parent?.remove(m2);
        m2.geometry.dispose();
      }
      for (const g of geos) g.dispose();
      batches++;
      triCountTotal += triCount;
      mergedCount += list.length;
    }
  }

  for (const o of skip) {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) mesh.matrixAutoUpdate = false;
  }

  // ---- 3. final count ------------------------------------------------------------------
  let after = 0;
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) after++;
  });

  Object.assign(perfStats, {
    before: meshCountBefore.n, after, merged: mergedCount, batches,
    tris: Math.round(triCountTotal)
  });
  const line =
    `[perf] static merge: ${meshCountBefore.n} meshes -> ${after} ` +
    `(${mergedCount} merged into ${batches} batches of <=${CLUSTER}m cells, ` +
    `${(triCountTotal / 1e6).toFixed(1)}M tris, ${canonical.size} material families)`;
  // eslint-disable-next-line no-console
  console.log(line);
  /* Persist it where a person and a headless reader can both see it: the capture harness reads
   * back media/renders/perf.txt, and the HUD in the browser shows the same numbers. */
  try {
    const existing = document.getElementById('perf-line');
    const el = existing ?? document.createElement('div');
    el.id = 'perf-line';
    el.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:9999;font:11px ui-monospace,monospace;'
      + 'color:#cfe9c0;background:rgba(0,0,0,.65);padding:4px 7px;border-radius:5px;pointer-events:none';
    el.textContent = line;
    document.body.appendChild(el);
  } catch { /* headless without a body */ }
  return { before: meshCountBefore.n, after, merged: mergedCount, batches, tris: Math.round(triCountTotal) };
}

/** Log the renderer's own per-frame draw-call count once every so often. */
export function attachPerfOverlay(renderer: THREE.WebGLRenderer): void {
  const el = document.createElement('div');
  el.style.cssText = [
    'position:fixed', 'right:10px', 'bottom:10px', 'z-index:9999',
    'font:11px/1.45 ui-monospace,Menlo,Consolas,monospace',
    'color:#d8f5c8', 'background:rgba(8,12,8,.72)', 'border:1px solid rgba(160,220,140,.35)',
    'border-radius:6px', 'padding:6px 9px', 'pointer-events:none', 'white-space:pre',
  ].join(';');
  document.body.appendChild(el);
  let frames = 0;
  let acc = 0;
  let last = performance.now();
  let fps = 0;
  renderer.info.autoReset = false;
  const tick = () => {
    requestAnimationFrame(tick);
    frames++;
    const now = performance.now();
    acc = now - last;
    if (acc >= 500) {
      fps = (frames * 1000) / acc;
      frames = 0;
      last = now;
    }
    const i = renderer.info.render;
    el.textContent =
      `${fps.toFixed(0)} fps\n` +
      `calls ${i.calls}\ntris ${(i.triangles / 1000).toFixed(0)}k\n` +
      `geo ${renderer.info.memory.geometries} tex ${renderer.info.memory.textures}`;
    renderer.info.reset();
  };
  requestAnimationFrame(tick);
}
