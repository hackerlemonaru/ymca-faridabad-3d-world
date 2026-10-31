import { chromium } from 'playwright-core';
const b = await chromium.launch({ args:['--use-gl=swiftshader','--enable-unsafe-swiftshader','--disable-gpu-sandbox','--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage({ viewport:{width:640,height:360} });
p.on('console', m => { const t=m.text(); if(m.type()==='error'||t.includes('%')) console.log(`[${m.type()}]`, t.slice(0,240)); });
p.on('pageerror', e => console.log('[pageerror]', e.message.slice(0,400)));
p.on('crash', () => console.log('[CRASH]'));
await p.goto('http://127.0.0.1:5173/', { waitUntil:'domcontentloaded', timeout:60000 });
for (let i=0;i<30;i++){
  await p.waitForTimeout(5000);
  const s = await p.evaluate(()=>({
    world: !!window.__ymcaWorld,
    txt: (document.getElementById('loading-screen')?.textContent||'').replace(/\s+/g,' ').slice(0,120)
  })).catch(e=>({err:String(e).slice(0,120)}));
  console.log(i*5+'s', JSON.stringify(s));
  if (s.world) break;
}
await b.close();
