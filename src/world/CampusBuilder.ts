import * as THREE from 'three';
import { DestructibleMesh } from '@dgreenheck/three-pinata';
import { BuildingKit } from './BuildingKit';
import { PropLibrary } from './PropLibrary';
import { RoadNetwork } from './RoadNetwork';
import { VegetationLibrary } from './VegetationLibrary';
import { buildCampusPlanting } from './campusPlanting';
import { optimizeStaticScene } from './SceneOptimizer';
import { GROUND_ZONES } from './groundZones';
import { subtractRects, Rect } from './rectMath';
import { VERIFIED_ROADS_2026 } from './RoadNetwork';
import { VERIFIED_BUILDINGS_2026 } from '../config/campus2026';

export class CampusBuilder {
  private kit: BuildingKit;
  private props: PropLibrary;
  private roads: RoadNetwork;
  private veg: VegetationLibrary;

  constructor(kit: BuildingKit, props: PropLibrary) {
    this.kit = kit;
    this.props = props;
    this.roads = new RoadNetwork(kit.mats, kit.physics);
    this.veg = new VegetationLibrary(kit.mats);
  }

  public build(scene: THREE.Scene): THREE.Group {
    const root = new THREE.Group();
    root.name = 'YMCA_Verified_2026_Campus';
    scene.add(root);

    this.buildCrispGroundAndVerifiedRoads(root);
    this.buildPerimeterWallsAndAllFourGates(root);
    this.buildNorthSportsLalChowkAndSlopedBridge(root);
    this.buildNorthDispensaryWingAndHBlockStaffQuarters(root);
    this.buildCentral1969RedBrickAcademicSpine(root);
    this.buildSouthWestCafeteriaIOBBankAndCCSD(root);
    this.buildSouthCentralShakuntalamWorkshopMechAndCVRaman(root);
    this.buildEastCourtyardLabsAndGirlsHostels(root);
    this.build300mSurroundingFaridabadContext(root);
    this.buildNaturalMultiCrownTreesAndCampusProps(root);

    // Collapse ~16k static meshes into one draw call per material.
    const opt = optimizeStaticScene(root);
    console.info(
      `[optimizer] ${opt.before} meshes -> ${opt.after} batches ` +
        `(${opt.mergedMeshes} merged, ${opt.skipped} kept live)`
    );

    return root;
  }

  /**
   * 1. Anti-Tiled Ground + Complete Campus Road Network (Including Right-Side & South Exit Roads!)
   */
  private buildCrispGroundAndVerifiedRoads(root: THREE.Group): void {
    const mats = this.kit.mats;

    // ==================================================================
    // A. ZONED CAMPUS GROUND
    // The real campus is NOT one flat green field. Measured from the
    // reference stills, the surfaces are:
    //   lawn        rgb(69,85,46)    olive-green, only fields/verges
    //   earth       rgb(135,106,83)  compacted red-brown soil
    //   brick paver rgb(136,103,92)  terracotta block paving
    //   concrete    rgb(142,139,138) light grey slabs
    // Each zone is an explicit rectangle, so no random grass blocks appear.
    // ==================================================================
    const lawnBase = new THREE.Mesh(new THREE.PlaneGeometry(1100, 1100), mats.grassLawn);
    lawnBase.rotation.x = -Math.PI * 0.5;
    lawnBase.position.y = -0.03;
    lawnBase.receiveShadow = true;
    root.add(lawnBase);

    const zone = (
      [x0, z0, x1, z1]: [number, number, number, number],
      material: THREE.Material,
      y: number
    ) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), material);
      m.rotation.x = -Math.PI * 0.5;
      m.position.set((x0 + x1) * 0.5, y, (z0 + z1) * 0.5);
      m.receiveShadow = true;
      root.add(m);
    };
    const paverZone = (r: [number, number, number, number]) =>
      zone(r, mats.makeTiledPaver(r[2] - r[0], r[3] - r[1]), 0.002);
    // Bare earth now uses the MEASURED material: the 2026 clip gives #656562, a neutral
    // grey-brown. The old zone tinted a grass texture pink (0xa88a6e), which is why the
    // tree strips read as garden soil rather than compacted campus dust.
    const earthZone = (r: [number, number, number, number]) =>
      zone(r, mats.bareCompactedEarth, 0.001);
    const concreteZone = (r: [number, number, number, number]) => zone(r, mats.concreteRoadSlab, 0.003);

    /** Ground events for a non-road zone: leaf litter, dust and wear. */
    const zoneWear = (
      r: [number, number, number, number],
      kinds: { patch?: number; crack?: number; oil?: number; dust?: number },
      density: number,
      y: number
    ) => {
      if (!mats.groundDecals) return;
      const area = (r[2] - r[0]) * (r[3] - r[1]);
      if (area < 60) return;
      mats.groundDecals.scatter(root, r, { density, y, kinds });
    };

    // Zones come from groundZones.ts so `npm run audit` can prove none of them
    // lands on a carriageway (that produced stray paved panels across the road).
    // Each zone is clipped against every road corridor first, otherwise a paved
    // panel would be drawn straight across the carriageway (the stray flat panels
    // that showed up on the road in the preview).
    const roadRects: Rect[] = VERIFIED_ROADS_2026.map((r) => r.rect as Rect);
    for (const z of GROUND_ZONES) {
      for (const piece of subtractRects(z.rect, roadRects)) {
        if (z.kind === 'earth') {
          earthZone(piece);
          zoneWear(piece, { crack: 0.15, oil: 0.1, dust: 0.75 }, 1.6, 0.006);
        } else if (z.kind === 'paver') {
          paverZone(piece);
          zoneWear(piece, { patch: 0.25, crack: 0.35, oil: 0.1, dust: 0.3 }, 1.5, 0.007);
        } else {
          concreteZone(piece);
          zoneWear(piece, { patch: 0.3, crack: 0.3, oil: 0.15, dust: 0.25 }, 1.4, 0.008);
        }
      }
    }

    // C. ------------------------------------------------------------------
    // ROAD NETWORK — every carriageway is generated from VERIFIED_ROADS_2026 and
    // clipped against solid building footprints so no road can ever be drawn
    // through a wall. Each road carries a real cross-section: kerb stone,
    // footpath, storm-drain channel, red-brick planter + hedge and avenue lamps.
    // ---------------------------------------------------------------------
    this.roads.setObstacles(
      VERIFIED_BUILDINGS_2026.filter((b) => b.floors > 0 && b.style !== 'open_ground').map(
        (b) => b.rect as [number, number, number, number]
      )
    );
    this.roads.setVegetation(this.veg);
    this.roads.build(root, (parent, lx, lz, dir) => this.buildCampusStreetLamp(parent, lx, lz, dir));

    // Standpipe main running along the Shakuntalam road (the red fire main in the video)
    const firePipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.075, 58, 8),
      mats.fireHydrantRed
    );
    firePipe.rotation.x = Math.PI * 0.5;
    firePipe.position.set(-58.45, 0.28, 46);
    root.add(firePipe);

    // D. Landscaped garden strip + low brick planter + white steel railing in
    //    front of the 1969 red-brick academic spine (Photo 05 & 04).
    for (const [gx0, gx1] of [
      [-86, -72.5],
      [-65.5, -58],
      [-50, 20]
    ]) {
      const gl = gx1 - gx0;
      const gc = (gx0 + gx1) * 0.5;
      const lowBrick = new THREE.Mesh(new THREE.BoxGeometry(gl, 0.24, 0.24), mats.redBrick);
      lowBrick.position.set(gc, 0.12, -17.5);
      const railTop = new THREE.Mesh(new THREE.BoxGeometry(gl, 0.04, 0.04), mats.paintedPipeWhite);
      railTop.position.set(gc, 0.58, -17.5);
      const railMid = new THREE.Mesh(new THREE.BoxGeometry(gl, 0.03, 0.03), mats.paintedPipeWhite);
      railMid.position.set(gc, 0.38, -17.5);
      root.add(lowBrick, railTop, railMid);
      for (let px = gx0 + 0.5; px <= gx1 - 0.5; px += 2.4) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.52, 0.04), mats.paintedPipeWhite);
        post.position.set(px, 0.34, -17.5);
        root.add(post);
      }
      this.veg.hedge(root, gx0 + 0.4, -16.2, gx1 - 0.4, -16.2, 0.55, 0.8);
    }
  }

  private buildCampusStreetLamp(parent: THREE.Object3D, x: number, z: number, armDirZ: number): void {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.1, 6.2, 8),
      this.kit.mats.darkSteel
    );
    pole.position.set(x, 3.1, z);
    pole.castShadow = true;
    parent.add(pole);

    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.08, 1.3),
      this.kit.mats.darkSteel
    );
    arm.position.set(x, 6.1, z + armDirZ * 0.5);
    parent.add(arm);

    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfffbeb,
      emissive: 0xfde68a,
      emissiveIntensity: 0.35,
      roughness: 0.2
    });
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.55), bulbMat);
    head.position.set(x, 6.02, z + armDirZ * 1.0);
    parent.add(head);
    this.kit.destruction.registerLight(head, 'Campus Streetlamp');
  }

  /**
   * 2. Campus Boundary Walls & All 4 Photo-Verified Gates (G1 Main, G2 SW Exit, G3 NE Exit, G4 Hostel)
   */
  private buildPerimeterWallsAndAllFourGates(root: THREE.Group): void {
    const mats = this.kit.mats;

    const addBoundarySegment = (x0: number, z0: number, x1: number, z1: number, h = 2.55) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      if (len < 0.5) return;
      const wall = new THREE.Mesh(
        new THREE.BoxGeometry(len, h, 0.36),
        mats.makeTiledBrick(len, h)
      );
      wall.position.set((x0 + x1) * 0.5, h * 0.5, (z0 + z1) * 0.5);
      wall.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
      wall.castShadow = true;
      wall.receiveShadow = true;
      root.add(wall);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(len + 0.08, 0.12, 0.46), mats.sandstoneGate);
      cap.position.set(wall.position.x, h + 0.06, wall.position.z);
      cap.rotation.y = wall.rotation.y;
      root.add(cap);

      const sx = Math.abs(x1 - x0) > Math.abs(z1 - z0) ? len : 0.5;
      const sz = Math.abs(x1 - x0) > Math.abs(z1 - z0) ? 0.5 : len;
      this.kit.physics.addWallCenterSize(wall.position, new THREE.Vector3(sx, h, sz));
    };

    // West Boundary Wall along NH-44 (Open at G1 Z=-34..-15 and G2 Z=81..91!)
    addBoundarySegment(-173, -120, -173, -34.2);
    addBoundarySegment(-173, -14.8, -173, 81.2);
    addBoundarySegment(-173, 90.8, -173, 114.5);

    // North Boundary Wall along Sector-6 North Road (Open at G3 NE Exit Gate X=159..168.5!)
    addBoundarySegment(-173, -120, 159.0, -120);
    addBoundarySegment(168.5, -120, 173, -120);

    // East Boundary Wall (Solid border with Anil Rubber & India Forge factories!)
    addBoundarySegment(173, -120, 173, 114.5);

    // South Boundary Wall (Cleanly outside the Z=103..110.5 South Perimeter Exit Road!)
    addBoundarySegment(-173, 114.5, 173, 114.5);

    // --- GATE 1 (G1): YMCA MOB GOLDEN JUBILEE SANDSTONE MONUMENT GATE (-173, -24, Photo 01_golden_jubilee!) ---
    const g1 = new THREE.Group();
    g1.position.set(-173, 0, -24);
    root.add(g1);

    for (const [zOff, wZ] of [[-9.4, 1.4], [-4.8, 1.5], [4.8, 1.5], [9.4, 1.4]]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(2.3, 6.4, wZ), mats.sandstoneGate);
      pier.position.set(0, 3.2, zOff);
      pier.castShadow = true;
      g1.add(pier);
      this.kit.physics.addWallCenterSize(
        new THREE.Vector3(-173, 3.2, -24 + zOff),
        new THREE.Vector3(2.3, 6.4, wZ)
      );
    }

    const lintel = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.5, 20.8), mats.sandstoneGate);
    lintel.position.set(0, 7.15, 0);
    lintel.castShadow = true;
    const crownBox = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.4, 6.6), mats.sandstoneGate);
    crownBox.position.set(0, 8.6, -5.2);
    g1.add(lintel, crownBox);

    const g1Title = mats.makeSignBoardMaterial(
      'YMCA MOB GOLDEN JUBILEE GATE',
      'J.C. BOSE UNIVERSITY OF SCIENCE & TECHNOLOGY, YMCA, FARIDABAD',
      '#b89c7d',
      '#fffbeb',
      '#f59e0b',
      true
    );
    for (const [xSide, ry] of [[-1.42, -Math.PI * 0.5], [1.42, Math.PI * 0.5]] as [number, number][]) {
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(19.6, 1.32), g1Title);
      plate.position.set(xSide, 7.15, 0);
      plate.rotation.y = ry;
      g1.add(plate);
    }

    // Security Guard Cabin on North side of Gate 1 (Photo 01!)
    const guardBox = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.3, 3.8), mats.sandstoneGate);
    guardBox.position.set(0.6, 1.65, -7.1);
    const guardWin = new THREE.Mesh(new THREE.BoxGeometry(3.9, 1.05, 1.5), mats.mullionedWindowDark);
    guardWin.position.set(0.6, 1.9, -7.1);
    g1.add(guardBox, guardWin);
    this.kit.physics.addWallCenterSize(new THREE.Vector3(-172.4, 1.65, -31.1), new THREE.Vector3(3.8, 3.3, 3.8));

    // Swung-open horizontal steel slat gates
    for (const sgn of [-1, 1]) {
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.35, 0.1), mats.chromeMetal);
      leaf.position.set(2.0, 1.25, sgn * 3.85);
      leaf.rotation.y = sgn * 0.14;
      g1.add(leaf);
    }

    // Yellow-and-Black Boom Barrier placed AT X = -154 (EAST of the X=-161 Right-Side Exit Road, matching Photo 01_28!)
    const boomPost = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.12, 0.32), mats.darkSteel);
    boomPost.position.set(-154, 0.56, -27.8);
    const boomBar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 6.4, 8),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 })
    );
    boomBar.position.set(-154, 1.04, -24.8);
    boomBar.rotation.x = Math.PI * 0.37; // Raised diagonally so cars/players pass!
    root.add(boomPost, boomBar);

    // Official Physical Campus Map Board on North lawn at X = -156, Z = -29.2 (exact match to Photo 01_28!)
    this.buildCampusMapBoard(root, -156, -29.2, 0);

    // Right-Side Exit Road Directional Sign ("→ BANK / ATM / CAFETERIA / EXIT GATE NO. 2")
    const rightRoadSign = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.72, 2.3),
      mats.makeSignBoardMaterial(
        '→ IOB BANK / ATM / CAFETERIA',
        'STRAIGHT SOUTH TO EXIT GATE NO. 2',
        '#f8fafc',
        '#0f172a',
        '#164187'
      )
    );
    rightRoadSign.position.set(-165.4, 2.05, -18.2);
    const rPost = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 8), mats.darkSteel);
    rPost.position.set(-165.4, 1.1, -18.2);
    root.add(rightRoadSign, rPost);

    // --- GATE 2 (G2): SW EXIT GATE + CREAM-AND-GREEN KIRLOSKAR SILENT GENERATOR (-170, 86, Photos 06 & 16_02!) ---
    for (const zOff of [-4.4, 4.4]) {
      const p2 = new THREE.Mesh(new THREE.BoxGeometry(1.15, 3.2, 1.15), mats.sandstoneGate);
      p2.position.set(-173, 1.6, 86 + zOff);
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(3.5, 2.4, 0.08), mats.chromeMetal);
      leaf.position.set(-171.2, 1.25, 86 + zOff * 0.88);
      root.add(p2, leaf);
    }
    // Photo 06 & 16_02: Cream-white Kirloskar silent generator with green stripe on North curb inside Gate 2!
    const genset = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 1.85, 1.55),
      new THREE.MeshStandardMaterial({ color: 0xe5e2d9, roughness: 0.55, metalness: 0.2 })
    );
    genset.position.set(-167.8, 1.02, 80.6);
    const genStripe = new THREE.Mesh(
      new THREE.BoxGeometry(3.44, 0.18, 1.58),
      new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.5 })
    );
    genStripe.position.set(-167.8, 1.05, 80.6);
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.1, 8), mats.darkSteel);
    exhaust.position.set(-166.8, 2.35, 80.6);
    root.add(genset, genStripe, exhaust);
    this.kit.physics.addWallCenterSize(genset.position, new THREE.Vector3(3.5, 1.9, 1.65));

    // --- GATE 3 (G3): NORTH-EAST SECTOR-6 EXIT GATE (+163.8, -120 — Direct Exit from East Perimeter Road!) ---
    for (const xOff of [-4.4, 4.4]) {
      const p3 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 3.1, 1.1), mats.sandstoneGate);
      p3.position.set(163.8 + xOff, 1.55, -120);
      const leaf3 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.3, 3.4), mats.chromeMetal);
      leaf3.position.set(163.8 + xOff * 0.88, 1.2, -118.2);
      root.add(p3, leaf3);
    }

    // --- GATE 4 (G4): GIRLS HOSTEL INTERNAL SECURITY GATE (+92, 55.5, Photo 07_58!) ---
    for (const zOff of [-3.6, 3.6]) {
      const p4 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.9, 0.95), mats.sandstoneGate);
      p4.position.set(92, 1.45, 55.5 + zOff);
      root.add(p4);
    }
    const g4Sign = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.72, 7.6),
      mats.makeSignBoardMaterial(
        'बालिका छात्रावास परिसर • GIRLS HOSTEL COMPLEX',
        'RESTRICTED ENTRY • SECURITY CHECKPOINT',
        '#1e3a8a',
        '#ffffff',
        '#fde047'
      )
    );
    g4Sign.position.set(92, 3.25, 55.5);
    root.add(g4Sign);
  }

  private buildCampusMapBoard(parent: THREE.Object3D, x: number, z: number, rotY: number): void {
    const grp = new THREE.Group();
    grp.position.set(x, 0, z);
    grp.rotation.y = rotY;
    for (const sx of [-1.85, 1.85]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.9, 8), this.kit.mats.chromeMetal);
      p.position.set(sx, 1.45, 0);
      grp.add(p);
    }
    const backing = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.05, 0.08), this.kit.mats.darkSteel);
    backing.position.set(0, 1.78, 0);
    const mapFace = new THREE.Mesh(new THREE.PlaneGeometry(3.68, 1.94), this.kit.mats.physicalCampusMapBoard);
    mapFace.position.set(0, 1.78, 0.05);
    const mapBack = new THREE.Mesh(new THREE.PlaneGeometry(3.68, 1.94), this.kit.mats.physicalCampusMapBoard);
    mapBack.position.set(0, 1.78, -0.05);
    mapBack.rotation.y = Math.PI;
    grp.add(backing, mapFace, mapBack);
    parent.add(grp);
  }

  /**
   * 3. North-West Sports Ground (B01), Basketball Court (B02), Red-Brick Amphitheatre (B03),
   *    Lal Chowk Concrete-Grid Courtyard (B04) & Sloped Einstein Brick Ramp-Bridge (Photo 17!)
   */
  private buildNorthSportsLalChowkAndSlopedBridge(root: THREE.Group): void {
    const mats = this.kit.mats;

    // ------------------------------------------------------------------
    // B01: UNIVERSITY SPORTS GROUND (-156..-10, -110..-38)
    // Rebuilt as a real athletic ground: a red-cinder 400 m track of six lanes
    // around a turf infield carrying football markings and a clay cricket
    // strip, ringed by a chain-link fence on concrete posts with floodlights.
    // ------------------------------------------------------------------
    const GROUND_CX = -88;
    const GROUND_CZ = -74;
    const trackL = 66;   // straight length
    const trackR = 31;   // outer radius
    const laneW = 1.25;

    // Turf infield
    const pitch = new THREE.Mesh(new THREE.PlaneGeometry(128, 68), mats.grassSportsPitch);
    pitch.rotation.x = -Math.PI * 0.5;
    pitch.position.set(GROUND_CX, 0.012, GROUND_CZ);
    pitch.receiveShadow = true;
    root.add(pitch);

    // Stadium-shaped path helper (straights along X, semicircular ends)
    const stadiumPath = (target: THREE.Path | THREE.Shape, halfStraight: number, radius: number) => {
      target.moveTo(-halfStraight, -radius);
      target.lineTo(halfStraight, -radius);
      target.absarc(halfStraight, 0, radius, -Math.PI * 0.5, Math.PI * 0.5, false);
      target.lineTo(-halfStraight, radius);
      target.absarc(-halfStraight, 0, radius, Math.PI * 0.5, Math.PI * 1.5, false);
      return target;
    };

    // Red cinder track ring
    const trackShape = stadiumPath(new THREE.Shape(), trackL * 0.5, trackR) as THREE.Shape;
    const trackHole = stadiumPath(
      new THREE.Path(),
      trackL * 0.5,
      trackR - laneW * 6
    ) as THREE.Path;
    trackShape.holes.push(trackHole);
    const cinder = new THREE.MeshStandardMaterial({ color: 0x9c4a30, roughness: 0.96, metalness: 0.0 });
    const track = new THREE.Mesh(new THREE.ShapeGeometry(trackShape, 24), cinder);
    track.rotation.x = -Math.PI * 0.5;
    track.position.set(GROUND_CX, 0.02, GROUND_CZ);
    track.receiveShadow = true;
    root.add(track);

    // Six painted lane arcs + the inner/outer boundary lines
    for (let lane = 0; lane <= 6; lane++) {
      const r = trackR - laneW * lane;
      if (r <= 0) continue;
      const ringShape = stadiumPath(new THREE.Shape(), trackL * 0.5, r) as THREE.Shape;
      const holeR = r - 0.09;
      ringShape.holes.push(stadiumPath(new THREE.Path(), trackL * 0.5, holeR) as THREE.Path);
      const line = new THREE.Mesh(new THREE.ShapeGeometry(ringShape, 24), mats.roadPaintWhite);
      line.rotation.x = -Math.PI * 0.5;
      line.position.set(GROUND_CX, 0.028, GROUND_CZ);
      root.add(line);
    }

    // Football markings on the infield turf
    const infieldHalfW = trackL * 0.5 + (trackR - laneW * 6) * 0.55;
    const infieldHalfD = (trackR - laneW * 6) * 0.78;
    const mark = (
      w: number,
      d: number,
      x: number,
      z: number,
      rot = 0,
      mat: THREE.Material = mats.roadPaintWhite
    ) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
      m.rotation.x = -Math.PI * 0.5;
      m.rotation.z = rot;
      m.position.set(GROUND_CX + x, 0.026, GROUND_CZ + z);
      root.add(m);
    };
    // touchlines
    mark(infieldHalfW * 2, 0.14, 0, -infieldHalfD);
    mark(infieldHalfW * 2, 0.14, 0, infieldHalfD);
    mark(0.14, infieldHalfD * 2, -infieldHalfW, 0);
    mark(0.14, infieldHalfD * 2, infieldHalfW, 0);
    // halfway line + centre circle
    mark(0.14, infieldHalfD * 2, 0, 0);
    const centreCircle = new THREE.Mesh(
      new THREE.RingGeometry(8.9, 9.05, 48),
      mats.roadPaintWhite
    );
    centreCircle.rotation.x = -Math.PI * 0.5;
    centreCircle.position.set(GROUND_CX, 0.026, GROUND_CZ);
    root.add(centreCircle);
    // penalty areas
    for (const side of [-1, 1]) {
      mark(0.14, 22.0, side * (infieldHalfW - 15.0), 0);
      mark(15.0, 0.14, side * (infieldHalfW - 7.5), -11.0);
      mark(15.0, 0.14, side * (infieldHalfW - 7.5), 11.0);
      mark(0.14, 8.0, side * (infieldHalfW - 5.6), 0);
    }

    // Clay cricket strip across the middle with stumps at both ends
    const clay = new THREE.MeshStandardMaterial({ color: 0xb59168, roughness: 0.97 });
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(20.0, 2.9), clay);
    strip.rotation.x = -Math.PI * 0.5;
    strip.position.set(GROUND_CX, 0.03, GROUND_CZ);
    strip.receiveShadow = true;
    root.add(strip);
    for (const sx of [-9.4, 9.4]) {
      for (const dz of [-0.12, 0, 0.12]) {
        const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.72, 6), mats.whitePlaster);
        stump.position.set(GROUND_CX + sx, 0.36, GROUND_CZ + dz);
        root.add(stump);
      }
    }

    // Goal frames at both ends of the infield
    for (const side of [-1, 1]) {
      const gx = GROUND_CX + side * (infieldHalfW - 0.6);
      for (const pz of [-3.66, 3.66]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 2.44, 10), mats.whitePlaster);
        post.position.set(gx, 1.22, GROUND_CZ + pz);
        post.castShadow = true;
        root.add(post);
      }
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 7.32, 10), mats.whitePlaster);
      bar.rotation.x = Math.PI * 0.5;
      bar.position.set(gx, 2.44, GROUND_CZ);
      root.add(bar);
      // net
      const net = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 2.2, 7.2),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.9, transparent: true, opacity: 0.28 })
      );
      net.position.set(gx + side * 0.8, 1.1, GROUND_CZ);
      root.add(net);
    }

    // Long-jump pit + runway along the north straight
    const pit = new THREE.Mesh(new THREE.PlaneGeometry(8.0, 2.8), new THREE.MeshStandardMaterial({ color: 0xd9c39a, roughness: 1 }));
    pit.rotation.x = -Math.PI * 0.5;
    pit.position.set(GROUND_CX + 34, 0.032, GROUND_CZ - 34.5);
    root.add(pit);
    const runway = new THREE.Mesh(new THREE.PlaneGeometry(30.0, 1.25), cinder);
    runway.rotation.x = -Math.PI * 0.5;
    runway.position.set(GROUND_CX + 20, 0.031, GROUND_CZ - 34.5);
    root.add(runway);

    // Chain-link boundary fence on concrete posts, with a gate on the south side
    const fenceX0 = -156;
    const fenceX1 = -24;
    const fenceZ0 = -110;
    const fenceZ1 = -38;
    const fenceMat = new THREE.MeshStandardMaterial({
      color: 0x7f8a94,
      roughness: 0.6,
      metalness: 0.35,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide
    });
    const fenceRun = (
      x0: number,
      z0: number,
      x1: number,
      z1: number,
      skip?: [number, number]
    ) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      if (len < 1) return;
      const ang = -Math.atan2(z1 - z0, x1 - x0);
      const cx = (x0 + x1) * 0.5;
      const cz = (z0 + z1) * 0.5;

      if (!skip) {
        const panel = new THREE.Mesh(new THREE.PlaneGeometry(len, 1.9), fenceMat);
        panel.position.set(cx, 0.95, cz);
        panel.rotation.y = ang;
        root.add(panel);
      } else {
        // leave an opening for the entrance gate
        const [s0, s1] = skip;
        const seg = (a: number, b: number) => {
          if (b - a < 0.5) return;
          const p0 = [x0 + (x1 - x0) * a, z0 + (z1 - z0) * a];
          const p1 = [x0 + (x1 - x0) * b, z0 + (z1 - z0) * b];
          const panel = new THREE.Mesh(new THREE.PlaneGeometry(len * (b - a), 1.9), fenceMat);
          panel.position.set((p0[0] + p1[0]) * 0.5, 0.95, (p0[1] + p1[1]) * 0.5);
          panel.rotation.y = ang;
          root.add(panel);
        };
        seg(0, s0);
        seg(s1, 1);
      }

      // concrete posts + top rail
      const posts = Math.max(2, Math.round(len / 6));
      for (let i = 0; i <= posts; i++) {
        const t = i / posts;
        const px = x0 + (x1 - x0) * t;
        const pz = z0 + (z1 - z0) * t;
        if (skip) {
          const tt = t;
          if (tt > skip[0] && tt < skip[1]) continue;
        }
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.1, 0.16), mats.concrete);
        post.position.set(px, 1.05, pz);
        post.castShadow = true;
        root.add(post);
      }
      const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.07, 0.07), mats.darkSteel);
      rail.position.set(cx, 1.95, cz);
      rail.rotation.y = ang;
      root.add(rail);

      this.kit.physics.addWallCenterSize(new THREE.Vector3(cx, 1.0, cz), new THREE.Vector3(
        Math.abs(x1 - x0) + 0.2,
        2.0,
        Math.abs(z1 - z0) + 0.2
      ));
    };
    fenceRun(fenceX0, fenceZ0, fenceX1, fenceZ0);            // north
    fenceRun(fenceX0, fenceZ0, fenceX0, fenceZ1);            // west
    fenceRun(fenceX1, fenceZ0, fenceX1, fenceZ1);            // east
    fenceRun(fenceX0, fenceZ1, fenceX1, fenceZ1, [0.46, 0.54]); // south, with entry gate

    // Cantilever floodlight masts at the four corners
    for (const [fx, fz] of [
      [fenceX0 + 5, fenceZ0 + 5],
      [fenceX1 - 5, fenceZ0 + 5],
      [fenceX0 + 5, fenceZ1 - 5],
      [fenceX1 - 5, fenceZ1 - 5]
    ] as [number, number][]) {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.22, 13.5, 10), mats.darkSteel);
      mast.position.set(fx, 6.75, fz);
      mast.castShadow = true;
      root.add(mast);

      const headDir = new THREE.Vector3(GROUND_CX - fx, 0, GROUND_CZ - fz).normalize();
      const head = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.72, 0.3), mats.darkSteel);
      head.position.set(fx + headDir.x * 1.1, 13.4, fz + headDir.z * 1.1);
      head.rotation.y = -Math.atan2(headDir.z, headDir.x) + Math.PI * 0.5;
      head.rotation.x = 0.42;
      root.add(head);
      for (let i = -1; i <= 1; i++) {
        const lamp = new THREE.Mesh(
          new THREE.BoxGeometry(0.44, 0.36, 0.1),
          new THREE.MeshStandardMaterial({
            color: 0xdfe7ee,
            emissive: 0xfff3cf,
            emissiveIntensity: 0.35,
            roughness: 0.3
          })
        );
        lamp.position.set(fx + headDir.x * 1.28 + i * 0.55 * -headDir.z, 13.32, fz + headDir.z * 1.28 + i * 0.55 * headDir.x);
        root.add(lamp);
      }
    }

    // Sports store / scorer's room, tucked inside the SW corner of the ground
    const store = new THREE.Mesh(new THREE.BoxGeometry(7.0, 3.0, 4.0), mats.makeTiledBrick(7.0, 3.0));
    store.position.set(-140, 1.5, -40.2);
    store.castShadow = true;
    store.receiveShadow = true;
    root.add(store);
    this.kit.physics.addWallCenterSize(store.position, new THREE.Vector3(7.0, 3.0, 4.0));
    const storeRoof = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.18, 4.6), mats.terracottaRoofSheet);
    storeRoof.position.set(-140, 3.09, -40.2);
    storeRoof.castShadow = true;
    root.add(storeRoof);

    // B02: Outdoor Blue-and-Ochre Basketball Court (-22..-3, -70..-40 — Photo 07!)
    const bball = new THREE.Mesh(new THREE.PlaneGeometry(19, 30), mats.basketballCourt);
    bball.rotation.x = -Math.PI * 0.5;
    bball.position.set(-12.5, 0.025, -55);
    bball.receiveShadow = true;
    root.add(bball);

    for (const [hz, dir] of [[-68.2, 1], [-41.8, -1]] as [number, number][]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.3, 8), mats.paintedPipeWhite);
      pole.position.set(-12.5, 1.65, hz);
      const board = new DestructibleMesh(
        new THREE.BoxGeometry(1.8, 1.05, 0.06),
        mats.glassWindow,
        mats.glassShardInner
      );
      board.position.set(-12.5, 3.1, hz + dir * 0.55);
      this.kit.destruction.registerGlass(board, mats.glassShardInner, 'Basketball Backboard');
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(0.24, 0.025, 8, 16),
        new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.4 })
      );
      rim.rotation.x = Math.PI * 0.5;
      rim.position.set(-12.5, 2.82, hz + dir * 0.85);
      root.add(pole, board, rim);
    }

    // B03: Walkable Red-Brick Tiered Amphitheatre / Sports Stand (+2..+14, -68..-48 — Photo 07!)
    for (let t = 0; t < 7; t++) {
      const tx0 = 2.0 + t * 1.38;
      const tx1 = tx0 + 1.44;
      const ty = (t + 1) * 0.56;
      const step = new THREE.Mesh(new THREE.BoxGeometry(1.46, ty, 20), mats.makeTiledBrick(2, ty));
      step.position.set((tx0 + tx1) * 0.5, ty * 0.5, -58);
      step.castShadow = true;
      step.receiveShadow = true;
      root.add(step);
      this.kit.physics.addFlatSlab(tx0, -68, tx1, -48, ty);
    }
    this.kit.physics.addRamp(1.8, -68, 11.8, -48, 0.05, 3.95, 'x');

    const sportsWall = new THREE.Mesh(new THREE.BoxGeometry(2.4, 4.6, 20), mats.makeTiledBrick(20, 4.6));
    sportsWall.position.set(12.8, 2.3, -58);
    root.add(sportsWall);
    this.kit.physics.addWallCenterSize(sportsWall.position, new THREE.Vector3(2.4, 4.6, 20));

    // B04: Lal Chowk Concrete-Grid Student Courtyard (X = 0..21, Z = -48..-28.5 — Photos 06 & 17!)
    const lalChowk = new THREE.Mesh(new THREE.PlaneGeometry(21, 19.5), mats.lalChowkGrid);
    lalChowk.rotation.x = -Math.PI * 0.5;
    lalChowk.position.set(10.5, 0.032, -38.2);
    lalChowk.receiveShadow = true;
    root.add(lalChowk);

    // Photo 17: Sloped Red-Brick Ramp-Bridge + Underpass Arch with Einstein "LEARNING IS A CONTINUOUS PROCESS" Mural!
    // Climbs from X = 8.0 (y = 0) up to X = 22.8 (y = 4.95) along Z = -34.2..-31.4, connecting straight onto the 2nd-Floor Overpass Bridge!
    const rampSteps = 18;
    for (let i = 0; i < rampSteps; i++) {
      const rx = THREE.MathUtils.lerp(8.2, 22.5, (i + 0.5) / rampSteps);
      const ry = 4.95 * ((i + 1) / rampSteps);
      // Leave an underpass arch opening between X = 15.2..19.2 (Photo 17!)
      if (rx > 15.2 && rx < 19.2) {
        const archBeam = new THREE.Mesh(new THREE.BoxGeometry(0.88, 1.45, 2.8), mats.redBrick);
        archBeam.position.set(rx, ry - 0.65, -32.8);
        root.add(archBeam);
      } else {
        const blk = new THREE.Mesh(new THREE.BoxGeometry(0.88, ry, 2.8), mats.makeTiledBrick(1.0, ry));
        blk.position.set(rx, ry * 0.5, -32.8);
        blk.castShadow = true;
        root.add(blk);
      }
      // Brick side parapet along sloped ramp
      const sidePar = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.95, 0.28), mats.redBrick);
      sidePar.position.set(rx, ry + 0.45, -34.1);
      root.add(sidePar);
    }
    this.kit.physics.addRamp(8.0, -34.2, 22.8, -31.4, 0.04, 4.95, 'x');

    // Einstein Black-and-White Student Mural on the South brick face of the sloped bridge (Photo 17!)
    const mural = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.3), mats.einsteinMural);
    mural.rotation.y = Math.PI;
    mural.position.set(13.2, 1.85, -34.26);
    root.add(mural);
  }

  /**
   * 4. North Dispensary & VC Lodge (B05, Photo 06_36!), North 1969 Red-Brick Wing (B06, Photo 07!),
   *    and Two True H-Shaped 5F Staff Residential Quarters (B07 & B08 — ZERO fake department nameboards!)
   */
  private buildNorthDispensaryWingAndHBlockStaffQuarters(root: THREE.Group): void {
    // B05: University Health Centre / Dispensary (21..42, -102..-78 — Photo 06_36_dispensary!)
    const disp = this.kit.buildEnterableBuilding(root, {
      rect: [21, -102, 42, -78],
      floors: 2,
      plinthH: 0.14,
      style: 'ymca_1969_brick',
      label: 'University Health Centre & Dispensary',
      entranceSide: 'south',
      doorWidth: 3.8
    });
    // Furnish Dispensary clinic interior (Doctor desk + green examination bed + medicine shelf!)
    this.props.spawnProp(disp.group, 'metal_office_desk', 28, disp.floorY, -88, 0);
    this.props.spawnProp(disp.group, 'WoodenChair_01', 28, disp.floorY, -89.2, 0, [0.95, 0.46, 0.95]);
    this.props.spawnProp(disp.group, 'Shelf_01', 23.5, disp.floorY, -90, Math.PI * 0.5, [1.1, 1.1, 1.1]);
    const clinicBed = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.65, 0.95),
      new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.7 })
    );
    clinicBed.position.set(36.5, disp.floorY + 0.33, -88);
    disp.group.add(clinicBed);
    this.props.addCeilingFansAndLights(disp.group, 22, -101, 41, -79, disp.ceilY, 2, 2);

    // B06: North 1969 Red-Brick IT & MCA Wing (21..56, -66..-34 — Photo 07 shows exposed 1969 red brick + solar panels!)
    const b06 = this.kit.buildEnterableBuilding(root, {
      rect: [21, -66, 56, -34],
      floors: 3,
      plinthH: 0.16,
      style: 'ymca_1969_brick',
      label: 'North 1969 Science & MCA Wing',
      entranceSide: 'west',
      rooftopSolar: true,
      parapetSign: {
        side: 'west',
        width: 11.5,
        title: 'J.C. BOSE UNIVERSITY OF SCIENCE & TECHNOLOGY',
        subtitle: 'FACULTY OF INFORMATICS & COMPUTING',
        bgHex: '#2557a7',
        fgHex: '#ffffff',
        accentHex: '#fde047'
      }
    });
    this.props.furnishComputerLab(b06.group, 23, 54, -64, -36, b06.floorY, b06.ceilY);

    // B07 & B08: True H-Shaped 5-Story Staff Residential Quarters (Satellite verified — NO forced signboards!)
    for (const [hx0, hx1, label] of [
      [66, 106, 'Staff Quarters H-Block A'],
      [116, 154, 'Staff Quarters H-Block B']
    ] as [number, number, string][]) {
      const midX0 = hx0 + 12;
      const midX1 = hx1 - 12;
      // West Wing, East Wing & Central Connecting Bar -> True H-Shape!
      this.kit.buildEnterableBuilding(root, {
        rect: [hx0, -114, midX0, -86],
        floors: 5,
        floorH: 3.35,
        plinthH: 0.18,
        style: 'lalitha_hostel',
        label: `${label} West`,
        entranceSide: 'south',
        hasInteriorStairs: false
      });
      this.kit.buildEnterableBuilding(root, {
        rect: [midX1, -114, hx1, -86],
        floors: 5,
        floorH: 3.35,
        plinthH: 0.18,
        style: 'lalitha_hostel',
        label: `${label} East`,
        entranceSide: 'south',
        hasInteriorStairs: false
      });
      this.kit.buildEnterableBuilding(root, {
        rect: [midX0 - 0.5, -104, midX1 + 0.5, -95],
        floors: 5,
        floorH: 3.35,
        plinthH: 0.18,
        style: 'lalitha_hostel',
        label: `${label} Core`,
        entranceSide: 'south',
        hasInteriorStairs: false
      });
    }
  }

  /**
   * 5. Central 1969 Heritage Red-Brick Spine:
   *    - B09 West: Pt. Deen Dayal Upadhyay Central Library (Exact Rectangular Blue Portal + Pink Checkered Ramp, Photo 04!)
   *    - B09 East: Dept. of Computer Engineering + A-One Photostat on South Rear (Photos 04_55 & 10_08!)
   *    - B10: Stepped Electrical & Electronics Engineering Blocks (Photos 02 & 06!)
   *    - B11: LBS Admin Flush Entrance (Photo 03) + Overpass Bridge with Tiranga (Photo 01) + Vivekanand Auditorium (Photo 10 & 04)!
   */
  private buildCentral1969RedBrickAcademicSpine(root: THREE.Group): void {
    const mats = this.kit.mats;

    // --- B09 WEST: PT. DEEN DAYAL UPADHYAY CENTRAL LIBRARY (-84..-54, -11..+14, Photos 04, 01, 02, 03 & campus-4!) ---
    const lib = this.kit.buildEnterableBuilding(root, {
      rect: [-84, -11, -54, 14],
      floors: 3,
      plinthH: 0.16,
      style: 'ymca_1969_brick',
      label: 'Pt. Deen Dayal Upadhyay Central Library',
      entranceSide: 'north',
      doorWidth: 4.8,
      rooftopSolar: true
    });
    // Aerial Photo campus-4.png: Terracotta-red pitched metal upper roof hood over Library!
    const libHood = new THREE.Mesh(
      new THREE.BoxGeometry(29.6, 1.45, 24.4),
      mats.terracottaRoofSheet
    );
    libHood.position.set(-69, 13.0, 1.5);
    root.add(libHood);

    // ------------------------------------------------------------------
    // CENTRAL LIBRARY — PAVER WALKING WAY, FRONT GARDEN & BLUE ACP PORTAL
    // Rebuilt from the walkthrough: a wide paver approach runs from the Main
    // Avenue footpath up to the portal, flanked by a red-brick planter garden;
    // the portal itself is a deep royal-blue ACP fascia lettered in white,
    // carried on red-brick piers under a terracotta lean-to canopy on slim posts.
    // ------------------------------------------------------------------
    const libCX = -69;      // portal centre
    const libFrontZ = -11;  // library north facade

    // 1) WALKING WAY — pink-checkered approach slab with paver borders
    const walkW = 11.0;
    const walkZ0 = -19.6;
    const walkZ1 = libFrontZ;
    const walkD = walkZ1 - walkZ0;

    const walkBorder = new THREE.Mesh(
      new THREE.BoxGeometry(walkW, 0.14, walkD),
      mats.makeTiledPaver(walkW, walkD)
    );
    walkBorder.position.set(libCX, 0.07, (walkZ0 + walkZ1) * 0.5);
    walkBorder.receiveShadow = true;
    root.add(walkBorder);

    const walkCore = new THREE.Mesh(
      new THREE.BoxGeometry(walkW - 1.6, 0.16, walkD - 0.2),
      mats.pinkCheckeredTile
    );
    walkCore.position.set(libCX, 0.075, (walkZ0 + walkZ1) * 0.5);
    walkCore.rotation.x = 0.012;
    walkCore.receiveShadow = true;
    root.add(walkCore);
    this.kit.physics.addRamp(libCX - walkW * 0.5 + 0.8, walkZ0, libCX + walkW * 0.5 - 0.8, walkZ1, 0.02, 0.17, 'z');

    // White painted edge kerbs down the walking way
    for (const ex of [libCX - walkW * 0.5 + 0.12, libCX + walkW * 0.5 - 0.12]) {
      const edge = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.19, walkD), mats.whitePlaster);
      edge.position.set(ex, 0.095, (walkZ0 + walkZ1) * 0.5);
      edge.receiveShadow = true;
      root.add(edge);
    }

    // Twin stainless handrails along the ramped core
    for (const rx of [libCX - 4.2, libCX + 4.2]) {
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, walkD - 0.6), mats.chromeMetal);
      topRail.position.set(rx, 0.95, (walkZ0 + walkZ1) * 0.5);
      root.add(topRail);
      for (let pz = walkZ0 + 1.1; pz <= walkZ1 - 0.6; pz += 1.85) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.9, 6), mats.chromeMetal);
        post.position.set(rx, 0.47, pz);
        root.add(post);
      }
    }

    // 2) FRONT GARDEN — red-brick planter wall, white cap, clipped hedge
    //    with a gap left for the walking way on each side of it.
    for (const [gx0, gx1] of [
      [-83.4, libCX - 5.8],
      [libCX + 5.8, -54.6]
    ]) {
      const gl = gx1 - gx0;
      if (gl < 1.2) continue;
      const gcx = (gx0 + gx1) * 0.5;
      const wallH = 0.56;
      const wall = new THREE.Mesh(new THREE.BoxGeometry(gl, wallH, 0.3), mats.makeTiledBrick(gl, wallH));
      wall.position.set(gcx, wallH * 0.5, -17.5);
      wall.castShadow = true;
      wall.receiveShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(gl + 0.07, 0.07, 0.38), mats.whitePlaster);
      cap.position.set(gcx, wallH + 0.035, -17.5);
      root.add(wall, cap);
      this.kit.physics.addWallCenterSize(wall.position, new THREE.Vector3(gl, wallH, 0.32));

      this.veg.hedge(root, gx0 + 0.3, -16.75, gx1 - 0.3, -16.75, 0.62, 0.85);
      this.veg.flowerBed(root, [gx0 + 0.4, -16.3, gx1 - 0.4, -15.1], Math.abs(gx0));
    }

    // 3) BLUE ACP PORTAL — red-brick piers + deep blue lettered fascia
    const pierH = 5.1;
    for (const px of [libCX - 6.4, libCX + 6.4]) {
      const ped = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.42, 1.15), mats.blackGranitePolished);
      ped.position.set(px, 0.21, -18.3);
      ped.castShadow = true;
      root.add(ped);

      const brickPier = new THREE.Mesh(new THREE.BoxGeometry(0.95, pierH, 0.95), mats.makeTiledBrick(0.95, pierH));
      brickPier.position.set(px, 0.42 + pierH * 0.5, -18.3);
      brickPier.castShadow = true;
      brickPier.receiveShadow = true;
      root.add(brickPier);
      this.kit.physics.addWallCenterSize(brickPier.position, new THREE.Vector3(1.0, pierH, 1.0));

      const pierCap = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.22, 1.2), mats.whitePlaster);
      pierCap.position.set(px, 0.42 + pierH + 0.11, -18.3);
      pierCap.castShadow = true;
      root.add(pierCap);
    }

    // Lettered royal-blue ACP fascia spanning both piers
    const fasciaW = 14.4;
    const fasciaH = 1.72;
    const blueFascia = new THREE.Mesh(
      new THREE.BoxGeometry(fasciaW, fasciaH, 0.5),
      mats.makeSignBoardMaterial(
        'PT. DEEN DAYAL UPADHYAY',
        'CENTRAL LIBRARY',
        '#1e56b8',
        '#ffffff',
        '#ffffff',
        true
      )
    );
    blueFascia.position.set(libCX, 0.42 + pierH + 1.32, -18.3);
    blueFascia.castShadow = true;
    root.add(blueFascia);

    // Matching lower blue ACP band + blue returns wrapping the piers
    const lowBand = new THREE.Mesh(new THREE.BoxGeometry(fasciaW, 0.42, 0.42), mats.royalBlueAcp);
    lowBand.position.set(libCX, 0.42 + pierH + 0.28, -18.3);
    root.add(lowBand);
    for (const px of [libCX - 6.4, libCX + 6.4]) {
      const ret = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.22, 1.06), mats.royalBlueAcp);
      ret.position.set(px, 0.42 + pierH + 0.05, -18.3);
      root.add(ret);
    }

    // 4) TERRACOTTA LEAN-TO CANOPY on slim steel posts
    const canopySlope = 0.085;
    const canopyLen = 7.4;
    const libCanopy = new THREE.Mesh(
      new THREE.BoxGeometry(fasciaW - 0.6, 0.13, canopyLen),
      mats.terracottaRoofSheet
    );
    libCanopy.position.set(libCX, 0.42 + pierH - 0.32, -18.0 + canopyLen * 0.5);
    libCanopy.rotation.x = canopySlope;
    libCanopy.castShadow = true;
    root.add(libCanopy);

    // Slim posts carrying the canopy's outer edge, in front of the piers
    for (const px of [libCX - 6.4, libCX + 6.4]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.42 + pierH - 0.45, 8), mats.darkSteel);
      post.position.set(px, (0.42 + pierH - 0.45) * 0.5, -17.4);
      post.castShadow = true;
      root.add(post);
    }

    // Furnish Central Library Interior (Bookstack Aisles + Sky-Blue Study Chairs + Issue Counter!)
    this.props.furnishLibrary(lib.group, -83, -55, -10, 13, lib.floorY, lib.ceilY);

    // --- B09 EAST: DEPT. OF COMPUTER ENGINEERING (-54..-24, -12.5..+13, Stepped 1.5m North just like Photo 05!) ---
    const cse = this.kit.buildEnterableBuilding(root, {
      rect: [-54, -12.5, -24, 13],
      floors: 3,
      plinthH: 0.16,
      style: 'ymca_1969_brick',
      label: 'Department of Computer Engineering',
      entranceSide: 'north',
      doorWidth: 4.0,
      rooftopSolar: true,
      parapetSign: {
        side: 'north',
        width: 13.0,
        title: 'DEPARTMENT OF COMPUTER ENGINEERING',
        subtitle: 'J.C. BOSE UNIVERSITY OF SCIENCE & TECHNOLOGY, YMCA',
        bgHex: '#f8fafc',
        fgHex: '#1e3a8a',
        accentHex: '#1e3a8a'
      }
    });
    this.props.furnishClassroom(cse.group, -53, -39, -11.5, 11.5, cse.floorY, cse.ceilY, true);
    this.props.furnishComputerLab(cse.group, -38, -25, -11.5, 11.5, cse.floorY, cse.ceilY);

    // Photo 10_08: "A-ONE PHOTOSTAT — Premium Quality Stationery" on South Rear Brick Wall of B09!
    const photostatSign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.8, 1.35),
      mats.makeSignBoardMaterial(
        'A-ONE PHOTOSTAT',
        'PREMIUM QUALITY STATIONERY • PRINT • SPIRAL BINDING',
        '#284b8c',
        '#ffffff',
        '#fde047'
      )
    );
    photostatSign.position.set(-34, 2.55, 13.22);
    root.add(photostatSign);

    // --- B10: ELECTRICAL & ELECTRONICS ENGINEERING (-24..+21, -14..+8, Stepped North matching Photo 05, 06 & 02!) ---
    const eee = this.kit.buildEnterableBuilding(root, {
      rect: [-24, -14, 0, 8],
      floors: 3,
      plinthH: 0.16,
      style: 'ymca_1969_brick',
      label: 'Department of Electrical Engineering',
      entranceSide: 'north',
      rooftopSolar: true,
      parapetSign: {
        side: 'north',
        width: 12.2,
        title: 'ELECTRICAL ENGINEERING DEPARTMENT',
        subtitle: 'J.C. BOSE UNIVERSITY OF SCIENCE & TECHNOLOGY',
        bgHex: '#2b59a2',
        fgHex: '#ffffff',
        accentHex: '#e2e8f0'
      }
    });
    this.props.furnishClassroom(eee.group, -23, -1, -13, 6.5, eee.floorY, eee.ceilY, true);

    const ece = this.kit.buildEnterableBuilding(root, {
      rect: [0, -13, 21, 8],
      floors: 3,
      plinthH: 0.16,
      style: 'ymca_1969_brick',
      label: 'Department of Electronics Engineering',
      entranceSide: 'north',
      rooftopSolar: true,
      parapetSign: {
        side: 'north',
        width: 12.8,
        title: 'DEPARTMENT OF ELECTRONICS ENGINEERING',
        subtitle: 'J.C. BOSE UNIVERSITY OF SCIENCE & TECHNOLOGY, YMCA',
        bgHex: '#f8fafc',
        fgHex: '#1e3a8a',
        accentHex: '#1e3a8a'
      }
    });
    this.props.furnishClassroom(ece.group, 1, 20, -12, 6.5, ece.floorY, ece.ceilY, true);

    // --- B11 WEST: LAL BAHADUR SHASTRI ADMINISTRATIVE BLOCK (21..43, -11..+14 — Exact Flush Portal, Photo 03!) ---
    // Asphalt drive-in bay with twin white lane stripes leading FLUSH into the recessed brick portal!
    const adminDrive = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 9.2), mats.roadAsphalt);
    adminDrive.rotation.x = -Math.PI * 0.5;
    adminDrive.position.set(28.5, 0.022, -15.4);
    root.add(adminDrive);
    for (const sx of [26.2, 30.8]) {
      const laneLine = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 8.6), mats.whitePlaster);
      laneLine.rotation.x = -Math.PI * 0.5;
      laneLine.position.set(sx, 0.03, -15.4);
      root.add(laneLine);
    }

    const admin = this.kit.buildEnterableBuilding(root, {
      rect: [21, -11, 43, 14],
      floors: 3,
      plinthH: 0.08,
      style: 'ymca_1969_brick',
      label: 'Lal Bahadur Shastri Administrative Block',
      entranceSide: 'north',
      entranceOffset: -3.5,
      doorWidth: 5.2,
      rooftopSolar: true
    });
    // Photo 03: White Hindi/English LBS Admin Banner tucked right inside the North brick portal above glass doors!
    const lbsSign = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 0.92, 0.14),
      mats.makeSignBoardMaterial(
        'लाल बहादुर शास्त्री प्रशासनिक खण्ड',
        'LAL BAHADUR SHASTRI ADMINISTRATIVE BLOCK',
        '#f8fafc',
        '#0f172a',
        '#1e3a8a'
      )
    );
    lbsSign.position.set(28.5, 3.45, -11.05);
    root.add(lbsSign);

    // Furnish LBS Admin Lobby (Coffered ceiling + black granite pillar + waiting benches + Registrar desk, Photo 08_10!)
    const blackCol = new THREE.Mesh(new THREE.BoxGeometry(0.75, 3.6, 0.75), mats.blackGranitePolished);
    blackCol.position.set(31.5, admin.floorY + 1.8, 1.5);
    admin.group.add(blackCol);
    this.props.spawnProp(admin.group, 'metal_office_desk', 34.5, admin.floorY, 5.5, Math.PI);
    this.props.spawnProp(admin.group, 'WoodenChair_01', 34.5, admin.floorY, 6.7, Math.PI, [0.95, 0.46, 0.95]);
    for (const wx of [25, 27, 29, 36, 38]) {
      this.props.spawnProp(admin.group, 'GreenChair_01', wx, admin.floorY, -2.5, 0, [1, 1, 1], 0x94a3b8);
    }
    this.props.addCeilingFansAndLights(admin.group, 22, -10, 42, 13, admin.ceilY, 2, 2);

    // --- B11 BRIDGE: ELEVATED 2ND-FLOOR RED-BRICK ROAD OVERPASS BRIDGE (X=22.5..31.5, Z=-34..-11 — Photo 01!) ---
    const bridgeGroup = new THREE.Group();
    root.add(bridgeGroup);
    const bMinX = 22.5;
    const bMaxX = 31.5;
    const bMinZ = -34.0;
    const bMaxZ = -11.0;
    const bW = bMaxX - bMinX;
    const bL = bMaxZ - bMinZ;
    const bCx = (bMinX + bMaxX) * 0.5;
    const bCz = (bMinZ + bMaxZ) * 0.5;

    for (const pierZ of [-30.6, -13.8]) {
      for (const pierX of [bMinX + 0.55, bMaxX - 0.55]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(1.1, 4.85, 1.3), mats.makeTiledBrick(1.3, 4.85));
        pier.position.set(pierX, 2.425, pierZ);
        pier.castShadow = true;
        bridgeGroup.add(pier);
        this.kit.physics.addWallCenterSize(pier.position, new THREE.Vector3(1.15, 4.85, 1.35));
      }
    }
    // Photo 01: Lower slim maroon beam across piers + White coffered concrete ceiling over road!
    const lowMaroonBeam = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.72, 16.5), mats.redBrick);
    lowMaroonBeam.position.set(bMinX + 0.3, 3.65, -22.2);
    const whiteSoffit = new THREE.Mesh(new THREE.BoxGeometry(bW - 0.2, 0.32, bL), mats.whitePlaster);
    whiteSoffit.position.set(bCx, 4.82, bCz);
    bridgeGroup.add(lowMaroonBeam, whiteSoffit);
    this.kit.physics.addFlatSlab(bMinX, bMinZ, bMaxX, bMaxZ, 4.98);

    // Deep Recessed Red-Brick Upper Bridge Facade + Windows (leaving NW opening Z=-34..-31.2 for the Sloped Lal Chowk Ramp!)
    for (const sideX of [bMinX + 0.24, bMaxX - 0.24]) {
      const isWest = sideX < bCx;
      const pLen = isWest ? bL - 3.0 : bL;
      const pCz = isWest ? bCz + 1.5 : bCz;
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.25, pLen), mats.makeTiledBrick(pLen, 1.25));
      parapet.position.set(sideX, 5.6, pCz);
      bridgeGroup.add(parapet);
      this.kit.physics.addWallCenterSize(parapet.position, new THREE.Vector3(0.45, 1.3, pLen));

      const topFascia = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.45, bL), mats.makeTiledBrick(bL, 1.45));
      topFascia.position.set(sideX, 8.35, bCz);
      bridgeGroup.add(topFascia);

      for (let wz = bMinZ + 2.2; wz <= bMaxZ - 2.0; wz += 3.2) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.55, 0.55), mats.redBrick);
        pier.position.set(sideX, 6.95, wz);
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.4, 2.3), mats.mullionedWindowDark);
        win.position.set(sideX, 6.95, wz + 1.5);
        bridgeGroup.add(pier, win);
      }
    }
    const bridgeRoof = new THREE.Mesh(new THREE.BoxGeometry(bW + 0.4, 0.3, bL + 0.2), mats.concrete);
    bridgeRoof.position.set(bCx, 9.2, bCz);
    bridgeGroup.add(bridgeRoof);

    // Photo 01: Iconic Wide Royal-Blue University Banner + Indian Tricolour Flag (Tiranga) atop Overpass Bridge!
    const uniBanner = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 1.28, 17.5),
      mats.makeSignBoardMaterial(
        'J.C. BOSE UNIVERSITY OF SCIENCE & TECHNOLOGY, YMCA, FARIDABAD',
        'NAAC "A+" GRADE ACCREDITED STATE GOVERNMENT UNIVERSITY (ESTD. 1969)',
        '#2c5aa0',
        '#ffffff',
        '#fde047',
        true
      )
    );
    uniBanner.position.set(bMinX - 0.08, 8.45, bCz);
    const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 3.8, 8), mats.paintedPipeWhite);
    flagPole.position.set(bMinX + 0.4, 11.1, bCz);
    const flagSaffron = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.36, 1.65), new THREE.MeshStandardMaterial({ color: 0xff671f }));
    flagSaffron.position.set(bMinX + 0.4, 12.72, bCz + 0.84);
    const flagWhite = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.36, 1.65), mats.whitePlaster);
    flagWhite.position.set(bMinX + 0.4, 12.36, bCz + 0.84);
    const flagGreen = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.36, 1.65), new THREE.MeshStandardMaterial({ color: 0x046a38 }));
    flagGreen.position.set(bMinX + 0.4, 12.0, bCz + 0.84);
    bridgeGroup.add(uniBanner, flagPole, flagSaffron, flagWhite, flagGreen);

    // --- B11 EAST: VIVEKANAND AUDITORIUM (43..66, -11..+14 — White Frame + Red Brick + Open Verandah + Map Board, Photo 10!) ---
    const aud = this.kit.buildEnterableBuilding(root, {
      rect: [43, -11, 66, 14],
      floors: 2,
      floorH: 5.1,
      plinthH: 0.4,
      style: 'white_frame_red_brick',
      label: 'Vivekanand Auditorium',
      entranceSide: 'north',
      doorWidth: 5.0,
      hasInteriorStairs: false,
      rooftopSolar: true
    });
    // Photo 10: Wide White-Pillared Verandah along North Front + 3 Side Steps + Cyan-Blue "VIVEKANAND AUDITORIUM" Fascia + Map Board!
    const verSlab = new THREE.Mesh(new THREE.BoxGeometry(22.6, 0.4, 3.2), mats.concrete);
    verSlab.position.set(54.5, 0.2, -12.6);
    const verRoof = new THREE.Mesh(new THREE.BoxGeometry(22.8, 0.95, 3.4), mats.whitePlaster);
    verRoof.position.set(54.5, 4.2, -12.6);
    root.add(verSlab, verRoof);
    this.kit.physics.addFlatSlab(43.2, -14.2, 65.8, -11.0, 0.4);
    // 3 Neat Side Steps on Right (West of verandah, Photo 10 bottom-right!)
    for (let s = 0; s < 3; s++) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(4.6, (s + 1) * 0.13, 0.45), mats.concrete);
      st.position.set(47.2, (s + 1) * 0.065, -15.35 + s * 0.45);
      root.add(st);
    }
    this.kit.physics.addRamp(44.8, -15.7, 49.6, -14.1, 0, 0.4, 'z');
    for (let px = 44.5; px <= 64.5; px += 4.0) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.8, 0.45), mats.whitePlaster);
      col.position.set(px, 2.1, -13.95);
      root.add(col);
    }
    const audSign = new THREE.Mesh(
      new THREE.BoxGeometry(11.8, 1.35, 0.16),
      mats.makeSignBoardMaterial(
        'विवेकानंद सभागार  •  VIVEKANAND AUDITORIUM',
        'J.C. BOSE UNIVERSITY OF SCIENCE AND TECHNOLOGY, YMCA, FARIDABAD',
        '#ffffff',
        '#0284c7',
        '#16a34a'
      )
    );
    audSign.position.set(54.5, 4.95, -14.32);
    root.add(audSign);
    this.buildCampusMapBoard(root, 53.5, -15.2, 0);

    this.props.furnishVivekanandAuditorium(aud.group, 44, 65, -10, 13, aud.floorY, aud.ceilY);
  }

  /**
   * 6. South-West Zone:
   *    - B12: Shri Krishna Bhawan / New AC Cafeteria (Photos 01_50, 23, 24, 08!)
   *    - B13: Indian Overseas Bank + 24x7 ATM & Academic Branch (Photo 16_34, 14_36, 19_10 — REAL BANK INTERIOR!)
   *    - B14: Training & Placement Cell (Recruiters Wall inside, Photo 16!)
   *    - B15: Vishwakarma Bhawan CCSD (Photo 15_12!) + Standalone Mother Dairy Milk Shop No. 15957 (Photo 21!)
   */
  private buildSouthWestCafeteriaIOBBankAndCCSD(root: THREE.Group): void {
    const mats = this.kit.mats;

    // ------------------------------------------------------------------
    // B12 — SHRI KRISHNA BHAWAN (beige stone-clad cafeteria tower)
    // Matches reference still 123056: five storeys of beige/sand stone cladding
    // with dark tinted glazing, a blue inscribed board over the entrance,
    // a straight stepped flight with stainless-steel ramps either side, a
    // terracotta-block paver forecourt and a grey concrete apron beyond it.
    // ------------------------------------------------------------------
    const cafe = this.kit.buildEnterableBuilding(root, {
      rect: [-150, -10, -130, 24],
      floors: 5,
      // 0.90 m plinth = six 150 mm risers, as the 2026 footage shows at this entrance.
      // The old 0.36 m (three risers) is why the front never matched.
      plinthH: 0.9,
      style: 'cream_chajja_academic',
      label: 'Shri Krishna Bhawan — Cafeteria',
      entranceSide: 'east',
      doorWidth: 4.8,
      secondEntranceSide: 'north',
      secondDoorWidth: 3.6
    });

    const cafeCX = -130;   // east facade line
    const cafeCZ = 7.0;    // centre of the entrance

    // ==================================================================
    // B12 ENTRANCE — REBUILT FROM THE 2026-10-31 4K CLIP
    //
    // Reference: `campus-2026-video/2026-10-31_f1500_B12_gate_grid.jpg`
    //
    // What the footage actually shows, and what the old build got wrong:
    //   * TWO MIRRORED CURVED RAMPS sweeping out from the landing, not two short
    //     straight ramps bolted on either side. The curve is the whole character of
    //     the front — it is why the entrance reads as a welcoming pair of arms.
    //   * A CENTRAL STAIR of SIX risers (0.15 m each) between them, on a 0.90 m
    //     plinth. The old build had three 0.12 m steps.
    //   * CONCRETE treads with a DARK POLISHED GRANITE nosing band on each edge.
    //   * A FLAT WHITE CANOPY FASCIA carrying the Hindi name board "श्री कृष्णा भवन"
    //     in dark lettering on white — the old board was blue with white text.
    //   * THREE distinct floor materials: red brick paver PLAZA, light grey paver
    //     RAMP DECKS, and a dark granite PLINTH BAND at the wall base.
    //   * Stainless steel TWIN-TUBE handrails on both edges of both ramps.
    // Nothing here is invented; each line maps to something visible in that frame.
    // ==================================================================

    const plinthY = 0.9;              // top of the entrance platform
    const stairHalfW = 3.4;           // central stair is 6.8 m wide
    const risers = 6;
    const riserH = plinthY / risers;  // 0.15 m
    const treadD = 0.30;
    const stairRun = risers * treadD; // 1.8 m of horizontal travel
    const landingOuterX = cafeCX + 2.35;      // landing ends here, stair begins
    const stairFootX = landingOuterX + stairRun; // bottom of the flight

    // ---- Landing platform (between facade and stair head) --------------------
    // Built FIRST and sized to stop at the stair, not to overlap it. An earlier draft
    // ran the landing the full depth and buried the entire flight inside a solid box.
    const landing = new THREE.Mesh(
      new THREE.BoxGeometry(landingOuterX - cafeCX, plinthY, stairHalfW * 2),
      mats.paverGreyLight
    );
    landing.position.set((cafeCX + landingOuterX) * 0.5, plinthY * 0.5, cafeCZ);
    landing.castShadow = true;
    landing.receiveShadow = true;
    root.add(landing);
    this.kit.physics.addFlatSlab(cafeCX, cafeCZ - stairHalfW, landingOuterX, cafeCZ + stairHalfW, plinthY);

    // ---- Central stair: SIX 150 mm risers, concrete treads, granite nosing ----
    // k = 0 is the bottom (outermost) step, k = 5 is the top, so the flight rises from
    // the plaza toward the door — which is the direction the footage shows it going.
    for (let k = 0; k < risers; k++) {
      const topY = (k + 1) * riserH;
      const xFront = stairFootX - k * treadD;
      const xBack = xFront - treadD;
      const midX = (xFront + xBack) * 0.5;

      const tread = new THREE.Mesh(
        new THREE.BoxGeometry(treadD, topY, stairHalfW * 2),
        mats.paverGreyLight
      );
      tread.position.set(midX, topY * 0.5, cafeCZ);
      tread.castShadow = true;
      tread.receiveShadow = true;
      root.add(tread);

      // Nosing: the polished dark band on the leading edge of every tread. This 4.5 cm
      // strip is most of what makes a stair read as a real stair up close.
      const nosing = new THREE.Mesh(
        new THREE.BoxGeometry(0.045, 0.022, stairHalfW * 2),
        mats.graniteNosing
      );
      nosing.position.set(xFront - 0.0225, topY + 0.011, cafeCZ);
      root.add(nosing);

      this.kit.physics.addFlatSlab(xBack, cafeCZ - stairHalfW, xFront, cafeCZ + stairHalfW, topY);
    }

    // ---- Two mirrored curved ramps + twin-tube stainless handrails ------------
    // A quadratic Bezier in plan, with height rising linearly along it. This is the
    // shape in the footage: the ramp leaves the plaza wide and swings in to meet the
    // landing, so a wheelchair user approaches the door head-on rather than sideways.
    const buildCurvedRamp = (side: number) => {
      // Foot is out on the plaza; head meets the landing edge just OUTSIDE the stair
      // width (stairHalfW + clearance), so the two never intersect.
      const headZ = cafeCZ + side * (stairHalfW + 1.05);
      const p0 = new THREE.Vector2(cafeCX + 9.2, cafeCZ + side * 13.0); // foot, out on the plaza
      const p1 = new THREE.Vector2(cafeCX + 10.4, cafeCZ + side * 5.4);  // control point — bows outward
      const p2 = new THREE.Vector2(landingOuterX - 0.05, headZ);        // head, at the landing edge

      const SEGS = 16;
      const rampW = 1.7;
      const pts: THREE.Vector2[] = [];
      for (let i = 0; i <= SEGS; i++) {
        const t = i / SEGS;
        const a = (1 - t) * (1 - t);
        const b = 2 * (1 - t) * t;
        const c = t * t;
        pts.push(new THREE.Vector2(
          a * p0.x + b * p1.x + c * p2.x,
          a * p0.y + b * p1.y + c * p2.y
        ));
      }

      const railPts: Array<{ x: number; y: number; z: number; nx: number; nz: number }> = [];

      for (let i = 0; i < SEGS; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const hA = (i / SEGS) * plinthY;
        const hB = ((i + 1) / SEGS) * plinthY;
        const dx = b.x - a.x;
        const dz = b.y - a.y;
        const len = Math.hypot(dx, dz) + 0.06;
        const ang = Math.atan2(dz, dx);

        const seg = new THREE.Mesh(
          new THREE.BoxGeometry(len, 0.11, rampW),
          mats.paverGreyLight
        );
        seg.position.set((a.x + b.x) * 0.5, (hA + hB) * 0.5 - 0.055, (a.y + b.y) * 0.5);
        seg.rotation.y = -ang;
        seg.rotation.z = Math.atan2(hB - hA, len);
        seg.castShadow = true;
        seg.receiveShadow = true;
        root.add(seg);

        // Walkable surface for the physics controller, approximated per segment.
        this.kit.physics.addFlatSlab(
          Math.min(a.x, b.x) - rampW * 0.5, Math.min(a.y, b.y) - rampW * 0.5,
          Math.max(a.x, b.x) + rampW * 0.5, Math.max(a.y, b.y) + rampW * 0.5,
          (hA + hB) * 0.5
        );

        railPts.push({ x: (a.x + b.x) * 0.5, y: (hA + hB) * 0.5, z: (a.y + b.y) * 0.5, nx: -Math.sin(ang), nz: Math.cos(ang) });
      }

      // Twin-tube handrail: a top tube at 1.05 m and a mid tube at 0.58 m, on both
      // edges, plus vertical posts every other segment.
      for (const edge of [-1, 1]) {
        for (const [railH, radius] of [[1.05, 0.032], [0.58, 0.024]] as const) {
          for (let i = 0; i < railPts.length; i++) {
            const p = railPts[i];
            const q = railPts[Math.min(i + 1, railPts.length - 1)];
            const ex = p.x + p.nx * edge * rampW * 0.5;
            const ez = p.z + p.nz * edge * rampW * 0.5;
            const fx = q.x + q.nx * edge * rampW * 0.5;
            const fz = q.z + q.nz * edge * rampW * 0.5;
            const len = Math.hypot(fx - ex, fz - ez);
            if (len < 0.01) continue;
            const tube = new THREE.Mesh(
              new THREE.CylinderGeometry(radius, radius, len + 0.02, 7),
              mats.chromeMetal
            );
            tube.position.set((ex + fx) * 0.5, (p.y + q.y) * 0.5 + railH, (ez + fz) * 0.5);
            tube.rotation.z = Math.PI * 0.5;
            tube.rotation.y = -Math.atan2(fz - ez, fx - ex);
            tube.castShadow = true;
            root.add(tube);
          }
        }
        // Posts
        for (let i = 0; i < railPts.length; i += 2) {
          const p = railPts[i];
          const ex = p.x + p.nx * edge * rampW * 0.5;
          const ez = p.z + p.nz * edge * rampW * 0.5;
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 1.05, 6), mats.chromeMetal);
          post.position.set(ex, p.y + 0.525, ez);
          post.castShadow = true;
          root.add(post);
        }
      }
    };
    buildCurvedRamp(-1);
    buildCurvedRamp(1);

    // ---- Flat white canopy fascia carrying the Hindi name board --------------
    // In the footage this is a crisp WHITE band, not a terracotta sheet, and the
    // lettering is dark on white. It projects ~3.2 m off the facade at ~4.3 m.
    const canopyDepth = 3.2;
    const canopyW = 19.6;   // full frontage, so the terrace posts land under it
    const canopyY = 4.3;
    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(canopyDepth, 0.16, canopyW),
      mats.canopyFasciaWhite
    );
    canopy.position.set(cafeCX + canopyDepth * 0.5, canopyY, cafeCZ);
    canopy.castShadow = true;
    root.add(canopy);

    // Fascia board: a 0.62 m white band around the front edge, with the sign on it.
    // The board is a separate mesh so its texture is not stretched around the soffit.
    const fascia = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.62, canopyW),
      mats.canopyFasciaWhite
    );
    fascia.position.set(cafeCX + canopyDepth, canopyY, cafeCZ);
    fascia.castShadow = true;
    root.add(fascia);

    const cafeSign = new THREE.Mesh(
      new THREE.PlaneGeometry(9.6, 0.52),
      mats.makeSignBoardMaterial(
        '\u0936\u094D\u0930\u0940 \u0915\u0943\u0937\u094D\u0923\u093E \u092D\u0935\u0928',
        '',
        '#f4f3ef',
        '#20305c',
        '#20305c'
      )
    );
    cafeSign.rotation.y = Math.PI * 0.5;
    cafeSign.position.set(cafeCX + canopyDepth + 0.05, canopyY, cafeCZ);
    root.add(cafeSign);

    // ---- Storefront: blue glazing with white security grilles ----------------
    for (let mz = -7.0; mz <= 7.0; mz += 3.0) {
      const glass = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.5, 2.3), mats.glazingBlueTint);
      glass.position.set(cafeCX + 0.03, 1.25 + plinthY, cafeCZ + mz);
      root.add(glass);

      // White security grille — vertical bars, exactly as seen on the lower windows.
      const barCount = 14;
      for (let b = 0; b < barCount; b++) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 2.4, 0.028), mats.securityGrilleWhite);
        bar.position.set(
          cafeCX + 0.075,
          1.25 + plinthY,
          cafeCZ + mz - 1.12 + (b / (barCount - 1)) * 2.24
        );
        root.add(bar);
      }
      // Grille frame rails top and bottom
      for (const yy of [plinthY + 0.08, plinthY + 2.45]) {
        const railBar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.035, 2.3), mats.securityGrilleWhite);
        railBar.position.set(cafeCX + 0.075, yy, cafeCZ + mz);
        root.add(railBar);
      }
    }

    // ---- Red-brown column bands + tan render + granite plinth ----------------
    // The footage shows darker vertical bands sitting proud of the tan render on the
    // columns and on the stair tower; they are the block's strongest facade rhythm.
    for (const bz of [-9.9, -3.35, 3.35, 9.9]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.9, 0.95), mats.columnBandRust);
      band.position.set(cafeCX + 0.07, plinthY + 1.95, cafeCZ + bz);
      band.castShadow = true;
      root.add(band);
    }
    // Dark granite plinth band skirting the base of the facade
    const plinthBand = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.42, 30.0),
      mats.graniteNosing
    );
    plinthBand.position.set(cafeCX + 0.05, 0.21, cafeCZ);
    plinthBand.receiveShadow = true;
    root.add(plinthBand);

    // ---- Forecourt: red brick paver PLAZA -----------------------------------
    // Distinct from the grey ramp decks on purpose — collapsing these into one
    // surface was one of the reasons the front never matched the reference.
    const forecourtPaver = new THREE.Mesh(
      new THREE.BoxGeometry(16.0, 0.05, 34.0),
      mats.paverBrickRed
    );
    forecourtPaver.position.set(cafeCX + 8.0, 0.028, cafeCZ);
    forecourtPaver.receiveShadow = true;
    root.add(forecourtPaver);

    // Plaza wear: patches, cracks, dust drifts and oil under the canteen seating.
    if (mats.groundDecals) {
      mats.groundDecals.scatter(
        root,
        [cafeCX + 0.2, cafeCZ - 17, cafeCX + 15.6, cafeCZ + 17],
        { density: 2.4, y: 0.056, kinds: { patch: 0.18, crack: 0.3, oil: 0.24, dust: 0.28 } }
      );
    }

    // ------------------------------------------------------------------
    // CANTEEN — GROUND FLOOR OF SHRI KRISHNA BHAWAN
    // The canteen is not a separate block: it occupies the ground floor here,
    // with the open terrace, red X-leg picnic benches and white metal chairs
    // sitting on the forecourt directly outside the east entrance.
    // ------------------------------------------------------------------
    const canPlinth = 0.36;

    // Covered terrace slab on the forecourt, in front of the entrance
    const canTerrace = new THREE.Mesh(
      new THREE.BoxGeometry(6.4, 0.06, 18.0),
      mats.makeTiledPinkPaver(6.4, 18.0)
    );
    canTerrace.position.set(cafeCX + 4.2, 0.04, cafeCZ);
    canTerrace.receiveShadow = true;
    root.add(canTerrace);

    // Red slatted picnic benches with X-cross legs — the canteen seating
    for (const bz of [-6.4, -2.2, 2.0, 6.2]) {
      this.props.redPicnicBench(root, cafeCX + 4.4, cafeCZ + bz, Math.PI * 0.5, 0.05);
    }
    // White powder-coated metal chairs along the storefront
    for (const cz of [-8.2, -4.4, 4.4, 8.2]) {
      this.props.whiteMetalChair(root, cafeCX + 1.9, cafeCZ + cz, -Math.PI * 0.5, 0.0);
    }

    // NOTE: the terracotta sheet canopy that used to be here is GONE.
    // The 2026 footage shows ONE continuous flat WHITE fascia running the full frontage
    // at ~4.3 m, not a terracotta lean-to over the terrace. Building both produced two
    // intersecting canopies at different heights. The white band above now spans the
    // whole frontage and the terrace is open beneath it.
    for (const cz of [-8.6, -4.3, 4.3, 8.6]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, canopyY - 0.08, 8), mats.darkSteel);
      post.position.set(cafeCX + 6.9, (canopyY - 0.08) * 0.5, cafeCZ + cz);
      post.castShadow = true;
      root.add(post);
    }

    this.props.furnishCafeteria(cafe.group, -149, -131, -9, 23, cafe.floorY, cafe.ceilY);

    // --- B13: INDIAN OVERSEAS BANK + 24x7 ATM & ACADEMIC BRANCH (-150..-118, +66..+81 — Photo 16_34!) ---
    const bankBldg = this.kit.buildEnterableBuilding(root, {
      rect: [-150, 66, -118, 81],
      floors: 4,
      plinthH: 0.16,
      style: 'cream_chajja_academic',
      label: 'Indian Overseas Bank, ATM & Academic Branch',
      entranceSide: 'south',
      entranceOffset: -3.5, // Main IOB Bank Branch Doorway!
      doorWidth: 4.4,
      secondEntranceSide: 'south',
      secondEntranceOffset: 13.2, // Separate 24x7 ATM Vestibule Doorway (East of the internal partition!)
      secondDoorWidth: 2.6,
      hasInteriorStairs: false
    });

    // Exact Photo 16_34 Exterior Details:
    // 1) Dark-plum stairwell grille column on right of ATM
    const plumShaft = new THREE.Mesh(new THREE.BoxGeometry(2.6, 14.8, 0.55), mats.cvRamanPlum);
    plumShaft.position.set(-119.4, 7.55, 81.1);
    const shaftGrille = new THREE.Mesh(new THREE.BoxGeometry(1.9, 13.8, 0.6), mats.chromeMetal);
    shaftGrille.position.set(-119.4, 7.4, 81.12);
    // 2) Twin Official Royal-Blue Indian Overseas Bank & ATM Signboards above recessed South Bays!
    const iobMainSign = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 0.96, 0.14),
      mats.makeSignBoardMaterial(
        'इण्डियन ओवरसीज बैंक • Indian Overseas Bank',
        'YMCA FARIDABAD BRANCH (CODE 1466) • IFSC: IOBA0001466',
        '#164187',
        '#ffffff',
        '#93c5fd',
        true
      )
    );
    iobMainSign.rotation.y = Math.PI;
    iobMainSign.position.set(-137.5, 3.35, 81.24);

    const iobAtmSign = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.96, 0.14),
      mats.makeSignBoardMaterial(
        'ए.टी.एम  •  A T M',
        'Indian Overseas Bank • 24x7 ATM & CDM',
        '#164187',
        '#ffffff',
        '#38bdf8'
      )
    );
    iobAtmSign.rotation.y = Math.PI;
    iobAtmSign.position.set(-120.8, 3.35, 81.24);
    root.add(plumShaft, shaftGrille, iobMainSign, iobAtmSign);

    // Furnish Full Indian Overseas Bank Branch + 24x7 ATM Vestibule Inside!
    this.props.furnishIndianOverseasBank(
      bankBldg.group,
      -149.5,
      -118.5,
      66.5,
      80.5,
      bankBldg.floorY,
      bankBldg.ceilY
    );

    // --- B14: TRAINING & PLACEMENT CELL (-150..-131, +91..+102 — Solar Roof + "OUR RECRUITERS" Wall Inside, Photo 16!) ---
    const tp = this.kit.buildEnterableBuilding(root, {
      rect: [-150, 91, -131, 102],
      floors: 4,
      plinthH: 0.16,
      style: 'cream_chajja_academic',
      label: 'Employment & Training / Placement Cell',
      entranceSide: 'north',
      doorWidth: 3.8,
      rooftopSolar: true
    });
    const recWall = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 2.7), mats.recruitersWall);
    recWall.rotation.y = Math.PI;
    recWall.position.set(-140.5, tp.floorY + 1.85, 101.65);
    tp.group.add(recWall);
    this.props.spawnProp(tp.group, 'metal_office_desk', -145, tp.floorY, 96.5, 0);
    this.props.spawnProp(tp.group, 'WoodenChair_01', -145, tp.floorY, 95.3, 0, [0.95, 0.46, 0.95]);
    this.props.addCeilingFansAndLights(tp.group, -149, 92, -132, 101, tp.ceilY, 2, 1);

    // --- B15: VISHWAKARMA BHAWAN — COMMUNITY COLLEGE OF SKILL DEVELOPMENT (-122..-88, +88..+101 — Photo 15_12!) ---
    const ccsd = this.kit.buildEnterableBuilding(root, {
      rect: [-122, 88, -88, 101],
      floors: 3,
      plinthH: 0.18,
      style: 'cream_chajja_academic',
      label: 'Vishwakarma Bhawan (CCSD — B.Voc / D.Voc)',
      entranceSide: 'north',
      doorWidth: 4.0,
      rooftopSolar: true
    });
    // Photo 15_12: Navy-blue "COMMUNITY COLLEGE OF SKILL DEVELOPMENT (B.Voc, D.Voc)" banner on 1st-floor balcony beam!
    const ccsdBanner = new THREE.Mesh(
      new THREE.BoxGeometry(9.6, 0.85, 0.12),
      mats.makeSignBoardMaterial(
        'COMMUNITY COLLEGE OF SKILL DEVELOPMENT',
        'VISHWAKARMA BHAWAN  •  B.Voc / D.Voc',
        '#283868',
        '#ffffff',
        '#e2e8f0'
      )
    );
    ccsdBanner.position.set(-105, 4.35, 87.75);
    root.add(ccsdBanner);
    this.props.furnishClassroom(ccsd.group, -121, -89, 89, 100, ccsd.floorY, ccsd.ceilY, false);

    // --- STANDALONE MOTHER DAIRY BOOTH ("MILK SHOP No.- 15957", -105, +77 — Photo 21!) ---
    const mdGroup = new THREE.Group();
    mdGroup.position.set(-105, 0, 77.5);
    const mdBody = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.75, 3.4), mats.iobBlue);
    mdBody.position.y = 1.375;
    const mdWin = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.05, 3.48), mats.mullionedWindowDark);
    mdWin.position.set(0, 1.45, 0);
    const mdBoard = new THREE.Mesh(
      new THREE.BoxGeometry(4.3, 0.95, 0.14),
      mats.makeSignBoardMaterial(
        'MOTHER DAIRY',
        'MILK SHOP No.- 15957 • ICE CREAM & LASSI',
        '#38bdf8',
        '#ffffff',
        '#0f172a'
      )
    );
    mdBoard.position.set(0, 3.25, 1.72);
    mdGroup.add(mdBody, mdWin, mdBoard);
    root.add(mdGroup);
    this.kit.physics.addWallCenterSize(new THREE.Vector3(-105, 1.4, 77.5), new THREE.Vector3(4.3, 2.8, 3.5));
  }

  /**
   * 7. South-Central Academic & Engineering Zone:
   *    - B16: Shakuntalam Hall (Cream Stone Stepped Buttresses + Brown Fascia + Terracotta Curved Roof + 3 Blue Badminton Courts, Photos 16, 07 & campus-4!)
   *    - B17: Dept. of Management Studies (MBA, Photo 15!) & Royal Enfield CoE
   *    - B18: Indo-German Central Workshop (Sawtooth North-Light Sheds + Green Heavy Lathe Machines, Photos 06 & 07!)
   *    - B19: Dept. of Mechanical Engineering (White Frame + Red Brick + Curved Canopy, Photos 11 & 12!)
   *    - B20: C. V. Raman 8F Science Block (White/Plum Tower + Spider-Glass Portal + 3D Ring Lobby + Media TV Studio, Photos 13, 14, 12, 15!)
   */
  private buildSouthCentralShakuntalamWorkshopMechAndCVRaman(root: THREE.Group): void {
    const mats = this.kit.mats;

    // --- B16: SHAKUNTALAM MULTIPURPOSE HALL (-50..-18, +22..+64 — Photos 16, 07 & campus-4!) ---
    const shak = this.kit.buildEnterableBuilding(root, {
      rect: [-50, 22, -18, 64],
      floors: 1,
      floorH: 7.4,
      plinthH: 0.18,
      style: 'cream_chajja_academic',
      label: 'Shakuntalam Multipurpose Auditorium',
      entranceSide: 'west',
      doorWidth: 4.2,
      secondEntranceSide: 'north',
      secondDoorWidth: 4.0,
      hasInteriorStairs: false
    });
    // Photo 16: Stepped Cream-Stone Buttress Projections + Dark-Brown Upper Fascia Band!
    for (let bz = 26; bz <= 60; bz += 8.5) {
      for (const bx of [-50.35, -17.65]) {
        const buttress = new THREE.Mesh(new THREE.BoxGeometry(0.85, 7.4, 3.2), mats.stoneDadoTile);
        buttress.position.set(bx, 3.88, bz);
        const brownBand = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.72, 3.3), mats.darkBrownTrim);
        brownBand.position.set(bx, 6.85, bz);
        root.add(buttress, brownBand);
      }
    }
    // Aerial Photo campus-4.png: Curved Terracotta-Red Barrel Vault Roof!
    const barrelGeom = new THREE.CylinderGeometry(16.2, 16.2, 42.4, 24, 1, false, 0, Math.PI);
    barrelGeom.rotateZ(Math.PI * 0.5);
    barrelGeom.rotateY(Math.PI * 0.5);
    barrelGeom.scale(1.0, 0.25, 1.0);
    const barrelRoof = new THREE.Mesh(barrelGeom, mats.terracottaRoofSheet);
    barrelRoof.position.set(-34, 7.65, 43);
    barrelRoof.castShadow = true;
    root.add(barrelRoof);

    this.props.furnishShakuntalamBadmintonHall(shak.group, -49, -19, 23, 63, shak.floorY, 7.3);


    // --- B17: DEPT. OF MANAGEMENT STUDIES (MBA, Photo 15!) & ROYAL ENFIELD COE (-84..-58, +58..+71) ---
    const mba = this.kit.buildEnterableBuilding(root, {
      rect: [-84, 58, -58, 70.5],
      floors: 2,
      plinthH: 0.14,
      style: 'ymca_1969_brick',
      label: 'Dept. of Management Studies & Royal Enfield CoE',
      entranceSide: 'south',
      doorWidth: 3.8,
      hasInteriorStairs: false
    });
    const mbaSign = new THREE.Mesh(
      new THREE.BoxGeometry(6.2, 0.62, 0.1),
      mats.makeSignBoardMaterial(
        'DEPARTMENT OF MANAGEMENT STUDIES',
        'ROYAL ENFIELD TRAINING CENTRE',
        '#f8fafc',
        '#111827',
        '#991b1b'
      )
    );
    mbaSign.rotation.y = Math.PI;
    mbaSign.position.set(-71, 3.35, 70.62);
    root.add(mbaSign);
    this.props.furnishClassroom(mba.group, -83, -59, 59, 69.5, mba.floorY, mba.ceilY, false);

    // --- B18: INDO-GERMAN CENTRAL WORKSHOP (-15..+30, +22..+64 — 5 Sawtooth North-Light Roof Bays + Heavy Lathes!) ---
    const ws = this.kit.buildEnterableBuilding(root, {
      rect: [-15, 22, 30, 64],
      floors: 1,
      floorH: 5.8,
      plinthH: 0.14,
      style: 'cream_chajja_academic',
      label: 'Indo-German Central Workshop',
      entranceSide: 'east',
      doorWidth: 5.2,
      secondEntranceSide: 'north',
      secondDoorWidth: 4.5,
      hasInteriorStairs: false
    });
    const numR = 5;
    const rSpan = 42 / numR;
    for (let r = 0; r < numR; r++) {
      const rz = 22 + (r + 0.5) * rSpan;
      const slope = new THREE.Mesh(
        new THREE.BoxGeometry(45.2, 0.18, rSpan * 0.92),
        mats.workshopBlueSheet
      );
      slope.position.set(7.5, 6.95, rz + 0.3);
      slope.rotation.x = 0.25;
      slope.castShadow = true;
      const northGlass = new THREE.Mesh(new THREE.BoxGeometry(44.6, 1.55, 0.1), mats.glassWindow);
      northGlass.position.set(7.5, 6.75, rz - rSpan * 0.42);
      root.add(slope, northGlass);
    }
    this.props.furnishWorkshop(ws.group, -14, 29, 23, 63, ws.floorY);

    // --- B19: DEPARTMENT OF MECHANICAL ENGINEERING (-68..-20, +79..+97 — Photos 11 & 12!) ---
    // White structural columns + white chajjas + red-brick infill + Iconic Curved Maroon/White Canopy!
    const mech = this.kit.buildEnterableBuilding(root, {
      rect: [-68, 79, -20, 97],
      floors: 3,
      plinthH: 0.22,
      style: 'white_frame_red_brick',
      label: 'Department of Mechanical Engineering',
      entranceSide: 'north',
      doorWidth: 4.6,
      rooftopSolar: true
    });
    // Photo 11 & 12: Iconic Curved Cantilevered Entrance Canopy with Raised Metallic Letters!
    const curveCanopy = new THREE.Group();
    curveCanopy.position.set(-44, 0, 77.2);
    for (const px of [-4.2, 4.2]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.48, 3.65, 0.48), mats.whitePlaster);
      col.position.set(px, 1.825, 0.2);
      curveCanopy.add(col);
    }
    // Segmented curved fascia arc ("DEPARTMENT OF MECHANICAL ENGINEERING")
    for (let seg = -3; seg <= 3; seg++) {
      const sx = seg * 1.42;
      const sz = -Math.cos(seg * 0.35) * 1.15;
      const blk = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.72, 2.4), mats.redBrick);
      blk.position.set(sx, 3.72, sz + 0.8);
      blk.rotation.y = -seg * 0.12;
      curveCanopy.add(blk);
    }
    const mechCurveSign = new THREE.Mesh(
      new THREE.PlaneGeometry(8.8, 0.66),
      mats.makeSignBoardMaterial(
        'DEPARTMENT OF MECHANICAL ENGINEERING',
        '',
        '#9f3b34',
        '#e2e8f0',
        '#f8fafc'
      )
    );
    mechCurveSign.rotation.y = Math.PI;
    mechCurveSign.position.set(0, 3.72, -0.42);
    curveCanopy.add(mechCurveSign);
    root.add(curveCanopy);

    this.props.furnishClassroom(mech.group, -67, -21, 80, 96, mech.floorY, mech.ceilY, true);

    // --- B20: C. V. RAMAN 8-STORY SCIENCE BLOCK (-14..+30, +75..+97 — Photos 13, 14, 12, 15!) ---
    const cvr = this.kit.buildEnterableBuilding(root, {
      rect: [-14, 75, 30, 97],
      floors: 8,
      floorH: 3.55,
      plinthH: 0.18,
      style: 'cv_raman_modern',
      label: 'C. V. Raman Science Block',
      entranceSide: 'north',
      entranceOffset: 7.5, // Spider-glass portal on East-North side (Photo 13 & 14!)
      doorWidth: 5.4,
      rooftopSolar: true
    });

    // Photo 13 & 14: Flush Crisp-White Portal Framing Frameless Spider-Glass Entrance + White Fascia Sign + Media Window Murals!
    const portalFrameTop = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.9, 1.35), mats.whitePlaster);
    portalFrameTop.position.set(15.5, 4.35, 74.55);
    for (const px of [12.35, 18.65]) {
      const pLeg = new THREE.Mesh(new THREE.BoxGeometry(0.75, 4.4, 1.35), mats.whitePlaster);
      pLeg.position.set(px, 2.2, 74.55);
      root.add(pLeg);
    }
    const spiderTransom = new THREE.Mesh(new THREE.BoxGeometry(5.5, 1.45, 0.08), mats.glassCurtainBlue);
    spiderTransom.position.set(15.5, 3.35, 74.4);
    const cvrFascia = new THREE.Mesh(
      new THREE.BoxGeometry(16.5, 1.08, 0.14),
      mats.makeSignBoardMaterial(
        'सी. वी. वेंकटरमन खंड  |  C. V. RAMAN BLOCK',
        'J.C. BOSE UNIVERSITY OF SCIENCE AND TECHNOLOGY, YMCA, FARIDABAD',
        '#f8fafc',
        '#254b8a',
        '#69505a'
      )
    );
    cvrFascia.rotation.y = Math.PI;
    cvrFascia.position.set(3.5, 4.45, 74.55);
    // Colorful Media/Animation Department Window Murals on Ground Floor (Photo 13!)
    const muralColors = [0xd97706, 0x0284c7, 0x16a34a, 0x9333ea];
    for (let m = 0; m < 4; m++) {
      const poster = new THREE.Mesh(
        new THREE.PlaneGeometry(2.1, 2.1),
        new THREE.MeshStandardMaterial({ color: muralColors[m], roughness: 0.45 })
      );
      poster.rotation.y = Math.PI;
      poster.position.set(0.5 + m * 2.35, 2.3, 74.76);
      root.add(poster);
    }
    root.add(portalFrameTop, spiderTransom, cvrFascia);

    // Furnish C. V. Raman Ground Lobby (3D Circular-Ring Wall + Elevators) & Maharishi Narad Media TV Studio!
    this.props.furnishCVRamanLobbyAndMediaStudio(
      cvr.group,
      -13.5,
      29.5,
      75.5,
      96.5,
      cvr.floorY,
      cvr.ceilY
    );
  }

  private buildEastCourtyardLabsAndGirlsHostels(root: THREE.Group): void {
    const mats = this.kit.mats;

    // B21: L-Shaped Civil & Multimedia Labs wrapped around shady green garden (+44..+84, +24..+86)
    const b21West = this.kit.buildEnterableBuilding(root, {
      rect: [44, 24, 58, 84],
      floors: 3,
      plinthH: 0.16,
      style: 'ymca_1969_brick',
      label: 'Civil & Environmental Engineering Labs',
      entranceSide: 'west',
      rooftopSolar: true
    });
    this.props.furnishClassroom(b21West.group, 45, 57, 26, 48, b21West.floorY, b21West.ceilY, true);

    this.kit.buildEnterableBuilding(root, {
      rect: [58, 70, 84, 84],
      floors: 2,
      plinthH: 0.16,
      style: 'ymca_1969_brick',
      label: 'University Stores & Media Annex',
      entranceSide: 'north',
      hasInteriorStairs: false
    });

    // ------------------------------------------------------------------
    // GIRLS' HOSTEL COMPOUND — a separate walled enclosure
    // The two girls' hostels (B22 A. Lalitha and B23 Kasturba/Sarojini) sit
    // inside their own boundary wall, entered only through G4. The serving
    // road passes through that gate and stays inside; it does not run out to
    // the perimeter road, which is what made the earlier layout wrong.
    // ------------------------------------------------------------------
    const HOSTEL_X0 = 94;
    const HOSTEL_X1 = 158;
    const HOSTEL_Z0 = -17.5;
    const HOSTEL_Z1 = 99.5;
    const hWallH = 2.4;

    const hostelWall = (x0: number, z0: number, x1: number, z1: number) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      if (len < 0.5) return;
      const w = new THREE.Mesh(new THREE.BoxGeometry(len, hWallH, 0.32), mats.makeTiledBrick(len, hWallH));
      w.position.set((x0 + x1) * 0.5, hWallH * 0.5, (z0 + z1) * 0.5);
      w.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
      w.castShadow = true;
      w.receiveShadow = true;
      root.add(w);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(len + 0.06, 0.1, 0.42), mats.sandstoneGate);
      cap.position.set(w.position.x, hWallH + 0.05, w.position.z);
      cap.rotation.y = w.rotation.y;
      root.add(cap);

      const horiz = Math.abs(x1 - x0) > Math.abs(z1 - z0);
      this.kit.physics.addWallCenterSize(
        w.position,
        new THREE.Vector3(horiz ? len : 0.34, hWallH, horiz ? 0.34 : len)
      );
    };

    // West wall, split around the G4 gate opening (Z 51.5..60.5)
    hostelWall(HOSTEL_X0, HOSTEL_Z0, HOSTEL_X0, 51.5);
    hostelWall(HOSTEL_X0, 60.5, HOSTEL_X0, HOSTEL_Z1);
    // North, east and south walls
    hostelWall(HOSTEL_X0, HOSTEL_Z0, HOSTEL_X1, HOSTEL_Z0);
    hostelWall(HOSTEL_X1, HOSTEL_Z0, HOSTEL_X1, HOSTEL_Z1);
    hostelWall(HOSTEL_X0, HOSTEL_Z1, HOSTEL_X1, HOSTEL_Z1);

    // G4 gate piers + steel gate leaves, set in the west wall opening
    for (const gz of [51.5, 60.5]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.72, 2.9, 0.72), mats.makeTiledBrick(0.72, 2.9));
      pier.position.set(HOSTEL_X0, 1.45, gz);
      pier.castShadow = true;
      root.add(pier);
      const pc = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.14, 0.86), mats.sandstoneGate);
      pc.position.set(HOSTEL_X0, 2.97, gz);
      root.add(pc);
    }
    // Gate leaves swung open against the inner face
    for (const lz of [52.3, 59.7]) {
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.1, 3.4), mats.darkSteel);
      leaf.position.set(HOSTEL_X0 + 1.75, 1.05, lz + (lz < 56 ? 1.6 : -1.6));
      leaf.castShadow = true;
      root.add(leaf);
    }
    const g4Board = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.56, 3.6),
      mats.makeSignBoardMaterial('GIRLS HOSTEL', 'ENTRY', '#1e56b8', '#ffffff', '#e2e8f0')
    );
    g4Board.rotation.y = Math.PI * 0.5;
    g4Board.position.set(HOSTEL_X0 - 0.24, 2.4, 56);
    root.add(g4Board);

    // Internal compound lane between the two hostels, plus its kerbs
    const lane = new THREE.Mesh(new THREE.BoxGeometry(60, 0.06, 7.0), mats.makeTiledPaver(60, 7.0));
    lane.position.set(126, 0.03, 56);
    lane.receiveShadow = true;
    root.add(lane);

    // B22: A. LALITHA BHAWAN — 6-STORY NEW GIRLS HOSTEL COURTYARD BLOCK (+96..+150, -20..+22 — Photo 09!)
    const lalitha = this.kit.buildEnterableBuilding(root, {
      rect: [96, -14, 150, 22],
      floors: 6,
      floorH: 3.5,
      plinthH: 0.18,
      style: 'lalitha_hostel',
      label: 'A. Lalitha Bhawan — 6F Girls Hostel',
      entranceSide: 'west',
      doorWidth: 4.6,
      openCourtyard: true
    });
    // Photo 09: Tall Double-Height White & Granite Portico ("ए. ललिता बालिका छात्रावास") flush on zig-zag pavers!
    const portPaver = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 18), mats.makeTiledPaver(3.4, 18));
    portPaver.rotation.x = -Math.PI * 0.5;
    portPaver.position.set(94.3, 0.032, 1);
    const portCanopy = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.55, 8.6), mats.whitePlaster);
    portCanopy.position.set(93.6, 5.4, 1.0);
    for (const pz of [-3.6, 5.6]) {
      const granBase = new THREE.Mesh(new THREE.BoxGeometry(0.68, 2.2, 0.68), mats.cvRamanPlum);
      granBase.position.set(91.5, 1.1, pz);
      const topCol = new THREE.Mesh(new THREE.BoxGeometry(0.62, 3.1, 0.62), mats.whitePlaster);
      topCol.position.set(91.5, 3.75, pz);
      root.add(granBase, topCol);
    }
    const lalithaSign = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.86, 8.8),
      mats.makeSignBoardMaterial(
        'ए. ललिता बालिका छात्रावास',
        'A. LALITHA GIRLS HOSTEL',
        '#eef2f6',
        '#1d4ed8',
        '#94a3b8'
      )
    );
    lalithaSign.position.set(91.15, 5.85, 1.0);
    root.add(portPaver, portCanopy, lalithaSign);
    this.props.addCeilingFansAndLights(lalitha.group, 98, -18, 105, 20, lalitha.ceilY, 1, 3);

    // B23: H-Shaped Old Girls' Hostel Complex (+96..+152, +62..+97 — Kasturba, Sarojini & Mother Teresa Halls)
    this.kit.buildEnterableBuilding(root, {
      rect: [96, 62, 152, 97],
      floors: 4,
      floorH: 3.45,
      plinthH: 0.18,
      style: 'lalitha_hostel',
      label: 'Girls Hostel Complex (Kasturba & Sarojini Halls)',
      entranceSide: 'north',
      openCourtyard: true,
      rooftopSolar: true
    });

    // Cylindrical Elevated Concrete Water Tower inside Hostel Compound (+151, +42)
    const wt = new THREE.Group();
    wt.position.set(151, 0, 42);
    for (let a = 0; a < 6; a++) {
      const ang = (a / 6) * Math.PI * 2;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 15, 8), mats.concrete);
      col.position.set(Math.cos(ang) * 3.1, 7.5, Math.sin(ang) * 3.1);
      wt.add(col);
    }
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(4.1, 4.1, 5.2, 18), mats.whitePlaster);
    tank.position.y = 17.4;
    tank.castShadow = true;
    wt.add(tank);
    root.add(wt);
  }

  /**
   * 9. Complete 300m Surrounding Faridabad Context (NO Empty Green Void Outside Any Wall!)
   *    - West: 6-lane NH-44 Mathura Road + Elevated Delhi Metro Violet Line + Escorts Mujesar Metro Station (campus-4.png!)
   *    - North: Sector-6 North Road + Residential Houses / PG Hostels / Market Shops
   *    - South & East: Sector-6 Industrial Sheds (Anil Rubber, India Forge, Factory Roofs in ymca_campus_zoom19_uhd.jpg!)
   */
  private build300mSurroundingFaridabadContext(root: THREE.Group): void {
    const mats = this.kit.mats;

    // A. West: NH-44 Mathura Road (6-lane highway + median) + Elevated Delhi Metro Viaduct + Escorts Mujesar Station!
    const nhRoad = new THREE.Mesh(new THREE.PlaneGeometry(32, 820), mats.roadAsphalt);
    nhRoad.rotation.x = -Math.PI * 0.5;
    nhRoad.position.set(-196, 0.01, -20);
    nhRoad.receiveShadow = true;
    const median = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.65, 820), mats.concrete);
    median.position.set(-196, 0.325, -20);
    root.add(nhRoad, median);

    // Elevated Delhi Metro Violet Line Viaduct (X = -205)
    const girder = new THREE.Mesh(new THREE.BoxGeometry(9.2, 1.85, 820), mats.concrete);
    girder.position.set(-205, 8.9, -20);
    girder.castShadow = true;
    root.add(girder);
    for (let z = -390; z <= 350; z += 28) {
      const pier = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.25, 8.2, 14), mats.concrete);
      pier.position.set(-205, 4.1, z);
      pier.castShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.25, 2.6), mats.concrete);
      cap.position.set(-205, 7.7, z);
      root.add(pier, cap);
      this.kit.physics.addWallCenterSize(pier.position, new THREE.Vector3(2.4, 8.2, 2.4));
    }

    // Escorts Mujesar Elevated Metro Station (X = -205, Z = -205 — Blue Curved Vaulted Roof visible from campus in campus-4.png!)
    const stBox = new THREE.Mesh(new THREE.BoxGeometry(21, 5.2, 92), mats.whitePlaster);
    stBox.position.set(-205, 12.2, -205);
    const stRoof = new THREE.Mesh(new THREE.BoxGeometry(23, 1.4, 96), mats.royalBlueAcp);
    stRoof.position.set(-205, 15.4, -205);
    const stSign = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 1.5),
      mats.makeSignBoardMaterial(
        'एस्कॉर्ट्स मुजेसर • ESCORTS MUJESAR METRO STATION',
        'DELHI METRO VIOLET LINE (DMRC)',
        '#4c1d95',
        '#ffffff',
        '#fde047'
      )
    );
    stSign.rotation.y = Math.PI * 0.5;
    stSign.position.set(-194.4, 12.4, -205);
    root.add(stBox, stRoof, stSign);

    // B. North: Sector-6 North Road (Z = -128, X = -190 -> +320) + Sector-6 Houses, PG Hostels & Shops!
    const northSecRoad = new THREE.Mesh(new THREE.PlaneGeometry(510, 9.5), mats.roadAsphalt);
    northSecRoad.rotation.x = -Math.PI * 0.5;
    northSecRoad.position.set(65, 0.012, -127);
    northSecRoad.receiveShadow = true;
    root.add(northSecRoad);

    const houseMats = [mats.creamPlaster, mats.whitePlaster, mats.sandstoneGate, mats.cafeteriaPeach];
    for (let x = -165; x <= 265; x += 22) {
      for (const zRow of [-148, -182, -225]) {
        const hw = 14 + (Math.abs(x * 7) % 6);
        const hd = 14 + (Math.abs(x * 3) % 5);
        const hf = 2 + (Math.abs(x + zRow) % 3);
        const hMesh = new THREE.Mesh(
          new THREE.BoxGeometry(hw, hf * 3.4, hd),
          houseMats[Math.abs(x + zRow) % houseMats.length]
        );
        hMesh.position.set(x, (hf * 3.4) * 0.5, zRow);
        hMesh.castShadow = true;
        hMesh.receiveShadow = true;
        root.add(hMesh);
      }
    }

    // C. South & East Outside Boundary: Sector-6 Industrial Sheds & Factories (Anil Rubber, India Forge, etc. — NO empty green void!)
    const indRoofMats = [mats.concrete, mats.workshopBlueSheet, mats.sandstoneGate];
    // South of Z = +115 (Industrial Complex seen at bottom of ymca_campus_zoom19_uhd.jpg!)
    for (let sx = -150; sx <= 250; sx += 44) {
      for (const sz of [142, 192, 248]) {
        const sw = 36;
        const sd = 34;
        const sh = 7.5 + (Math.abs(sx) % 3);
        const shed = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, sd), mats.concrete);
        shed.position.set(sx, sh * 0.5, sz);
        shed.receiveShadow = true;
        const roof = new THREE.Mesh(
          new THREE.BoxGeometry(sw + 0.8, 0.35, sd + 0.8),
          indRoofMats[Math.abs(sx + sz) % indRoofMats.length]
        );
        roof.position.set(sx, sh + 0.18, sz);
        root.add(shed, roof);
      }
    }
    // East of X = +174 (Anil Rubber & India Forge Industrial Bays seen on right of ymca_campus_zoom19_uhd.jpg!)
    for (let ez = -105; ez <= 110; ez += 38) {
      for (const ex of [206, 258]) {
        const sh = 8.2;
        const shed = new THREE.Mesh(new THREE.BoxGeometry(40, sh, 30), mats.creamPlaster);
        shed.position.set(ex, sh * 0.5, ez);
        const roof = new THREE.Mesh(
          new THREE.BoxGeometry(40.8, 0.4, 30.8),
          ez % 2 === 0 ? mats.workshopBlueSheet : mats.concrete
        );
        roof.position.set(ex, sh + 0.2, ez);
        root.add(shed, roof);
      }
    }
    // West of NH-44 (Sector-11 Commercial Blocks)
    for (let wz = -220; wz <= 180; wz += 34) {
      const h = 11 + (Math.abs(wz) % 10);
      const b = new THREE.Mesh(
        new THREE.BoxGeometry(22, h, 22),
        houseMats[Math.abs(wz) % houseMats.length]
      );
      b.position.set(-236, h * 0.5, wz);
      root.add(b);
    }
  }

  /**
   * 10. Multi-Crown Smooth Organic Indian Neem/Peepal & Ashoka Trees (NO Golf-Ball Icosahedrons & NO Robotic Soldier Rows!)
   */
  private buildNaturalMultiCrownTreesAndCampusProps(root: THREE.Group): void {
    const mats = this.kit.mats;

    // ------------------------------------------------------------------
    // VARIED CAMPUS VEGETATION
    // Six real species with different trunk heights, crown silhouettes, leaf
    // hues, blossom colour and scale — no two avenue trees repeat. Species are
    // assigned by location the way the campus actually reads on the ground:
    // peepal/neem shade on the lawns, columnar ashoka along the internal lanes,
    // gulmohar (flamboyant) accents, royal palms at the canteen and library,
    // and clipped ficus topiary in the formal library garden.
    // ------------------------------------------------------------------
    const placements = buildCampusPlanting();
    const planted = this.veg.plant(root, placements);
    console.info(`[vegetation] ${planted.count} trees · ${planted.species} species`);

    // Flowering beds at the entrance, library garden and canteen court
    this.veg.flowerBed(root, [-90, -17.2, -75.5, -15.6], 3);
    this.veg.flowerBed(root, [-62, -17.2, -46, -15.6], 7);
    this.veg.flowerBed(root, [-24.5, -17.2, -6, -15.6], 11);
    this.veg.flowerBed(root, [-148, 28.5, -128, 31.5], 17);

    // Red-Slatted Concrete Campus Park Benches at Lal Chowk & Main Avenue (Photos 04, 05, 06!)
    const benchSpots: [number, number, number][] = [
      [-63.5, -16.8, 0], [-42, -16.8, 0], [-8, -16.8, 0],
      [4.5, -31.5, 0], [9.5, -31.5, 0], [15.5, -31.5, 0],
      [3.5, -45.5, Math.PI * 0.5], [-122, 18, -Math.PI * 0.5]
    ];
    const redWood = new THREE.MeshStandardMaterial({ color: 0xa8382b, roughness: 0.65 });
    for (const [bx, bz, rot] of benchSpots) {
      const bg = new THREE.Group();
      bg.position.set(bx, 0, bz);
      bg.rotation.y = rot;
      const seat = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.08, 0.52), redWood);
      seat.position.y = 0.46;
      const back = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.45, 0.07), redWood);
      back.position.set(0, 0.72, -0.22);
      for (const lx of [-0.72, 0.72]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.45, 0.48), mats.concrete);
        leg.position.set(lx, 0.225, 0);
        bg.add(leg);
      }
      bg.add(seat, back);
      root.add(bg);
    }
  }

  private mergeGeometriesSimple(geoms: THREE.BufferGeometry[]): THREE.BufferGeometry {
    let totalVerts = 0;
    let totalIndices = 0;
    let hasColors = true;
    for (const g of geoms) {
      totalVerts += g.attributes.position.count;
      totalIndices += g.index ? g.index.count : g.attributes.position.count;
      if (!g.attributes.color) hasColors = false;
    }

    const positions = new Float32Array(totalVerts * 3);
    const normals = new Float32Array(totalVerts * 3);
    const uvs = new Float32Array(totalVerts * 2);
    const colors = hasColors ? new Float32Array(totalVerts * 3) : null;
    const indices = new Uint32Array(totalIndices);

    let vOffset = 0;
    let iOffset = 0;
    for (const g of geoms) {
      const pos = g.attributes.position;
      const nor = g.attributes.normal;
      const uv = g.attributes.uv;
      const col = g.attributes.color;

      for (let i = 0; i < pos.count; i++) {
        const vi = vOffset + i;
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
        if (colors && col) {
          colors[vi * 3] = col.getX(i);
          colors[vi * 3 + 1] = col.getY(i);
          colors[vi * 3 + 2] = col.getZ(i);
        }
      }

      if (g.index) {
        for (let i = 0; i < g.index.count; i++) {
          indices[iOffset + i] = g.index.getX(i) + vOffset;
        }
        iOffset += g.index.count;
      } else {
        for (let i = 0; i < pos.count; i++) {
          indices[iOffset + i] = vOffset + i;
        }
        iOffset += pos.count;
      }
      vOffset += pos.count;
    }

    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    if (colors) out.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    out.setIndex(new THREE.BufferAttribute(indices, 1));
    return out;
  }
}
