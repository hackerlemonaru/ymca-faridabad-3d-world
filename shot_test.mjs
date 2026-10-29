import { chromium } from 'playwright-core';
const EXE = '/home/user/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
const browser = await chromium.launch({ executablePath: EXE,
  args: ['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--disable-gpu-sandbox'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
const errs = [];
page.on('console', m => { if (m.type()==='error') errs.push(m.text().slice(0,300)); });
page.on('pageerror', e => errs.push('PAGEERROR: '+e.message.slice(0,300)));
console.log('goto...');
await page.goto('http://127.0.0.1:5173/', { waitUntil: 'domcontentloaded', timeout: 60000 });
const gl = await page.evaluate(() => { const c=document.createElement('canvas');
  const g=c.getContext('webgl2')||c.getContext('webgl');
  return g? g.getParameter(g.RENDERER) : 'NO WEBGL'; });
console.log('RENDERER:', gl);
await page.waitForTimeout(30000);
const info = await page.evaluate(() => window.__sceneStats || null);
console.log('SCENE:', JSON.stringify(info));
console.log('ERRORS:', errs.length? errs.slice(0,8).join(' | ') : 'none');
try { await page.screenshot({ path: '/var/tmp/shot_test.png', timeout: 120000 }); console.log('SHOT OK'); }
catch(e) { console.log('SHOT FAILED:', e.message.split('\n')[0]); }
await browser.close();
