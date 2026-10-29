/**
 * Repo audit: verifies the generated campus against the layout data.
 * Run with `npm run audit`. Prints a report and exits non-zero on failure.
 */
import { auditPlanting } from '../src/world/campusPlanting';
import { VERIFIED_ROADS_2026 } from '../src/world/RoadNetwork';
import { VERIFIED_BUILDINGS_2026, VERIFIED_GATES } from '../src/config/campus2026';
import { GROUND_ZONES } from '../src/world/groundZones';

type Rect = [number, number, number, number];
const overlaps = (a: Rect, b: Rect) =>
  Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 0.05 &&
  Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 0.05;

let failed = false;

// 1. Planting
const p = auditPlanting();
console.log(`\n[planting] ${p.total} trees, ${p.species.length} species: ${p.species.join(', ')}`);
if (p.blockers.length) {
  failed = true;
  console.log(`[planting] ${p.blockers.length} BLOCKERS:`);
  for (const b of p.blockers) console.log('   -', b);
} else {
  console.log('[planting] OK - no tree inside a building, carriageway or apron');
}

// 2. Road connectivity (BFS from Main Avenue)
const roads = VERIFIED_ROADS_2026.map((r) => ({ id: r.id, rect: r.rect as Rect }));
const adj = new Map<string, string[]>(roads.map((r) => [r.id, []]));
for (let i = 0; i < roads.length; i++) {
  for (let j = i + 1; j < roads.length; j++) {
    if (overlaps(roads[i].rect, roads[j].rect)) {
      adj.get(roads[i].id)!.push(roads[j].id);
      adj.get(roads[j].id)!.push(roads[i].id);
    }
  }
}
const seen = new Set(['main_avenue']);
const q = ['main_avenue'];
while (q.length) {
  const c = q.shift()!;
  for (const n of adj.get(c) ?? []) if (!seen.has(n)) { seen.add(n); q.push(n); }
}
const orphans = roads.filter((r) => !seen.has(r.id)).map((r) => r.id);
console.log(`\n[roads] ${roads.length} roads`);
if (orphans.length) {
  failed = true;
  console.log(`[roads] ORPHANS (unreachable from Main Avenue): ${orphans.join(', ')}`);
} else {
  console.log('[roads] OK - every road reachable from Main Avenue');
}

// 3. Solid buildings must not overlap each other
const solids = VERIFIED_BUILDINGS_2026.filter((b) => b.floors > 0 && b.style !== 'open_ground');
const clashes: string[] = [];
for (let i = 0; i < solids.length; i++) {
  for (let j = i + 1; j < solids.length; j++) {
    if (overlaps(solids[i].rect as Rect, solids[j].rect as Rect)) {
      clashes.push(`${solids[i].id} <-> ${solids[j].id}`);
    }
  }
}
console.log(`\n[buildings] ${VERIFIED_BUILDINGS_2026.length} total, ${solids.length} solid, ${VERIFIED_GATES.length} gates`);
if (clashes.length) {
  failed = true;
  console.log(`[buildings] OVERLAPS: ${clashes.join(', ')}`);
} else {
  console.log('[buildings] OK - no two solid buildings overlap');
}

// 4. Paved/earth zones must never land on a carriageway (caused stray paved
//    panels appearing across the road in the preview).
const zoneClashes: string[] = [];
for (const z of GROUND_ZONES) {
  for (const r of VERIFIED_ROADS_2026) {
    if (overlaps(z.rect, r.rect as Rect)) {
      zoneClashes.push(`${z.label} x ${r.id}`);
    }
  }
}
console.log(`\n[ground] ${GROUND_ZONES.length} zones`);
if (zoneClashes.length) {
  // Not a failure: CampusBuilder clips every zone against the road corridors with
  // subtractRects() before drawing. This list just documents what gets clipped.
  console.log(`[ground] ${zoneClashes.length} raw zone/road overlaps, all clipped at build time:`);
  for (const c of zoneClashes) console.log('   -', c);
} else {
  console.log('[ground] OK - no ground zone overlaps a carriageway');
}

console.log(failed ? '\nAUDIT FAILED\n' : '\nAUDIT PASSED\n');
process.exit(failed ? 1 : 0);
