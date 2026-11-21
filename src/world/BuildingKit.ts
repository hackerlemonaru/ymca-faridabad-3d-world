import * as THREE from 'three';
import { registerBlock } from './BlockRegistry';
import { DestructibleMesh } from '@dgreenheck/three-pinata';
import { MaterialLibrary } from './MaterialLibrary';
import { DestructionSystem } from '../systems/DestructionSystem';
import { WalkableWorldPhysics } from './WalkableWorldPhysics';

export type FacadeStyle =
  | 'ymca_1969_brick'
  | 'white_frame_red_brick'
  | 'cv_raman_modern'
  | 'lalitha_hostel'
  | 'cream_chajja_academic'
  | 'cafeteria_modern'
  /** Ivory/cream plaster with maroon window surrounds and sills -- the dominant language of
   *  the older campus blocks. Measured off the 2026 footage; see campus2026.ts. */
  | 'ivory_maroon_academic'
  /** Shakuntalam: pale sage-grey glazed tile over a beige stone base, glazed corner bays. */
  | 'glazed_tile_hall';

export type EntranceSide = 'north' | 'south' | 'east' | 'west' | 'none';

export interface EnterableBuildingOptions {
  rect: [number, number, number, number]; // [minX, minZ, maxX, maxZ]
  floors: number;
  floorH?: number;
  plinthH?: number;
  style: FacadeStyle;
  label: string;
  entranceSide: EntranceSide;
  entranceOffset?: number;
  doorWidth?: number;
  secondEntranceSide?: EntranceSide;
  secondEntranceOffset?: number;
  secondDoorWidth?: number;
  openCourtyard?: boolean;
  rooftopSolar?: boolean;
  hasInteriorStairs?: boolean;
  /** Optional flush parapet fascia sign (NEVER forced onto buildings that don't have one!) */
  parapetSign?: {
    side: 'north' | 'south' | 'east' | 'west';
    offset?: number;
    width?: number;
    title: string;
    subtitle?: string;
    bgHex?: string;
    fgHex?: string;
    accentHex?: string;
    withCrest?: boolean;
  };
}

export interface BuiltInteriorHandle {
  group: THREE.Group;
  floorY: number;
  secondFloorY: number;
  ceilY: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  doorCenterX: number;
  doorCenterZ: number;
}

export class BuildingKit {
  public mats: MaterialLibrary;
  public destruction: DestructionSystem;
  public physics: WalkableWorldPhysics;

  constructor(mats: MaterialLibrary, destruction: DestructionSystem, physics: WalkableWorldPhysics) {
    this.mats = mats;
    this.destruction = destruction;
    this.physics = physics;
  }

  public buildEnterableBuilding(
    parent: THREE.Object3D,
    opts: EnterableBuildingOptions
  ): BuiltInteriorHandle {
    const [minX, minZ, maxX, maxZ] = opts.rect;
    const w = maxX - minX;
    const d = maxZ - minZ;
    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    // Record what was actually built, before static batching erases the names. See
    // BlockRegistry.ts -- the survey table and the built world had drifted apart, and a
    // plan-view label has to describe the geometry that is there, not a table.
    registerBlock({
      label: opts.label ?? '(unlabelled)',
      rect: [minX, minZ, maxX, maxZ],
      floors: opts.floors,
      kind: opts.style
    });
    const floorH = opts.floorH ?? 3.85;
    const plinthH = opts.plinthH ?? 0.16;
    const totalWallH = opts.floors * floorH;
    const wallT = 0.36;

    const group = new THREE.Group();
    group.name = opts.label;
    parent.add(group);

    // 1. Subtle Realistic Base Plinth & Smooth Interior Tile Floor (Zero forced giant staircase!)
    const plinthMat =
      opts.style === 'cafeteria_modern' ? this.mats.blackGranitePolished : this.mats.darkGranite;
    const plinthMesh = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.3, plinthH, d + 0.3),
      plinthMat
    );
    plinthMesh.position.set(cx, plinthH * 0.5, cz);
    plinthMesh.receiveShadow = true;
    plinthMesh.castShadow = true;
    group.add(plinthMesh);

    const gfTile = new THREE.Mesh(
      new THREE.PlaneGeometry(w - 0.25, d - 0.25),
      this.mats.interiorFloorTile
    );
    gfTile.rotation.x = -Math.PI * 0.5;
    gfTile.position.set(cx, plinthH + 0.015, cz);
    gfTile.receiveShadow = true;
    group.add(gfTile);

    this.physics.addFlatSlab(minX - 0.15, minZ - 0.15, maxX + 0.15, maxZ + 0.15, plinthH);

    // 2. Compute Doorway Portal Positions
    const doorW = opts.doorWidth ?? 4.2;
    let doorCx = cx;
    let doorCz = cz;
    if (opts.entranceSide === 'north') {
      doorCx = cx + (opts.entranceOffset ?? 0);
      doorCz = minZ;
    } else if (opts.entranceSide === 'south') {
      doorCx = cx + (opts.entranceOffset ?? 0);
      doorCz = maxZ;
    } else if (opts.entranceSide === 'west') {
      doorCx = minX;
      doorCz = cz + (opts.entranceOffset ?? 0);
    } else if (opts.entranceSide === 'east') {
      doorCx = maxX;
      doorCz = cz + (opts.entranceOffset ?? 0);
    }

    // 3. Build ALL FOUR SIDES (North, South, West, East) with Deep 3D Architectural Relief!
    // NOTE: The local +X axis of the South wall points toward -X in world space, and the West
    // wall's local +X points toward -Z. Their door-gap offsets must therefore be mirrored so the
    // rendered opening always lines up exactly with the door frame, threshold pad and physics ramp.
    const getGapForSide = (side: 'north' | 'south' | 'east' | 'west'): [number, number] | null => {
      const mirror = side === 'south' || side === 'west' ? -1 : 1;
      if (opts.entranceSide === side) {
        return [(opts.entranceOffset ?? 0) * mirror, doorW];
      }
      if (opts.secondEntranceSide === side) {
        return [(opts.secondEntranceOffset ?? 0) * mirror, opts.secondDoorWidth ?? 3.6];
      }
      return null;
    };

    const northPrimary = opts.entranceSide === 'north' || opts.secondEntranceSide === 'north';
    const southPrimary = opts.entranceSide === 'south' || opts.secondEntranceSide === 'south';
    const westPrimary = opts.entranceSide === 'west' || opts.secondEntranceSide === 'west';
    const eastPrimary = opts.entranceSide === 'east' || opts.secondEntranceSide === 'east';

    this.buildDetailed3DFacadeWall(
      group,
      cx,
      minZ + wallT * 0.5,
      w,
      0,
      opts,
      plinthH,
      floorH,
      wallT,
      getGapForSide('north'),
      northPrimary
    );
    this.buildDetailed3DFacadeWall(
      group,
      cx,
      maxZ - wallT * 0.5,
      w,
      Math.PI,
      opts,
      plinthH,
      floorH,
      wallT,
      getGapForSide('south'),
      southPrimary
    );
    this.buildDetailed3DFacadeWall(
      group,
      minX + wallT * 0.5,
      cz,
      d,
      Math.PI * 0.5,
      opts,
      plinthH,
      floorH,
      wallT,
      getGapForSide('west'),
      westPrimary
    );
    this.buildDetailed3DFacadeWall(
      group,
      maxX - wallT * 0.5,
      cz,
      d,
      -Math.PI * 0.5,
      opts,
      plinthH,
      floorH,
      wallT,
      getGapForSide('east'),
      eastPrimary
    );

    // 4. Add Subtle Walkable Flush Threshold Ramp at Primary & Secondary Entrances
    if (opts.entranceSide !== 'none') {
      this.addCleanRecessedDoorFrame(
        group,
        opts.entranceSide,
        doorCx,
        doorCz,
        doorW,
        plinthH,
        floorH,
        opts.style
      );
    }
    if (opts.secondEntranceSide && opts.secondEntranceSide !== 'none') {
      let sCx = cx;
      let sCz = cz;
      if (opts.secondEntranceSide === 'north') {
        sCx = cx + (opts.secondEntranceOffset ?? 0);
        sCz = minZ;
      } else if (opts.secondEntranceSide === 'south') {
        sCx = cx + (opts.secondEntranceOffset ?? 0);
        sCz = maxZ;
      } else if (opts.secondEntranceSide === 'west') {
        sCx = minX;
        sCz = cz + (opts.secondEntranceOffset ?? 0);
      } else if (opts.secondEntranceSide === 'east') {
        sCx = maxX;
        sCz = cz + (opts.secondEntranceOffset ?? 0);
      }
      this.addCleanRecessedDoorFrame(
        group,
        opts.secondEntranceSide,
        sCx,
        sCz,
        opts.secondDoorWidth ?? 3.6,
        plinthH,
        floorH,
        opts.style
      );
    }

    // 5. Upper Floors, Optional Open Courtyard Lightwell & Walkable Indoor Staircase
    const hasHole =
      (opts.hasInteriorStairs !== false && opts.floors >= 2 && w >= 15 && d >= 13) ||
      Boolean(opts.openCourtyard);
    const secondFloorY = plinthH + floorH;

    if (opts.floors >= 2) {
      for (let f = 1; f < opts.floors; f++) {
        const slabY = plinthH + f * floorH;
        if (opts.openCourtyard && w > 22 && d > 20) {
          this.addSlabWithHole(
            group,
            minX + 0.3,
            minZ + 0.3,
            maxX - 0.3,
            maxZ - 0.3,
            minX + 7.5,
            minZ + 7.0,
            maxX - 7.5,
            maxZ - 7.0,
            slabY,
            f === 1
          );
        } else if (f === 1 && hasHole) {
          const stMinX = maxX - 5.2;
          const stMaxX = maxX - 1.2;
          const stMinZ = maxZ - 7.8;
          const stMaxZ = maxZ - 1.4;
          this.addSlabWithHole(
            group,
            minX + 0.3,
            minZ + 0.3,
            maxX - 0.3,
            maxZ - 0.3,
            stMinX,
            stMinZ,
            stMaxX,
            stMaxZ,
            slabY,
            true
          );
          this.buildIndoorStaircase(group, stMinX, stMaxX, stMinZ, stMaxZ, plinthH, slabY);
        } else {
          const slab = new THREE.Mesh(
            new THREE.BoxGeometry(w - 0.5, 0.24, d - 0.5),
            this.mats.concrete
          );
          slab.position.set(cx, slabY - 0.12, cz);
          group.add(slab);
        }
      }
    }

    // 6. Roof Terrace Slab, Brick/Concrete Parapet & Rooftop Solar Panels
    const roofY = plinthH + totalWallH;
    if (opts.openCourtyard && w > 22 && d > 20) {
      this.addSlabWithHole(
        group,
        minX,
        minZ,
        maxX,
        maxZ,
        minX + 7.5,
        minZ + 7.0,
        maxX - 7.5,
        maxZ - 7.0,
        roofY + 0.25,
        false
      );
      // Courtyard inner walls so open-courtyard hostels look genuinely 4-winged!
      const cwW = maxX - minX - 15.0;
      const cwD = maxZ - minZ - 14.0;
      for (const iz of [minZ + 7.0, maxZ - 7.0]) {
        const m = new THREE.Mesh(
          new THREE.BoxGeometry(cwW, totalWallH, 0.3),
          this.mats.whitePlaster
        );
        m.position.set(cx, plinthH + totalWallH * 0.5, iz);
        group.add(m);
      }
      for (const ix of [minX + 7.5, maxX - 7.5]) {
        const m = new THREE.Mesh(
          new THREE.BoxGeometry(0.3, totalWallH, cwD),
          this.mats.whitePlaster
        );
        m.position.set(ix, plinthH + totalWallH * 0.5, cz);
        group.add(m);
      }
    } else {
      const roof = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.45, 0.28, d + 0.45),
        this.mats.roofConcrete
      );
      roof.position.set(cx, roofY + 0.14, cz);
      roof.castShadow = true;
      roof.receiveShadow = true;
      group.add(roof);
    }

    // Authentic Parapet Wall around Roof Edge
    const parapetMat =
      opts.style === 'ymca_1969_brick'
        ? this.mats.makeTiledBrick(w, 0.95)
        : opts.style === 'cafeteria_modern'
        ? this.mats.cafeteriaPeach
        : this.mats.whitePlaster;
    const pH = 0.92;
    for (const [px, pz, pw, pd] of [
      [cx, minZ + 0.18, w + 0.3, 0.32],
      [cx, maxZ - 0.18, w + 0.3, 0.32],
      [minX + 0.18, cz, 0.32, d + 0.3],
      [maxX - 0.18, cz, 0.32, d + 0.3]
    ]) {
      const pm = new THREE.Mesh(new THREE.BoxGeometry(pw, pH, pd), parapetMat);
      pm.position.set(px, roofY + 0.28 + pH * 0.5, pz);
      pm.castShadow = true;
      group.add(pm);
    }

    if (opts.rooftopSolar && !opts.openCourtyard) {
      const cols = Math.max(1, Math.floor((w - 6) / 4.2));
      const rows = Math.max(1, Math.min(3, Math.floor((d - 6) / 3.4)));
      for (let ix = 0; ix < cols; ix++) {
        for (let iz = 0; iz < rows; iz++) {
          const panel = new THREE.Mesh(
            new THREE.BoxGeometry(3.3, 0.06, 1.75),
            this.mats.solarPanel
          );
          panel.position.set(minX + 4.5 + ix * 4.2, roofY + 0.68, minZ + 4.0 + iz * 3.4);
          panel.rotation.x = 0.26;
          group.add(panel);
        }
      }
    }

    /* 6b. Terrace clutter.
     *
     * Every Indian institutional roof is a working surface: black plastic water tanks on
     * stands, a stair head, a lift machine room, a few condenser units, cable trays. A roof
     * with none of that is the single clearest sign that a building was extruded from a
     * footprint rather than built, and the roofs are what you see from every elevated view.
     * Deterministic placement (hash of the footprint) so a building always keeps the same
     * clutter. */
    if (!opts.openCourtyard && opts.floors >= 2) {
      const seed = Math.abs(minX * 3.7 + maxZ * 5.3);
      const h1 = (n: number) => ((Math.sin(seed + n * 91.7) * 43758.5453) % 1 + 1) % 1;
      const innerW = maxX - minX - 3.0;
      const innerD = maxZ - minZ - 3.0;
      if (innerW > 3 && innerD > 3) {
        // Water tanks: 2-4, at the rear third of the roof so they do not hide the parapet line
        const tanks = 2 + Math.floor(h1(1) * 3);
        for (let i = 0; i < tanks; i++) {
          const tx = minX + 2.0 + h1(10 + i) * innerW;
          const tz = minZ + 2.0 + h1(20 + i) * innerD;
          const r = 0.55 + h1(30 + i) * 0.35;
          const hh = 0.85 + h1(40 + i) * 0.55;
          const tank = new THREE.Mesh(
            new THREE.CylinderGeometry(r, r * 0.96, hh, 10),
            this.mats.roofTankBlack
          );
          tank.position.set(tx, roofY + 0.28 + 0.45 + hh * 0.5, tz);
          tank.castShadow = true;
          // the stand: four thin legs read better than a plinth at this scale
          for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
            const leg = new THREE.Mesh(
              new THREE.BoxGeometry(0.08, 0.45, 0.08),
              this.mats.darkSteel
            );
            leg.position.set(tx + lx * r * 0.7, roofY + 0.28 + 0.22, tz + lz * r * 0.7);
            group.add(leg);
          }
          group.add(tank);
        }
        // Stair head + machine room against one corner
        const sx = h1(2) > 0.5 ? maxX - 2.4 : minX + 2.4;
        const sz = h1(3) > 0.5 ? maxZ - 2.6 : minZ + 2.6;
        const stairHead = new THREE.Mesh(
          new THREE.BoxGeometry(2.2, 2.5, 2.6),
          opts.style === 'ivory_maroon_academic' ? this.mats.ivoryPlaster : this.mats.concrete
        );
        stairHead.position.set(sx, roofY + 0.28 + 1.25, sz);
        stairHead.castShadow = true;
        group.add(stairHead);
        const stairCap = new THREE.Mesh(
          new THREE.BoxGeometry(2.5, 0.16, 2.9),
          this.mats.roofConcrete
        );
        stairCap.position.set(sx, roofY + 0.28 + 2.58, sz);
        group.add(stairCap);
        // A few condensers on the parapet-side edge
        const acs = 2 + Math.floor(h1(4) * 4);
        for (let i = 0; i < acs; i++) {
          const ac = new THREE.Mesh(
            new THREE.BoxGeometry(0.86, 0.62, 0.34),
            this.mats.paintedPipeWhite
          );
          ac.position.set(
            minX + 2.5 + h1(50 + i) * innerW,
            roofY + 0.28 + 0.31,
            minZ + 3.0 + h1(60 + i) * innerD
          );
          group.add(ac);
        }
      }
    }

    // 7. Optional Flush Rooftop Parapet Signboard (ONLY where verified in real photos!)
    if (opts.parapetSign) {
      const ps = opts.parapetSign;
      const signW = ps.width ?? Math.min(w * 0.58, 13.5);
      const signH = 1.12;
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(signW, signH, 0.12),
        this.mats.makeSignBoardMaterial(
          ps.title,
          ps.subtitle ?? '',
          ps.bgHex ?? '#2b59a2',
          ps.fgHex ?? '#ffffff',
          ps.accentHex ?? '#e2e8f0',
          ps.withCrest ?? true
        )
      );
      const off = ps.offset ?? 0;
      const sy = roofY + 0.68;
      if (ps.side === 'north') {
        board.position.set(cx + off, sy, minZ - 0.06);
      } else if (ps.side === 'south') {
        board.position.set(cx + off, sy, maxZ + 0.06);
        board.rotation.y = Math.PI;
      } else if (ps.side === 'west') {
        board.position.set(minX - 0.06, sy, cz + off);
        board.rotation.y = -Math.PI * 0.5;
      } else if (ps.side === 'east') {
        board.position.set(maxX + 0.06, sy, cz + off);
        board.rotation.y = Math.PI * 0.5;
      }
      group.add(board);
    }

    return {
      group,
      floorY: plinthH,
      secondFloorY,
      ceilY: plinthH + floorH - 0.24,
      minX,
      maxX,
      minZ,
      maxZ,
      doorCenterX: doorCx,
      doorCenterZ: doorCz
    };
  }

  /**
   * Constructs a TRUE 3D Architectural Wall (on ALL 4 SIDES of every building!)
   * with deep projecting piers, chajja sunshades, recessed spandrels, and dark mullioned windows!
   */
  private buildDetailed3DFacadeWall(
    parent: THREE.Object3D,
    wallCx: number,
    wallCz: number,
    length: number,
    rotY: number,
    opts: EnterableBuildingOptions,
    plinthH: number,
    floorH: number,
    wallT: number,
    doorGap: [number, number] | null, // [offsetAlongWall, gapWidth]
    isPrimaryFacade = false
  ): void {
    // Outward normal of wall (rotY=0 => North facing => normal (0, 0, -1))
    // Wait: rotY=0 is at minZ facing -Z; rotY=PI is at maxZ facing +Z;
    // rotY=+PI/2 is at minX facing -X; rotY=-PI/2 is at maxX facing +X!
    const tangentX = Math.cos(rotY);
    const tangentZ = -Math.sin(rotY);
    // Check outward normal for each of the 4 exact rotations:
    // rotY = 0        -> tangent (+1, 0), outward ( 0, -1)
    // rotY = PI       -> tangent (-1, 0), outward ( 0, +1)
    // rotY = +PI/2    -> tangent ( 0,-1), outward (-1,  0)
    // rotY = -PI/2    -> tangent ( 0,+1), outward (+1,  0)
    const outX = -Math.sin(rotY);
    const outZ = -Math.cos(rotY);

    const bayTarget = opts.style === 'ymca_1969_brick' ? 3.35 : 3.8;
    const numBays = Math.max(2, Math.round(length / bayTarget));
    const bayW = length / numBays;
    const totalH = opts.floors * floorH;

    // Choose authentic primary wall, pier, trim & chajja materials per photo-verified style
    let spandrelMat = this.mats.creamPlaster;
    let pierMat = this.mats.whitePlaster;
    let chajjaMat = this.mats.concrete;
    let pierDepth = 0.45;
    let pierWidth = 0.48;

    if (opts.style === 'ymca_1969_brick') {
      // Photos 04, 05, 01, 02: Deep 0.82m projecting terracotta brick piers + recessed brick spandrels!
      spandrelMat = this.mats.makeTiledBrick(bayW, 1.3);
      pierMat = this.mats.makeTiledBrick(0.7, totalH);
      chajjaMat = this.mats.concrete;
      pierDepth = 0.78;
      pierWidth = 0.56;
    } else if (opts.style === 'white_frame_red_brick') {
      // Photos 10, 11, 12 (Vivekanand Aud & Mechanical): White structural columns + white chajjas + red-brick spandrels!
      spandrelMat = this.mats.makeTiledBrick(bayW, 1.25);
      pierMat = this.mats.whitePlaster;
      chajjaMat = this.mats.whitePlaster;
      pierDepth = 0.52;
      pierWidth = 0.5;
    } else if (opts.style === 'cv_raman_modern') {
      // Photos 13 & 14: Crisp white window frames + muted mauve-plum vertical piers + stacked stone ground dado!
      spandrelMat = this.mats.whitePlaster;
      pierMat = this.mats.cvRamanPlum;
      chajjaMat = this.mats.whitePlaster;
      pierDepth = 0.46;
      pierWidth = 0.58;
    } else if (opts.style === 'lalitha_hostel') {
      // Photo 09: White recessed bays + warm taupe-brown vertical columns!
      spandrelMat = this.mats.whitePlaster;
      pierMat = this.mats.lalithaTaupe;
      chajjaMat = this.mats.whitePlaster;
      pierDepth = 0.42;
      pierWidth = 0.62;
    } else if (opts.style === 'cream_chajja_academic') {
      // Photos 15_12, 16_34, 19_10: Cream plaster + dark-brown projecting box-window frames!
      spandrelMat = this.mats.creamPlaster;
      pierMat = this.mats.creamPlaster;
      chajjaMat = this.mats.darkBrownTrim;
      pierDepth = 0.26;
      pierWidth = 0.46;
    } else if (opts.style === 'cafeteria_modern') {
      spandrelMat = this.mats.cafeteriaPeach;
      pierMat = this.mats.cafeteriaPeach;
      chajjaMat = this.mats.champagneAcp;
      pierDepth = 0.34;
      pierWidth = 0.5;
    } else if (opts.style === 'ivory_maroon_academic') {
      /* Measured 2026-11-21 from the library / civil / CS / CV Raman footage:
       * an ivory-cream plaster field, MAROON window surrounds and sill bands, and shallow
       * chajjas with a maroon edge. Slender maroon mullions divide the glazing. This is the
       * most common facade on campus and it was being rendered as plain white. */
      spandrelMat = this.mats.ivoryPlaster;
      pierMat = this.mats.ivoryPlaster;
      chajjaMat = this.mats.maroonTrim;
      pierDepth = 0.30;
      pierWidth = 0.52;
    } else if (opts.style === 'glazed_tile_hall') {
      /* Shakuntalam: a pale sage-grey glazed-tile panel above, a beige stone base band
       * below, and full-height glazed bays at the corners. Flat and modern, quite unlike
       * the older plastered blocks -- matching it to the 1969 brick language was wrong. */
      spandrelMat = this.mats.sageTileClad;
      pierMat = this.mats.sandstoneGate;
      chajjaMat = this.mats.sandstoneGate;
      pierDepth = 0.18;
      pierWidth = 0.44;
    }

    const placeLocalBox = (
      along: number,
      centerY: number,
      outOffset: number,
      sizeAlong: number,
      sizeY: number,
      sizeOut: number,
      mat: THREE.Material,
      destructibleWall = false,
      destructibleGlass = false,
      addCollider = false
    ) => {
      const wx = wallCx + tangentX * along + outX * outOffset;
      const wz = wallCz + tangentZ * along + outZ * outOffset;
      const geom = new THREE.BoxGeometry(sizeAlong, sizeY, sizeOut);

      let mesh: THREE.Mesh;
      if (destructibleWall) {
        const dm = new DestructibleMesh(geom, mat, this.mats.concrete);
        this.destruction.registerWall(dm, this.mats.concrete, 100, `${opts.label} Wall`);
        mesh = dm;
      } else if (destructibleGlass) {
        const dm = new DestructibleMesh(geom, mat, this.mats.glassShardInner);
        this.destruction.registerGlass(dm, this.mats.glassShardInner, `${opts.label} Window`);
        mesh = dm;
      } else {
        mesh = new THREE.Mesh(geom, mat);
      }

      mesh.position.set(wx, centerY, wz);
      mesh.rotation.y = rotY;
      mesh.castShadow = !destructibleGlass;
      mesh.receiveShadow = true;
      parent.add(mesh);

      if (addCollider) {
        const sizeWorldX = Math.abs(tangentX) * sizeAlong + Math.abs(outX) * sizeOut;
        const sizeWorldZ = Math.abs(tangentZ) * sizeAlong + Math.abs(outZ) * sizeOut;
        this.physics.addWallCenterSize(
          new THREE.Vector3(wx, centerY, wz),
          new THREE.Vector3(sizeWorldX, sizeY, sizeWorldZ)
        );
      }
    };

    // A. Projecting Full-Height Vertical Structural Piers at Every Bay Division!
    for (let i = 0; i <= numBays; i++) {
      const along = -length * 0.5 + i * bayW;
      // Skip pier if it falls directly inside an open doorway gap
      if (doorGap && Math.abs(along - doorGap[0]) < doorGap[1] * 0.46) {
        // Place upper-floors pier only (above ground floor doorway!)
        if (opts.floors > 1) {
          const upperH = (opts.floors - 1) * floorH;
          placeLocalBox(
            along,
            plinthH + floorH + upperH * 0.5,
            pierDepth * 0.38,
            pierWidth,
            upperH,
            wallT + pierDepth * 0.75,
            pierMat
          );
        }
        continue;
      }

      const pw = i === 0 || i === numBays ? pierWidth * 1.15 : pierWidth;
      placeLocalBox(
        along,
        plinthH + totalH * 0.5,
        pierDepth * 0.38,
        pw,
        totalH,
        wallT + pierDepth * 0.75,
        pierMat,
        false,
        false,
        true
      );
    }

    // B. Deep Top-Floor Cornice / Brick Loggia Overhang Band across entire facade!
    const topBandMat =
      opts.style === 'ymca_1969_brick'
        ? this.mats.makeTiledBrick(length, 0.75)
        : opts.style === 'white_frame_red_brick' || opts.style === 'cv_raman_modern'
        ? this.mats.whitePlaster
        : spandrelMat;
    placeLocalBox(
      0,
      plinthH + totalH - 0.32,
      pierDepth * 0.42,
      length + 0.15,
      0.64,
      wallT + pierDepth * 0.82,
      topBandMat
    );

    // C. Bay-by-Bay Spandrels, Chajja Sunshades & Recessed Dark-Mullioned Windows!
    for (let b = 0; b < numBays; b++) {
      const bayCenter = -length * 0.5 + (b + 0.5) * bayW;
      const innerBayW = Math.max(0.8, bayW - pierWidth * 0.92);

      for (let f = 0; f < opts.floors; f++) {
        const fy = plinthH + f * floorH;

        // Ground floor open doorway check
        const isDoorBay =
          f === 0 &&
          doorGap !== null &&
          Math.abs(bayCenter - doorGap[0]) < (doorGap[1] + bayW) * 0.48;

        if (isDoorBay) {
          // Only lintel beam above 3.0m doorway opening — NO blocking wall or collider!
          const lintelH = Math.max(0.45, floorH - 3.05);
          placeLocalBox(
            bayCenter,
            fy + floorH - lintelH * 0.5,
            0,
            innerBayW + 0.2,
            lintelH,
            wallT,
            spandrelMat
          );
          continue;
        }

        // 1. Sill / Spandrel Apron Wall (destructible on ground & 2nd floor!)
        const sillH = 1.08;
        const sillMat =
          f === 0 && opts.style === 'cv_raman_modern' ? this.mats.stoneDadoTile : spandrelMat;
        placeLocalBox(
          bayCenter,
          fy + sillH * 0.5,
          0,
          innerBayW + 0.08,
          sillH,
          wallT,
          sillMat,
          f === 0 && isPrimaryFacade,
          false,
          f === 0
        );

        // 2. Upper Floor Lintel Spandrel Band
        const lintelH = 0.68;
        placeLocalBox(
          bayCenter,
          fy + floorH - lintelH * 0.5,
          opts.style === 'ymca_1969_brick' ? 0.14 : 0.08,
          innerBayW + 0.08,
          lintelH,
          wallT + 0.16,
          spandrelMat
        );

        // 3. Projecting Concrete Window Chajja (Sunshade Ledge) + Box Frame!
        const winH = floorH - sillH - lintelH;
        const winW = innerBayW * 0.88;
        const chajjaDepth = opts.style === 'ymca_1969_brick' ? 0.62 : 0.52;
        if (f <= 1) {
          placeLocalBox(
            bayCenter,
            fy + sillH + winH + 0.06,
            chajjaDepth * 0.45,
            winW + 0.24,
            0.11,
            wallT + chajjaDepth * 0.7,
            chajjaMat
          );
        }

        // Cream Academic blocks (Photo 19_10) have full 4-sided projecting brown box-chajja frames!
        if (opts.style === 'cream_chajja_academic') {
          placeLocalBox(
            bayCenter,
            fy + sillH - 0.04,
            0.2,
            winW + 0.24,
            0.09,
            wallT + 0.32,
            chajjaMat
          );
          for (const sideSgn of [-1, 1]) {
            placeLocalBox(
              bayCenter + sideSgn * (winW * 0.5 + 0.06),
              fy + sillH + winH * 0.5,
              0.2,
              0.1,
              winH + 0.12,
              wallT + 0.32,
              chajjaMat
            );
          }
        }

        // 4. Deeply Recessed Dark-Smoked Mullioned Casement Window!
        placeLocalBox(
          bayCenter,
          fy + sillH + winH * 0.5,
          -0.06,
          winW,
          winH,
          0.07,
          this.mats.mullionedWindowDark,
          false,
          f === 0 && isPrimaryFacade
        );

        // 5. Realistic Window/Split AC Unit on ~1 in 5 upper bays (matching Photo 04_55 & 10!)
        if (opts.floors <= 4 && f >= 1 && (b * 3 + f * 5) % 6 === 1) {
          placeLocalBox(
            bayCenter + winW * 0.24,
            fy + sillH + 0.32,
            0.26,
            0.66,
            0.44,
            0.42,
            this.mats.whitePlaster
          );
        }
      }
    }
  }

  /**
   * Clean Recessed Entrance Frame + Subtle Walkable Flush Threshold (NO Forced Giant Porch!)
   */
  private addCleanRecessedDoorFrame(
    group: THREE.Group,
    side: 'north' | 'south' | 'east' | 'west',
    doorCx: number,
    doorCz: number,
    doorW: number,
    plinthH: number,
    floorH: number,
    style: FacadeStyle
  ): void {
    const frameMat =
      style === 'ymca_1969_brick' ? this.mats.darkBrownTrim : this.mats.blackGranitePolished;

    // Open double glass/steel leaf doors swung cleanly inward so player walks right inside!
    const leafW = Math.min(1.15, doorW * 0.28);
    const doorH = Math.min(2.75, floorH - 0.85);

    if (side === 'north' || side === 'south') {
      const sgn = side === 'north' ? -1 : 1;
      // Gentle 1.4m flush threshold ramp from road/paver (y=0) to plinthH
      const rZ0 = side === 'north' ? doorCz - 1.5 : doorCz;
      const rZ1 = side === 'north' ? doorCz : doorCz + 1.5;
      const stepPad = new THREE.Mesh(
        new THREE.BoxGeometry(doorW + 1.0, plinthH, 1.5),
        this.mats.pinkCheckeredTile
      );
      stepPad.position.set(doorCx, plinthH * 0.5, doorCz + sgn * 0.75);
      stepPad.receiveShadow = true;
      group.add(stepPad);
      this.physics.addRamp(
        doorCx - doorW * 0.55,
        rZ0,
        doorCx + doorW * 0.55,
        rZ1,
        side === 'north' ? 0 : plinthH,
        side === 'north' ? plinthH : 0,
        'z'
      );

      for (const sideSgn of [-1, 1]) {
        const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.22, doorH + 0.2, 0.52), frameMat);
        jamb.position.set(doorCx + sideSgn * (doorW * 0.5 - 0.1), plinthH + doorH * 0.5, doorCz);
        const openLeaf = new THREE.Mesh(
          new THREE.BoxGeometry(0.06, doorH, leafW),
          this.mats.glassWindow
        );
        openLeaf.position.set(
          doorCx + sideSgn * (doorW * 0.5 - 0.22),
          plinthH + doorH * 0.5,
          doorCz - sgn * (leafW * 0.5 + 0.15)
        );
        group.add(jamb, openLeaf);
      }
    } else {
      const sgn = side === 'west' ? -1 : 1;
      const rX0 = side === 'west' ? doorCx - 1.5 : doorCx;
      const rX1 = side === 'west' ? doorCx : doorCx + 1.5;
      const stepPad = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, plinthH, doorW + 1.0),
        this.mats.pinkCheckeredTile
      );
      stepPad.position.set(doorCx + sgn * 0.75, plinthH * 0.5, doorCz);
      stepPad.receiveShadow = true;
      group.add(stepPad);
      this.physics.addRamp(
        rX0,
        doorCz - doorW * 0.55,
        rX1,
        doorCz + doorW * 0.55,
        side === 'west' ? 0 : plinthH,
        side === 'west' ? plinthH : 0,
        'x'
      );

      for (const sideSgn of [-1, 1]) {
        const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.52, doorH + 0.2, 0.22), frameMat);
        jamb.position.set(doorCx, plinthH + doorH * 0.5, doorCz + sideSgn * (doorW * 0.5 - 0.1));
        const openLeaf = new THREE.Mesh(
          new THREE.BoxGeometry(leafW, doorH, 0.06),
          this.mats.glassWindow
        );
        openLeaf.position.set(
          doorCx - sgn * (leafW * 0.5 + 0.15),
          plinthH + doorH * 0.5,
          doorCz + sideSgn * (doorW * 0.5 - 0.22)
        );
        group.add(jamb, openLeaf);
      }
    }
  }

  private addSlabWithHole(
    group: THREE.Group,
    minX: number,
    minZ: number,
    maxX: number,
    maxZ: number,
    hMinX: number,
    hMinZ: number,
    hMaxX: number,
    hMaxZ: number,
    topY: number,
    registerWalkable: boolean
  ): void {
    const pieces: [number, number, number, number][] = [
      [minX, minZ, maxX, hMinZ],
      [minX, hMaxZ, maxX, maxZ],
      [minX, hMinZ, hMinX, hMaxZ],
      [hMaxX, hMinZ, maxX, hMaxZ]
    ];
    for (const [x0, z0, x1, z1] of pieces) {
      if (x1 - x0 < 0.15 || z1 - z0 < 0.15) continue;
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(x1 - x0, 0.24, z1 - z0),
        this.mats.concrete
      );
      m.position.set((x0 + x1) * 0.5, topY - 0.12, (z0 + z1) * 0.5);
      m.receiveShadow = true;
      group.add(m);
      if (registerWalkable) {
        this.physics.addFlatSlab(x0, z0, x1, z1, topY);
      }
    }
  }

  private buildIndoorStaircase(
    group: THREE.Group,
    stMinX: number,
    stMaxX: number,
    stMinZ: number,
    stMaxZ: number,
    bottomY: number,
    topY: number
  ): void {
    const numSteps = 14;
    const stepH = (topY - bottomY) / numSteps;
    const stepD = (stMaxZ - stMinZ) / numSteps;
    const stairW = Math.min(2.1, stMaxX - stMinX - 0.3);
    const stairCx = (stMinX + stMaxX) * 0.5;

    for (let i = 0; i < numSteps; i++) {
      const sy = bottomY + (i + 1) * stepH;
      const sz = stMinZ + (i + 0.5) * stepD;
      const step = new THREE.Mesh(
        new THREE.BoxGeometry(stairW, sy - bottomY, stepD + 0.04),
        this.mats.darkGranite
      );
      step.position.set(stairCx, bottomY + (sy - bottomY) * 0.5, sz);
      group.add(step);
    }

    this.physics.addRamp(
      stairCx - stairW * 0.5,
      stMinZ,
      stairCx + stairW * 0.5,
      stMaxZ,
      bottomY,
      topY,
      'z'
    );
  }
}
