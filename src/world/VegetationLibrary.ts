import * as THREE from 'three';
import { MaterialLibrary } from './MaterialLibrary';

export type TreeSpecies = 'neem' | 'peepal' | 'gulmohar' | 'ashoka' | 'palm' | 'ficus_topiary';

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

  constructor(mats: MaterialLibrary) {
    this.mats = mats;
    this.foliageMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.0,
      flatShading: false
    });
  }

  /** Deterministic pseudo-random so the campus looks the same every load but never uniform. */
  private rand(seed: number): number {
    const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  private buildCanopyGeometry(profile: SpeciesProfile, variant: number): THREE.BufferGeometry {
    const parts: THREE.BufferGeometry[] = [];
    const lobes = profile.crownLobes;
    for (let i = 0; i < lobes; i++) {
      const a = (i / lobes) * Math.PI * 2 + variant * 0.7;
      // Outer lobes sit lower and wider, inner ones pile up on top
      const ringT = i / lobes;
      const radial = profile.spread * (0.45 + 0.55 * Math.cos(ringT * Math.PI * 0.9)) * (0.72 + 0.5 * this.rand(i + variant * 13));
      const ox = Math.cos(a) * radial * (0.6 + 0.5 * this.rand(i * 3 + variant));
      const oz = Math.sin(a) * radial * (0.6 + 0.5 * this.rand(i * 5 + variant));
      const oy = profile.trunkH + profile.height * (0.35 + 0.62 * this.rand(i * 7 + variant));
      const rx = profile.spread * (0.52 + 0.34 * this.rand(i * 11 + variant));
      const ry = rx * (0.62 + 0.45 * this.rand(i * 17 + variant));

      const sph = new THREE.SphereGeometry(1, 14, 11);
      const pos = sph.attributes.position;
      const colors = new Float32Array(pos.count * 3);
      const col = new THREE.Color();
      for (let v = 0; v < pos.count; v++) {
        let vx = pos.getX(v);
        let vy = pos.getY(v);
        let vz = pos.getZ(v);
        // Noisy displacement so no two canopies are identical blobs
        const ripple =
          1.0 +
          0.16 * Math.sin(vx * 4.3 + oz + variant) * Math.cos(vz * 3.9 + ox) +
          0.07 * Math.sin(vy * 9.0 + ox);
        vx = vx * rx * ripple + ox;
        vy = vy * ry * ripple + oy;
        vz = vz * rx * ripple + oz;
        pos.setXYZ(v, vx, vy, vz);

        // Sunlit top -> shaded underside, plus per-tree hue variance
        const sun = THREE.MathUtils.clamp((vy - profile.trunkH) / (profile.height * 1.6), 0, 1);
        const hueVar = (this.rand(variant * 31 + i) - 0.5) * profile.variance;
        col.setHSL(
          profile.hue + hueVar,
          profile.sat - sun * 0.05,
          profile.light + sun * 0.09
        );
        colors[v * 3] = col.r;
        colors[v * 3 + 1] = col.g;
        colors[v * 3 + 2] = col.b;
      }
      sph.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      sph.computeVertexNormals();
      parts.push(sph);

      // Gulmohar blossom clusters hugging the crown edge
      if (profile.flowerColor !== undefined && i % 2 === 0) {
        const flowerSph = new THREE.SphereGeometry(rx * 0.42, 8, 6);
        const fpos = flowerSph.attributes.position;
        const fcol = new Float32Array(fpos.count * 3);
        const fc = new THREE.Color(profile.flowerColor);
        for (let v = 0; v < fpos.count; v++) {
          const jitter = 0.86 + 0.3 * this.rand(v + i * 9);
          fpos.setXYZ(
            v,
            fpos.getX(v) * jitter + ox + rx * 0.4,
            fpos.getY(v) * jitter + oy + ry * 0.3,
            fpos.getZ(v) * jitter + oz - rx * 0.3
          );
          fcol[v * 3] = fc.r;
          fcol[v * 3 + 1] = fc.g;
          fcol[v * 3 + 2] = fc.b;
        }
        flowerSph.setAttribute('color', new THREE.BufferAttribute(fcol, 3));
        flowerSph.computeVertexNormals();
        parts.push(flowerSph);
      }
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
    return this.merge(parts);
  }

  private getCanopy(species: TreeSpecies, variant: number): THREE.BufferGeometry {
    const key = `${species}|${variant}`;
    let g = this.geometries.get(key);
    if (!g) {
      g = this.buildCanopyGeometry(PROFILES[species], variant);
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

      const canopy = new THREE.InstancedMesh(canopyGeo, this.foliageMat, list.length);
      canopy.castShadow = true;
      canopy.receiveShadow = true;
      canopy.instanceColor = null;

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
