import * as THREE from 'three';
import { assetUrl } from '../config/assets';
import { MaterialLibrary } from './MaterialLibrary';

export type TreeSpecies = 'neem' | 'peepal' | 'gulmohar' | 'ashoka' | 'palm' | 'ficus_topiary';

/**
 * Which foliage card atlas each species draws from.
 *
 * The cards are composed by `tools/make_leaf_cards.py` out of the CC0 Poly Haven leaf
 * atlases (`tree_small_02`, `jacaranda_tree`, `island_tree_01`) — see
 * `tools/fetch_tree_assets.py`. Before this, every canopy was eleven displaced spheres of
 * flat green, which read as a pile of green rocks from any distance.
 *
 * Cards win on cost as well: a 26-card canopy is ~52 triangles against ~2,900 for the
 * blobs, so the whole campus forest is cheaper AND looks like foliage.
 */
const CARD_SOURCE: Record<TreeSpecies, string> = {
  neem: 'neem',
  peepal: 'peepal',
  gulmohar: 'gulmohar',
  ashoka: 'neem',
  palm: 'neem',
  ficus_topiary: 'neem'
};

interface SpeciesProfile {
  trunkH: number;
  trunkR: number;
  crownLobes: number;
  spread: number;
  height: number;
  hue: number;
  sat: number;
  light: number;
  /** Leaf tint variance between trees of this species */
  variance: number;
  barkHue: number;
  /** Show the painted white + terracotta band on the trunk base (Indian campus habit) */
  painted: boolean;
  flowerColor?: number;
}

// COLOUR NOTE: these hue/sat/light triples go through THREE.Color.setHSL(), whose
// components end up as LINEAR albedo. The original values (light 0.12–0.18) were
// authored as if they were sRGB display colours, so every canopy rendered as a
// near-black blob — the "black circles" in the aerials. Lightness is raised ~0.14
// across the board and saturation eased, which puts the linear albedo where real
// foliage sits.
const PROFILES: Record<TreeSpecies, SpeciesProfile> = {
  // Broad leafy canopy, mid-dark green — the dominant campus tree
  neem: {
    trunkH: 3.4, trunkR: 0.3, crownLobes: 7, spread: 2.5, height: 2.1,
    hue: 0.29, sat: 0.46, light: 0.30, variance: 0.05, barkHue: 0.08, painted: true
  },
  // Very large banyan-like crown, darker and wider
  peepal: {
    trunkH: 3.9, trunkR: 0.42, crownLobes: 9, spread: 3.3, height: 2.4,
    hue: 0.31, sat: 0.44, light: 0.27, variance: 0.045, barkHue: 0.07, painted: true
  },
  // Flamboyant tree: lighter feathery crown + orange-red blossom patches
  gulmohar: {
    trunkH: 3.1, trunkR: 0.26, crownLobes: 8, spread: 3.0, height: 1.9,
    hue: 0.26, sat: 0.44, light: 0.33, variance: 0.06, barkHue: 0.05, painted: true,
    flowerColor: 0xd9481f
  },
  // Tall narrow columnar roadside tree, deep green
  ashoka: {
    trunkH: 3.0, trunkR: 0.2, crownLobes: 5, spread: 1.35, height: 3.6,
    hue: 0.33, sat: 0.48, light: 0.27, variance: 0.04, barkHue: 0.06, painted: true
  },
  // Coconut / royal palm — bare ringed trunk, fronds on top
  palm: {
    trunkH: 6.2, trunkR: 0.19, crownLobes: 9, spread: 1.9, height: 0.55,
    hue: 0.27, sat: 0.44, light: 0.32, variance: 0.04, barkHue: 0.09, painted: false
  },
  // Manicured ficus topiary balls — used along the library garden & forecourts
  ficus_topiary: {
    trunkH: 1.6, trunkR: 0.14, crownLobes: 4, spread: 1.05, height: 1.0,
    hue: 0.30, sat: 0.44, light: 0.29, variance: 0.03, barkHue: 0.07, painted: false
  }
};

export interface TreePlacement {
  x: number;
  z: number;
  species: TreeSpecies;
  /** 0.75 – 1.35 typical */
  scale?: number;
  /** Radians */
  rotation?: number;
}

export class VegetationLibrary {
  private mats: MaterialLibrary;
  private geometries = new Map<string, THREE.BufferGeometry>();
  private trunkGeometries = new Map<TreeSpecies, THREE.BufferGeometry>();
  private foliageMat: THREE.MeshStandardMaterial;
  private cardTextures = new Map<string, THREE.Texture>();
  private cardMats = new Map<TreeSpecies, THREE.MeshStandardMaterial>();

  constructor(mats: MaterialLibrary) {
    this.mats = mats;
    this.foliageMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.0,
      flatShading: false
    });
  }

  /**
   * One alpha-tested foliage material per species, backed by the composed leaf card.
   * `alphaTest` (not `transparent`) on purpose: cut-out foliage must still write depth, or
   * every leaf sorts against every other leaf and the canopy turns into a flickering mess.
   */
  private getCardMaterial(species: TreeSpecies): THREE.MeshStandardMaterial {
    const cached = this.cardMats.get(species);
    if (cached) return cached;

    const folder = CARD_SOURCE[species];
    let tex = this.cardTextures.get(folder);
    if (!tex) {
      tex = new THREE.TextureLoader().load(
        assetUrl(`game-assets/props/trees/${folder}/card.png`)
      );
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      this.cardTextures.set(folder, tex);
    }

    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      vertexColors: true,
      alphaTest: 0.48,
      side: THREE.DoubleSide,
      roughness: 0.92,
      metalness: 0.0
    });
    this.cardMats.set(species, mat);
    return mat;
  }

  /** Deterministic pseudo-random so the campus looks the same every load but never uniform. */
  private rand(seed: number): number {
    const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  /**
   * ALPHA-CARD CANOPY.
   *
   * Fibonacci-sphere of crossed leaf cards, squashed to the species' crown proportions,
   * plus a handful of interior cards so the crown is not hollow when you walk under it.
   * Each card faces roughly outward with a random roll, and carries vertex colours that
   * darken toward the underside of the crown — the two cues that make a stack of flat
   * quads read as a canopy rather than a billboard.
   */
  private buildCanopyGeometry(
    species: TreeSpecies,
    profile: SpeciesProfile,
    variant: number
  ): THREE.BufferGeometry {
    const parts: THREE.BufferGeometry[] = [];
    const seed = variant * 37 + species.length * 11;
    const crownY = profile.trunkH + profile.height * 0.62;
    const rx = profile.spread * (species === 'ashoka' ? 0.62 : 1.0);
    const ry = profile.height * (species === 'ashoka' ? 1.3 : 1.0);

    // WHY CLUMPS, NOT A SPHERE. Cards spread evenly over one sphere of radius R produce a
    // silhouette that is, exactly, a circle — which is why the first card version read as
    // "weirdly circled trees" from the air. Real crowns are 3-6 overlapping leaf masses at
    // different heights and radii, so that is what is built: each clump gets its own
    // centre, its own radius, and its own card fan, and the clumps drift outward from the
    // crown axis at uneven angles.
    /* MORE, SMALLER, DENSER CLUMPS.
     *
     * From above, the crowns read as flat green discs with visible gaps: five to seven clumps
     * of seventeen cards leaves holes big enough to see the sky through, and a hole in a
     * canopy is far more noticeable from a rooftop than from the ground. Eight to eleven
     * tighter clumps with more cards overlap into a solid crown, which is what a neem or a
     * peepal actually looks like from above — and the extra triangles are foliage cards, the
     * cheapest geometry in the scene (one instanced draw call per species). */
    const clumps = species === 'palm' ? 9 : 8 + Math.floor(this.rand(seed * 1.7) * 4);
    const Z = new THREE.Vector3(0, 0, 1);
    const tint = new THREE.Color();
    const cardsPerClump = species === 'palm' ? 14 : 24;

    for (let c = 0; c < clumps; c++) {
      // clump centre: random angle, radius biased to the outside, vertical spread wide
      const ang = (c / clumps) * Math.PI * 2 + this.rand(c * 3.1 + seed) * 0.9;
      const out = 0.34 + 0.52 * this.rand(c * 5.3 + seed);       // 0.34..0.86 of rx
      const up = (this.rand(c * 7.7 + seed) - 0.5) * 1.75;      // -0.88..+0.88 of ry
      const ccx = Math.cos(ang) * rx * out;
      const ccz = Math.sin(ang) * rx * out;
      const ccy = crownY + up * ry * 0.52;
      const cR = (species === 'ashoka' ? 0.8 : 0.66) * (0.78 + 0.5 * this.rand(c * 9.1 + seed));

      for (let i = 0; i < cardsPerClump; i++) {
        // RANDOM direction, not a lattice: the lattice was the other half of the "ball"
        // look, because even coverage means an even horizon.
        const u = this.rand(c * 31 + i * 7.3 + seed) * 2 - 1;
        const th = this.rand(c * 17 + i * 3.7 + seed) * Math.PI * 2;
        const rr = Math.sqrt(Math.max(0, 1 - u * u));
        const dir = new THREE.Vector3(rr * Math.cos(th), u * 0.82, rr * Math.sin(th));

        // droop: cards low in the clump hang down as well as out, which is what gives a
        // ficus its ragged underside
        if (dir.y < -0.35) dir.y *= 1.25;

        // Cards sit through the clump volume, not on a thin shell. On the shell they all
        // presented edge-on to a camera looking down, which is why the crowns read as a
        // handful of loose ribbons from the air instead of a mass of leaves.
        const shell = 0.42 + 0.5 * this.rand(c * 13 + i * 2.9 + seed);
        const pos = new THREE.Vector3(
          ccx + dir.x * cR * profile.spread * shell,
          ccy + dir.y * cR * profile.height * 0.78 * shell,
          ccz + dir.z * cR * profile.spread * shell
        );

        /* RANDOM CARD ORIENTATION, WEAKLY BIASED OUTWARD.
         *
         * A card whose normal is exactly the direction it was pushed along is only visible
         * from straight outside — from any other angle it is an edge, i.e. a gap. Mixing the
         * outward direction with a random one keeps a slight outward tendency while making
         * every card face a different way, so the crown stays opaque from above, from the
         * side and from below. */
        const rnd = new THREE.Vector3(
          this.rand(c * 41 + i * 9.7 + seed) - 0.5,
          this.rand(c * 43 + i * 11.3 + seed) - 0.5,
          this.rand(c * 47 + i * 13.9 + seed) - 0.5
        );
        const facing = dir.clone().normalize().multiplyScalar(0.55).add(rnd.multiplyScalar(0.9));
        if (facing.lengthSq() < 1e-6) facing.set(0, 1, 0);
        const q = new THREE.Quaternion().setFromUnitVectors(Z, facing.normalize());
        q.multiply(
          new THREE.Quaternion().setFromAxisAngle(Z, this.rand(c * 11 + i * 5.5 + seed) * Math.PI * 2)
        );

        const size = 1.7 * (0.72 + 0.6 * this.rand(c * 19 + i * 4.1 + seed));
        const plane = new THREE.PlaneGeometry(1, 1, 1, 1);
        plane.applyMatrix4(
          new THREE.Matrix4().compose(
            pos,
            q,
            new THREE.Vector3(
              size * profile.spread * 0.34,
              size * profile.spread * 0.30,
              1
            )
          )
        );

        // underside of the crown darker, top lighter, plus per-card jitter
        const hFrac = THREE.MathUtils.clamp(
          (pos.y - profile.trunkH) / Math.max(0.001, profile.height * 1.7),
          0,
          1
        );
        const jitter = (this.rand(c * 23 + i * 6.3 + seed) - 0.5) * profile.variance * 3.4;
        // Deeper shade under the crown and a warmer highlight on top: a canopy lit evenly
        // from every side is the other half of the "painted green blob" look.
        const lum = 0.44 + hFrac * 0.78 + jitter;
        tint.setRGB(lum * 1.04, lum * (1 + jitter * 0.55), lum * 0.88);
        const colors = new Float32Array(4 * 3);
        for (let v = 0; v < 4; v++) {
          colors[v * 3] = tint.r;
          colors[v * 3 + 1] = tint.g;
          colors[v * 3 + 2] = tint.b;
        }
        plane.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        parts.push(plane);
      }
    }

    // A couple of cards through the middle so the crown is not hollow from underneath.
    for (let i = 0; i < 5; i++) {
      const dir = new THREE.Vector3(
        this.rand(i * 2.3 + seed) - 0.5,
        this.rand(i * 4.1 + seed) * 0.6 - 0.1,
        this.rand(i * 6.7 + seed) - 0.5
      ).normalize();
      const pos = new THREE.Vector3(dir.x * rx * 0.28, crownY + dir.y * ry * 0.28, dir.z * rx * 0.28);
      const q = new THREE.Quaternion().setFromUnitVectors(Z, dir);
      const size = profile.spread * 0.7;
      const plane = new THREE.PlaneGeometry(1, 1, 1, 1);
      plane.applyMatrix4(
        new THREE.Matrix4().compose(pos, q, new THREE.Vector3(size, size * 0.85, 1))
      );
      const colors = new Float32Array(4 * 3).fill(0.4);
      plane.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      parts.push(plane);
    }

    return this.merge(parts);
  }

  private buildTrunkGeometry(species: TreeSpecies, profile: SpeciesProfile, variant: number): THREE.BufferGeometry {
    const parts: THREE.BufferGeometry[] = [];
    const main = new THREE.CylinderGeometry(
      profile.trunkR * (species === 'palm' ? 0.85 : 0.62),
      profile.trunkR,
      profile.trunkH,
      9,
      1
    );
    main.translate(0, profile.trunkH * 0.5, 0);
    parts.push(main);

    // Palms: ringed trunk, no branching. Others: 2-4 forked boughs.
    if (species === 'palm') {
      for (let i = 0; i < 7; i++) {
        const ring = new THREE.CylinderGeometry(profile.trunkR * 1.18, profile.trunkR * 1.18, 0.09, 10);
        ring.translate(0, 0.7 + i * 0.78, 0);
        parts.push(ring);
      }
    } else {
      const boughs = species === 'ashoka' ? 2 : 3;
      for (let i = 0; i < boughs; i++) {
        const ang = (i / boughs) * Math.PI * 2 + variant;
        const len = profile.trunkH * (0.42 + 0.2 * this.rand(i + variant));
        const bough = new THREE.CylinderGeometry(profile.trunkR * 0.34, profile.trunkR * 0.62, len, 7);
        bough.translate(0, len * 0.5, 0);
        bough.rotateZ(0.42 + 0.22 * this.rand(i * 3 + variant));
        bough.rotateY(ang);
        bough.translate(0, profile.trunkH * (0.72 + 0.16 * this.rand(i * 5 + variant)), 0);
        parts.push(bough);
      }
    }
    const merged = this.merge(parts);
    /* REBUILD THE V COORDINATE FROM HEIGHT.
     *
     * The bark map is a vertical gradient: grey-brown bark over the top 88% and a short
     * lime-washed band at the bottom 12%. Each cylinder in this mesh carries its own UVs, so
     * after merging, EVERY bough got its own "bottom 12%" painted white — the trunks came out
     * looking like striped bamboo. V is therefore recomputed from the vertex's height along
     * the whole trunk, so the lime band only ever lands at the base, where it belongs. */
    const pos = merged.attributes.position;
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uv[i * 2] = (Math.atan2(pos.getZ(i), pos.getX(i)) / (Math.PI * 2)) * 3;
      uv[i * 2 + 1] = THREE.MathUtils.clamp(pos.getY(i) / Math.max(0.001, profile.trunkH), 0, 1);
    }
    merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return merged;
  }

  private getCanopy(species: TreeSpecies, variant: number): THREE.BufferGeometry {
    const key = `${species}|${variant}`;
    let g = this.geometries.get(key);
    if (!g) {
      g = this.buildCanopyGeometry(species, PROFILES[species], variant);
      this.geometries.set(key, g);
    }
    return g;
  }

  private getTrunk(species: TreeSpecies, variant: number): THREE.BufferGeometry {
    let g = this.trunkGeometries.get(species);
    if (!g) {
      g = this.buildTrunkGeometry(species, PROFILES[species], variant);
      this.trunkGeometries.set(species, g);
    }
    return g;
  }

  /**
   * Instanced forest: groups placements by species + variant so a campus of ~180 trees
   * costs only a handful of draw calls while every tree still differs in species,
   * silhouette, hue, height and rotation.
   */
  public plant(root: THREE.Group, placements: TreePlacement[]): { count: number; species: number } {
    const buckets = new Map<string, TreePlacement[]>();
    for (const p of placements) {
      const variant = Math.floor(this.rand(p.x * 0.37 + p.z * 0.71) * 3);
      const key = `${p.species}|${variant}`;
      const arr = buckets.get(key) ?? [];
      arr.push(p);
      buckets.set(key, arr);
    }

    const dummy = new THREE.Object3D();
    const speciesSeen = new Set<TreeSpecies>();

    for (const [key, list] of buckets) {
      const [speciesRaw, variantRaw] = key.split('|');
      const species = speciesRaw as TreeSpecies;
      const variant = Number(variantRaw);
      speciesSeen.add(species);

      const canopyGeo = this.getCanopy(species, variant);
      const trunkGeo = this.getTrunk(species, variant);

      const cardMat = this.getCardMaterial(species);
      const canopy = new THREE.InstancedMesh(canopyGeo, cardMat, list.length);
      /* IS THE LEAF CARD GETTING AN ALPHA-TESTED DEPTH PASS?
       *
       * `?nofoliageshadow=1` turns the canopy's castShadow off. Comparing that frame against
       * the normal one says whether the large soft blobs on the ground are the canopies
       * casting their full card envelope (alpha test lost in the depth pass) or something
       * else entirely. */
      canopy.castShadow = new URLSearchParams(location.search).get('nofoliageshadow') !== '1';
      /* THE CANOPY NEEDS ITS OWN DEPTH MATERIAL, OR IT CASTS NOTHING.
       *
       * Zeroing `castShadow` on the canopies produced a frame whose ground was BYTE
       * IDENTICAL to the normal one: the only pixels that changed were the sky and the
       * trunks. So the canopies were submitted to the shadow pass and wrote no depth at
       * all. The cause is alpha test: a depth pass cannot inherit `alphaTest` and the card
       * texture reliably through three's shared depth material, and when it does not, every
       * fragment is discarded. An explicit `MeshDepthMaterial` carrying the same map, the
       * same alpha threshold and the same DoubleSide flag is the documented fix — and it is
       * what turns a tree from a trunk with a small shadow into a canopy with dappled light
       * underneath, which is most of what "a real campus" looks like from the air.
       */
      /* `alphaMap`, NOT `map`. MeshDepthMaterial's alpha test reads `alphaMap` — its `map`
       * slot is not what the depth shader samples for coverage, so putting the leaf texture
       * there leaves `alphaTest` with nothing to test and the pass either discards every
       * fragment or writes the whole quad. This is the documented way to make foliage cast
       * a cut-out shadow. */
      /* AND THE CUT-OUT CANNOT HAVE SOLID LEAVES INSIDE IT.
       *
       * A leaf card passes alpha test wherever the texture is opaque, and inside a crown that
       * is most of the card area: the depth map ends up with the crown's full envelope in it
       * rather than a broken lattice of leaves, so the ground underneath goes uniformly dark
       * and the patch on the lawn has the crown's outline instead of its gaps. Raising the
       * depth threshold means only the densest overlapping leaf mass writes depth, which is
       * exactly what blocks light in a real tree; the rest of the card lets light through and
       * the result is the soft, mottled shade the footage shows under these trees.
       */
      canopy.customDepthMaterial = new THREE.MeshDepthMaterial({
        depthPacking: THREE.RGBADepthPacking,
        alphaMap: cardMat.map,
        alphaTest: Number(new URLSearchParams(location.search).get('leafdepth') ?? 0.78),
        side: THREE.DoubleSide
      });
      /* WHY THE SHADE STILL READ AS A BLOB, AND WHY THE FIX IS NOT HERE.
       *
       * The canopy depth map is a leaf cut-out at 9 cm per texel, so the shadow it prints has
       * a hard, ragged silhouette: solid dark, no penumbra. Real crown shade is a soft mass
       * several metres wide at the edges, and that difference — plus the sun's shadow
       * strength — is what makes the patch read as shade instead of as a stain. Softness is
       * set once on the light (`shadow.radius`/`blurSamples` under VSM) and strength once on
       * `shadow.intensity`; adding per-material defines here just forked the depth shader and
       * broke program linking. Nothing per-material is needed.
       */
      canopy.receiveShadow = true;
      canopy.instanceColor = null;
      /* An InstancedMesh's bounding volume is its BASE GEOMETRY's, which is one leaf card
       * near the origin. Left as-is, three culls the entire forest out of any frustum that
       * does not contain that one card — which is exactly what a 380 m shadow camera
       * centred on the player does not. */
      canopy.computeBoundingSphere();
      canopy.frustumCulled = false;

      const trunk = new THREE.InstancedMesh(trunkGeo, this.mats.treeBarkPainted, list.length);
      trunk.castShadow = true;
      trunk.receiveShadow = true;

      list.forEach((p, i) => {
        const s = p.scale ?? 0.9 + this.rand(p.x * 1.7 + p.z * 2.3) * 0.42;
        dummy.position.set(p.x, 0, p.z);
        dummy.rotation.set(0, p.rotation ?? this.rand(p.x + p.z) * Math.PI * 2, 0);
        dummy.scale.set(s, s * (0.92 + this.rand(p.z * 0.9) * 0.24), s);
        dummy.updateMatrix();
        canopy.setMatrixAt(i, dummy.matrix);
        trunk.setMatrixAt(i, dummy.matrix);
      });
      canopy.instanceMatrix.needsUpdate = true;
      trunk.instanceMatrix.needsUpdate = true;
      root.add(canopy, trunk);
    }

    return { count: placements.length, species: speciesSeen.size };
  }

  // ------------------------------------------------------------------ shrubs

  // ---------------------------------------------------------------- hedges

  private hedgeMatCache: THREE.MeshStandardMaterial | null = null;

  /**
   * Procedural clipped-hedge material: a mottled leaf canvas (used as both
   * colour and bump) so hedges read as vegetation instead of a painted green
   * slab. Generated once and shared, so it still batches to one draw call.
   */
  public getHedgeMaterial(): THREE.MeshStandardMaterial {
    if (this.hedgeMatCache) return this.hedgeMatCache;

    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const g = c.getContext('2d')!;

    // Base: deep shaded green
    g.fillStyle = '#1f3d18';
    g.fillRect(0, 0, 256, 256);

    // Leaf litter: many small ellipses in a spread of greens, denser at the top
    const rnd = (n: number) => {
      const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
      return v - Math.floor(v);
    };
    for (let i = 0; i < 2600; i++) {
      const x = rnd(i * 1.7) * 256;
      const y = rnd(i * 2.3) * 256;
      const shade = rnd(i * 3.1);
      const r = 30 + shade * 55;
      const gg = 70 + shade * 95;
      const b = 18 + shade * 40;
      g.fillStyle = `rgba(${r | 0},${gg | 0},${b | 0},${0.45 + rnd(i * 5.9) * 0.5})`;
      g.beginPath();
      g.ellipse(x, y, 1.6 + rnd(i * 7.3) * 3.4, 1.0 + rnd(i * 9.1) * 2.2, rnd(i * 11.3) * Math.PI, 0, Math.PI * 2);
      g.fill();
    }
    // A few darker gaps for depth
    for (let i = 0; i < 260; i++) {
      g.fillStyle = `rgba(10,22,8,${0.3 + rnd(i * 13) * 0.4})`;
      g.beginPath();
      g.arc(rnd(i * 17.1) * 256, rnd(i * 19.3) * 256, 1.5 + rnd(i * 23) * 3, 0, Math.PI * 2);
      g.fill();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 2);
    tex.colorSpace = THREE.SRGBColorSpace;

    this.hedgeMatCache = new THREE.MeshStandardMaterial({
      map: tex,
      bumpMap: tex,
      bumpScale: 0.35,
      color: 0x8fae72,
      roughness: 0.94,
      metalness: 0.0
    });
    return this.hedgeMatCache;
  }

  /**
   * Builds one hedge run geometry in local space along +X, centred on the origin.
   * Vertices are noise-displaced and swept inward at the top so the silhouette
   * looks clipped by hand rather than extruded.
   */
  public makeHedgeGeometry(len: number, h: number, w: number): THREE.BufferGeometry {
    const segX = Math.max(2, Math.min(48, Math.round(len / 0.5)));
    const geo = new THREE.BoxGeometry(len, h, w, segX, 2, 2);
    const pos = geo.attributes.position;
    const halfW = w * 0.5;
    const halfH = h * 0.5;

    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);

      const t = (y + halfH) / h;                  // 0 at base, 1 at top
      const grain = Math.sin(x * 2.7) * 0.5 + Math.sin(x * 6.1 + z * 3.3) * 0.5;
      const noise = Math.sin(x * 3.9 + y * 5.1) * Math.cos(z * 4.7 + x * 1.3);

      // Taper toward the top so the hedge is wider at its base
      const taper = 1.0 - 0.22 * t;
      z *= taper;

      // Only push outward on the side walls; keep top/bottom clean
      const outward = Math.abs(z) > halfW * taper * 0.75 ? 1 : 0;
      if (outward) z += Math.sign(z) * noise * 0.045;

      // Slightly uneven height along the run
      if (t > 0.5) y += grain * 0.035;

      pos.setXYZ(i, x, y, z);
    }
    geo.computeVertexNormals();
    return geo;
  }

  /** Low clipped hedge along a line, from (x0,z0) to (x1,z1). */
  public hedge(root: THREE.Group, x0: number, z0: number, x1: number, z1: number, h = 0.75, w = 0.9): void {
    const len = Math.hypot(x1 - x0, z1 - z0);
    if (len < 0.4) return;
    const m = new THREE.Mesh(this.makeHedgeGeometry(len, h, w), this.getHedgeMaterial());
    m.position.set((x0 + x1) * 0.5, h * 0.5, (z0 + z1) * 0.5);
    m.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
    m.castShadow = true;
    m.receiveShadow = true;
    root.add(m);
  }

  /** Flower bed: soil bed + low kerb + colour patches (marigold / bougainvillea). */
  public flowerBed(root: THREE.Group, rect: [number, number, number, number], seed = 1): void {
    const [x0, z0, x1, z1] = rect;
    const w = x1 - x0;
    const d = z1 - z0;
    const soil = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, d), this.mats.flowerBedSoil);
    soil.position.set((x0 + x1) * 0.5, 0.08, (z0 + z1) * 0.5);
    soil.receiveShadow = true;
    root.add(soil);

    const palette = [0xf59e0b, 0xdc2626, 0xe11d48, 0xfcd34d, 0xc026d3];
    const count = Math.max(6, Math.floor((w * d) / 1.1));
    const blossoms = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.19, 0),
      new THREE.MeshStandardMaterial({ roughness: 0.7, vertexColors: false }),
      count
    );
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const px = x0 + 0.35 + this.rand(i * 3 + seed) * (w - 0.7);
      const pz = z0 + 0.35 + this.rand(i * 7 + seed) * (d - 0.7);
      dummy.position.set(px, 0.24 + this.rand(i) * 0.1, pz);
      const s = 0.7 + this.rand(i * 13) * 0.7;
      dummy.scale.set(s, s * 0.8, s);
      dummy.rotation.set(0, this.rand(i * 5) * 3, 0);
      dummy.updateMatrix();
      blossoms.setMatrixAt(i, dummy.matrix);
      blossoms.setColorAt(i, new THREE.Color(palette[i % palette.length]));
    }
    blossoms.instanceMatrix.needsUpdate = true;
    if (blossoms.instanceColor) blossoms.instanceColor.needsUpdate = true;
    root.add(blossoms);
  }

  private merge(geoms: THREE.BufferGeometry[]): THREE.BufferGeometry {
    let vTotal = 0;
    let iTotal = 0;
    for (const g of geoms) {
      vTotal += g.attributes.position.count;
      iTotal += g.index ? g.index.count : g.attributes.position.count;
    }
    const positions = new Float32Array(vTotal * 3);
    const normals = new Float32Array(vTotal * 3);
    const uvs = new Float32Array(vTotal * 2);
    const colors = new Float32Array(vTotal * 3);
    const indices = new Uint32Array(iTotal);

    let vOff = 0;
    let iOff = 0;
    for (const g of geoms) {
      const pos = g.attributes.position;
      const nor = g.attributes.normal;
      const uv = g.attributes.uv;
      const col = g.attributes.color;
      for (let i = 0; i < pos.count; i++) {
        const vi = vOff + i;
        positions[vi * 3] = pos.getX(i);
        positions[vi * 3 + 1] = pos.getY(i);
        positions[vi * 3 + 2] = pos.getZ(i);
        if (nor) {
          normals[vi * 3] = nor.getX(i);
          normals[vi * 3 + 1] = nor.getY(i);
          normals[vi * 3 + 2] = nor.getZ(i);
        }
        if (uv) {
          uvs[vi * 2] = uv.getX(i);
          uvs[vi * 2 + 1] = uv.getY(i);
        }
        if (col) {
          colors[vi * 3] = col.getX(i);
          colors[vi * 3 + 1] = col.getY(i);
          colors[vi * 3 + 2] = col.getZ(i);
        } else {
          colors[vi * 3] = 0.5;
          colors[vi * 3 + 1] = 0.5;
          colors[vi * 3 + 2] = 0.5;
        }
      }
      if (g.index) {
        for (let i = 0; i < g.index.count; i++) indices[iOff + i] = g.index.getX(i) + vOff;
        iOff += g.index.count;
      } else {
        for (let i = 0; i < pos.count; i++) indices[iOff + i] = vOff + i;
        iOff += pos.count;
      }
      vOff += pos.count;
    }

    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    out.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    out.setIndex(new THREE.BufferAttribute(indices, 1));
    return out;
  }
}
