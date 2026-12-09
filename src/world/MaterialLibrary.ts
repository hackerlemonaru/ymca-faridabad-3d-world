import * as THREE from 'three';
import { assetUrl } from '../config/assets';
import {
  GroundDecalSystem,
  makeDecalAtlas,
  patchGroundMaterial,
  type GroundMaterialExtras
} from './SurfaceDetail';

export class MaterialLibrary {
  private loader = new THREE.TextureLoader();
  private maxAniso = 8;
  private tiledTexCache = new Map<string, THREE.Texture>();

  /** Returns a cached, repeat-quantized texture clone (prevents thousands of duplicate uploads). */
  private getTiledTexture(relPath: string, rx: number, ry: number, isColor: boolean): THREE.Texture {
    const qx = THREE.MathUtils.clamp(Math.round(rx), 1, 14);
    const qy = THREE.MathUtils.clamp(Math.round(ry), 1, 14);
    const key = `${relPath}|${qx}|${qy}`;
    const cached = this.tiledTexCache.get(key);
    if (cached) return cached;
    const tex = this.loader.load(assetUrl(relPath));
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(qx, qy);
    tex.anisotropy = this.maxAniso;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    this.tiledTexCache.set(key, tex);
    return tex;
  }

  // Ground & Road Materials
  public grassLawn!: THREE.MeshStandardMaterial;
  public grassSportsPitch!: THREE.MeshStandardMaterial;
  public sandyEarthCompound!: THREE.MeshStandardMaterial;
  public roadAsphalt!: THREE.MeshStandardMaterial;
  public zigZagPaver!: THREE.MeshStandardMaterial;
  public pinkCheckeredTile!: THREE.MeshStandardMaterial;
  public lalChowkGrid!: THREE.MeshStandardMaterial;
  public curbBlackWhite!: THREE.MeshStandardMaterial;
  public basketballCourt!: THREE.MeshStandardMaterial;

  // Authentic Photo-Vetted Building Facade Materials
  public redBrick!: THREE.MeshStandardMaterial;
  public creamPlaster!: THREE.MeshStandardMaterial;
  public whitePlaster!: THREE.MeshStandardMaterial;
  public sandstoneGate!: THREE.MeshStandardMaterial;
  public cvRamanPlum!: THREE.MeshStandardMaterial;
  public lalithaTaupe!: THREE.MeshStandardMaterial;
  public cafeteriaPeach!: THREE.MeshStandardMaterial;
  public champagneAcp!: THREE.MeshStandardMaterial;
  public stoneDadoTile!: THREE.MeshStandardMaterial;
  public darkBrownTrim!: THREE.MeshStandardMaterial;
  /** Cream/ivory plaster with a faint ochre cast -- the campus-wide pale facade seen in
   *  the library, civil block, CV Raman, Shakuntalam and CS block footage. Not white. */
  public ivoryPlaster!: THREE.MeshStandardMaterial;
  /** Deep maroon trim: window surrounds, balcony bands, parapet copings. The recurring
   *  accent colour of the whole campus. */
  public maroonTrim!: THREE.MeshStandardMaterial;
  /** Pale sage-grey glazed tile cladding used on Shakuntalam's upper storey. */
  public sageTileClad!: THREE.MeshStandardMaterial;
  public royalBlueAcp!: THREE.MeshStandardMaterial;
  public iobBlue!: THREE.MeshStandardMaterial;
  public workshopBlueSheet!: THREE.MeshStandardMaterial;
  public terracottaRoofSheet!: THREE.MeshStandardMaterial;
  public concrete!: THREE.MeshStandardMaterial;
  /** Roof slabs. Deliberately darker and duller than structural concrete: from any aerial
   *  or upper-floor view the roofs are most of what you see, and a bright pale slab turns
   *  the whole campus into a field of white cards. Measured off the aula/roof frames. */
  public roofConcrete!: THREE.MeshStandardMaterial;
  /** Roof water tank / stair head enclosure panels. */
  public roofTankBlack!: THREE.MeshStandardMaterial;
  /** Weathered corrugated GI sheet: the actual roofing of every shed in this sector. */
  public giSheetWeathered!: THREE.MeshStandardMaterial;
  /** The ground of the surrounding sector -- dusty green field, not bare earth. */
  public cityGround!: THREE.MeshStandardMaterial;
  public darkGranite!: THREE.MeshStandardMaterial;
  public blackGranitePolished!: THREE.MeshStandardMaterial;

  // Interior Materials
  public interiorFloorTile!: THREE.MeshStandardMaterial;
  public walnutWood!: THREE.MeshStandardMaterial;
  public cvRamanRingWall!: THREE.MeshStandardMaterial;
  public einsteinMural!: THREE.MeshStandardMaterial;
  public recruitersWall!: THREE.MeshStandardMaterial;

  // Metals, Glass, Solar & Foliage
  public darkSteel!: THREE.MeshStandardMaterial;
  /** Deep maroon-brown band on the balcony slab edges of Shri Krishna Bhawan.
   *  Measured off t=120: the band reads #5a3d29-#6c4a33 against a #b18e79 wall. */
  public balconyBandMaroon!: THREE.MeshStandardMaterial;
  /** The wide warm tan-brown band that is the balcony slab edge on Shri Krishna Bhawan. */
  public balconyBandTan!: THREE.MeshStandardMaterial;
  /** Light grey steel of the balcony railings — in t=120 they read as a pale grey
   *  grating, not as black bars. */
  public balconyRailSteel!: THREE.MeshStandardMaterial;
  /** Window security grilles: weathered light grey, not bright white. */
  public securityGrilleGrey!: THREE.MeshStandardMaterial;
  /** Window surrounds: warmer and deeper than the sienna pilasters, matched to the
   *  #a57763 frames measured on t=120. */
  public windowSurround!: THREE.MeshStandardMaterial;
  public chromeMetal!: THREE.MeshStandardMaterial;
  public paintedPipeWhite!: THREE.MeshStandardMaterial;
  public fireHydrantRed!: THREE.MeshStandardMaterial;
  public glassWindow!: THREE.MeshPhysicalMaterial;
  public mullionedWindowDark!: THREE.MeshStandardMaterial;
  public glassCurtainBlue!: THREE.MeshPhysicalMaterial;
  public glassShardInner!: THREE.MeshStandardMaterial;
  public bankTellerGlass!: THREE.MeshPhysicalMaterial;
  public solarPanel!: THREE.MeshStandardMaterial;
  public treeBarkPainted!: THREE.MeshStandardMaterial;
  public foliageCanopy!: THREE.MeshStandardMaterial;
  public hedgeLeaf!: THREE.MeshStandardMaterial;
  public physicalCampusMapBoard!: THREE.MeshStandardMaterial;

  // Road Markings, Kerbs, Drainage & Landscape Detailing
  public roadPaintWhite!: THREE.MeshStandardMaterial;
  public roadPaintYellow!: THREE.MeshStandardMaterial;
  public speedHumpPaint!: THREE.MeshStandardMaterial;
  public drainGrate!: THREE.MeshStandardMaterial;
  public parkingBaySlab!: THREE.MeshStandardMaterial;
  public concreteRoadSlab!: THREE.MeshStandardMaterial;
  public flowerBedSoil!: THREE.MeshStandardMaterial;
  public paintedKerbStone!: THREE.MeshStandardMaterial;

  // ---- Measured ground & pavement materials (2026-10-31 4K clip) ----------------
  // Every colour below is traceable to `docs/colour_measurements_v2.json`. The hexes
  // there are SRGB PIXEL VALUES of a lit surface, not albedos — so on a mapped material
  // `color` stays near white (it MULTIPLIES the map) and the intent is carried by the
  // texture plus the macro-variation shader.
  public paverBrickRed!: THREE.MeshStandardMaterial;
  public paverGreyLight!: THREE.MeshStandardMaterial;
  public bareCompactedEarth!: THREE.MeshStandardMaterial;
  public wornApron!: THREE.MeshStandardMaterial;
  public graniteNosing!: THREE.MeshStandardMaterial;
  /** Poured-concrete stair tread / nosing at B12's external tower — see the note where
   *  they are created: the real treads are the same concrete as the structure, and the
   *  step only reads because of the shadow line under each nosing. */
  public concreteStepTread!: THREE.MeshStandardMaterial;
  public concreteStepNosing!: THREE.MeshStandardMaterial;

  /** Honed dark-grey granite: step treads at B12. `blackGranitePolished` (roughness
   *  0.16, metalness 0.24) reads as a black mirror and made the entrance steps render
   *  as glossy black voids, so the treads get their own honed stone instead. */
  public graniteStepStone!: THREE.MeshStandardMaterial;
  public puddleWater!: THREE.MeshStandardMaterial;

  // ---- B12 Shri Krishna Bhawan specific finishes (video-matched) -----------------
  public renderTan!: THREE.MeshStandardMaterial;
  /** Irregular pink-brown rubble stone, the base course on B12 (measured #a08070 in sun). */
  public rubblePlinth!: THREE.MeshStandardMaterial;
  public columnBandRust!: THREE.MeshStandardMaterial;
  public canopyFasciaWhite!: THREE.MeshStandardMaterial;
  public securityGrilleWhite!: THREE.MeshStandardMaterial;
  public glazingBlueTint!: THREE.MeshPhysicalMaterial;
  /** Opaque dark glazing for the residential windows of Shri Krishna Bhawan. Behind a
   *  deep reveal with a grille in front, these read almost black in the footage — a
   *  semi-transparent pale blue made every window look like a lit shopfront. */
  public glazingDarkRecess!: THREE.MeshStandardMaterial;

  /* ---- NIGHT: ONE FLAT WINDOW GLOW FOR THE WHOLE CAMPUS ---------------------------
   *
   * At night every window on every block has to read as lit, and lit the SAME. Doing that
   * per material is what made the night look "physical": a handful of fittings bloomed like
   * streetlamps while every facade stayed black, so the lights themselves were the brightest
   * objects on screen rather than the buildings.
   *
   * So night is ONE shared emissive window texture, swapped into every window material, and
   * one uniform material for the glowing tube fittings. `setNightGlow` drives both, so a
   * single number moves the whole campus between day and night.
   */
  public windowGlowTexture: THREE.Texture | null = null;
  public windowGlowRoadTexture: THREE.Texture | null = null;
  /** The carriageway's own night emissive: the same light that leaves the windows lands on the
   *  asphalt, so the roads read as glowing rather than as black gaps between lit buildings. */
  public roadGlowTexture: THREE.Texture | null = null;
  private roadMaterials: Array<{ mat: THREE.MeshStandardMaterial; base: number }> = [];
  private windowMaterials: THREE.MeshStandardMaterial[] = [];
  private streetLampMaterials: Array<{ mat: THREE.MeshStandardMaterial; base: number }> = [];
  /** 0 = full day, 1 = full night. Read by the frame loop to cross-fade. */
  public nightGlow = 0;
  /** Cache of each window material's daytime emissive, so night can be undone exactly. */
  private windowDayEmissive = new Map<THREE.MeshStandardMaterial, { c: THREE.Color; i: number }>();

  /** Ground decal atlas + scatterer — the thing that kills the "painted" read. */
  public groundDecalMaterial!: THREE.MeshStandardMaterial;
  public groundDecals!: GroundDecalSystem;
  private macroExtras: Array<[THREE.MeshStandardMaterial, GroundMaterialExtras | null]> = [];

  /** Names every material field, so a tool (or the debug probe) can report WHICH material
   *  a surface is using. Anonymous `MeshStandardMaterial` is all three.js raycasts can tell
   *  you, and "the lawn is still too bright" was being debugged blind because of it. */
  public labelAll(): void {
    for (const [key, value] of Object.entries(this)) {
      const m = value as THREE.Material;
      if (m && typeof m === 'object' && (m as any).isMaterial && !m.name) m.name = key;
    }
  }

  constructor(renderer: THREE.WebGLRenderer) {
    this.maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
  }

  private loadTex(relPath: string, repeatX: number, repeatY: number, isColor = true): THREE.Texture {
    const tex = this.loader.load(assetUrl(relPath));
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = this.maxAniso;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /**
   * Injects dual-scale rotated world-UV sampling + multi-octave macro variation
   * so large lawns NEVER exhibit horizontal tiling bands/stripes!
   */
  private applyAntiTilingGroundShader(
    mat: THREE.MeshStandardMaterial,
    scaleFine: number,
    scaleCoarse: number,
    dryTintHex: number,
    lushStrength: number
  ): void {
    const dryCol = new THREE.Color(dryTintHex);
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uScaleFine = { value: scaleFine };
      shader.uniforms.uScaleCoarse = { value: scaleCoarse };
      shader.uniforms.uDryTint = { value: new THREE.Vector3(dryCol.r, dryCol.g, dryCol.b) };
      shader.uniforms.uLush = { value: lushStrength };

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>\nvarying vec3 vWorldPosGround;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>\n  vWorldPosGround = (modelMatrix * vec4(transformed, 1.0)).xyz;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vWorldPosGround;
          uniform float uScaleFine;
          uniform float uScaleCoarse;
          uniform vec3 uDryTint;
          uniform float uLush;`
        )
        .replace(
          '#include <map_fragment>',
          `#ifdef USE_MAP
            vec2 wp = vWorldPosGround.xz;
            // Rotated secondary coordinate (37 deg) breaks all grid/row repetition stripes!
            mat2 rot37 = mat2(0.7986, -0.6018, 0.6018, 0.7986);
            vec4 texA = texture2D(map, wp * uScaleFine);
            vec4 texB = texture2D(map, (rot37 * wp) * uScaleCoarse);
            /* MACRO VARIATION MUST NOT BE A CLOUD SHADOW.
             *
             * The original divisors were 0.027-0.051 rad/m, i.e. waves 120-230 m long, and
             * it multiplied the albedo by a dark dry tint wherever the wave peaked. Across
             * a 60 m lawn that paints one huge soft dark blob with no caster anywhere in
             * sight - which IS the "shadows that float in the sky" report: not a shadow map
             * artefact at all, but the ground darkening by 40% in a wave nobody can trace
             * to anything.
             *
             * 0.19-0.31 rad/m is a 20-35 m patch of sun-bleached grass, which is what this
             * is imitating, and the amplitude is a few percent so it breaks up tiling
             * without ever reading as shade. */
            float macro = 0.5 + 0.25 * sin(wp.x * 0.23 + sin(wp.y * 0.17) * 1.7)
                              + 0.25 * cos(wp.y * 0.29 - cos(wp.x * 0.19) * 1.7);
            vec4 blended = mix(texA, texB, 0.45);
            float dry = clamp(macro, 0.0, 1.0) * uLush;
            vec3 dryMul = mix(vec3(1.0), uDryTint * 1.62, dry * 0.42);
            blended.rgb *= mix(dryMul, vec3(0.98, 1.05, 0.95), smoothstep(0.30, 0.70, 1.0 - macro) * 0.6);
            // diffuseColor multiplies the whole shading term, not just albedo, so the
            // grass map scales rgb only -- the alpha carried by blended was scaling the
            // surface value too and made the lawn shade like a wet film.
            diffuseColor.rgb *= blended.rgb;
          #endif`
        );
    };
  }

  public init(): void {
    // 1. Anti-Tiled Natural Grass Lawn (Zero Moiré Striping!)
    const grassDiff = this.loadTex('game-assets/textures_hdri/aerial_grass_rock_diff_1k.jpg', 1, 1, true);
    const grassNor = this.loadTex('game-assets/textures_hdri/aerial_grass_rock_nor_gl_1k.jpg', 1, 1, false);
    this.grassLawn = new THREE.MeshStandardMaterial({
      map: grassDiff,
      normalMap: grassNor,
      // 0.45 of a rock normal map, tiled at 6 m, turned the whole campus into smeared
      // pale sheets: the gradients are so large that the surface catches sunlight in
      // slow bands and reads as wet snow. Small scale, small strength.
      normalScale: new THREE.Vector2(0.16, 0.16),
      /* MEASURED LAWN, NOT SIGNAL GREEN.
       *
       * From above this lawn was the loudest thing on screen: a flat, saturated yellow-green
       * with no variation, which reads as computer graphics instantly. The measured tone
       * from the walkthrough stills is H85 S0.44 V0.31 — a dull olive — but that value was
       * being multiplied by an sRGB grass map and then lit with the sky fill, and the product
       * came out far more saturated and lighter than either input. The albedo is therefore
       * pulled down and desaturated, and the anti-tiling pass carries a little more dust so
       * the surface breaks up at aerial distance instead of reading as one painted field. */
      // Two more notches down and one toward olive-grey: even at 0x4e5b39 the lawn still
      // came out at roughly S0.6 V0.55 in the aerial, which is sports-turf green, not the
      // dull dusty H85 S0.44 V0.31 of the walkthrough stills.
      color: 0x415527,
      roughness: 0.98,
      metalness: 0.0
    });
    this.applyAntiTilingGroundShader(this.grassLawn, 0.46, 0.13, 0x6d6549, 0.5);

    // Watered Lush University Sports Ground Pitch (B01)
    const pitchDiff = this.loadTex('game-assets/textures_hdri/aerial_grass_rock_diff_1k.jpg', 1, 1, true);
    this.grassSportsPitch = new THREE.MeshStandardMaterial({
      map: pitchDiff,
      color: 0x6b8248,
      roughness: 0.9,
      metalness: 0.0
    });
    this.applyAntiTilingGroundShader(this.grassSportsPitch, 0.34, 0.09, 0x768c56, 0.75);

    // Natural North-Indian Haryana Sandy-Loam Open Compound Soil (matching photo 24!)
    const soilDiff = this.loadTex('game-assets/textures_hdri/aerial_grass_rock_diff_1k.jpg', 1, 1, true);
    this.sandyEarthCompound = new THREE.MeshStandardMaterial({
      map: soilDiff,
      // measured compacted earth: rgb(135,106,83)
      color: 0xa88a6e,
      roughness: 0.97,
      metalness: 0.0
    });
    this.applyAntiTilingGroundShader(this.sandyEarthCompound, 0.14, 0.037, 0x8d7256, 0.18);

    // 2. Interlocking Concrete Zig-Zag Pavers (Poly Haven brick_pavement_02)
    this.zigZagPaver = new THREE.MeshStandardMaterial({
      map: this.loadTex('game-assets/textures_hdri/brick_pavement_02_diff_1k.jpg', 5, 5, true),
      normalMap: this.loadTex('game-assets/textures_hdri/brick_pavement_02_nor_gl_1k.jpg', 5, 5, false),
      roughnessMap: this.loadTex('game-assets/textures_hdri/brick_pavement_02_rough_1k.jpg', 5, 5, false),
      // Measured: the paving in the footage is a warm grey-brown block, not the near-white
      // it was reading as. `brick_pavement_02` averages 0.28 luma, so this tint is also
      // doing the work of pulling the scan back up to the measured value.
      color: 0xa39a90,
      roughness: 0.86
    });

    // Pink/Terracotta Checkered Sidewalk & Library Ramp Tiles (matching photo 04 & 23!)
    this.pinkCheckeredTile = this.makePinkCheckeredTileMaterial();

    // 3. Weathered Dark-Grey Asphalt Road with Subtle Tire Wear
    this.roadAsphalt = this.makeAsphaltMaterial();

    // 4. Lal Chowk Glossy Grey Concrete Grid-Strip Courtyard (matching photo 06 & 17!)
    this.lalChowkGrid = this.makeLalChowkGridMaterial();
    this.curbBlackWhite = this.makeCurbMaterial();
    this.basketballCourt = this.makeBasketballCourtMaterial();

    // 5. Authentic 1969 YMCA Kiln-Fired Terracotta Red Brick (matching photo 04, 05, 01!)
    this.redBrick = new THREE.MeshStandardMaterial({
      map: this.loadTex('game-assets/textures_hdri/red_brick_diff_1k.jpg', 3, 2, true),
      normalMap: this.loadTex('game-assets/textures_hdri/red_brick_nor_gl_1k.jpg', 3, 2, false),
      roughnessMap: this.loadTex('game-assets/textures_hdri/red_brick_rough_1k.jpg', 3, 2, false),
      // measured brick: rgb(168,80,64) H9.2 S0.62 V0.66
      color: 0xb05a48,
      roughness: 0.87
    });

    // Plasters & Architectural Cladding (Photo-matched colors!)
    const plasterNor = this.loadTex('game-assets/textures_hdri/painted_plaster_wall_nor_gl_1k.jpg', 4, 4, false);
    this.creamPlaster = new THREE.MeshStandardMaterial({
      normalMap: plasterNor,
      normalScale: new THREE.Vector2(0.28, 0.28),
      color: 0xcdc5b0,
      roughness: 0.88
    });

    this.whitePlaster = new THREE.MeshStandardMaterial({
      map: this.loadTex('game-assets/textures_hdri/white_plaster_02_diff_1k.jpg', 4, 3, true),
      normalMap: this.loadTex('game-assets/textures_hdri/white_plaster_02_nor_gl_1k.jpg', 4, 3, false),
      normalScale: new THREE.Vector2(0.22, 0.22),
      // 0xf7f6f2 was multiplied against an already-white albedo texture, so the map came
      // through as pure white no matter what colour was set. Measured ivory instead.
      color: 0xd7d2c4,
      roughness: 0.86
    });

    this.sandstoneGate = new THREE.MeshStandardMaterial({
      map: this.loadTex('game-assets/textures_hdri/painted_plaster_wall_diff_1k.jpg', 3, 2, true),
      normalMap: plasterNor,
      color: 0xcab396,
      roughness: 0.8
    });

    // Photo 13 & 14: C.V. Raman's muted dusty mauve-plum pilasters (NOT bright blood red!)
    this.cvRamanPlum = new THREE.MeshStandardMaterial({ color: 0x69505a, roughness: 0.74 });
    // Photo 09: A. Lalitha 6F Hostel warm taupe-brown vertical piers
    this.lalithaTaupe = new THREE.MeshStandardMaterial({ color: 0x8a7264, roughness: 0.78 });
    // Photo 24 & 01_50: Shri Krishna Cafeteria warm taupe-peach plaster
    this.cafeteriaPeach = new THREE.MeshStandardMaterial({ color: 0xc29b84, roughness: 0.8 });
    // Photo 23: Champagne-gold ACP storefront cladding
    this.champagneAcp = new THREE.MeshStandardMaterial({
      color: 0xc4ae86,
      roughness: 0.36,
      metalness: 0.28
    });
    // Photo 13: Ground-floor stacked stone dado tile
    this.stoneDadoTile = this.makeStackedStoneMaterial();
    // Photo 16 & 19_10: Dark walnut/brown trim & window box chajja frame
    this.darkBrownTrim = new THREE.MeshStandardMaterial({ color: 0x4b3832, roughness: 0.76 });

    /* Measured off the 2026 footage. The campus is NOT white -- nearly every block is a
     * pale ivory/cream plaster (#d9d2bd..#e0d9c6 in sun, cooler in shade) with maroon
     * trim. The current white/cream materials were reading as bright white, which is what
     * made the whole world look like a generic block model. */
    this.ivoryPlaster = new THREE.MeshStandardMaterial({
      normalMap: plasterNor,
      normalScale: new THREE.Vector2(0.30, 0.30),
      color: 0xd9d2bd,
      roughness: 0.88
    });
    // Maroon accent: seen on Sri Krishna Bhawan's balcony bands, the library's window
    // surrounds, and the civil/CS block window frames.
    this.maroonTrim = new THREE.MeshStandardMaterial({ color: 0x6b2f2c, roughness: 0.72 });
    // Shakuntalam: pale sage-grey glazed tile panels over a beige stone base.
    this.sageTileClad = new THREE.MeshStandardMaterial({
      color: 0xc3c4b7,
      roughness: 0.42,
      metalness: 0.06
    });

    // Photo 04: Central Library Royal-Blue ACP Portal
    this.royalBlueAcp = new THREE.MeshStandardMaterial({
      color: 0x1e56b8,
      roughness: 0.34,
      metalness: 0.2
    });
    // Photo 16_34: Indian Overseas Bank Navy-Royal Blue
    this.iobBlue = new THREE.MeshStandardMaterial({
      color: 0x164187,
      roughness: 0.38,
      metalness: 0.15
    });

    this.workshopBlueSheet = new THREE.MeshStandardMaterial({
      color: 0x2c5e8a,
      roughness: 0.5,
      metalness: 0.32
    });
    // Aerial Photo campus-4.png: Terracotta-red corrugated metal arch roof on Shakuntalam & Library top
    this.terracottaRoofSheet = new THREE.MeshStandardMaterial({
      // Weathered, not painted: the sheet roofs in this sector are a dull oxide red.
      color: 0x8f4a3c,
      roughness: 0.54,
      metalness: 0.26
    });

    this.concrete = new THREE.MeshStandardMaterial({
      map: this.loadTex('game-assets/textures_hdri/concrete_floor_02_diff_1k.jpg', 4, 4, true),
      normalMap: this.loadTex('game-assets/textures_hdri/concrete_floor_02_nor_gl_1k.jpg', 4, 4, false),
      color: 0xc4c1ba,
      roughness: 0.88
    });
    this.roofConcrete = new THREE.MeshStandardMaterial({
      color: 0x7c7972,
      roughness: 0.94,
      metalness: 0.0
    });
    this.roofTankBlack = new THREE.MeshStandardMaterial({
      color: 0x2a2c2e,
      roughness: 0.62,
      metalness: 0.15
    });
    this.giSheetWeathered = new THREE.MeshStandardMaterial({
      color: 0x8a8078,
      roughness: 0.72,
      metalness: 0.18
    });
    this.cityGround = new THREE.MeshStandardMaterial({
      color: 0x6c7050,
      roughness: 1.0,
      metalness: 0.0
    });

    this.darkGranite = new THREE.MeshStandardMaterial({
      map: this.loadTex('game-assets/textures_hdri/granite_tile_diff_1k.jpg', 3, 3, true),
      normalMap: this.loadTex('game-assets/textures_hdri/granite_tile_nor_gl_1k.jpg', 3, 3, false),
      color: 0x5c6067,
      roughness: 0.34,
      metalness: 0.14
    });
    this.blackGranitePolished = new THREE.MeshStandardMaterial({
      map: this.loadTex('game-assets/textures_hdri/granite_tile_diff_1k.jpg', 3, 3, true),
      normalMap: this.loadTex('game-assets/textures_hdri/granite_tile_nor_gl_1k.jpg', 3, 3, false),
      color: 0x2b2f33,
      roughness: 0.16,
      metalness: 0.24
    });

    this.interiorFloorTile = this.makeInteriorFloorMaterial();
    this.walnutWood = new THREE.MeshStandardMaterial({ color: 0x4a3123, roughness: 0.58 });
    this.cvRamanRingWall = this.make3DRingWallMaterial();
    this.einsteinMural = this.makeEinsteinMuralMaterial();
    this.recruitersWall = this.makeRecruitersWallMaterial();

    // Metals & Realistic Dark-Smoked Mullioned Windows (Goodbye Cyan Sticker Windows!)
    this.darkSteel = new THREE.MeshStandardMaterial({
      color: 0x242930,
      roughness: 0.42,
      metalness: 0.8
    });
    this.chromeMetal = new THREE.MeshStandardMaterial({
      color: 0xd8dee6,
      roughness: 0.22,
      metalness: 0.88
    });
    this.paintedPipeWhite = new THREE.MeshStandardMaterial({
      color: 0xeef2f6,
      roughness: 0.45,
      metalness: 0.35
    });
    this.fireHydrantRed = new THREE.MeshStandardMaterial({
      color: 0xb91c1c,
      roughness: 0.38,
      metalness: 0.45
    });

    this.mullionedWindowDark = this.makeMullionedWindowMaterial();

    this.glassWindow = new THREE.MeshPhysicalMaterial({
      color: 0x22303c,
      roughness: 0.12,
      metalness: 0.15,
      transmission: 0.38,
      transparent: true,
      opacity: 0.82
    });

    this.glassCurtainBlue = new THREE.MeshPhysicalMaterial({
      color: 0x25425c,
      roughness: 0.1,
      metalness: 0.28,
      transparent: true,
      opacity: 0.86
    });

    this.bankTellerGlass = new THREE.MeshPhysicalMaterial({
      color: 0xd8f0f8,
      roughness: 0.08,
      metalness: 0.05,
      transparent: true,
      opacity: 0.42
    });

    this.glassShardInner = new THREE.MeshStandardMaterial({
      color: 0x94b8c8,
      roughness: 0.15,
      metalness: 0.2
    });

    this.solarPanel = this.makeSolarPanelMaterial();

    // Authentic Indian Campus Painted Tree Trunk (White + Red-Oxide Base Band!)
    this.treeBarkPainted = this.makePaintedIndianBarkMaterial();
    // NO `vertexColors` here. This material is used on plain SphereGeometry canopies
    // (the entrance tree, the planting-bed trees); with vertexColors on and no colour
    // attribute present, three supplies (0,0,0) per vertex and every one of those trees
    // rendered as a pure black blob - the "black circles" in the aerials.
    this.foliageCanopy = new THREE.MeshStandardMaterial({
      color: 0x4e6f36,
      roughness: 0.88,
      metalness: 0.0
    });
    this.hedgeLeaf = new THREE.MeshStandardMaterial({
      color: 0x3b6e2c,
      roughness: 0.88
    });

    const mapBoardTex = this.loader.load(
      assetUrl('reference-images/01_gates_and_300m_outside/02_official_physical_campus_map_board.jpg')
    );
    mapBoardTex.colorSpace = THREE.SRGBColorSpace;
    mapBoardTex.anisotropy = this.maxAniso;
    this.physicalCampusMapBoard = new THREE.MeshStandardMaterial({
      map: mapBoardTex,
      roughness: 0.42,
      metalness: 0.08
    });

    // --- Road markings, kerbs, drainage, parking, landscape soils ---
    this.roadPaintWhite = new THREE.MeshStandardMaterial({
      color: 0xf2f2ee,
      roughness: 0.62,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    this.roadPaintYellow = new THREE.MeshStandardMaterial({
      color: 0xe8b53a,
      roughness: 0.66,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });

    // Yellow/black chevroned speed hump face
    this.speedHumpPaint = (() => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 32;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#e8b53a';
      ctx.fillRect(0, 0, 256, 32);
      ctx.fillStyle = '#16181c';
      for (let i = 0; i < 8; i++) ctx.fillRect(i * 32, 0, 16, 32);
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(9, 1);
      tex.colorSpace = THREE.SRGBColorSpace;
      return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.72 });
    })();

    // Pre-cast concrete storm-drain grating
    this.drainGrate = (() => {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#7c8087';
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = '#22262b';
      for (let i = 0; i < 8; i++) ctx.fillRect(10, 8 + i * 15, 108, 8);
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(24, 1);
      tex.colorSpace = THREE.SRGBColorSpace;
      return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.82, metalness: 0.18 });
    })();

    this.parkingBaySlab = new THREE.MeshStandardMaterial({
      color: 0x4a4d52,
      roughness: 0.94
    });

    this.concreteRoadSlab = new THREE.MeshStandardMaterial({
      color: 0x9a978f,
      roughness: 0.9
    });

    this.flowerBedSoil = new THREE.MeshStandardMaterial({
      color: 0x4a3527,
      roughness: 1.0
    });

    // Painted black-and-white kerb stone (cached, so all roads share one texture)
    this.paintedKerbStone = this.makeCurbMaterial();

    this.initMeasuredGroundMaterials();
    this.initB12Finishes();
    this.applyGroundRealism();
  }

  /**
   * Ground materials measured from the 2026-10-31 4K clip.
   *
   * Two lessons are baked into these definitions:
   *
   *  1. `color` on a MAPPED material multiplies the map. So these stay ~white and the
   *     real colour intent lives in the texture. Tinting a brick map with a brick hex is
   *     a double-application and is why the old brick read oversaturated.
   *  2. The measured values are of LIT surfaces at 08:54 under a low hazy sun. The same
   *     brick paver measured `#cdc0be` in sun and `#7f6360` in dappled shade — 2.5x apart.
   *     That spread IS the macro variation, which is why it is a shader rather than a
   *     colour constant.
   */
  private initMeasuredGroundMaterials(): void {
    // Red brick paver — the forecourt at B12. Texture mean is #4f4841; measured lit
    // plaza #cdc0be / shaded #7f6360. Slight warm lift, map does the work.
    this.paverBrickRed = new THREE.MeshStandardMaterial({
      map: this.loadTex('game-assets/textures_hdri/brick_pavement_02_diff_1k.jpg', 4, 4, true),
      normalMap: this.loadTex('game-assets/textures_hdri/brick_pavement_02_nor_gl_1k.jpg', 4, 4, false),
      roughnessMap: this.loadTex('game-assets/textures_hdri/brick_pavement_02_rough_1k.jpg', 4, 4, false),
      normalScale: new THREE.Vector2(0.42, 0.42),
      // Warm tint: the brick_pavement map averages (79,72,65), which on its own renders
      // grey. The footage measures #a0837a for the sunlit plaza, so the tint has to warm
      // the map, not just lighten it.
      color: 0xffd9c7,
      roughness: 0.9,
      metalness: 0.0
    });

    // Light grey concrete paver — the RAMP DECKS and the kerbside blocks. Distinct from
    // the brick plaza; the old model collapsed both into one "forecourt" surface.
    this.paverGreyLight = new THREE.MeshStandardMaterial({
      map: this.loadTex('game-assets/textures_hdri/concrete_floor_02_diff_1k.jpg', 6, 6, true),
      normalMap: this.loadTex('game-assets/textures_hdri/concrete_floor_02_nor_gl_1k.jpg', 6, 6, false),
      roughnessMap: this.loadTex('game-assets/textures_hdri/concrete_floor_02_rough_1k.jpg', 6, 6, false),
      normalScale: new THREE.Vector2(0.3, 0.3),
      color: 0xd9d6cf,
      roughness: 0.93,
      metalness: 0.0
    });

    // Bare compacted earth — measured #656562, neutral grey-brown, NOT a rich soil.
    // This is the strip the trees sit in along the avenue.
    this.bareCompactedEarth = new THREE.MeshStandardMaterial({
      map: this.loadTex('game-assets/textures_hdri/concrete_floor_02_diff_1k.jpg', 7, 7, true),
      normalMap: this.loadTex('game-assets/textures_hdri/concrete_floor_02_nor_gl_1k.jpg', 7, 7, false),
      normalScale: new THREE.Vector2(0.55, 0.55),
      color: 0x9d968a,
      roughness: 1.0,
      metalness: 0.0
    });

    // Worn apron / patchy concrete — measured #8e8e88. Warmer and lighter than asphalt.
    this.wornApron = new THREE.MeshStandardMaterial({
      map: this.loadTex('game-assets/textures_hdri/concrete_floor_02_diff_1k.jpg', 5, 5, true),
      normalMap: this.loadTex('game-assets/textures_hdri/concrete_floor_02_nor_gl_1k.jpg', 5, 5, false),
      roughnessMap: this.loadTex('game-assets/textures_hdri/concrete_floor_02_rough_1k.jpg', 5, 5, false),
      normalScale: new THREE.Vector2(0.4, 0.4),
      color: 0xc8c4ba,
      roughness: 0.95,
      metalness: 0.0
    });

    // Standing water in the low spots behind B12 — seen plainly in the 360 walk.
    this.puddleWater = new THREE.MeshStandardMaterial({
      color: 0x5c6a70,
      roughness: 0.06,
      metalness: 0.15,
      transparent: true,
      opacity: 0.82,
      envMapIntensity: 1.4
    });

    // Honed granite for the B12 entrance steps. Measured off the 360 walk at t=6 s:
    // the treads are a mid-dark grey with visible grain, not a mirror.
    this.graniteStepStone = new THREE.MeshStandardMaterial({
      map: this.loadTex('game-assets/textures_hdri/granite_tile_diff_1k.jpg', 2, 2, true),
      normalMap: this.loadTex('game-assets/textures_hdri/granite_tile_nor_gl_1k.jpg', 2, 2, false),
      // The granite diffuse map itself averages (77,78,78), so a mid-grey tint here
      // multiplied down to almost black. Tint it back up so the lit tread lands on the
      // measured #5a5856 instead of #1a1a1a.
      color: 0xd8d2c8,
      roughness: 0.44,
      metalness: 0.04
    });

    // Poured-concrete stair treads for the external tower. Slightly darker than the render
    // so the sawtooth reads, but the same family — NOT grey granite, which striped it.
    // NO TEXTURE MAP. `concrete_floor_02` is an outdoor concrete slab with moss and staining
    // in it, and at stair scale it turned the flights a dark green-brown. The real flights
    // are clean pale poured concrete, read from the shadow under each nosing rather than
    // from any surface pattern.
    this.concreteStepTread = new THREE.MeshStandardMaterial({
      color: 0xbdb2a0,
      roughness: 0.94,
      metalness: 0.0
    });
    this.concreteStepNosing = new THREE.MeshStandardMaterial({
      color: 0x8e8474,
      roughness: 0.85,
      metalness: 0.0
    });

    // Dark polished granite — the stair nosing band and the plinth band at B12.
    this.graniteNosing = new THREE.MeshStandardMaterial({
      map: this.loadTex('game-assets/textures_hdri/granite_tile_diff_1k.jpg', 2, 2, true),
      normalMap: this.loadTex('game-assets/textures_hdri/granite_tile_nor_gl_1k.jpg', 2, 2, false),
      color: 0x8b857b,
      roughness: 0.3,
      metalness: 0.06
    });
  }

  /**
   * B12 Shri Krishna Bhawan finishes, matched to `2026-10-31_f1500_B12_gate_grid.jpg`.
   * The block is tan/beige render with darker red-brown vertical bands on the columns
   * and the stair tower, blue-tinted glazing with white security grilles, and a flat
   * white canopy fascia carrying the Hindi name board.
   */
  private initB12Finishes(): void {
    this.renderTan = new THREE.MeshStandardMaterial({
      map: this.loadTex('game-assets/textures_hdri/painted_plaster_wall_diff_1k.jpg', 4, 3, true),
      normalMap: this.loadTex('game-assets/textures_hdri/painted_plaster_wall_nor_gl_1k.jpg', 4, 3, false),
      normalScale: new THREE.Vector2(0.2, 0.2),
      // NB: this is approached as SINK, not albedo. See the note below.
      // MEASURED off the stills, not eyeballed. `painted_plaster_wall` averages a
      // neutral (170,162,159), so this colour IS the albedo:
      //   sunlit wall, either side of the canopy .. #a3998d / #a49e93
      //   wall between windows, upper floors ..... #ac9488
      // i.e. a warm neutral grey with a faint rose, not tan and not the saturated rose
      // the early screenshots suggested.
      //
      // That is the FINAL lit pixel value. This tint is multiplied by
      // `painted_plaster_wall` (average 0.67 in display terms) and then lit, and the
      // rendered result measured #695e5d — still well under the target even with the
      // exposure at 1.18. So the tint is set well above the measurement: dividing the
      // target by the map's mean gives roughly this figure. Chasing the measurement
      // directly as a tint is what kept the block two stops dark.
      // CLOSED LOOP, 2026-11-01. `docs/renders/v12/v12-balconies.jpg` was measured with
      // the same mask as the footage: our sunlit plaster came out #c0b1a6 against the
      // footage's #b18e79 — too pale and too grey. Linear per-channel ratio 0.835/0.616/
      // 0.505, applied to 0xdfd0bb, gives 0xcea789. Re-measure after the next render.
      /* CLOSED LOOP, 2026-11-21 (seventh measurement). The block still rendered a warm
       * tan with this albedo in place, and the tint was never the cause: `metalness` on a
       * material that also receives the HDRI environment makes the surface reflect the
       * environment specularly, and the daylight HDRI is a dawn sky. A plastered wall is a
       * dielectric -- metalness 0. It is set here, and the colour is pulled back from the
       * over-corrected 0xd0b092 toward the measured value. */
      color: 0xc2a894,
      roughness: 0.9,
      metalness: 0.0
    });

    // Rough-stone rubble base course. Seen at t=84 s, 124 s and 172 s of the 360 walk as
    // an irregular pink-brown band ~0.55 m high, emphatically not polished granite.
    this.rubblePlinth = new THREE.MeshStandardMaterial({
      map: this.loadTex('game-assets/textures_hdri/painted_plaster_wall_diff_1k.jpg', 8, 1, true),
      normalMap: this.loadTex('game-assets/textures_hdri/painted_plaster_wall_nor_gl_1k.jpg', 8, 1, false),
      normalScale: new THREE.Vector2(0.9, 0.9),
      color: 0xa08070,
      roughness: 0.95,
      metalness: 0.0
    });

    this.balconyBandMaroon = new THREE.MeshStandardMaterial({
      map: this.loadTex('game-assets/textures_hdri/painted_plaster_wall_diff_1k.jpg', 2, 6, true),
      // The band is a painted finish over render, not bare concrete, and it is the
      // darkest large element on the block — measured #5a3d29 in shade, #6c4a33 in sun.
      color: 0x9a6249,
      roughness: 0.88,
      metalness: 0.0
    });

    this.balconyBandTan = new THREE.MeshStandardMaterial({
      map: this.loadTex('game-assets/textures_hdri/painted_plaster_wall_diff_1k.jpg', 3, 1, true),
      // Measured on t=120: the slab edge band reads about #a3765a in sun and #6c4a33 in
      // shade, i.e. a shade darker and browner than the wall (#b18e79), NOT maroon.
      color: 0xa9805c,
      roughness: 0.88,
      metalness: 0.0
    });

    this.securityGrilleGrey = new THREE.MeshStandardMaterial({
      color: 0xb0ada4,
      roughness: 0.55,
      metalness: 0.35
    });

    this.windowSurround = new THREE.MeshStandardMaterial({
      map: this.loadTex('game-assets/textures_hdri/painted_plaster_wall_diff_1k.jpg', 2, 6, true),
      color: 0x8f5c42,
      roughness: 0.86,
      metalness: 0.0
    });

    this.balconyRailSteel = new THREE.MeshStandardMaterial({
      color: 0xa9adae,
      roughness: 0.42,
      metalness: 0.55
    });

    this.columnBandRust = new THREE.MeshStandardMaterial({
      map: this.loadTex('game-assets/textures_hdri/painted_plaster_wall_diff_1k.jpg', 2, 6, true),
      // Same sink as `renderTan`: the plaster map averages 0.67, so a tint equal to the
      // measured sienna (#8a5f52) rendered as near-maroon. Lifted, and slightly desaturated.
      // t=120: the surround reads #a57763 against a wall of #b18e79 — a shade browner, NOT
      // the brick red v11/v12a had. Pulled down in saturation to match.
      color: 0xa88268,
      roughness: 0.84,
      metalness: 0.0
    });

    this.canopyFasciaWhite = new THREE.MeshStandardMaterial({
      map: this.loadTex('game-assets/textures_hdri/white_plaster_02_diff_1k.jpg', 6, 1, true),
      color: 0xf4f3ef,
      roughness: 0.55,
      metalness: 0.0
    });

    // White powder-coated security grilles: vertical bars over the lower glazing.
    this.securityGrilleWhite = new THREE.MeshStandardMaterial({
      color: 0xeeece6,
      roughness: 0.48,
      metalness: 0.1
    });

    this.glazingDarkRecess = new THREE.MeshStandardMaterial({
      color: 0x1c2228,
      roughness: 0.16,
      metalness: 0.25,
      envMapIntensity: 0.85
    });

    this.glazingBlueTint = new THREE.MeshPhysicalMaterial({
      color: 0x5d7d92,
      roughness: 0.08,
      metalness: 0.0,
      transmission: 0.0,
      transparent: true,
      opacity: 0.72,
      reflectivity: 0.62,
      envMapIntensity: 1.1
    });
  }

  /**
   * Applies the macro-variation shader to every ground material.
   *
   * This is the highest-leverage change in the whole surface pass: it is what stops the
   * tiling reading as paint. Each material gets a different macro scale so no two
   * surfaces share a blotch pattern, and asphalt/earth get a dust component because
   * that is what actually accumulates on a Faridabad campus in October.
   */
  private applyGroundRealism(): void {
    const { texture, material } = makeDecalAtlas();
    void texture;
    // Tagged so the layer can be found again after the static merge folds hundreds of decal
    // meshes into one batch (mesh identity is lost, material identity is not).
    material.userData.decal = true;
    material.name = 'groundDecalAtlas';
    this.groundDecalMaterial = material;
    this.groundDecals = new GroundDecalSystem(material, 0x20261031);

    const jobs: Array<[THREE.MeshStandardMaterial, Parameters<typeof patchGroundMaterial>[1]]> = [
      /* Halved. See the note in SurfaceDetail: this is broad noise on a sunlit apron, and
       * anything strong enough to see as texture is also strong enough to see as shade. */
      [this.roadAsphalt, { scaleM: 0.032, albedoStrength: 0.14, roughnessStrength: 0.22, dustStrength: 0.28 }],
      [this.wornApron, { scaleM: 0.045, albedoStrength: 0.12, roughnessStrength: 0.20, dustStrength: 0.26 }],
      [this.concreteRoadSlab, { scaleM: 0.05, albedoStrength: 0.11, roughnessStrength: 0.18, dustStrength: 0.24 }],
      [this.paverBrickRed, { scaleM: 0.06, albedoStrength: 0.22, roughnessStrength: 0.14, dustStrength: 0.28 }],
      [this.paverGreyLight, { scaleM: 0.055, albedoStrength: 0.20, roughnessStrength: 0.16, dustStrength: 0.35 }],
      [this.bareCompactedEarth, { scaleM: 0.028, albedoStrength: 0.34, roughnessStrength: 0.24, dustStrength: 0.7 }],
      [this.zigZagPaver, { scaleM: 0.07, albedoStrength: 0.20, roughnessStrength: 0.14 }],
      [this.concrete, { scaleM: 0.05, albedoStrength: 0.20, roughnessStrength: 0.16 }]
    ];

    for (const [mat, opts] of jobs) {
      if (!mat) continue;
      this.macroExtras.push([mat, patchGroundMaterial(mat, opts)]);
    }
  }

  /* ------------------------------------------------------------------ normal-map strength
   *
   * THE PALE DASHES ON THE ROOFS ARE NORMAL-MAP RELIEF, NOT SHADOWS.
   *
   * It took a controlled test to find that: the same plaster scan, lit from the afternoon sun,
   * reproduces the dashes with no shadow map, no AO and no decals involved. The scan's normal
   * map is a trowel-dragged plaster with directional lobes; on a large flat pale roof under a
   * low sun, those lobes tilt the shading normal just enough to print as regular pale dashes
   * separated by the darker flat between them. Killing the shadow map changed nothing because
   * the shadow map was never involved.
   *
   * `normalScale` is the strength of that term. These are the authored values, kept so a
   * comfortable default can be restored with `?nmul=1`.
   */
  private baseNormalScale = new WeakMap<THREE.MeshStandardMaterial, THREE.Vector2>();
  /** Current multiplier applied on top of every authored `normalScale`. */
  public normalMul = 1;

  /* NOTE ON WHY THIS WALKS A SCENE.
   *
   * Scaling `allMaterials` did nothing visible: the static merge CLONES materials per batch,
   * so the originals this library holds are not the ones being drawn. Measured proof - the
   * roof crop's pixel std was 64.29 at nmul=1, 64.30 at nmul=0.35 and 64.30 at nmul=0. A knob
   * that moves no pixel is worse than no knob. The pass therefore walks the live scene. */
  public setNormalMul(k: number, root?: THREE.Object3D): number {
    this.normalMul = k;
    const seen = new Set<THREE.MeshStandardMaterial>();
    const visit = (m: THREE.Material) => {
      const std = m as THREE.MeshStandardMaterial;
      if (!std || !std.isMeshStandardMaterial || !std.normalMap || seen.has(std)) return;
      seen.add(std);
      let base = this.baseNormalScale.get(std);
      if (!base) {
        base = (std.normalScale ?? new THREE.Vector2(1, 1)).clone();
        this.baseNormalScale.set(std, base);
      }
      std.normalScale.set(base.x * k, base.y * k);
    };
    if (root) {
      root.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const mm = mesh.material;
        if (Array.isArray(mm)) mm.forEach(visit); else if (mm) visit(mm);
      });
    }
    for (const m of this.allMaterials) visit(m);
    return this.normalMul;
  }

  /** Strip every map except albedo: the hard "no surface relief at all" switch.

   * This is the guaranteed-out: whatever the dash grid is coming from - normal relief, a
   * roughness map, a baked AO map - removing those maps removes it, and the surface still
   * keeps its colour and its texture detail. */
  public stripRelief(root?: THREE.Object3D): number {
    let n = 0;
    const seen = new Set<THREE.Material>();
    const kill = (m: THREE.Material) => {
      const std = m as THREE.MeshStandardMaterial;
      if (!std || !std.isMeshStandardMaterial || seen.has(std)) return;
      seen.add(std);
      let hit = false;
      if (std.normalMap) { std.normalMap = null; hit = true; }
      if (std.roughnessMap) { std.roughnessMap = null; hit = true; }
      if (std.aoMap) { std.aoMap = null; hit = true; }
      if (std.metalnessMap) { std.metalnessMap = null; hit = true; }
      if (hit) { std.needsUpdate = true; n++; }
    };
    if (root) root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mm = mesh.material;
      if (Array.isArray(mm)) mm.forEach(kill); else if (mm) kill(mm);
    });
    for (const m of this.allMaterials) kill(m);
    return n;
  }

  /** Legacy loop kept for reference: scales only the library's own materials. */
  private _setNormalMulLibraryOnly(k: number): number {
    this.normalMul = k;
    for (const m of this.allMaterials) {
      const std = m as THREE.MeshStandardMaterial;
      if (!std.isMeshStandardMaterial || !std.normalMap) continue;
      let base = this.baseNormalScale.get(std);
      if (!base) {
        base = (std.normalScale ?? new THREE.Vector2(1, 1)).clone();
        this.baseNormalScale.set(std, base);
      }
      std.normalScale.set(base.x * k, base.y * k);
      std.needsUpdate = false;
    }
    return this.normalMul;
  }

  /** Live tuning of the ground macro layer, for judging it in the browser. */
  public tuneGround(s: { albedo?: number; roughness?: number; dust?: number }): void {
    for (const [, extras] of this.macroExtras) {
      if (!extras) continue;
      if (s.albedo !== undefined) extras.uniforms.uAlbedoStrength.value = s.albedo;
      if (s.roughness !== undefined) extras.uniforms.uRoughStrength.value = s.roughness;
      if (s.dust !== undefined) extras.uniforms.uDustStrength.value = s.dust;
    }
  }

  private pinkPaverCache = new Map<string, THREE.MeshStandardMaterial>();
  private kerbCache = new Map<number, THREE.MeshStandardMaterial>();

  /** Black-and-white painted kerb stone, re-tiled to the actual run length (1.4 m blocks). */
  public makeTiledKerb(lengthM: number): THREE.MeshStandardMaterial {
    const reps = THREE.MathUtils.clamp(Math.round(lengthM / 1.4), 1, 160);
    const hit = this.kerbCache.get(reps);
    if (hit) return hit;
    const m = this.paintedKerbStone.clone();
    if (m.map) {
      m.map = m.map.clone();
      m.map.wrapS = THREE.RepeatWrapping;
      m.map.wrapT = THREE.RepeatWrapping;
      m.map.repeat.set(reps, 1);
      m.map.needsUpdate = true;
    }
    this.kerbCache.set(reps, m);
    return m;
  }

  /** Pink-brown interlocking paver band used on the Main Avenue footpath. */
  public makeTiledPinkPaver(widthM: number, lengthM: number): THREE.MeshStandardMaterial {
    const rx = THREE.MathUtils.clamp(Math.round(widthM / 1.1), 1, 12);
    const ry = THREE.MathUtils.clamp(Math.round(lengthM / 1.1), 1, 60);
    const key = `${rx}|${ry}`;
    const hit = this.pinkPaverCache.get(key);
    if (hit) return hit;
    const m = this.pinkCheckeredTile.clone();
    if (m.map) {
      m.map = m.map.clone();
      m.map.wrapS = THREE.RepeatWrapping;
      m.map.wrapT = THREE.RepeatWrapping;
      m.map.repeat.set(rx, ry);
      m.map.needsUpdate = true;
    }
    this.pinkPaverCache.set(key, m);
    return m;
  }

  public makeTiledBrick(widthM: number, heightM: number): THREE.MeshStandardMaterial {
    const rx = Math.max(1, widthM / 2.6);
    const ry = Math.max(1, heightM / 2.2);
    const m = this.redBrick.clone();
    m.map = this.getTiledTexture('game-assets/textures_hdri/red_brick_diff_1k.jpg', rx, ry, true);
    m.normalMap = this.getTiledTexture('game-assets/textures_hdri/red_brick_nor_gl_1k.jpg', rx, ry, false);
    m.roughnessMap = this.getTiledTexture(
      'game-assets/textures_hdri/red_brick_rough_1k.jpg',
      rx,
      ry,
      false
    );
    return m;
  }

  public makeTiledPaverFor(widthM: number, lengthM: number, style: 'paver' | 'pink'): THREE.MeshStandardMaterial {
    return style === 'pink' ? this.makeTiledPinkPaver(widthM, lengthM) : this.makeTiledPaver(widthM, lengthM);
  }

  public makeTiledPaver(widthM: number, lengthM: number): THREE.MeshStandardMaterial {
    const rx = Math.max(1, widthM / 2.2);
    const ry = Math.max(1, lengthM / 2.2);
    const m = this.zigZagPaver.clone();
    m.map = this.getTiledTexture('game-assets/textures_hdri/brick_pavement_02_diff_1k.jpg', rx, ry, true);
    m.normalMap = this.getTiledTexture('game-assets/textures_hdri/brick_pavement_02_nor_gl_1k.jpg', rx, ry, false);
    m.roughnessMap = this.getTiledTexture(
      'game-assets/textures_hdri/brick_pavement_02_rough_1k.jpg',
      rx,
      ry,
      false
    );
    return m;
  }

  /**
   * A LIT WINDOW, AS A TEXTURE RATHER THAN A LIGHT.
   *
   * Every window in the campus is a box with this material on it, so one texture that shows
   * warm interior light — a ceiling glow falling to a darker floor, a curtain edge, a mullion
   * silhouette — turns every single window on at once, at every distance, for the cost of a
   * texture bind. That is the only way "every building glowing equally" is achievable; real
   * light sources per window would be hundreds of them and would still leave the facades
   * black between them.
   *
   * It is emissive, so it ignores the sun and the shadow map: a lit room reads the same on a
   * north wall as on a south one, which is exactly the "shining equally" the night look needs.
   */
  private makeWindowGlowTexture(seedRoad = false): THREE.Texture {
    const S = 256;
    const c = document.createElement('canvas');
    c.width = S;
    c.height = S;
    const ctx = c.getContext('2d')!;

    // Warm interior, brightest at the ceiling, falling off toward the sill.
    const grad = ctx.createLinearGradient(0, 0, 0, S);
    grad.addColorStop(0.0, '#ffe9b8');
    grad.addColorStop(0.28, '#ffd489');
    grad.addColorStop(0.62, '#f2ac57');
    grad.addColorStop(1.0, '#8a5a26');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, S, S);

    // Rooms differ: a couple of darker panes and a curtain edge break the uniformity without
    // ever going dark enough to read as an unlit window.
    ctx.fillStyle = 'rgba(90, 60, 20, 0.28)';
    ctx.fillRect(0, S * 0.55, S * 0.34, S * 0.45);
    ctx.fillStyle = 'rgba(255, 240, 205, 0.35)';
    ctx.fillRect(S * 0.66, 0, S * 0.16, S);
    // curtain / blind hint
    ctx.strokeStyle = 'rgba(120, 80, 30, 0.22)';
    ctx.lineWidth = 3;
    for (let y = 18; y < S * 0.6; y += 14) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(S, y);
      ctx.stroke();
    }

    /* THE MULLIONS AND THE GRILLE STAY DARK.
     *
     * They are structure, not glass: leaving them bright is what makes a night facade read as
     * a printed sheet of glowing rectangles rather than as windows. Drawing them in near-black
     * also lines the glow up with the bars the daytime texture already has there, so the
     * window does not visually "change shape" when night falls.
     */
    ctx.strokeStyle = 'rgba(28, 22, 16, 0.92)';
    for (let x = 32; x < S; x += 32) {
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x, 6);
      ctx.lineTo(x, S - 6);
      ctx.stroke();
    }
    ctx.lineWidth = 12;
    ctx.strokeRect(6, 6, S - 12, S - 12);
    ctx.lineWidth = 8;
    for (const x of [S * 0.34, S * 0.67]) {
      ctx.beginPath();
      ctx.moveTo(x, 6);
      ctx.lineTo(x, S - 6);
      ctx.stroke();
    }

    if (seedRoad) {
      // Ground-floor shopfronts / lit entrances: warmer and brighter, so the street reads as
      // lit from below the buildings rather than only from above.
      const g2 = ctx.createLinearGradient(0, 0, 0, S);
      g2.addColorStop(0, '#fff6d8');
      g2.addColorStop(1, '#ffcf88');
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, S, S);
      ctx.globalAlpha = 1;
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = this.maxAniso;
    return tex;
  }

  /**
   * Turn the campus lights on / off. `t` is 0 (day) … 1 (night).
   *
   * One call, one number: every registered window becomes emissive by the same amount and
   * every tube fitting fades in by the same amount, so the whole campus brightens uniformly
   * instead of a few fittings blowing out. Nothing is added to the light list, so the frame
   * cost is a uniform update per material and nothing else.
   */
  /**
   * Adopt the merged world's material clones.
   *
   * The static merge draws each family of surfaces with a cloned material, so a registry that
   * holds the originals goes stale the moment it runs — see the note in StaticMerge. Every
   * clone carries `userData.familyOf` naming the material it came from, and this maps any
   * registered material onto its clone so the night glow (and anything else registry-based)
   * keeps working on the geometry that is actually in the scene.
   */
  public adoptMergedMaterials(root: THREE.Object3D): void {
    const byName = new Map<string, THREE.MeshStandardMaterial>();
    for (const value of Object.values(this)) {
      const m = value as unknown as THREE.MeshStandardMaterial;
      if (m && typeof m === 'object' && (m as unknown as { isMaterial?: boolean }).isMaterial && m.name) {
        byName.set(m.name, m);
      }
    }
    const seen = new Set<THREE.Material>();
    let adopted = 0;
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const raw of list) {
        const m = raw as THREE.MeshStandardMaterial;
        if (!m || seen.has(m)) continue;
        seen.add(m);
        /* TWO WAYS A MATERIAL LOSES ITS REGISTRY ENTRY.
         *
         * The static merge clones one material per family (tagged `familyOf`); several builders
         * also clone their own finishes before use, and those clones keep only the NAME. Miss
         * either path and that surface silently does not glow — which is how a block can end up
         * with two thirds of its windows lit and the rest dark. Both are caught here. */
        const srcName =
          (m.userData as { familyOf?: string } | undefined)?.familyOf || m.name || '';
        if (!srcName) continue;
        const src = byName.get(srcName);
        if (!src || src === m) continue;
        if (this.windowMaterials.includes(src) && !this.windowMaterials.includes(m)) {
          this.windowMaterials.push(m);
          this.openingWeight.set(m, this.openingWeight.get(src) ?? 1);
          adopted++;
        }
        const wall = this.wallGlowMaterials.find((r) => r.mat === src);
        if (wall && !this.wallGlowMaterials.some((r) => r.mat === m)) {
          this.wallGlowMaterials.push({ mat: m, weight: wall.weight });
          adopted++;
        }
        const road = this.roadMaterials.find((r) => r.mat === src);
        if (road && !this.roadMaterials.some((r) => r.mat === m)) {
          this.roadMaterials.push({ mat: m, base: road.base });
          adopted++;
        }
        const lamp = this.streetLampMaterials.find((r) => r.mat === src);
        if (lamp && !this.streetLampMaterials.some((r) => r.mat === m)) {
          this.streetLampMaterials.push({ mat: m, base: lamp.base });
          adopted++;
        }
      }
    });
    // The clones need their glow applied immediately if night is already running.
    if (this.nightGlow > 0) this.setNightGlow(this.nightGlow);
    if (adopted > 0 && typeof console !== 'undefined') {
      console.info(`[night] adopted ${adopted} merged material families`);
    }
  }

  /** Every material this library created, for repo-wide passes like normal-map strength.
   *
   * Collected once at the end of construction from the instance's own fields: there are ~80
   * `this.x = new THREE.MeshStandardMaterial(...)` assignments above and adding a
   * `this.allMaterials.push(...)` to each of them is a bug waiting to be forgotten. */
  public readonly allMaterials: THREE.Material[] = [];

  /** Populate `allMaterials` from whatever the constructor produced. Idempotent. */
  public collectMaterials(): void {
    this.allMaterials.length = 0;
    for (const v of Object.values(this)) {
      if (v && (v as THREE.Material).isMaterial) this.allMaterials.push(v as THREE.Material);
    }
  }

  public setNightGlow(t: number): void {
    const k = THREE.MathUtils.clamp(t, 0, 1);
    this.nightGlow = k;
    if (!this.windowGlowTexture) {
      this.windowGlowTexture = this.makeWindowGlowTexture(false);
      this.windowGlowRoadTexture = this.makeWindowGlowTexture(true);
    }
    for (const mat of this.windowMaterials) {
      if (!this.windowDayEmissive.has(mat)) {
        this.windowDayEmissive.set(mat, {
          c: (mat.emissive ?? new THREE.Color(0x000000)).clone(),
          i: mat.emissiveIntensity ?? 1
        });
      }
      const day = this.windowDayEmissive.get(mat)!;
      if (k <= 0.001) {
        if (mat.emissiveMap && mat.emissiveMap === this.windowGlowTexture) mat.emissiveMap = null;
        if (mat.emissive && day.c.getHex() !== 0) {
          mat.emissive.copy(day.c);
          mat.emissiveIntensity = day.i;
        } else if (mat.emissive) {
          mat.emissive.setRGB(0, 0, 0);
          mat.emissiveIntensity = 0;
        }
        mat.needsUpdate = true;
        continue;
      }
      if (!mat.emissive) mat.emissive = new THREE.Color(0xffffff);
      if (!mat.emissiveMap) {
        // A WALL IS NOT A WINDOW: it takes a flat warm tone rather than the lit-pane texture,
        // so the storeys above the trees read as washed by light instead of glowing like glass.
        mat.emissiveMap = this.windowGlowTexture;
        mat.emissive.setRGB(1, 1, 1);
        mat.needsUpdate = true;
      }
      // Interior light is warm and always the same brightness per unit of night, which is
      // what "shining equally" means: no window is brighter because of where it stands.
      mat.emissiveIntensity = 1.55 * k * (this.openingWeight.get(mat) ?? 1);
    }
    /* THE FITTINGS GO OUT, DELIBERATELY.
     *
     * The user's instruction is "no physically-looking lights": no fitting may be the thing
     * you see. Street lamps, mast heads and LED strips therefore DIM at night rather than
     * brightening — the illumination they would have provided is already in the windows and
     * in the road wash below, so the hardware itself can disappear into the dark.
     */
    for (const rec of this.streetLampMaterials) {
      rec.mat.emissiveIntensity = rec.base * (1 - 0.82 * k);
    }
    for (const rec of this.wallGlowMaterials) {
      const mat = rec.mat;
      if (!this.wallGlowDayEmissive.has(mat)) {
        this.wallGlowDayEmissive.set(mat, {
          c: (mat.emissive ?? new THREE.Color(0x000000)).clone(),
          i: mat.emissiveIntensity ?? 1,
        });
      }
      const day = this.wallGlowDayEmissive.get(mat)!;
      if (k <= 0.001) {
        if (mat.emissive) mat.emissive.copy(day.c);
        mat.emissiveIntensity = day.i;
        mat.needsUpdate = true;
        continue;
      }
      if (!mat.emissive) mat.emissive = new THREE.Color();
      mat.emissive.setRGB(1.0, 0.86, 0.68);
      mat.emissiveIntensity = rec.weight * k;
    }
    if (!this.roadGlowTexture) this.roadGlowTexture = this.makeRoadGlowTexture();
    for (const rec of this.roadMaterials) {
      const mat = rec.mat;
      if (!mat.emissive) mat.emissive = new THREE.Color(0xffffff);
      if (!mat.emissiveMap) {
        mat.emissiveMap = this.roadGlowTexture;
        mat.needsUpdate = true;
      }
      // Asphalt is a wide, rough, low-gain surface: it takes a lot of light to read as lit,
      // and it must never compete with the windows for the eye.
      mat.emissive.setRGB(0.36, 0.31, 0.26);
      mat.emissiveIntensity = k <= 0.001 ? 0 : 0.55 * k;
    }
  }

  /**
   * THE ROAD AT NIGHT, FROM THE WINDOWS.
   *
   * The user's note is exact: the buildings glow and the roads do not, so the campus reads as
   * lit facades floating on a black sheet. The light that leaves those windows has to land
   * somewhere. It cannot be a point light (banned, and 200 of them would not run), so it is
   * painted into the road's own emissive: a grazing-angle wash from the kerb inward, a warm
   * tone that matches the windows, and a little grain so it is not a flat gradient. The
   * texture is stretched along the road by the material's uv scale and multiplied by
   * `setNightGlow`, so day and sunset are byte-identical to before.
   */
  private makeRoadGlowTexture(): THREE.Texture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, 128, 128);
    // The wash: brightest along the edges (where the buildings and the lamps are) and dimmer
    // down the crown of the carriageway, which is what a lamp-lit street actually looks like.
    /* A LAMP-LIT STREET IS BRIGHTEST IN THE MIDDLE DISTANCE.
     * A constant emissive makes every carriageway on the map equally loud, so the city ring
     * out past the wall competes with the campus and the night reads as a lit-up diagram. The
     * gradient along the texture's own V axis is the falloff: near the viewer the asphalt is
     * at grazing angle and dark, further out it takes the light, and past the boundary it is
     * just another dark street. `uScaleM` on the material sets how often it repeats. */
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    // MID-BRIGHT, LOW CONTRAST, WARM-NEUTRAL. A saturated amber gradient across a road is what
    // reads as a beam; asphalt under mixed sodium and LED light is a dull greyish ochre.
    g.addColorStop(0.0, 'rgba(196, 178, 158, 0.30)');
    g.addColorStop(0.42, 'rgba(210, 192, 170, 0.62)');
    g.addColorStop(0.5, 'rgba(216, 198, 176, 0.70)');
    g.addColorStop(0.58, 'rgba(210, 192, 170, 0.62)');
    g.addColorStop(1.0, 'rgba(196, 178, 158, 0.30)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    // Grain: aggregate in the asphalt catching the light unevenly.
    for (let i = 0; i < 2600; i++) {
      const x = Math.random() * 128;
      const y = Math.random() * 128;
      const a = 0.03 + Math.random() * 0.10;
      ctx.fillStyle = `rgba(${210 + Math.random() * 40 | 0}, ${180 + Math.random() * 40 | 0}, ${140 + Math.random() * 50 | 0}, ${a.toFixed(3)})`;
      ctx.fillRect(x, y, 1 + Math.random() * 2, 1 + Math.random() * 2);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /**
   * A WALL, WASHED BY ITS OWN WINDOWS.
   *
   * Kept in its own list, not in the pane list, because it must never receive the lit-room
   * texture: a facade whose render is tiled with the window glow pattern reads as a wall made
   * of glowing bricks. These get a flat warm emissive with no map, at a low weight — the
   * difference between "the building is lit" and "the building is nothing but holes".
   */
  public registerWallGlowMaterial(mat: THREE.MeshStandardMaterial | undefined, weight: number): void {
    if (!mat) return;
    if (this.wallGlowMaterials.some((r) => r.mat === mat)) return;
    this.wallGlowMaterials.push({ mat, weight });
  }
  private wallGlowMaterials: Array<{ mat: THREE.MeshStandardMaterial; weight: number }> = [];
  private wallGlowDayEmissive = new Map<THREE.MeshStandardMaterial, { c: THREE.Color; i: number }>();

  /** Register a road/paving material so night can give it its own emissive wash. */
  public registerRoadMaterial(mat: THREE.MeshStandardMaterial, base = mat.emissiveIntensity ?? 1): void {
    if (this.roadMaterials.some((r) => r.mat === mat)) return;
    this.roadMaterials.push({ mat, base });
  }

  /* EVERY OPENING GLOWS, NOT JUST THE FOUR THAT HAPPENED TO BE NAMED.
   *
   * The first night pass registered the four obvious window materials, and the user's answer
   * was "every building glowing uniformly". A facade is not only glazing: the deep reveals
   * behind the panes, the shopfront recesses, the curtain-wall sheets and the transom strips
   * all read as dark rectangles in daylight and all read as LIGHT at night. Registering them
   * together, each with the same texture and the same intensity, is what makes the campus
   * light up as one place instead of a scatter of lit panes on dark blocks.
   */
  public registerOpeningMaterial(mat: THREE.MeshStandardMaterial | undefined, weight = 1): void {
    if (!mat) return;
    const m = mat as unknown as THREE.MeshStandardMaterial;
    if (this.windowMaterials.includes(m)) return;
    this.windowMaterials.push(m);
    this.openingWeight.set(m, weight);
  }
  /** Per-material multiplier on the glow, so reveals can be dimmer than the panes. */
  private openingWeight = new Map<THREE.MeshStandardMaterial, number>();

  /** How many materials each night list owns, and how many of them are actually emitting. The
   *  answer to "why is this facade dark" is almost always a count that is one short. */
  public nightAudit(): Record<string, string> {
    const summarise = (list: THREE.MeshStandardMaterial[]): string => {
      const on = list.filter((m) => (m.emissiveIntensity ?? 0) > 0.02).length;
      const mapped = list.filter((m) => !!m.emissiveMap).length;
      return `${on}/${list.length} emitting, ${mapped} mapped`;
    };
    return {
      glow: this.nightGlow.toFixed(2),
      panes: summarise(this.windowMaterials),
      walls: summarise(this.wallGlowMaterials.map((r) => r.mat)),
      roads: summarise(this.roadMaterials.map((r) => r.mat)),
      lamps: `${this.streetLampMaterials.length} dimmed`,
    };
  }

  /** Register a material as a "window" so `setNightGlow` owns its emissive. Idempotent. */
  public registerWindowMaterial(mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial): void {
    const m = mat as unknown as THREE.MeshStandardMaterial;
    if (this.windowMaterials.includes(m)) return;
    this.windowMaterials.push(m);
  }

  /** Register an always-on fitting (lamp head, LED strip) so night can brighten it. */
  public registerStreetLampMaterial(mat: THREE.MeshStandardMaterial): void {
    if (this.streetLampMaterials.some((r) => r.mat === mat)) return;
    this.streetLampMaterials.push({ mat, base: mat.emissiveIntensity ?? 1 });
  }

  private makeMullionedWindowMaterial(): THREE.MeshStandardMaterial {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;

    // Deep realistic smoked charcoal-slate glass interior (never bright cyan!)
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#18222c');
    grad.addColorStop(0.45, '#243342');
    grad.addColorStop(1, '#141c24');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle interior horizontal blinds / ceiling reflection hint
    ctx.fillStyle = 'rgba(215, 225, 235, 0.08)';
    ctx.fillRect(14, 18, 228, 68);
    ctx.strokeStyle = 'rgba(180, 195, 210, 0.09)';
    ctx.lineWidth = 2;
    for (let y = 24; y < 110; y += 10) {
      ctx.beginPath();
      ctx.moveTo(14, y);
      ctx.lineTo(242, y);
      ctx.stroke();
    }

    // Security iron grille bars behind glass
    ctx.strokeStyle = 'rgba(20, 24, 28, 0.65)';
    ctx.lineWidth = 3;
    for (let x = 32; x < 256; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 10);
      ctx.lineTo(x, 246);
      ctx.stroke();
    }

    // Crisp outer & 3-pane casement aluminum/painted frame mullions
    ctx.strokeStyle = '#d8d5ce';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 246, 246);
    ctx.lineWidth = 7;
    for (const x of [86, 170]) {
      ctx.beginPath();
      ctx.moveTo(x, 6);
      ctx.lineTo(x, 250);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(6, 76);
    ctx.lineTo(250, 76);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAniso;
    return new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.18,
      metalness: 0.25
    });
  }

  private makePinkCheckeredTileMaterial(): THREE.MeshStandardMaterial {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#c47b72';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#c88076' : '#ba7168';
        ctx.fillRect(x * 64 + 2, y * 64 + 2, 60, 60);
        ctx.strokeStyle = '#8e5149';
        ctx.lineWidth = 2;
        ctx.strokeRect(x * 64 + 10, y * 64 + 10, 44, 44);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.name = 'barkPainted';
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 4);
    tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.82 });
  }

  private makeAsphaltMaterial(): THREE.MeshStandardMaterial {
    // Real scanned asphalt from the vendored CC0 set (asphalt_02), not a generated
    // canvas. The canvas version was 512x512 of random speckle, which reads as flat
    // grey noise at any distance; the scanned set carries real aggregate, cracks and
    // roughness variation at 1k. `color` is left white on purpose — in three.js
    // material.color MULTIPLIES the map, so tinting here would darken real pixels
    // that are already the colour we photographed.
    return new THREE.MeshStandardMaterial({
      /* THE SCAN IS LAID ONCE, NOT 6 x 36 TIMES.
       *
       * 6 x 36 repeats of a 1K scan over a road slab is a 1.5 m tile, i.e. a visible grid of
       * identical aggregate at exactly the distance the player looks at the road from. That
       * is also where the soft light/dark lozenges on the apron come from: the scan's own
       * mottling, repeated. 2 x 12 gives a 4.5 m tile — large enough that the repeat is not
       * the pattern you notice, and the macro layer (which is world-space and never repeats)
       * supplies the large-scale variation instead.
       */
      map: this.loadTex('game-assets/textures_hdri/asphalt_02_diff_1k.jpg', 2, 12),
      normalMap: this.loadTex('game-assets/textures_hdri/asphalt_02_nor_gl_1k.jpg', 2, 12, false),
      normalScale: new THREE.Vector2(0.34, 0.34),
      roughnessMap: this.loadTex('game-assets/textures_hdri/asphalt_02_rough_1k.jpg', 2, 12, false),
      roughness: 0.92,
      metalness: 0.0
    });
  }

  private makeStackedStoneMaterial(): THREE.MeshStandardMaterial {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#9c8876';
    ctx.fillRect(0, 0, 256, 256);
    const tones = ['#a8927e', '#8c7664', '#b5a08c', '#7d6958'];
    for (let row = 0; row < 16; row++) {
      const y = row * 16;
      let x = (row % 2) * -24;
      while (x < 256) {
        const w = 36 + ((row * 17 + x) % 28);
        ctx.fillStyle = tones[(row + Math.abs(x)) % tones.length];
        ctx.fillRect(x + 1, y + 1, w - 2, 14);
        x += w;
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.name = 'barkPainted';
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(8, 2);
    tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 });
  }

  private makeInteriorFloorMaterial(): THREE.MeshStandardMaterial {
    const tiled = new THREE.MeshStandardMaterial({
      map: this.loadTex('game-assets/textures_hdri/floor_tiles_06_diff_1k.jpg', 8, 8, true),
      normalMap: this.loadTex('game-assets/textures_hdri/floor_tiles_06_nor_gl_1k.jpg', 8, 8, false),
      roughnessMap: this.loadTex('game-assets/textures_hdri/floor_tiles_06_rough_1k.jpg', 8, 8, false),
      color: 0xf2eee6,
      roughness: 0.32,
      metalness: 0.04
    });
    return tiled;
  }

  private makeUnusedInteriorFloorCanvas(): THREE.MeshStandardMaterial {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#e7e2d6';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#cfc8b8';
    ctx.lineWidth = 3;
    for (let i = 0; i <= 256; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.name = 'barkPainted';
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 6);
    tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.34, metalness: 0.05 });
  }

  private make3DRingWallMaterial(): THREE.MeshStandardMaterial {
    // Photo 12: C. V. Raman Ground Lobby 3D white circular-ring decorative wall!
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#f2efe9';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 32; y < 256; y += 64) {
      for (let x = 32; x < 256; x += 64) {
        ctx.strokeStyle = '#d4cfc6';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.arc(x + 2, y + 3, 24, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(x, y, 24, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.name = 'barkPainted';
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 2);
    tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 });
  }

  private makeEinsteinMuralMaterial(): THREE.MeshStandardMaterial {
    // Photo 17: Einstein black-and-white mural on Lal Chowk sloped brick bridge!
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 384;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#f5f3ef';
    ctx.fillRect(0, 0, 512, 384);
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 496, 368);

    ctx.fillStyle = '#111827';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('LEARNING IS A', 26, 86);
    ctx.fillText('CONTINUOUS', 26, 122);
    ctx.fillText('PROCESS', 26, 158);
    ctx.font = '18px serif';
    ctx.fillStyle = '#334155';
    ctx.fillText('E = mc²   •   JCBUST YMCA', 26, 214);

    // Stylized charcoal portrait silhouette on right
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.arc(365, 185, 118, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(365, 195, 76, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(340, 182, 12, 0, Math.PI * 2);
    ctx.arc(390, 182, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(336, 224, 58, 14);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.72 });
  }

  private makeRecruitersWallMaterial(): THREE.MeshStandardMaterial {
    // Photo 16: Placement Cell "OUR RECRUITERS" company grid board!
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 512;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 1024, 512);
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, 1010, 498);

    ctx.fillStyle = '#b91c1c';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('OUR RECRUITERS — J.C. BOSE UNIVERSITY (YMCA)', 512, 52);

    const companies = [
      ['AMAZON', '#ea580c'], ['ADOBE', '#dc2626'], ['SAMSUNG', '#1d4ed8'], ['WALMART', '#0284c7'], ['FLIPKART', '#eab308'], ['MARUTI', '#1e40af'],
      ['GOLDMAN SACHS', '#0f172a'], ['YAMAHA', '#dc2626'], ['HCL TECH', '#0369a1'], ['UBER', '#111827'], ['CAPGEMINI', '#0284c7'], ['ESCORTS', '#b91c1c'],
      ['TATA', '#1d4ed8'], ['BOSCH', '#dc2626'], ['KPMG', '#1e3a8a'], ['THALES', '#312e81'], ['DENSO', '#b91c1c'], ['JIO', '#dc2626']
    ];
    for (let r = 0; r < 3; r++) {
      for (let col = 0; col < 6; col++) {
        const [name, hex] = companies[r * 6 + col];
        const bx = 36 + col * 160;
        const by = 82 + r * 132;
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 3;
        ctx.strokeRect(bx, by, 144, 110);
        ctx.fillStyle = hex;
        ctx.font = 'bold 18px sans-serif';
        ctx.fillText(name, bx + 72, by + 62);
      }
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 });
  }

  private makePaintedIndianBarkMaterial(): THREE.MeshStandardMaterial {
    // Real campus trunks are grey-brown bark with a short white lime-washed band
    // only at the very base. An earlier version painted red/white stripes up the
    // whole trunk, which read as candy-striping at distance.
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 512;
    const ctx = c.getContext('2d')!;

    // Bark
    ctx.fillStyle = '#5b5044';
    ctx.fillRect(0, 0, 128, 512);
    for (let i = 0; i < 900; i++) {
      const x = Math.random() * 128;
      const y = Math.random() * 512;
      const v = Math.random();
      const r = 58 + v * 46;
      const g = 50 + v * 40;
      const b = 42 + v * 34;
      ctx.fillStyle = `rgba(${r | 0},${g | 0},${b | 0},${0.25 + Math.random() * 0.45})`;
      ctx.fillRect(x, y, 1 + Math.random() * 2.5, 5 + Math.random() * 26);
    }

    // Lime-washed base: the lower ~9% only, and not clean white — the real band is
    // whitewash over bark, so it is mottled grey-cream, not paint.
    const baseH = 512 * 0.91;
    ctx.fillStyle = '#cfc9b8';
    ctx.fillRect(0, baseH, 128, 512 - baseH);
    ctx.fillStyle = 'rgba(200,196,182,0.55)';
    for (let i = 0; i < 60; i++) {
      ctx.fillRect(Math.random() * 128, baseH + Math.random() * 60, 2, 3 + Math.random() * 10);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.name = 'barkPainted';
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAniso;

    return new THREE.MeshStandardMaterial({
      map: tex,
      bumpMap: tex,
      bumpScale: 0.5,
      roughness: 0.95,
      metalness: 0.0
    });
  }

  private makeLalChowkGridMaterial(): THREE.MeshStandardMaterial {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#8b9094';
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#858b90' : '#7e8489';
        ctx.fillRect(x * 128 + 7, y * 128 + 7, 114, 114);
      }
    }
    // Crisp light-grey concrete divider grid bands with dark corner squares (Photo 06 & 17!)
    ctx.fillStyle = '#cfd4d8';
    for (let i = 0; i <= 512; i += 128) {
      ctx.fillRect(i - 6, 0, 12, 512);
      ctx.fillRect(0, i - 6, 512, 12);
    }
    ctx.fillStyle = '#33383d';
    for (let y = 0; y <= 512; y += 128) {
      for (let x = 0; x <= 512; x += 128) {
        ctx.fillRect(x - 6, y - 6, 12, 12);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.name = 'barkPainted';
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAniso;
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.62 });
  }

  private makeCurbMaterial(): THREE.MeshStandardMaterial {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, 0, 128, 64);
    ctx.fillStyle = '#1e242b';
    ctx.fillRect(128, 0, 128, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.name = 'barkPainted';
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(28, 1);
    tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.78 });
  }

  private makeBasketballCourtMaterial(): THREE.MeshStandardMaterial {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 1024;
    const ctx = c.getContext('2d')!;
    // Photo 07: Weathered concrete apron + light-blue & warm-ochre center circle/keys!
    ctx.fillStyle = '#c4beb2';
    ctx.fillRect(0, 0, 512, 1024);
    ctx.fillStyle = '#6da4cc';
    ctx.fillRect(36, 36, 440, 952);
    ctx.fillStyle = '#d9be6c';
    ctx.fillRect(176, 36, 160, 190);
    ctx.fillRect(176, 798, 160, 190);
    ctx.beginPath();
    ctx.arc(256, 512, 82, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 8;
    ctx.strokeRect(36, 36, 440, 952);
    ctx.beginPath();
    ctx.moveTo(36, 512);
    ctx.lineTo(476, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(256, 512, 82, 0, Math.PI * 2);
    ctx.stroke();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAniso;
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 });
  }

  private makeSolarPanelMaterial(): THREE.MeshStandardMaterial {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#102544';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, 250, 250);
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 1.5;
    for (let i = 32; i < 256; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 6);
      ctx.lineTo(i, 250);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(6, i);
      ctx.lineTo(250, i);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    // A PV panel is a dark blue-violet wafer under glass, and it is never pale. metalness
    // 0.65 on a bright albedo turned every solar array on the campus into a white sheet
    // from above, which is why the library and Shakuntalam roofs read as light boxes.
    return new THREE.MeshStandardMaterial({
      map: tex,
      color: 0x5b6a86,
      roughness: 0.34,
      metalness: 0.35
    });
  }

  public makeSignBoardMaterial(
    title: string,
    subtitle = '',
    bgHex = '#1e4ea8',
    fgHex = '#ffffff',
    accentHex = '#fbbf24',
    withLogoCrest = false,
    textScale = 1
  ): THREE.MeshStandardMaterial {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 220;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, c.width, c.height);

    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, c.width - 10, c.height - 10);

    let textCenterX = c.width / 2;
    if (withLogoCrest) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(88, c.height / 2, 58, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#b91c1c';
      ctx.lineWidth = 7;
      ctx.stroke();
      ctx.fillStyle = '#1e293b';
      ctx.font = 'bold 21px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('JCBUST', 88, c.height / 2 + 7);
      textCenterX = c.width / 2 + 42;
    }

    ctx.fillStyle = fgHex;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // A board whose lettering has to fill the panel (the Shri Krishna Bhawan fascia)
    // passes textScale > 1; everything else keeps the small institutional lettering.
    const fontSize = (title.length > 38 ? 31 : title.length > 26 ? 39 : 46) * textScale;
    ctx.font = `bold ${fontSize}px "Segoe UI", Arial, sans-serif`;
    ctx.fillText(title, textCenterX, subtitle ? 82 : (textScale > 1 ? c.height / 2 : 110));

    if (subtitle) {
      ctx.fillStyle = accentHex;
      ctx.font = 'bold 23px "Segoe UI", Arial, sans-serif';
      ctx.fillText(subtitle, textCenterX, 152);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAniso;
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.36, metalness: 0.1 });
  }
}
