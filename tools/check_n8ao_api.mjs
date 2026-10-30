#!/usr/bin/env node
/**
 * Third-party API smoke test — no browser required.
 *
 * WHY THIS EXISTS
 * `n8ao` ships no TypeScript declarations, so `src/types/n8ao.d.ts` is hand-written.
 * Hand-written declarations can silently lie, and when they do, `tsc` passes and the
 * browser throws at startup. That is precisely what happened: the `.d.ts` declared
 * `N8AOPostPass.config` while n8ao 2.0.1 actually exposes `configuration`, so
 * `this.ao.config.aoRadius = ...` compiled cleanly and crashed with
 * `Cannot set properties of undefined (setting 'aoRadius')`.
 *
 * This script reads the *installed* package source, extracts the real configuration
 * keys, and fails if either the `.d.ts` or any `src/` call site references a key that
 * does not exist. Run it after every `npm install`.
 *
 *   node tools/check_n8ao_api.mjs      (or: npm run check:api)
 */
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'node_modules/n8ao/dist/N8AO.js');
const dts = join(root, 'src/types/n8ao.d.ts');

if (!existsSync(dist)) {
  console.error('FAIL: node_modules/n8ao/dist/N8AO.js not found — run npm install --legacy-peer-deps first.');
  process.exit(1);
}

// ---- 1. Real keys, straight out of the installed bundle ----------------------
const bundle = readFileSync(dist, 'utf8');
const marker = bundle.indexOf('this.configuration = new Proxy(');
if (marker === -1) {
  console.error('FAIL: could not find `this.configuration = new Proxy(` in n8ao dist.');
  console.error('      The package API has changed again — re-read dist/N8AO.js before touching PostFX.ts.');
  process.exit(1);
}
const body = bundle.slice(marker, bundle.indexOf('})', marker));
const realKeys = new Set([...body.matchAll(/^\s{8,}([a-zA-Z]+):/gm)].map((m) => m[1]));
if (realKeys.size < 5) {
  console.error(`FAIL: only parsed ${realKeys.size} configuration keys — the regex needs updating, refusing to pass silently.`);
  process.exit(1);
}

// ---- 2. Keys we declared, and keys we actually write ------------------------
const dtsSrc = readFileSync(dts, 'utf8');
const iface = dtsSrc.slice(dtsSrc.indexOf('interface N8AOConfiguration'));
const declared = new Set(
  [...iface.slice(0, iface.indexOf('\n  }')).matchAll(/^\s{4}([a-zA-Z]+)[?]?:/gm)].map((m) => m[1])
);

const postfx = readFileSync(join(root, 'src/world/PostFX.ts'), 'utf8');
const used = new Set([...postfx.matchAll(/\.configuration\.([a-zA-Z]+)/g)].map((m) => m[1]));

// The v1 name must never come back.
if (/\.ao\.config\./.test(postfx)) {
  console.error('FAIL: PostFX.ts uses the v1 name `ao.config.` — n8ao 2.x exposes `ao.configuration.`');
  process.exit(1);
}

const problems = [];
for (const k of declared) if (!realKeys.has(k)) problems.push(`src/types/n8ao.d.ts declares "${k}" — not present in n8ao 2.0.1`);
for (const k of used) if (!realKeys.has(k)) problems.push(`src/world/PostFX.ts writes "${k}" — not present in n8ao 2.0.1`);

if (problems.length) {
  console.error('FAIL — hand-written n8ao types have drifted from the installed package:');
  for (const p of problems) console.error('  •', p);
  console.error('\n  real keys:', [...realKeys].sort().join(', '));
  process.exit(1);
}

console.log(`OK  n8ao 2.0.1 API verified: ${used.size} keys used, ${declared.size} declared, all present in the package.`);
console.log(`    used: ${[...used].sort().join(', ')}`);
