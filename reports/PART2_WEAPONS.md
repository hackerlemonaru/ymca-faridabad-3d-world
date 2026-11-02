# Part 2 — Weapons & Hands (first slice)

Controls: **LMB** fire · **RMB** aim · **R** reload · **1–9** or mouse wheel to switch.

---

## What is implemented

| Area | Detail |
|---|---|
| **9 weapons** | 9mm Pistol, .44 Revolver, MP5, Pump Shotgun, AK-47, M4A1, Bolt Sniper, AUG Bullpup, M67 Frag |
| **Models** | Real GLBs from the CC0 pack, each **auto-normalised** to its real-world length from its own bounding box |
| **Hands** | Procedural: every finger phalanx is a capsule on a real joint hierarchy, so the fingers **curl around the grip**. Index finger has its own chain and pulls the trigger on each shot |
| **Holding** | Cupped two-hand grip for pistols/revolver, handguard wrap for rifles/SMG/sniper, forend wrap for the pump |
| **Firing** | Semi / full-auto / pump / bolt cadence, per-weapon spread cone (tightens when aiming), pellet counts for the shotgun |
| **Effects** | Muzzle flash (procedural sprite + point light), tracers, ejected shells with gravity and ground bounce, recoil spring + real camera kick, screen shake |
| **Destruction** | Hits route through the existing `DestructionSystem`: **glass shatters, lights pop, brick walls fracture and collapse**, vehicles take hull damage |
| **Feedback** | Procedural WebAudio gunshot per weapon class (pistol/SMG/rifle/shotgun/sniper profiles) |
| **HUD** | 9-slot hotbar generated from the weapon data at runtime, ammo readout, reload indicator |

The view model renders in its own scene with the depth buffer cleared, so **the gun never clips
into a wall** when you stand against one.

---

## What is verified, and what is not

**Verified by testing (not guesswork):**
- All 9 GLBs parse through `GLTFLoader` and normalise to their stated length (8/9 confirmed in Node;
  the frag grenade carries embedded textures that need a browser `self`, so it only fails in Node —
  load failures are caught and never break the game).
- Normalised dimensions are physically sane: pistol 196 × 125 mm, MP5 680 mm, sniper 1220 mm.
- Weapon data integrity: muzzle always at the tip, support hand always forward of the trigger hand on
  long guns.
- `tsc` clean, production build clean, both dev and built app serve 200.

**Not verified — needs your eyes:** I cannot screenshot in this environment (SwiftShader crashes
compositing), so the following need one visual pass from you:

1. **Hand alignment on the grip** — the palm/trigger-finger position is an estimate per weapon class.
2. **Gun orientation** — I assume these GLBs point along **+X with +Y up**. The scale maths is
   verified, but if a gun loads facing backwards or lying on its side, that assumption is wrong for
   that model.
3. **Muzzle flash placement** — anchored to the computed muzzle point; may sit slightly high or low.
4. **Silhouette proportions** of the hands — 190 mm palm-to-tip adult male, gloved.

---

## How to fix any of that without another build round-trip

Open the browser console and use the live tuning API. Nothing needs recompiling — changes apply
immediately, and then you tell me the numbers and I bake them into the data.

```js
const W = window.__ymcaWorld.weapons;

// Grip alignment (fractions of weapon length from the rear)
W.tune(1, { gripRearT: 0.24, gripForeT: 0.24 });

// Gun loads backwards? Rotate the model inside the weapon group (radians)
W.tune(1, { modelYaw: Math.PI });     // spin it half a turn
W.tune(1, { modelRoll: Math.PI / 2 }); // lay it on its side
W.tune(1, { modelPitch: 0.1 });

// Whole gun + hands position on screen (metres, camera space)
W.tune(1, { screenX: 0.02, screenY: -0.01, screenZ: -0.02 });

// Right-arm roll
W.tune(1, { armRotZ: 0.35 });
```

`tune()` takes the **slot number** (1–9). Rotations apply to the model only; screen offsets apply to
the whole view model.

**Fastest way to give me what I need:** take a screenshot with the pistol equipped, plus one with the
AK-47, and note anything wrong — "hands too low", "AK is sideways", "muzzle flash is behind the
barrel". Coordinates from a `tune()` call are even better.

---

## Known gaps (next slices)

- **No M67 throw arc** — slot 9 loads and holds, but throwing and the blast are not wired to
  `DestructionSystem` yet.
- **No reload animation** — the weapon dips out of frame and the mag refills; there is no mag-drop or
  charging-handle motion yet.
- **No footsteps/whizz-by audio**, no shell-casing sound on ground impact.
- **No ADS sight alignment** — aiming narrows the FOV and centres the weapon, but the iron sights are
  not yet zeroed to the crosshair.
- **No bullet penetration or ricochet.**
- Weapon sway/bob values are tuned by feel, not yet against a walking capture.
