/**
 * Ground surface zones.
 *
 * The campus is NOT one flat lawn. Every surface is an explicit rectangle so that
 * nothing "random" appears and so the audit tool can prove no paved zone lands on a
 * carriageway. Colours were measured from the user's reference stills (see README §8).
 *
 * [minX, minZ, maxX, maxZ]
 */
export type ZoneRect = [number, number, number, number];

export type ZoneKind = 'earth' | 'paver' | 'concrete' | 'lawn';

export interface GroundZone {
  kind: ZoneKind;
  rect: ZoneRect;
  label: string;
}

export const GROUND_ZONES: GroundZone[] = [
  // ---- Compacted earth compounds (undeveloped ground, measured rgb(135,106,83))
  { kind: 'earth', rect: [-122, 22, -90, 62], label: 'old boys hostel compound' },
  { kind: 'earth', rect: [-124, -6, -96, 20], label: 'ground behind cafeteria' },
  { kind: 'earth', rect: [-58, 80, -16, 100], label: 'behind Mechanical' },
  // The court between Shakuntalam and the mechanical block is paved by
  // buildings/MechCivilCourt (its own brick-on-edge paving, not this zone map), so only
  // the ground it does NOT cover is zoned here.
  { kind: 'lawn', rect: [-58, 41.5, -20, 46], label: 'court edge lawn' },
  { kind: 'earth', rect: [34, 66, 92, 98], label: 'east of workshops' },
  { kind: 'earth', rect: [-96, 60, -60, 76], label: 'north-west compound' },
  /* The compound behind Shri Krishna Bhawan.
   *
   * With the three invented blocks deleted this is the ground the user described: open
   * compound, dusty earth between patches of grass, trees along the boundary, no road. It
   * was previously unzoned, which meant it fell through to the campus lawn plane and read
   * as mown grass everywhere; compacted earth with dust is what the footage shows. */
  { kind: 'earth', rect: [-150, 36, -86, 104], label: 'Shri Krishna / Vishwakarma compound' },
  { kind: 'earth', rect: [152, -60, 172, 40], label: 'eastern boundary strip' },
  // Girls' hostel compound is bare compacted earth, as in the walkthrough: it is a
  // separate walled enclosure, not lawn. The lane and hostels are drawn on top.
  { kind: 'earth', rect: [94.4, -17.1, 157.6, 99.1], label: "girls' hostel compound" },

  // ---- Terracotta block paving (pedestrian frontages, measured rgb(136,103,92))
  { kind: 'paver', rect: [-86, -18.4, -24, -11.2], label: 'library + CSE frontage' },
  { kind: 'paver', rect: [-24, -18.4, 21, -12.2], label: 'Electrical / ECE frontage' },
  { kind: 'paver', rect: [21, -18.4, 66, -12.2], label: 'LBS Admin / Vivekanand frontage' },
  { kind: 'paver', rect: [96, -18.4, 150, -14.2], label: 'A. Lalitha frontage' },
  { kind: 'paver', rect: [96, 24, 152, 30], label: "girls' hostel internal footpath" },
  // Shakuntalam gave 23 m of its length to the court, so its forecourt follows the new
  // footprint (campus2026 B16, z 22..41).
  { kind: 'paver', rect: [-52, 22, -18, 41], label: 'Shakuntalam forecourt' },
  { kind: 'paver', rect: [-14, 76, 30, 99], label: 'C.V. Raman forecourt' },

  // ---- Grey concrete (vehicle aprons, measured rgb(142,139,138))
  // Gate 1's plaza follows the gate, which moved 18 m west with the boundary wall.
  { kind: 'concrete', rect: [-204, -34, -178, -14], label: 'Gate 1 entrance plaza' },
  { kind: 'concrete', rect: [-152, -6, -128, 24], label: 'cafeteria forecourt' },
  // Aprons round the real buildings in this corner: the IOB block (z 40..55), Vishwakarma
  // Bhawan (z 57..72), the T&P cell (z 91..102) and the CCSD workshop block (z 88..101).
  // The band between Vishwakarma and the T&P block used to be paved as well, which turned
  // the whole compound into one grey apron; it is the open ground in the footage, so only
  // the strips the buildings actually need are paved now.
  /* The compound behind Shri Krishna Bhawan.
   *
   * Three aprons used to pave it: one for the (deleted) bank block, one for the (deleted)
   * T&P / CCSD blocks and one between them. With those buildings gone the user's report is
   * that this ground is open compound, so it stays as the lawn/earth ground plane rather
   * than being repaved. Only the strip Vishwakarma Bhawan's own forecourt needs is kept. */
  { kind: 'paver', rect: [-150, 55, -118, 57], label: 'Vishwakarma south margin' },
  { kind: 'paver', rect: [-150, 72, -118, 74.5], label: 'Vishwakarma north margin' },
  { kind: 'concrete', rect: [34, -20, 92, 20], label: 'east courtyard apron' },
  { kind: 'concrete', rect: [-72, 76, 34, 82], label: 'Mechanical forecourt' },

  /* ---- The widened west forecourt.
   *
   * The wall is now at WEST.wallX = -191 and the college road at -189.5..-178.6, which turns
   * the strip between the road and the west faces of Shri Krishna Bhawan and Vishwakarma
   * Bhawan (both at x = -150) into 28 m instead of 23 m, and strips 5 m off the west edge.
   * The footage of this edge is grass with a row of mature trees at the wall foot, so it is
   * zoned lawn, not paving — the trees themselves go in through campusPlanting.
   *
   * The band from z 38 to 104 is left ALONE: it is the compacted-earth compound above. This
   * is also where a bank block will eventually go (user's scope decision: reserve the space,
   * build nothing yet), so nothing here should look finished. */
  { kind: 'lawn', rect: [-178.6, -120, -173, 114.5], label: 'west verge inside the road' },
  // The strip west of Shri Krishna Bhawan is compacted dust with a rank of trees in it
  // (the user's img-2), not mown grass; the strip west of Vishwakarma is grass at the wall
  // foot and round the plinth (the 360 frames), so the two are zoned differently.
  { kind: 'earth', rect: [-173, -124, -150, 34], label: 'west forecourt north of the compound' },
  { kind: 'lawn', rect: [-173, 34, -150, 104], label: 'west forecourt lawn by Vishwakarma' },
  // 2 m verge between the wall and the road, so the wall foot is grass not tarmac.
  { kind: 'lawn', rect: [-191, -120, -189.5, 114.5], label: 'west wall verge' }
];
