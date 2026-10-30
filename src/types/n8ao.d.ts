/**
 * Hand-written types for `n8ao@2.0.1`.
 *
 * `n8ao` ships NO type declarations, so this file is the only typing we have.
 *
 * IMPORTANT — the property is `configuration`, NOT `config`.
 * The v1.x docs and most blog posts use `pass.config`, and older examples use the
 * default export `N8AOPass`. In 2.0.1 the exported class is `N8AOPostPass` and the
 * tunable object is the `configuration` Proxy. Writing to `pass.config.x` throws
 * `Cannot set properties of undefined` at startup, which is exactly the crash this
 * file previously caused: it declared a `config` property that does not exist, so
 * TypeScript happily accepted code that blew up in the browser.
 *
 * Verified against `npm pack n8ao@2` -> `dist/N8AO.js`:
 *   constructor(scene, camera, width = 512, height = 512)
 *   public methods: setSize, dispose, setQualityMode, setDisplayMode, enableDebugMode
 *   configuration keys are exactly the ones listed in N8AOConfiguration below.
 */
declare module 'n8ao' {
  import type * as THREE from 'three';
  import type { Pass } from 'postprocessing';

  export interface N8AOConfiguration {
    /** World-space radius of the occlusion search, in metres. Default 5.0. */
    aoRadius: number;
    /** Multiplier on the final AO term. Default 5. */
    intensity: number;
    distanceFalloff: number;
    aoSamples: number;
    aoTones: number;
    denoiseSamples: number;
    denoiseRadius: number;
    denoiseIterations: number;
    /** 0 = combined, 1 = AO only, 2 = denoise only, 3 = debug, 4 = split. */
    renderMode: number;
    biasOffset: number;
    biasMultiplier: number;
    color: THREE.Color;
    colorMultiply: boolean;
    gammaCorrection: boolean;
    /** 1 = float16, 2 = packed, 3 = logarithmic. */
    depthBufferType: 1 | 2 | 3;
    depthAwareUpsampling: boolean;
    screenSpaceRadius: boolean;
    halfRes: boolean;
    transparencyAware: boolean;
    neuralDenoise: boolean;
    accumulate: boolean;
    /** Proxy setter, e.g. configuration.set('halfRes', true). */
    set(key: keyof N8AOConfiguration, value: unknown): void;
  }

  export class N8AOPostPass extends Pass {
    constructor(scene: THREE.Scene, camera: THREE.Camera, width?: number, height?: number);
    /** The live tuning object. Read and write individual keys. */
    readonly configuration: N8AOConfiguration;
    setSize(width: number, height: number): void;
    setQualityMode(mode: 'performance' | 'low' | 'medium' | 'high' | 'ultra'): void;
    setDisplayMode(mode: number): void;
    enableDebugMode(enabled?: boolean): void;
    dispose(): void;
  }
}
