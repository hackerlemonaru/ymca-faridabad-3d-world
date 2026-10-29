/**
 * Part 2 — Weapon data.
 *
 * Every weapon is data, not code: model, real-world length, fire behaviour, recoil
 * impulse, grip positions and muzzle offset. The view-model loader normalises each GLB
 * from its own bounding box, so the wildly different authoring scales in
 * `game-assets/weapons/realistic_guns` (Pistol_1 is 1.8 units long, Revolver_3 is 11.1)
 * all come out at the right physical size.
 *
 * Coordinates here are in the weapon's own local space AFTER normalisation:
 *   +X = from grip toward the muzzle, +Y = up, +Z = right of the shooter.
 * The view model is rotated into camera space by WeaponSystem.
 */

export type FireMode = 'semi' | 'auto' | 'pump' | 'bolt';
export type WeaponClass = 'pistol' | 'revolver' | 'smg' | 'shotgun' | 'rifle' | 'sniper' | 'bullpup' | 'throwable';
export type GripStyle = 'pistol' | 'two_hand_rifle' | 'pump' | 'throwable';

export interface WeaponSpec {
  slot: number;
  id: string;
  name: string;
  short: string;
  cls: WeaponClass;
  /** File under game-assets/weapons/<modelDir>/ */
  model: string;
  /** Sub-folder of game-assets/weapons. Defaults to 'realistic_guns'. */
  modelDir?: string;
  /** Real-world overall length in metres — the loader scales the GLB to this. */
  lengthM: number;
  /** Where the shooting/trigger hand grips, as a fraction of length from the rear. */
  gripRearT: number;
  /** Support-hand position for long guns, fraction of length from the rear. */
  gripForeT: number;
  /** Muzzle position as a fraction of length from the rear (1 = very tip). */
  muzzleT: number;
  fireMode: FireMode;
  /** Rounds per minute. */
  rpm: number;
  /** Rounds in a magazine / cylinder / tube. */
  magazine: number;
  /** Damage per hit fed to DestructionSystem.applyBulletHit(). */
  damage: number;
  /** 0 = laser, 1 = sprays everywhere. Cone half-angle in degrees at hip fire. */
  spreadDeg: number;
  /** Multiplier applied to spread while aiming down sights. */
  adsSpreadMultiplier: number;
  /** Pellets per shot (shotguns). */
  pellets: number;
  /** How far the view model kicks back, in metres. */
  recoilBack: number;
  /** How far the muzzle climbs, in radians. */
  recoilUp: number;
  recoilSide: number;
  /** Seconds the recoil takes to recover. */
  recoilRecover: number;
  /** Reload duration in seconds. */
  reloadS: number;
  /** Sound profile for SoundFX.playGunshot(). */
  sound: 'rifle' | 'shotgun' | 'sniper' | 'pistol' | 'smg';
  /** Ejected shell size in metres — pistols throw small brass, shotguns throw red hulls. */
  shell: 'brass_small' | 'brass_large' | 'hull_red' | 'none';
  /** Which hand pose the arms system should use. */
  grip: GripStyle;
  /** Extra pitch applied to the view model so the barrel sits level with the crosshair. */
  pitchAdjust?: number;
}

export const WEAPONS: WeaponSpec[] = [
  {
    slot: 1,
    id: 'pistol_9mm',
    name: '9mm Pistol',
    short: '9MM',
    cls: 'pistol',
    model: 'Pistol_1.glb',
    lengthM: 0.196,
    gripRearT: 0.26,
    gripForeT: 0.26,
    muzzleT: 1.0,
    fireMode: 'semi',
    rpm: 380,
    magazine: 15,
    damage: 34,
    spreadDeg: 1.1,
    adsSpreadMultiplier: 0.22,
    pellets: 1,
    recoilBack: 0.032,
    recoilUp: 0.055,
    recoilSide: 0.012,
    recoilRecover: 0.22,
    reloadS: 1.55,
    sound: 'pistol',
    shell: 'brass_small',
    grip: 'pistol',
    pitchAdjust: -0.04
  },
  {
    slot: 2,
    id: 'revolver_44',
    name: '.44 Revolver',
    short: '.44',
    cls: 'revolver',
    model: 'Revolver_4.glb',
    lengthM: 0.286,
    gripRearT: 0.24,
    gripForeT: 0.24,
    muzzleT: 1.0,
    fireMode: 'semi',
    rpm: 150,
    magazine: 6,
    damage: 88,
    spreadDeg: 0.75,
    adsSpreadMultiplier: 0.2,
    pellets: 1,
    recoilBack: 0.062,
    recoilUp: 0.135,
    recoilSide: 0.02,
    recoilRecover: 0.34,
    reloadS: 2.6,
    sound: 'sniper',
    shell: 'brass_large',
    grip: 'pistol',
    pitchAdjust: -0.05
  },
  {
    slot: 3,
    id: 'smg_mp5',
    name: 'MP5 SMG',
    short: 'MP5',
    cls: 'smg',
    model: 'SubmachineGun_1.glb',
    lengthM: 0.68,
    gripRearT: 0.3,
    gripForeT: 0.68,
    muzzleT: 1.0,
    fireMode: 'auto',
    rpm: 800,
    magazine: 30,
    damage: 22,
    spreadDeg: 2.4,
    adsSpreadMultiplier: 0.3,
    pellets: 1,
    recoilBack: 0.021,
    recoilUp: 0.031,
    recoilSide: 0.018,
    recoilRecover: 0.16,
    reloadS: 2.1,
    sound: 'smg',
    shell: 'brass_small',
    grip: 'two_hand_rifle'
  },
  {
    slot: 4,
    id: 'shotgun_pump',
    name: 'Pump Shotgun',
    short: 'PUMP',
    cls: 'shotgun',
    model: 'Shotgun_1.glb',
    lengthM: 1.05,
    gripRearT: 0.24,
    gripForeT: 0.66,
    muzzleT: 1.0,
    fireMode: 'pump',
    rpm: 75,
    magazine: 6,
    damage: 26,
    spreadDeg: 6.5,
    adsSpreadMultiplier: 0.62,
    pellets: 9,
    recoilBack: 0.085,
    recoilUp: 0.155,
    recoilSide: 0.03,
    recoilRecover: 0.42,
    reloadS: 2.9,
    sound: 'shotgun',
    shell: 'hull_red',
    grip: 'pump'
  },
  {
    slot: 5,
    id: 'rifle_ak47',
    name: 'AK-47 Rifle',
    short: 'AK-47',
    cls: 'rifle',
    model: 'AssaultRifle_1.glb',
    lengthM: 0.88,
    gripRearT: 0.28,
    gripForeT: 0.63,
    muzzleT: 1.0,
    fireMode: 'auto',
    rpm: 600,
    magazine: 30,
    damage: 42,
    spreadDeg: 2.8,
    adsSpreadMultiplier: 0.24,
    pellets: 1,
    recoilBack: 0.034,
    recoilUp: 0.05,
    recoilSide: 0.028,
    recoilRecover: 0.21,
    reloadS: 2.4,
    sound: 'rifle',
    shell: 'brass_large',
    grip: 'two_hand_rifle'
  },
  {
    slot: 6,
    id: 'rifle_m4a1',
    name: 'M4A1 Carbine',
    short: 'M4A1',
    cls: 'rifle',
    model: 'AssaultRifle2_1.glb',
    lengthM: 0.84,
    gripRearT: 0.29,
    gripForeT: 0.64,
    muzzleT: 1.0,
    fireMode: 'auto',
    rpm: 750,
    magazine: 30,
    damage: 32,
    spreadDeg: 2.0,
    adsSpreadMultiplier: 0.2,
    pellets: 1,
    recoilBack: 0.028,
    recoilUp: 0.038,
    recoilSide: 0.019,
    recoilRecover: 0.17,
    reloadS: 2.2,
    sound: 'rifle',
    shell: 'brass_large',
    grip: 'two_hand_rifle'
  },
  {
    slot: 7,
    id: 'sniper_bolt',
    name: 'Bolt-Action Sniper',
    short: 'SNIPER',
    cls: 'sniper',
    model: 'SniperRifle_2.glb',
    lengthM: 1.22,
    gripRearT: 0.26,
    gripForeT: 0.6,
    muzzleT: 1.0,
    fireMode: 'bolt',
    rpm: 45,
    magazine: 5,
    damage: 240,
    spreadDeg: 0.08,
    adsSpreadMultiplier: 0.05,
    pellets: 1,
    recoilBack: 0.11,
    recoilUp: 0.19,
    recoilSide: 0.035,
    recoilRecover: 0.55,
    reloadS: 3.4,
    sound: 'sniper',
    shell: 'brass_large',
    grip: 'two_hand_rifle'
  },
  {
    slot: 8,
    id: 'bullpup_aug',
    name: 'AUG Bullpup',
    short: 'AUG',
    cls: 'bullpup',
    model: 'Bullpup_1.glb',
    lengthM: 0.79,
    gripRearT: 0.42,
    gripForeT: 0.72,
    muzzleT: 1.0,
    fireMode: 'auto',
    rpm: 680,
    magazine: 30,
    damage: 34,
    spreadDeg: 2.2,
    adsSpreadMultiplier: 0.2,
    pellets: 1,
    recoilBack: 0.026,
    recoilUp: 0.036,
    recoilSide: 0.017,
    recoilRecover: 0.18,
    reloadS: 2.3,
    sound: 'rifle',
    shell: 'brass_large',
    grip: 'two_hand_rifle'
  },
  {
    slot: 9,
    id: 'grenade_frag',
    name: 'M67 Frag Grenade',
    short: 'FRAG',
    cls: 'throwable',
    model: 'grenade-a.glb',
    modelDir: '.',
    lengthM: 0.11,
    gripRearT: 0.5,
    gripForeT: 0.5,
    muzzleT: 0.5,
    fireMode: 'semi',
    rpm: 60,
    magazine: 3,
    damage: 0,
    spreadDeg: 0,
    adsSpreadMultiplier: 1,
    pellets: 0,
    recoilBack: 0.012,
    recoilUp: 0.02,
    recoilSide: 0,
    recoilRecover: 0.25,
    reloadS: 0.9,
    sound: 'pistol',
    shell: 'none',
    grip: 'throwable'
  }
];

export const WEAPON_BY_SLOT = new Map<number, WeaponSpec>(WEAPONS.map((w) => [w.slot, w]));
export const DEFAULT_WEAPON_SLOT = 1;
