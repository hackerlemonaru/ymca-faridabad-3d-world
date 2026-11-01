#!/usr/bin/env node
/**
 * RENDER SHOTS — headless screenshots of the actual game, from this sandbox.
 *
 * WHY THIS EXISTS
 * Every visual claim in the docs so far has been unverified: there is no GPU, and for a
 * long time no browser either. That is now solved — Chromium runs here with WebGL 2.0
 * through ANGLE/SwiftShader (software rasteriser), so the real scene can be rendered and
 * looked at. It is slow (software), but a still does not care about frame rate.
 *
 * What it does NOT give us:
 *   - a meaningful FPS number (SwiftShader is ~100x slower than a real GPU)
 *   - final quality judgement on the post-processing stack at speed
 * It DOES give us: geometry, materials, layout, colour, tiling, decal placement, and
 * whether anything is inside-out, floating, buried or missing.
 *
 * USAGE
 *   node tools/render_shots.mjs                       # default shot list -> media/renders/
 *   node tools/render_shots.mjs --out /tmp/shots --w 1280 --h 720
 *   node tools/render_shots.mjs --only b12-front
 *   node tools/render_shots.mjs --url http://127.0.0.1:4173   # against `vite preview`
 *
 * Requires Chromium: npx playwright install chromium
 *   plus system libs:  sudo apt-get install -y libnss3 libatk1.0-0 libatk-bridge2.0-0 \
 *                      libcups2 libdrm2 libxkbcommon0 libxcomposite1 libxdamage1 \
 *                      libxfixes3 libxrandr2 libgbm1 libpango-1.0-0 libcairo2 libasound2
 */
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const args = process.argv.slice(2);
const getArg = (name, dflt) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : dflt;
};
const URL_ = getArg('url', 'http://127.0.0.1:5173/?capture=1');
const OUT = resolve(getArg('out', 'media/renders'));
const W = parseInt(getArg('w', '1600'), 10);
const H = parseInt(getArg('h', '900'), 10);
const ONLY = getArg('only', null);
const TIMEOUT = parseInt(getArg('timeout', '240000'), 10);

/**
 * Each shot: a camera position, a look-at target, and optional override of exposure.
 * Coordinates are world metres. B12 as built now occupies x -149..-129, z -3..35:
 *   entrance on the NORTH end wall (z = -9), facing the sports ground
 *   five balconies on the WEST long face (x = -149)
 *   the open external stair projecting EAST off the long face (x -129..-123.4)
 */
const SHOTS = [
  {
    name: 'b12-entrance',
    desc: 'B12 entrance from the ground side: canopy, blue board, steps, both ramps',
    pos: [-140, 2.1, -17.5],
    look: [-140, 3.4, -9]
  },
  {
    name: 'b12-entrance-3q',
    desc: 'Entrance three-quarter: ramps sweeping out and the corner of the block',
    pos: [-152.5, 3.0, -16.5],
    look: [-138, 3.0, -8.5]
  },
  {
    name: 'b12-ramp-close',
    desc: 'One entrance ramp close up — deck, rubble skirt and handrails',
    pos: [-127.5, 1.9, -14.5],
    look: [-136, 0.9, -11.5]
  },
  {
    name: 'b12-front-north',
    desc: 'Entrance elevation straight on, from the plaza',
    pos: [-140, 9.0, -19],
    look: [-140, 9.0, -9]
  },
  {
    name: 'b12-balconies-west',
    desc: 'West long face: five balconies, core window column, CAFETERIA sign',
    pos: [-164, 9.0, 7],
    look: [-149, 11.5, 7]
  },
  {
    name: 'b12-stair-east',
    desc: 'The external stair, projecting east off the long face, ground to roof',
    pos: [-113, 7.5, 15.5],
    look: [-128.5, 12.0, 6.5]
  },
  {
    name: 'b12-stair-low',
    desc: 'External stair from below, showing the flights are clear of the wall',
    pos: [-119, 2.0, 1.5],
    look: [-128.5, 9.0, 6.0]
  },
  {
    name: 'b12-soil-field',
    desc: 'Bare mud field west of the block, with the brick kerb',
    pos: [-163, 5.0, 7],
    look: [-152, 0.8, 7]
  },
  {
    name: 'b12-overview',
    desc: 'High oblique over B12 for massing and the grounds',
    pos: [-108, 30, -28],
    look: [-140, 8, 7]
  },
  {
    name: 'avenue-road-low',
    desc: 'Road surface close-up, grazing angle — the "is it painted?" test',
    pos: [-95, 0.55, 88],
    look: [-140, 0.35, 84]
  }
];

mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  args: [
    '--use-gl=swiftshader',
    '--enable-unsafe-swiftshader',
    '--disable-gpu-sandbox',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--force-device-scale-factor=1'
  ]
});

const page = await browser.newPage({ viewport: { width: W, height: H } });

const consoleErrors = [];
page.on('pageerror', (e) => consoleErrors.push(`pageerror: ${e.message}`));
page.on('console', (m) => {
  if (m.type() === 'error') consoleErrors.push(`console: ${m.text()}`);
});

console.log(`loading ${URL_} at ${W}x${H} …`);
await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: TIMEOUT });

// The app hides #loading-screen and fills in window.__ymcaWorld when the world is built.
try {
  await page.waitForFunction(
    () => !!window.__ymcaWorld && document.getElementById('loading-screen')?.classList.contains('hidden'),
    { timeout: TIMEOUT }
  );
  console.log('world ready');
} catch (e) {
  console.error('world did NOT finish loading — capturing diagnostics anyway');
  const prog = await page.evaluate(() => ({
    hasWorld: !!window.__ymcaWorld,
    loadingText: document.getElementById('loading-screen')?.textContent?.slice(0, 300)
  })).catch(() => ({}));
  console.error(JSON.stringify(prog, null, 1));
}

// A few frames must be drawn before a screenshot is meaningful.
const settle = async (frames = 8) => {
  await page.evaluate(
    (n) =>
      new Promise((res) => {
        let i = 0;
        const tick = () => (++i >= n ? res() : requestAnimationFrame(tick));
        requestAnimationFrame(tick);
      }),
    frames
  );
};

const results = [];
for (const shot of SHOTS) {
  if (ONLY && !shot.name.includes(ONLY)) continue;
  const ok = await page.evaluate((s) => {
    const w = window.__ymcaWorld;
    if (!w) return false;
    const cam = w.camera;
    cam.position.set(s.pos[0], s.pos[1], s.pos[2]);
    cam.lookAt(s.look[0], s.look[1], s.look[2]);
    // Match the controller's FOV expectation; the camera is 68 deg by default.
    cam.updateMatrixWorld(true);
    return true;
  }, shot);

  if (!ok) {
    console.warn(`  ${shot.name}: no __ymcaWorld`);
    continue;
  }
  await settle(8);
  const file = `${OUT}/${shot.name}.png`;
  await page.screenshot({ path: file });
  results.push({ name: shot.name, file, desc: shot.desc });
  console.log(`  wrote ${file}`);
}

// Report what the renderer actually thinks it has.
const stats = await page.evaluate(() => {
  const w = window.__ymcaWorld;
  if (!w) return null;
  const r = w.renderer;
  const i = r.info;
  return {
    drawCalls: i.render.calls,
    triangles: i.render.triangles,
    programs: i.programs?.length ?? null,
    textures: i.memory.textures,
    geometries: i.memory.geometries,
    pixelRatio: r.getPixelRatio(),
    size: r.getSize(new (Object.getPrototypeOf(r.getSize(Math)).constructor || Math)()) ?? null
  };
}).catch(() => null);

writeFileSync(
  `${OUT}/render-report.json`,
  JSON.stringify({ url: URL_, size: [W, H], shots: results, stats, consoleErrors }, null, 1)
);

console.log('\nrenderer stats:', JSON.stringify(stats));
if (consoleErrors.length) {
  console.log(`\n${consoleErrors.length} console errors:`);
  for (const e of consoleErrors.slice(0, 15)) console.log('  ' + e);
} else {
  console.log('\nno console errors');
}
console.log(`\nreport: ${OUT}/render-report.json`);

await browser.close();
