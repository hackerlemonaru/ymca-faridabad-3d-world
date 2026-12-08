import * as THREE from 'three';

/**
 * SURFACE DETAIL — the system that stops the ground reading as painted.
 *
 * THE PROBLEM IT SOLVES
 * A tiled texture with no large-scale variation repeats every few metres, and the eye
 * locks onto the repeat immediately. Real asphalt, concrete and paving are never
 * uniform: they carry repairs, cracks, tyre-worn lanes, oil, dust drifts and drifted
 * grit at wildly different scales. Measured from the 2026-10-31 campus footage
 * (`docs/ENGINE_AND_GROUND_SYSTEM.md` §2.2), a single avenue frame contains asphalt
 * with visible repair patches, a crack network, a low spot holding water, worn zebra
 * paint, a black/white kerb and tree-shaded sections that read several stops cooler.
 *
 * There are three independent mechanisms here, and they are deliberately separate
 * because they fix different failures:
 *
 *   1. MACRO VARIATION (shader, per-pixel, free draw calls)
 *      Multi-octave value noise sampled in WORLD space — so it never repeats with the
 *      texture — modulates albedo, roughness and a little tint. This is what breaks the
 *      tile. It is analytic, so it costs no texture memory.
 *
 *   2. DECALS (geometry, batched to one draw call per atlas)
 *      Discrete, authored events: repair patches, crack networks, oil stains, dust
 *      drifts. Placed from a seeded RNG so the result is identical every run and can be
 *      regression-tested. All decals share ONE atlas material, so the static batcher
 *      collapses them into a single draw call.
 *
 *   3. FORM (geometry)
 *      Camber and gutters. A road is a shallow arch that sheds water to its edges;
 *      a perfectly flat plane with a flat texture is the single biggest "painted"
 *      giveaway. `makeCamberedSlab()` produces that arch.
 *
 * PORTING NOTE — READ BEFORE MIGRATING TO WebGPU
 * `patchGroundMaterial()` uses `onBeforeCompile`, which does NOT exist on
 * `WebGPURenderer` (not even on its WebGL2 fallback). When the renderer migration
 * happens, the noise block below must be re-expressed in TSL and attached as a
 * `colorNode`/`roughnessNode` on `MeshStandardNodeMaterial`. Everything else in this
 * file (decals, camber) is geometry and moves across unchanged. The GLSL is kept in one
 * contiguous string (`MACRO_GLSL`) specifically to make that port mechanical.
 */

// ---------------------------------------------------------------------------
// Deterministic RNG — same layout on every run, every machine.
// ---------------------------------------------------------------------------
export class Rng {
  private s: number;
  constructor(seed: number) {
    this.s = seed >>> 0 || 0x9e3779b9;
  }
  /** xorshift32 — fast, adequate, and reproducible. */
  next(): number {
    let x = this.s;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.s = x >>> 0;
    return this.s / 0xffffffff;
  }
  range(a: number, b: number): number {
    return a + (b - a) * this.next();
  }
  int(a: number, b: number): number {
    return Math.floor(this.range(a, b + 1 - 1e-9));
  }
  pick<T>(arr: readonly T[]): T {
    return arr[Math.min(arr.length - 1, Math.floor(this.next() * arr.length))];
  }
}

// ---------------------------------------------------------------------------
// 1. Macro variation
// ---------------------------------------------------------------------------

/**
 * GLSL for multi-octave world-space value noise.
 *
 * Deliberately cheap: 4 hash calls per octave, 3 octaves. Precision hints matter here
 * because the world is ~600 m across and `highp` floats lose sub-millimetre precision at
 * that magnitude — hence the `mod`-free formulation and keeping the frequency low.
 */
const MACRO_GLSL = /* glsl */ `
varying vec3 vYcWorld;

float ycHash(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.56);
  return fract(p.x * p.y);
}

float ycNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = ycHash(i);
  float b = ycHash(i + vec2(1.0, 0.0));
  float c = ycHash(i + vec2(0.0, 1.0));
  float d = ycHash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

/** 0..1 mottling at three disparate scales — nothing repeats within the campus. */
float ycMottle(vec2 w, float scale) {
  vec2 p = vec2(w.x, w.y) * scale;
  float n = 0.0;
  n += ycNoise(p) * 0.557;
  n += ycNoise(p * 2.13 + 17.7) * 0.283;
  n += ycNoise(p * 4.71 + 41.3) * 0.160;
  return clamp(n, 0.0, 1.0);
}
`;

interface MacroOptions {
  /** Metres per noise unit at the coarsest octave. Smaller = larger blotches. */
  scaleM?: number;
  /** How much the albedo is multiplied by the mottling (0 = none). */
  albedoStrength?: number;
  /** How much roughness is modulated (real surfaces are never uniformly glossy). */
  roughnessStrength?: number;
  /** Warm/cool tint shifted by the noise — dust vs damp. */
  tintWarm?: THREE.ColorRepresentation;
  tintCool?: THREE.ColorRepresentation;
  /** Adds a broad dust gradient that accumulates away from the road crown. */
  dustStrength?: number;
}

export interface GroundMaterialExtras {
  uniforms: {
    uMacroScale: { value: number };
    uAlbedoStrength: { value: number };
    uRoughStrength: { value: number };
    uDustStrength: { value: number };
    uTintWarm: { value: THREE.Color };
    uTintCool: { value: THREE.Color };
  };
}

/**
 * Injects world-space macro variation into a MeshStandardMaterial.
 *
 * Safe to call twice — the material is tagged and the second call is a no-op, which
 * matters because materials are cached and shared between roads and courtyards.
 */
export function patchGroundMaterial(
  material: THREE.MeshStandardMaterial,
  opts: MacroOptions = {}
): GroundMaterialExtras | null {
  if (material.userData.ycMacro === true) {
    return (material.userData.ycMacroExtras as GroundMaterialExtras) ?? null;
  }
  material.userData.ycMacro = true;

  const extras: GroundMaterialExtras = {
    uniforms: {
      uMacroScale: { value: opts.scaleM ?? 0.035 },
      uAlbedoStrength: { value: opts.albedoStrength ?? 0.26 },
      uRoughStrength: { value: opts.roughnessStrength ?? 0.18 },
      uDustStrength: { value: opts.dustStrength ?? 0.0 },
      uTintWarm: { value: new THREE.Color(opts.tintWarm ?? 0xbfae95) },
      uTintCool: { value: new THREE.Color(opts.tintCool ?? 0x8d9aa6) }
    }
  };
  material.userData.ycMacroExtras = extras;

  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, extras.uniforms);

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vYcWorld;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vYcWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uMacroScale;
         uniform float uAlbedoStrength;
         uniform float uRoughStrength;
         uniform float uDustStrength;
         uniform vec3 uTintWarm;
         uniform vec3 uTintCool;
         ${MACRO_GLSL}`
      )
      /* DARKNESS IN AN ALBEDO MULTIPLIER IS A SHADOW, AND SHADOWS ARE WHAT WE KEEP GETTING
       * REPORTED.
       *
       * This block multiplied the ground's colour by a noise field spanning
       * `1 - albedoStrength` .. `1 + 0.55 * albedoStrength` — for asphalt that is a 30 % swing
       * spread over noise lobes several metres across. On a sunlit apron that is a soft grey
       * blotch with no caster anywhere in sight, and it is the same failure as the old
       * 120-230 m "cloud shadow" wave: it does not matter that the mechanism is different, the
       * picture is a shadow that belongs to nothing.
       *
       * So the field only ever LIGHTENS (dust, sun-bleaching, worn aggregate) and is much
       * weaker, and the darkening half is gone. Variation is still there — the surface is not
       * flat — but nothing on the ground can get darker than its own material.
       */
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        {
          vec2 wp = vYcWorld.xz;
          float m  = ycMottle(wp, uMacroScale);
          float m2 = ycMottle(wp + vec2(53.1, 91.7), uMacroScale * 0.29);

          // 1.0 .. 1 + strength, never below 1: lightening only.
          float shade = 1.0 + max(m - 0.5, 0.0) * 2.0 * uAlbedoStrength * 0.5;
          diffuseColor.rgb *= shade;

          // Dust settles in slow drifts; damp patches read cooler. Tint only, no value change.
          vec3 tint = mix(uTintCool, uTintWarm, smoothstep(0.25, 0.75, m2));
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * tint, 0.22 * uAlbedoStrength);

          if (uDustStrength > 0.0) {
            float dust = smoothstep(0.62, 0.96, m2) * uDustStrength;
            diffuseColor.rgb = mix(diffuseColor.rgb, uTintWarm, dust * 0.22);
          }
        }`
      )
      // Roughness: polished wheel tracks and damp spots, never a single constant.
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        {
          float rm = ycMottle(vYcWorld.xz + vec2(11.3, 7.9), uMacroScale * 1.7);
          roughnessFactor = clamp(roughnessFactor + (rm - 0.5) * 2.0 * uRoughStrength, 0.04, 1.0);
        }`
      );
  };

  // Changing onBeforeCompile invalidates the compiled program.
  material.customProgramCacheKey = () => 'yc-ground-macro';
  material.needsUpdate = true;
  return extras;
}

// ---------------------------------------------------------------------------
// 2. Decal atlas
// ---------------------------------------------------------------------------

export type DecalKind = 'patch' | 'crack' | 'oil' | 'dust';

/** UV rectangle of each decal inside the atlas, in 0..1 space. */
const ATLAS_UV: Record<DecalKind, [number, number, number, number]> = {
  patch: [0.0, 0.5, 0.5, 1.0],
  crack: [0.5, 0.5, 1.0, 1.0],
  oil: [0.0, 0.0, 0.5, 0.5],
  dust: [0.5, 0.0, 1.0, 0.5]
};

/**
 * Builds a 1024² RGBA atlas holding four hand-drawn ground events.
 *
 * These are GENERIC SURFACE EVENTS, not campus-specific claims — a repair patch, a crack
 * network, an oil stain and a dust drift look the same everywhere. Nothing here asserts
 * "this pothole is at this coordinate"; placement does (see `GroundDecalSystem`), and
 * that is seeded and arbitrary by design.
 */
export function makeDecalAtlas(): { texture: THREE.Texture; material: THREE.MeshStandardMaterial } {
  const S = 1024;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, S, S);

  const half = S / 2;
  const rng = new Rng(0x5eed17);

  // ---------- quadrant 0 (bottom-left in canvas coords = atlas 0,0): REPAIR PATCH ----
  // A rectangular overlay of newer, slightly darker asphalt with a trowelled edge.
  {
    const x0 = 20, y0 = S - half + 20;
    const w = half - 60, h = half - 70;
    ctx.save();
    ctx.beginPath();
    // Irregular boundary — a cut patch is never a perfect rectangle.
    const steps = 26;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const px = x0 + w * t;
      const py = y0 + Math.sin(t * 9.1) * 4 + (rng.next() - 0.5) * 7;
      i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const px = x0 + w + Math.sin(t * 7.7) * 4;
      const py = y0 + h * t;
      ctx.lineTo(px + (rng.next() - 0.5) * 7, py);
    }
    for (let i = steps; i >= 0; i--) {
      const t = i / steps;
      ctx.lineTo(x0 + w * t, y0 + h + Math.sin(t * 8.3) * 4 + (rng.next() - 0.5) * 7);
    }
    for (let i = steps; i >= 0; i--) {
      const t = i / steps;
      ctx.lineTo(x0 + Math.sin(t * 6.5) * 4 + (rng.next() - 0.5) * 7, y0 + h * t);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(64,62,58,0.55)';
    ctx.fill();
    // Aggregate speckle inside the patch
    ctx.clip();
    for (let i = 0; i < 5200; i++) {
      const px = x0 + rng.next() * w;
      const py = y0 + rng.next() * h;
      const v = 70 + rng.next() * 70;
      ctx.fillStyle = `rgba(${v},${v - 2},${v - 6},0.5)`;
      ctx.fillRect(px, py, 2, 2);
    }
    // A darker seam line around the repair — the tell-tale that it is a patch
    ctx.restore();
    ctx.strokeStyle = 'rgba(30,28,26,0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.rect(x0, y0, w, h);
    ctx.stroke();
  }

  // ---------- quadrant 1: CRACK NETWORK ----------
  // Recursive branching cracks. Thin, dark, tapering — the thing every tiled
  // "asphalt" texture is missing when you get close.
  {
    const cx = half, cy = S - half;
    const drawCrack = (x: number, y: number, ang: number, len: number, width: number, depth: number) => {
      if (depth > 5 || len < 3) return;
      const nx = x + Math.cos(ang) * len;
      const ny = y + Math.sin(ang) * len;
      ctx.strokeStyle = `rgba(26,25,24,${0.5 - depth * 0.06})`;
      ctx.lineWidth = Math.max(0.6, width);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x, y);
      // Slight wobble so the crack is not a straight line
      const mx = (x + nx) / 2 + (rng.next() - 0.5) * len * 0.35;
      const my = (y + ny) / 2 + (rng.next() - 0.5) * len * 0.35;
      ctx.quadraticCurveTo(mx, my, nx, ny);
      ctx.stroke();
      if (rng.next() < 0.55) drawCrack(nx, ny, ang + (rng.next() - 0.5) * 1.1, len * 0.72, width * 0.7, depth + 1);
      if (rng.next() < 0.4) drawCrack(nx, ny, ang + (rng.next() - 0.5) * 2.2, len * 0.55, width * 0.6, depth + 1);
    };
    for (let i = 0; i < 16; i++) {
      drawCrack(
        cx + rng.next() * half,
        cy + rng.next() * half,
        rng.next() * Math.PI * 2,
        34 + rng.next() * 46,
        2.6,
        0
      );
    }
  }

  // ---------- quadrant 2: OIL / DAMP STAIN ----------
  {
    const ox = 0, oy = 0;
    const g = ctx.createRadialGradient(
      ox + half / 2, oy + half / 2, 8,
      ox + half / 2, oy + half / 2, half * 0.42
    );
    g.addColorStop(0.0, 'rgba(22,20,18,0.55)');
    g.addColorStop(0.45, 'rgba(34,31,28,0.30)');
    g.addColorStop(0.8, 'rgba(48,45,40,0.10)');
    g.addColorStop(1.0, 'rgba(48,45,40,0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(ox + half / 2, oy + half / 2, half * 0.44, half * 0.30, 0.5, 0, Math.PI * 2);
    ctx.fill();
    // Ragged edge blobs, because oil spreads unevenly
    for (let i = 0; i < 40; i++) {
      const a = rng.next() * Math.PI * 2;
      const r = half * (0.18 + rng.next() * 0.26);
      const px = ox + half / 2 + Math.cos(a) * r;
      const py = oy + half / 2 + Math.sin(a) * r * 0.7;
      const rr = 4 + rng.next() * 16;
      const gg = ctx.createRadialGradient(px, py, 0, px, py, rr);
      gg.addColorStop(0, `rgba(26,24,22,${0.10 + rng.next() * 0.18})`);
      gg.addColorStop(1, 'rgba(26,24,22,0)');
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.arc(px, py, rr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ---------- quadrant 3: DUST DRIFT ----------
  {
    const dx = half, dy = 0;
    for (let i = 0; i < 340; i++) {
      const px = dx + rng.next() * half;
      const py = dy + rng.next() * half;
      const r = 10 + rng.next() * 60;
      const g = ctx.createRadialGradient(px, py, 0, px, py, r);
      const a = 0.03 + rng.next() * 0.07;
      g.addColorStop(0, `rgba(196,182,158,${a})`);
      g.addColorStop(1, 'rgba(196,182,158,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // A few leaf-litter flecks, as seen beside the trees in the footage
    for (let i = 0; i < 260; i++) {
      const px = dx + rng.next() * half;
      const py = dy + rng.next() * half;
      ctx.fillStyle = `rgba(${90 + rng.next() * 50},${72 + rng.next() * 40},${44 + rng.next() * 26},${0.25 + rng.next() * 0.3})`;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(rng.next() * Math.PI);
      ctx.fillRect(-3, -1.2, 6 + rng.next() * 4, 2.4);
      ctx.restore();
    }
  }

  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.anisotropy = 4;

  const material = new THREE.MeshStandardMaterial({
    map: texture,
    transparent: true,
    roughness: 0.85,
    metalness: 0.0,
    depthWrite: false,
    // Ground decals sit on a surface that is already lit; keep them from
    // darkening themselves twice under the same directional light.
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });

  return { texture, material };
}

/** Builds one decal quad with correct atlas UVs. */
export function makeDecalGeometry(
  kind: DecalKind,
  widthM: number,
  depthM: number,
  rotationRad = 0
): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(widthM, depthM);
  const [u0, v0, u1, v1] = ATLAS_UV[kind];
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    uv.setXY(i, u0 + u * (u1 - u0), v0 + v * (v1 - v0));
  }
  uv.needsUpdate = true;
  if (rotationRad !== 0) g.rotateZ(rotationRad);
  g.rotateX(-Math.PI * 0.5);
  return g;
}

export interface DecalPlacementOptions {
  /** Seed — identical output for identical seeds. */
  seed?: number;
  /** Decals per 100 m² of ground. Real asphalt has roughly one event per 30–60 m². */
  density?: number;
  /** Y height above the slab to avoid z-fighting. */
  y?: number;
  /** Skip decals landing inside these rects (buildings, ground floors). */
  avoid?: Array<[number, number, number, number]>;
  /** Decal kinds to scatter, with their relative weights. */
  kinds?: Partial<Record<DecalKind, number>>;
  /**
   * Surface height at a world (x, z). Needed whenever the ground is not flat — a
   * cambered carriageway crowns by up to 6 cm at its centreline, so decals laid at a
   * single fixed Y would sink under the road at the crown and hover at the gutters.
   */
  heightAt?: (x: number, z: number) => number;
}

/**
 * Scatters ground decals across a rectangle.
 *
 * Real ground-event density is uneven, so this clusters: a base scatter plus a few
 * hotspots where patches, cracks and oil concentrate (junctions, edges of carriageway,
 * under trees). Uniform random placement is itself a tell — it looks like noise, and
 * noise is not what a road surface is.
 */
export class GroundDecalSystem {
  private material: THREE.MeshStandardMaterial;
  private rng: Rng;

  constructor(material: THREE.MeshStandardMaterial, seed = 0x1a2b3c4d) {
    this.material = material;
    this.rng = new Rng(seed);
  }

  public scatter(
    parent: THREE.Object3D,
    rect: [number, number, number, number],
    opts: DecalPlacementOptions = {}
  ): number {
    const [x0, z0, x1, z1] = rect;
    const w = x1 - x0;
    const d = z1 - z0;
    const area = w * d;
    const density = opts.density ?? 1.4; // per 100 m²
    const count = Math.max(1, Math.round((area / 100) * density));
    const avoid = opts.avoid ?? [];
    const y = opts.y ?? 0.022;
    const weights = opts.kinds ?? { patch: 0.28, crack: 0.34, oil: 0.16, dust: 0.22 };

    let placed = 0;
    for (let i = 0; i < count; i++) {
      // Cluster: pick a hotspot occasionally, otherwise uniform.
      const hot = this.rng.next() < 0.35;
      const hx = hot ? this.rng.pick([x0 + w * 0.12, x0 + w * 0.5, x0 + w * 0.88]) : x0;
      const hz = hot ? this.rng.pick([z0 + d * 0.15, z0 + d * 0.5, z0 + d * 0.85]) : z0;
      const spreadX = hot ? w * 0.16 : w;
      const spreadZ = hot ? d * 0.16 : d;
      const px = hx + this.rng.next() * spreadX;
      const pz = hz + this.rng.next() * spreadZ;

      if (avoid.some(([ax0, az0, ax1, az1]) => px > ax0 && px < ax1 && pz > az0 && pz < az1)) continue;

      // Weighted kind choice
      const r = this.rng.next();
      let acc = 0;
      let kind: DecalKind = 'patch';
      for (const k of Object.keys(weights) as DecalKind[]) {
        acc += weights[k] ?? 0;
        if (r <= acc) {
          kind = k;
          break;
        }
      }

      // Size by kind — a crack is metres long and thin, a dust drift is huge and faint.
      let sw: number;
      let sd: number;
      switch (kind) {
        case 'crack':
          sw = this.rng.range(2.6, 6.5);
          sd = this.rng.range(2.2, 5.0);
          break;
        case 'dust':
          sw = this.rng.range(4.0, 9.0);
          sd = this.rng.range(3.0, 7.0);
          break;
        case 'oil':
          sw = this.rng.range(0.8, 2.0);
          sd = this.rng.range(0.7, 1.7);
          break;
        default:
          sw = this.rng.range(1.6, 4.2);
          sd = this.rng.range(1.4, 3.6);
      }

      const geom = makeDecalGeometry(kind, sw, sd, this.rng.next() * Math.PI * 2);
      // Bake the placement into the geometry and then conform it to the surface, so the
      // decal follows camber, cross-fall and any low spots instead of floating or sinking.
      geom.translate(px, y, pz);
      if (opts.heightAt) {
        const pos = geom.attributes.position as THREE.BufferAttribute;
        for (let v = 0; v < pos.count; v++) {
          pos.setY(v, pos.getY(v) + opts.heightAt(pos.getX(v), pos.getZ(v)));
        }
        pos.needsUpdate = true;
        geom.computeBoundingSphere();
      }
      const mesh = new THREE.Mesh(geom, this.material);
      mesh.position.set(0, 0, 0);
      mesh.receiveShadow = false;
      mesh.castShadow = false;
      mesh.renderOrder = 1;
      mesh.userData.noMerge = false;
      parent.add(mesh);
      placed++;
    }
    return placed;
  }
}

// ---------------------------------------------------------------------------
// 3. Form — camber and gutters
// ---------------------------------------------------------------------------

/**
 * A carriageway slab with a crown.
 *
 * Real roads are shallow arches: high at the centre, falling to a gutter at each edge,
 * typically 1:40 to 1:60 cross-fall. A dead-flat plane is the giveaway that a road is
 * painted on, because the specular response across it never breaks.
 *
 * `widthM` is the across-carriageway dimension; the arch runs across it either way,
 * which the caller selects by rotating the resulting geometry.
 */
export function makeCamberedSlab(
  widthM: number,
  lengthM: number,
  opts: { crownM?: number; segmentsAcross?: number; segmentsAlong?: number } = {}
): THREE.BufferGeometry {
  const crown = opts.crownM ?? 0.055;
  const sa = opts.segmentsAcross ?? 8;
  const sl = opts.segmentsAlong ?? Math.max(1, Math.min(24, Math.round(lengthM / 8)));
  const g = new THREE.PlaneGeometry(widthM, lengthM, sa, sl);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const t = widthM === 0 ? 0 : x / (widthM * 0.5); // -1..1 across
    // Parabolic crown: 1 at centre, 0 at both edges.
    const h = crown * (1 - t * t);
    pos.setZ(i, h);
  }
  pos.needsUpdate = true;
  g.computeVertexNormals();
  return g;
}

/**
 * A shallow gutter channel that runs along a kerb — the low line where silt and water
 * collect. Rendered as a thin, slightly sunken strip so a highlight reads along it.
 */
export function makeGutterStrip(lengthM: number, widthM = 0.34): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(lengthM, widthM, Math.max(1, Math.round(lengthM / 6)), 2);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = y / (widthM * 0.5); // -1..1 across the gutter
    pos.setZ(i, -0.012 * (1 - t * t));
  }
  pos.needsUpdate = true;
  g.computeVertexNormals();
  return g;
}
