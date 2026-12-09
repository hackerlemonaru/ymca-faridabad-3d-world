import * as THREE from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { CAMPUS_LANDMARKS, assetUrl } from './config/assets';
import { VERIFIED_BUILDINGS_2026, VERIFIED_GATES, WEST } from './config/campus2026';
import { SoundFX } from './audio/SoundFX';
import { MaterialLibrary } from './world/MaterialLibrary';
import { PbrLibrary, retileScene, MATERIAL_TO_TEXTURE } from './world/PbrTextures';
import { WalkableWorldPhysics } from './world/WalkableWorldPhysics';
import { PropLibrary } from './world/PropLibrary';
import { DestructionSystem } from './systems/DestructionSystem';
import { BuildingKit } from './world/BuildingKit';
import { allBlocks } from './world/BlockRegistry';
import { CampusBuilder } from './world/CampusBuilder';
import { mergeStaticWorld, attachPerfOverlay } from './world/StaticMerge';
import { enableWorldShadows } from './world/ShadowCoverage';
import { SkyDome } from './world/SkyDome';
import { PlayerSandboxController } from './player/PlayerSandboxController';
import { WeaponSystem } from './systems/WeaponSystem';
import { PostFX, type QualityTier } from './world/PostFX';
import { AdaptiveQuality } from './world/AdaptiveQuality';
import { WEAPONS } from './systems/weaponData';

type TimePreset = 'afternoon' | 'sunset' | 'night';

/**
 * Build the WebGL renderer, with a fallback for drivers that reject three's attribute object.
 *
 * Observed on an AMD Radeon RX 5500M under headless Chrome (Windows, ANGLE/D3D11): asking
 * for a context with three's explicit attributes fails with "A WebGL context could not be
 * created. Reason: OES_packed_depth_stencil support is required", while a plain
 * `canvas.getContext('webgl2')` on the very same page succeeds. The driver, not the app, is
 * being picky about the attribute set.
 *
 * So: try the normal path, and if it throws, create the context ourselves with no explicit
 * attributes and hand it to three. Only reached on such drivers; every other machine keeps
 * three's own attribute handling untouched.
 */
function createRenderer(): THREE.WebGLRenderer {
  try {
    return new THREE.WebGLRenderer({
      antialias: true,
      stencil: false,
      powerPreference: 'high-performance',
    });
  } catch (err) {
    const canvas = document.createElement('canvas');
    const context = (canvas.getContext('webgl2') ||
      canvas.getContext('webgl')) as WebGL2RenderingContext | null;
    if (!context) throw err;
    console.warn('[renderer] explicit attributes rejected; using a bare WebGL2 context');
    return new THREE.WebGLRenderer({ canvas, context, antialias: true, stencil: false });
  }
}

async function bootstrap() {
  const appEl = document.getElementById('app')!;
  const loadScreen = document.getElementById('loading-screen')!;
  const loadBar = document.getElementById('load-bar')!;
  const loadStatus = document.getElementById('load-status')!;
  const clickBanner = document.getElementById('click-to-play')!;
  const zoneNameEl = document.getElementById('zone-name')!;
  const coordsEl = document.getElementById('hud-coords')!;
  const elevEl = document.getElementById('hud-elev')!;
  const todEl = document.getElementById('hud-tod')!;
  const modeEl = document.getElementById('hud-mode')!;
  const tpPanel = document.getElementById('teleport-panel')!;
  const tpList = document.getElementById('tp-list')!;
  const minimapCanvas = document.getElementById('minimap-canvas') as HTMLCanvasElement;
  const mmCtx = minimapCanvas.getContext('2d')!;

  // Build stamp. The custom domain once served an index.html that was 7.5 hours stale, so
  // every screenshot was of a build from before the work. This makes the running build
  // identifiable on sight, and shows which long face carries B12's stair (the `?stair=`
  // switch), so no screenshot can be ambiguous again.
  {
    const stampEl = document.getElementById('build-stamp');
    if (stampEl) {
      const side = new URLSearchParams(window.location.search).get('stair') === 'west' ? 'WEST' : 'EAST';
      stampEl.textContent = `build ${__BUILD_ID__} · B12 stair ${side}`;
    }
  }

  const setProgress = (pct: number, msg: string) => {
    loadBar.style.width = `${pct}%`;
    loadStatus.textContent = msg;
  };

  // ---------------------------------------------------------------
  // CAPTURE MODE — `?capture=1`
  //
  // There is no GPU in the build sandbox, but Chromium runs here with WebGL2 through
  // ANGLE/SwiftShader, which lets the real scene be rendered and inspected as stills
  // (see tools/render_shots.mjs). Software rasterisation of this scene at full quality
  // exhausts the sandbox's ~2 GB before the first frame, so capture mode strips the
  // passes that cost the most and contribute least to judging GEOMETRY, MATERIAL and
  // LAYOUT: shadows, post-processing and the high pixel ratio.
  //
  // What capture mode is good for: is anything inside-out, buried, floating, missing,
  // mis-scaled, wrongly coloured, or tiling visibly.
  // What it is NOT good for: judging the final look, or measuring FPS. It is software.
  // ---------------------------------------------------------------
  const CAPTURE = new URLSearchParams(window.location.search).has('capture');
  /* RENDERS MUST MATCH THE GAME.
   *
   * Capture mode forces pixelRatio 1 so software rasterisers survive it, which means every
   * render I judged this work on was drawn at HALF the resolution of the game on a retina
   * panel — the exact difference the user spotted and I did not. ?dpr=2 makes a capture draw
   * at the resolution the real client uses, so what gets reviewed is what ships. */
  const CAPTURE_DPR = Number(new URLSearchParams(window.location.search).get('dpr') || 0);

  // 1. WebGL2 Renderer, Scene & Camera
  // stencil: false is deliberate. three asks for a packed depth-stencil buffer by default,
  // and Chrome's ANGLE/D3D11 path on this machine cannot provide one headlessly — it fails
  // with "OES_packed_depth_stencil support is required" and no context is created at all.
  // Nothing in the world or the PostFX chain uses the stencil buffer (verified: no
  // stencilWrite/mask anywhere), so asking for it only loses the GPU for offline renders.
  const renderer = createRenderer();
  renderer.domElement.id = 'three-canvas';
  renderer.setPixelRatio(
    CAPTURE ? (CAPTURE_DPR > 0 ? CAPTURE_DPR : 1) : Math.min(window.devicePixelRatio, 2)
  );
  renderer.setSize(window.innerWidth, window.innerHeight);
  // PCFSoftShadowMap was REMOVED in three r186 for WebGPU; on WebGL it now maps to
  // PCFShadowMap automatically and warns every load. Ask for the one that exists.
  // Shadows stay ON in capture mode. Turning them off (to save time under SwiftShader)
  // made the renders look flat and falsely made materials read as too dark, which sent
  // one round of "fixes" at the wrong problem.
  // ?shadows=0 boots with the shadow system off entirely. Comparing two page loads is the
  // only honest way to A/B shadows: flipping the flag at runtime leaves the materials
  // compiled with (or without) the shadow-sampling code, so the two frames come out
  // identical and "prove" that shadows do nothing.
  /* SHADOW-FREE LOOK: the fallback the user asked for, and the honest name for it.
   *
   * The pale dash grid on B12's roof survived a positive depth bias, a 0.2 m normal bias and a
   * pinned 4096 map, so rather than keep tuning a mechanism that is not yielding, the world
   * can be lit with NO shadow map at all. The sun still does the modeling through the NORMAL;
   * what is lost is only the cast darkening. IN THIS BUILD SHADOW-FREE IS THE DEFAULT: no query
   * string needed, and ?shadows=1 brings the map back if it is ever wanted again. */
  const SHADOW_PARAM = new URLSearchParams(window.location.search).get('shadows');
  const SHADOWS_OFF = SHADOW_PARAM === null || SHADOW_PARAM === '0';
  renderer.shadowMap.enabled = !SHADOWS_OFF;
  /* PCF, because PCFSoftShadowMap does not exist in r186 and VSM does not work here.
   *
   * Tried in order: PCFSoft (removed in r186 — warns and falls back), VSM (renders its
   * depth+blur chain into a half-float target that this ANGLE/Vulkan path drops, and the
   * result was NO shadows at all), so plain PCF it is. The softness comes from the shadow
   * camera being tight enough that a 4x4 PCF kernel spans a believable penumbra. */
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  // 1.18 was blowing out every pale facade to pure white: the plaster colours measured off
  // footage were being lost in the highlight rolloff, which is a large part of why the whole
  // campus read as generic white boxes. 0.92 keeps the ivory visible.
  renderer.toneMappingExposure = 0.92;
  appEl.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xc6d4e2, 0.00105);

  // DEPTH PRECISION. This was near = 0.12 / far = 1600, a ratio of 13,300:1, which is the
  // textbook way to destroy a 24-bit depth buffer. Anything layered within a few tens of
  // millimetres — window glass behind a grille, a sign plate on a wall — could not be
  // resolved past ~30 m and the two surfaces fought, which is the flickering on the
  // windows. Raising near to 0.35 and pulling far in to 900 takes the ratio to 2,570:1,
  // a 5x improvement, with no visible loss on a first-person camera whose eye is 1.7 m up.
  const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.35, 900);

  // Natural North-Indian Afternoon Sun + Warm Ground Bounce Hemisphere Light
  // 1.15, not 0.8. The entrance faces north, so its whole forecourt sits in the
  // building's own shadow for most of the day — physically correct, but at 0.8 the
  // shaded wall rendered ~#6b5a52 where the stills measure ~#a3998d. Ambient bounce,
  // not sun, is what lights that face in the footage.
  // 1.9 + a full HDRI environment + a 2.45 sun blew every white wall to pure 255 and
  // killed soffit shadow. Sky fill now comes from the HDRI; the hemisphere light only
  // stands in for bounce off the ground.
  /* Bounce light is what is left when the cast shadows are switched off. Without a shadow map
   * a north-facing wall, an under-canopy court and open paving all receive the same sun term,
   * which flattens the world into stickers on a plane. 0.22 -> 0.42 of hemisphere (plus the
   * HDRI that is already in scene.environment) restores the vertical falloff that the shadow
   * map used to provide, at zero frame cost. */
  const HEMI_INTENSITY = Number(new URLSearchParams(location.search).get('hemi') ?? 0.42);
  const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x7c6a58, HEMI_INTENSITY);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff5e0, 2.35);
  /* Shadow distance is the single most visible realism parameter in an aerial frame.
   *
   * The map extends about 460 m from the origin (the sports ground, the hostels, and now
   * the whole 300 m city ring), but the shadow camera was 225 m square with a 540 m far
   * plane. Everything outside that square cast nothing, so the entire outer half of the
   * campus and all of the surrounding sector stood in flat unbroken sunlight and the world
   * read as pasted on. A 430 m square at 3072 px keeps ~0.28 m per texel, which is enough
   * for a building shadow at 200 m and still crisp at 20 m. */
  sunLight.position.set(-125, 178, 112);
  sunLight.castShadow = !SHADOWS_OFF;
  sunLight.shadow.mapSize.set(4096, 4096);
  /* A NEAR PLANE OF 10 m WAS EATING THE WALL SHADOWS.
   *
   * The light sits ~210 m from the campus, so a near plane 10 m in front of it clips nothing
   * the eye cares about — until the shadow camera is moved over the player. Then the box's
   * near plane can fall between a wall and the ground at its foot, the wall leaves the depth
   * map, and its shadow STARTS a few metres out into the open: a grey stain on clean paving
   * with no caster in frame. That is the artefact the user photographed twice.
   *
   * 1 m of near plane and 520 m of far plane keep every caster in the box for any position
   * the rig can take, and depth precision is not a concern at this scale (the whole campus
   * spans 25 m of depth in the shadow camera's own space). */
  sunLight.shadow.camera.near = 1;
  sunLight.shadow.camera.far = 520;
  /* TIGHTER, BECAUSE TEXELS ARE METRES.
   *
   * 860 m across at 4096 px is 21 cm per shadow texel: wider than a palm trunk, wider than
   * a window ledge. That is why shadows read as grey smudges with hard, blocky edges no
   * matter what the bias says. The map is drawn once and frozen, so resolution costs VRAM
   * and nothing else — 380 m across at 4096 is 9 cm per texel, which resolves a trunk, a
   * parapet, a tank leg and a person. The city ring outside 190 m loses its cast shadows;
   * at that distance its own geometry is a silhouette anyway. */
  const sc = 190;
  sunLight.shadow.camera.left = -sc;
  sunLight.shadow.camera.right = sc;
  sunLight.shadow.camera.top = sc;
  sunLight.shadow.camera.bottom = -sc;
  /* THE LINE THAT WAS MISSING, AND WHY THERE WERE NO SHADOWS.
   *
   * `left/right/top/bottom` are just fields on an OrthographicCamera: they do nothing until
   * `updateProjectionMatrix()` is called. three's shadow pass calls `updateMatrices()`,
   * which moves and orients the camera but does NOT recompute the projection, so the shadow
   * camera kept its default frustum — a 10 x 10 m box, 500 m long, centred on the light's
   * line of sight. Everything outside that sliver of the campus was outside the shadow map,
   * which is why the whole world was lit as if the sun had no shadows at all and the only
   * dark patches on the ground were the macro-variation shader's fake ones. */
  sunLight.shadow.camera.updateProjectionMatrix();
  /* PETER-PANNING: the shadows were detaching from their casters.
   *
   * The shadow camera covers 860 m across, so one shadow texel is ~0.28 m. A depth
   * `bias` is measured in NDC depth units, and at a 900 m far plane -0.00045 is ~0.4 m of
   * depth — a constant offset that shoves every shadow sideways along the light direction,
   * which is why canopy shadows sat away from their trunks and rooflines dropped their
   * contact shadow onto the ground. `normalBias` is in world units along the surface
   * normal, so it kills the acne without moving the shadow: tiny depth bias, real
   * normal bias, and a soft PCF kernel so the edge reads as penumbra rather than a step. */
  /* SHADE HAS TO LOOK LIKE SHADE.
   *
   * A directional light's `shadow.intensity` is how much of the light a shadowed fragment
   * loses: the default 1.0 makes shade pure unlit surface, which in a scene lit by sun + HDRI
   * + hemisphere reads as a heavy black blob with no light in it at all — the "hanging dark
   * shadow" look. Real outdoor shade keeps ~35% of the sun through skylight and bounced
   * light, so the contact is visible without the patch going to mud. */
  /* SHADE STRENGTH IS THE KNOB THE USER KEEPS SEEING, so it is addressable from the URL:
   * `?shint=0.4` is the numeric way to ask "which of these patches is the shadow map drawing"
   * without editing anything. The default has to sit low enough that crown shade reads as
   * shade on a lawn; where exactly that is cannot be settled from a still of one frame. */
  sunLight.shadow.intensity = Number(
    new URLSearchParams(location.search).get('shint') ?? 0.55,
  );
  /* DEPTH BIAS IS AN A/B KNOB, because a NEGATIVE bias trades peter-panning for acne.
   *
   * -0.00005 was chosen to pull shade back against its caster, and at a 38 degree sun over
   * this 190 m / 4096 map (9 cm per texel) a negative depth bias on a large flat lawn lets
   * a shadow test fail across a wide band at a grazing angle: a soft grey smudge with no
   * caster anywhere in frame. Whether that is what is actually happening on the lawn cannot
   * be settled by reading the code, so both numbers are addressable from the URL and the
   * question gets answered with two frames and a diff. */
  /* DEFAULT BIAS IS NOW POSITIVE.
   *
   * It sat at -0.00005, which pulls shade back against its caster but also lets the depth
   * comparison fail on a large flat receiver at a grazing angle — the technical name for a
   * grid of pale dashes on a roof. A small positive bias can only push a shadow slightly
   * away from its caster, and the penetration it trades against is invisible at contact
   * where the normal bias already holds the shade in place. */
  sunLight.shadow.bias = Number(
    new URLSearchParams(location.search).get('shbias') ?? 0.0002,
  );
  /* A NORMAL BIAS OF 0.14 m IS 1.5 SHADOW TEXELS — THAT IS A GAP UNDER A WALL.
   *
   * Normal bias pushes the sampled point along the surface normal to avoid acne, but on a
   * VERTICAL wall it pushes the lookup sideways, which detaches the shade from the wall's own
   * base. 0.06 m is under one texel at 9 cm/texel: enough to kill acne, not enough to open a
   * gap you can see. */
  /* 0.06 m WAS UNDER ONE TEXEL AND STILL PRODUCED ACNE ON FLAT PALE RECEIVERS.
   *
   * Normal bias is measured along the surface normal in world units, so on a roof facing
   * the sun it lifts the sample clear of the depth it is compared against; too little and
   * the roof prints its own texel grid. 0.2 m stays well below the gap threshold that shows
   * under walls (that was 0.14 m at the old texel size, and the roof is the surface that
   * actually needs the lift). */
  sunLight.shadow.normalBias = Number(
    new URLSearchParams(location.search).get('shnb') ?? 0.2,
  );
  // Penumbra width and blur quality. 8 samples is the point where the kernel stops
  // banding on a 4096 map; radius is in texels, so this is a ~35 cm half-penumbra at 9 cm
  // per texel, which is what an afternoon sun through trees actually looks like.
  // Only VSM reads `radius`/`blurSamples`; on PCF they are inert (the kernel is fixed at
  // 4x4 taps). Kept so switching the type back to VSM after its ANGLE problem is fixed is a
  // one-line change rather than a rediscovery.
  sunLight.shadow.radius = 4;
  sunLight.shadow.blurSamples = 8;
  /* THE SHADOW CAMERA STAYS OVER THE PLAYER.
   *
   * A directional light's shadow is an orthographic box around the LIGHT'S TARGET, and that
   * target was the world origin — so the 380 m box covered the campus centre and nothing
   * else, and 200 m out (the hostels, the sports ground, the wire) there was no shadow map
   * coverage at all: flat, evenly lit ground under every tree. The light and its target are
   * now parented to a group that follows the camera in fixed steps, so the box is always
   * centred on what is actually being looked at. Stepping by whole shadow texels (0.2 m)
   * keeps the texel grid still relative to the world, which is what stops shadow edges
   * crawling as you fly. */
  const sunRig = new THREE.Group();
  scene.add(sunRig);
  scene.add(sunLight.target);
  sunRig.add(sunLight);
  /* THE MAP MUST BE REDRAWN WHENEVER THE BOX MOVES.
   *
   * A frozen shadow map is only valid for the frustum it was rendered with. Sliding the
   * shadow camera without redrawing leaves every lookup sampling a map of somewhere else,
   * which puts shadows at an angle nothing in the frame could have cast — the "floating"
   * look again, this time with the map working perfectly. So a move dirties the map, and a
   * stationary camera costs nothing. 1 m steps keep it cheap while flying.
   */
  let sunRigX = Number.NaN;
  let sunRigZ = Number.NaN;
  const followSun = (): boolean => {
    const step = 1;
    const x = Math.round(camera.position.x / step) * step;
    const z = Math.round(camera.position.z / step) * step;
    if (x === sunRigX && z === sunRigZ) return false;
    sunRigX = x;
    sunRigZ = z;
    sunRig.position.set(x, 0, z);
    sunLight.target.position.set(x, 0, z);
    sunLight.target.updateMatrixWorld();
    return true;
  };


  // 2. Initialize Anti-Tiled PBR Materials & HDRI Sky
  setProgress(16, 'Initializing anti-tiled PBR grass, pavers, dark mullioned windows & brick...');
  const sfx = new SoundFX();
  const mats = new MaterialLibrary(renderer);
  mats.init();
  mats.labelAll();
  /* THE WINDOWS THAT GLOW AT NIGHT.
   *
   * Registered once, here, rather than discovered by traversing a merged world later: the
   * static merge collapses thousands of window boxes into a few batch materials, and there is
   * no reliable way to ask a merged batch "which of your faces were windows". These four are
   * the window materials by construction, so this list cannot drift.
   */
  /* EVERY OPENING ON EVERY BLOCK, one shared texture, one intensity. `weight` is how much
   * brighter than the surface behind it the piece is: the pane itself is 1, the recess behind
   * it and the transom strips are dimmer because they are seen at an angle and partly
   * occluded, and the deep shopfront reveal is dimmer again. */
  mats.registerOpeningMaterial(mats.mullionedWindowDark, 1.0);
  mats.registerOpeningMaterial(mats.glazingDarkRecess, 0.55);
  mats.registerOpeningMaterial(mats.glassWindow, 1.0);
  mats.registerOpeningMaterial(mats.glassCurtainBlue, 0.92);
  mats.registerOpeningMaterial(mats.glazingBlueTint, 0.9);
  mats.registerOpeningMaterial(mats.darkBrownTrim, 0.16);
  /* THE WALLS THEMSELVES, at very low weight.
   *
   * A block at night is not a black box with bright holes: the render between and beside its
   * windows is washed by the light that leaves them, and that wash is most of what makes the
   * facade read as lit rather than as a silhouette with stickers on it. The weight is low and
   * the pane texture is suppressed below 0.3, so walls get a flat warm lift and glazing gets
   * the lit-room pattern. */
  mats.registerWallGlowMaterial(mats.renderTan, 0.14);
  mats.registerWallGlowMaterial(mats.whitePlaster, 0.12);
  mats.registerWallGlowMaterial(mats.redBrick, 0.10);
  mats.registerWallGlowMaterial(mats.windowSurround, 0.10);
  /* THE ROADS — THE CARRIAGEWAYS ONLY.
   *
   * Bricks and pavers were in this list for one build and it was wrong in a way a still can
   * show immediately: a broad paver disc (Lal Chowk) is one material on one plane, so the whole
   * circle lit up as a single warm pool with a hard edge — a floodlight, which is the one thing
   * the brief rules out. Asphalt and the concrete road slabs are linear, they are what the
   * buildings' light actually falls on, and they carry a grain that stops the wash reading as
   * a gradient. Pavers and brick stay dark, which is also correct: they are in the shadow of
   * whatever is beside them. */
  mats.registerRoadMaterial(mats.roadAsphalt);
  mats.registerRoadMaterial(mats.concreteRoadSlab);

  /* A GENERATED SKY, LIT BY THE SAME SUN AS THE SCENE.
   *
   * The HDRI is still what lights the surfaces (image-based lighting needs a real
   * environment), but the sky you LOOK at is now drawn from the sun's own direction, with a
   * drifting cloud deck whose sunward side is warm and whose shaded side is grey. A frozen
   * photograph of someone else's sky was the last thing in the frame that could not react to
   * the lighting at all. */
  const sky = new SkyDome();
  scene.add(sky.mesh);
  const sunDir = new THREE.Vector3();

  const rgbeLoader = new RGBELoader();
  let dayEnvTex: THREE.DataTexture | null = null;
  let sunsetEnvTex: THREE.DataTexture | null = null;
  try {
    setProgress(34, 'Loading Poly Haven Pure-Sky HDRI lighting environments...');
    const [dayHdr, sunHdr] = await Promise.all([
      rgbeLoader.loadAsync(assetUrl('game-assets/textures_hdri/citrus_orchard_road_puresky_1k.hdr')),
      rgbeLoader.loadAsync(assetUrl('game-assets/textures_hdri/belfast_sunset_puresky_1k.hdr'))
    ]);
    dayHdr.mapping = THREE.EquirectangularReflectionMapping;
    sunHdr.mapping = THREE.EquirectangularReflectionMapping;
    dayEnvTex = dayHdr;
    sunsetEnvTex = sunHdr;
    // The HDRI is the ENVIRONMENT (it lights the surfaces); the sky you see is the dome.
    scene.background = null;
    scene.environment = dayEnvTex;
    scene.environmentIntensity = 0.35;
  } catch {
    scene.background = new THREE.Color(0x9ec5e8);
  }

  // 3. Load Poly Haven CC0 3D Furniture & Prop Prototypes
  const physics = new WalkableWorldPhysics();
  const props = new PropLibrary(mats, physics);
  setProgress(56, 'Loading 3D classroom desks, library shelves, workshop vices & bank fixtures...');
  await props.loadAll((msg) => setProgress(62, msg));

  // 4. Construct Photo-Vetted Campus Buildings, Exit Roads, Library Portal & IOB Bank Branch
  setProgress(82, 'Constructing photo-vetted 1969 red-brick bays, IOB Bank, Library & Exit Roads...');
  const destruction = new DestructionSystem(scene, sfx);
  const kit = new BuildingKit(mats, destruction, physics);
  const campusBuilder = new CampusBuilder(kit, props);
  campusBuilder.build(scene);

  // 4b. Swap the hand-drawn canvas materials for real photoscanned PBR, then re-UV the
  // whole world in metres so one tile spans a known distance on every face. This is
  // asynchronous and failure-tolerant: if a texture 404s the canvas material simply stays.
  setProgress(90, 'Applying photoscanned PBR materials (albedo / normal / roughness)...');
  const pbr = new PbrLibrary(renderer);
  const pbrCount = await pbr.loadAll();
  if (pbrCount > 0) {
    const swapped = pbr.applyToLibrary(mats as unknown as Record<string, unknown>);
    const tagged = pbr.applyTagged(scene);
    const retiled = retileScene(scene, pbr);
    // eslint-disable-next-line no-console
    console.log(
      `[pbr] ${pbrCount} sets, ${swapped.length}/${Object.keys(MATERIAL_TO_TEXTURE).length} library materials, ${tagged} tagged materials, ${retiled} meshes re-UV'd`
    );
  }

  /* 4c. COLLAPSE THE STATIC CAMPUS.
   *
   * This is the fix for "the game feels like 10 fps". The campus is built object by object —
   * a sill here, a grille bar there — and by the time it is finished there are tens of
   * thousands of tiny meshes, none of which ever moves. Merging them by material after the
   * PBR re-UV pass (which is the last thing that needs per-mesh geometry) turns that into a
   * few hundred draw calls. It has to run AFTER retileScene and BEFORE the physics/player is
   * built, so the walkable surfaces are registered against final geometry.
   */
  setProgress(93, 'Merging static geometry (this is what fixes the frame rate)...');
  try {
    mergeStaticWorld(scene);
    /* The merge replaces every material with a per-family clone, so the night registries are
     * re-pointed at the clones that are actually drawing the world. Without this, only the
     * handful of surfaces whose material happened to be unique lit up after dark. */
    mats.adoptMergedMaterials(scene);
    /* NORMAL-MAP STRENGTH, SET ONCE THE MATERIAL SET IS COMPLETE.
     *
     * `?nmul=` scales every normal map in the world (0 = flat, 1 = as authored). See
     * PbrTextures.apply for the actual fix: the scan pass used to overwrite every authored
     * `normalScale` with 0.85, which turned the trowel-lobed plaster normal map into a grid of
     * pale dashes on large flat roofs under a low sun. */
    mats.collectMaterials();
    /* Applied to the SCENE, not to the library: the static merge clones materials per batch,
     * so scaling only the library's own materials moves no pixel at all (measured). */
    /* With the authored normal strength respected upstream (see PbrTextures.apply), the
     * global multiplier is no longer doing the fix - it defaults to 1.0 and is only a knob
     * for judging relief in the browser: `?nmul=0` flat, `?nmul=2` double. */
    mats.setNormalMul(Number(new URLSearchParams(location.search).get('nmul') ?? 1), scene);
    if (new URLSearchParams(location.search).get('flat') === '1') mats.stripRelief(scene);
    if (new URLSearchParams(window.location.search).get('tod') === 'night') mats.setNightGlow(1);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[perf] static merge failed, continuing with unmerged world', err);
  }

  /* 4d. SHADOW COVERAGE.
   *
   * `castShadow` defaults to false, and the builders only set it where they thought about
   * it — so rooftop tanks, AC units, parapets and ledges cast nothing, which is precisely
   * the "shadows are floating" report: the objects are lit, the roof under them is clean,
   * and there is no contact anywhere. This runs after the merge (flags only, no geometry)
   * and then dirties the frozen shadow map so it is redrawn with everything in it. */
  try {
    const cov = enableWorldShadows(scene);
    // eslint-disable-next-line no-console
    console.log(`[shadow] coverage: +${cov.casters} casters, +${cov.receivers} receivers`);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[shadow] coverage pass failed', err);
  }

  // 5. Walkable Multi-Floor Player Controller (Zero Floating Gun!)
  setProgress(96, 'Calibrating flush ramps, staircases & walkable 2nd-floor overpass physics...');
  const player = new PlayerSandboxController(camera, scene, renderer.domElement, physics);

  // 6. Part 2 — Weapons, hands and destruction hookup
  setProgress(98, 'Arming first-person hands & the 9-weapon loadout...');
  const weapons = new WeaponSystem({
    scene,
    camera,
    player,
    destruction,
    sfx,
    weaponBaseUrl: assetUrl('game-assets/weapons/realistic_guns'),
    worldRoot: scene,
    onState: (st) => {
      const ammoEl = document.getElementById('wpn-ammo');
      const nameEl = document.getElementById('wpn-name');
      if (ammoEl) ammoEl.textContent = `${st.ammo} / ${st.magazine}`;
      if (nameEl) nameEl.textContent = st.name;
      document.querySelectorAll<HTMLElement>('.mc-slot').forEach((el, i) => {
        el.classList.toggle('active', i === st.slot - 1);
      });
      const wpnBar = document.getElementById('weapon-bar');
      if (wpnBar) wpnBar.classList.toggle('reloading', st.reloading);
      const statusEl = document.getElementById('wpn-status');
      if (statusEl) statusEl.textContent = st.reloading ? 'RELOADING' : st.aiming ? 'AIMING' : '';
    }
  });
  await weapons.loadSlot(1);
  await weapons.select(1);

  // Track look delta for weapon sway (the controller owns the actual look)
  let lookPrevX = 0;
  let lookPrevY = 0;
  document.addEventListener('mousemove', (e) => {
    lookPrevX = e.movementX;
    lookPrevY = e.movementY;
  });

  if (new URLSearchParams(location.search).has('perf')) attachPerfOverlay(renderer);

  // 7. Post-processing — baked-quality AO, bloom, vignette, filmic tone mapping
  // CAPTURE MODE DOES NOT BUILD THE COMPOSER AT ALL.
  //
  // Two attempts failed before this one:
  //   - `postFx.setEnabled(false)` disables EVERY pass including the render pass, so the
  //     composer composited an empty buffer and the canvas came out pure black.
  //   - tier 'low' still runs N8AO (4 samples + denoise), and that alone is enough to
  //     kill the renderer process under SwiftShader on this 2 GB box.
  //
  // So capture mode renders straight to the canvas and keeps the renderer's own ACES
  // tone mapping (PostFX normally clears it to avoid double tone mapping). No AO, no
  // bloom, no vignette, no SMAA — none of which help judge geometry, material or layout.
  // PostFX is NOT capture-only-skipped any more. Offline captures are how this world gets
  // judged, and rendering without N8AO made every render look flatter than the live game.
  const postFx = new PostFX({ renderer, scene, camera, tier: 'high' });

  /* --------------------------------------------------------------- frame governor
   * The world is merged (see StaticMerge) so geometry is no longer the cost: the frame is
   * per-pixel work — AO, the bloom chain, SMAA, the shadow map — multiplied by the device
   * pixel ratio. That product is what makes the game feel like 10 fps on a laptop panel
   * that reports 1.5-2x. AdaptiveQuality measures the real frame time and drops resolution,
   * AO samples, SMAA and shadow resolution in steps until it holds ~60. A pinned tier can
   * be forced with ?quality=fast (or __ymcaWorld.quality('fast')) for A/B comparison. */
  /* QUALITY IS THE POINT, FRAME RATE IS THE CONSTRAINT.
   *
   * The first version of the governor traded the picture away to buy frames: it dropped to
   * 0.85 of native resolution, killed the antialiasing and halved the AO whenever the frame
   * went over budget. The user's verdict on that was immediate and correct — the game got
   * smooth and ugly. Visual quality is not a variable to bargain with; it is the thing being
   * built. So the governor now only ever steps down as far as 'balanced', 'fast' has to be
   * asked for explicitly, and the resolution floor is 1.0. The frame-rate work goes into
   * batching and draw calls instead — see StaticMerge.
   *
   * ?quality=auto (default) lets it move between high and balanced.
   * ?quality=fast is there for a machine that genuinely cannot hold 30, and is opt-in.
   */
  const QPARAM = new URLSearchParams(window.location.search).get('quality');
  const quality = new AdaptiveQuality(
    { renderer, postFx, sun: sunLight },
    QPARAM === 'fast' || QPARAM === 'balanced' || QPARAM === 'high'
      ? (QPARAM as 'fast' | 'balanced' | 'high')
      : 'high',
    // A capture that asked for a specific DPR keeps it: the governor must not silently
    // re-render a 2x review capture at 1x, which is how a blurry build passed review.
    CAPTURE ? (CAPTURE_DPR > 0 ? CAPTURE_DPR : 1) : null
  );
  // ?shmap=4096 pins the shadow map edge so the quality ladder cannot resize it mid-session.
  const SHMAP = Number(new URLSearchParams(window.location.search).get('shmap') ?? 0);
  if (SHMAP > 0) quality.pinShadow(SHMAP);
  if (CAPTURE) {
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
  }
  /* ONE exposure value, defined here and used everywhere.
   *
   * This used to be three literals in two places (1.18 twice, plus a preset that reset it),
   * and the last write always won -- so every "tuned" value was silently discarded. 1.18
   * blows pale plaster to pure white, which is why the campus read as generic white boxes
   * and why material colour changes made no visible difference. */
  const EXPOSURE = 0.78;
  renderer.toneMappingExposure = EXPOSURE;
  postFx?.tune({ exposure: EXPOSURE });

  // Time-of-day presets
  const presets: TimePreset[] = ['afternoon', 'sunset', 'night'];
  let presetIdx = 0;

  /* ---------------------------------------------------------------- shadow freeze
   * The sun never moves and the entire static world is merged and baked, so its shadow map is
   * IDENTICAL every frame — and it was being redrawn at the device pixel ratio of the shadow
   * camera every frame anyway. That is a second full pass over the scene: measured at 16 ms of
   * a 76 ms frame before the batching work, and once the frame is down to ~20 ms this is the
   * single largest remaining constant cost.
   *
   * So the map is drawn ONCE and then frozen. It is thawed when anything under the shadow
   * could have changed: a visible object moved, debris exists, the sun changed, or a prop was
   * spawned. A key press now costs one extra shadow pass, which nobody can perceive; the
   * steady state costs none. */
  let shadowsDirty = true;
  let shadowFreeze = true;
  /** Frames left to draw the shadow map unconditionally after a change. */
  let shadowWarm = 4;
  const thawShadows = (): void => {
    shadowsDirty = true;
    shadowWarm = 4;
  };
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  const applyTimePreset = (preset: TimePreset) => {
    if (preset === 'afternoon') {
      if (dayEnvTex) {
        scene.environment = dayEnvTex;
        // SHADOW CONTRAST. Every surface in this world is lit by sun + HDRI fill + a
        // hemisphere light, and the fill was strong enough that a surface in shadow was
        // barely darker than one in sun — the shadows were being drawn (verified by an
        // on/off A/B: 9% of the frame changes) but could not be seen. Dropping the fill and
        // raising the sun is what makes shade read as shade.
        scene.environmentIntensity = 0.52;
      }
      scene.fog = new THREE.FogExp2(0xc6d4e2, 0.00105);
      /* A LOWER AFTERNOON SUN, because shadow LENGTH is what makes a scene read as real.
       *
       * At 46 degrees the shadows were as long as their casters were tall — short stubs
       * under a roof, and nothing at all across an open lawn, so objects looked like they
       * were resting on a photograph rather than in a place. 27 degrees roughly doubles
       * every shadow, drags them across the ground toward the camera, and gives the warm
       * raking light the reference footage has at that hour. */
      sunLight.color.setHex(0xffeed2);
      sunLight.intensity = 2.9;
      sunLight.shadow.intensity = Number(new URLSearchParams(location.search).get('shint') ?? 0.55);
      sky.set({
        sunDir: sunDir.set(-150, 150, 120).normalize(),
        daylight: 1,
        cloudCover: 0.52,
        cloudScale: 3.0,
        horizon: new THREE.Color(0xd3dde6),
        zenith: new THREE.Color(0x5f95cd),
        sunColor: new THREE.Color(0xffe6bd)
      });
      scene.background = null;
      /* 38 DEGREES, NOT 27.
       *
       * I lowered the sun to 27 to lengthen shadows, and that is exactly what produced the
       * latest complaint: a 12 m crown at 27 degrees throws its shadow 22 m sideways, so the
       * shade lands in the middle of an empty lawn with its tree nowhere near it — a large
       * soft blob with no caster in sight, i.e. "floating". At 38 degrees the throw is ~13 m
       * and a canopy's shade reads as sitting under and just beside its own tree, which is
       * what dappled campus shade actually looks like. Long is not the same as real. */
      sunLight.position.set(-150, 150, 120);
      hemiLight.color.setHex(0xe0f2fe);
      hemiLight.groundColor.setHex(0x7c6a58);
      hemiLight.intensity = 0.16;
      mats.setNightGlow(0);
      renderer.toneMappingExposure = EXPOSURE;
      destruction.applyTimeOfDayLights(0.05);
      todEl.textContent = '☀ Afternoon';
    } else if (preset === 'sunset') {
      if (sunsetEnvTex) {
        sky.set({
        sunDir: sunDir.set(-260, 46, 190).normalize(),
        daylight: 0.55,
        cloudCover: 0.62,
        cloudScale: 3.4,
        horizon: new THREE.Color(0xe9a875),
        zenith: new THREE.Color(0x4a5f96),
        sunColor: new THREE.Color(0xffb066)
      });
      scene.background = null;
        scene.environment = sunsetEnvTex;
        scene.environmentIntensity = 0.48;
      } else {
        scene.background = new THREE.Color(0xd97746);
      }
      scene.fog = new THREE.FogExp2(0xd49a7e, 0.0012);
      sunLight.color.setHex(0xff9e5e);
      sunLight.intensity = 1.65;
      sunLight.shadow.intensity = Number(new URLSearchParams(location.search).get('shint') ?? 0.55);
      sunLight.position.set(-220, 48, 60);
      hemiLight.color.setHex(0xffd9b8);
      hemiLight.groundColor.setHex(0x6b5544);
      hemiLight.intensity = 0.5;
      mats.setNightGlow(0.22);
      renderer.toneMappingExposure = 1.0;
      destruction.applyTimeOfDayLights(0.55);
      todEl.textContent = '🌇 Golden Sunset';
    } else {
      sky.set({
        sunDir: sunDir.set(80, 140, -90).normalize(),
        daylight: 0.08,
        cloudCover: 0.4,
        cloudScale: 3.2,
        horizon: new THREE.Color(0x1b2436),
        zenith: new THREE.Color(0x05070f),
        sunColor: new THREE.Color(0x8fa7d6)
      });
      scene.background = null;
      scene.environment = sunsetEnvTex || dayEnvTex;
      /* NIGHT IS LIT AS A WHOLE PLACE, NOT BY A FEW FITTINGS.
       *
       * The old night was one weak blue directional light, 0.16 of environment and a handful
       * of emissive lamp heads — so the darkest thing in the frame was every building, and
       * the only bright things were the fittings themselves. That is backwards: at night a
       * campus is a skyline of lit windows over streets washed by them, and the lamps are
       * barely visible. So:
       *   - a bit more environment, so surfaces keep their colour instead of crushing to
       *     blue-black (0.16 -> 0.42, still far below day);
       *   - a real hemisphere term, so up-facing ground and down-facing soffits differ, which
       *     is what stops a night frame looking like a flat blue photograph;
       *   - the window glow below, which is where all the visible brightness comes from.
       */
      /* IBL AT NIGHT IS THE DUSK HDRI, HEAVILY ATTENUATED — this is 0.5 of a real dusk sky.
       *
       * That is bright enough to fully light a pale eight-storey block, which is why one
       * building in the aerial read as floodlit while every dark-brick one stayed black. A
       * night sky contributes maybe a tenth of dusk, so the environment is dropped to a fifth
       * of its previous night value and the difference is made up by the windows and the wall
       * wash, which are the things that actually glow.
       */
      scene.environmentIntensity = 0.16;
      scene.fog = new THREE.FogExp2(0x0d1626, 0.00115);
      sunLight.color.setHex(0x8fb4e8);
      /* MOONLIGHT, AND ITS SHADE IS BARELY THERE.
       *
       * The sun is still the only shadow caster, so at night it doubles as a moon. At 0.5 with
       * the daytime shade strength it printed a hard black ellipse across the paving — the
       * "shadow blob" complaint again, at the wrong hour. The light comes down to 0.34 and the
       * shade to 0.22 of it, so a cast shadow is a faint cool dip rather than a hole, which is
       * what a campus at night actually shows under a moon. */
      sunLight.intensity = 0.34;
      sunLight.shadow.intensity = 0.22;
      sunLight.position.set(80, 140, -90);
      hemiLight.color.setHex(0x2a3d5c);
      hemiLight.groundColor.setHex(0x141a24);
      hemiLight.intensity = 0.55;
      renderer.toneMappingExposure = 1.05;
      // Every window on every block glows by the same amount, and the tube fittings fade up
      // with them instead of dominating the frame.
      mats.setNightGlow(1);
      destruction.applyTimeOfDayLights(1.0);
      todEl.textContent = '🌙 Night Lights';
    }
  };
  applyTimePreset('afternoon');
  thawShadows();

  // Wire UI Buttons & Keyboard Shortcuts
  const btnFly = document.getElementById('btn-fly')!;
  player.onFlyModeChange = (fly) => {
    modeEl.textContent = fly ? '🛸 Free-Fly' : '🚶 Walk';
    btnFly.classList.toggle('active', fly);
  };
  btnFly.addEventListener('click', () => player.toggleFlyMode());

  /* CHANGING THE TIME OF DAY MUST REDRAW THE SHADOW MAP.
   *
   * The map is frozen after boot, and moving the sun does not unfreeze it — so pressing T
   * (or clicking the button) gave you new lighting on top of the shadow map of the OLD sun.
   * Every shadow then sat somewhere its caster was not, at an angle nothing in the frame
   * could have produced. To the eye that is literally "shadows floating in the sky".
   * `thawShadows` marks it dirty for a few frames, which is enough to redraw it. */
  const cycleTod = () => {
    presetIdx = (presetIdx + 1) % presets.length;
    applyTimePreset(presets[presetIdx]);
    thawShadows();
  };
  document.getElementById('btn-tod')!.addEventListener('click', cycleTod);

  // Populate 14 Photo-Verified Landmark Teleport Bookmarks
  CAMPUS_LANDMARKS.forEach((lm) => {
    const btn = document.createElement('button');
    btn.className = 'tp-item';
    btn.innerHTML = `<strong>${lm.name}</strong><span class="sub">${lm.zone}</span>`;
    btn.addEventListener('click', () => {
      player.teleportTo(lm.pos, lm.lookAt);
      tpPanel.classList.remove('open');
      player.requestLock();
    });
    tpList.appendChild(btn);
  });

  const toggleTp = () => {
    const isOpen = tpPanel.classList.toggle('open');
    if (isOpen && document.pointerLockElement) {
      document.exitPointerLock();
    }
  };
  document.getElementById('btn-tp')!.addEventListener('click', toggleTp);

  // No hotbar in Part 1: weapon slots are added with the Part 2 weapon system,
  // so there is nothing to select here and no dead digit-key handling.
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyT') cycleTod();
    if (e.code === 'KeyM') toggleTp();
  });

  clickBanner.addEventListener('click', () => {
    tpPanel.classList.remove('open');
    player.requestLock();
  });
  renderer.domElement.addEventListener('click', () => {
    if (!player.isLocked && !tpPanel.classList.contains('open')) {
      player.requestLock();
    }
  });
  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === renderer.domElement;
    clickBanner.classList.toggle('hidden', locked);
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    postFx?.setSize(window.innerWidth, window.innerHeight);
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // Live 2D Minimap Renderer (Draws all verified roads, gates, buildings & player cone!)
  const mapWorldToMini = (wx: number, wz: number): [number, number] => {
    // Map world X [-210..+185] -> [0..212], Z [-132..+122] -> [0..154]
    const mx = ((wx + 210) / 395) * minimapCanvas.width;
    const my = ((wz + 132) / 254) * minimapCanvas.height;
    return [mx, my];
  };

  const renderMinimap = () => {
    const w = minimapCanvas.width;
    const h = minimapCanvas.height;
    mmCtx.fillStyle = '#182419';
    mmCtx.fillRect(0, 0, w, h);

    // Draw NH-44 & Campus Roads (highlighting Right-Side Exit Road & South Exit Road!)
    mmCtx.fillStyle = '#475569';
    const drawRoadRect = (x0: number, z0: number, x1: number, z1: number, color = '#64748b') => {
      const [p0x, p0y] = mapWorldToMini(x0, z0);
      const [p1x, p1y] = mapWorldToMini(x1, z1);
      mmCtx.fillStyle = color;
      mmCtx.fillRect(p0x, p0y, Math.max(2, p1x - p0x), Math.max(2, p1y - p0y));
    };
    drawRoadRect(WEST.highwayX - 16, -132, WEST.highwayX + 16, 122, '#334155'); // NH-44 Highway
    drawRoadRect(-200, -28, 167, -20, '#94a3b8');   // Main Campus Avenue
    drawRoadRect(WEST.roadWestX, -20, WEST.roadEastX, 118.5, '#cbd5e1'); // Right-Side West Road -> Gate 2!
    drawRoadRect(-193, 82, -84, 90, '#cbd5e1');      // Gate 2 driveway!
    drawRoadRect(-178, 111, 167.5, 118.5, '#cbd5e1'); // Continuous South Perimeter Exit Road!
    drawRoadRect(160, -126, 167.5, 118.5, '#94a3b8'); // East Perimeter Exit Road -> Gate 3!
    drawRoadRect(-58, -20, -51, 78, '#64748b');       // Shakuntalam Road
    drawRoadRect(33, -82, 40.5, 103, '#64748b');      // LBS / Workshop Road

    // Draw Verified Buildings B01..B23
    for (const b of VERIFIED_BUILDINGS_2026) {
      const [x0, z0, x1, z1] = b.rect;
      const [p0x, p0y] = mapWorldToMini(x0, z0);
      const [p1x, p1y] = mapWorldToMini(x1, z1);
      if (b.id === 'B01') mmCtx.fillStyle = '#244a26';
      else if (b.id === 'B13') mmCtx.fillStyle = '#2563eb'; // Highlight IOB Bank & ATM in blue!
      else if (b.style === 'ymca_1969_brick') mmCtx.fillStyle = '#9f3b34';
      else if (b.style === 'cv_raman_modern') mmCtx.fillStyle = '#7c5d72';
      else if (b.style === 'lalitha_hostel') mmCtx.fillStyle = '#a38978';
      else mmCtx.fillStyle = '#cbd5e1';
      mmCtx.fillRect(p0x, p0y, Math.max(2, p1x - p0x), Math.max(2, p1y - p0y));
    }

    // Draw Gates G1..G4
    mmCtx.fillStyle = '#fbbf24';
    for (const g of VERIFIED_GATES) {
      const [gx, gy] = mapWorldToMini(g.pos[0], g.pos[1]);
      mmCtx.beginPath();
      mmCtx.arc(gx, gy, 2.8, 0, Math.PI * 2);
      mmCtx.fill();
    }

    // Draw Player Position & View Cone
    const [px, py] = mapWorldToMini(camera.position.x, camera.position.z);
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const ang = Math.atan2(dir.z, dir.x);

    mmCtx.save();
    mmCtx.translate(px, py);
    mmCtx.rotate(ang);
    mmCtx.fillStyle = 'rgba(251, 191, 36, 0.28)';
    mmCtx.beginPath();
    mmCtx.moveTo(0, 0);
    mmCtx.arc(0, 0, 14, -0.45, 0.45);
    mmCtx.closePath();
    mmCtx.fill();

    mmCtx.fillStyle = '#facc15';
    mmCtx.beginPath();
    mmCtx.arc(0, 0, 3.2, 0, Math.PI * 2);
    mmCtx.fill();
    mmCtx.restore();
  };

  // Exact Photo-Vetted Building & Road Zone Resolver
  const resolveVerifiedZone = (x: number, yFeet: number, z: number): string => {
    if (x >= 22 && x <= 32 && z >= -35 && z <= -10 && yFeet > 3.0) {
      return 'LBS Admin 2nd-Floor Road Overpass Bridge';
    }
    if (x >= -150 && x <= -118 && z >= 66 && z <= 81) {
      if (x > -126.5) return 'Inside: Indian Overseas Bank 24x7 ATM & CDM';
      return 'Inside: Indian Overseas Bank (IFSC: IOBA0001466)';
    }
    for (const b of VERIFIED_BUILDINGS_2026) {
      const [x0, z0, x1, z1] = b.rect;
      if (x >= x0 - 1.5 && x <= x1 + 1.5 && z >= z0 - 1.5 && z <= z1 + 1.5) {
        const inside = x >= x0 && x <= x1 && z >= z0 && z <= z1 && b.floors > 0;
        if (inside && yFeet > 3.2) return `${b.shortLabel} (Upper Floor)`;
        if (inside) return `Inside: ${b.name}`;
        return b.name;
      }
    }
    if (x < WEST.wallX) return 'NH-44 Mathura Road & Delhi Metro Violet Line';
    if (x >= WEST.roadWestX && x <= WEST.roadEastX && z >= -20 && z <= 111) {
      return 'West Perimeter Road (Gate 1 → Gate 2 Exit)';
    }
    if (z >= 102 && z <= 112 && x >= -165 && x <= 168) {
      return 'South Perimeter Exit Road (→ Gate No. 2)';
    }
    if (x < -154 && Math.abs(z - -24) < 10) return 'YMCA MOB Golden Jubilee Gate (G1)';
    if (x < -156 && Math.abs(z - 86) < 8) return 'Gate No. 2 (SW Exit & Silent Genset)';
    if (Math.abs(z - -24) < 7 && x >= -154 && x <= 166) return 'Main Campus Entrance Avenue';
    return 'JCBUST YMCA Campus Sector-6 Grounds';
  };

  setProgress(100, 'YMCA Faridabad Photo-Vetted Part 1 Ready!');
  window.setTimeout(() => {
    loadScreen.classList.add('hidden');
    clickBanner.classList.remove('hidden');
  }, 180);

  // Build the 9-slot hotbar from WEAPONS so the HUD can never drift from the data
  const hotbarEl = document.getElementById('mc-hotbar');
  if (hotbarEl) {
    hotbarEl.innerHTML = WEAPONS.map(
      (w) =>
        `<div class="mc-slot${w.slot === 1 ? ' active' : ''}" data-slot="${w.slot}">` +
        `<span class="slot-num">${w.slot}</span>` +
        `<span class="slot-lbl">${w.short}</span></div>`
    ).join('');
    hotbarEl.querySelectorAll<HTMLElement>('.mc-slot').forEach((el) => {
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        void weapons.select(Number(el.dataset.slot));
      });
    });
  }

  (window as unknown as Record<string, unknown>).__ymcaWorld = {
    scene,
    camera,
    renderer,
    player,
    physics,
    props,
    weapons,
    postFx,
    pbr,
    THREE,
    // Live tuning hooks: __ymcaWorld.grade(false) drops the grade pass without a rebuild,
    // which is how a suspect pass gets isolated in one render instead of one commit.
    grade: (on: boolean) => postFx?.setGrade(on),
    captureMode: CAPTURE,
    // Frame-rate governor. 'auto' hands control back to it; a tier name pins it.
    //   __ymcaWorld.quality('fast')   __ymcaWorld.quality('auto')
    quality: (t: 'high' | 'balanced' | 'fast' | 'auto') => quality.set(t),
    // Thaw the shadow map (for a screenshot, or after moving something by hand).
    // Presets the sky/sun the way the T key does, so a capture can be taken under the real
    // lighting of a given time of day instead of whatever the boot default happens to be.
    // Ground identification: raycast down at (x,z) and report what is actually rendered
    // there. Guessing at materials blind is how a "grass is too bright" fix can land on a
    // material that no pixel in the frame uses.
    probe: (x: number, z: number) => {
      const ray = new THREE.Raycaster(new THREE.Vector3(x, 200, z), new THREE.Vector3(0, -1, 0));
      return ray.intersectObjects(scene.children, true).slice(0, 5).map((h) => {
        const o = h.object as THREE.Mesh;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        return {
          y: +h.point.y.toFixed(3),
          name: o.name || '(unnamed)',
          geo: o.geometry?.type,
          mat: mats.map((m: any) => `${m?.name || m?.type}${m?.color ? '#' + m.color.getHexString() : ''}`).join(',')
        };
      });
    },
    // Camera-ray probe: what is drawn at a given point of the screen. The downward probe
    // says which plane is geometrically there; this says which one we are LOOKING at, which
    // after merging is not always the same answer.
    probeScreen: (ndcX: number, ndcY: number) => {
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);
      return ray.intersectObjects(scene.children, true).slice(0, 4).map((h) => {
        const o = h.object as THREE.Mesh;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        return {
          d: +h.distance.toFixed(1),
          cast: o.castShadow,
          recv: o.receiveShadow,
          inst: (o as unknown as THREE.InstancedMesh).count ?? 0,
          geo: o.geometry?.type,
          tris: o.geometry?.index ? o.geometry.index.count / 3 : o.geometry?.attributes.position.count / 3,
          mat: mats.map((m: any) => `${m?.name || m?.type}${m?.color ? '#' + m.color.getHexString() : ''}`).join(',')
        };
      });
    },
    // Is the sun's shadow map actually being drawn, and what does it think it is drawing?
    /** Draw calls for one composer frame with the shadow pass live vs frozen. If the two
     *  numbers match, the shadow map is not being drawn and no shadow can exist. */
    /** Right now, before anything else runs, is there an allocated shadow map? If the boot
     *  frame missed it, every frame after it has no shadows however the flags are set. */
    mapReady: () => !!sunLight.shadow.map,
    /** Every material currently emitting, with its name and whether it has a glow map. This is
     *  how a "which of these white patches is a lit window" question gets an answer instead of
     *  a guess from the frame. */
    emissiveAudit: () => {
      const out: string[] = [];
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const list = Array.isArray(m.material) ? m.material : [m.material];
        list.forEach((mm) => {
          const s2 = mm as THREE.MeshStandardMaterial;
          if (!s2 || !s2.emissive) return;
          if ((s2.emissiveIntensity ?? 0) <= 0.02) return;
          const key = `${s2.name || '(anon)'} i=${(s2.emissiveIntensity ?? 0).toFixed(2)} col=${s2.emissive.getHexString()} map=${s2.emissiveMap ? 'yes' : 'NO'}`;
          if (!out.includes(key)) out.push(key);
        });
      });
      return out;
    },
    /* DOES THE SHADOW MAP ACTUALLY CONTAIN ANYTHING?
     *
     * Every "the shadow is missing" round so far has been argued from the colour frame, where
     * a floodlight mast with no visible shade and a shadow map that never drew look identical.
     * This reads the depth map's own pixels back and reports how much of it is nearer than the
     * far plane — a number that is 0 only when the pass genuinely wrote nothing.
     */
    shadowMapStats: () => {
      const rt = sunLight.shadow.map as unknown as THREE.WebGLRenderTarget | null;
      if (!rt) return { allocated: false };
      const prev = renderer.getRenderTarget();
      const W = rt.width, H = rt.height;
      const buf = new Uint8Array(W * H * 4);
      const prevType = renderer.shadowMap.type;
      renderer.setRenderTarget(rt);
      // Depth packed as RGBA (RGBADepthPacking) is in the COLOUR attachment, so read that.
      renderer.readRenderTargetPixels(rt, 0, 0, W, H, buf);
      renderer.setRenderTarget(prev);
      void prevType;
      let nonWhite = 0, sum = 0;
      for (let i = 0; i < buf.length; i += 4) {
        // Any packed depth has a red channel below 255; an untouched target is 255/255/255.
        if (buf[i] < 250) nonWhite++;
        sum += buf[i];
      }
      return { allocated: true, W, H, nonWhitePct: +(100 * nonWhite / (W * H)).toFixed(2), meanR: +(sum / (W * H)).toFixed(1) };
    },
    /* WHICH GROUND SURFACES RECEIVE SHADE. A lawn that casts, or a ground plane that does not
     * receive, is invisible in a still but explains an entire class of "the shadow is missing"
     * reports — so it is one call, not an afternoon of reading builders. */
    groundAudit: () => {
      const out: Record<string, { n: number; recv: number; cast: number; y: number }> = {};
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const list = Array.isArray(m.material) ? m.material : [m.material];
        list.forEach((mm) => {
          if (!mm) return;
          const key = mm.name || '(anon)';
          const e = (out[key] = out[key] || { n: 0, recv: 0, cast: 0, y: Infinity });
          e.n++; if (m.receiveShadow) e.recv++; if (m.castShadow) e.cast++;
          e.y = Math.min(e.y, m.position.y);
        });
      });
      return Object.keys(out)
        .filter((k) => out[k].y < 0.25)
        .map((k) => `${k} n=${out[k].n} recv=${out[k].recv} cast=${out[k].cast} y=${out[k].y.toFixed(2)}`);
    },
    /** Toggle the ground decal layer (patch / crack / oil / dust meshes). */
    /** Ambient occlusion on/off. The big soft dark patches under the tree line are either
     *  real shadows, ground decals, or AO smeared over a canopy footprint. */
    ao: (on: boolean) => {
      // INTENSITY, NOT `enabled`. The composer chain requires every pass to stay in it —
      // disabling the AO pass mid-chain leaves the composer compositing an empty buffer and
      // the frame comes out pure black (learned the hard way twice in this project).
      postFx.ao.configuration.intensity = on ? 1.35 : 0.0;
      return postFx.ao.configuration.intensity;
    },
    decals: (on: boolean) => {
      let n = 0;
      // A DECAL IS A MESH AT y ~ 0.02 WHOSE MATERIAL IS THE DECAL ATLAS. Several hundred of
      // them are merged by the static merge into one batch, so matching on the material is
      // the only way to find them again; `renderOrder` is not preserved through a merge.
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const mat = Array.isArray(m.material) ? m.material[0] : m.material;
        if (!mat) return;
        const isDecal =
          mat === mats.groundDecalMaterial ||
          (mat as THREE.MeshStandardMaterial).userData?.decal === true ||
          (m.userData as { decal?: boolean }).decal === true;
        if (isDecal) {
          m.visible = on;
          n++;
        }
      });
      return n;
    },
    shadowPassCost: () => {
      const out: Record<string, number> = {};
      const info = renderer.info;
      const run = () => {
        info.reset();
        info.autoReset = false;
        if (postFx && postFx.composer) postFx.composer.render();
        else renderer.render(scene, camera);
        const c = info.render.calls;
        info.autoReset = true;
        return c;
      };
      renderer.shadowMap.autoUpdate = true;
      renderer.shadowMap.needsUpdate = true;
      run();
      out.withShadowPass = run();
      renderer.shadowMap.autoUpdate = false;
      info.reset();
      out.frozen = run();
      return out;
    },
    /** TRUE shadow A/B. Turning `renderer.shadowMap.enabled` off is not enough: the
     *  materials keep their compiled shadow-sampling shaders until they are recompiled, so
     *  an A/B that only flips the flag compares two identical images and "proves" the
     *  shadows do nothing. This recompiles every material as well. */
    shadowAb: (on: boolean) => {
      renderer.shadowMap.enabled = on;
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mm) => { if (mm) (mm as THREE.Material).needsUpdate = true; });
      });
      renderer.shadowMap.needsUpdate = true;
      if (postFx && postFx.composer) postFx.composer.render();
      else renderer.render(scene, camera);
      if (postFx && postFx.composer) postFx.composer.render();
      else renderer.render(scene, camera);
      const gl = renderer.getContext();
      const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
      const buf = new Uint8Array(W * H * 4);
      gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, buf);
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const ctx = cv.getContext('2d')!; const img = ctx.createImageData(W, H);
      for (let y = 0; y < H; y++) img.data.set(buf.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
      ctx.putImageData(img, 0, 0);
      return { W, H, png: cv.toDataURL('image/png') };
    },
    shadowAudit: () => {
      let casters = 0;
      let instCasters = 0;
      let canopies = 0;
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        if (m.castShadow) casters++;
        if ((m as unknown as THREE.InstancedMesh).isInstancedMesh && m.castShadow) {
          instCasters++;
          if ((m.material as THREE.Material).name === '') canopies++;
        }
      });
      return {
        mapSize: sunLight.shadow.mapSize.toArray(),
        mapAllocated: !!sunLight.shadow.map,
        autoUpdate: renderer.shadowMap.autoUpdate,
        type: renderer.shadowMap.type,
        bias: sunLight.shadow.bias,
        normalBias: sunLight.shadow.normalBias,
        casters,
        instCasters,
        canopies,
        sun: sunLight.position.toArray(),
        target: sunLight.target.position.toArray(),
        targetInScene: scene.getObjectById(sunLight.target.id) !== undefined
      };
    },
    setTimeOfDay: (p: 'afternoon' | 'sunset' | 'night') => {
      applyTimePreset(p);
      renderer.toneMappingExposure = EXPOSURE;
    },
    /* Night is the one preset that has to be judged on feel rather than measured, so the two
     * numbers that decide it are adjustable at runtime: how bright the windows are, and how
     * much of the city glow the sky carries. */
    nightAudit: () => mats.nightAudit(),
    /** 0 = flat surfaces, 1 = authored relief. The roof-dash A/B. */
    normalMul: (k: number) => mats.setNormalMul(k),
    night: (t: number) => {
      mats.setNightGlow(t);
      return mats.nightGlow;
    },
    /* MOVE THE SUN BY HAND. The afternoon preset fixes the sun, so an A/B of "is this dark
     * patch a cast shadow" has to come from changing the light itself: raise the sun and a
     * real cast shadow shrinks toward its caster, while anything baked, decalled or
     * AO-driven stays exactly where it was. Two frames, one diff, no guessing. */
    setSun: (x: number, y: number, z: number) => {
      sunLight.position.set(x, y, z);
      /* The sky is a shader, and the sun DISC and the horizon glow in it are drawn from the
       * same vector as the light. Moving only the light leaves a bright disc in the sky
       * where the sun no longer is, which silently poisons any A/B that reads the frame —
       * so the vector moves together and the sky's own uniform is updated with it. */
      const d = new THREE.Vector3(x, y, z).normalize();
      sunDir.copy(d);
      sky.set({ sunDir: d });
      sunRigX = Number.NaN;
      sunRigZ = Number.NaN;
      renderer.shadowMap.needsUpdate = true;
      return sunLight.position.toArray();
    },
    thawShadows: () => {
      thawShadows();
      renderer.shadowMap.needsUpdate = true;
    },
    shadowFreeze: (on: boolean) => {
      shadowFreeze = on;
      renderer.shadowMap.autoUpdate = !on;
      renderer.shadowMap.needsUpdate = true;
    },
    qualityState: () => ({
      tier: quality.tier,
      fps: +quality.fps.toFixed(1),
      dpr: renderer.getPixelRatio(),
      medianMs: quality.lastMedian,
      line: quality.describe()
    }),
    // Frame-timing probe. Returns the real cost of a rendered frame on whatever GPU the page
    // is running on, plus what the frame actually submitted: draw calls and triangles. This
    // is the number that decides whether the game feels like 10 fps, and it can only be read
    // on real hardware — a software rasteriser answers a different question.
    //   await __ymcaWorld.measure(180)  ->  { frames, avgMs, fps, p95Ms, drawCalls, tris }
    // Stop/resume the game loop's own work, so a bench measures one stage.
    hold: (on: boolean) => {
      HOLD = on;
    },
    /**
     * STAGE BENCH. Answers "which part of the frame costs 70 ms", which is the only way to
     * fix a frame rate instead of guessing at one: a scene this small (49 draw calls, 9k
     * triangles in view) cannot be geometry-bound, so the cost is either the compositor
     * (per-pixel), the CPU (per-object JS), or the driver stalling on uploads.
     *   await __ymcaWorld.bench()  ->  { none, scene, post, js }
     */
    bench: async (frames = 60) => {
      const run = (label: string, work: ((d: number) => void) | null) =>
        new Promise<number>((resolve) => {
          const t: number[] = [];
          let last = performance.now();
          let n = -1;
          HOLD = true;
          const tick = () => {
            const now = performance.now();
            if (n >= 0) t.push(now - last);
            last = now;
            n += 1;
            if (n < frames) {
              if (work) work(1 / 60);
              requestAnimationFrame(tick);
              return;
            }
            HOLD = false;
            const steady = t.slice(Math.floor(t.length / 3));
            steady.sort((a, b) => a - b);
            void label;
            resolve(+(steady[Math.floor(steady.length / 2)] ?? 0).toFixed(2));
          };
          requestAnimationFrame(tick);
        });

      const out: Record<string, number | string> = {};
      // WHICH GPU. Every number below is meaningless if the browser fell back to the
      // software rasteriser (SwiftShader), which it silently does when a hardware path is
      // unavailable — the frame cost then has nothing to do with the machine the player uses.
      out.gpu = (() => {
        try {
          const gl = renderer.getContext() as WebGL2RenderingContext;
          const ext = gl.getExtension('WEBGL_debug_renderer_info');
          return String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
        } catch {
          return 'unknown';
        }
      })();
      out.none = await run('none', null);
      // Report what the camera pass ACTUALLY SUBMITS, not what the scene contains: the scene
      // graph total counts hidden props and stuff behind the camera, and answering the wrong
      // question once already cost a round of "fixes" aimed at geometry nobody was drawing.
      renderer.info.autoReset = false;
      renderer.info.reset();
      renderer.render(scene, camera); // ONE frame, so the counters are that frame's
      out.submittedTris = +(renderer.info.render.triangles / 1e6).toFixed(2);
      out.submittedCalls = renderer.info.render.calls;
      renderer.info.reset();
      out.scene = await run('scene', () => renderer.render(scene, camera));
      renderer.info.autoReset = true;
      if (postFx) out.post = await run('post', (d) => postFx.render(d));
      // BISECT the scene pass itself. 9k triangles at 49 draw calls cannot cost tens of
      // milliseconds on a real GPU, so if it does the cost is in a shader (fragment work or
      // texture sampling) or in the shadow pass. These four variants separate them.
      const plain = new THREE.MeshBasicMaterial({ color: 0x808080 });
      const prevOverride = scene.overrideMaterial;
      scene.overrideMaterial = plain as unknown as THREE.Material;
      out.basicMat = await run('basicMat', () => renderer.render(scene, camera));
      scene.overrideMaterial = prevOverride;
      const shadowsOn = renderer.shadowMap.enabled;
      renderer.shadowMap.enabled = false;
      out.noShadow = await run('noShadow', () => renderer.render(scene, camera));
      renderer.shadowMap.enabled = shadowsOn;
      const fog = scene.fog;
      scene.fog = null;
      out.noFog = await run('noFog', () => renderer.render(scene, camera));
      scene.fog = fog;
      // WHERE THE TRIANGLES ARE. A frame that submits tens of millions of triangles cannot
      // be fast whatever the resolution or the shader: this attributes them, biggest first,
      // by mesh name and parent chain so the offender can be found and cut down.
      // WHERE THE TRIANGLES ARE, two ways that answer different questions:
      //   byDistrict — a 50 m grid over the site, from each mesh's WORLD BOUNDING BOX, which
      //                is the only attribution that still works for a merged batch; tells you
      //                which part of the campus to look at.
      //   byMaterial — summed by material name/type; tells you WHAT KIND of object it is
      //                (vegetation vs brick vs a tessellated prop), which is what decides the
      //                fix.
      const district = new Map<string, number>();
      const byMaterial = new Map<string, number>();
      let meshes = 0;
      let biggestMesh = 0;
      const box = new THREE.Box3();
      const ctr = new THREE.Vector3();
      const size = new THREE.Vector3();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || !m.geometry) return;
        const g = m.geometry as THREE.BufferGeometry;
        const n = g.index ? g.index.count / 3 : (g.attributes.position?.count ?? 0) / 3;
        const im = o as THREE.InstancedMesh;
        const t = Math.round(n * (im.isInstancedMesh ? im.count : 1));
        if (!t) return;
        meshes++;
        biggestMesh = Math.max(biggestMesh, t);
        if (!g.boundingBox) g.computeBoundingBox();
        box.copy(g.boundingBox as THREE.Box3).applyMatrix4(m.matrixWorld);
        box.getCenter(ctr);
        box.getSize(size);
        // A merged batch can span the whole site; distribute nothing, just file it by centre
        // and report its extent so an over-large batch is visible as such.
        const key = `${Math.round(ctr.x / 50) * 50},${Math.round(ctr.z / 50) * 50} ` +
          `(${Math.round(size.x)}x${Math.round(size.z)}m)`;
        district.set(key, (district.get(key) ?? 0) + t);
        const mat = Array.isArray(m.material) ? m.material[0] : m.material;
        const mk = `${mat?.type ?? '?'}:${(mat as THREE.MeshStandardMaterial)?.name || (mat as THREE.MeshStandardMaterial)?.color?.getHexString() || '-'}`;
        byMaterial.set(mk, (byMaterial.get(mk) ?? 0) + t);
      });
      const tot = [...district.values()].reduce((a, b) => a + b, 0);
      out.totalTris = +(tot / 1e6).toFixed(2);
      out.meshes = meshes;
      out.biggestMeshTris = Math.round(biggestMesh);
      // Where the merged batches actually ended up: a batch whose centre is nowhere near the
      // campus means the world transform was applied twice (or not at all).
      const merged: string[] = [];
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || !m.userData.mergedStatic) return;
        if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
        m.geometry.boundingBox!.getCenter(ctr);
        const s2 = m.geometry.boundingBox!.getSize(new THREE.Vector3());
        if (s2.x > 40 || s2.z > 40) {
          merged.push(`${Math.round(s2.x)}x${Math.round(s2.y)}x${Math.round(s2.z)}@${Math.round(ctr.x)},${Math.round(ctr.y)},${Math.round(ctr.z)}`);
        }
      });
      out.bigBatches = merged.slice(0, 6).join(' · ');
      const sh = (sunLight as THREE.DirectionalLight).shadow;
      out.shadow = `auto=${renderer.shadowMap.autoUpdate} needs=${renderer.shadowMap.needsUpdate} map=${sh.map ? 'yes' : 'NO'}`;
      out.cameraAt = `${Math.round(camera.position.x)},${Math.round(camera.position.y)},${Math.round(camera.position.z)}`;
      out.byDistrict = [...district.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)
        .map(([k, v]) => `${(v / 1e6).toFixed(2)}M @${k}`).join(' · ');
      out.byMaterial = [...byMaterial.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10)
        .map(([k, v]) => `${(v / 1e6).toFixed(2)}M ${k}`).join(' · ');

      /* WHO IS LEFT AS SEPARATE MESHES. After the merge every one of these is a draw call,
       * and the frame is call-bound on this machine, so the next fix depends on knowing which
       * system they belong to. */
      const byParent = new Map<string, number>();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || m.userData.mergedStatic) return;
        if ((o as THREE.InstancedMesh).isInstancedMesh) return;
        const key = m.parent?.name || m.parent?.type || '-';
        byParent.set(key, (byParent.get(key) ?? 0) + 1);
      });
      // Is the shadow pass still running every frame? Count calls with it forced off.
      renderer.info.autoReset = false;
      renderer.info.reset();
      renderer.render(scene, camera);
      out.callsWithShadow = renderer.info.render.calls;
      renderer.info.reset();
      const sm = renderer.shadowMap.enabled;
      renderer.shadowMap.enabled = false;
      renderer.shadowMap.needsUpdate = false;
      renderer.render(scene, camera);
      out.callsNoShadowPass = renderer.info.render.calls;
      renderer.shadowMap.enabled = sm;
      renderer.info.reset();
      renderer.info.autoReset = true;
      out.leftBy = [...byParent.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)
        .map(([k, v]) => `${v} ${k}`).join(' · ');
      // How many programs does the camera pass actually switch between?
      out.programs = (renderer.info as unknown as { programs?: unknown[] }).programs?.length ?? -1;

      /* IS IT THE TEXTURES? Drawing the same scene with one untextured basic material costs
       * ~17 ms instead of ~45, so the whole difference is texture and material work. This
       * separates the two candidates: anisotropic filtering (8 taps per sample on every lit
       * pixel) versus the sheer number of bound textures. */
      const texes: THREE.Texture[] = [];
      scene.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.Material | undefined;
        if (!m || Array.isArray(m)) return;
        const s2 = m as THREE.MeshStandardMaterial;
        for (const t of [s2.map, s2.normalMap, s2.roughnessMap, s2.metalnessMap]) if (t) texes.push(t);
      });
      const before = texes.map((t) => t.anisotropy);
      for (const t of texes) {
        t.anisotropy = 1;
        t.needsUpdate = true;
      }
      out.aniso1 = await run('aniso1', () => renderer.render(scene, camera));
      texes.forEach((t, i) => {
        t.anisotropy = before[i];
        t.needsUpdate = true;
      });
      out.texCount = new Set(texes).size;
      const seen = new Set<string>();
      scene.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.Material | undefined;
        if (m && !Array.isArray(m)) seen.add(`${m.type}:${m.name || m.uuid}`);
      });
      out.materials = seen.size;
      // The CPU half: everything the game loop does BESIDES drawing.
      out.js = await run('js', () => {
        player.update(1 / 60);
        props.update(1 / 60);
            destruction.update(1 / 60);
        weapons.update(1 / 60, 0, { x: 0, y: 0 });
      });
      return out;
    },
    measure: (frames = 120) =>
      new Promise<Record<string, number>>((resolve) => {
        const times: number[] = [];
        let last = performance.now();
        const tick = () => {
          const now = performance.now();
          times.push(now - last);
          last = now;
          if (times.length < frames) {
            requestAnimationFrame(tick);
            return;
          }
          // Drop the first third: shader compilation and texture upload land in the first
          // frames and would otherwise be blamed on the steady-state cost.
          const steady = times.slice(Math.floor(times.length / 3));
          const sorted = [...steady].sort((a, b) => a - b);
          const avg = steady.reduce((a, b) => a + b, 0) / steady.length;
          const info = renderer.info;
          resolve({
            frames: steady.length,
            avgMs: +avg.toFixed(2),
            fps: +(1000 / avg).toFixed(1),
            p95Ms: +sorted[Math.floor(sorted.length * 0.95)].toFixed(2),
            drawCalls: info.render.calls,
            tris: info.render.triangles,
            meshes: scene.children.length,
            dpr: +renderer.getPixelRatio().toFixed(2),
            tier: ['high', 'balanced', 'fast'].indexOf(quality.tier)
          });
        };
        requestAnimationFrame(tick);
      }),
    // Ground realism is the thing most likely to need live judging on real hardware.
    // e.g. __ymcaWorld.mats.tuneGround({ albedo: 0.35, dust: 0.7 })
    mats,
    // Every block that was built, with its footprint. Read by tools/blockmap.py so a plan
    // view can be labelled with what is actually in the world.
    blocks: allBlocks()
  };

  // Capture mode: strip the overlay so a screenshot shows the WORLD, not the HUD.
  if (CAPTURE) {
    document.body.classList.add('capture-mode');
    const style = document.createElement('style');
    style.textContent =
      '#loading-screen,#click-to-play,#hud,#hud-top,#teleport-panel,#minimap,' +
      '#weapon-bar,#crosshair,#zone-name,.hud-panel,.hud,#loading,.banner,' +
      '#hud-coords,#hud-elev,#hud-tod,#hud-mode{display:none !important;}' +
      'body,html,#app{margin:0;padding:0;overflow:hidden;background:#000;}';
    document.head.appendChild(style);
  }

  const clock = new THREE.Clock();
  let hudAccum = 0;

  /* BENCH HOLD. When set, the game loop keeps scheduling frames but does no work, so a
   * benchmark can render in isolation and attribute the cost to one stage instead of
   * guessing. Nothing in the game reads this; it is only reachable from the console. */
  let HOLD = false;

  const animate = () => {
    requestAnimationFrame(animate);
    const dt = clock.getDelta();
    if (HOLD) return;

    player.update(dt);
    sky.follow(camera);
    sky.update(performance.now());
    if (followSun()) {
      renderer.shadowMap.needsUpdate = true;
      sunLight.shadow.needsUpdate = true;
    }
    props.update(dt);
    destruction.update(dt);

    // Weapon view model: sway uses the frame's mouse delta, bob uses movement input
    const moveAmt = player.isMoving ? (player.isSprinting ? 1 : 0.6) : 0;
    weapons.update(dt, moveAmt, { x: lookPrevX, y: lookPrevY });
    lookPrevX = 0;
    lookPrevY = 0;

    hudAccum += dt;
    if (hudAccum > 0.12) {
      hudAccum = 0;
      const px = Math.round(camera.position.x);
      const pz = Math.round(camera.position.z);
      const fy = player.flyMode ? camera.position.y - 1.7 : player.feetY;
      coordsEl.textContent = `X: ${px}m Z: ${pz}m`;
      elevEl.textContent = `Elev: +${fy.toFixed(1)}m`;
      zoneNameEl.textContent = resolveVerifiedZone(camera.position.x, fy, camera.position.z);
      renderMinimap();
    }

    // NOTE: this must test the RENDERER's flag, not the light's. `sunLight.shadow.autoUpdate`
    // is a different switch (it defaults to true and was never touched), so the first version
    // of this guard never fired and the map was drawn exactly once, at boot, before the
    // governor had resized and disposed it — which is why every frame after the first had no
    // shadows at all.
    if (!renderer.shadowMap.autoUpdate && shadowFreeze) {
      shadowWarm = Math.max(0, shadowWarm - 1);
      // A live debris field, a thrown grenade, anything the player is holding that casts, or
      // an explicit thaw all mean the map has to be redrawn this frame.
      // the weapon view model is a separate scene and casts no world shadow
      // A few frames at the start are drawn unconditionally: the world is assembled and the
      // governor's first tier change lands in the first second, and a frozen map that was
      // allocated after the only draw would stay empty forever.
      if (shadowsDirty || shadowWarm > 0 || destruction.hasLiveDebris) {
        renderer.shadowMap.needsUpdate = true;
        sunLight.shadow.needsUpdate = true;
        shadowsDirty = false;
      }
    }

    // World through the post stack, then the weapon overlay on top of the result
    if (postFx) postFx.render(dt);
    else renderer.render(scene, camera);
    /* THE BOOT FRAME IS THE ONLY GUARANTEED DRAW.
     *
     * The map was allocated on frame 1 and then never filled: `shadow.map` was null at the
     * start of every frame after the governor's first tier change (which disposes and
     * reallocates it), and three only re-allocates it during a frame where its own
     * `needsUpdate` flag is set. Asking for one unconditional redraw AFTER the first real
     * render — using the renderer's flag and the light's flag together — is what makes the
     * map exist at all from frame 2 onward. */
    if (shadowWarm > 0) {
      renderer.shadowMap.needsUpdate = true;
      sunLight.shadow.needsUpdate = true;
      shadowWarm--;
    }
    weapons.renderOverlay(renderer);
    // Feed the governor the frame we just actually spent, so the tier it picks is a
    // response to measured cost rather than to a guess about the hardware.
    quality.update(dt);
  };
  animate();
}

bootstrap().catch((err) => {
  console.error('Failed to initialize YMCA Faridabad Part 1:', err);
  const st = document.getElementById('load-status');
  if (st) st.textContent = `Error: ${err instanceof Error ? err.message : String(err)}`;
});
