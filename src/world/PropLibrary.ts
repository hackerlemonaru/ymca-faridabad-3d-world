import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { assetUrl } from '../config/assets';
import { MaterialLibrary } from './MaterialLibrary';
import { WalkableWorldPhysics } from './WalkableWorldPhysics';
import { buildTemplateLods, type LodStats } from './PropLod';

export type PropId =
  | 'SchoolDesk_01'
  | 'SchoolChair_01'
  | 'Shelf_01'
  | 'WoodenTable_01'
  | 'WoodenChair_01'
  | 'GreenChair_01'
  | 'metal_office_desk'
  | 'ceiling_fan'
  | 'bench_vice_01'
  | 'exterior_aircon_unit';

const PROP_PATHS: Record<PropId, string> = {
  SchoolDesk_01: 'game-assets/props/ph_models/SchoolDesk_01/SchoolDesk_01_1k.gltf',
  SchoolChair_01: 'game-assets/props/ph_models/SchoolChair_01/SchoolChair_01_1k.gltf',
  Shelf_01: 'game-assets/props/ph_models/Shelf_01/Shelf_01_1k.gltf',
  WoodenTable_01: 'game-assets/props/ph_models/WoodenTable_01/WoodenTable_01_1k.gltf',
  WoodenChair_01: 'game-assets/props/ph_models/WoodenChair_01/WoodenChair_01_1k.gltf',
  GreenChair_01: 'game-assets/props/ph_models/GreenChair_01/GreenChair_01_1k.gltf',
  metal_office_desk: 'game-assets/props/ph_models/metal_office_desk/metal_office_desk_1k.gltf',
  ceiling_fan: 'game-assets/props/ph_models/ceiling_fan/ceiling_fan_1k.gltf',
  bench_vice_01: 'game-assets/props/ph_models/bench_vice_01/bench_vice_01_1k.gltf',
  exterior_aircon_unit: 'game-assets/props/ph_models/exterior_aircon_unit/exterior_aircon_unit_1k.gltf'
};

export class PropLibrary {
  private gltfLoader = new GLTFLoader();
  private templates = new Map<PropId, THREE.Group>();
  private spinningFans: THREE.Object3D[] = [];
  private mats: MaterialLibrary;
  private physics: WalkableWorldPhysics;
  /** What the prop simplification pass achieved. See PropLod.ts. */
  public lodStats: LodStats | null = null;

  constructor(mats: MaterialLibrary, physics: WalkableWorldPhysics) {
    this.mats = mats;
    this.physics = physics;
  }

  public async loadAll(onProgress?: (msg: string) => void): Promise<void> {
    const entries = Object.entries(PROP_PATHS) as [PropId, string][];
    await Promise.all(
      entries.map(async ([id, rel]) => {
        try {
          const gltf = await this.gltfLoader.loadAsync(assetUrl(rel));
          gltf.scene.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              child.castShadow = true;
              child.receiveShadow = true;
            }
          });
          this.templates.set(id, gltf.scene);
          onProgress?.(`Loaded 3D furniture: ${id}`);
        } catch (err) {
          console.warn(`Fallback prop for ${id}:`, err);
        }
      })
    );
    await this.buildLods();
  }

  /**
   * Build the simplified twin of every prop template, once.
   *
   * This is where the frame rate comes back. Measured on real hardware, 11.3 of the frame's
   * 12 M triangles were three prop types — 460 chairs at 14.4 k triangles each, plus lamps and
   * fans. Those meshes are authored elsewhere and cannot be fixed at source, but they are
   * also never looked at closely: a chair across a lecture hall is 15 px tall. One simplified
   * mesh per template, swapped in by distance, removes nine tenths of that for no visible
   * change where the player is standing.
   */
  private async buildLods(): Promise<void> {
    try {
      const { lods, stats, triByTemplate } = await buildTemplateLods(this.templates);
      this.lodStats = stats;
      let swapped = 0;
      for (const [geo, cheap] of lods) {
        // Swap the TEMPLATE geometry, so every clone spawned afterwards - and every batch the
        // static optimiser builds from them - is already simplified.
        for (const tpl of this.templates.values()) {
          tpl.traverse((o) => {
            const m = o as THREE.Mesh;
            if (m.isMesh && m.geometry === geo) {
              swapped += 1;
              m.geometry = cheap;
              m.castShadow = false; // interior furniture: its shadow was never visible
            }
          });
        }
        geo.dispose();
      }
      void triByTemplate;
      // eslint-disable-next-line no-console
      console.log(`[lod] swapped ${swapped} template meshes; per-template tris`, triByTemplate);
      // eslint-disable-next-line no-console
      console.log(
        `[lod] ${stats.simplified} prop meshes simplified: ` +
          `${(stats.before / 1000).toFixed(0)}k -> ${(stats.after / 1000).toFixed(0)}k tris ` +
          `(${Math.round((1 - stats.after / Math.max(1, stats.before)) * 100)}% removed)`
      );
    } catch (err) {
      // A missing simpifier must never stop the world from loading: the game just runs at
      // full detail, exactly as it did before this existed.
      console.warn('[lod] disabled:', err);
    }
  }



  public spawnProp(
    parent: THREE.Object3D,
    id: PropId,
    x: number,
    y: number,
    z: number,
    rotY = 0,
    scale: [number, number, number] = [1, 1, 1],
    tintColorHex?: number
  ): THREE.Object3D | null {
    const tpl = this.templates.get(id);
    if (!tpl) return null;
    const clone = tpl.clone(true);
    if (tintColorHex !== undefined) {
      clone.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          const m = c as THREE.Mesh;
          const orig = Array.isArray(m.material) ? m.material[0] : m.material;
          const next = (orig as THREE.MeshStandardMaterial).clone();
          next.color.setHex(tintColorHex);
          m.material = next;
        }
      });
    }
    clone.position.set(x, y, z);
    clone.rotation.y = rotY;
    clone.scale.set(scale[0], scale[1], scale[2]);
    parent.add(clone);
    if (id === 'ceiling_fan') {
      // animated, so the static-batch optimiser must leave it alone
      clone.traverse((o) => { o.userData.noMerge = true; });
      this.spinningFans.push(clone);
    }
    return clone;
  }

  public update(dt: number): void {
    for (let i = 0; i < this.spinningFans.length; i++) {
      this.spinningFans[i].rotation.y += dt * 6.2;
    }
  }

  public addCeilingFansAndLights(
    parent: THREE.Object3D,
    minX: number,
    minZ: number,
    maxX: number,
    maxZ: number,
    ceilY: number,
    cols = 2,
    rows = 2
  ): void {
    const glowMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff8e7,
      emissiveIntensity: 1.45,
      roughness: 0.25
    });
    const dx = (maxX - minX) / (cols + 1);
    const dz = (maxZ - minZ) / (rows + 1);
    for (let ix = 1; ix <= cols; ix++) {
      for (let iz = 1; iz <= rows; iz++) {
        const fx = minX + dx * ix;
        const fz = minZ + dz * iz;
        this.spawnProp(parent, 'ceiling_fan', fx, ceilY - 0.04, fz, (ix + iz) * 0.7, [0.95, 0.95, 0.95]);

        const tube = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.05, 0.22), glowMat);
        tube.position.set(fx + 1.35, ceilY - 0.04, fz);
        parent.add(tube);
      }
    }
  }

  /**
   * 1. Classic 1969 Red-Brick Block Classroom (Photo 01_classic_1969_redbrick_block_chalkboard_classroom)
   * White ceramic lower tile dado + green chalkboard + wooden podium + rows of desks!
   */
  public furnishClassroom(
    parent: THREE.Object3D,
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    floorY: number,
    ceilY: number,
    facingNorth = true
  ): void {
    const cx = (minX + maxX) * 0.5;
    const frontZ = facingNorth ? minZ + 0.35 : maxZ - 0.35;
    const deskRot = facingNorth ? Math.PI : 0;

    // White ceramic dado rail along classroom side walls (Photo 01!)
    const lenZ = maxZ - minZ - 0.6;
    const dadoMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
    for (const wx of [minX + 0.06, maxX - 0.06]) {
      const dado = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.05, lenZ), dadoMat);
      dado.position.set(wx, floorY + 0.53, (minZ + maxZ) * 0.5);
      parent.add(dado);
    }

    // Green Chalkboard in silver aluminum frame
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(Math.min(5.2, (maxX - minX) * 0.65), 1.35, 0.07),
      this.mats.makeSignBoardMaterial(
        'JCBUST • DEPT. OF ENGINEERING',
        'B.TECH LECTURE — DATA STRUCTURES & THERMODYNAMICS',
        '#1b4332',
        '#f1f5f9',
        '#cbd5e1'
      )
    );
    board.position.set(cx, floorY + 1.85, frontZ);
    parent.add(board);

    // Teacher's podium & desk
    const podZ = facingNorth ? minZ + 1.7 : maxZ - 1.7;
    this.spawnProp(parent, 'metal_office_desk', cx - 1.6, floorY, podZ, facingNorth ? 0 : Math.PI);
    this.spawnProp(parent, 'WoodenChair_01', cx - 1.6, floorY, podZ + (facingNorth ? -0.75 : 0.75), facingNorth ? 0 : Math.PI, [0.9, 0.46, 0.9]);

    const startZ = facingNorth ? minZ + 3.6 : maxZ - 3.6;
    const stepZ = facingNorth ? 1.85 : -1.85;
    const numRows = Math.min(5, Math.max(2, Math.floor((maxZ - minZ - 4.5) / 1.85)));
    const numCols = Math.min(5, Math.max(2, Math.floor((maxX - minX - 2.4) / 1.75)));
    const colStart = cx - ((numCols - 1) * 1.7) * 0.5;

    for (let r = 0; r < numRows; r++) {
      const rz = startZ + r * stepZ;
      for (let c = 0; c < numCols; c++) {
        const rx = colStart + c * 1.7;
        this.spawnProp(parent, 'SchoolDesk_01', rx, floorY, rz, deskRot, [1.1, 1.05, 1.05]);
        this.spawnProp(
          parent,
          'SchoolChair_01',
          rx,
          floorY,
          rz + (facingNorth ? 0.52 : -0.52),
          deskRot,
          [1.05, 1.05, 1.05]
        );
      }
    }

    this.addCeilingFansAndLights(parent, minX, minZ, maxX, maxZ, ceilY, 2, 2);
  }

  /**
   * 2. Computer Lab with Wooden Cubicle Partitions & PCs (Photo 05_computer_lab_cubicles_and_false_ceiling)
   */
  public furnishComputerLab(
    parent: THREE.Object3D,
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    floorY: number,
    ceilY: number
  ): void {
    const woodLight = new THREE.MeshStandardMaterial({ color: 0xd8c7a8, roughness: 0.65 });
    const monitorScreen = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x1e3a8a,
      emissiveIntensity: 0.55,
      roughness: 0.2
    });

    for (let rz = minZ + 3.2; rz <= maxZ - 2.8; rz += 2.6) {
      for (let rx = minX + 2.2; rx <= maxX - 2.2; rx += 3.2) {
        // Long 2-seat cubicle desk
        const deskTop = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.06, 0.8), this.mats.walnutWood);
        deskTop.position.set(rx, floorY + 0.74, rz);
        const backDiv = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.52, 0.04), woodLight);
        backDiv.position.set(rx, floorY + 1.0, rz - 0.38);
        const midDiv = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.52, 0.8), woodLight);
        midDiv.position.set(rx, floorY + 1.0, rz);
        parent.add(deskTop, backDiv, midDiv);

        for (const ox of [-0.6, 0.6]) {
          const mon = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.34, 0.04), monitorScreen);
          mon.position.set(rx + ox, floorY + 0.98, rz - 0.2);
          const cpu = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, 0.38), this.mats.darkSteel);
          cpu.position.set(rx + ox + 0.36, floorY + 0.22, rz - 0.1);
          parent.add(mon, cpu);
          this.spawnProp(parent, 'SchoolChair_01', rx + ox, floorY, rz + 0.52, Math.PI, [1.0, 1.0, 1.0]);
        }
      }
    }
    this.addCeilingFansAndLights(parent, minX, minZ, maxX, maxZ, ceilY, 2, 2);
  }

  /**
   * 3. Pt. Deen Dayal Upadhyay Central Library (Photos 01, 02, 03!)
   * Tall bookstack aisles + Sky-Blue cushioned reading chairs + Issue/Return Counter + Split ACs!
   */
  public furnishLibrary(
    parent: THREE.Object3D,
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    floorY: number,
    ceilY: number
  ): void {
    const cx = (minX + maxX) * 0.5;
    const bookColors = [0x991b1b, 0x1e40af, 0x065f46, 0xb45309, 0x4c1d95, 0x0f766e, 0xd97706];

    // Circulation / Book Issue & Return Counter near North entry (Photo 03)
    const counter = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.02, 0.95), this.mats.walnutWood);
    counter.position.set(cx + 4.8, floorY + 0.51, minZ + 3.2);
    const counterTop = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.06, 1.05), this.mats.creamPlaster);
    counterTop.position.set(cx + 4.8, floorY + 1.04, minZ + 3.2);
    parent.add(counter, counterTop);
    this.physics.addWallCenterSize(counter.position, new THREE.Vector3(4.2, 1.1, 1.0));

    const libSign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 0.65),
      this.mats.makeSignBoardMaterial(
        'BOOK ISSUE & RETURN COUNTER',
        'CENTRAL LIBRARY • 80,000+ VOLUMES & DIGITAL E-JOURNALS',
        '#1e3a8a',
        '#ffffff',
        '#93c5fd'
      )
    );
    libSign.position.set(cx + 4.8, floorY + 2.35, minZ + 0.25);
    parent.add(libSign);

    // West side: Tall Bookstack Aisles (Photo 02_central_library_book_stack_aisles.jpg)
    const shelfSteelMat = new THREE.MeshStandardMaterial({ color: 0xbab3a6, roughness: 0.55, metalness: 0.35 });
    for (let sx = minX + 2.2; sx <= cx - 1.2; sx += 2.55) {
      for (let sz = minZ + 4.8; sz <= maxZ - 2.6; sz += 2.3) {
        this.spawnProp(parent, 'Shelf_01', sx, floorY, sz, Math.PI * 0.5, [1.2, 1.15, 1.1]);
        // Side end-panel with white stack classification card
        const sideEnd = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.15, 0.06), shelfSteelMat);
        sideEnd.position.set(sx, floorY + 1.08, sz - 0.95);
        parent.add(sideEnd);

        // Multi-colored packed textbook rows across 4 shelf tiers!
        for (let tier = 0; tier < 4; tier++) {
          const bookRow = new THREE.Mesh(
            new THREE.BoxGeometry(0.32, 0.28, 1.55),
            new THREE.MeshStandardMaterial({
              color: bookColors[(Math.abs(Math.round(sx + sz)) + tier) % bookColors.length],
              roughness: 0.72
            })
          );
          bookRow.position.set(sx, floorY + 0.42 + tier * 0.46, sz);
          parent.add(bookRow);
        }
      }
    }

    // East side of Library: Long Reading Tables + SKY-BLUE Cushioned Study Chairs (Photo 01!)
    for (let rz = minZ + 6.5; rz <= maxZ - 3.0; rz += 3.6) {
      for (const tx of [cx + 2.8, cx + 6.8]) {
        if (tx > maxX - 2.0) continue;
        this.spawnProp(parent, 'WoodenTable_01', tx, floorY, rz, 0, [1.65, 1.38, 1.25]);
        // 4 Sky-Blue cushioned study chairs per reading table (exact match to Photo 01!)
        for (const ox of [-0.65, 0.65]) {
          this.spawnProp(parent, 'GreenChair_01', tx + ox, floorY, rz - 0.72, 0, [1, 1, 1], 0x2b7de9);
          this.spawnProp(parent, 'GreenChair_01', tx + ox, floorY, rz + 0.72, Math.PI, [1, 1, 1], 0x2b7de9);
        }
      }
    }

    // Wall-mounted white split AC units inside reading hall (Photo 01!)
    for (let az = minZ + 5; az <= maxZ - 4; az += 7) {
      const ac = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.32, 1.05), this.mats.whitePlaster);
      ac.position.set(maxX - 0.22, ceilY - 0.65, az);
      parent.add(ac);
    }

    this.addCeilingFansAndLights(parent, minX, minZ, maxX, maxZ, ceilY, 3, 3);
  }

  /**
   * 4. INDIAN OVERSEAS BANK (IOB — YMCA Sector-6 Branch IFSC IOBA0001466) + 24x7 ATM VESTIBULE!
   * Distinct bank interior: Glass Teller Cubicles, Cash Machines, Token Display, Cheque Stand, Manager Cabin & Vault!
   */
  public furnishIndianOverseasBank(
    parent: THREE.Object3D,
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    floorY: number,
    ceilY: number
  ): void {
    // Partition dividing Main Bank Hall (minX .. maxX - 5.5) and 24x7 ATM Vestibule (maxX - 5.5 .. maxX)
    const atmDivX = maxX - 4.7;
    const partWall = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, ceilY - floorY, maxZ - minZ - 0.4),
      this.mats.whitePlaster
    );
    partWall.position.set(atmDivX, (floorY + ceilY) * 0.5, (minZ + maxZ) * 0.5);
    parent.add(partWall);
    this.physics.addWallCenterSize(partWall.position, new THREE.Vector3(0.26, ceilY - floorY, maxZ - minZ));

    // --- A. 24x7 ATM & CDM VESTIBULE (Right Bay, matching Photo 16_34_iob_bank_and_atm.jpg!) ---
    const atmScreenMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.95,
      roughness: 0.15
    });
    const cardLedMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x22c55e,
      emissiveIntensity: 1.4
    });

    for (const [idx, ax] of [[0, atmDivX + 1.2], [1, atmDivX + 3.15]] as [number, number][]) {
      const atmGroup = new THREE.Group();
      atmGroup.position.set(ax, floorY, minZ + 1.35);

      const body = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.62, 0.85), this.mats.chromeMetal);
      body.position.y = 0.81;
      const blueHood = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.36, 0.9), this.mats.iobBlue);
      blueHood.position.set(0, 1.52, 0.02);
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.34), atmScreenMat);
      screen.position.set(0, 1.18, 0.435);
      const keypad = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.06, 0.24), this.mats.darkSteel);
      keypad.position.set(0, 0.88, 0.46);
      const cardSlot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.05), cardLedMat);
      cardSlot.position.set(0.28, 1.08, 0.44);
      const cashSlot = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.06, 0.04), this.mats.darkSteel);
      cashSlot.position.set(0, 0.72, 0.44);

      atmGroup.add(body, blueHood, screen, keypad, cardSlot, cashSlot);
      parent.add(atmGroup);
      this.physics.addWallCenterSize(
        new THREE.Vector3(ax, floorY + 0.8, minZ + 1.35),
        new THREE.Vector3(1.0, 1.65, 0.95)
      );

      const atmLabel = new THREE.Mesh(
        new THREE.PlaneGeometry(1.1, 0.32),
        this.mats.makeSignBoardMaterial(
          idx === 0 ? 'IOB 24x7 ATM' : 'CASH DEPOSIT (CDM)',
          'INSERT RUPAY / VISA / MASTERCARD',
          '#164187',
          '#ffffff',
          '#38bdf8'
        )
      );
      atmLabel.position.set(ax, floorY + 2.05, minZ + 0.35);
      parent.add(atmLabel);
    }

    // --- B. MAIN INDIAN OVERSEAS BANK BRANCH HALL (Left Bays!) ---
    const bankMinX = minX + 0.4;
    const bankMaxX = atmDivX - 0.3;
    const bankCx = (bankMinX + bankMaxX) * 0.5;

    // Blue-and-White IOB Corporate Fascia Ribbon along rear wall
    const iobHeader = new THREE.Mesh(
      new THREE.PlaneGeometry(bankMaxX - bankMinX - 1.5, 0.78),
      this.mats.makeSignBoardMaterial(
        'इण्डियन ओवरसीज बैंक  •  INDIAN OVERSEAS BANK',
        'YMCA UNIVERSITY SECTOR-6 BRANCH  |  IFSC: IOBA0001466',
        '#164187',
        '#ffffff',
        '#fbbf24'
      )
    );
    iobHeader.position.set(bankCx - 1.5, floorY + 2.85, minZ + 0.25);
    parent.add(iobHeader);

    // 3 Glass-Partitioned Teller / Cashier Cubicles along North half of Bank (Z = minZ + 3.8)
    const counterZ = minZ + 4.2;
    const counterLabels = [
      ['COUNTER 1 — CASHIER', 'CASH DEPOSIT & WITHDRAWAL'],
      ['COUNTER 2 — STUDENT FEE', 'CHALLAN / DD / RTGS / NEFT'],
      ['COUNTER 3 — ENQUIRY', 'PASSBOOK & ACCOUNT SERVICES']
    ];
    for (let i = 0; i < 3; i++) {
      const tx = bankMinX + 2.8 + i * 5.2;
      // Front wooden + blue counter base
      const base = new THREE.Mesh(new THREE.BoxGeometry(4.5, 1.08, 0.9), this.mats.iobBlue);
      base.position.set(tx, floorY + 0.54, counterZ);
      const ledge = new THREE.Mesh(new THREE.BoxGeometry(4.65, 0.07, 1.06), this.mats.whitePlaster);
      ledge.position.set(tx, floorY + 1.1, counterZ);
      // Toughened security glass screen with deal tray gap
      const glassPane = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.05, 0.04), this.mats.bankTellerGlass);
      glassPane.position.set(tx, floorY + 1.66, counterZ + 0.35);
      // Circular stainless speak-hole ring
      const speakRing = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 16), this.mats.chromeMetal);
      speakRing.rotation.x = Math.PI * 0.5;
      speakRing.position.set(tx, floorY + 1.58, counterZ + 0.35);
      // Side privacy partition between counters
      const sideDiv = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.2, 2.1), this.mats.walnutWood);
      sideDiv.position.set(tx + 2.35, floorY + 1.1, counterZ - 0.5);
      // Counter header sign
      const cSign = new THREE.Mesh(
        new THREE.PlaneGeometry(3.8, 0.38),
        this.mats.makeSignBoardMaterial(counterLabels[i][0], counterLabels[i][1], '#0f2d63', '#ffffff', '#fde047')
      );
      cSign.position.set(tx, floorY + 2.32, counterZ + 0.38);

      // Teller PC + Cash Note Counting Machine + Banker Chair behind glass!
      const pc = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.34, 0.05), atmScreenMat);
      pc.position.set(tx - 0.65, floorY + 1.3, counterZ - 0.1);
      const cashCounter = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.28), this.mats.whitePlaster);
      cashCounter.position.set(tx + 0.75, floorY + 1.24, counterZ + 0.05);
      this.spawnProp(parent, 'WoodenChair_01', tx, floorY, counterZ - 1.05, 0, [0.95, 0.46, 0.95]);

      parent.add(base, ledge, glassPane, speakRing, sideDiv, cSign, pc, cashCounter);
      this.physics.addWallCenterSize(
        new THREE.Vector3(tx, floorY + 1.1, counterZ),
        new THREE.Vector3(4.6, 2.2, 1.05)
      );
    }

    // Glowing Red-on-Black Digital Token Number Board!
    const tokenBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 0.55),
      this.mats.makeSignBoardMaterial(
        'TOKEN 042 → CTR 1',
        'TOKEN 043 → CTR 2   |   WELCOME TO IOB',
        '#090d16',
        '#ef4444',
        '#38bdf8'
      )
    );
    tokenBoard.position.set(bankMaxX - 2.2, floorY + 2.55, counterZ + 0.42);
    parent.add(tokenBoard);

    // Heavy Steel Strongroom / Bank Vault Door at Back-Right of Teller Zone!
    const vaultDoor = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.25, 0.24), this.mats.chromeMetal);
    vaultDoor.position.set(bankMaxX - 2.1, floorY + 1.125, minZ + 0.32);
    const vaultWheel = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.035, 8, 16), this.mats.darkSteel);
    vaultWheel.position.set(bankMaxX - 1.85, floorY + 1.18, minZ + 0.48);
    parent.add(vaultDoor, vaultWheel);

    // Central Customer Cheque / Deposit-Slip Writing Stand + Linked Waiting Chairs!
    const slipStand = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.05, 0.75), this.mats.iobBlue);
    slipStand.position.set(bankCx - 1.5, floorY + 0.525, maxZ - 4.2);
    const slipGlass = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.05, 0.82), this.mats.bankTellerGlass);
    slipGlass.position.set(bankCx - 1.5, floorY + 1.07, maxZ - 4.2);
    parent.add(slipStand, slipGlass);

    for (const wx of [bankMinX + 3.0, bankMinX + 4.4, bankMinX + 5.8, bankCx + 2.2, bankCx + 3.6]) {
      this.spawnProp(parent, 'GreenChair_01', wx, floorY, maxZ - 3.6, Math.PI, [1, 1, 1], 0x1e40af);
    }

    // Branch Manager Glass Cabin on West end of Bank
    const mgrGlass = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.4, 4.2), this.mats.bankTellerGlass);
    mgrGlass.position.set(bankMinX + 4.2, floorY + 1.2, maxZ - 2.6);
    parent.add(mgrGlass);
    this.spawnProp(parent, 'metal_office_desk', bankMinX + 2.1, floorY, maxZ - 2.6, Math.PI * 0.5);
    this.spawnProp(parent, 'WoodenChair_01', bankMinX + 1.2, floorY, maxZ - 2.6, Math.PI * 0.5, [0.95, 0.46, 0.95]);

    this.addCeilingFansAndLights(parent, minX, minZ, maxX, maxZ, ceilY, 3, 2);
  }

  /**
   * 5. Shri Krishna Bhawan — New AC Cafeteria (Photos 08 & 11!)
   * Dark-brown tiled square columns + dark-brown dado + black-granite service counter + colorful chairs!
   */
  // ====================================================================
  // CANTEEN / CAFETERIA FURNITURE — replicated from the walkthrough footage
  // ====================================================================

  private picnicBenchGeo: THREE.BufferGeometry | null = null;
  private picnicBenchMat: THREE.MeshStandardMaterial | null = null;

  /**
   * Red slatted picnic bench with X-cross legs, exactly the type standing on the
   * canteen terrace: one top plank set, two side seats, red powder-coated frame.
   */
  private buildPicnicBenchGeometry(): THREE.BufferGeometry {
    const parts: THREE.BufferGeometry[] = [];
    const L = 1.86;    // length
    const tableW = 0.78;
    const seatW = 0.30;
    const seatGap = 0.30;

    const box = (w: number, h: number, d: number, x: number, y: number, z: number) => {
      const g = new THREE.BoxGeometry(w, h, d);
      g.translate(x, y, z);
      return g;
    };

    // Table top: 4 red slats running along the length
    for (let i = 0; i < 4; i++) {
      const z = -tableW * 0.5 + 0.1 + i * 0.195;
      parts.push(box(L, 0.045, 0.155, 0, 0.75, z));
    }
    // Table apron rails under the top
    for (const z of [-tableW * 0.5 + 0.06, tableW * 0.5 - 0.06]) {
      parts.push(box(L - 0.1, 0.07, 0.045, 0, 0.685, z));
    }

    // Two seat benches, 2 slats each
    for (const side of [-1, 1]) {
      const zc = side * (tableW * 0.5 + seatGap);
      for (let i = 0; i < 2; i++) {
        parts.push(box(L, 0.045, 0.13, 0, 0.45, zc + (i - 0.5) * 0.145));
      }
      parts.push(box(L - 0.12, 0.06, 0.04, 0, 0.4, zc + side * -0.11));
    }

    // X-cross legs at both ends (the giveaway detail of this bench)
    for (const endX of [-L * 0.5 + 0.28, L * 0.5 - 0.28]) {
      const span = seatGap * 2 + tableW;      // full width across both seats
      const legLen = Math.hypot(span * 0.92, 1.0);
      const angle = Math.atan2(1.0, span * 0.92);
      for (const dir of [1, -1]) {
        const leg = new THREE.BoxGeometry(0.055, legLen, 0.075);
        leg.rotateX(dir * (Math.PI * 0.5 - angle) * 1.0);
        leg.translate(endX, 0.36, 0);
        parts.push(leg);
      }
      // Foot stretcher + seat supports
      parts.push(box(0.075, 0.05, span * 0.98, endX, 0.045, 0));
      parts.push(box(0.07, 0.05, span * 1.0, endX, 0.42, 0));
    }

    // Merge into a single geometry
    let vTotal = 0;
    let iTotal = 0;
    for (const g of parts) {
      vTotal += g.attributes.position.count;
      iTotal += g.index ? g.index.count : g.attributes.position.count;
    }
    const position = new Float32Array(vTotal * 3);
    const normal = new Float32Array(vTotal * 3);
    const uv = new Float32Array(vTotal * 2);
    const index = new Uint32Array(iTotal);
    let vOff = 0;
    let iOff = 0;
    for (const g of parts) {
      position.set(g.attributes.position.array as Float32Array, vOff * 3);
      normal.set(g.attributes.normal.array as Float32Array, vOff * 3);
      if (g.attributes.uv) uv.set(g.attributes.uv.array as Float32Array, vOff * 2);
      if (g.index) {
        for (let i = 0; i < g.index.count; i++) index[iOff + i] = g.index.getX(i) + vOff;
        iOff += g.index.count;
      } else {
        for (let i = 0; i < g.attributes.position.count; i++) index[iOff + i] = vOff + i;
        iOff += g.attributes.position.count;
      }
      vOff += g.attributes.position.count;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(position, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    out.setIndex(new THREE.BufferAttribute(index, 1));
    out.computeVertexNormals();
    return out;
  }

  /** Places one red picnic bench. Rotation is in radians about Y. */
  public redPicnicBench(parent: THREE.Object3D, x: number, z: number, rotY: number, floorY = 0): void {
    if (!this.picnicBenchGeo) this.picnicBenchGeo = this.buildPicnicBenchGeometry();
    if (!this.picnicBenchMat) {
      this.picnicBenchMat = new THREE.MeshStandardMaterial({
        color: 0xb02e28,
        roughness: 0.52,
        metalness: 0.06
      });
    }
    const m = new THREE.Mesh(this.picnicBenchGeo, this.picnicBenchMat);
    m.position.set(x, floorY, z);
    m.rotation.y = rotY;
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);

    this.physics.addWallCenterSize(
      new THREE.Vector3(x, floorY + 0.4, z),
      new THREE.Vector3(1.9, 0.8, 1.8)
    );
  }

  /** White powder-coated metal canteen chair/stool on a thin frame. */
  public whiteMetalChair(parent: THREE.Object3D, x: number, z: number, rotY: number, floorY = 0): void {
    if (!this.whiteChairMat) {
      this.whiteChairMat = new THREE.MeshStandardMaterial({ color: 0xf3f4f6, roughness: 0.34, metalness: 0.42 });
    }
    const g = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.42), this.whiteChairMat);
    seat.position.y = 0.45;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.035), this.whiteChairMat);
    back.position.set(0, 0.68, -0.19);
    g.add(seat, back);
    for (const [lx, lz] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.45, 6), this.whiteChairMat);
      leg.position.set(lx, 0.225, lz);
      g.add(leg);
    }
    g.position.set(x, floorY, z);
    g.rotation.y = rotY;
    g.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    parent.add(g);
  }

  private whiteChairMat: THREE.MeshStandardMaterial | null = null;

  public furnishCafeteria(
    parent: THREE.Object3D,
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    floorY: number,
    ceilY: number
  ): void {
    const chairPalette = [0xdc2626, 0xeab308, 0x65a30d, 0x0284c7];
    let idx = 0;

    // Dark-brown tiled square structural columns inside cafeteria (Photo 08!)
    for (const pz of [minZ + 9, maxZ - 9]) {
      const col = new THREE.Mesh(
        new THREE.BoxGeometry(0.75, ceilY - floorY, 0.75),
        this.mats.darkBrownTrim
      );
      col.position.set((minX + maxX) * 0.5, (floorY + ceilY) * 0.5, pz);
      parent.add(col);
      this.physics.addWallCenterSize(col.position, new THREE.Vector3(0.8, ceilY - floorY, 0.8));
    }

    // Polished black-granite Food Court Counter along West wall + glowing blue Menu Board (Photo 11!)
    const counter = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 1.08, (maxZ - minZ) * 0.55),
      this.mats.blackGranitePolished
    );
    counter.position.set(minX + 1.6, floorY + 0.54, (minZ + maxZ) * 0.5);
    parent.add(counter);
    this.physics.addWallCenterSize(counter.position, new THREE.Vector3(1.2, 1.15, (maxZ - minZ) * 0.55));

    const menuBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(5.5, 1.1),
      this.mats.makeSignBoardMaterial(
        '\u092Eदर डेयरी  •  MOTHER DAIRY',
        'MILK • CURD • LASSI • ICE CREAM',
        '#1d4ed8',
        '#ffffff',
        '#fde047'
      )
    );
    menuBoard.rotation.y = Math.PI * 0.5;
    menuBoard.position.set(minX + 0.25, floorY + 2.45, (minZ + maxZ) * 0.5);
    parent.add(menuBoard);

    const whiteTableTop = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.25 });
    for (let tx = minX + 5.2; tx <= maxX - 3.2; tx += 3.8) {
      for (let tz = minZ + 3.6; tz <= maxZ - 3.6; tz += 3.8) {
        if (Math.abs(tx - (minX + maxX) * 0.5) < 1.3 && (Math.abs(tz - (minZ + 9)) < 1.3 || Math.abs(tz - (maxZ - 9)) < 1.3)) {
          continue;
        }
        // White-laminate cafeteria table on steel legs (Photo 08!)
        const tbl = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 0.9), whiteTableTop);
        tbl.position.set(tx, floorY + 0.76, tz);
        parent.add(tbl);
        for (const [lx, lz] of [[-0.68, -0.38], [0.68, -0.38], [-0.68, 0.38], [0.68, 0.38]]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.75, 6), this.mats.chromeMetal);
          leg.position.set(tx + lx, floorY + 0.375, tz + lz);
          parent.add(leg);
        }

        // White powder-coated metal canteen chairs (matches the real cafeteria)
        this.whiteMetalChair(parent, tx - 0.42, tz - 0.68, 0, floorY);
        this.whiteMetalChair(parent, tx + 0.42, tz - 0.68, 0, floorY);
        this.whiteMetalChair(parent, tx - 0.42, tz + 0.68, Math.PI, floorY);
        this.whiteMetalChair(parent, tx + 0.42, tz + 0.68, Math.PI, floorY);
      }
    }

    this.addCeilingFansAndLights(parent, minX, minZ, maxX, maxZ, ceilY, 2, 4);
  }

  /**
   * 6. Shakuntalam Hall: 3 ROYAL-BLUE Synthetic Badminton Courts + Acoustic Wall Strips + Stage (Photo 07!)
   */
  public furnishShakuntalamBadmintonHall(
    parent: THREE.Object3D,
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    floorY: number,
    ceilY: number
  ): void {
    const cx = (minX + maxX) * 0.5;
    // Photo 07: Royal-Blue synthetic court mats with crisp white boundary lines!
    const courtMat = new THREE.MeshStandardMaterial({ color: 0x2a5699, roughness: 0.58 });
    const lineMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
    const netMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.6,
      side: THREE.DoubleSide
    });
    const bluePostMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.4, metalness: 0.5 });

    for (const cz of [minZ + 9.5, (minZ + maxZ) * 0.5, maxZ - 11.5]) {
      const matMesh = new THREE.Mesh(new THREE.BoxGeometry(13.4, 0.03, 6.1), courtMat);
      matMesh.position.set(cx, floorY + 0.02, cz);
      matMesh.receiveShadow = true;
      parent.add(matMesh);

      const border = new THREE.Mesh(new THREE.BoxGeometry(13.0, 0.036, 5.8), lineMat);
      border.position.set(cx, floorY + 0.018, cz);
      const inner = new THREE.Mesh(new THREE.BoxGeometry(12.76, 0.04, 5.56), courtMat);
      inner.position.set(cx, floorY + 0.021, cz);
      const centerLine = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.045, 0.06), lineMat);
      centerLine.position.set(cx, floorY + 0.024, cz);
      parent.add(border, inner, centerLine);

      for (const nz of [-3.05, 3.05]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.55, 8), bluePostMat);
        post.position.set(cx, floorY + 0.78, cz + nz);
        const baseWheel = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.12, 0.45), bluePostMat);
        baseWheel.position.set(cx, floorY + 0.06, cz + nz);
        parent.add(post, baseWheel);
      }
      const net = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 6.1), netMat);
      net.rotation.y = Math.PI * 0.5;
      net.rotation.z = Math.PI * 0.5;
      net.position.set(cx, floorY + 1.15, cz);
      const netTape = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 6.1), lineMat);
      netTape.position.set(cx, floorY + 1.52, cz);
      parent.add(net, netTape);
    }

    // Acoustic dark-brown vertical strips along side walls (Photo 07!)
    for (let wz = minZ + 3; wz <= maxZ - 3; wz += 2.8) {
      for (const wx of [minX + 0.25, maxX - 0.25]) {
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.2, 0.48), this.mats.darkBrownTrim);
        strip.position.set(wx, floorY + 3.8, wz);
        parent.add(strip);
      }
    }

    // Raised wooden stage at South end
    const stage = new THREE.Mesh(new THREE.BoxGeometry((maxX - minX) * 0.68, 0.68, 4.4), this.mats.walnutWood);
    stage.position.set(cx, floorY + 0.34, maxZ - 2.6);
    parent.add(stage);
    this.physics.addFlatSlab(
      cx - (maxX - minX) * 0.34,
      maxZ - 4.8,
      cx + (maxX - minX) * 0.34,
      maxZ - 0.4,
      floorY + 0.68
    );

    this.addCeilingFansAndLights(parent, minX, minZ, maxX, maxZ, ceilY - 0.4, 2, 4);
  }

  /**
   * 7. Vivekanand Auditorium: Black Ceiling + Floating White Circular Acoustic Cloud Discs + Stage (Photo 04!)
   */
  public furnishVivekanandAuditorium(
    parent: THREE.Object3D,
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    floorY: number,
    ceilY: number
  ): void {
    const cx = (minX + maxX) * 0.5;

    // Black acoustic upper ceiling + floating white circular cloud discs (exact match to Photo 04!)
    const blackCeil = new THREE.Mesh(
      new THREE.PlaneGeometry(maxX - minX - 0.6, maxZ - minZ - 0.6),
      new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.95, side: THREE.DoubleSide })
    );
    blackCeil.rotation.x = Math.PI * 0.5;
    blackCeil.position.set(cx, ceilY - 0.08, (minZ + maxZ) * 0.5);
    parent.add(blackCeil);

    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xfff8eb,
      emissiveIntensity: 0.28,
      roughness: 0.5
    });
    for (let dx = minX + 3.2; dx <= maxX - 3.2; dx += 3.6) {
      for (let dz = minZ + 3.2; dz <= maxZ - 3.2; dz += 3.6) {
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.32, 0.08, 20), cloudMat);
        disc.position.set(dx, ceilY - 0.38, dz);
        parent.add(disc);
      }
    }

    // Stage + White Projection Screen + Twin Podiums at South end
    const stageW = (maxX - minX) * 0.76;
    const stage = new THREE.Mesh(new THREE.BoxGeometry(stageW, 0.72, 4.4), this.mats.walnutWood);
    stage.position.set(cx, floorY + 0.36, maxZ - 2.6);
    parent.add(stage);
    this.physics.addFlatSlab(cx - stageW * 0.5, maxZ - 4.8, cx + stageW * 0.5, maxZ - 0.4, floorY + 0.72);

    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(6.2, 3.2),
      this.mats.makeSignBoardMaterial(
        'विवेकानंद सभागार • VIVEKANAND AUDITORIUM',
        'J.C. BOSE UNIVERSITY OF SCIENCE & TECHNOLOGY, YMCA',
        '#f8fafc',
        '#1e3a8a',
        '#d97706',
        true
      )
    );
    screen.rotation.y = Math.PI;
    screen.position.set(cx, floorY + 2.65, maxZ - 0.45);
    parent.add(screen);

    for (let rz = minZ + 4.4; rz <= maxZ - 6.6; rz += 1.65) {
      for (let rx = minX + 2.4; rx <= maxX - 2.4; rx += 1.35) {
        if (Math.abs(rx - cx) < 1.15) continue;
        this.spawnProp(parent, 'GreenChair_01', rx, floorY, rz, 0, [1.05, 1.05, 1.05], 0x9a3412);
      }
    }
  }

  /**
   * 8. Indo-German Central Workshop: Green Heavy Lathe Machines + Fitting Vise Benches + Welding Cage (Photos 06 & 07!)
   */
  public furnishWorkshop(
    parent: THREE.Object3D,
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    floorY: number
  ): void {
    const latheGreen = new THREE.MeshStandardMaterial({ color: 0x3f8f62, roughness: 0.48, metalness: 0.35 });
    const safetyYellow = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.6 });

    // Yellow safety walkway stripes on workshop concrete floor (Photo 06!)
    const cx = (minX + maxX) * 0.5;
    for (const sx of [cx - 1.6, cx + 1.6]) {
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.14, maxZ - minZ - 3), safetyYellow);
      stripe.rotation.x = -Math.PI * 0.5;
      stripe.position.set(sx, floorY + 0.02, (minZ + maxZ) * 0.5);
      parent.add(stripe);
    }

    // West Half: Rows of Green Indo-German Heavy Lathe Machines (Photo 06!)
    for (let lx = minX + 3.8; lx <= cx - 3.5; lx += 4.8) {
      for (let lz = minZ + 5.0; lz <= maxZ - 5.0; lz += 4.6) {
        const lathe = new THREE.Group();
        lathe.position.set(lx, floorY, lz);

        const bed = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.82, 0.72), latheGreen);
        bed.position.y = 0.41;
        const headstock = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.58, 0.76), latheGreen);
        headstock.position.set(-0.85, 1.08, 0);
        const chuck = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.22, 12), this.mats.chromeMetal);
        chuck.rotation.z = Math.PI * 0.5;
        chuck.position.set(-0.42, 1.08, 0);
        const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.15, 8), this.mats.chromeMetal);
        spindle.rotation.z = Math.PI * 0.5;
        spindle.position.set(0.15, 1.08, 0);
        const tailstock = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.55), latheGreen);
        tailstock.position.set(0.9, 1.0, 0);
        const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.022, 6, 12), this.mats.darkSteel);
        wheel.position.set(0.05, 0.9, 0.4);

        lathe.add(bed, headstock, chuck, spindle, tailstock, wheel);
        parent.add(lathe);
        this.physics.addWallCenterSize(
          new THREE.Vector3(lx, floorY + 0.65, lz),
          new THREE.Vector3(2.55, 1.3, 0.85)
        );
      }
    }

    // East Half: Long Steel Fitting Workbenches with Poly Haven 3D Bench Vises (Photo 06 right side!)
    for (const bx of [cx + 4.8, cx + 11.2, cx + 17.2]) {
      if (bx > maxX - 3.0) continue;
      const benchLen = maxZ - minZ - 10;
      const bench = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.86, benchLen), this.mats.darkSteel);
      bench.position.set(bx, floorY + 0.43, (minZ + maxZ) * 0.5);
      parent.add(bench);
      this.physics.addWallCenterSize(bench.position, new THREE.Vector3(1.4, 0.9, benchLen));

      for (let vz = minZ + 6.5; vz <= maxZ - 6.5; vz += 3.2) {
        this.spawnProp(parent, 'bench_vice_01', bx - 0.52, floorY + 0.86, vz, -Math.PI * 0.5, [1.5, 1.5, 1.5]);
      }
    }

    // Welding Workshop Sign (Photo 07!)
    const weldSign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 0.68),
      this.mats.makeSignBoardMaterial(
        'वेल्डिंग एवं मशीन कार्यशाला',
        'INDO-GERMAN MACHINE & WELDING WORKSHOP',
        '#1e3a8a',
        '#ffffff',
        '#93c5fd'
      )
    );
    weldSign.position.set(cx, floorY + 3.2, maxZ - 0.35);
    weldSign.rotation.y = Math.PI;
    parent.add(weldSign);
  }

  /**
   * 9. C. V. Raman Ground Lobby (3D Ring Wall + Portrait + Elevators, Photos 12 & 14)
   *    AND Maharishi Narad Media TV Production Studio (Photo 15!)
   */
  public furnishCVRamanLobbyAndMediaStudio(
    parent: THREE.Object3D,
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    floorY: number,
    ceilY: number
  ): void {
    const midX = minX + 18; // West = Media TV Studio, East = Main Entrance Lobby & Elevators

    // Partition wall with open doorway + blue "Maharishi Narad Media Studio" plaque (Photo 12!)
    const doorZ = (minZ + maxZ) * 0.5;
    for (const [segZ0, segZ1] of [[minZ + 0.3, doorZ - 1.2], [doorZ + 1.2, maxZ - 0.3]]) {
      const len = segZ1 - segZ0;
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.24, ceilY - floorY, len), this.mats.darkBrownTrim);
      w.position.set(midX, (floorY + ceilY) * 0.5, (segZ0 + segZ1) * 0.5);
      parent.add(w);
      this.physics.addWallCenterSize(w.position, new THREE.Vector3(0.28, ceilY - floorY, len));
    }
    const studioSign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 0.58),
      this.mats.makeSignBoardMaterial(
        'Maharishi Narad Media Studio',
        'महर्षि नारद मीडिया स्टूडियो',
        '#1e3a8a',
        '#ffffff',
        '#e2e8f0'
      )
    );
    studioSign.rotation.y = Math.PI * 0.5;
    studioSign.position.set(midX + 0.15, floorY + 2.55, doorZ);
    parent.add(studioSign);

    // --- EAST HALF: C. V. Raman Ground Lobby (Photo 12 & 14!) ---
    const lobCx = (midX + maxX) * 0.5;
    // 3D White Circular-Ring Decorative Wall on East Lobby Wall (Photo 12!)
    const ringPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(maxZ - minZ - 2, 2.3),
      this.mats.cvRamanRingWall
    );
    ringPanel.rotation.y = -Math.PI * 0.5;
    ringPanel.position.set(maxX - 0.28, floorY + 2.55, doorZ);
    const dadoPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(maxZ - minZ - 2, 1.35),
      this.mats.darkBrownTrim
    );
    dadoPanel.rotation.y = -Math.PI * 0.5;
    dadoPanel.position.set(maxX - 0.28, floorY + 0.68, doorZ);
    parent.add(ringPanel, dadoPanel);

    // South Feature Marble Wall: "C. V. RAMAN BLOCK" + Portrait + Twin Passenger Elevators (Photos 12 & 14!)
    const ramanFeature = new THREE.Mesh(
      new THREE.PlaneGeometry(6.5, 3.2),
      this.mats.makeSignBoardMaterial(
        'C. V. RAMAN BLOCK',
        'NOBEL LAUREATE SIR C. V. RAMAN  •  FACULTY OF SCIENCES',
        '#786b5e',
        '#ffffff',
        '#fde68a',
        true
      )
    );
    ramanFeature.rotation.y = Math.PI;
    ramanFeature.position.set(lobCx - 2.6, floorY + 2.1, maxZ - 0.32);
    parent.add(ramanFeature);

    for (const ex of [lobCx + 3.2, lobCx + 6.0]) {
      const granSurround = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.75, 0.22), this.mats.darkBrownTrim);
      granSurround.position.set(ex, floorY + 1.38, maxZ - 0.34);
      const liftDoors = new THREE.Mesh(new THREE.BoxGeometry(1.38, 2.25, 0.26), this.mats.chromeMetal);
      liftDoors.position.set(ex, floorY + 1.13, maxZ - 0.36);
      parent.add(granSurround, liftDoors);
    }

    // --- WEST HALF: Maharishi Narad Media & TV Broadcast Studio (Photo 15!) ---
    const stuCx = (minX + midX) * 0.5;
    // Curved Royal-Blue Broadcast Stage with glowing red LED edge strip!
    const stageCyl = new THREE.Mesh(
      new THREE.CylinderGeometry(4.2, 4.2, 0.22, 24),
      new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.35 })
    );
    stageCyl.position.set(stuCx - 1.2, floorY + 0.11, minZ + 5.6);
    const neonRim = new THREE.Mesh(
      new THREE.CylinderGeometry(4.24, 4.24, 0.06, 24),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.5 })
    );
    neonRim.position.set(stuCx - 1.2, floorY + 0.04, minZ + 5.6);
    parent.add(stageCyl, neonRim);

    // Illuminated Sunset City-Skyline Studio Backdrop (Photo 15!)
    const skyline = new THREE.Mesh(
      new THREE.PlaneGeometry(7.2, 3.3),
      this.mats.makeSignBoardMaterial(
        'JCBUST LIVE MEDIA STUDIO',
        'DEPT. OF COMMUNICATION & MEDIA TECHNOLOGY',
        '#7c2d12',
        '#fef08a',
        '#f97316'
      )
    );
    skyline.position.set(stuCx - 1.2, floorY + 2.0, minZ + 0.35);
    parent.add(skyline);

    // White leather interview armchairs & glass table on studio stage + studio camera
    const whiteLeather = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
    for (const [ax, az, rot] of [
      [stuCx - 2.6, minZ + 4.8, 0.5],
      [stuCx + 0.2, minZ + 4.8, -0.5]
    ]) {
      const chair = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.82, 0.9), whiteLeather);
      chair.position.set(ax, floorY + 0.62, az);
      chair.rotation.y = rot;
      parent.add(chair);
    }
    const camStand = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.35, 1.45, 8), this.mats.darkSteel);
    camStand.position.set(stuCx - 1.2, floorY + 0.72, maxZ - 4.2);
    const camBox = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.58), this.mats.darkSteel);
    camBox.position.set(stuCx - 1.2, floorY + 1.52, maxZ - 4.2);
    parent.add(camStand, camBox);

    this.addCeilingFansAndLights(parent, minX, minZ, maxX, maxZ, ceilY, 3, 2);
  }
}
