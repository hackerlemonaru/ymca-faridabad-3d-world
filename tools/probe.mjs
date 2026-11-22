/* Asks the running dev server what is actually drawn at a few map points. */
import { chromium } from 'playwright';

const pts = [[-96, 18], [-60, 55], [-40, 30], [0, 0], [-75, 60]];
const b = await chromium.launch({ channel: 'chrome', args: ['--no-sandbox', '--use-angle=vulkan'] });
const p = await b.newPage();
p.on('console', (m) => { if (m.type() === 'error') console.log('ERR', m.text().slice(0, 120)); });
await p.goto(process.env.PROBE_URL || 'http://127.0.0.1:5173/?capture=1&dpr=1', { waitUntil: 'domcontentloaded', timeout: 600000 });
await p.waitForFunction(
  "() => !!window.__ymcaWorld && document.getElementById('loading-screen')?.classList.contains('hidden')",
  null, { timeout: 400000 }
);
for (const [x, z] of pts) {
  const hits = await p.evaluate(([x, z]) => window.__ymcaWorld.probe(x, z), [x, z]);
  console.log(`PROBE ${x},${z} ${JSON.stringify(hits)}`);
}
await b.close();
