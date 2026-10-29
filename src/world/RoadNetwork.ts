import * as THREE from 'three';
import { MaterialLibrary } from './MaterialLibrary';
import { WalkableWorldPhysics } from './WalkableWorldPhysics';

export type RoadSurface = 'asphalt' | 'paver' | 'concrete';

export interface RoadSpec {
  id: string;
  name: string;
  /** Axis-aligned corridor: [minX, minZ, maxX, maxZ] */
  rect: [number, number, number, number];
  surface: RoadSurface;
  /** Paint a dashed white centre line (default true for asphalt) */
  centreLine?: boolean;
  /** Which long edges get a raised black-and-white kerb + footpath */
  kerbs?: ('north' | 'south' | 'east' | 'west')[];
  /** Width of the footpath on each kerbed side (m) */
  footpathW?: number;
  /** Kerb height (m) */
  kerbH?: number;
  /** Add a red-brick planter + hedge strip behind the footpath on these sides */
  planters?: ('north' | 'south' | 'east' | 'west')[];
  /** Add a storm drain channel with grating along these sides */
  drains?: ('north' | 'south' | 'east' | 'west')[];
  /** Footpath paving style (pink interlocking pavers on Main Avenue) */
  footpathStyle?: 'paver' | 'pink';
  /** Parking bays (perpendicular) along this side */
  parking?: { side: 'north' | 'south' | 'east' | 'west'; bays: number; bayW?: number };
  /** Road humps across the carriageway at these fractions along the road (0..1) */
  speedBreakers?: number[];
  /** Zebra crossing at these fractions along the road (0..1) */
  zebra?: number[];
}

/**
 * Every road is built from explicit corridor data so buildings and carriageways can
 * never overlap. Verified against the oIGq-rKp_b0 walkthrough (Gate 1 → right-hand road →
 * Library parking → 1969 spine → Dispensary → Girls' Hostel → Workshops → C.V. Raman →
 * IOB Bank → Gate 2) plus the Zoom-19 ortho.
 */
export const VERIFIED_ROADS_2026: RoadSpec[] = [
  {
    id: 'main_avenue',
    name: 'Main Campus Avenue (Gate 1 → Gate 3)',
    rect: [-182, -28.1, 166, -19.9],
    surface: 'asphalt',
    centreLine: true,
    kerbs: ['north', 'south'],
    footpathW: 2.4,
    footpathStyle: 'pink',
    planters: ['north'],
    drains: ['south'],
    zebra: [0.09, 0.62]
  },
  {
    id: 'west_exit',
    name: 'Right-Hand West Road (Gate 1 → Cafeteria → Gate 2)',
    rect: [-165.5, -20, -158, 110.5],
    surface: 'paver',
    kerbs: ['west', 'east'],
    footpathW: 1.7,
    planters: ['east'],
    drains: ['west'],
    speedBreakers: [0.34, 0.72]
  },
  {
    id: 'gate2_drive',
    name: 'Gate 2 Exit Driveway (Bank · Mechanics · Exit)',
    rect: [-176, 81.6, -90, 87.4],
    surface: 'asphalt',
    kerbs: ['north'],
    footpathW: 1.8,
    planters: ['south']
  },
  {
    id: 'south_perimeter',
    name: 'South Perimeter Exit Road',
    rect: [-165.5, 103, 167.5, 110.5],
    surface: 'paver',
    centreLine: true,
    kerbs: ['north', 'south'],
    footpathW: 1.6,
    planters: ['south'],
    speedBreakers: [0.25, 0.55, 0.82]
  },
  {
    id: 'east_perimeter',
    name: 'East Perimeter Road (→ Gate 3)',
    rect: [160, -120, 167.5, 110.5],
    surface: 'paver',
    kerbs: ['west', 'east'],
    footpathW: 1.6,
    planters: ['east']
  },
  {
    id: 'east_connector',
    name: 'Hostel East Connector',
    rect: [86, -20, 92.5, 110.5],
    surface: 'paver',
    kerbs: ['west', 'east'],
    footpathW: 1.5,
    speedBreakers: [0.42]
  },
  {
    id: 'hostel_spur',
    name: "Girls' Hostel Approach Road",
    rect: [86, 52.2, 161.6, 58.8],
    surface: 'paver',
    kerbs: ['north', 'south'],
    footpathW: 1.5,
    planters: ['north'],
    speedBreakers: [0.3, 0.68]
  },
  {
    id: 'north_service_ns',
    name: 'North Service Lane (Staff Quarters)',
    rect: [60.5, -83, 66.5, -24],
    surface: 'paver',
    kerbs: ['west', 'east'],
    footpathW: 1.4,
    planters: ['east']
  },
  {
    id: 'north_service_ew',
    name: 'Staff Quarters Service Road',
    rect: [60.5, -86, 161.6, -80],
    surface: 'paver',
    kerbs: ['north', 'south'],
    footpathW: 1.4,
    planters: ['north'],
    speedBreakers: [0.3, 0.65]
  },
  {
    id: 'library_link',
    name: 'Library · Shakuntalam Link Road',
    rect: [-58, 15.2, 92.5, 21.8],
    surface: 'paver',
    centreLine: true,
    kerbs: ['north', 'south'],
    footpathW: 1.6,
    planters: ['north'],
    speedBreakers: [0.22, 0.55, 0.86]
  },
  {
    id: 'shakuntalam_road',
    name: 'Shakuntalam Road (red hydrant main)',
    rect: [-58, 16, -51, 78],
    surface: 'paver',
    kerbs: ['west', 'east'],
    footpathW: 1.6,
    planters: ['east'],
    drains: ['west'],
    speedBreakers: [0.4, 0.78]
  },
  {
    id: 'central_spine',
    name: 'Workshop · C.V. Raman Central Spine',
    rect: [33, 18, 39.5, 104.6],
    surface: 'paver',
    kerbs: ['west', 'east'],
    footpathW: 1.6,
    planters: ['west'],
    speedBreakers: [0.36, 0.74]
  }
];

type Rect = [number, number, number, number];

const EPS = 0.02;

/** Subtract every obstacle rect from `base`, returning the maximal free rectangles. */
function subtractRects(base: Rect, obstacles: Rect[]): Rect[] {
  let pieces: Rect[] = [base];
  for (const ob of obstacles) {
    const next: Rect[] = [];
    for (const p of pieces) {
      const [ax0, az0, ax1, az1] = p;
      const [bx0, bz0, bx1, bz1] = ob;
      if (bx0 >= ax1 - EPS || bx1 <= ax0 + EPS || bz0 >= az1 - EPS || bz1 <= az0 + EPS) {
        next.push(p); // no overlap
        continue;
      }
      // Slice off the four bands around the obstacle that are still free.
      if (bz0 > az0 + EPS) next.push([ax0, az0, ax1, bz0]);
      if (bz1 < az1 - EPS) next.push([ax0, bz1, ax1, az1]);
      const oy0 = Math.max(az0, bz0);
      const oy1 = Math.min(az1, bz1);
      if (bx0 > ax0 + EPS) next.push([ax0, oy0, bx0, oy1]);
      if (bx1 < ax1 - EPS) next.push([bx1, oy0, ax1, oy1]);
    }
    pieces = next;
  }
  return pieces.filter((p) => p[2] - p[0] > 0.6 && p[3] - p[1] > 0.6);
}

export class RoadNetwork {
  private mats: MaterialLibrary;
  private physics: WalkableWorldPhysics;
  /** Solid buildings the carriageway must never be drawn through. */
  private obstacles: Rect[] = [];

  constructor(mats: MaterialLibrary, physics: WalkableWorldPhysics) {
    this.mats = mats;
    this.physics = physics;
  }

  /** Pass every solid (floors > 0) footprint; open grounds/courtyards are NOT obstacles. */
  public setObstacles(rects: Rect[]): void {
    this.obstacles = rects.map(
      ([x0, z0, x1, z1]): Rect => [x0 - 0.35, z0 - 0.35, x1 + 0.35, z1 + 0.35]
    );
  }

  public build(
    root: THREE.Group,
    lampFn: (parent: THREE.Object3D, x: number, z: number, dir: number) => void
  ): void {
    for (const spec of VERIFIED_ROADS_2026) {
      this.buildRoad(root, spec, lampFn);
    }
    this.buildTurningCircle(root, -96.4, 84.5, 6.4);
    this.buildDrainJunctions(root);
  }

  private insideAnyObstacle(x: number, z: number): boolean {
    return this.obstacles.some(([x0, z0, x1, z1]) => x > x0 && x < x1 && z > z0 && z < z1);
  }

  private buildRoad(
    root: THREE.Group,
    spec: RoadSpec,
    lampFn: (parent: THREE.Object3D, x: number, z: number, dir: number) => void
  ): void {
    const base = spec.rect;
    const [bMinX, bMinZ, bMaxX, bMaxZ] = base;
    const baseW = bMaxX - bMinX;
    const baseD = bMaxZ - bMinZ;
    const horizontal = baseW >= baseD;
    const baseLength = horizontal ? baseW : baseD;
    const baseWidth = horizontal ? baseD : baseW;

    // Only obstacles that a NARROW carriageway actually crosses matter here; the
    // footpath/planter band is handled separately so it can still be drawn elsewhere.
    const pieces = subtractRects(base, this.obstacles);

    const kerbH = spec.kerbH ?? 0.15;
    const fpW = spec.footpathW ?? 1.8;

    // ---------- Carriageway (one slab per free piece) ----------
    for (const [x0, z0, x1, z1] of pieces) {
      const w = x1 - x0;
      const d = z1 - z0;
      const lon = horizontal ? w : d;
      const wid = horizontal ? d : w;
      const surfMat =
        spec.surface === 'asphalt'
          ? this.mats.roadAsphalt
          : spec.surface === 'concrete'
          ? this.mats.concreteRoadSlab
          : this.mats.makeTiledPaver(wid, lon);

      const road = new THREE.Mesh(new THREE.PlaneGeometry(w, d), surfMat);
      road.rotation.x = -Math.PI * 0.5;
      road.position.set((x0 + x1) * 0.5, 0.018, (z0 + z1) * 0.5);
      road.receiveShadow = true;
      root.add(road);

      // Slight crown shading so surfaces never read as flat paint
      const crown = new THREE.Mesh(
        new THREE.PlaneGeometry(w * 0.94, d * 0.94),
        new THREE.MeshStandardMaterial({
          color: 0x000000,
          transparent: true,
          opacity: 0.04,
          roughness: 1,
          depthWrite: false
        })
      );
      crown.rotation.x = -Math.PI * 0.5;
      crown.position.set((x0 + x1) * 0.5, 0.0205, (z0 + z1) * 0.5);
      root.add(crown);
    }

    // ---------- Markings (positioned in road space, skipped over buildings) ----------
    const uOf = (f: number) => (horizontal ? bMinX + baseW * f : bMinZ + baseD * f);
    const aOf = (f: number) => (horizontal ? bMinZ + baseD * f : bMinX + baseW * f);

    const paint = (
      centreU: number,
      centreAcross: number,
      lenU: number,
      lenAcross: number,
      mat: THREE.Material = this.mats.roadPaintWhite,
      y = 0.028
    ) => {
      // Sample the patch; skip if it is swallowed by a building.
      const px = horizontal ? centreU : centreAcross;
      const pz = horizontal ? centreAcross : centreU;
      if (this.insideAnyObstacle(px, pz)) return;
      const geom = horizontal
        ? new THREE.PlaneGeometry(lenU, lenAcross)
        : new THREE.PlaneGeometry(lenAcross, lenU);
      const m = new THREE.Mesh(geom, mat);
      m.rotation.x = -Math.PI * 0.5;
      m.position.set(px, y, pz);
      root.add(m);
    };

    const showCentre = spec.centreLine ?? spec.surface === 'asphalt';
    if (showCentre) {
      const dashLen = spec.surface === 'asphalt' ? 3.4 : 2.6;
      const gap = 4.0;
      for (let t = 3; t < baseLength - 3; t += dashLen + gap) {
        paint(uOf((t + dashLen * 0.5) / baseLength), aOf(0.5), dashLen, 0.15);
      }
    }
    // Edge lines, inset from the kerb
    for (const f of [0.05, 0.95]) {
      const dashes = Math.max(1, Math.round(baseLength / 12));
      for (let i = 0; i < dashes; i++) {
        const f0 = i / dashes;
        const f1 = (i + 1) / dashes;
        paint(uOf((f0 + f1) * 0.5), aOf(f), baseLength * (f1 - f0) * 0.86, 0.11, this.mats.roadPaintWhite, 0.025);
      }
    }

    for (const zf of spec.zebra ?? []) {
      const zu = uOf(zf);
      const bars = 11;
      for (let i = 0; i < bars; i++) {
        const a = aOf(0.09 + (i / (bars - 1)) * 0.82);
        paint(zu, a, 2.7, (baseWidth * 0.82) / bars - 0.1, this.mats.roadPaintWhite, 0.029);
      }
    }

    for (const sf of spec.speedBreakers ?? []) {
      const su = uOf(sf);
      const px = horizontal ? su : (bMinX + bMaxX) * 0.5;
      const pz = horizontal ? (bMinZ + bMaxZ) * 0.5 : su;
      if (this.insideAnyObstacle(px, pz)) continue;
      const humpGeom = new THREE.CylinderGeometry(0.5, 0.5, 0.09, 18, 1, false, 0, Math.PI);
      humpGeom.rotateX(Math.PI * 0.5);
      humpGeom.scale(horizontal ? baseWidth : 1, 1, horizontal ? 1 : baseWidth);
      const hump = new THREE.Mesh(humpGeom, this.mats.speedHumpPaint);
      hump.rotation.x = -Math.PI * 0.5;
      hump.position.set(px, 0.02, pz);
      hump.scale.set(1, 1, 0.38);
      root.add(hump);

      // Painted warning bar either side of the hump
      paint(su - 1.6, aOf(0.5), 0.22, baseWidth * 0.78, this.mats.roadPaintYellow, 0.027);
      paint(su + 1.6, aOf(0.5), 0.22, baseWidth * 0.78, this.mats.roadPaintYellow, 0.027);
    }

    // ---------- Kerbs · footpaths · drains · planters ----------
    // Each is built per free piece, and only on a side that is still flush with the
    // original carriageway edge (so a clipped piece never grows a stray kerb).
    for (const [x0, z0, x1, z1] of pieces) {
      for (const side of spec.kerbs ?? []) {
        const isNS = side === 'north' || side === 'south';
        const flush =
          side === 'north'
            ? Math.abs(z0 - bMinZ) < 0.05
            : side === 'south'
            ? Math.abs(z1 - bMaxZ) < 0.05
            : side === 'west'
            ? Math.abs(x0 - bMinX) < 0.05
            : Math.abs(x1 - bMaxX) < 0.05;
        if (!flush) continue;

        const outward = side === 'north' || side === 'west' ? -1 : 1;
        const edgeCoord = side === 'north' ? z0 : side === 'south' ? z1 : side === 'west' ? x0 : x1;
        const alongMin = isNS ? x0 : z0;
        const alongMax = isNS ? x1 : z1;
        const alongLen = alongMax - alongMin;
        if (alongLen < 1.2) continue;
        const alongCentre = (alongMin + alongMax) * 0.5;

        // Kerb stone sits right at the carriageway edge
        const kerb = new THREE.Mesh(
          new THREE.BoxGeometry(isNS ? alongLen : 0.3, kerbH, isNS ? 0.3 : alongLen),
          this.mats.makeTiledKerb(alongLen)
        );
        if (isNS) kerb.position.set(alongCentre, kerbH * 0.5, edgeCoord + outward * 0.15);
        else kerb.position.set(edgeCoord + outward * 0.15, kerbH * 0.5, alongCentre);
        kerb.castShadow = true;
        kerb.receiveShadow = true;
        root.add(kerb);

        // Footpath slab
        const fpCentre = edgeCoord + outward * (0.3 + fpW * 0.5);
        const fpGeom = new THREE.BoxGeometry(isNS ? alongLen : fpW, kerbH, isNS ? fpW : alongLen);
        const fp = new THREE.Mesh(
          fpGeom,
          this.mats.makeTiledPaverFor(alongLen, fpW, spec.footpathStyle ?? 'paver')
        );
        if (isNS) fp.position.set(alongCentre, kerbH * 0.5, fpCentre);
        else fp.position.set(fpCentre, kerbH * 0.5, alongCentre);
        fp.receiveShadow = true;
        root.add(fp);

        if (isNS) {
          this.physics.addFlatSlab(
            alongMin, Math.min(edgeCoord, fpCentre + outward * fpW * 0.5),
            alongMax, Math.max(edgeCoord, fpCentre + outward * fpW * 0.5), kerbH
          );
        } else {
          this.physics.addFlatSlab(
            Math.min(edgeCoord, fpCentre + outward * fpW * 0.5), alongMin,
            Math.max(edgeCoord, fpCentre + outward * fpW * 0.5), alongMax, kerbH
          );
        }

        // Sunken storm-drain channel with grating
        if ((spec.drains ?? []).includes(side)) {
          const drainCentre = edgeCoord + outward * 0.62;
          const drain = new THREE.Mesh(
            new THREE.BoxGeometry(isNS ? alongLen : 0.42, 0.04, isNS ? 0.42 : alongLen),
            this.mats.drainGrate
          );
          if (isNS) drain.position.set(alongCentre, 0.014, drainCentre);
          else drain.position.set(drainCentre, 0.014, alongCentre);
          root.add(drain);
        }

        // Red-brick planter wall + white cap + hedgerow
        if ((spec.planters ?? []).includes(side)) {
          const pCentre = edgeCoord + outward * (0.3 + fpW + 0.55);
          const ph = 0.52;
          const wallLen = Math.max(alongLen - 1.0, 0.5);
          const wall = new THREE.Mesh(
            new THREE.BoxGeometry(isNS ? wallLen : 0.28, ph, isNS ? 0.28 : wallLen),
            this.mats.makeTiledBrick(wallLen, ph)
          );
          if (isNS) wall.position.set(alongCentre, ph * 0.5, pCentre + outward * 0.5);
          else wall.position.set(pCentre + outward * 0.5, ph * 0.5, alongCentre);
          wall.castShadow = true;
          root.add(wall);

          const cap = new THREE.Mesh(
            new THREE.BoxGeometry(isNS ? wallLen + 0.06 : 0.34, 0.06, isNS ? 0.34 : wallLen + 0.06),
            this.mats.whitePlaster
          );
          if (isNS) cap.position.set(alongCentre, ph + 0.03, pCentre + outward * 0.5);
          else cap.position.set(pCentre + outward * 0.5, ph + 0.03, alongCentre);
          root.add(cap);

          const hedge = new THREE.Mesh(
            new THREE.BoxGeometry(isNS ? wallLen : 0.95, 0.78, isNS ? 0.95 : wallLen),
            this.mats.hedgeLeaf
          );
          if (isNS) hedge.position.set(alongCentre, ph + 0.39, pCentre + outward * 1.0);
          else hedge.position.set(pCentre + outward * 1.0, ph + 0.39, alongCentre);
          hedge.castShadow = true;
          root.add(hedge);

          this.physics.addWallCenterSize(
            wall.position,
            new THREE.Vector3(isNS ? wallLen : 0.3, ph, isNS ? 0.3 : wallLen)
          );
        }

        // Avenue street lamps
        const lampStep = 26;
        const qty = Math.max(1, Math.floor(alongLen / lampStep));
        for (let i = 0; i <= qty; i++) {
          const along = alongMin + (alongLen / qty) * i + 1.6;
          if (along > alongMax - 1.6) continue;
          const lampAcross = edgeCoord + outward * (0.3 + fpW * 0.55);
          if (isNS) lampFn(root, along, lampAcross, outward);
          else lampFn(root, lampAcross, along, outward);
        }
      }
    }

    // ---------- Perpendicular parking bays ----------
    if (spec.parking) {
      const { side, bays, bayW = 2.5 } = spec.parking;
      const isNS = side === 'north' || side === 'south';
      const edgeCoord = side === 'north' ? bMinZ : side === 'south' ? bMaxZ : side === 'west' ? bMinX : bMaxX;
      const outward = side === 'north' || side === 'west' ? -1 : 1;
      const bayDepth = 4.9;
      const startU = (isNS ? bMinX : bMinZ) + 6;
      for (let i = 0; i < bays; i++) {
        const along = startU + i * bayW;
        if (along + bayW > (isNS ? bMaxX : bMaxZ) - 2) break;
        const bayCentre = edgeCoord + outward * (bayDepth * 0.5 + 0.22);
        const px = isNS ? along + bayW * 0.5 : bayCentre;
        const pz = isNS ? bayCentre : along + bayW * 0.5;
        if (this.insideAnyObstacle(px, pz)) continue;

        const slab = new THREE.Mesh(
          new THREE.BoxGeometry(isNS ? bayW - 0.14 : bayDepth, 0.05, isNS ? bayDepth : bayW - 0.14),
          this.mats.parkingBaySlab
        );
        slab.position.set(px, 0.045, pz);
        slab.receiveShadow = true;
        root.add(slab);

        for (const end of [0, 1]) {
          const lu = along + end * bayW;
          const line = new THREE.Mesh(
            new THREE.PlaneGeometry(isNS ? 0.09 : bayDepth, isNS ? bayDepth : 0.09),
            this.mats.roadPaintWhite
          );
          line.rotation.x = -Math.PI * 0.5;
          if (isNS) line.position.set(lu, 0.075, bayCentre);
          else line.position.set(bayCentre, 0.075, lu);
          root.add(line);
        }
      }
    }
  }

  /** Paved turning circle so the Gate 2 service drive ends in a believable cul-de-sac. */
  private buildTurningCircle(root: THREE.Group, cx: number, cz: number, r: number): void {
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r, 0.035, 40),
      this.mats.makeTiledPaver(r * 2, r * 2)
    );
    disc.position.set(cx, 0.017, cz);
    disc.receiveShadow = true;
    root.add(disc);

    const guide = new THREE.Mesh(
      new THREE.RingGeometry(r - 0.28, r - 0.06, 44),
      this.mats.roadPaintWhite
    );
    guide.rotation.x = -Math.PI * 0.5;
    guide.position.set(cx, 0.028, cz);
    root.add(guide);

    // Low planted island in the middle of the circle
    const island = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.42, r * 0.42, 0.34, 28),
      this.mats.makeTiledBrick(r * 0.9, 0.34)
    );
    island.position.set(cx, 0.17, cz);
    island.castShadow = true;
    island.receiveShadow = true;
    root.add(island);
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.42, r * 0.42, 0.06, 28),
      this.mats.whitePlaster
    );
    cap.position.set(cx, 0.37, cz);
    root.add(cap);
    const shrub = new THREE.Mesh(
      new THREE.SphereGeometry(r * 0.34, 14, 10),
      this.mats.hedgeLeaf
    );
    shrub.position.set(cx, 0.34 + r * 0.28, cz);
    shrub.castShadow = true;
    root.add(shrub);
  }

  /** Pre-cast concrete drainage junction boxes where the channels meet. */
  private buildDrainJunctions(root: THREE.Group): void {
    const junctions: [number, number][] = [
      [-158.5, -19.6],
      [-158.5, 103.4],
      [89.2, 103.4],
      [163.7, 103.4],
      [63.5, -80.2],
      [-54.5, 16.2],
      [-54.5, 78.4]
    ];
    for (const [jx, jz] of junctions) {
      if (this.insideAnyObstacle(jx, jz)) continue;
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.06, 0.95), this.mats.drainGrate);
      box.position.set(jx, 0.016, jz);
      root.add(box);
    }
  }
}
