import * as THREE from 'three';
import { MaterialLibrary } from './MaterialLibrary';
import { WalkableWorldPhysics } from './WalkableWorldPhysics';
import { VegetationLibrary } from './VegetationLibrary';
import { Rect, rectsOverlap, subtractRects } from './rectMath';
import { makeCamberedSlab, makeGutterStrip } from './SurfaceDetail';
import { WEST } from '../config/campus2026';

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
    // West end follows WEST.wallX: the avenue now starts outside the gate rather than
    // inside the wall, because the gate itself moved 18 m west with the boundary.
    rect: [-200, -28.1, 166, -19.9],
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
    // WIDENED from 7.5 m to 14 m. IMG_3076 (main gate → Mother Dairy corner) shows this is
    // not a kerbed two-lane road at all: it is one broad open apron of cracked concrete
    // slab, wide enough for a car to park broadside-on under the trees with room to pass
    // on the far side, and the trees and boundary wall stand along its west edge. Our 7.5 m
    // kerbed paver strip is what read as "so thin".
    //
    // Widened entirely WESTWARD (east edge held at -158.5, i.e. unchanged) so the west
    // stair tower that projects off B12 keeps its full clearance and no footprint moves.
    // MOVED WEST TWICE. -158.5 -> -166.5 -> -172.5 on 2026-11-03, then another 6.1 m on
    // 2026-11-21 with the boundary wall (see WEST in config/campus2026.ts). The east edge
    // is now -178.6, so the west faces of Shri Krishna Bhawan and Vishwakarma Bhawan
    // (both x = -150) keep a 28.6 m setback instead of the 8.5 m the first pass had.
    // Neither building moved west: the user marked this gap on a screenshot and asked for
    // it wider, with the road and wall further out, and this is that.
    rect: [WEST.roadWestX, -20, WEST.roadEastX, 110.5],
    surface: 'concrete',
    kerbs: ['west'],
    footpathW: 1.7,
    // NO PLANTER on the east side. That side faces Shri Krishna Bhawan, and the red-brick
    // planter + hedge ran the length of the block's west face, which is the "red brick
    // boundary with a green strip" the user marked in image-3. The 152–176 s footage shows
    // open tarmac right up to the plinth there.
    drains: ['west'],
    speedBreakers: [0.34, 0.72]
  },
  {
    /* BANK APPROACH — SHORTENED.
     *
     * This ran from the west road to x = -100, i.e. right through the compound, to serve a
     * bank building that no longer exists. It now stops at x = -150, the western edge of the
     * ground the bank block used to occupy, so the compound behind Shri Krishna Bhawan stays
     * open ground. It still links the west road to the Shri Krishna Bhawan forecourt, which
     * is the approach the footage walks in on. */
    id: 'bank_approach',
    name: 'Shri Krishna Bhawan Approach (from the west road)',
    // z follows B12, which moved 8 m south on 2026-11-21; this still lands on its forecourt.
    rect: [-184, 22.5, -150, 29.5],
    surface: 'paver',
    kerbs: ['north', 'south'],
    footpathW: 1.6
  },
  {
    /* GATE 2 DRIVE — CUT BACK TO A STUB.
     *
     * It used to run all the way from the west road to x = -90, i.e. straight across the
     * compound between Shri Krishna Bhawan and the blocks behind it. The user is explicit
     * that there is no road there: that ground is open compound. It now leaves the west
     * road, serves the gate, and stops at the compound's edge (x = -152), so nothing is
     * drawn between the two buildings and the ground plane / lawns take over.
     *
     * Gate 2 itself and the west road are untouched, so the drive still works. */
    id: 'gate2_drive',
    name: 'Gate 2 Exit Driveway (west road → Gate 2)',
    rect: [-194, 81.6, -152, 87.4],
    surface: 'asphalt',
    kerbs: ['north'],
    footpathW: 1.8,
    planters: ['south']
  },
  {
    id: 'south_perimeter',
    name: 'South Perimeter Exit Road',
    /* MOVED 8 m SOUTH, 2026-11-22. The mechanical block's back face is at z 102 and this road
     * started at z 103 — a 1 m gap, which in the render read as the building standing on the
     * kerb with a wall behind it. The footage (p2/f126-f170) shows the back of the block
     * opening onto a service yard with a long lean-to canopy over a rear door, then a low
     * brick boundary wall well beyond it. Road and wall both move south; the block and the
     * rest of the campus are untouched. */
    rect: [-178, 111, 167.5, 118.5],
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
    rect: [160, -120, 167.5, 118.5],
    surface: 'paver',
    kerbs: ['west', 'east'],
    footpathW: 1.6,
    planters: ['east']
  },
  {
    id: 'east_connector',
    name: 'Hostel East Connector',
    rect: [86, -20, 92.5, 118.5],
    surface: 'paver',
    kerbs: ['west', 'east'],
    footpathW: 1.5,
    speedBreakers: [0.42]
  },
  {
    id: 'hostel_spur',
    name: "Girls' Hostel Compound Lane (through G4)",
    rect: [86, 52.2, 156, 58.8],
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
    /* RUNS UP TO THE COURT'S NORTH EDGE, NOT THROUGH IT, 2026-11-21.
     *
     * It used to run z 16..78, i.e. straight through the middle of the court between
     * Shakuntalam and the mechanical block — and its east planter put a red-brick wall and
     * a clipped hedge down the court as well. That is the "grass straight long block" the
     * user kept pointing at, seen from the ground it was a green bar across the paving.
     * The court is pedestrian; the road now ends where the court begins and serves
     * Shakuntalam's forecourt only. */
    rect: [-58, 16, -51, 66],
    surface: 'paver',
    kerbs: ['west', 'east'],
    footpathW: 1.6,
    planters: ['west'],
    drains: ['west'],
    speedBreakers: [0.58]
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

export class RoadNetwork {
  private mats: MaterialLibrary;
  private physics: WalkableWorldPhysics;
  /** Solid buildings the carriageway must never be drawn through. */
  private obstacles: Rect[] = [];

  private veg: VegetationLibrary | null = null;

  constructor(mats: MaterialLibrary, physics: WalkableWorldPhysics) {
    this.mats = mats;
    this.physics = physics;
  }

  /** Share the vegetation library so planter hedges use the same foliage material. */
  public setVegetation(veg: VegetationLibrary): void {
    this.veg = veg;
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

      // A real carriageway is a shallow arch that sheds water to both gutters
      // (1:40 to 1:60 cross-fall). Dead-flat planes are the biggest "painted road"
      // giveaway because the specular response never breaks across them.
      //
      // The crown must run ACROSS the carriageway, so the short dimension is the arched
      // one. All orientation is BAKED INTO THE GEOMETRY rather than set on the mesh:
      // combining `rotation.x` with `rotation.z` depends on Euler order and is an easy
      // way to end up with the camber running the wrong way down the road.
      const across = horizontal ? wid : wid;
      const along = horizontal ? lon : lon;
      const geom = makeCamberedSlab(across, along, { crownM: spec.surface === 'asphalt' ? 0.06 : 0.035 });
      geom.rotateX(-Math.PI * 0.5);           // plane's +Z displacement becomes +Y height
      if (horizontal) geom.rotateY(Math.PI * 0.5); // swap so the arch crosses the road
      const road = new THREE.Mesh(geom, surfMat);
      road.position.set((x0 + x1) * 0.5, 0.018, (z0 + z1) * 0.5);
      road.receiveShadow = true;
      road.name = `road:${spec.id}`;
      root.add(road);

      // Scatter the ground events — repairs, cracks, oil, dust — across the carriageway.
      // Seeded, so the layout is identical on every run.
      if (this.mats.groundDecals && w * d > 40) {
        // Conform decals to the same crown the slab uses, otherwise they sink through
        // the road at its centreline and hover above it at the gutters.
        const crownM = spec.surface === 'asphalt' ? 0.06 : 0.035;
        const halfAcross = across * 0.5;
        const cx = (x0 + x1) * 0.5;
        const cz = (z0 + z1) * 0.5;
        const heightAt = (wx: number, wz: number): number => {
          const d = horizontal ? Math.abs(wx - cx) : Math.abs(wz - cz);
          const t = halfAcross === 0 ? 0 : Math.min(1, d / halfAcross);
          return crownM * (1 - t * t);
        };
        this.mats.groundDecals.scatter(
          root,
          [x0, z0, x1, z1],
          {
            density: spec.surface === 'asphalt' ? 2.1 : 1.1,
            y: 0.026,
            heightAt,
            avoid: this.obstacles,
            kinds: spec.surface === 'asphalt'
              ? { patch: 0.3, crack: 0.34, oil: 0.16, dust: 0.2 }
              : { patch: 0.2, crack: 0.3, oil: 0.1, dust: 0.4 }
          }
        );
      }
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

        // Gutter channel — the low line just inside the kerb where silt collects and a
        // wet highlight reads. In the 2026 footage this line is one of the strongest
        // depth cues on the avenue, and without it a kerb looks stuck onto a flat plane.
        const gutterCentre = edgeCoord - outward * 0.22;
        const gutterGeom = makeGutterStrip(alongLen, 0.36);
        gutterGeom.rotateX(-Math.PI * 0.5);
        // isNS kerbs run along X already; an east/west kerb must be turned to run along Z
        if (!isNS) gutterGeom.rotateY(Math.PI * 0.5);
        const gutter = new THREE.Mesh(gutterGeom, this.mats.concreteRoadSlab);
        if (isNS) gutter.position.set(alongCentre, 0.0175, gutterCentre);
        else gutter.position.set(gutterCentre, 0.0175, alongCentre);
        gutter.receiveShadow = true;
        root.add(gutter);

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

          // Hedgerow: shorter and narrower than the planter wall so the brick and
          // white cap still read, and built from foliage geometry rather than a
          // painted box (a flat green slab was being read as a solid green bar).
          const hedgeH = 0.62;
          const hedgeW = 0.78;
          const hedgeLen = Math.max(wallLen - 0.35, 0.4);
          const hedgeGeo = this.veg
            ? this.veg.makeHedgeGeometry(hedgeLen, hedgeH, hedgeW)
            : new THREE.BoxGeometry(hedgeLen, hedgeH, hedgeW);
          const hedgeMat = this.veg ? this.veg.getHedgeMaterial() : this.mats.hedgeLeaf;
          const hedge = new THREE.Mesh(hedgeGeo, hedgeMat);
          if (isNS) hedge.position.set(alongCentre, ph + hedgeH * 0.5, pCentre + outward * 0.62);
          else hedge.position.set(pCentre + outward * 0.62, ph + hedgeH * 0.5, alongCentre);
          if (!isNS) hedge.rotation.y = Math.PI * 0.5;
          hedge.castShadow = true;
          hedge.receiveShadow = true;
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

    /* The planter island is gone.
     *
     * It used to be a brick cylinder, a white cap and a hedge sphere -- and from 40 m up
     * that read as a green ball hovering on a white disc, which the user singled out. A
     * cul-de-sac this size does not need a bed in the middle of it: the footage of this
     * corner shows plain paving, kerbs and trees. So the circle is paving, a painted guide
     * ring and its kerb, and nothing else. */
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
