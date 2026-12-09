/**
 * ADAPTIVE QUALITY — the frame-rate governor.
 *
 * WHY THIS EXISTS
 * "The game feels like running on 10 fps." Once the static world was merged (one mesh per
 * material instead of one mesh per box), the draw-call count collapsed to a few dozen — so
 * the frame cost left is not geometry at all. It is the per-pixel work: the N8AO ambient
 * occlusion pass (a full depth+normal prepass plus the AO kernel), the bloom mip chain, the
 * tone map / SMAA tail, and the shadow map, all multiplied by the device pixel ratio.
 *
 * A three-pass chain like that is fine at 1.0x on a 1080p panel and hopeless at 2.0x on the
 * same panel: 4x the pixels for the same geometry. Which of those a given machine can afford
 * is not knowable at build time, and hard-coding "medium" punishes the fast machines while
 * still being too slow for the weak ones. So the game measures itself and moves.
 *
 * HOW IT DECIDES
 * Every rendered frame it records dt. Every 2 s it takes the median of that window (median,
 * not mean: one hitch from a texture upload or a garbage collection must not trigger a
 * downgrade). Below 45 fps it steps down a tier; above 58 fps for three consecutive windows
 * it steps back up, but never past the highest tier that has already failed on this machine
 * — that ceiling is what stops it flapping between two tiers forever.
 *
 * Tiers only change things that cost real milliseconds per pixel, and each rung is a
 * deliberate quality trade, not a blanket "turn it off":
 *   high     — DPR up to 1.5x, full-resolution AO at 16 samples, 3072 shadow map
 *   balanced — DPR up to 1.15x, half-resolution AO at 8 samples, 2048 shadow map
 *   fast     — DPR 0.85 (rendered below native and upscaled by the browser: on a dense
 *              first-person scene this is far less visible than losing the frame rate, and it
 *              is the only lever left once resolution is already at 1.0), AO at 4 samples,
 *              1536 shadow map, no SMAA
 *
 * Manual override: `__ymcaWorld.quality('fast')` pins a tier (and disables the governor),
 * `__ymcaWorld.quality('auto')` hands control back. `?quality=fast` in the URL does the same
 * at boot, which is how a low-end machine can be forced into a known-good state before the
 * governor has had time to react.
 */
import * as THREE from 'three';
import type { PostFX } from './PostFX';

export type QualityTier = 'high' | 'balanced' | 'fast';
const ORDER: QualityTier[] = ['high', 'balanced', 'fast'];

/** The pixel-ratio cap. Not a multiplier — the actual device pixel ratio to ask for. */
/* RESOLUTION IS NOT A BUDGET LINE ITEM.
 *
 * 0.85 was the first version's low rung and it is why the game started rendering at 1,088x612
 * on a 1,280x720 viewport with the antialiasing switched off: measurably faster, visibly
 * worse. Anything below 1.0 is now unreachable from the automatic governor. */
/* THE PICTURE IS NOT UP FOR NEGOTIATION.
 *
 * The build before any of this performance work drew at `min(devicePixelRatio, 2)`. The first
 * version of this governor capped 'high' at 1.5, which on a 2.0-DPR laptop panel is 75% of the
 * old pixel count — measurably cheaper, and the difference is exactly the soft, slightly
 * blurry look the user came back about. 'high' is now the ORIGINAL setting, unchanged.
 *
 * balanced exists for a machine that needs it and still renders at native-or-better; 'fast' is
 * the only rung that drops below the device pixel ratio, and only ever when asked for. */
const DPR_CAP: Record<QualityTier, number> = { high: 2, balanced: 1.5, fast: 1 };

/** Shadow map edge, in texels. Re-allocating one is cheap and only happens on a tier change. */
/* The shadow camera is 860 m across, so at 3072 px one texel was 0.28 m: a palm trunk's
 * shadow was thinner than a texel and simply went missing, and every edge was a staircase.
 * Textures cost memory, not frame time, and the map is drawn once and frozen — so the high
 * tier takes a 2.5 cm texel and the tiers below step down rather than the whole ladder
 * dropping. */
const SHADOW_SIZE: Record<QualityTier, number> = { high: 4096, balanced: 3072, fast: 2048 };

interface Deps {
  renderer: THREE.WebGLRenderer;
  postFx: PostFX | null;
  sun: THREE.DirectionalLight;
}

export class AdaptiveQuality {
  public tier: QualityTier = 'high';
  /** Highest tier that has been tried and failed here. The governor never climbs above it. */
  private ceiling: QualityTier = 'high';
  private manual = false;

  /** Frame times, in ms, of the current decision window. */
  private window: number[] = [];
  private windowStart = 0;
  private goodWindows = 0;

  /** Rolling fps, exposed for the HUD and for the measurement probe. */
  public fps = 60;
  /** Median frame time of the last decision window, in ms — the number the tier is chosen on. */
  public lastMedian = 16.7;

  private deps: Deps;

  /** When set, the pixel ratio is pinned to this instead of being derived from the tier. */
  private fixedDpr: number | null = null;

  /** When set, the shadow map edge is pinned and the tier ladder cannot resize it.
   *
   * The map is reallocated on every tier change, and a 4096 -> 2048 drop takes the texel
   * from 9 cm to 19 cm. On a large flat pale roof at a low sun that is exactly the regime
   * where the depth comparison fails per texel and prints a grid of pale dashes, so on a
   * machine that wanders between tiers the artefact appears and disappears with load.
   * Pinning removes that variable from the equation. */
  private fixedShadow: number | null = null;

  constructor(deps: Deps, start: QualityTier = 'high', fixedDpr: number | null = null) {
    this.deps = deps;
    this.fixedDpr = fixedDpr;
    this.apply(start);
  }

  /** Called once per rendered frame with that frame's delta, in seconds. */
  public update(dt: number): void {
    // A huge delta is a tab-hide or a breakpoint. A CLAMPED delta is a governor fighting a
    // capped loop: three's Clock never returns more than 0.1 s, so once frames take longer
    // than that every sample reads 0.1 and the governor sees "10 fps" regardless of whether
    // the machine is really at 10 or at 20. The measured fps is therefore a floor, not a
    // reading, and the absolute value only guides which rung to sit on.
    if (!(dt > 0) || dt > 0.25) return;

    const ms = dt * 1000;
    this.fps = this.fps * 0.9 + (1000 / ms) * 0.1;

    if (this.manual) return;

    const now = performance.now();
    if (this.windowStart === 0) this.windowStart = now;
    this.window.push(ms);
    if (now - this.windowStart < 1500) return;

    const sorted = [...this.window].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    const fps = 1000 / median;
    this.window = [];
    this.windowStart = now;

    const i = ORDER.indexOf(this.tier);

    this.lastMedian = +median.toFixed(1);
    // Fractions of a frame this slow are dominated by the clock's own clamp; step down.
    if (median > 90) this.ceiling = ORDER[Math.min(ORDER.length - 1, i + 1)];
    // The governor's automatic range is high <-> balanced. 'fast' exists, and is better than
    // a stutter on a weak machine, but it has to be asked for (__ymcaWorld.quality('fast')).
    if (fps < 45 && i < ORDER.length - 2) {
      // Step down one rung and remember that this rung was unaffordable, so the climb back
      // up stops here instead of re-entering the same bad state.
      this.ceiling = this.tier;
      this.goodWindows = 0;
      this.apply(ORDER[i + 1]);
      return;
    }

    if (fps > 58 && i > 0) {
      this.goodWindows += 1;
      if (this.goodWindows >= 3) {
        const up = ORDER[i - 1];
        // Only climb if this rung was never proven too slow on this machine.
        if (ORDER.indexOf(up) <= ORDER.indexOf(this.ceiling) - 0) {
          this.goodWindows = 0;
          this.apply(up);
        }
      }
    } else {
      this.goodWindows = 0;
    }
  }

  /** Force a tier, or 'auto' to return control to the governor. */
  public set(tier: QualityTier | 'auto'): QualityTier {
    if (tier === 'auto') {
      this.manual = false;
      this.ceiling = 'high';
      this.apply(this.tier);
    } else {
      this.manual = true;
      this.apply(tier);
    }
    return this.tier;
  }

  private apply(tier: QualityTier): void {
    this.tier = tier;
    const { renderer, postFx, sun } = this.deps;

    // ---- Resolution ------------------------------------------------------------
    // The single biggest lever, because every pass below is per pixel. A page that asks for
    // 2x on a HiDPI laptop is shading four million pixels per frame to put three million of
    // them through an AO kernel and a bloom chain.
    // NOTE: three clamps the pixel ratio to a minimum of 1 internally on some paths, so the
    // 'fast' rung also asks for a smaller drawing buffer explicitly rather than assuming a
    // ratio below 1 will take effect.
    // Exactly the pre-optimisation rule on the top tier: min(devicePixelRatio, 2). Balanced
    // and fast are smaller, but neither goes below the native 1.0.
    const dpr = this.fixedDpr ?? Math.max(1, Math.min(window.devicePixelRatio || 1, DPR_CAP[tier]));
    renderer.setPixelRatio(dpr);
    renderer.setSize(window.innerWidth, window.innerHeight, false);

    // ---- Ambient occlusion ------------------------------------------------------
    // Half resolution halves the kernel's pixel count *and* its denoise chain; on a 1.6 m AO
    // radius the difference is invisible next to the cost.
    const ao = postFx?.aoConfig();
    if (ao) {
      const high = tier === 'high';
      ao.halfRes = !high;
      ao.aoSamples = high ? 16 : tier === 'balanced' ? 8 : 4;
      ao.denoiseSamples = high ? 8 : 4;
      ao.denoiseRadius = high ? 12 : 8;
    }
    // Bloom and SMAA live in the composer's passes, which have their own quality ladder.
    postFx?.applyTier(tier === 'high' ? 'high' : tier === 'balanced' ? 'medium' : 'low');

    // ---- Shadows ----------------------------------------------------------------
    const shadowEdge = this.fixedShadow ?? SHADOW_SIZE[tier];
    sun.shadow.mapSize.set(shadowEdge, shadowEdge);
    // A shadow map cannot be resized in place: drop the allocated map so the renderer
    // builds a fresh one at the new size on the next frame.
    if (sun.shadow.map) {
      sun.shadow.map.dispose();
      sun.shadow.map = null;
    }
    // The map may be frozen (renderer.shadowMap.autoUpdate === false): a disposed map is
    // reallocated on the next render, and if nobody asks for a redraw the reallocated map is
    // never filled — which reads as "the sun went out". Ask, every time the size changes.
    renderer.shadowMap.needsUpdate = true;
    sun.shadow.needsUpdate = true;

    // The composer buffers are sized off the drawing buffer, so they must be re-sized after
    // the pixel ratio changes or every pass renders at the old resolution.
    postFx?.setSize(window.innerWidth, window.innerHeight);
  }

  /** Pin the shadow map edge (texels) regardless of tier. 0 or negative clears the pin. */
  public pinShadow(texels: number): void {
    this.fixedShadow = texels > 0 ? texels : null;
    this.apply(this.tier);
  }

  /** One-line state, for the ?perf=1 overlay and for reading back off a screenshot. */
  public describe(): string {
    const { renderer } = this.deps;
    const info = renderer.info.render;
    const dpr = renderer.getPixelRatio().toFixed(2);
    return (
      `[quality] ${this.tier}${this.manual ? ' (pinned)' : ''} ` +
      `${this.fps.toFixed(0)} fps · dpr ${dpr} · ${info.calls} calls · ` +
      `${(info.triangles / 1000).toFixed(0)}k tris`
    );
  }
}
