import { chromium } from 'playwright-core';
const EXE = '/home/user/.cache/ms-playwright/chromium-1148/chrome-linux/chrome';
const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now()-t0)/1000).toFixed(1)}s]`, ...a);
const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-dev-shm-usage'] });
const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0,300)); });
page.on('pageerror', e => errors.push('pageerror: ' + e.message.slice(0,300)));
await page.addInitScript(() => {
  let n = 0;
  const orig = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => (n++ < 4 ? orig(cb) : 0);
});
log('goto');
await page.goto('http://127.0.0.1:5173/', { waitUntil: 'domcontentloaded', timeout: 60000 });
log('loaded, waiting for world');
try {
  await page.waitForFunction(() => Boolean(window.__ymcaWorld), null, { timeout: 180000, polling: 500 });
  log('WORLD READY');
} catch { log('NOT READY; load-status =', await page.evaluate(() => document.getElementById('load-status')?.textContent)); }
const stats = await page.evaluate(() => {
  const w = window.__ymcaWorld; if (!w) return null;
  let meshes = 0, tris = 0, instanced = 0;
  w.scene.traverse(o => { if (o.isMesh && o.geometry) { meshes++; if (o.isInstancedMesh) instanced++;
    const i = o.geometry.index; tris += i ? i.count/3 : (o.geometry.attributes.position?.count||0)/3; } });
  return { meshes, instanced, tris: Math.round(tris), calls: w.renderer.info.render.calls, tex: w.renderer.info.memory.textures, geo: w.renderer.info.memory.geometries, hall: w.physics.walls.length, slabs: w.physics.slabs.length, ramps: w.physics.ramps.length };
});
log('STATS', JSON.stringify(stats));
log('ERRORS', errors.length); errors.slice(0,20).forEach(e => log('  ', e));
await browser.close();
