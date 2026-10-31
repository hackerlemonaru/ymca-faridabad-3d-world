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
 * Coordinates are world metres, matching `campus2026.ts` (B12 occupies
 * x -150..-130, z -10..24, entrance on the east facade at x = -130).
 */
const SHOTS = [
  {
    name: 'b12-front',
    desc: 'B12 Shri Krishna Bhawan, straight-on front elevation from the plaza',
    pos: [-108, 1.75, 7],
    look: [-130, 9.0, 7]
  },
  {
    name: 'b12-entrance',
    desc: 'B12 entrance close: arc ramps, central stair, canopy board',
    pos: [-119.5, 1.7, 7],
    look: [-130, 3.2, 7]
  },
  {
    name: 'b12-arc-north',
    desc: 'Northern circular arc ramp with the tree inside it',
    pos: [-116, 2.2, 17.5],
    look: [-126, 2.6, 9.5]
  },
  {
    name: 'b12-rear',
    desc: 'Rear elevation: five balconies + CAFETERIA sign',
    pos: [-172, 12, 7],
    look: [-150, 11, 7]
  },
  {
    name: 'b12-soil-field',
    desc: 'Bare compacted soil behind the block',
    pos: [-178, 6, 7],
    look: [-158, 1.0, 7]
  },
  {
    name: 'b12-stair-tower',
    desc: 'North dog-leg stair tower',
    pos: [-118, 8, 34],
    look: [-133, 11, 26]
  },
  {
    name: 'avenue-road',
    desc: 'Main Avenue carriageway: camber, kerbs, markings, decals',
    pos: [-60, 1.65, 84.5],
    look: [-160, 1.2, 84.5]
  },
  {
    name: 'avenue-road-low',
    desc: 'Road surface close-up, grazing angle — the "is it painted?" test',
    pos: [-95, 0.55, 88],
    look: [-140, 0.35, 84]
  },
  {
    name: 'campus-overview',
    desc: 'High oblique over the campus for layout and massing',
    pos: [40, 95, 140],
    look: [-90, 0, 20]
  },
  {
    name: 'gate1',
    desc: 'Golden Jubilee main gate from outside',
    pos: [-196, 3.0, -24],
    look: [-173, 5.0, -24]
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
