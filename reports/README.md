# Reports index

One file per footage source, plus the state of each subsystem. Everything here is generated
by an agent working on this repo or written up from a measurement pass — nothing is a guess
presented as fact, and where something IS a guess it says so in the file.

## Per-video analyses (prefix `VIDEO_`)

| file | footage | covers |
|---|---|---|
| `VIDEO_ANALYSIS_LOG.md` | B12 360 (`b12_360.mov`) + earlier passes | Shri Krishna Bhawan: ramps, stair face, balconies, garden, the mirror error |
| `VIDEO_IMG_3076_BANK.md` | `IMG_3076.mov` (85 s, 360) | the IOB bank block: 4 storeys, ground-floor tenancy, colonnade, fascia, ATM, forecourt |
| `B12_V12_STATUS.md` | B12 360 | current state of the B12 rebuild |
| `B12_REBUILD_V3.md`, `B12_CAPTURE...` | B12 | rebuild notes and capture briefs |

Vishwakarma Bhawan (B13's old occupant, now its own block) is analysed in
`VIDEO_ANALYSIS_LOG.md` and `COMPLETION_AUDIT.md`, from `IMG_3078.mov` (231 s).

Raw model transcripts of the frame surveys are in `reports/vision/`, one file per crop, so
any measurement below can be traced back to the exact crop that produced it.

## State / audit

| file | what it is |
|---|---|
| `COMPLETION_AUDIT.md` | every element of Vishwakarma against what is modelled, with status and what is still needed |
| `ASSET_AUDIT.md` | machine-generated: every asset path in `src/`, every gltf dependency, and every one checked against the live origin. Regenerate with `python3 tools/audit_assets.py --live <origin>` |
| `PBR_TEXTURE_PASS_2026-11-02.md` | the photoscanned material library, tagging recipe, and what shipped |

## Plans / research

`RESEARCH_TOOLING_2026.md` (plan of record), `RESEARCH_TEXTURES_AND_FOLIAGE.md`,
`REALISM_STACK.md`, `SHADER_PACKS_PLAN.md`, `TEXTURE_AND_MATERIAL_PLAN.md`,
`ENGINE_AND_GROUND_SYSTEM.md`, `BROWSER_GAME_TECH.md`, `PLAN_AND_FREE_STACK.md`,
`WORKSPACE_AND_HOSTING.md`, `VPS.md`, `COLAB_GPU.md`, `COLAB_RENDER.md`,
`COLAB_AUTH_FIX.md`, `CODESPACES_AND_VIDEO_PIPELINE.md`, `IPHONE_17_PRO_MAX_SETUP.md`,
`CAMPUS_CAPTURE_FIELD_GUIDE.md`, `CAPTURE_BRIEF_v2.md`, `PART1_REBUILD_NOTES.md`,
`PART2_WEAPONS.md`, `pass5_fixes.md`.

## Tooling that produces these

| tool | does |
|---|---|
| `tools/vision.py` | crop at native resolution, upscale, ask a vision model a survey questionnaire; retries on 429/500 |
| `tools/audit_assets.py` | prove nothing referenced is missing, locally and live |
| `tools/texfetch.py` | ambientCG palette fetcher → `game-assets/textures_pbr/` |
| `tools/ph_fetch.py` | Poly Haven textures + models at the exact filenames `src/` asks for |
| `tools/vpsrun.py` | the only reliable way to drive the VPS |
| `tools/vps_render.py` | `--full --only <shot>` render on the VPS, pull the PNG back |
| `tools/local_shots.py` | the shot list; renders through the PostFX composer |
