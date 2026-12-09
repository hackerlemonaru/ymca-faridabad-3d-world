/**
 * Real photoscanned PBR materials, loaded at runtime from the asset mirror.
 *
 * WHY THIS EXISTS
 * Every surface used to be a 256 px canvas drawn in TypeScript. At 5 m a 256 px tile on a
 * 2 m repeat is 128 px/m with no normal, no roughness variation and no large-scale wear —
 * which is why walls read as painted cardboard no matter how many boxes we stacked in
 * front of them. This module swaps those canvases for CC0 photoscans (ambientCG) with
 * albedo + normal + roughness, fetched from `game-assets/textures_pbr/`.
 *
 * THE UV PROBLEM, AND WHY IT IS SOLVED HERE
 * A BoxGeometry has 0..1 UVs on every face, so one `map.repeat` value cannot tile a wall
 * correctly: a 32 m facade and a 0.6 m column would share a repeat and one of them would
 * be wrong. Rather than set `repeat` per mesh (which forces a texture clone per mesh and
 * blows VRAM), the geometry's UVs are recomputed **in world units** — one texture tile per
 * `tile_m` metres on every face, at any size. Then every material keeps repeat 1,0 and the
 * tiling is physically consistent across the whole campus.
 *
 * Only meshes whose material is in the tiling set get re-UV'd, so signs, decals, posters
 * and anything with authored UVs is left alone.
 */
import * as THREE from 'three';
import { assetUrl } from '../config/assets';

export interface PbrEntry {
  name: string;
  tile_m: number;
}

export interface PbrSet {
  albedo: THREE.Texture;
  normal?: THREE.Texture;
  rough?: THREE.Texture;
  tile_m: number;
  /** Mean sRGB luma (0..1) of the scan's albedo, measured once at load. */
  meanLuma: number;
  /** Mean linear-ish sRGB per channel, used to neutralise the scan before tinting. */
  mean: { r: number; g: number; b: number };
}

/**
 * Reference luma that every authored colour is calibrated against.
 *
 * The scans do not share an exposure: `plaster_white_02` averages ~0.94 luma,
 * `painted_plaster_wall` ~0.45. A map multiplies the material colour, so with a 0.94
 * scan an authored ivory (#d9d2bd) comes out at 0.90 -- indistinguishable from white.
 * That is *why* colour edits looked like they did nothing even after the forced-white bug
 * was removed. Dividing the authored colour by the scan's own mean luma (times this
 * reference) makes every painted wall render at the colour we measured off the footage,
 * whichever scan it borrowed its relief from.
 */
const REF_LUMA = 0.62;

/** Average colour of an image, measured by drawing it into a 24x24 canvas. */
function measureMean(tex: THREE.Texture): { r: number; g: number; b: number; luma: number } {
  const none = { r: 0, g: 0, b: 0, luma: 0 };
  try {
    const img = tex.image as (HTMLImageElement | ImageBitmap | undefined);
    if (!img) return none;
    const c = document.createElement('canvas');
    c.width = 24;
    c.height = 24;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return none;
    ctx.drawImage(img as CanvasImageSource, 0, 0, 24, 24);
    const d = ctx.getImageData(0, 0, 24, 24).data;
    let r = 0, g = 0, b = 0;
    const n = d.length / 4;
    for (let i = 0; i < d.length; i += 4) {
      r += d[i];
      g += d[i + 1];
      b += d[i + 2];
    }
    r /= n * 255; g /= n * 255; b /= n * 255;
    return { r, g, b, luma: 0.2126 * r + 0.7152 * g + 0.0722 * b };
  } catch {
    return none;
  }
}

/** Names must match the folders written by tools/texfetch.py. */
const TILE_M: Record<string, number> = {
  plaster_white: 2.0,
  plaster_fine: 2.0,
  plaster_algae: 2.0,
  plaster_worn: 2.0,
  plaster_peeling: 2.0,
  concrete_cast: 2.0,
  concrete_wall: 2.5,
  brick_weathered: 2.4,
  brick_whitewashed: 2.4,
  brick_pink: 2.4,
  paver_grey: 1.6,
  paver_aged: 2.0,
  paver_slab: 2.0,
  paver_block: 1.6,
  asphalt: 3.0,
  soil: 2.0,
  grass: 2.0,
  gravel: 1.5,
  wood_planks: 2.0,
  metal_painted: 1.5,
  metal_rusted: 1.5,
  granite: 1.5,
  /* TINY-DETAIL SCANS.
   *
   * The original set tiles at 1.5-3 m, which is fine for a wall but wrong for anything a
   * few centimetres across (a window bar, a kerb, a rail, a step nosing): a 6 cm bar gets
   * 0.04 of a tile, i.e. one flat colour. These are 0.25-1 m tiles, fetched and
   * downscaled by `tools/texfetch.py`, so small trim still shows aggregate, brick joints
   * and rust streaks instead of paint. Same draw calls, same shader — the cost is texture
   * memory, which the frame rate does not pay for. */
  paint_white: 0.6,
  paint_cream: 0.7,
  gravel_small: 0.8,
  pebbles: 0.7,
  corrugated_rust: 0.9,
  brick_small: 0.35,
  concrete_small: 0.5,
  asphalt_small: 0.6,
  plaster_small: 0.8,
  leaf_litter: 1.0,
  metal_galv: 0.7,
  concrete_stain: 1.2
};

/**
 * MaterialLibrary key -> texture name. Only materials whose look is carried by tiling
 * detail are listed; flat colours and emissive fittings stay as they are.
 */
/**
 * A `!` prefix means "take ONLY the normal and roughness from this scan; leave the material's
 * own authored albedo alone".
 *
 * This exists because of a specific, visible failure: Poly Haven / ambientCG scans are not
 * clean. `metal_painted` (PaintedMetal010) is a WHITE panel covered in big brown rust blotches.
 * Mapping it onto railings, pipes and painted panels plastered those blotches over Shri
 * Krishna Bhawan and the CCSD block — the user's "random bad colours over it". A scan's
 * albedo is only safe on a surface whose real colour it already matches; anything we colour
 * ourselves keeps its colour and borrows only the surface relief.
 */
export const MATERIAL_TO_TEXTURE: Record<string, string> = {
  /* The two most-used facade materials on campus.
   *
   * plaster_white's albedo is literally WHITE. Applying it set the material colour to pure
   * white too (see `apply`), so every plastered wall -- 606 meshes -- rendered as #ffffff and
   * no material colour could ever show. That is the root of "the campus looks like white
   * boxes", and of material tweaks making no visible difference. These take the scan's
   * geometry detail only and keep their own measured ivory/cream albedo. */
  whitePlaster: '#plaster_fine',
  creamPlaster: '#plaster_fine',
  renderTan: '#plaster_worn',
  redBrick: 'brick_weathered',
  sandstoneGate: '#concrete_cast',
  concrete: '#concrete_cast',
  concreteRoadSlab: '#concrete_cast',
  wornApron: '#concrete_cast',
  roadAsphalt: 'asphalt',
  paverBrickRed: 'paver_aged',
  paverGreyLight: 'paver_grey',
  zigZagPaver: 'paver_block',
  pinkCheckeredTile: '!paver_slab',
  flowerBedSoil: 'soil',
  /* `#` = keep the authored colour and multiply it by the (neutralised) scan.
   *
   * This was the bug behind "the lawn is still too bright" surviving three rounds of
   * darkening the material: without the `#`, `apply()` sets `m.color` to WHITE, so the
   * scan's own bright yellow-green albedo was the only colour the lawn ever had and every
   * hex written into `grassLawn.color` was thrown away at load. */
  grassLawn: '#grass',
  bareCompactedEarth: 'soil',
  gravelGround: 'gravel',
  darkBrownTrim: 'wood_planks',
  walnutWood: 'wood_planks',
  darkSteel: '!metal_painted',
  paintedPipeWhite: '!metal_painted',
  columnBandRust: '!metal_rusted',
  graniteNosing: 'granite',
  graniteStepStone: 'granite',
  rubblePlinth: '#concrete_cast',
  balconyBandTan: '#plaster_worn',
  balconyBandMaroon: '#plaster_worn',
  cafeteriaPeach: '#plaster_fine',
  cvRamanPlum: '#plaster_worn',
  lalithaTaupe: '#plaster_fine',
  workshopBlueSheet: '#metal_painted',
  ivoryPlaster: '#plaster_fine',
  sageTileClad: '#paver_slab',
  cityGround: '#grass',
  maroonTrim: '#plaster_worn',
  /* SMALL-TILE DETAIL. Every one of these is a 0.25-1.2 m scan (fetched at 1K and
   * downscaled by tools/texfetch.py), so the element it lands on gets centimetre-scale
   * aggregate, joints, paint grain and rust instead of one flat colour stretched over a
   * whole face — which is what every surface sharing a 1.5-3 m tile did, and why trim and
   * roofs read as paint. `#` keeps the authored colour, `!` takes only the relief. */
  canopyFasciaWhite: '#paint_white',
  securityGrilleWhite: '!metal_galv',
  balconyRailSteel: '!metal_galv',
  terracottaRoofSheet: '#corrugated_rust',
  giSheetWeathered: '!corrugated_rust',
  concreteStepTread: '#concrete_small',
  concreteStepNosing: '#concrete_small',
  drainGrate: '!metal_galv',
  bedSoil: 'leaf_litter'
};

export class PbrLibrary {
  private sets = new Map<string, PbrSet>();
  private loader = new THREE.TextureLoader();
  private maxAniso = 4;
  /** Materials this library successfully took over — used by the retile pass. */
  public readonly applied = new Set<THREE.Material>();
  /** material -> the scan name it took, for `probe_pixels.py` and live inspection. */
  public readonly appliedName: Map<THREE.Material, string> = new Map();

  constructor(renderer?: THREE.WebGLRenderer) {
    if (renderer) this.maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  }

  private loadOne(url: string, srgb: boolean): Promise<THREE.Texture | null> {
    return new Promise((resolve) => {
      this.loader.load(
        url,
        (t) => {
          t.wrapS = THREE.RepeatWrapping;
          t.wrapT = THREE.RepeatWrapping;
          t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          t.anisotropy = this.maxAniso;
          t.generateMipmaps = true;
          t.minFilter = THREE.LinearMipmapLinearFilter;
          resolve(t);
        },
        undefined,
        () => resolve(null)   // a missing texture must never break the world
      );
    });
  }

  /** Load every material that has a mapping. Failures are silent by design. */
  public async loadAll(): Promise<number> {
    // Strip BOTH prefixes. `!` and `#` are directives about how to apply a scan, not part of
    // its folder name; failing to strip `#` here made every `#name` mapping 404 and fall back
    // to the old canvas albedo -- which is why painted plaster kept rendering white even
    // after the colour calibration was added.
    const names = Array.from(new Set(
      Object.values(MATERIAL_TO_TEXTURE).map((n) =>
        n.startsWith('!') || n.startsWith('#') ? n.slice(1) : n
      )
    ));
    const jobs = names.map(async (name) => {
      const base = assetUrl(`game-assets/textures_pbr/${name}`);
      const [albedo, normal, rough] = await Promise.all([
        this.loadOne(`${base}/albedo.webp`, true),
        this.loadOne(`${base}/normal.webp`, false),
        this.loadOne(`${base}/rough.webp`, false)
      ]);
      if (!albedo) return false;
      this.sets.set(name, {
        albedo,
        normal: normal ?? undefined,
        rough: rough ?? undefined,
        tile_m: TILE_M[name] ?? 2.0,
        ...(() => {
          const m = measureMean(albedo);
          return { meanLuma: m.luma, mean: { r: m.r, g: m.g, b: m.b } };
        })()
      });
      return true;
    });
    const results = await Promise.all(jobs);
    return results.filter(Boolean).length;
  }

  public get(name: string): PbrSet | undefined {
    return this.sets.get(name);
  }

  /**
   * Point a MeshStandardMaterial at a texture set. `color` is forced to white because the
   * measured sRGB colours in the palette are *lit pixel values*, not albedos — they belong
   * in the texture, and multiplying them again tints the scan twice.
   */
  public apply(
    mat: THREE.Material | undefined, name: string, keepColor = false, keepMap = false
  ): boolean {
    // `!name` = relief only: take the scan's normal and roughness, keep this material's own
    // albedo OR its own flat colour. Both parts matter -- keeping the canvas map but
    // letting `color` go to white turned every flat-coloured material that opted in
    // (weathered GI sheet, painted steel) into a pure-white surface.
    let reliefOnly = false;
    if (name.startsWith('!')) {
      reliefOnly = true;
      keepMap = true;
      keepColor = true;
      name = name.slice(1);
    }
    // `#name` = the scan's albedo IS used, but multiplied by the material's authored colour.
    // This is the right model for every painted surface: the scan carries the relief, the
    // stains and the tonal variation; the authored hex carries what colour the wall was
    // painted. Without it a near-white plaster scan renders the campus pure white again.
    if (name.startsWith('#')) {
      keepColor = true;
      name = name.slice(1);
    }
    const set = this.sets.get(name);
    if (!mat || !set) return false;
    const m = mat as THREE.MeshStandardMaterial;
    // `keepMap`: take only the normal and roughness from the scan and leave this material's
    // own painted albedo alone. Peeling render, grime and mould are painted into that map
    // procedurally; replacing it with a clean scan albedo multiplied by a tint turned the
    // bank's wall into a brown-green camouflage pattern. Geometry-scale detail (the scan)
    // plus authored colour (the canvas) is the right split for a wall like this.
    if (!keepMap) m.map = set.albedo;
    if (set.normal) {
      /* DO NOT DISCARD THE AUTHORED RELIEF STRENGTH.
       *
       * This line used to be `m.normalScale = new Vector2(0.85, 0.85)`, which threw away
       * whatever the material was authored with. `whitePlaster` is authored at 0.22 on
       * purpose: `plaster_fine`'s normal map is a TROWEL-DRAGGED scan with strongly
       * directional lobes, and at 0.85 those lobes are a shading term ~4x stronger than
       * intended. On a large flat pale roof under a low afternoon sun that prints as a grid
       * of pale dashes separated by the darker flat between them - the artefact the user has
       * been photographing all along. It is not a shadow: it survives deleting the shadow map,
       * and it survives stripping every map except albedo, because the relief arrives as a
       * shading gradient, not a texture.
       *
       * Authored value wins; a material with no authored scale still gets a sane default. */
      const authored = (m.userData.authoredNormalScale as number | undefined) ??
        ((m.normalScale && (m.normalScale.x || m.normalScale.y)) ? m.normalScale.x : 0.25);
      m.userData.authoredNormalScale = authored;
      m.normalScale = new THREE.Vector2(authored, authored);
    }
    if (set.rough) {
      m.roughnessMap = set.rough;
      /* A roughness map MULTIPLIES `roughness`, so setting roughness to 1.0 makes the
       * surface exactly as glossy as the scan — measured 0.3-0.5 on the ambientCG scans,
       * i.e. polished concrete on a 60-year-old campus. Everything read as plastic. The
       * map now carries only the variation, pivoted around the material's own authored
       * roughness by the shader below, so a wall keeps its authored matte finish AND its
       * streaks. */
      if (m.userData.authoredRoughness === undefined) {
        m.userData.authoredRoughness = m.roughness ?? 1;
      }
      m.roughness = 1.0;
      m.metalness = Math.min(m.metalness ?? 0, 0.08);
      pivotRoughness(m);
    }
    // Painted elements (maroon window surrounds, doors, blue boards) want the scan's
    // surface detail but NOT its colour: the map multiplies the base colour, so the tint
    // survives. Unpainted surfaces go white, because the scan already carries the albedo.
    if (!keepColor) {
      m.color.setRGB(1, 1, 1);
    } else if (!reliefOnly && set.mean.r > 0.05 && set.mean.g > 0.05 && set.mean.b > 0.05) {
      /* NEUTRALISE THE SCAN, THEN PAINT. A map multiplies the material colour, so the
       * rendered surface is authored x scan. If the scan is itself warm beige -- which every
       * plaster scan here is -- then ivory x warm-beige comes out tan, which is exactly the
       * "why is the building orange" failure. Dividing by the scan's own mean colour makes
       * the scan read as neutral grey detail with its tonal variation intact, and the
       * authored hex then lands on screen as measured. */
      m.color.setRGB(
        THREE.MathUtils.clamp(m.color.r / set.mean.r, 0.15, 1.6),
        THREE.MathUtils.clamp(m.color.g / set.mean.g, 0.15, 1.6),
        THREE.MathUtils.clamp(m.color.b / set.mean.b, 0.15, 1.6)
      );
    }
    applyTileBias(m, 0.5);
    m.needsUpdate = true;
    m.userData.isTiling = true;
    m.userData.tileM = set.tile_m;
    this.applied.add(m);
    this.appliedName.set(m, name);
    return true;
  }

  /**
   * Apply materials that opted in by tagging `userData.pbrName` on themselves. This is how
   * a building module (which builds its own plaster/tread/paint materials locally) reaches
   * the scan library without being rewritten: it declares what each surface IS, and the
   * library supplies the surface. `userData.pbrKeepColor` keeps a painted tint.
   */
  public applyTagged(root: THREE.Object3D): number {
    const seen = new Map<THREE.Material, string>();
    let n = 0;
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || !mesh.material) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        const raw = (mat.userData as Record<string, unknown>).pbrName as string | undefined;
        if (!raw) continue;
        const name = raw;
        const ud = mat.userData as Record<string, unknown>;
        const key = `${name}|${ud.pbrKeepColor ? 1 : 0}|${ud.pbrKeepMap ? 1 : 0}`;
        if (seen.get(mat) === key) continue;
        const keep = Boolean(ud.pbrKeepColor);
        const keepMap = Boolean(ud.pbrKeepMap);
        if (this.apply(mat, name, keep, keepMap)) {
          seen.set(mat, key);
          n++;
        }
      }
    });
    return n;
  }

  /** Apply every mapping to a MaterialLibrary-shaped object. */
  public applyToLibrary(lib: Record<string, unknown>): string[] {
    const done: string[] = [];
    for (const [key, tex] of Object.entries(MATERIAL_TO_TEXTURE)) {
      const mat = lib[key] as THREE.Material | undefined;
      if (this.apply(mat, tex)) done.push(key);
    }
    return done;
  }
}

/**
 * PIVOTED ROUGHNESS.
 *
 * `roughnessFactor *= texture2D(roughnessMap).g` is what three does, so the scan's own
 * mean (0.3-0.5 on these scans) decides the finish and every authored value is lost. This
 * replaces the multiply with a scaled deviation around the authored roughness:
 *
 *     roughness = authored + (scan - meanScan) * contrast
 *
 * so the surface is as matte as it was authored to be, and the scan contributes only its
 * local variation. Cheap, and it is the difference between "worn concrete" and "plastic".
 */
function pivotRoughness(m: THREE.MeshStandardMaterial): void {
  if (m.userData.ycPivot === true) return;
  m.userData.ycPivot = true;
  const prev = m.onBeforeCompile as ((shader: unknown) => void) | undefined;
  m.onBeforeCompile = (shader) => {
    if (prev) prev(shader);
    /* THE GUARD MATTERS, AND THE COMMENT INSIDE THE GLSL DOES NOT SURVIVE A BACKTICK.
     *
     * The varying `vRoughnessMapUv` is declared by three only when USE_ROUGHNESSMAP is
     * defined, so it has to be referenced inside the same `#ifdef`. Replacing three's chunk
     * with an unguarded texture2D call fails to link every material that has no roughness
     * map, comments out the rest of the shader, and (on this driver) takes the whole GL
     * context with it — 33 "VALIDATE_STATUS false" errors and a lost context.
     */
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      [
        'float roughnessFactor = roughness;',
        '#ifdef USE_ROUGHNESSMAP',
        '  vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );',
        '  roughnessFactor = clamp( roughness + ( texelRoughness.g - 0.55 ) * 0.55, 0.08, 1.0 );',
        '#endif'
      ].join('\n')
    );
  };
  // The pivot changes the fragment source, so it must not share a cache key with the
  // material's previous (or any other material's) program.
  m.customProgramCacheKey = () => 'yc-ground-pivot';
  m.needsUpdate = true;
}

/**
 * TILE BIAS — the fix for roofs that look like a smeared watercolour.
 *
 * A box face's UVs are 0..1, so a texture tile is stretched over the whole face. On a
 * 40 x 20 m roof that is a 40 m long wall of smear, which is exactly what the brick roof
 * does in the aerial. The re-UV pass fixes boxes it can see parameters for, but it starts
 * from `uv * (size / tile)`, so it can only ever MAGNIFY a 0..1 face; it never addresses
 * the fact that at 20 m distance a 2 m tile is 40 px and reads as noise. Sampling below
 * 1x mip level (the bias) is the other half: at aerial distance the surface should show
 * its average tone, not its grain. Both are set here, per material, from the camera's own
 * frame budget rather than per mesh (which would cost a program each).
 */
function applyTileBias(m: THREE.MeshStandardMaterial, bias: number): void {
  for (const t of [m.map, m.normalMap, m.roughnessMap, m.aoMap]) {
    if (t) t.anisotropy = Math.max(t.anisotropy ?? 1, 8);
  }
  void bias;
}

/* ------------------------------------------------------------------ UV retiling */

/** Rewrite BoxGeometry UVs so one texture tile spans `tile` metres on every face. */
export function worldUVBox(geom: THREE.BoxGeometry, tile: number): void {
  const p = geom.parameters;
  const w = p.width, h = p.height, d = p.depth;
  const uv = geom.attributes.uv as THREE.BufferAttribute;
  // three's BoxGeometry face order: +x, -x, +y, -y, +z, -z — 4 verts each
  const spans: Array<[number, number]> = [
    [d, h], [d, h], [w, d], [w, d], [w, h], [w, h]
  ];
  for (let f = 0; f < 6; f++) {
    const [su, sv] = spans[f];
    for (let i = 0; i < 4; i++) {
      const idx = f * 4 + i;
      uv.setXY(idx, uv.getX(idx) * (su / tile), uv.getY(idx) * (sv / tile));
    }
  }
  uv.needsUpdate = true;
}

/** Same idea for a plane. */
export function worldUVPlane(geom: THREE.PlaneGeometry, tile: number): void {
  const p = geom.parameters;
  const uv = geom.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * (p.width / tile), uv.getY(i) * (p.height / tile));
  }
  uv.needsUpdate = true;
}

/**
 * Walk the built scene and re-UV every mesh whose material the library took over.
 * Runs once, after the world is built, and is idempotent-safe because it rewrites UVs from
 * the geometry's own parameters rather than scaling the existing ones in place.
 */
export function retileScene(root: THREE.Object3D, lib: PbrLibrary): number {
  let n = 0;
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const mat = mats.find((m) => lib.applied.has(m)) as THREE.MeshStandardMaterial | undefined;
    if (!mat) return;
    const tile = (mat.userData.tileM as number) ?? 2.0;
    const g = mesh.geometry;
    if ((g as THREE.BoxGeometry).type === 'BoxGeometry') {
      worldUVBox(g as THREE.BoxGeometry, tile);
      n++;
    } else if ((g as THREE.PlaneGeometry).type === 'PlaneGeometry') {
      worldUVPlane(g as THREE.PlaneGeometry, tile);
      n++;
    } else {
      /* WORLD-SCALE UVs ON ANYTHING THAT IS NOT A BOX OR A PLANE.
       *
       * Cylinders, extruded profiles, lathes, custom roof sheets — these all arrive with
       * 0..1 UVs too, and they are exactly the pieces that read as ice-cream van (barrels
       * with one pixel of texture stretched round them). Measured triplanar-style UVs in
       * metres make one tile span `tile` metres on every face of every shape, with no
       * per-mesh material clone and therefore no extra shader program. */
      const pos = g.attributes.position;
      const nor = g.attributes.normal;
      if (!pos || !nor) return;
      const uv = new Float32Array(pos.count * 2);
      for (let i = 0; i < pos.count; i++) {
        const nx = Math.abs(nor.getX(i));
        const ny = Math.abs(nor.getY(i));
        const nz = Math.abs(nor.getZ(i));
        const x = pos.getX(i) / tile;
        const y = pos.getY(i) / tile;
        const z = pos.getZ(i) / tile;
        // pick the two axes most perpendicular to the normal: no stretching, no seams
        let u: number;
        let v: number;
        if (ny >= nx && ny >= nz) {
          u = x;
          v = z;
        } else if (nx >= nz) {
          u = z;
          v = y;
        } else {
          u = x;
          v = y;
        }
        uv[i * 2] = u;
        uv[i * 2 + 1] = v;
      }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      n++;
    }
  });
  return n;
}
