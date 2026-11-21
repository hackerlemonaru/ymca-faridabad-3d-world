export interface BuildingFootprint2026 {
  id: string;
  shortLabel: string;
  name: string;
  rect: [number, number, number, number]; // [minX, minZ, maxX, maxZ]
  floors: number;
  heightM: number;
  style:
    | 'ymca_1969_brick'
    | 'white_frame_red_brick'
    | 'cv_raman_modern'
    | 'lalitha_hostel'
    | 'cream_chajja_academic'
    | 'cafeteria_modern'
    | 'shakuntalam_hall'
    | 'sawtooth_workshop'
    | 'open_ground'
    /** Ivory/cream plaster + maroon window surrounds and balcony bands. The dominant
     *  language of the older campus blocks: library, civil, CS, CV Raman. Measured from
     *  the 2026 footage, where almost nothing is actually white. */
    | 'ivory_maroon_academic'
    /** Shakuntalam: pale sage-grey glazed tile upper storey, beige stone base, full-height
     *  glazed corner bays. */
    | 'glazed_tile_hall';
}

export interface GateSpec2026 {
  id: string;
  name: string;
  pos: [number, number];
}

export const VERIFIED_GATES: GateSpec2026[] = [
  { id: 'G1', name: 'YMCA MOB Golden Jubilee Main Gate (NH-44)', pos: [-173, -24] },
  { id: 'G2', name: 'Gate No. 2 — SW Exit Gate & Kirloskar Genset', pos: [-170, 86] },
  { id: 'G3', name: 'Gate No. 3 — North-East Sector-6 Exit Gate', pos: [164, -122] },
  { id: 'G4', name: 'Girls Hostel Compound Security Gate', pos: [92, 56] }
];

/**
 * Re-scanned & Photo-Vetted 2026 Campus Layout (Zoom-19 Satellite + Official Map Board + syefDq8-mqE Walkthrough)
 * Every perimeter & internal road has clear right-of-way:
 *  - Main Avenue: Z = -24 (X = -175 -> +164)
 *  - Right-Side West Exit Road: X = -161 (Z = -24 -> +104), directly linking Gate 1 -> Gate 2 Exit!
 *  - Gate 2 Bank/Exit Spur: Z = +90 (X = -172 -> -15)
 *  - South Perimeter Exit Road: Z = +104 (X = -161 -> +164), linking SE -> C.V. Raman -> Mech -> CCSD -> T&P -> Gate 2!
 *  - East Perimeter Road: X = +164 (Z = -124 -> +104), linking South Road -> Girls Hostels -> NE Exit Gate G3!
 */
export const VERIFIED_BUILDINGS_2026: BuildingFootprint2026[] = [
  {
    id: 'B01',
    shortLabel: 'University Sports Ground',
    name: 'University Sports Ground (Football & Cricket Field)',
    rect: [-156, -110, -10, -38],
    floors: 0,
    heightM: 0.1,
    style: 'open_ground'
  },
  {
    id: 'B02',
    shortLabel: 'Basketball Court',
    name: 'Outdoor Basketball Court',
    rect: [-22, -70, -3, -40],
    floors: 0,
    heightM: 0.1,
    style: 'open_ground'
  },
  {
    id: 'B03',
    shortLabel: 'Sports Amphitheatre & Room',
    name: 'Red-Brick Tiered Sports Stand & Sports Room',
    rect: [2, -68, 15, -48],
    floors: 2,
    heightM: 6.5,
    style: 'ymca_1969_brick'
  },
  {
    id: 'B04',
    shortLabel: 'Lal Chowk Courtyard',
    name: 'Lal Chowk Concrete-Grid Student Courtyard',
    rect: [2, -48, 21, -30],
    floors: 0,
    heightM: 0.12,
    style: 'open_ground'
  },
  {
    id: 'B05',
    shortLabel: 'Dispensary & VC Residence',
    name: 'University Health Centre (Dispensary) & VC Lodge',
    rect: [21, -102, 42, -78],
    floors: 2,
    heightM: 7.8,
    style: 'ymca_1969_brick'
  },
  {
    id: 'B06',
    shortLabel: 'North IT & MCA Block',
    name: 'North 1969 Red-Brick Science & MCA Wing',
    rect: [21, -66, 56, -34],
    floors: 3,
    heightM: 11.8,
    style: 'ivory_maroon_academic'
  },
  {
    id: 'B07',
    shortLabel: 'Staff Quarters H-Block A',
    name: 'Faculty & Staff Residential Quarters (Block A)',
    rect: [66, -114, 108, -86],
    floors: 5,
    heightM: 17.2,
    style: 'lalitha_hostel'
  },
  {
    id: 'B08',
    shortLabel: 'Staff Quarters H-Block B',
    name: 'Faculty & Staff Residential Quarters (Block B)',
    rect: [116, -114, 154, -86],
    floors: 5,
    heightM: 17.2,
    style: 'lalitha_hostel'
  },
  {
    id: 'B09',
    shortLabel: 'Central Library & CSE Dept',
    name: 'Pt. Deen Dayal Upadhyay Central Library & Dept. of Computer Engg.',
    rect: [-84, -12, -24, 14],
    floors: 3,
    heightM: 12.2,
    style: 'ivory_maroon_academic'
  },
  {
    id: 'B10',
    shortLabel: 'Electrical & Electronics Block',
    name: 'Dept. of Electrical Engg. & Dept. of Electronics Engg.',
    rect: [-24, -14, 21, 8],
    floors: 3,
    heightM: 12.2,
    style: 'ymca_1969_brick'
  },
  {
    id: 'B11',
    shortLabel: 'LBS Admin & Vivekanand Aud.',
    name: 'Lal Bahadur Shastri Admin Block, Overpass Bridge & Vivekanand Auditorium',
    rect: [21, -12, 66, 14],
    floors: 3,
    heightM: 12.4,
    style: 'ymca_1969_brick'
  },
  {
    id: 'B12',
    shortLabel: 'Shri Krishna Cafeteria',
    name: 'Shri Krishna Bhawan — New AC Cafeteria & Hostel Wing',
    rect: [-150, -10, -130, 24],
    // SIX storeys, not five — counted off the 360 walk (ground + 5 balcony levels).
    // Video-verified, see reports/VIDEO_ANALYSIS_LOG.md entry 3.
    floors: 6,
    heightM: 21.9,
    style: 'cafeteria_modern'
  },
  {
    id: 'B13',
    shortLabel: 'IOB Bank, ATM & Academic Branch',
    // The bank is the GROUND FLOOR ONLY of a 4-storey academic block. Long axis east-west.
    // Moved from (-150,66,-118,81), which overlapped Vishwakarma Bhawan by 6 m in z, to this
    // clear site on the apron south of Vishwakarma; the T&P block, the CCSD block and the
    // Gate-2 driveway fill all the ground north of Vishwakarma.
    name: 'Indian Overseas Bank (IOB) Branch & 24x7 ATM — ground floor of a 4-storey academic block',
    rect: [-150, 40, -118, 55],
    floors: 4,
    heightM: 14.8,
    style: 'cream_chajja_academic'
  },
  {
    id: 'B14',
    shortLabel: 'Training & Placement Cell',
    name: 'Employment, Training & Placement Cell (T&P)',
    rect: [-150, 91, -131, 102],
    floors: 4,
    heightM: 14.5,
    style: 'cream_chajja_academic'
  },
  {
    id: 'B15',
    shortLabel: 'Vishwakarma CCSD (B.Voc)',
    name: 'Vishwakarma Bhawan — Community College of Skill Development (CCSD)',
    rect: [-122, 88, -88, 101],
    floors: 3,
    heightM: 11.6,
    style: 'cream_chajja_academic'
  },
  {
    id: 'B16',
    shortLabel: 'Shakuntalam Multipurpose Hall',
    name: 'Shakuntalam Auditorium & Indoor Badminton Courts',
    rect: [-50, 22, -18, 64],
    floors: 2,
    heightM: 12.5,
    style: 'glazed_tile_hall'
  },
  {
    id: 'B17',
    shortLabel: 'Management Studies & RE CoE',
    name: 'Dept. of Management Studies (MBA) & Royal Enfield Training Centre',
    rect: [-84, 58, -58, 73],
    floors: 2,
    heightM: 8.4,
    style: 'ymca_1969_brick'
  },
  {
    id: 'B18',
    shortLabel: 'Central Workshop (Indo-German)',
    name: 'Indo-German Central Machine, Fitting & Welding Workshops',
    rect: [-15, 22, 30, 64],
    floors: 1,
    heightM: 7.8,
    style: 'sawtooth_workshop'
  },
  {
    id: 'B19',
    shortLabel: 'Dept. of Mechanical Engg.',
    name: 'Department of Mechanical Engineering',
    rect: [-68, 79, -20, 97],
    floors: 3,
    heightM: 12.0,
    style: 'white_frame_red_brick'
  },
  {
    id: 'B20',
    shortLabel: 'C. V. Raman Science Block (8F)',
    name: 'C. V. Raman Block (Sciences, Elevators & Maharishi Narad Media Studio)',
    rect: [-14, 75, 30, 97],
    floors: 8,
    heightM: 28.8,
    style: 'ivory_maroon_academic'
  },
  {
    id: 'B21',
    shortLabel: 'Civil & Environmental Labs',
    name: 'Civil Engineering, Stores & Multimedia Labs Courtyard',
    rect: [44, 24, 84, 88],
    floors: 3,
    heightM: 11.4,
    style: 'ivory_maroon_academic'
  },
  {
    id: 'B22',
    shortLabel: 'A. Lalitha Girls Hostel (6F)',
    name: 'A. Lalitha Bhawan — 6-Story Girls Hostel Courtyard Block',
    rect: [96, -14, 150, 22],
    floors: 6,
    heightM: 21.6,
    style: 'lalitha_hostel'
  },
  {
    id: 'B23',
    shortLabel: 'Girls Hostel (Kasturba/Sarojini)',
    name: 'Girls Hostel Complex (Kasturba, Sarojini & Mother Teresa Halls)',
    rect: [96, 62, 152, 97],
    floors: 4,
    heightM: 14.6,
    style: 'lalitha_hostel'
  },
];
