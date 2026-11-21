import { TreePlacement, TreeSpecies } from './VegetationLibrary';
import { VERIFIED_BUILDINGS_2026, WEST } from '../config/campus2026';
import { VERIFIED_ROADS_2026 } from './RoadNetwork';

/** Every carriageway a tree must never stand in, taken from the one road table. */
const ROAD_CORRIDORS: [number, number, number, number, string][] = VERIFIED_ROADS_2026.map(
  (r) => [r.rect[0], r.rect[1], r.rect[2], r.rect[3], r.name] as [number, number, number, number, string]
);

/** Footprints of the two paving aprons built with the library and canteen. */
const APRON_CORRIDORS: [number, number, number, number, string][] = [
  [-74.5, -19.6, -63.5, -11, 'Library walking way'],
  [-130.2, -5.5, -120.3, 19.5, 'Canteen terrace'],
  [-129.5, 19.6, -123.5, 24.8, 'Canteen shop']
];

export interface PlantingAudit {
  total: number;
  species: TreeSpecies[];
  blockers: string[];
}

/** Cheapest possible rejection against a list of axis-aligned keep-out rectangles. */
/**
 * Plant the campus, and then plant the campus properly.
 *
 * MEASURED PROBLEM: the footage shows a mature, dense 1969 campus -- canopies over the
 * avenues, deep shade on every lawn, tree tops above the third-floor windows of the
 * library and the civil block. The model had 96 trees for 60 hectares, which from above
 * reads as a couple of dozen lollipops on bare ground. Nothing about the geometry, the
 * materials or the lighting makes a world look alive as reliably as canopy density, so the
 * campus gets a second, ecologically-shaped pass: stands of peepal and neem on the open
 * lawns, gulmohar along the boundary and at the corners, a scrub line behind the sports
 * ground, and belts between the blocks. Everything is filtered against the ONE table of
 * road corridors and building footprints, so nothing lands on a carriageway or inside a
 * wall -- and the filter reports what it rejected.
 */
export function buildCampusPlanting(): TreePlacement[] {
  const placements: TreePlacement[] = [];
  const rnd = (i: number) => {
    const v = Math.sin(i * 91.73 + 4.19) * 21841.13;
    return v - Math.floor(v);
  };

  // Deterministic species rotation so adjacent trees always differ
  const rotate = (i: number, pool: TreeSpecies[]): TreeSpecies => pool[i % pool.length];

  const avenue = (x0: number, x1: number, z: number, step: number, pool: TreeSpecies[], seedBase: number, jitter = 1.3) => {
    let i = 0;
    for (let x = x0; x <= x1; x += step, i++) {
      const jx = (rnd(seedBase + i * 3.1) - 0.5) * jitter * 2;
      const jz = (rnd(seedBase + i * 5.7) - 0.5) * jitter * 2;
      push({
        x: x + jx,
        z: z + jz,
        species: rotate(i, pool),
        scale: 0.82 + rnd(seedBase + i * 7.9) * 0.55,
        rotation: rnd(seedBase + i * 11.3) * Math.PI * 2
      });
    }
  };

  const avenueZ = (z0: number, z1: number, x: number, step: number, pool: TreeSpecies[], seedBase: number, jitter = 1.3) => {
    let i = 0;
    for (let z = z0; z <= z1; z += step, i++) {
      const jx = (rnd(seedBase + i * 3.7) - 0.5) * jitter * 2;
      const jz = (rnd(seedBase + i * 6.1) - 0.5) * jitter * 2;
      push({
        x: x + jx,
        z: z + jz,
        species: rotate(i, pool),
        scale: 0.82 + rnd(seedBase + i * 8.3) * 0.55,
        rotation: rnd(seedBase + i * 12.7) * Math.PI * 2
      });
    }
  };

  /* Hard exclusions: anything the user pinned by hand goes here, so a later row, cluster or
   * rejection pass cannot put a canopy back on top of it. The mechanical block's entrance is
   * the first entry — a tree stood directly in front of the flight in three renders running
   * and no amount of "keep out of the court" logic removed it, because it was not in the
   * court: it was in the block's own forecourt. */
  const NEVER_PLANT: [number, number, number, number, string][] = [
    [-63, 72, -45, 86, 'mechanical block entrance and flight']
  ];
  const excluded = (x: number, z: number): boolean =>
    NEVER_PLANT.some(([x0, z0, x1, z1]) => x > x0 && x < x1 && z > z0 && z < z1);
  const push = (p: TreePlacement) => { if (!excluded(p.x, p.z)) placements.push(p); };

  const cluster = (spots: [number, number][], pool: TreeSpecies[], seedBase: number) => {
    spots.forEach(([x, z], i) => {
      push({
        x,
        z,
        species: rotate(i, pool),
        scale: 0.8 + rnd(seedBase + i * 4.4) * 0.6,
        rotation: rnd(seedBase + i * 9.1) * Math.PI * 2
      });
    });
  };

  // 1) North verge of Main Avenue — the shady mixed avenue in the walkthrough
  avenue(-166, -14, -33.4, 11.5, ['neem', 'peepal', 'gulmohar', 'neem'], 101);
  // 2) South side of Main Avenue, in front of the library / 1969 spine garden
  avenue(-84, -76, -15.0, 12.5, ['ficus_topiary', 'neem'], 211, 0.7);
  avenue(-62, 18, -15.0, 12.5, ['ficus_topiary', 'neem', 'ficus_topiary', 'gulmohar'], 218, 0.7);
  // 3) East half of the avenue, in front of A. Lalitha hostel
  avenue(98, 148, -16.2, 13.0, ['ashoka', 'neem', 'gulmohar', 'peepal'], 307, 0.6);
  // 4) Sports ground perimeter (west + north edges)
  avenueZ(-108, -42, -168.5, 12.0, ['peepal', 'neem', 'peepal'], 401);
  avenue(-156, -12, -114.4, 13.0, ['peepal', 'neem', 'gulmohar'], 503);
  // 5) Demolished boys'-hostel compound / Mother Dairy lawn (loose natural cluster)
  cluster(
    [
      [-118, 30], [-104, 26], [-90, 35], [-74, 28], [-112, 48],
      [-95, 52], [-100, 76], [-88, 76], [-60, 44], [-62, 28], [-62, 52]
    ],
    ['gulmohar', 'neem', 'peepal', 'palm'],
    607
  );
  // 6) Canteen terrace edge. The three trees that used to sit at (-146, 27.5),
  // (-134, 28.5) and (-146, -12.5) stood directly on B12's frontage and, with
  // (-146, -12.5), inside the new entrance forecourt. Removed. The remaining three are
  // 44 m east of the block, out on the open ground.
  cluster([[-87, 12], [-87, -6], [-87, 3]], ['palm', 'neem', 'gulmohar'], 709);
  // 7) East courtyard + staff quarters belt
  cluster(
    [
      [70, 34], [78, 46], [66, 60], [80, 30], [88, -52], [112, -56], [136, -48],
      [57.5, -74], [95, -74], [130, -74], [156, 40], [156, 80], [70, 96], [100, 100]
    ],
    ['neem', 'gulmohar', 'peepal', 'ashoka', 'neem'],
    811
  );
  // 8) Columnar ashoka lining the internal service lanes
  avenueZ(-78, -30, 69.6, 10.5, ['ashoka', 'ashoka', 'neem'], 907);
  avenueZ(24, 100, 41.6, 11.0, ['ashoka', 'neem', 'ashoka'], 1009);
  // 9) Girls' hostel approach road — clipped topiary, the formal hostel look
  avenue(98, 152, 60.6, 9.5, ['ficus_topiary', 'neem', 'ficus_topiary'], 1103, 0.5);
  // 10) South boundary verge (outside the south exit road, Z = 112.4)
  avenue(-152, 142, 113.6, 24.0, ['peepal', 'neem', 'gulmohar', 'peepal'], 1207, 0.9);
  // 11) Library front garden symmetry
  cluster(
    [[-80, -14.6], [-46, -14.6], [-38, -14.6], [-30, -14.6]],
    ['ficus_topiary'],
    1301
  );
  cluster([[-82, -13.4], [-56, -13.4], [-49, -13.4], [-42, -13.4]], ['palm', 'gulmohar', 'palm', 'neem'], 1409);


  // A tree may not crowd a carriageway. The audit below only REPORTS breaches; this
  // filter is what actually keeps them out of the scene, with a 1.5 m margin so no
  // trunk or low canopy overhangs the tarmac (which is what read as "a tree standing
  // on the main road" from the air).
  // No tree may stand against Shri Krishna Bhawan either. The block's long faces are at
  // x = -129 and x = -149 and its stair now projects east of x = -129; the loose cluster
  // and the sports-ground avenue both used to put trunks within 3 m of those faces, which
  // is the "trees right against the facade" that has been flagged repeatedly. Cleared to
  // 8 m all round, with the footprint itself (x -149..-129, z -3..35) the hard case.
  // ...but the 8 m margin, not a 50 m exclusion. The old box (x -160..-104, z -16..52)
  // sterilised the whole precinct beside the block, which is exactly why that side of the
  // map was empty and why the east garden could not be planted.
  // B12's clearance moved south with the block: z -11..27 plus 9 m either end.
  const clearOfB12 = (x: number, z: number) =>
    !(x > -157 && x < -121 && z > -19 && z < 35);

  // EAST GARDEN grove — the raised lawn behind the low retaining wall on the east flank
  // (360 walk, t=38-54 s). Mature trees at irregular spacing, a couple of them close
  // together, a couple standing alone. Deliberately NOT an avenue: the footage shows a
  // loose grove, and even spacing is what made the first attempt read as a plantation.
  // EAST GARDEN grove — the raised bed behind the low brick wall you sit on (image-2).
  // The bed is 21 m deep and 22 m long, with the paving running straight up to its wall.
  // Trees at irregular spacing, a couple close together, a couple alone — deliberately
  // not an avenue, because even spacing is what made the first attempt read as a
  // plantation.
  const grove: Array<[number, number, TreeSpecies, number]> = [
    // inside the bed: x -122.6..-101.6, z 12..35 (the bed moved forward 14 m)
    [-119.5, 14.5, 'peepal', 1.5],
    [-113.0, 13.5, 'neem', 1.2],
    [-106.5, 15.8, 'gulmohar', 1.1],
    [-118.0, 20, 'neem', 1.3],
    [-110.5, 19, 'peepal', 1.55],
    [-104.0, 21.5, 'neem', 1.15],
    [-120.0, 25.5, 'gulmohar', 1.25],
    [-113.5, 24.5, 'neem', 1.4],
    [-107.0, 27.5, 'peepal', 1.2],
    [-118.5, 30, 'neem', 1.35],
    [-111.0, 31.5, 'gulmohar', 1.2],
    [-104.5, 32, 'neem', 1.1]
  ];
  for (const [x, z, species, scale] of grove) {
    push({
      x: x + (rnd(x * 3.1 + z) - 0.5) * 1.6,
      z: z + (rnd(x * 5.7 + z * 2.3) - 0.5) * 1.8,
      species,
      scale,
      rotation: rnd(x * 7.3 + z * 3.9) * Math.PI * 2
    });
  }

  /* 11b) THE WALL ROW.
   *
   * The footage of the west edge shows mature trees standing right at the foot of the
   * boundary wall, inside it, canopy overhanging the road. With the wall moved out to
   * WEST.wallX that row now has 30 m of forecourt to stand in, which is what the user's
   * screenshot was asking for — the gap between the wall and the buildings, filled the way
   * the real one is. Deliberately irregular in spacing and scale.
   */
  for (let z = -112; z <= 106; z += 11) {
    const jx = (rnd(z * 1.7) - 0.5) * 2.4;
    const jz = (rnd(z * 2.3) - 0.5) * 3.0;
    const species: TreeSpecies =
      rnd(z * 3.1) > 0.72 ? 'gulmohar' : rnd(z * 5.9) > 0.45 ? 'neem' : 'peepal';
    push({
      x: WEST.wallX + 3.4 + jx,
      z: z + jz,
      species,
      scale: 1.0 + rnd(z * 7.1) * 0.65,
      rotation: rnd(z * 9.3) * Math.PI * 2
    });
  }
  // A second, thinner line 8 m further in, so the row reads as a belt rather than a fence.
  for (let z = -104; z <= 100; z += 17) {
    if (rnd(z * 4.9) > 0.72) continue;
    push({
      x: WEST.wallX + 11.5 + (rnd(z * 6.3) - 0.5) * 4,
      z: z + (rnd(z * 8.1) - 0.5) * 5,
      species: rnd(z * 2.7) > 0.5 ? 'peepal' : 'neem',
      scale: 0.95 + rnd(z * 3.3) * 0.5,
      rotation: rnd(z * 4.1) * Math.PI * 2
    });
  }

  /* 12) THE DENSE PASS.
   *
   * Everything above is authored: an avenue here, a grove there, a garden bed. Together it
   * came to 96 trees on a campus that the footage shows as a mature shaded campus with
   * canopies over every path, and from the air that read as bare ground. This pass fills in
   * the general canopy the way it actually occurs -- by rejection sampling over the whole
   * campus envelope, with a minimum separation, a bias toward the lawns and away from the
   * paved precincts, and mixed species so no area becomes a monoculture.
   *
   * It respects exactly the same filters as everything else (road corridors, building
   * footprints, the B12 clearance) plus two additions of its own: no tree inside the sports
   * ground or the courts, and a hard minimum distance from every tree already placed, so
   * the canopy reads as a stand rather than as overlapping cards.
   */
  const KEEPOUT_GROUND: [number, number, number, number][] = [
    [-160, -114, -4, -34],   // sports ground + running track
    [-118, -104, -4, -96],   // basketball / volleyball courts
    [-30, -34, 20, 4],       // Lal Chowk paved courtyard
    // The mechanical/civil court. Its trees are placed deliberately by
    // buildings/MechCivilCourt — thin trunks, two rows, wide spacing — so the general
    // canopy pass must not drop peepals into the middle of it.
    [-50.5, 63, -19, 103.5],
    // The college road moved 16.5 m west with the boundary wall, so its corridor and verges
    // are re-cut; the strip east of it is now forecourt lawn and planting land.
    [WEST.roadWestX - 4, -30, WEST.roadEastX + 2.5, 92]
  ];
  const taken: Array<[number, number]> = placements.map((p) => [p.x, p.z]);
  const MIN_SEP = 7.0;
  const farEnough = (x: number, z: number): boolean => {
    for (const [tx, tz] of taken) {
      const dx = x - tx;
      const dz = z - tz;
      if (dx * dx + dz * dz < MIN_SEP * MIN_SEP) return false;
    }
    return true;
  };
  const speciesMix: TreeSpecies[] = ['peepal', 'neem', 'neem', 'peepal', 'gulmohar', 'ashoka'];
  let added = 0;
  for (let i = 0; i < 2600 && added < 430; i++) {
    const x = WEST.wallX + 3 + rnd(i * 2.71 + 11.3) * 360;
    const z = -130 + rnd(i * 3.97 + 23.9) * 258;
    // Keep a little distance off paved edges so trunks do not clip kerbs or walls.
    if (insideRoad(x, z, 2.2)) continue;
    if (!clearOfBuildings(x, z, 3.0)) continue;
    if (!clearOfB12(x, z)) continue;
    if (KEEPOUT_GROUND.some(([x0, z0, x1, z1]) => x > x0 && x < x1 && z > z0 && z < z1)) continue;
    if (!farEnough(x, z)) continue;
    taken.push([x, z]);
    push({
      x,
      z,
      species: speciesMix[Math.floor(rnd(i * 5.3 + 7.1) * speciesMix.length) % speciesMix.length],
      scale: 0.85 + rnd(i * 8.9 + 3.3) * 0.6,
      rotation: rnd(i * 13.7 + 5.9) * Math.PI * 2
    });
    added++;
  }

  // The hand-placed NEVER_PLANT boxes are enforced here as well, because two of the rows
  // above are pinned coordinates rather than sampled ones.
  return placements.filter(
    (p) => !excluded(p.x, p.z) && !insideRoad(p.x, p.z, 1.5) && clearOfB12(p.x, p.z)
      && clearOfBuildings(p.x, p.z, 2.0)
  );
}

/**
 * Keep trunks out of every solid block, with a margin. The B13 bank block landed on ground
 * that already had a grove on it and a tree came straight through the facade; this is the
 * general fix, not a one-off nudge. Compiled footprints, not a hand-kept list.
 */
function clearOfBuildings(x: number, z: number, margin: number): boolean {
  for (const b of VERIFIED_BUILDINGS_2026) {
    if (b.floors <= 0 || b.style === 'open_ground') continue;
    const [x0, z0, x1, z1] = b.rect;
    if (x > x0 - margin && x < x1 + margin && z > z0 - margin && z < z1 + margin) return false;
  }
  return true;
}

/** True if (x,z) lies within `margin` metres of any carriageway in the road table. */
export function insideRoad(x: number, z: number, margin = 0): boolean {
  for (const [x0, z0, x1, z1] of ROAD_CORRIDORS) {
    if (x > x0 - margin && x < x1 + margin && z > z0 - margin && z < z1 + margin) return true;
  }
  return false;
}

/** Reports every tree that stands inside a building, a carriageway or a paved apron. */
export function auditPlanting(placements: TreePlacement[] = buildCampusPlanting()): PlantingAudit {
  const blockers: string[] = [];
  for (const p of placements) {
    for (const b of VERIFIED_BUILDINGS_2026) {
      // open grounds / courtyards are plantable, solid blocks are not
      if (b.floors <= 0 || b.style === 'open_ground') continue;
      const [x0, z0, x1, z1] = b.rect;
      // B21 (the invented Civil block) is deleted: no courtyard to keep clear any more."��
      if (p.x > x0 - 0.4 && p.x < x1 + 0.4 && p.z > z0 - 0.4 && p.z < z1 + 0.4) {
        blockers.push(`${p.species} @ (${p.x.toFixed(1)}, ${p.z.toFixed(1)}) inside ${b.id}`);
      }
    }
    for (const [x0, z0, x1, z1, label] of [...ROAD_CORRIDORS, ...APRON_CORRIDORS]) {
      if (p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1) {
        blockers.push(`${p.species} @ (${p.x.toFixed(1)}, ${p.z.toFixed(1)}) on ${label}`);
      }
    }
  }
  const species = Array.from(new Set(placements.map((p) => p.species)));
  return { total: placements.length, species, blockers };
}
