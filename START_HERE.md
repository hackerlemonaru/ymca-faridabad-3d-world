# START HERE — zero-context handoff

You are picking up a three.js reconstruction of **J.C. Bose University of Science & Technology,
YMCA, Faridabad** — a walk-around sandbox (no missions). It is built in 4 parts; **only Part 1 is
in progress**.

## Bootstrap (5 commands)

```bash
npm install --legacy-peer-deps     # mandatory flag
npm run dev                        # http://localhost:5173
npm run check                      # tsc --noEmit
npm run audit                      # geometry validation — must print AUDIT PASSED
```

Read **`README.md`** next. It is written specifically for an agent with no prior context, and its
sections 3 (environment gotchas), 4 (design rules the user enforced) and 9 (limitations) are the
ones that will otherwise cost you a whole session to rediscover.

## The three things most likely to trip you up

1. **`node_modules/` is wiped between sessions.** Always re-run `npm install --legacy-peer-deps`.
2. **You cannot take screenshots.** Headless Chromium loads the page with zero JS errors but
   SwiftShader crashes while compositing. Verify with `npm run audit` / `npm run check` /
   `vite build`, and ask the user for a screenshot when you need to judge appearance.
3. **Never invent content.** Signage and props that are not visible in the reference material have
   been rejected and deleted several times. The references are
   `../reference-screenshots/` (33 stills supplied by the user) and
   https://youtu.be/oIGq-rKp_b0 (walkthrough video).

## Scope lock

The user controls part transitions. **Do not start Part 2** (weapons, hotbar, destruction) until
told to. There is currently no weapon system at all — if a user says "guns not working", that is
because Part 2 is unimplemented, not because something regressed.

## Where things live

* Campus footprints: `src/config/campus2026.ts`
* Roads: `src/world/RoadNetwork.ts`  ·  Planting: `src/world/campusPlanting.ts`
* Materials + colours: `src/world/MaterialLibrary.ts`
* Assembly: `src/world/CampusBuilder.ts`
* Perf batching: `src/world/SceneOptimizer.ts`
* Heavy/optional assets + restore instructions: `../links.txt`

Full architecture map and measured reference colours: `README.md` §5 and §8.
