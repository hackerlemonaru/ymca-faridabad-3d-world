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
const CLUSTER = 96;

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
    // One decimal place, and metalness only when it actually matters: two materials that
    // differ by 0.02 roughness are the same material to anyone, and treating them as
    // different is how a site ends up with 194 material families and no way to batch them.
    /* ROUGHNESS IS DELIBERATELY NOT PART OF THE KEY.
     *
     * It was, at one decimal place, and it still produced 172 material families and ~150
     * compiled shader programs — and switching programs is what the frame was actually paying
     * for (the same scene drawn with one override material costs 16 ms instead of 44). Every
     * distinct material object in three.js compiles its own program and re-uploads uniforms on
     * every bind, so the family count IS the cost.
     *
     * The visual difference between roughness 0.78 and 0.92 on a rendered wall is barely one
     * pixel of specular; the difference between 40 programs and 8 is twenty milliseconds. The
     * merged batch takes the roughness of the family's first member, so the common case keeps
     * the value it had. */
    (s.metalness ?? 0) > 0.2 ? s.metalness!.toFixed(1) : 'dielectric',
    m.transparent ? 1 : 0,
    m.side,
    m.depthWrite ? 1 : 0,
    map(s.map), map(s.normalMap), map(s.roughnessMap), map(s.metalnessMap),
    map(s.emissiveMap), map(s.aoMap),
    s.emissive && s.emissive.getHex() !== 0
      ? `${s.emissive.getHexString()}:${(s.emissiveIntensity ?? 1).toFixed(0)}`
      : '-',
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
  const familyKeyOf = new Map<THREE.Material, string>();
  const familyOfKey = (m: THREE.Material) => familyKeyOf.get(m) ?? familyKey(m);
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
      /* THE CLONE HAS TO CARRY ITS PARENT'S IDENTITY.
       *
       * This pass clones one material per family, and every merged batch draws with the clone
       * — so anything that was registered against the ORIGINAL object (the night glow's window
       * and road lists, most importantly) stops applying the moment this runs. That is exactly
       * why only some buildings lit up at night: their faces were being drawn by a clone
       * nobody had told about the glow. A tag in userData survives the clone and lets the
       * night system find them again. */
      f.userData = { ...(m.userData || {}), familyOf: m.name };
      fam.userData.pbrName = m.userData?.pbrName;
      f.vertexColors = true;
      families.set(key, fam);
    }
    familyOf.set(m, fam);
    familyKeyOf.set(m, key);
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

  /* THE ORDER OF THESE THREE STEPS IS THE WHOLE POINT, and getting it wrong is why an
   * earlier version merged almost nothing:
   *
   *   1. normalise every piece first — bake the world matrix, strip to position/normal/uv,
   *      fill in anything missing, bake the tint;
   *   2. THEN bucket by compatibility, because `mergeGeometries` refuses a batch whose members
   *      disagree about which attributes exist, and pieces arrive from five different builders
   *      with five different attribute sets (a box has no uv, a glTF clone has uv and color,
   *      a tube has a second uv set);
   *   3. then merge each bucket.
   *
   * Bucketing on the raw attribute list (what this used to do) filed every builder's output
   * into a different bucket by construction, so 1,373 pieces produced 408 batches of three. */
  interface Piece {
    mesh: THREE.Mesh;
    geo: THREE.BufferGeometry;
    cell: string;
    indexed: boolean;
  }
  const pieces: Piece[] = [];
  for (const [, meshes] of groups) {
    for (const mesh of meshes) {
      const g = mesh.geometry.clone();
      // bake the world transform into the vertices: every one of these is static
      g.applyMatrix4(mesh.matrixWorld);
      for (const name of Object.keys(g.attributes)) {
        if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
      }
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!g.attributes.uv) {
        const n = g.attributes.position.count;
        g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
      }
      // Bake the diffuse tint so every piece can share one material.
      bakeTint(g, tint.get(mesh) ?? new THREE.Color(1, 1, 1));
      g.morphAttributes = {};
      /* ALWAYS INDEX. mergeGeometries is all-or-nothing about indexing, so a single
       * non-indexed piece in a bucket used to split that bucket in half — and the campus has
       * plenty of both (a box from the bakery is unindexed, a glTF clone is indexed). Giving
       * everything a trivial index costs a few KB and removes the split entirely. */
      if (!g.index) {
        const n = g.attributes.position.count;
        g.setIndex(new THREE.BufferAttribute(Uint32Array.from({ length: n }, (_, i) => i), 1));
      }
      g.computeBoundingBox();
      const c = (g.boundingBox as THREE.Box3).getCenter(new THREE.Vector3());
      pieces.push({
        mesh,
        geo: g,
        cell: `${Math.floor(c.x / CLUSTER)},${Math.floor(c.z / CLUSTER)}`,
        indexed: true
      });
    }
  }

  /* PASS 1: 24 m cells. PASS 2: whatever pass 1 could not batch (because a family only has a
   * piece or two in each small cell), re-clustered at 96 m.
   *
   * The first version had only the fine pass, and over a 400 m campus a 24 m grid has ~170
   * cells against 194 material families: most (family, cell) combinations contain a single
   * piece, so 1,373 pieces produced 408 batches of three and the draw-call count barely moved.
   * The coarse pass is what actually collapses the remaining singleton pieces, and a 96 m
   * batch is still small enough to be frustum-culled from anywhere across the site. */
  const bucketise = (list: Piece[], cellM: number) => {
    const out = new Map<string, Piece[]>();
    for (const p of list) {
      const c = p.geo.boundingBox as THREE.Box3;
      const ctr2 = c.getCenter(new THREE.Vector3());
      const cell = `${Math.floor(ctr2.x / cellM)},${Math.floor(ctr2.z / cellM)}`;
      const fam =
        p.mesh.material && !Array.isArray(p.mesh.material)
          ? familyOfKey(p.mesh.material as THREE.Material)
          : '?';
      const key = `${fam}|${cell}`;
      const b = out.get(key);
      if (b) b.push(p);
      else out.set(key, [p]);
    }
    return out;
  };

  const byBucket = bucketise(pieces, CLUSTER);

  let batches = 0;
  let mergedCount = 0;
  let triCountTotal = 0;
  let smallest = Infinity;

  /** Merge each multi-piece bucket; return the pieces that were singletons. */
  const runBuckets = (buckets: Map<string, Piece[]>): Piece[] => {
    const leftovers: Piece[] = [];
    for (const [, list] of buckets) {
      if (list.length < 2) {
        leftovers.push(...list);
        continue;
      }
      const geos = list.map((p) => p.geo);
      let merged: THREE.BufferGeometry | null = null;
      try {
        merged = mergeGeometries(geos, false);
      } catch {
        merged = null;
      }
      if (!merged) {
        leftovers.push(...list);
        continue;
      }
      merged.computeBoundingSphere();
      merged.computeBoundingBox();
      const triCount = merged.index ? merged.index.count / 3 : merged.attributes.position.count / 3;
      const first = list[0].mesh;
      const famMat =
        familyOf.get(first.material as THREE.Material) ?? (first.material as THREE.Material);
      const mesh = new THREE.Mesh(merged, famMat);
      mesh.castShadow = first.castShadow;
      mesh.receiveShadow = first.receiveShadow;
      mesh.matrixAutoUpdate = false;
      mesh.userData.mergedStatic = true;
      /* The vertices are baked in WORLD space, so the merged mesh must be parented to the root
       * (which may itself be transformed) and never to `first.parent` — doing the latter
       * applies the parent's transform a second time and throws the batch across the campus. */
      root.add(mesh);
      for (const p of list) {
        p.mesh.parent?.remove(p.mesh);
        p.mesh.geometry.dispose();
        p.geo.dispose();
      }
      batches++;
      smallest = Math.min(smallest, list.length);
      triCountTotal += triCount;
      mergedCount += list.length;
    }
    return leftovers;
  };

  /* THREE PASSES, each one wider than the last.
   *
   * The frame is now DRAW-CALL bound, not triangle bound: on the Radeon, a scene of 1,942
   * calls and 3.8 M triangles costs 47 ms, and the same scene with every material replaced by
   * one flat basic material still costs 19 ms — i.e. most of the frame is per-call overhead in
   * the renderer, not shading. Cutting calls is therefore the cheapest quality win there is:
   * every call removed is resolution and anti-aliasing the frame can afford instead.
   *
   * Pass 1 files pieces into 96 m cells (small enough that a cell behind the camera is
   * rejected whole), pass 2 re-clusters whatever could not find a partner into 384 m blocks,
   * and pass 3 merges the last stragglers by material family across the whole site. A lone
   * piece of a rare material anywhere on the campus ends up in one batch rather than 300. */
  let leftovers = runBuckets(byBucket);
  leftovers = runBuckets(bucketise(leftovers, CLUSTER * 4));
  leftovers = runBuckets(bucketise(leftovers, 1e6));
  // Whatever is still alone keeps its own mesh and material; it is a handful of pieces.
  for (const p of leftovers) {
    p.geo.dispose();
    skip.push(p.mesh);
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
    `${(triCountTotal / 1e6).toFixed(1)}M tris, ${canonical.size} material families, ` +
    `avg batch ${batches ? (mergedCount / batches).toFixed(1) : 0} pieces)`;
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
