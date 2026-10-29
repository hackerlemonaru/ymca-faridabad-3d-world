/** Axis-aligned rectangle helpers shared by the world builder and the audit tool. */

export type Rect = [number, number, number, number]; // [minX, minZ, maxX, maxZ]

const EPS = 0.02;

/** True when two rects share a finite area (touching edges do not count). */
export function rectsOverlap(a: Rect, b: Rect): boolean {
  return (
    Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > EPS &&
    Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > EPS
  );
}

/**
 * Subtract every obstacle rect from `base`, returning the maximal free rectangles.
 * Used to clip carriageways against buildings, and ground zones against roads, so
 * nothing is ever drawn on top of something else.
 */
export function subtractRects(base: Rect, obstacles: Rect[]): Rect[] {
  let pieces: Rect[] = [base];
  for (const ob of obstacles) {
    const next: Rect[] = [];
    for (const p of pieces) {
      const [ax0, az0, ax1, az1] = p;
      const [bx0, bz0, bx1, bz1] = ob;
      if (!rectsOverlap(p, ob)) {
        next.push(p);
        continue;
      }
      if (bz0 > az0 + EPS) next.push([ax0, az0, ax1, bz0]);
      if (bz1 < az1 - EPS) next.push([ax0, bz1, ax1, az1]);
      const oy0 = Math.max(az0, bz0);
      const oy1 = Math.min(az1, bz1);
      if (bx0 > ax0 + EPS) next.push([ax0, oy0, bx0, oy1]);
      if (bx1 < ax1 - EPS) next.push([bx1, oy0, ax1, oy1]);
    }
    pieces = next;
  }
  return pieces.filter((p) => p[2] - p[0] > 0.5 && p[3] - p[1] > 0.5);
}
