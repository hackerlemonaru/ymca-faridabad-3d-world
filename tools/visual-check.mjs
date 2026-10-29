// Headless visual verification harness: loads the live dev server, captures console
// errors, then screenshots several photo-vetted viewpoints so we can inspect the world.
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const EXE = '/home/user/.cache/ms-playwright/chromium-1148/chrome-linux/chrome';
const OUT = '/home/user/verify';

const shots = [
  {
    name: '01_gate1_arrival',
    pos: [-196, 1.75, -24],
    lookAt: [-150, 6.0, -24]
  },
  {
    name: '02_main_avenue_1969_spine',
    pos: [-100, 1.75, -24],
    lookAt: [-40, 5.0, -20]
  },
  {
    name: '03_library_blue_portal',
    pos: [-69, 1.75, -26],
    lookAt: [-69, 3.4, -12]
  },
  {
    name: '04_iob_bank_exterior',
    pos: [-134, 1.75, 94],
    lookAt: [-134, 3.0, 74]
  },
  {
    name: '05_cv_raman_and_mech',
    pos: [8, 1.75, 62],
    lookAt: [8, 12.0, 88]
  },
  {
    name: '06_lal_chowk_and_bridge',
    pos: [10, 1.75, -42],
    lookAt: [24, 5.0, -26]
  },
  {
    name: '07_south_exit_road',
    pos: [-96, 1.75, 107],
    lookAt: [-20, 3.0, 107]
  },
  {
    name: '08_aerial_overview',
    pos: [-60, 105.0, 205],
    lookAt: [10, 4.0, 0]
  }
];

fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  executablePath: EXE,
  args: [
    '--no-sandbox',
    '--enable-unsafe-swiftshader',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--disable-dev-shm-usage'
  ]
});

const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text()}`);
});
page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));

await page.goto('http://127.0.0.1:5173/', { waitUntil: 'load', timeout: 120000 });

// Wait for the world to finish building
await page.waitForFunction(() => Boolean(window.__ymcaWorld), null, { timeout: 180000 });
await page.waitForTimeout(4000);

const stats = await page.evaluate(() => {
  const w = window.__ymcaWorld;
  let meshes = 0;
  let tris = 0;
  w.scene.traverse((o) => {
    if (o.isMesh && o.geometry) {
      meshes++;
      const idx = o.geometry.index;
      const pos = o.geometry.attributes.position;
      tris += idx ? idx.count / 3 : (pos ? pos.count / 3 : 0);
    }
  });
  return {
    meshes,
    tris: Math.round(tris),
    calls: w.renderer.info.render.calls,
    textures: w.renderer.info.memory.textures,
    geometries: w.renderer.info.memory.geometries
  };
});

for (const s of shots) {
  await page.evaluate(({ pos, lookAt }) => {
    window.__ymcaWorld.player.teleportTo(pos, lookAt);
  }, s);
  await page.waitForTimeout(1400);
  await page.screenshot({ path: `${OUT}/${s.name}.png` });
}

await browser.close();
console.log('STATS', JSON.stringify(stats));
console.log('CONSOLE ISSUES:', errors.length);
for (const e of errors.slice(0, 40)) console.log('  ', e);
