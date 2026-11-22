/**
 * LOD SIMPLIFICATION for repeated props.
 *
 * WHY THIS EXISTS
 * A frame-time bench on the user's machine (real Radeon RX 5500M, Radeon Vulkan path, ~130 ms
 * per frame) attributed 12 M triangles to 3,291 meshes — and then attributed 11.3 M of those
 * triangles to three prop types:
 *
 *     Bar Chair        6.67 M   (14.4 k tris per chair, ~460 chairs)
 *     desk_lamp_arm_01 3.05 M
 *     ceiling_fan      1.21 M   (16.4 k tris per fan, ~70 fans)
 *     ceiling_fan_blades 0.34 M
 *
 * Two of those models (14,373 tris for one chair) come from outside this repo, so the mesh
 * itself cannot be fixed at the source. What can be fixed is the redundancy: the player can
 * walk through a lecture hall with forty identical chair meshes, and forty copies of a
 * detailed mesh is exactly the case a level of detail is for.
 *
 * WHAT IT DOES
 * For each prop template that is spawned repeatedly, build one simplified copy with
 * meshoptimizer and swap each instance to it when the instance is further away than a
 * threshold. Near chairs keep their full mesh, a hall full of distant chairs costs a tenth.
 * Beyond a second, larger threshold the prop is hidden outright — a chair 60 m away behind two
 * walls is three vertices of shading for nothing.
 *
 * HOW THE SWAP WORKS
 * An instance is not swapped between two meshes; its *single* mesh gets its `geometry`
 * pointer retargeted. That keeps the object graph (and therefore the static merge, the physics
 * registration and the fan animation) exactly as it was, and swapping is a pointer write plus
 * one boundingsphere recompute, so it is free at 60 Hz.
 *
 * WHY meshoptimizer AND NOT A HAND-WRITTEN DECIMATOR
 * `simplify` collapses edges in order of geometric error, keeps texture seams where the
 * attributes say they matter, and is already a dependency of the toolchain. A naive
 * vertex-clustering decimator on a chair with a 4 mm tube frame turns it into a crumpled
 * envelope; this one does not.
 *
 * WHAT IS DELIBERATELY EXCLUDED
 * Anything the player can stand on, shoot, or read: nothing here touches physics or the
 * destruction registry, because it only ever changes what is DRAWN. A prop at full detail
 * still exists the moment the player gets close.
 */
import * as THREE from 'three';

/**
 * Distance past which an instance is drawn with the simplified mesh, and past which it is not
 * drawn at all. Chosen against the game's eye height and the density of the campus: at 18 m a
 * chair is roughly 15 px tall on a 1080p screen, which is where a 90%-reduced silhouette is
 * indistinguishable; at 70 m it is a few pixels and the far clip is doing most of the work
 * already.
 */
export interface LodSpec {
  /** Above this distance (metres) the simplified mesh is used. */
  near: number;
  /** Above this distance the instance is hidden entirely. */
  far: number;
  /** Target fraction of the original triangles to keep in the simplified mesh. */
  ratio: number;
}

/** Props worth an LOD, with the density of each kind in the world deciding its thresholds. */
export const LOD_PROPS: Record<string, LodSpec> = {
  // 14.4 k tris per chair, ~460 of them. Heavy and mostly seen across a room.
  chair: { near: 18, far: 70, ratio: 0.08 },
  // 16.4 k tris per fan, hung from ceilings, always above eye level and never looked at.
  fan: { near: 14, far: 55, ratio: 0.05 },
  // desks, tables, office desks: 7-24 k tris each, seen from the doorway.
  desk: { near: 22, far: 80, ratio: 0.12 },
  // everything else from the prop library, cheap enough to keep but worth a coarse far LOD.
  generic: { near: 30, far: 95, ratio: 0.25 }
};

export interface LodStats {
  templates: number;
  simplified: number;
  before: number;
  after: number;
}

/** Classify a prop template by its name, since the map keys are asset ids. */
export function lodClassFor(name: string): keyof typeof LOD_PROPS {
  const n = name.toLowerCase();
  if (n.includes('chair')) return 'chair';
  if (n.includes('fan')) return 'fan';
  if (n.includes('desk') || n.includes('table')) return 'desk';
  return 'generic';
}

/**
 * Simplify one geometry. Returns null when the mesh is already cheap or the simplifier cannot
 * do anything sensible with it — in both cases the caller keeps the original.
 */
export function simplifyGeometry(
  simplifier: typeof import('meshoptimizer').MeshoptSimplifier,
  geo: THREE.BufferGeometry,
  ratio: number
): THREE.BufferGeometry | null {
  const posAttr = geo.attributes.position as THREE.BufferAttribute | undefined;
  if (!posAttr) return null;
  const count = posAttr.count;
  const index = geo.index;
  const triCount = (index ? index.count : count) / 3;
  if (triCount < 400) return null; // nothing to win below this

  /* DE-INTERLEAVE FIRST.
   *
   * The first version of this handed meshoptimizer `attr.array` with a stride of
   * itemSize * 4, which is correct only for a standalone buffer. glTF loader output is
   * frequently INTERLEAVED (position, normal and UV sharing one Float32Array), so the real
   * stride is larger than itemSize and the simplifier read past the end of the block —
   * "RuntimeError: memory access out of bounds", thrown once, caught, and every prop silently
   * left at full detail.
   *
   * Reading through getX/getY/getZ works for both layouts, so this builds one plain array per
   * attribute and the simplified index buffer then refers to those. */
  const plain = new Map<string, Float32Array>();
  for (const [name, attr] of Object.entries(geo.attributes)) {
    const a = attr as THREE.BufferAttribute;
    const itemSize = a.itemSize;
    const out = new Float32Array(count * itemSize);
    for (let i = 0; i < count; i++) {
      for (let c = 0; c < itemSize; c++) {
        // getComponent exists on both BufferAttribute and InterleavedBufferAttribute
        out[i * itemSize + c] = a.getComponent ? a.getComponent(i, c) : (a.array as Float32Array)[i * itemSize + c];
      }
    }
    plain.set(name, out);
  }
  const verts = plain.get('position');
  if (!verts) return null;

  const idx = index
    ? new Uint32Array(index.array as ArrayLike<number>)
    : Uint32Array.from({ length: count }, (_, i) => i);

  /* STRIDE IS IN FLOATS, not bytes.
   *
   * meshoptimizer's C API takes a byte stride and its JS binding passes it straight through
   * while computing `vertex_count = vertex_positions.length / stride`. Handing it bytes (12)
   * therefore told it there were a quarter as many vertices as there are, and the wasm read
   * straight off the end of the buffer. The de-interleaved position array is 3 floats per
   * vertex, so the stride is 3. */
  const stride = posAttr.itemSize;
  const targetCount = Math.max(3, Math.floor((idx.length * ratio) / 3) * 3);
  const scale = simplifier.getScale(verts, stride);
  const targetError = 0.004 * scale;

  let newIdx: Uint32Array;
  let resultError = 0;
  try {
    [newIdx, resultError] = simplifier.simplify(idx, verts, stride, targetCount, targetError, [
      'LockBorder'
    ]);
  } catch {
    return null;
  }
  // Refuse a collapse that visibly deformed the shape: this is what stops a table from
  // turning into a paper aeroplane at medium distance.
  if (!newIdx.length || resultError > 0.02 * scale) return null;

  const out = new THREE.BufferGeometry();
  for (const [name, arr] of plain) {
    const itemSize = (geo.attributes[name] as THREE.BufferAttribute).itemSize;
    out.setAttribute(name, new THREE.BufferAttribute(arr, itemSize));
  }
  out.setIndex(new THREE.BufferAttribute(new Uint32Array(newIdx), 1));
  /* Unused vertices stay in the attribute arrays: the JS binding's compactMesh returns a
   * remap that it does not expose, and rebuilding the attributes without it would corrupt the
   * mesh. The saving that matters here is the triangle count (12 M -> a fraction of it), and
   * the GPU's vertex fetch was never the bottleneck. */
  out.computeBoundingSphere();
  out.computeBoundingBox();
  return out;
}

/**
 * Build the simplified twin of every mesh under `template` and return a lookup from the
 * original geometry to its cheap version. Call once, at load, not per instance.
 */
export async function buildTemplateLods(
  templates: Map<string, THREE.Group>
): Promise<{ lods: Map<THREE.BufferGeometry, THREE.BufferGeometry>; stats: LodStats }> {
  const { MeshoptSimplifier } = await import('meshoptimizer');
  await MeshoptSimplifier.ready;

  const lods = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();
  const stats: LodStats = { templates: 0, simplified: 0, before: 0, after: 0 };

  for (const [id, root] of templates) {
    const spec = LOD_PROPS[lodClassFor(id)];
    stats.templates += 1;
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.geometry) return;
      const g = m.geometry as THREE.BufferGeometry;
      if (lods.has(g)) return;
      const before = (g.index ? g.index.count : g.attributes.position.count) / 3;
      stats.before += before;
      const cheap = simplifyGeometry(MeshoptSimplifier, g, spec.ratio);
      if (!cheap) {
        stats.after += before;
        return;
      }
      const after = (cheap.index as THREE.BufferAttribute).count / 3;
      stats.after += after;
      lods.set(g, cheap);
      stats.simplified += 1;
    });
  }
  return { lods, stats };
}

/**
 * Per-frame LOD switch for every prop instance.
 *
 * One pass over the instances, no allocation per frame, and an early-out on the squared
 * distance so a hall of chairs costs a few hundred float compares. Instances are grouped by
 * template so the spec is looked up once per group rather than once per object.
 */
export class PropLod {
  private groups = new Map<THREE.Object3D, { spec: LodSpec; list: THREE.Object3D[] }>();
  private lods: Map<THREE.BufferGeometry, THREE.BufferGeometry>;
  private frame = 0;

  constructor(lods: Map<THREE.BufferGeometry, THREE.BufferGeometry>) {
    this.lods = lods;
  }

  public register(templateId: string, instance: THREE.Object3D, template: THREE.Object3D): void {
    const spec = LOD_PROPS[lodClassFor(templateId)];
    if (!spec) return;
    let g = this.groups.get(template);
    if (!g) {
      g = { spec, list: [] };
      this.groups.set(template, g);
    }
    g.list.push(instance);
  }

  /**
   * Re-evaluate LODs. Called at ~5 Hz rather than every frame: a chair does not become a
   * different chair in 12 ms, and walking speed only moves the boundary by 6 cm a tick.
   */
  public update(camera: THREE.Camera): void {
    if ((this.frame++ & 11) !== 0) return;
    const eye = camera.position;
    for (const { spec, list } of this.groups.values()) {
      const near2 = spec.near * spec.near;
      const far2 = spec.far * spec.far;
      for (const inst of list) {
        const d2 = inst.getWorldPosition(_v).distanceToSquared(eye);
        const wantFar = d2 > far2;
        if (wantFar) {
          if (inst.visible) inst.visible = false;
          continue;
        }
        if (!inst.visible) inst.visible = true;
        const wantSimplified = d2 > near2;
        if (inst.userData.lodSimplified === wantSimplified) continue;
        inst.userData.lodSimplified = wantSimplified;
        inst.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          const full = (m.userData.fullGeometry as THREE.BufferGeometry | undefined) ?? m.geometry;
          if (!m.userData.fullGeometry) m.userData.fullGeometry = full;
          const cheap = this.lods.get(full);
          if (!cheap) return;
          m.geometry = wantSimplified ? cheap : full;
        });
      }
    }
  }
}

const _v = new THREE.Vector3();
