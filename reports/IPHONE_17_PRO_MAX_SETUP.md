# iPhone 17 Pro Max — Capture Setup, Tap by Tap
### For the YMCA campus capture. Do all of this tonight; it takes ~20 minutes.

---

## ⚠️ Two corrections to what I told you yesterday

**1. Don't lead with Luma AI.** When I wrote the first guide I had Luma as the primary splat app.
Current research says its free tier has tightened substantially (sources now describe it as "very
limited", with paid tiers from $30/mo) and it's iOS-only. **Scaniverse 4 by Niantic is now the better
free choice**: free, unlimited, **on-device** processing (no queue, ~90 seconds), exports the
compressed **SPZ** format which is the smallest available, no watermark, and **commercial use
allowed**. That last point matters — Luma's free tier stamps branding.

**2. You don't need RAW.** I said to consider ProRAW for colour accuracy. You don't need it — an **A4
white sheet in frame** does the same job (I can measure and neutralise it), at ~1/10th the file size
and a fraction of the transfer time. Skip RAW entirely. That removes the whole third-party-camera-app
question.

---

# STEP 1 — Install these four apps

Open the App Store and search each by name.

| # | App | Cost | What it's for | Priority |
|---|---|---|---|---|
| 1 | **Scaniverse** (by Niantic) | Free | **Your main 3D capture app.** Free unlimited Gaussian splats, processed on the phone, exports SPZ. Open it, sign in with Apple, allow camera + photos | **ESSENTIAL** |
| 2 | **Polycam** | Free (note: free tier ≈ 1 scan/month) | LiDAR-quality **mesh** export for the one or two subjects where I need real geometry, not just a splat — Gate 1 and the library portal. Export to GLTF/OBJ | **ESSENTIAL** |
| 3 | **SplatKing** (by Radiance Fields) | Free | Purpose-built capture app: **locked camera settings, dual-lens, 4K video** — exactly the properties that stop splats going blotchy. Use it when Scaniverse output looks messy | High |
| 4 | **KIRI Engine** | Free (3 free scans) | Backup, and its **3DGS→mesh** conversion is the one free way to get both from one capture | Optional |

**Built-in, no install: Measure** (Apple's own app — it's already on the phone; search Spotlight).

> You do **not** need Halide, ProCamera, Luma, or any paid app. Everything above is free.

---

# STEP 2 — Settings, in exact order

Open **Settings** and follow in this order. Every path below is literal.

### 2.1 Settings → Camera → Formats

| Setting | Set it to | Why |
|---|---|---|
| **Camera Capture** | **Most Compatible** | Gives you **JPEG**. HEIF would need extra decoding on my side and is a needless failure point. Cost: bigger files, and you have 256 GB |
| **Photo Mode** | **24 MP** | Everyday default. Small files, still plenty of detail |
| **ProRAW & Resolution Control** | **ON** | This is what unlocks the **48 MP** toggle in the camera app. Doesn't force RAW — just adds the option |
| **Pro Default / ProRAW Format** | Leave alone | You won't be using RAW |

### 2.2 Settings → Camera → Record Video

| Setting | Set it to | Why |
|---|---|---|
| **HDR Video** | **OFF** ⚠️ | **The single most important one.** Dolby Vision HDR video destroys photogrammetry and splat reconstruction — the tones don't map. If this stays on, all video capture is compromised. Plain SDR only |
| **Lock Camera** | **ON** | Stops the phone silently jumping from 1× to 0.5× or 4× mid-recording. The #1 cause of broken capture |
| **Enhanced Stabilization** | **OFF** | It stabilises by cropping and warping frames. Warped frames = bad reconstruction |
| **Action Mode** | **OFF** | Same reason — it crops hard and adds motion blur |
| **Resolution** | **4K at 30 fps** | 30 fps, not 60. You're walking, not filming a skateboard |
| **Auto FPS** | **OFF** | Keeps frame rate constant |

### 2.3 Settings → Camera → Preserve Settings

Turn **ON** for:
- **Camera Mode** — stays in Photo/Video
- **Creative Controls** — keeps your exposure dial where you left it
- **Exposure Adjustment** — keeps your −0.7 dialled in between shots
- **Macro Control** — keeps the macro toggle consistent

Turn **OFF** for:
- **Live Photo** — live photos cap resolution and add junk
- **Photographic Style** — you're picking one style and staying on it (step 2.5)
- **Action Mode**

### 2.4 Settings → Camera → (Composition)

| Setting | Set it to | Why |
|---|---|---|
| **Grid** | **ON** | Level horizons; the 3×3 grid is how you keep verticals vertical |
| **Level** | **ON** | The little crosshair that turns yellow when the phone is straight |
| **View Outside the Frame** | **OFF** | Distracting, and it pre-crops |
| **Mirror Front Camera** | Doesn't matter | Not used |
| **Lens Correction** | **ON** | Straightens the ultra-wide's barrel distortion — matters for facade shots |

### 2.5 Settings → Camera → Photographic Styles → **Standard**

Not "Rich Contrast", not "Vibrant", not "Warm". Those shift the colour of brick and grass, and brick
colour is one of the things that keeps getting rejected. **Standard, and leave it.** If your phone
offers "Neutral", that's even better.

### 2.6 Settings → Camera → Macro Control → **ON**

Counter-intuitive, but ON. It puts a little yellow flower icon in the viewfinder **so you can turn
macro OFF manually.** Without the toggle, the phone auto-switches to the ultra-wide when you get
close to a wall and you get a distorted, 12 MP, wide-angle mess. For material close-ups you want
macro; for everything else you want it off and a normal lens.

### 2.7 Settings → Photos → **View Full HDR → OFF**

Otherwise every white wall looks blown-out on the phone screen and you'll compensate for a problem
that only exists on the screen.

### 2.8 Settings → Camera → **Camera Control** (17-series button)

- **Press** → **Exposure & Focus lock** (or "Camera / AE-AF lock"). This gives you a genuine
  half-press focus/exposure lock using the physical button — invaluable for splat walks, because it
  stops exposure hunting mid-walk
- **Clean Preview** → **ON** (declutters the viewfinder)
- **Launch** → leave default

### 2.9 Settings → Photos → **Download and Keep Originals**

Settings → [your name] → iCloud → Photos → **Download and Keep Originals**. Otherwise the phone keeps
optimised proxies and your originals live only in iCloud — and when you hand me the files you'll be
handing me compressed versions.

### 2.10 Free up space

Settings → General → iPhone Storage. You want **at least 40 GB free** before tomorrow. A full day is
roughly:

- ~300 stills at 24 MP JPEG ≈ **1.5 GB**
- ~25 stills at 48 MP ≈ 0.5 GB
- ~7 splat captures (Scaniverse keeps them until uploaded then can be deleted) ≈ **2–3 GB**
- ~10 minutes of 4K 30 video ≈ **4 GB**

**Total ≈ 8–9 GB.** Comfortable, but clear it anyway.

---

# STEP 3 — Before you leave the house: the 5-minute test

Do this tonight. If any step fails you'd rather know now than at Gate 1.

1. **Photo test.** Camera app → check the **resolution badge** shows 24 MP. Take a test photo of a
   brick wall ~3 m away, holding an A4 sheet against it. Open it — is the brick colour believable, or
   orange/crushed? If crushed, you're on the wrong Photographic Style.
2. **48 MP test.** Tap the **48 MP** control (top of the viewfinder) → take one shot in daylight. Check
   in Photos → info that it says 48 MP. **Note: 48 MP only works at 0.5×, 1× and 4× — not 2× or 8×,
   and it silently drops to 24 MP in low light, with flash, portrait, Live Photo, night mode or macro.**
3. **Video test.** Record 20 seconds while walking. Play it back — is HDR Video definitely off? Check
   Settings → Camera → Record Video again. Then walk and record: does the lens stay at 1× the whole
   time? If it jumped, Lock Camera isn't actually on.
4. **Scaniverse test.** Scan a small object or one wall, ~30 seconds, one slow orbit. Wait for
   processing. Does it look like the object? If yes, you're ready. Export → SPZ → share to yourself.
5. **Measure test.** Measure one door in your house. Does it read ~0.8–0.9 m? Good — you can trust it.
6. **Transfer test.** AirDrop or USB-C one test photo to your laptop. Confirm it's the full-size
   original, not a downscaled share.

---

# STEP 4 — On the day: the phone-specific routine

## 4.1 Per building — stills (2–3 min)

Camera app → **Photo mode** → **1×** default.

- **Hold the Camera Control half-press to lock focus + exposure** on the building face, not the sky.
- **Dial exposure to −0.7** using the dial (it will stay there thanks to Preserve Settings).
- Watch the **level crosshair turn yellow** before every shot.
- Use **1× (24 mm)** for wide/context, **4× (100 mm)** for facade elevations and signage.

> **Refinement to what I said yesterday:** I said "never zoom". That's true for digital zoom, but the
> **4× is a real optical lens** — and for flat straight-on facade shots, standing well back and
> shooting at **4× optical is genuinely better** than shooting at 1× from 8 m. It flattens perspective,
> so verticals stay vertical and I can measure the facade properly. **Rule: 1× and 4× only. Never 2×,
> never 8×, never pinch-zoom.**

## 4.2 Per building — splat capture (only for the 7 critical subjects)

**Don't splat everything** — it's 5–10 minutes of processing each. Splat only:
`G1` · `B09` (library + blue portal) · `B12` (Shri Krishna/canteen) · `B22H` · `B23H` · `WALL` (hostel
compound wall) · `B11` (Admin + overpass bridge).

**In Scaniverse:**
1. Mode → **Gaussian Splat** (not Mesh, not LiDAR)
2. Frame the subject, then **walk one slow, complete orbit**, phone upright, keeping **80–90% of the
   frame overlapping** the previous frame
3. **One step per second.** Do not spin.
4. Keep the subject filling most of the frame; skip sky and ground at the edges
5. **60–120 seconds.** More walking, not faster walking
6. Stop → let it process on-device (~90 s) → **Export → SPZ**

Then do a second, **closer orbit at ~5 m** for detail. Two captures per subject is stronger than one
long one.

**If Scaniverse output looks blotchy or holey**, repeat with **SplatKing** — it locks camera settings,
which is usually the fix. For the two indoors subjects where walls are flat and featureless, capture
with **Polycam** using LiDAR instead; LiDAR doesn't care whether a wall has texture.

## 4.3 Battery reality

Splat capture is the battery killer — the camera runs continuously and the GPU works during
processing. Expect **~25% battery per hour** of active capture. Your 17 Pro Max will survive the
morning but not the whole day. Rules:

- **Power bank for after lunch.** Non-negotiable.
- Process splats **in the car / at a break**, not while walking.
- Turn on **Low Power Mode** during breaks.
- If you're below 20% and haven't covered the critical list, **stop shooting non-critical subjects**.

## 4.4 Backing up on the day

At your 11:00 break:

1. Plug the phone into the laptop with the **USB-C cable** (17 Pro Max is USB-C, USB 3 speeds — much
   faster than AirDrop for 5 GB).
2. Copy the **DCIM** folder for the day, keeping folder structure.
3. Or AirDrop in batches per building folder.

**Do not** let anything re-compress or resize on transfer — no "WhatsApp to yourself", no Google
Photos, no email. Those all silently downscale to ~1600 px and the measurement work dies.

---

# STEP 5 — Summary card (screenshot this)

```
APPS        Scaniverse (splats) · Polycam (LiDAR mesh) · SplatKing (backup) · KIRI (optional)
FORMATS     Most Compatible (JPEG) · Photo Mode 24MP · Resolution Control ON
VIDEO       HDR Video OFF · Lock Camera ON · Enhanced Stab OFF · 4K 30
CAMERA      Grid ON · Level ON · Lens Correction ON · Macro Control ON
STYLE       Photographic Style = STANDARD (not Rich Contrast / Vibrant / Warm)
DISPLAY     View Full HDR OFF · Download and Keep Originals ON
EXPOSURE    Dial to −0.7 · half-press Camera Control to lock AF+AE
ZOOM        1× and 4× optical ONLY. Never 2×, 8×, or pinch
48MP        Only at 0.5× / 1× / 4×, bright light, no flash/portrait/macro/live
SPLATS      Only G1 B09 B12 B22H B23H WALL B11 · Gaussian Splat mode · slow orbit · SPZ
SPACE       40 GB free · ~9 GB needed
BACKUP      USB-C to laptop at the 11:00 break · originals only
```
