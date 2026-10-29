import { TreePlacement, TreeSpecies } from './VegetationLibrary';
import { VERIFIED_BUILDINGS_2026 } from '../config/campus2026';

/** [minX, minZ, maxX, maxZ] corridors a tree must never stand in. */
const ROAD_CORRIDORS: [number, number, number, number, string][] = [
  [-182, -28.1, 166, -19.9, 'Main Avenue'],
  [-165.5, -20, -158, 110.5, 'West Exit Road'],
  [-176, 81.6, -84, 87.4, 'Gate 2 Driveway'],
  [-165.5, 103, 167.5, 110.5, 'South Perimeter Road'],
  [160, -120, 167.5, 110.5, 'East Perimeter Road'],
  [86, -20, 92.5, 110.5, 'Hostel East Connector'],
  [86, 52.2, 160, 58.8, "Girls Hostel Court"],
  [60.5, -83, 66.5, -24, 'North Service Lane'],
  [60.5, -86, 160, -80, 'Quarters Service Road'],
  [-58, 16, -51, 78, 'Shakuntalam Road'],
  [33, 18, 39.5, 103, 'Central Spine']
];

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
      placements.push({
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
      placements.push({
        x: x + jx,
        z: z + jz,
        species: rotate(i, pool),
        scale: 0.82 + rnd(seedBase + i * 8.3) * 0.55,
        rotation: rnd(seedBase + i * 12.7) * Math.PI * 2
      });
    }
  };

  const cluster = (spots: [number, number][], pool: TreeSpecies[], seedBase: number) => {
    spots.forEach(([x, z], i) => {
      placements.push({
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
  // 6) Canteen terrace edge — palms + neem, matching the video's shaded court
  cluster(
    [[-146, 27.5], [-134, 28.5], [-117.5, 12], [-117.5, -6], [-146, -12.5], [-118, 3]],
    ['palm', 'neem', 'palm', 'gulmohar'],
    709
  );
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
  avenueZ(20, 100, 41.6, 11.0, ['ashoka', 'neem', 'ashoka'], 1009);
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


  return placements;
}

/** Reports every tree that stands inside a building, a carriageway or a paved apron. */
export function auditPlanting(placements: TreePlacement[] = buildCampusPlanting()): PlantingAudit {
  const blockers: string[] = [];
  for (const p of placements) {
    for (const b of VERIFIED_BUILDINGS_2026) {
      // open grounds / courtyards are plantable, solid blocks are not
      if (b.floors <= 0 || b.style === 'open_ground') continue;
      const [x0, z0, x1, z1] = b.rect;
      // B21 is a U-shaped lab block — its inner courtyard is open to the sky.
      if (b.id === 'B21' && p.x > 58.4 && p.x < 83.6 && p.z > 24.4 && p.z < 69.6) continue;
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
