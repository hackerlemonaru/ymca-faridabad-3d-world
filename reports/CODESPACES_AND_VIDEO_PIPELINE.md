# Codespaces for this project — an honest analysis

_Written 2026-10-30, after testing what the build sandbox can and cannot do._

---

## 1. First, a hard limitation you should know about

**I cannot log into your Codespace.** There is no shared filesystem or shell handoff between this
sandbox and your GitHub account. Your token *does* carry the `codespace` scope — I verified it against
the API and it returns 200 — so I can create, start and stop a Codespace on your behalf. But the
work inside it would have to be **you pasting commands**, and anything I wanted to read back would
have to be uploaded somewhere I can fetch (HF, or committed to the repo).

So a Codespace is not "better hardware for the agent". It is a machine **you** drive, that I can
prepare and script for you.

## 2. What this build sandbox actually has (measured, not assumed)

| Resource | Value |
|---|---|
| CPU | **2 cores** |
| RAM | **2 GB** (1.4 GB available) |
| Disk | 20 GB free (only ~880 MB on `/tmp`) |
| ffmpeg | **not installed** — solved: I installed the static `imageio-ffmpeg` binary |
| Python | 3.13 with numpy, OpenCV 4.11, Pillow, SciPy |
| GPU | none |

That 2 GB of RAM is the real ceiling. It is why my "60 FPS / 364k triangles" work has to be
measurement-driven rather than trial-and-error, and why anything heavy (SfM, mesh reconstruction,
texture baking) is painful here.

## 3. Codespaces free tier — the actual numbers

| Machine | RAM | Free hours/month (120 core-hours) |
|---|---|---|
| 2-core | 8 GB | 60 h |
| 4-core | 16 GB | 30 h |
| **8-core** | **32 GB** | **15 h** |
| 16-core | 64 GB | 7.5 h |

Storage: **15 GB-month** included, then $0.07/GB. **No GPU on the free tier** — GPU instances are a
preview feature and paid.

Sources disagree on the cheap end (some quote a "light" 2 vCPU / 4 GB free 60 h tier); the
120 core-hour / 15 GB month allowance for personal accounts is consistent across all of them.

## 4. So is it worth it? Split by job.

| Job | Codespaces verdict | Why |
|---|---|---|
| Running the game / dev server | **No** | The live preview here already works. Codespaces adds latency, not capability |
| ffmpeg frame extraction | **Marginal** | Works here now that the static binary is in. 2 GB RAM is fine for video decode |
| **COLMAP / GLOMAP camera solve** | **YES** | This is the one job that genuinely needs 8 cores + 32 GB. COLMAP feature extraction on a few hundred 12 MP frames will thrash a 2 GB box |
| Gaussian-splat training | **No** | Needs CUDA. Codespaces has no GPU |
| Props (Hunyuan3D) | **No** | Needs 10–21 GB VRAM. That is **Kaggle's** job (30 GPU-hours/week free) |
| Blender / GLB processing | Marginal | Fine here for small meshes |

**Verdict: yes, create one — for one specific job, the camera solve.** 15 hours/month at 8 cores is
plenty for a handful of splat pipelines. Do not use it as a general dev environment; you'd burn the
allowance on nothing.

---

## 5. THE THING THAT MATTERS MORE THAN ANY OF THIS

You said you recorded video. Here is the uncomfortable part, and it is better you hear it now:

> **A camera moving through a scene already tells you where it was.** Structure-from-motion solves
> the camera path from the footage itself, with no odometry, no GPS and no pose data from the phone.

A phone walkthrough is therefore *exactly* the right input for building a 3D scene, and I do not need
anything from you beyond the video, the frame rate and the lens you used.

**But note what this means by contrast:** the MP4 you are uploading does **not** carry motion data.
For that you would have needed a separate recording mode (iOS Motion / a logging app) — and it is not
needed either, which is why I am not asking you to re-record.

SfM also has the same scale problem I warned about: a reconstruction from video is only **up to
scale** — it recovers shape perfectly and metres not at all. One A4 sheet or tape measure visible
anywhere in a clip converts the whole thing to real metres. **If one appears in any frame, tell me
which clip and roughly when**, and it makes that reconstruction measurable.

---

## 6. The pipeline I have built and tested

`tools/video_intake.py` — validated against a synthetic blurred/panning test clip.

```
video ──► 3× over-sample ──► Laplacian-variance focus score ──► sharpest per time bucket
         (ffmpeg)            (variance of Laplacian)             (one every 0.5 s)
                                                      │
                                    ┌─────────────────┴─────────────────┐
                                    ▼                                   ▼
                            contact_sheet.jpg                    frames/*.jpg
                            (visual index)                  (Gemini + COLMAP input)
```

Why not just `ffmpeg -vf fps=2`: handheld footage is full of motion blur and near-duplicates.
Naive time sampling keeps the blurry frames and throws away the good ones. The over-sample-then-score
approach is what 3DDD, vid2scene and quicksplat all do, and it is the difference between a clean
frame set and a smeared one.

On the 8-second test clip: 48 candidates scored → 16 kept, evenly spread, blur rejected
(sharpness min 61 / median 73 / max 78).

### What I will do with your footage on arrival

1. **Probe** — resolution, fps, duration, rotation.
2. **Extract** — sharpest frames, contact sheet, CSV manifest.
3. **Trim** — drop the first and last ~10% (handheld starts and stops are always blurry).
4. **Gemini vision pass** — per clip: what building is this, how many storeys, window rhythm, band
   heights, brick colour, signage text, what is on each floor.
5. **COLMAP camera solve** — this is the Codespaces job (see §7).
6. **Splat render** — cleaned in SuperSplat, shipped with **Spark** in three.js.

---

## 7. The Codespaces setup I have prepared

`.devcontainer/devcontainer.json` requests **8 cores / 32 GB** and installs ffmpeg, Python, COLMAP and
Node. When you open the repo in Codespaces on an 8-core machine:

```bash
bash tools/splat_from_video.sh ~/video.mp4 MyBuilding
```

That script extracts sharp frames, runs COLMAP + GLOMAP to solve the cameras, and prints what to do
next. Training itself needs a GPU, so the command ends by pointing you at Kaggle or Brush.

**Guardrails, because Codespaces bills by the core-hour:**
- **15 hours/month** is your whole allowance at 8 cores.
- **Set a spending limit** immediately: Settings → Billing → Spending limits. Without one, leaving a
  codespace running all night is real money.
- **Stop, don't just close the tab** — a closed tab keeps burning hours.
- **Delete, not stop, when done** — stopped codespaces still bill storage at $0.07/GB/month.
- Set the idle timeout to 15 minutes.

---

## 8. Recommended division of labour

| Job | Where |
|---|---|
| Frame extraction, frame scoring, contact sheets | **here** (2 cores is enough) |
| Gemini vision passes over frames | **here** (API call, no compute) |
| Building the 3D world, all TypeScript | **here** |
| **COLMAP camera solve** | **Codespaces, 8-core** |
| Gaussian-splat training | **Kaggle** (30 GPU-hrs/week free) |
| Prop generation (Hunyuan3D) | **Kaggle** |
| Hosting + asset CDN | Cloudflare R2 / Pages |

That is the honest allocation. Codespaces is one line item, not the answer to everything.
