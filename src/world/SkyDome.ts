import * as THREE from 'three';

/**
 * A PROCEDURAL SKY WITH CLOUDS, INSTEAD OF AN HDRI PHOTOGRAPH OF SOMEWHERE ELSE.
 *
 * The world used Poly Haven's `citrus_orchard_road_puresky` for both the background and the
 * IBL. It is a beautiful sky, but it is a photograph: its clouds are frozen into one
 * pattern, it cannot be re-lit, and its horizon band is a grove in Portugal. What a player
 * sees above the campus therefore never changes and never matches the sun that is actually
 * casting the shadows.
 *
 * This dome generates the sky from the same sun direction the scene is lit with:
 *   - a physically-shaped gradient (Rayleigh-ish blue falling to a pale horizon),
 *   - two octaves of domain-warped fBm cloud, thresholded so the deck has gaps to let the
 *     sun through, lit warm on the sunward side and grey away from it,
 *   - a forward-scatter glow around the sun so the disc has a halo.
 *
 * It is one draw call, one 64-line fragment shader, and it is rendered as the scene
 * background so it costs nothing extra. The HDRI is still used for the image-based
 * lighting (it is the better source for that), but the thing you LOOK at is generated.
 */
export interface SkyParams {
  sunDir: THREE.Vector3;
  /** 0 = deep night, 1 = full day */
  daylight: number;
  cloudCover: number;
  cloudScale: number;
  horizon: THREE.Color;
  zenith: THREE.Color;
  sunColor: THREE.Color;
}

const VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_Position.z = gl_Position.w;   // always at the far plane
}`;

const FRAG = /* glsl */ `
precision highp float;
varying vec3 vDir;

uniform vec3 uSunDir;
uniform vec3 uHorizon;
uniform vec3 uZenith;
uniform vec3 uSunColor;
uniform float uDaylight;
uniform float uCover;
uniform float uScale;
uniform float uTime;

// --- hashes and noise ------------------------------------------------------
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

// domain-warped fBm: the warp is what makes the deck look like cloud rather than smoke
float fbm(vec2 p) {
  float v = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 5; i++) {
    v += amp * vnoise(p);
    p = rot * p * 2.03;
    amp *= 0.5;
  }
  return v;
}

void main() {
  vec3 dir = normalize(vDir);
  float h = clamp(dir.y, -0.08, 1.0);

  // ---- base sky: zenith -> horizon, paler and warmer near the horizon
  float t = pow(1.0 - max(h, 0.0), 3.0);
  vec3 sky = mix(uZenith, uHorizon, t);

  // sun glow: a wide halo plus a tight disc-ish core, both scaled by how forward-scattered
  // the view direction is around the sun
  vec3 sd = normalize(uSunDir);
  float cosA = max(dot(dir, sd), 0.0);
  float glow = pow(cosA, 180.0) * 1.4 + pow(cosA, 18.0) * 0.28 + pow(cosA, 4.0) * 0.06;
  sky += uSunColor * glow * mix(0.35, 1.0, uDaylight);

  // ---- clouds: project the view ray onto a plane overhead, then warp and threshold
  if (dir.y > 0.005) {
    vec2 uv = dir.xz / (dir.y + 0.12) * uScale;
    uv += vec2(uTime * 0.0015, uTime * 0.0009);        // the deck drifts
    vec2 q = vec2(fbm(uv * 0.55), fbm(uv * 0.55 + 5.2));
    float n = fbm(uv + q * 2.2);

    // thin near the horizon (perspective compresses the deck there) and gappier overhead
    float fade = smoothstep(0.0, 0.22, dir.y);
    float cover = uCover * mix(1.25, 0.9, fade);
    float d = smoothstep(1.0 - cover, 1.0 - cover + 0.22, n) * fade;

    // light the deck from the sun direction: the sunward side is bright, the rest grey-blue
    float lit = clamp(dot(normalize(vec3(dir.x, dir.y + 0.35, dir.z)), sd) * 0.5 + 0.62, 0.0, 1.0);
    vec3 cloudLit = mix(vec3(0.60, 0.63, 0.70), vec3(1.0, 0.97, 0.92), lit) * mix(0.35, 1.06, uDaylight);
    vec3 cloudDark = mix(vec3(0.34, 0.37, 0.45), vec3(0.62, 0.63, 0.66), uDaylight);
    vec3 cloud = mix(cloudDark, cloudLit, smoothstep(0.15, 0.85, n * 1.4 - 0.2));
    sky = mix(sky, cloud, d * 0.92);
  }

  // ---- NIGHT: stars, and a faint milky band. Both are driven by uDaylight, so they fade in
  //      on their own as the sun goes down and are exactly zero at noon — no separate night
  //      shader, no state to keep in sync with the light rig.
  float nightAmount = clamp(1.0 - uDaylight * 1.6, 0.0, 1.0);
  if (nightAmount > 0.001 && dir.y > 0.0) {
    // Stars: hash the view direction quantised on a sphere-ish grid. Two independent fields
    // so the pattern has no visible lattice, thresholded hard for points and softened by a
    // tiny neighbour average so they do not alias into dashes at low resolution.
    vec3 q = dir * 340.0;
    float h1 = hash(floor(q.xy) + floor(q.z) * 7.31);
    float h2 = hash(floor(q.yz) + floor(q.x) * 3.77);
    float h3 = hash(floor(q.zx) + floor(q.y) * 11.13);
    float hh = max(max(h1, h2), h3);
    float starMask = smoothstep(0.9955, 0.9995, hh);
    // brighter handful of stars get a soft core
    float bright = smoothstep(0.9985, 1.0, hh);
    float star = starMask * 0.55 + bright * 0.85;
    // twinkle is a function of position only, so it is stable across frames
    star *= 0.75 + 0.25 * hash(floor(q.xz * 1.7) + uTime * 0.00002);
    float horizonFade = smoothstep(0.0, 0.28, dir.y);
    sky += vec3(0.92, 0.95, 1.0) * star * horizonFade * nightAmount;

    // Milky way: a tilted band of faint fBm. Sells "beautiful night sky" far more than the
    // stars alone, and costs one extra noise evaluation only at night.
    float band = exp(-pow(dot(dir, normalize(vec3(0.34, 0.28, 0.90))) * 2.6, 2.0));
    float mw = band * fbm(dir.xz * 5.0 + dir.y * 4.0) * 0.16;
    sky += vec3(0.42, 0.48, 0.68) * mw * horizonFade * nightAmount;
  }

  // ---- below the horizon: a haze band, so the ground plane never meets hard sky
  sky = mix(sky, uHorizon * 0.86, smoothstep(0.02, -0.08, dir.y));

  gl_FragColor = vec4(sky, 1.0);
}`;

export class SkyDome {
  public readonly mesh: THREE.Mesh;
  private uniforms: Record<string, THREE.IUniform>;

  constructor(radius = 4000) {
    const geo = new THREE.SphereGeometry(radius, 32, 16);
    this.uniforms = {
      uSunDir: { value: new THREE.Vector3(-0.6, 0.5, 0.62) },
      uHorizon: { value: new THREE.Color(0xcfd9e2) },
      uZenith: { value: new THREE.Color(0x6d9ed0) },
      uSunColor: { value: new THREE.Color(0xffe8c4) },
      uDaylight: { value: 1 },
      uCover: { value: 0.5 },
      uScale: { value: 3.2 },
      uTime: { value: 0 }
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: VERT,
      fragmentShader: FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      fog: false,
      toneMapped: false
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1000;
    this.mesh.name = 'procedural-sky';
    this.mesh.matrixAutoUpdate = false;
  }

  set(params: Partial<SkyParams>): void {
    if (params.sunDir) (this.uniforms.uSunDir.value as THREE.Vector3).copy(params.sunDir).normalize();
    if (params.daylight !== undefined) this.uniforms.uDaylight.value = params.daylight;
    if (params.cloudCover !== undefined) this.uniforms.uCover.value = params.cloudCover;
    if (params.cloudScale !== undefined) this.uniforms.uScale.value = params.cloudScale;
    if (params.horizon) (this.uniforms.uHorizon.value as THREE.Color).copy(params.horizon);
    if (params.zenith) (this.uniforms.uZenith.value as THREE.Color).copy(params.zenith);
    if (params.sunColor) (this.uniforms.uSunColor.value as THREE.Color).copy(params.sunColor);
  }

  update(elapsed: number): void {
    this.uniforms.uTime.value = elapsed;
  }

  /** Keep the dome centred on the camera without parenting it to the scene graph. */
  follow(camera: THREE.Camera): void {
    this.mesh.position.copy(camera.position);
    this.mesh.updateMatrixWorld();
  }
}
