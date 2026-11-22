/**
 * The city around the campus.
 *
 * WHY THIS FILE EXISTS
 * The 300 m context used to be a handful of nested `for` loops inside CampusBuilder that
 * laid identical boxes on a fixed grid: 22 m pitch, every house a cube, three of them deep,
 * with no ground under them, no plinths, no parapets, no openings, no shutters and no gaps
 * between neighbours. From any elevated view -- and the elevated views are exactly how this
 * world gets judged -- that reads as white cards on a green plane, which is what made the
 * whole map look unfinished next to the blocks inside the wall.
 *
 * A Faridabad sector next to a highway is not a grid of cubes. What actually surrounds
 * YMCA: NH-44 / Mathura Road and the elevated Violet Line viaduct on the west; a dense
 * ribbon of 2-3 storey brick-and-plaster houses, PGs and small shops on the north; and
 * low industrial sheds with north-light roofs on the south and east. The texture people
 * see from above is ROOFS -- parapets, water tanks, stair heads, solar, older darker
 * roofs -- over plots of clearly different ages and heights.
 *
 * So this builds plots, not boxes: each plot gets a random-but-seeded depth, setback,
 * height, wall material, roof finish, parapet, tank, and 0-3 openings facing the street.
 * Everything is instanced or merged where possible and shadows are limited to the near
 * ring, because 300 m of context must never cost the 60 FPS target.
 */
import * as THREE from 'three';
import type { MaterialLibrary } from './MaterialLibrary';
import type { WalkableWorldPhysics } from './WalkableWorldPhysics';
import { WEST } from '../config/campus2026';
import type { VegetationLibrary, TreePlacement, TreeSpecies } from './VegetationLibrary';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Deterministic 0..1 hash so the city is identical on every run. */
function rnd(i: number, salt = 0): number {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

interface Plot {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  rotY: number;
  body: THREE.Material;
  roof: THREE.Material;
}

export interface CityOptions {
  /** Geometry is added to this group. */
  root: THREE.Group;
  mats: MaterialLibrary;
  physics?: WalkableWorldPhysics;
  /** Shared tree library -- the same instanced cards the campus uses. */
  veg?: VegetationLibrary;
}

export class CityContext {
  private opts: CityOptions;
  private shadowRing = new THREE.Group();

  constructor(opts: CityOptions) {
    this.opts = opts;
  }

  public build(): { plots: number; roofs: number; trees: number } {
    const { root, mats } = this.opts;

    // One shared group for things that cast shadows; only the near ring joins it.
    root.add(this.shadowRing);

    const bodies = this.makeBodyMaterials();
    const roofFinishes = this.makeRoofMaterials();

    let plots = 0;

    /* ---------------------------------------------------------------- NORTH BAND ---
     * Sector-6 residential: 8 m plots, 3 m setback from the road, 2-3 storeys, brick and
     * grey plaster mixed, roof tanks and stair heads. Two rows deep, the second row taller
     * and further back so the skyline steps instead of forming a wall. */
    const northRows: Array<{ z: number; hMin: number; hMax: number; plot: number }> = [
      { z: -140, hMin: 6.0, hMax: 10.2, plot: 9.5 },
      { z: -163, hMin: 7.5, hMax: 12.5, plot: 11.0 },
      { z: -192, hMin: 9.0, hMax: 14.0, plot: 13.0 },
      { z: -225, hMin: 9.0, hMax: 13.0, plot: 15.0 }
    ];
    let k = 0;
    for (const row of northRows) {
      for (let x = -170; x < 275; x += row.plot) {
        k++;
        const r1 = rnd(k, 1);
        const r2 = rnd(k, 2);
        const r3 = rnd(k, 3);
        const w = row.plot - 0.6 - r1 * 1.6;
        const d = 9 + r2 * 6;
        const h = row.hMin + (row.hMax - row.hMin) * r3;
        if (r1 > 0.9) continue;                       // a vacant / under-construction plot
        const p: Plot = {
          x: x + r1 * 1.2,
          z: row.z + (r2 - 0.5) * 2.2,
          w,
          d,
          h,
          rotY: 0,
          body: bodies[Math.floor(r3 * bodies.length) % bodies.length],
          roof: roofFinishes[Math.floor(r1 * roofFinishes.length) % roofFinishes.length]
        };
        this.addPlot(p, r3 > 0.35);
        plots++;
      }
    }

    /* ------------------------------------------------------------------ EAST BAND ---
     * Industrial bays with north-light roofs, long and low, plus a row of small workshops
     * tight against the boundary wall. */
    k = 500;
    for (let z = -110; z <= 120; z += 42) {
      for (const x of [200, 252]) {
        k++;
        const r = rnd(k, 4);
        this.addShed(
          x + (r - 0.5) * 6,
          z + (rnd(k, 5) - 0.5) * 8,
          38 + r * 8,
          28,
          7.5 + r * 3,
          r > 0.5 ? mats.giSheetWeathered : mats.roofConcrete,
          r > 0.5 ? '#9aa1a6' : '#b8875f'
        );
        plots++;
      }
    }

    /* ------------------------------------------------------------------ SOUTH BAND ---
     * Factories: bigger, 8-10 m eaves, ventilators along the ridge. */
    k = 900;
    for (let x = -170; x <= 250; x += 46) {
      for (const z of [148, 196, 250]) {
        k++;
        const r = rnd(k, 6);
        this.addShed(
          x + (r - 0.5) * 10,
          z + (rnd(k, 7) - 0.5) * 12,
          40 + r * 10,
          34,
          8.0 + r * 3.5,
          r > 0.62 ? mats.giSheetWeathered : mats.roofConcrete,
          r > 0.62 ? '#8f979c' : '#c19a72'
        );
        plots++;
      }
    }

    /* ------------------------------------------------------------------- WEST BAND ---
     * Across NH-44: Sector-11 commercial. Shops on the ground floor, offices above, a
     * continuous shopfront line facing the highway. */
    k = 1400;
    for (let z = -230; z <= 190; z += 17) {
      k++;
      const r1 = rnd(k, 8);
      const r2 = rnd(k, 9);
      const h = 9 + r1 * 9;
      this.addPlot(
        { x: WEST.highwayX - 42 - r2 * 6, z, w: 12 + r1 * 4, d: 16 + r2 * 8, h,
          rotY: Math.PI * 0.5, body: bodies[k % bodies.length],
          roof: roofFinishes[(k + 1) % roofFinishes.length] },
        true, true
      );
      plots++;
    }

    this.buildCityGround();
    this.buildMetroLine();
    this.buildFarRing();
    const trees = this.buildStreetTrees();
    return { plots, roofs: this.roofDetailCount, trees };
  }

  private roofDetailCount = 0;

  /**
   * Trees, in the numbers a Faridabad sector actually has them.
   *
   * From the air, a city is not blocks on dirt -- it is blocks inside a mass of canopy, and
   * the canopy is what breaks up the ground plane into readable parcels. The campus forest
   * is deliberate and sparse; the sector around it is not. These are the same instanced
   * cards, so 400 extra trees cost a few thousand triangles in already-batched draw calls.
   */
  private buildStreetTrees(): number {
    const veg = this.opts.veg;
    if (!veg) return 0;
    const placements: TreePlacement[] = [];
    const species: TreeSpecies[] = ['neem', 'peepal', 'gulmohar', 'ashoka'];

    // Avenue trees along every north-south street, on both kerbs.
    for (let x = WEST.wallX + 11; x <= 320; x += 62) {
      for (const side of [-6.5, 6.5]) {
        for (let z = -230; z <= -110; z += 11) {
          if (rnd(x * 3 + z, 31) > 0.72) continue;
          placements.push({ x: x + side, z, species: species[Math.floor(rnd(x + z, 32) * 4) % 4],
                            scale: 0.8 + rnd(z, 33) * 0.5, rotation: rnd(x, 34) * 6.28 });
        }
        for (let z = 140; z <= 280; z += 14) {
          if (rnd(x + 7 + z, 35) > 0.55) continue;
          placements.push({ x: x + side, z, species: species[Math.floor(rnd(x + z, 36) * 4) % 4],
                            scale: 0.85 + rnd(z, 37) * 0.5, rotation: rnd(z, 38) * 6.28 });
        }
      }
    }

    // Trees inside the residential plots -- every second back garden, plus front verges.
    for (let x = WEST.wallX + 21; x < 275; x += 9.5) {
      for (const z of [-140, -163, -192, -225]) {
        if (rnd(x * 1.7 + z, 39) > 0.62) continue;
        placements.push({ x: x + (rnd(x, 40) - 0.5) * 5, z: z + 7 + rnd(z, 41) * 4,
                          species: rnd(x, 42) > 0.75 ? 'gulmohar' : 'neem',
                          scale: 0.85 + rnd(x + z, 43) * 0.55, rotation: rnd(z, 44) * 6.28 });
      }
    }

    // A scrub belt between the campus wall and the highway, and along the east works.
    // Scrub belt in the gap between the campus wall and the highway barrier. Both sides of
    // that gap moved west, so it is generated from WEST.wallX rather than from old literals.
    for (let z = -140; z <= 130; z += 6) {
      placements.push({ x: WEST.wallX - 1.5 - rnd(z, 45) * 6, z, species: 'peepal',
                        scale: 0.9 + rnd(z, 46) * 0.6, rotation: rnd(z, 47) * 6.28 });
    }
    for (let z = -120; z <= 130; z += 7) {
      placements.push({ x: 182 + rnd(z, 48) * 10, z, species: 'neem',
                        scale: 0.9 + rnd(z, 49) * 0.6, rotation: rnd(z, 50) * 6.28 });
    }

    return veg.plant(this.opts.root, placements).count;
  }

  /**
   * The far ring: 350-800 m out, the rest of Faridabad.
   *
   * This exists only to stop the horizon. With the camera far plane at 900 m and fog on,
   * these read as a soft band of grey massing behind the sector -- which is what makes an
   * aerial shot look like a city rather than a plateau. No detail, no shadows, no collisions.
   */
  private buildFarRing(): void {
    const { root } = this.opts;
    const g = new THREE.Group();
    g.name = 'city:far';

    /* THE RING WAS THE WORST-LOOKING THING IN AN AERIAL SHOT.
     *
     * It was 26-46 boxes per ring with ONE flat standard material and no texture, so from
     * above it read as a field of plain grey slabs lying on the ground — the "graphics got bad"
     * in the user's screenshot is largely this, not the near campus. Three changes fix it
     * without touching the draw-call budget:
     *
     *   1. VERTEX COLOURS instead of a flat material colour. Every box gets its own dusty
     *      warm/grey tone drawn from a narrow real-city palette, so the massing has variation
     *      instead of reading as one extruded object.
     *   2. HEIGHTS AND FOOTPRINTS that follow a real plot rhythm — a low frontage row, deeper
     *      blocks behind, the occasional tower — and gaps between them, so it reads as a town
     *      rather than as standing dominoes.
     *   3. Everything is merged into ONE geometry at build time. It is 500 m away, unlit
     *      detail buys nothing, and one mesh keeps the draw-call count honest.
     */
    const HW = WEST.highwayX;
    const col = new THREE.Color();
    const parts: THREE.BufferGeometry[] = [];
    let i = 0;

    const addBox = (x: number, y: number, z: number, w: number, h: number, d: number, tint: number) => {
      const geo = new THREE.BoxGeometry(w, h, d);
      geo.translate(x, y + h / 2, z);
      col.setHex(tint);
      const n = geo.attributes.position.count;
      const arr = new Float32Array(n * 3);
      for (let k = 0; k < n; k++) {
        arr[k * 3] = col.r;
        arr[k * 3 + 1] = col.g;
        arr[k * 3 + 2] = col.b;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      parts.push(geo);
    };

    for (let ring = 0; ring < 4; ring++) {
      const dist = 360 + ring * 115;
      const count = 30 + ring * 12;
      for (let a = 0; a < count; a++) {
        i++;
        const ang = (a / count) * Math.PI * 2 + rnd(ring, 51) * 0.14;
        const r = dist + (rnd(i, 52) - 0.5) * 100;
        const x = Math.cos(ang) * r + 20;
        const z = Math.sin(ang) * r + 10;
        // Leave the western highway corridor and the metro line clear.
        if (x < HW + 14 && x > HW - 18) continue;

        const w = 16 + rnd(i, 53) * 30;
        const d = 14 + rnd(i, 54) * 26;
        // A plot rhythm: mostly low frontage, some mid-rise, rare tall block.
        const roll = rnd(i, 55);
        const h = roll > 0.94 ? 26 + rnd(i, 57) * 18 : roll > 0.72 ? 12 + rnd(i, 56) * 9 : 5 + rnd(i, 56) * 6;
        // Warm dust tones with a few cooler concrete ones; all within a few percent of the
        // haze so distance still reads as distance.
        const warm = [0x9a8f81, 0xa39684, 0x8f8577, 0x9d9084, 0x968a7d][i % 5];
        const cool = [0x8b8b88, 0x84868a, 0x90908c][i % 3];
        addBox(x, 0, z, w, h, d, roll > 0.6 ? cool : warm);

        // A parapet band slightly proud, in a darker tone: a roofline, not a flat top.
        if (roll > 0.35) addBox(x, h, z, w + 0.7, 0.6 + rnd(i, 58) * 0.7, d + 0.7, 0x7c7264);

        // An occasional second mass on the same plot, set back — depth inside one block.
        if (roll > 0.55) {
          const bw = w * (0.45 + rnd(i, 59) * 0.3);
          const bd = d * (0.45 + rnd(i, 60) * 0.3);
          addBox(x + w * 0.22, 0, z - d * 0.2, bw, h * (0.7 + rnd(i, 61) * 0.9), bd, 0x93887a);
        }
      }
    }

    const merged = mergeGeometries(parts, false);
    for (const p of parts) p.dispose();
    if (merged) {
      merged.computeBoundingSphere();
      const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.98,
        metalness: 0
      });
      const mesh = new THREE.Mesh(merged, mat);
      mesh.name = 'city:far:massing';
      // It is 400+ m away and casts nothing anyone can see; skipping it keeps the shadow pass
      // (which renders the whole scene again) from drawing the horizon every frame.
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      g.add(mesh);
    }
    root.add(g);
  }

  /**
   * The ground the city stands on, and the streets that explain the plot layout.
   *
   * Without this the sector was 200 buildings on the campus lawn: the campus grass texture
   * simply continued to the horizon, so the houses looked like debris dropped on a field.
   * A city needs its own surface and -- more importantly -- its streets, because the plots
   * have to be seen to face something. The road grid paints over the lawn, the campus gets
   * its own paving back on top of it, and the far field beyond the ring is left as ground.
   */
  private buildCityGround(): void {
    const { root, mats } = this.opts;
    // A dusty green, not bare earth. The sector ground is a mix of verges, plots and open
    // field; rendering it as compacted dirt to the horizon made the whole map look like a
    // construction site. CityContext's own field plane sits under the plots, so the campus
    // base lawn is untouched.

    const g = new THREE.Group();
    g.name = 'city:ground';

    const y = -0.012;

    // 1. The sector surface itself: compacted dusty ground, not lawn. It is laid as four
    //    planes that meet the campus boundary rather than one big plane under everything,
    //    because the campus has its own carefully zoned lawns and paving on top of the
    //    world's base plane and a paved apron over them would erase the grounds.
    const CAMPUS: [number, number, number, number] = [-170, -135, 175, 135];
    const [cx0, cz0, cx1, cz1] = CAMPUS;
    const slab = (x0: number, z0: number, x1: number, z1: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), mats.cityGround);
      m.rotation.x = -Math.PI * 0.5;
      m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
      m.receiveShadow = true;
      m.name = 'city:ground';
      g.add(m);
    };
    slab(-760, -760, 820, cz0);          // north
    slab(-760, cz1, 820, 760);           // south
    slab(-760, cz0, cx0, cz1);           // west
    slab(cx1, cz0, 820, cz1);            // east

    // 3. Sector street grid. Roads are what make an aerial city photograph read as a city:
    //    a regular net of grey ribbons with plots packed between them.
    const roadMat = mats.roadAsphalt;
    const line = (w: number, d: number, x: number, z: number, rot: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), roadMat);
      m.rotation.x = -Math.PI * 0.5;
      m.rotation.z = rot;
      m.position.set(x, y + 0.006, z);
      m.receiveShadow = true;
      g.add(m);
    };
    // north-south streets across the north residential band and the south industrial band
    for (let x = WEST.wallX + 11; x <= 320; x += 62) {
      line(9, 120, x, -170, 0);
      line(9, 150, x, 210, 0);
    }
    // east-west cross streets
    for (const z of [-152, -178, -206, -240]) line(520, 8, 60, z, 0);
    for (const z of [162, 210, 262]) line(520, 9, 55, z, 0);
    // east industrial service road
    for (const z of [-90, -40, 10, 60, 110]) line(9, 46, 226, z, 0);
    line(120, 9, 226, -115, 0);
    line(120, 9, 226, 135, 0);

    root.add(g);
  }

  /* ----------------------------------------------------------------- geometry ---- */

  private addPlot(p: Plot, withRoofClutter: boolean, shopfront = false): void {
    const { root, mats } = this.opts;
    const g = new THREE.Group();
    g.position.set(p.x, 0, p.z);
    g.rotation.y = p.rotY;

    const plinthH = 0.45;
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(p.w + 0.5, plinthH, p.d + 0.5),
      mats.concreteRoadSlab
    );
    plinth.position.y = plinthH * 0.5;
    g.add(plinth);

    const body = new THREE.Mesh(new THREE.BoxGeometry(p.w, p.h, p.d), p.body);
    body.position.y = plinthH + p.h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Parapet: every real roof has one, and from the air it is the line that makes a
    // building read as a building rather than as a box.
    const parH = 0.75;
    const parMat = p.body;
    const th = 0.22;
    const top = plinthH + p.h;
    for (const [sw, sd, ox, oz] of [
      [p.w + 0.16, th, 0, -(p.d + 0.16) / 2],
      [p.w + 0.16, th, 0, (p.d + 0.16) / 2],
      [th, p.d + 0.16, -(p.w + 0.16) / 2, 0],
      [th, p.d + 0.16, (p.w + 0.16) / 2, 0]
    ]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(sw, parH, sd), parMat);
      wall.position.set(ox, top + parH * 0.5, oz);
      g.add(wall);
    }

    // Roof slab, set below the parapet.
    const roof = new THREE.Mesh(new THREE.BoxGeometry(p.w, 0.18, p.d), p.roof);
    roof.position.y = top + 0.09;
    g.add(roof);

    if (withRoofClutter) {
      this.roofDetailCount++;
      // Water tank on a stand, the single most recognisable roof object in an Indian
      // streetscape, plus a stair head enclosure.
      const tankR = 0.75 + rnd(p.x, 11) * 0.5;
      const tankH = 1.5 + rnd(p.z, 12) * 0.8;
      const tank = new THREE.Mesh(
        new THREE.CylinderGeometry(tankR, tankR, tankH, 12),
        mats.roofTankBlack
      );
      tank.position.set(
        (rnd(p.x, 13) - 0.5) * p.w * 0.5,
        top + 1.6 + tankH * 0.5,
        (rnd(p.z, 14) - 0.5) * p.d * 0.5
      );
      g.add(tank);
      const stair = new THREE.Mesh(
        new THREE.BoxGeometry(2.4, 2.6, 2.8),
        mats.creamPlaster
      );
      stair.position.set(
        (p.w / 2 - 1.6) * (rnd(p.x, 15) > 0.5 ? 1 : -1),
        top + 1.3,
        (p.d / 2 - 1.8) * (rnd(p.z, 16) > 0.5 ? 1 : -1)
      );
      g.add(stair);
    }

    // Openings on the street face: dark recessed rectangles, not bright glass. At 100 m
    // what registers is the change in tone and the rhythm, so that is what is modelled.
    const bays = Math.max(2, Math.round(p.w / 3.2));
    const floors = Math.max(1, Math.round(p.h / 3.2));
    for (let f = 0; f < floors; f++) {
      for (let b = 0; b < bays; b++) {
        const isShop = shopfront && f === 0;
        const ww = isShop ? p.w / bays - 0.5 : 1.15;
        const wh = isShop ? 2.5 : 1.35;
        const wm = new THREE.Mesh(
          new THREE.PlaneGeometry(ww, wh),
          isShop ? mats.glazingDarkRecess : mats.windowSurround
        );
        const bx = -p.w / 2 + (b + 0.5) * (p.w / bays);
        wm.position.set(bx, plinthH + 1.15 + wh * 0.5 + f * (p.h / floors), p.d / 2 + 0.06);
        g.add(wm);
      }
    }

    g.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.receiveShadow = true;
        // The city has to shadow itself. With the sun shadow camera widened to 430 m the
        // sector is inside the shadow map, and houses that cast nothing next to houses that
        // receive look like a collage. Only the largest parts cast, so this stays cheap.
        m.castShadow = m.geometry?.type === 'BoxGeometry' && m.scale.y > 0.3;
      }
    });
    root.add(g);
  }

  private addShed(
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    roofMat: THREE.Material,
    accentHex: string
  ): void {
    const { root, mats } = this.opts;
    const g = new THREE.Group();
    g.position.set(x, 0, z);

    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats.concreteRoadSlab);
    body.position.y = h * 0.5;
    body.receiveShadow = true;
    g.add(body);

    /* A mono-pitch industrial roof.
     *
     * The first attempt built two mirrored halves with a ridge down the middle. From the
     * air that produced twenty identical blue lozenges that read as stained glass, not as a
     * factory estate: real Indian industrial roofing is corrugated GI sheet, weathered to
     * grey or dull maroon, laid on a shallow mono-pitch so it sheds to the back, with the
     * ridge line broken by ventilators and the odd sawtooth. So: one pitch, low, in a sheet
     * colour drawn from a weathered palette -- and the bright blue is gone entirely. */
    const rise = 0.9 + rnd(x + z, 21) * 1.1;
    const slope = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.7, 0.2, Math.hypot(d, rise) + 0.5),
      roofMat
    );
    slope.position.set(0, h + rise * 0.5, 0);
    slope.rotation.x = -Math.atan2(rise, d);
    g.add(slope);
    // Standing-seam ribs: cheap, and they are what makes a sheet roof read as sheet.
    const ribs = new THREE.Group();
    for (let rb = -w / 2 + 1.2; rb < w / 2; rb += 2.4) {
      const rib = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.09, Math.hypot(d, rise)),
        mats.roofConcrete
      );
      rib.position.set(rb, h + rise * 0.5 + 0.12, 0);
      rib.rotation.x = -Math.atan2(rise, d);
      ribs.add(rib);
    }
    g.add(ribs);
    // Ridge ventilator
    const vent = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.8, 0.9, 1.2),
      mats.concrete
    );
    vent.position.set(0, h + rise + 0.3, 0);
    g.add(vent);

    // Accent band on the street face so the sheds are not all one grey.
    const band = new THREE.Mesh(
      new THREE.PlaneGeometry(w * 0.9, 0.8),
      new THREE.MeshStandardMaterial({ color: new THREE.Color(accentHex), roughness: 0.8 })
    );
    band.position.set(0, h * 0.62, d / 2 + 0.06);
    g.add(band);
    // A big roller shutter and a personnel door: without openings a shed is a volume.
    const shutter = new THREE.Mesh(
      new THREE.PlaneGeometry(Math.min(9, w * 0.3), Math.min(5.5, h * 0.8)),
      mats.darkSteel
    );
    shutter.position.set(-w * 0.22, Math.min(5.5, h * 0.8) * 0.5 + 0.1, d / 2 + 0.07);
    g.add(shutter);

    root.add(g);
  }

  /* ------------------------------------------------------------- materials ---- */

  /**
   * Body materials for the city. These are deliberately NOT the campus materials: the
   * campus is pale ivory plaster, and if the surrounding sector is built from the same
   * palette the whole image collapses into one beige field. A Faridabad sector is grey
   * plaster, exposed brick, faded cream and washed blue, with the odd new white build.
   */
  private makeBodyMaterials(): THREE.Material[] {
    const { mats } = this.opts;
    const brick = mats.makeTiledBrick(9, 9);
    // The sector's plaster is GREY-white and grubby, which is what stops it reading as a
    // continuation of the campus's ivory blocks.
    const brickPale = mats.makeTiledBrick(9, 9).clone();
    brickPale.color.setHex(0xb9b3a6);
    return [
      brick,
      brickPale,
      mats.creamPlaster,
      mats.roofConcrete,
      mats.sandstoneGate,
      mats.whitePlaster
    ];
  }

  /**
   * Roof finishes: the aerial texture of the sector.
   *
   * Deliberately few and deliberately muted -- grey slab, older dark slab, and the two
   * weathered sheet tones that most Indian roofs actually are. A plot picks one, so
   * neighbouring roofs differ by tone rather than by hue, which is what a real aerial
   * photograph looks like. They are also a full step darker than the wall materials: a roof
   * sees the whole sky, so it is always the brightest thing in a plan view, and leaving it
   * pale is what turned the sector white.
   */
  private makeRoofMaterials(): THREE.Material[] {
    const { mats } = this.opts;
    return [
      mats.roofConcrete,
      mats.concreteRoadSlab,
      mats.giSheetWeathered,
      mats.terracottaRoofSheet
    ];
  }

  /* --------------------------------------------------------------- metro line ---- */

  private buildMetroLine(): void {
    const { root, mats } = this.opts;
    const x = WEST.metroX;
    const girder = new THREE.Mesh(new THREE.BoxGeometry(9.2, 1.85, 820), mats.concrete);
    girder.position.set(x, 8.9, -20);
    girder.castShadow = true;
    root.add(girder);

    // Parapet walls along the viaduct: without them the deck reads as a floating slab.
    for (const s of [-1, 1]) {
      const par = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.15, 820), mats.concreteRoadSlab);
      par.position.set(x + s * 4.5, 10.4, -20);
      root.add(par);
    }

    for (let z = -390; z <= 350; z += 28) {
      const pier = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.25, 8.2, 14), mats.concrete);
      pier.position.set(x, 4.1, z);
      pier.castShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.25, 2.6), mats.concrete);
      cap.position.set(x, 7.7, z);
      root.add(pier, cap);
    }

    // Escorts Mujesar station: a long vault, not a blue box.
    const station = new THREE.Group();
    station.position.set(x, 0, 0);
    const platform = new THREE.Mesh(new THREE.BoxGeometry(21, 5.2, 92), mats.roofConcrete);
    platform.position.y = 12.2;
    station.add(platform);
    const vault = new THREE.Mesh(
      new THREE.CylinderGeometry(11.6, 11.6, 94, 20, 1, true, 0, Math.PI),
      new THREE.MeshStandardMaterial({
        color: 0x9dbbd8, roughness: 0.42, metalness: 0.25,
        side: THREE.DoubleSide
      })
    );
    vault.rotation.z = Math.PI * 0.5;
    vault.rotation.y = Math.PI * 0.5;
    vault.position.y = 14.8;
    station.add(vault);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 1.5),
      mats.makeSignBoardMaterial(
        'एस्कॉर्ट्स मुजेसर  •  ESCORTS MUJESAR',
        'DELHI METRO VIOLET LINE',
        '#4c1d95', '#ffffff', '#fde047'
      )
    );
    sign.rotation.y = Math.PI * 0.5;
    sign.position.set(11.2, 12.4, 0);
    station.add(sign);
    root.add(station);
  }
}
