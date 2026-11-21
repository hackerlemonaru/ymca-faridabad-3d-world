/**
 * Every block that was actually BUILT, with the label and footprint it was built from.
 *
 * WHY THIS EXISTS
 * `campus2026.ts` is a survey table, and it drifted: the real Vishwakarma Bhawan lives in
 * `buildings/VishwakarmaBhawan.ts` at x -150..-118, z 57..72 and has no row in that table
 * at all, while the row named "Vishwakarma Bhawan" describes the CCSD workshop block. So a
 * question like "which building is the white one in the middle?" cannot be answered from
 * the config, and the static-batch optimiser erases the object names at runtime, so it
 * cannot be answered from the scene graph either.
 *
 * This registry is filled at build time, before batching, by exactly the calls that create
 * geometry. It is exposed as `window.__ymcaBlocks` and consumed by tools/blockmap.py, so
 * the label drawn on a plan view is the label of the thing that is actually there.
 */
export interface BlockRecord {
  label: string;
  rect: [number, number, number, number];
  /** floors, when known */
  floors?: number;
  /** the style/kind passed to the builder, for grouping */
  kind?: string;
}

const records: BlockRecord[] = [];

export function registerBlock(r: BlockRecord): void {
  // The same rect can be registered twice (a block plus its own annex); keep both, they are
  // distinguished by label.
  records.push(r);
}

export function allBlocks(): BlockRecord[] {
  return records;
}

export function clearBlocks(): void {
  records.length = 0;
}
