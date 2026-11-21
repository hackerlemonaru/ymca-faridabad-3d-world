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
    | 'glazed_tile_hall'
    /** Vishwakarma Bhawan: whitewashed plaster, khaki window surrounds, algae-stained
     *  plinth with a red coping. Built by its own module, listed here for the survey. */
    | 'community_college'
    /** Reserved, nothing built: the ground a wider bank block will occupy west of the
     *  compound. Recorded so it is not re-paved or planted. */
    | 'reserved';
}

export interface GateSpec2026 {
  id: string;
  name: string;
  pos: [number, number];
}

/**
 * THE WEST BLOCK: ONE SOURCE OF TRUTH.
 *
 * Everything west of centre — the boundary wall, the college road, the forecourt inside
 * the gate and the highway outside it — has to agree on the same few numbers, and they had
 * been repeated as literals in four files. They are named here instead, and every builder
 * imports them.
 *
 * WHY THE NUMBERS CHANGED (2026-11-21)
 * The user measured this against the 360 footage and found the whole west side too tight:
 *  1. the gap between the boundary wall and Vishwakarma Bhawan is wider in reality than in
 *     the model, and there is a row of trees in it;
 *  2. a bank block has to be built there (their earlier scope decision, and it is a real
 *     building in the footage) and it does not fit — so the road and the wall move further
 *     west to make room, and the building itself is NOT placed yet;
 *  3. the distance between Shri Krishna Bhawan and Vishwakarma Bhawan is larger in reality.
 * All three are the same fix, because both buildings' west faces are already at x = -150 and
 * moving the wall/road is what changes both gaps.
 */
export const WEST = {
  /** Inside face of the west boundary wall. Was -173. */
  wallX: -191,
  /** College road (the "right-hand west road") west and east edges. Was -186.5 .. -172.5. */
  roadWestX: -189.5,
  roadEastX: -178.6,
  /** NH-44 carriageway centre. Was -196. */
  highwayX: -215,
  /** Metro viaduct centreline. Was -205. */
  metroX: -228,
  /** Trees + lawn run from the wall to this x, i.e. the campus forecourt inside the wall. */
  forecourtToX: -173
} as const;

export const VERIFIED_GATES: GateSpec2026[] = [
  { id: 'G1', name: 'YMCA MOB Golden Jubilee Main Gate (NH-44)', pos: [-191, -24] },
  { id: 'G2', name: 'Gate No. 2 — SW Exit Gate & Kirloskar Genset', pos: [-191, 86] },
  { id: 'G3', name: 'Gate No. 3 — North-East Sector-6 Exit Gate', pos: [164, -120] },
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
    /* MOVED 8 m SOUTH (z -3..35 -> -11..27), 2026-11-21; geometry otherwise untouched.
     *
     * The footprint was not wrong, the gap was: the user marked the distance between Shri
     * Krishna Bhawan and Vishwakarma Bhawan on a screenshot and it is wider on site than in
     * the model. Vishwakarma cannot move — its entrance faces the Gate-2 road, which is
     * where the footage puts it — and this block's own long north face is a plain soil
     * field, so this is the end that can take the extra 7 m. Its south forecourt, which is
     * the entrance plaza and the busiest side of it, gets 8 m deeper into the bargain. */
    rect: [-150, -11, -130, 27],
    // SIX storeys, not five — counted off the 360 walk (ground + 5 balcony levels).
    // Video-verified, see reports/VIDEO_ANALYSIS_LOG.md entry 3.
    floors: 6,
    heightM: 21.9,
    style: 'cafeteria_modern'
  },
  {
    id: 'B24',
    shortLabel: 'Vishwakarma Bhawan',
    /* Vishwakarma Bhawan was built but never surveyed: the registry had it, `campus2026`
     * did not, which is why roads, planting keep-outs and the minimap all ignored it.
     * Added here so the one table everything reads agrees with the building on screen. */
    name: 'Vishwakarma Bhawan — Community College of Skill Development (B.Voc / D.Voc)',
    rect: [-150, 57, -118, 72],
    floors: 4,
    heightM: 14.8,
    style: 'community_college'
  },
  /* B13 — the "IOB bank block" — is REMOVED FROM THE SURVEY.
   *
   * It described a 32 x 15 m, four-storey block at x -150..-118, z 40..55. No such building
   * exists: the user identified it by screenshot as an invented object standing in what
   * should be open compound between Shri Krishna Bhawan and Vishwakarma Bhawan. The IOB
   * branch is a ground-floor tenancy inside an academic block, so there is nothing to
   * survey here. The id is retired rather than renumbered so older reports still line up.
   *
   * B15 — Vishwakarma Bhawan — has the same problem in reverse: this table's row named
   * "Vishwakarma Bhawan" actually describes the CCSD workshop block at x -122..-88,
   * z 88..101, while the real block is built by buildings/VishwakarmaBhawan.ts at
   * x -150..-118, z 57..72. Rather than silently rewriting a survey row (which is how the
   * geometry and the table drifted apart in the first place), every block now registers its
   * own footprint at build time — see world/BlockRegistry.ts — and the tools label from
   * that. Fixing the survey nomenclature is a separate job.
   */
  /* B14 — the Training & Placement cell at x -150..-131, z 91..102 is REMOVED FROM THE
   * SURVEY. The user identified it by screenshot as an invented building in the compound
   * behind Shri Krishna Bhawan; the footage shows open ground there.
   */
  /* B15 as surveyed — a 34 x 13 m "Vishwakarma Bhawan CCSD" block at x -122..-88,
   * z 88..101 — is REMOVED FROM THE SURVEY for the same reason: it is an invented block in
   * that compound. (Note the naming: the real Vishwakarma Bhawan is built by
   * buildings/VishwakarmaBhawan.ts at x -150..-118, z 57..72 and never had a row here.)
   */
  {
    id: 'B16',
    shortLabel: 'Shakuntalam Multipurpose Hall',
    name: 'Shakuntalam Auditorium & Indoor Badminton Courts',
    /* SHORTENED FROM 42 m TO 19 m (z 22..64 -> 22..41), 2026-11-21.
     *
     * The user measured the court between this hall and the mechanical block on a
     * screenshot and asked for it much wider: "the space between the shakuntalam and
     * mechanical building is less, see from video, and increase it a lot more, currently
     * it's very less". The mechanical block cannot move north (it would eat its own
     * forecourt), so Shakuntalam gives the ground. Its internal courts are relaid to suit;
     * the south face now turns to the court, which is what the footage shows from the
     * mechanical side — a lawn and a planted edge, not the end of an auditorium.
     * Width is unchanged, so the hall is still the 32 m box the walkthrough shows. */
    rect: [-50, 22, -18, 41],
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
    shortLabel: 'Mechanical + Civil Engg. (4F)',
    /* REBUILT 2026-11-21: ONE building, one footprint — Mechanical on the ground, first,
     * second and third floors, Civil on the fourth. The old 3-storey box and its curved
     * entrance canopy are deleted (old row was floors 3, height 12.0).
     *
     * SET BACK 5 m ON 2026-11-22. Its front face was at z 79, which left a 15 m gap to
     * Shakuntalam — an alley, not the court the footage shows. The depth is unchanged, so
     * the whole block now runs z 84..102: the court is 41 m deep and the back face pushes
     * 5 m into what used to be its own rear compound. */
    name: 'Department of Mechanical Engineering & Department of Civil Engineering',
    rect: [-68, 84, -20, 102],
    floors: 4,
    heightM: 15.9,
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
  /* B21 — the "Civil & Environmental Engineering Labs" block — is REMOVED FROM THE SURVEY.
   *
   * Civil is not a separate building: it is the fourth floor of the mechanical block (B19).
   * The L-shaped 3-storey brick block at x 44..84 was a holding built to house it, and the
   * user's instruction was explicit — no Civil holding outside the mechanical building. The
   * stores/media annexe beside it is a real building and keeps its own row (B25). */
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
