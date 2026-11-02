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

export type ZoneKind = 'earth' | 'paver' | 'concrete';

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
  { kind: 'earth', rect: [34, 66, 92, 98], label: 'east of workshops' },
  { kind: 'earth', rect: [-96, 60, -60, 76], label: 'north-west compound' },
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
  { kind: 'paver', rect: [-52, 22, -18, 66], label: 'Shakuntalam forecourt' },
  { kind: 'paver', rect: [-14, 76, 30, 99], label: 'C.V. Raman forecourt' },

  // ---- Grey concrete (vehicle aprons, measured rgb(142,139,138))
  { kind: 'concrete', rect: [-186, -34, -160, -14], label: 'Gate 1 entrance plaza' },
  { kind: 'concrete', rect: [-152, -6, -128, 24], label: 'cafeteria forecourt' },
  // The CCSD apron, split so the ring in front of Vishwakarma Bhawan can be brick
  // pavers as in IMG_3078 (115 s shows brick-red paving up to the steps).
  { kind: 'concrete', rect: [-118, 62, -86, 100], label: 'bank / T&P apron' },
  { kind: 'concrete', rect: [-150, 81.4, -118, 100], label: 'CCSD north apron' },
  { kind: 'concrete', rect: [-150, 62, -118, 71.9], label: 'CCSD footprint' },
  { kind: 'paver', rect: [-150, 71.9, -118, 81.4], label: 'Vishwakarma forecourt' },
  { kind: 'concrete', rect: [34, -20, 92, 20], label: 'east courtyard apron' },
  { kind: 'concrete', rect: [-72, 76, 34, 82], label: 'Mechanical forecourt' }
];
