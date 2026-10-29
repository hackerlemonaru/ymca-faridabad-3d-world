// Optional chaining + fallback so this module can also be bundled and run under
// plain Node (the repo's audit tools do exactly that).
const env = ((import.meta as unknown as { env?: Record<string, string> }).env ?? {}) as Record<string, string>;
export const ASSET_BASE_URL: string = env.VITE_ASSET_BASE_URL || '';

export function assetUrl(relativePath: string): string {
  const clean = relativePath.replace(/^\/+/, '');
  if (ASSET_BASE_URL) {
    return `${ASSET_BASE_URL.replace(/\/+$/, '')}/${clean}`;
  }
  return `/${clean}`;
}

export interface LandmarkBookmark {
  id: string;
  name: string;
  zone: string;
  pos: [number, number, number];
  lookAt: [number, number, number];
}

export const CAMPUS_LANDMARKS: LandmarkBookmark[] = [
  {
    id: 'gate1_main',
    name: '1. Golden Jubilee Main Gate (G1) & Right Exit Road',
    zone: 'Sandstone 3-Portal Gate, Map Board & Right-Hand Exit Road to Gate 2',
    pos: [-184, 1.72, -24],
    lookAt: [-140, 2.2, -24]
  },
  {
    id: 'central_library_outside',
    name: '2. Pt. Deen Dayal Central Library (Blue Portal)',
    zone: '1969 Deep-Recessed Red-Brick Facade & Pink Checkered Ramp',
    pos: [-69, 1.72, -23],
    lookAt: [-69, 3.0, -10]
  },
  {
    id: 'central_library_inside',
    name: '3. Inside Central Library (Stacks & Blue Chairs)',
    zone: 'Bookstack Aisles, Blue Study Chairs & Issue Counter',
    pos: [-69, 2.0, -7],
    lookAt: [-69, 1.9, 6]
  },
  {
    id: 'lbs_bridge_admin',
    name: '4. LBS Admin Entrance & Overpass Bridge',
    zone: 'Flush Admin Portal, Royal-Blue University Banner & Tiranga',
    pos: [6, 1.72, -24],
    lookAt: [28, 5.2, -16]
  },
  {
    id: 'lal_chowk_amphitheatre',
    name: '5. Lal Chowk, Sports Stand & Sloped Brick Bridge',
    zone: 'Concrete-Grid Plaza, Basketball Court & Einstein Mural Ramp',
    pos: [10, 1.72, -35],
    lookAt: [12, 3.2, -52]
  },
  {
    id: 'iob_bank_exterior',
    name: '6. Indian Overseas Bank, 24x7 ATM & Exit Gate 2',
    zone: 'SW Exit Road, IOB Bank Branch, ATM Vestibule & Kirloskar Genset',
    pos: [-144, 1.72, 86],
    lookAt: [-138, 2.6, 78]
  },
  {
    id: 'iob_bank_interior',
    name: '7. Inside Indian Overseas Bank (Teller Counters)',
    zone: 'Glass Teller Cubicles, Token Screen, Cheque Stand & Bank Vault',
    pos: [-141, 1.9, 79],
    lookAt: [-134, 1.9, 71]
  },
  {
    id: 'shri_krishna_cafeteria',
    name: '8. Shri Krishna Bhawan — New AC Cafeteria',
    zone: 'Black-Granite Steps, Marble Columns & Colorful Dining Hall',
    pos: [-123, 1.72, 8],
    lookAt: [-138, 2.1, 8]
  },
  {
    id: 'shakuntalam_hall',
    name: '9. Shakuntalam Auditorium & Badminton Courts',
    zone: 'Stepped Cream-Stone Hall, 3 Blue Badminton Courts & Robot Statue',
    pos: [-56, 1.72, 43],
    lookAt: [-34, 2.4, 43]
  },
  {
    id: 'central_workshop',
    name: '10. Indo-German Central Machine & Welding Workshop',
    zone: 'Sawtooth Sheds, Green Heavy Lathe Machines & Bench Vises',
    pos: [-18, 1.72, 43],
    lookAt: [8, 2.2, 43]
  },
  {
    id: 'mechanical_dept',
    name: '11. Dept. of Mechanical Engineering (Curved Canopy)',
    zone: 'White Structural Frame, Red-Brick Spandrels & Curved Canopy',
    pos: [-44, 1.72, 72],
    lookAt: [-44, 3.2, 84]
  },
  {
    id: 'cv_raman_tower',
    name: '12. C. V. Raman 8F Block & Media TV Studio',
    zone: 'Spider-Glass Entrance, 3D Ring Lobby, Elevators & Narad TV Studio',
    pos: [8, 1.72, 68],
    lookAt: [8, 4.5, 80]
  },
  {
    id: 'vivekanand_auditorium',
    name: '13. Vivekanand Auditorium (Cloud Ceiling Hall)',
    zone: 'White-Pillared Verandah, Acoustic Cloud Discs & Stage',
    pos: [54, 1.72, -21],
    lookAt: [54, 3.0, -6]
  },
  {
    id: 'lalitha_girls_hostel',
    name: '14. A. Lalitha 6F Girls Hostel & East Perimeter Road',
    zone: '6-Story Courtyard Hostel & East Road to NE Exit Gate (G3)',
    pos: [88, 1.72, 2],
    lookAt: [108, 5.5, 2]
  }
];
