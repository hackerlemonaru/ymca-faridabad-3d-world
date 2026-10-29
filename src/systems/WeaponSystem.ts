/**
 * Part 2 — Weapon system.
 *
 * Design notes:
 *  - The view model renders in its OWN scene with its own camera, drawn after the world
 *    with the depth buffer cleared. That is why the gun never clips into a wall when you
 *    stand against one — the standard FPS trick.
 *  - Every weapon is normalised from its own bounding box at load, so the wildly
 *    different GLB authoring scales all land at the right physical size.
 *  - Hits are resolved against the real campus: destructibles first (glass, lights,
 *    walls, vehicles), then the rest of the scene, then a synthetic far point.
 *  - Recoil is a critically-damped spring on the view model PLUS a real camera kick fed
 *    back through PlayerSandboxController, so the whole world moves, not just the gun.
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { PlayerSandboxController } from '../player/PlayerSandboxController';
import type { DestructionSystem } from './DestructionSystem';
import type { SoundFX } from '../audio/SoundFX';
import { FPSArms } from './FPSArms';
import { WEAPONS, WEAPON_BY_SLOT, DEFAULT_WEAPON_SLOT, type WeaponSpec } from './weaponData';

export interface WeaponSystemOptions {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  player: PlayerSandboxController;
  destruction: DestructionSystem;
  sfx: SoundFX;
  weaponBaseUrl: string;
  /** Root of the merged campus — raycast target for non-destructible geometry. */
  worldRoot?: THREE.Object3D | null;
  /** Called whenever the active weapon / ammo / state changes, for the HUD. */
  onState?: (state: WeaponHudState) => void;
}

export interface WeaponHudState {
  slot: number;
  name: string;
  short: string;
  ammo: number;
  magazine: number;
  reloading: boolean;
  aiming: boolean;
}

const HIP_POS = new THREE.Vector3(0.155, -0.152, -0.33);
const ADS_POS = new THREE.Vector3(0.0, -0.058, -0.24);
const SWAY_AMOUNT = 0.02;

interface LoadedWeapon {
  spec: WeaponSpec;
  root: THREE.Group;
  gripRear: THREE.Vector3;
  gripFore: THREE.Vector3;
  muzzle: THREE.Vector3;
}

export class WeaponSystem {
  public readonly viewScene = new THREE.Scene();
  public readonly viewCamera: THREE.PerspectiveCamera;

  private opts: WeaponSystemOptions;
  private loader = new GLTFLoader();
  private cache = new Map<number, LoadedWeapon>();
  private arms: FPSArms;

  /** Handles sway, bob, recoil and the hip↔ADS blend. */
  private rig = new THREE.Group();
  /** Handles the weapon-local → camera-local axis change. */
  private held = new THREE.Group();

  public current: WeaponSpec = WEAPON_BY_SLOT.get(DEFAULT_WEAPON_SLOT)!;
  private loaded: LoadedWeapon | null = null;

  private ammo: number;
  private reloading = false;
  private reloadT = 0;
  private aiming = false;
  private cooldown = 0;
  private pumpT = 0;
  private boltT = 0;

  // Recoil spring state
  private recoilZ = 0;
  private recoilVZ = 0;
  private recoilPitch = 0;
  private recoilVPitch = 0;
  private recoilYaw = 0;
  private recoilVYaw = 0;

  // Sway / bob
  /** Live-tunable screen nudge for the whole view model. */
  private rigBaseOffset = new THREE.Vector3(0, 0, 0);

  private swayX = 0;
  private swayY = 0;
  private bobPhase = 0;
  private triggerPull = 0;

  // Effects
  private muzzleSprite: THREE.Sprite;
  private muzzleLight: THREE.PointLight;
  private muzzleT = 0;
  private tracers: { mesh: THREE.Mesh; life: number }[] = [];
  private shells: { mesh: THREE.Mesh; vel: THREE.Vector3; spin: THREE.Vector3; life: number }[] = [];
  private tracerMat: THREE.MeshBasicMaterial;
  private shellMat = new THREE.MeshStandardMaterial({ color: 0xc8a23c, roughness: 0.34, metalness: 0.85 });
  private hullMat = new THREE.MeshStandardMaterial({ color: 0x9c2b1e, roughness: 0.7, metalness: 0.05 });

  private raycaster = new THREE.Raycaster();
  private disposed = false;

  constructor(opts: WeaponSystemOptions) {
    this.opts = opts;
    this.ammo = this.current.magazine;

    // ---- Overlay camera: narrow-ish FOV so the gun doesn't distort at the edges ----
    this.viewCamera = new THREE.PerspectiveCamera(58, 1, 0.01, 8);
    this.viewScene.add(new THREE.HemisphereLight(0xdce9f7, 0x50463c, 1.35));
    const key = new THREE.DirectionalLight(0xfff4e2, 1.9);
    key.position.set(-0.6, 1.2, 0.9);
    this.viewScene.add(key);
    const fill = new THREE.DirectionalLight(0xbfd4ee, 0.55);
    fill.position.set(0.9, -0.2, 0.4);
    this.viewScene.add(fill);

    this.arms = new FPSArms();
    this.held.rotation.y = Math.PI / 2; // weapon +X (muzzle) → camera −Z (forward)
    // The arms live INSIDE `held`, not `rig`, so they inherit the same axis change and
    // pitch offset as the weapon — otherwise the hands float in rig space while the gun
    // rotates underneath them.
    this.rig.add(this.held);
    this.held.add(this.arms.root);
    this.viewScene.add(this.rig);

    // ---- Muzzle flash ----
    const flashTex = this.makeFlashTexture();
    const flashMat = new THREE.SpriteMaterial({
      map: flashTex,
      color: 0xffd9a0,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false
    });
    this.muzzleSprite = new THREE.Sprite(flashMat);
    this.muzzleSprite.scale.setScalar(0.24);
    this.muzzleSprite.visible = false;
    this.viewScene.add(this.muzzleSprite);

    this.muzzleLight = new THREE.PointLight(0xffc880, 0, 9, 2);
    this.viewScene.add(this.muzzleLight);

    this.tracerMat = new THREE.MeshBasicMaterial({
      color: 0xffe8b0,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    this.bindInput();
  }

  // ---------------------------------------------------------------------------
  // Loading
  // ---------------------------------------------------------------------------

  public async loadSlot(slot: number): Promise<void> {
    if (this.cache.has(slot)) return;
    const spec = WEAPON_BY_SLOT.get(slot);
    if (!spec) return;

    const dir = spec.modelDir ?? 'realistic_guns';
    const url = dir === '.'
      ? `${this.opts.weaponBaseUrl}/../${spec.model}`
      : `${this.opts.weaponBaseUrl}/${spec.model}`;

    // Any single model failing must never take the game down — fall through with a
    // warning so the remaining weapons and the world keep working.
    const gltf = await this.loader.loadAsync(url).catch((err) => {
      console.warn(`[weapons] ${spec.model} failed to load from ${url}`, err);
      throw err;
    });
    const model = gltf.scene;

    // --- Normalise: scale to real length, rear at x=0, centred on the bore-ish axis ---
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const scale = spec.lengthM / Math.max(size.x, 1e-4);
    model.scale.setScalar(scale);
    model.updateMatrixWorld(true);

    box.setFromObject(model);
    const centre = box.getCenter(new THREE.Vector3());
    model.position.x -= box.min.x; // rear of the weapon sits at local x = 0
    model.position.y -= centre.y;
    model.position.z -= centre.z;

    model.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.frustumCulled = false;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        const std = m as THREE.MeshStandardMaterial;
        if (std.isMeshStandardMaterial) {
          // Keep the gun from reading as plastic under the overlay lights
          std.envMapIntensity = 0.85;
          if (std.roughness > 0.95) std.roughness = 0.82;
        }
      }
    });

    const root = new THREE.Group();
    root.add(model);

    // Grip points. The vertical offset accounting for the pistol grip hanging below
    // the bore is a per-class estimate; it is tunable live (see tune()).
    const dropY = spec.cls === 'pistol' || spec.cls === 'revolver' ? -spec.lengthM * 0.13 : -spec.lengthM * 0.045;
    const gripRear = new THREE.Vector3(spec.lengthM * spec.gripRearT, dropY, 0);
    const gripFore =
      spec.grip === 'pistol' || spec.grip === 'throwable'
        ? gripRear.clone()
        : new THREE.Vector3(spec.lengthM * spec.gripForeT, dropY * 0.7, 0);
    const muzzle = new THREE.Vector3(spec.lengthM * spec.muzzleT, spec.lengthM * 0.055, 0);

    this.cache.set(slot, { spec, root, gripRear, gripFore, muzzle });
  }

  private makeFlashTexture(): THREE.Texture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,240,1)');
    g.addColorStop(0.18, 'rgba(255,226,150,0.95)');
    g.addColorStop(0.45, 'rgba(255,150,50,0.45)');
    g.addColorStop(1, 'rgba(255,90,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);

    // A few hot spikes so it reads as a flash, not a soft blob
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + Math.random() * 0.4;
      const len = 34 + Math.random() * 30;
      ctx.strokeStyle = 'rgba(255,238,190,0.85)';
      ctx.lineWidth = 2 + Math.random() * 2;
      ctx.beginPath();
      ctx.moveTo(64, 64);
      ctx.lineTo(64 + Math.cos(a) * len, 64 + Math.sin(a) * len);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // ---------------------------------------------------------------------------
  // Selection / state
  // ---------------------------------------------------------------------------

  public async select(slot: number): Promise<void> {
    const spec = WEAPON_BY_SLOT.get(slot);
    if (!spec) return;
    // Early-out only if this weapon is already mounted — otherwise the initial
    // select(1) at boot would be a no-op and nothing would render in hand.
    if (slot === this.current.slot && this.loaded) return;

    try {
      await this.loadSlot(slot);
    } catch (err) {
      console.warn(`[weapons] could not load ${spec.model}:`, err);
      return;
    }
    const next = this.cache.get(slot);
    if (!next) return;

    if (this.loaded) this.held.remove(this.loaded.root);
    this.current = spec;
    this.loaded = next;
    if (spec.pitchAdjust) this.held.rotation.x = spec.pitchAdjust;
    else this.held.rotation.x = 0;
    this.held.add(next.root);

    this.arms.poseOnWeapon(next.gripRear, next.gripFore, spec);

    this.ammo = spec.magazine;
    this.reloading = false;
    this.reloadT = 0;
    this.cooldown = 0;
    this.emitState();

    // Place the muzzle flash node in view space
    this.muzzleSprite.visible = false;
  }

  private emitState(): void {
    this.opts.onState?.({
      slot: this.current.slot,
      name: this.current.name,
      short: this.current.short,
      ammo: this.ammo,
      magazine: this.current.magazine,
      reloading: this.reloading,
      aiming: this.aiming
    });
  }

  // ---------------------------------------------------------------------------
  // Input
  // ---------------------------------------------------------------------------

  private bindInput(): void {
    const { player } = this.opts;

    document.addEventListener('mousedown', (e) => {
      if (!player.isLocked) return;
      if (e.button === 0) this.firing = true;
      if (e.button === 2) {
        this.aiming = true;
        this.emitState();
      }
    });

    document.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.firing = false;
      if (e.button === 2) {
        this.aiming = false;
        this.emitState();
      }
    });

    document.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyR') this.reload();
      if (e.code.startsWith('Digit')) {
        const n = Number(e.code.slice(5));
        if (n >= 1 && n <= 9) this.select(n);
      }
    });

    window.addEventListener(
      'wheel',
      (e) => {
        if (!player.isLocked) return;
        const dir = e.deltaY > 0 ? 1 : -1;
        let slot = this.current.slot + dir;
        if (slot > WEAPONS.length) slot = 1;
        if (slot < 1) slot = WEAPONS.length;
        this.select(slot);
      },
      { passive: true }
    );
  }

  private firing = false;

  // ---------------------------------------------------------------------------
  // Firing
  // ---------------------------------------------------------------------------

  private reload(): void {
    if (this.reloading || this.ammo === this.current.magazine) return;
    if (this.current.cls === 'throwable') return;
    this.reloading = true;
    this.reloadT = 0;
    this.emitState();
  }

  private canFire(): boolean {
    if (this.reloading || this.cooldown > 0) return false;
    if (this.current.cls === 'throwable') return this.ammo > 0;
    return this.ammo > 0;
  }

  private fire(): void {
    const spec = this.current;
    const cam = this.opts.camera;

    // Where is the muzzle in world space? Approximate with the camera: the visual muzzle
    // is an overlay object and lives in a different scene, so trace from the camera.
    const origin = cam.getWorldPosition(new THREE.Vector3());

    // Spread cone
    const adsFactor = this.aiming ? spec.adsSpreadMultiplier : 1;
    const spread = THREE.MathUtils.degToRad(spec.spreadDeg) * adsFactor;

    this.raycaster.set(origin, this.buildRayDir(spread));
    this.raycaster.far = 400;

    const targets: THREE.Object3D[] = [];
    const destructibles = this.opts.destruction.getRaycastTargets();
    targets.push(...destructibles);
    if (this.opts.worldRoot) targets.push(this.opts.worldRoot);
    if (targets.length === 0) targets.push(this.opts.scene);

    const pellets = Math.max(1, spec.pellets);
    let anyHit = false;

    for (let p = 0; p < pellets; p++) {
      const dir = p === 0 ? this.raycaster.ray.direction.clone() : this.buildRayDir(spread);
      this.raycaster.set(origin, dir);
      const hits = this.raycaster.intersectObjects(targets, true);
      const hit = hits.find((h) => {
        const o = h.object as THREE.Mesh;
        return o.isMesh && o.visible && this.isHittable(o);
      });

      const endPoint = hit ? hit.point.clone() : origin.clone().add(dir.clone().multiplyScalar(140));

      if (hit) {
        anyHit = true;
        this.opts.destruction.applyBulletHit(hit, dir, spec.damage / (pellets > 1 ? 1 : 1));
      }
      this.spawnTracer(origin, endPoint, dir);
    }

    // --- Feedback ------------------------------------------------------
    this.opts.sfx.playGunshot(spec.sound as never);

    // Muzzle flash in view space
    const m = this.loaded?.muzzle;
    if (m) {
      const wp = m.clone().applyMatrix4(this.held.matrixWorld);
      this.muzzleSprite.position.copy(wp);
      this.muzzleSprite.material.rotation = Math.random() * Math.PI;
      this.muzzleSprite.scale.setScalar(0.16 + Math.random() * 0.13 + (spec.cls === 'shotgun' ? 0.1 : 0));
      this.muzzleSprite.visible = true;
      this.muzzleLight.position.copy(wp);
      this.muzzleLight.intensity = spec.cls === 'shotgun' || spec.cls === 'sniper' ? 9 : 5;
      this.muzzleT = 0.055;
    }

    // View-model recoil spring
    this.recoilZ += spec.recoilBack;
    this.recoilVZ += spec.recoilBack * 9;
    this.recoilPitch += spec.recoilUp * 0.55;
    this.recoilVPitch += spec.recoilUp * 5.5;
    this.recoilYaw += (Math.random() - 0.5) * spec.recoilSide * 2;
    this.recoilVYaw += (Math.random() - 0.5) * spec.recoilSide * 9;

    // Camera kick — goes through the controller so it isn't overwritten by the look rig
    this.opts.player.addShotKick(spec.recoilUp * 0.55, (Math.random() - 0.5) * spec.recoilSide * 0.9);

    // Shell
    this.ejectShell(spec);

    // Trigger finger
    this.triggerPull = 1;

    // Ammo + cadence
    if (spec.cls !== 'throwable') this.ammo -= 1;
    this.cooldown = 60 / spec.rpm;
    if (spec.fireMode === 'pump') this.pumpT = 0.42;
    if (spec.fireMode === 'bolt') this.boltT = 0.7;

    this.emitState();

    if (this.ammo <= 0 && spec.cls !== 'throwable') {
      // Auto-reload when the mag runs dry
      setTimeout(() => this.reload(), 180);
    }

    void anyHit;
  }

  private isHittable(o: THREE.Mesh): boolean {
    // Skip the sky dome, transparent helper geometry and anything explicitly opted out
    if (o.userData.noHit) return false;
    const geo = o.geometry;
    if (!geo) return false;
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    return !!geo.boundingSphere && geo.boundingSphere.radius > 0;
  }

  private buildRayDir(spreadRad: number): THREE.Vector3 {
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.opts.camera.quaternion).normalize();
    if (spreadRad <= 0) return dir;

    // Uniform-ish sample inside the cone
    const r = Math.sqrt(Math.random()) * spreadRad;
    const theta = Math.random() * Math.PI * 2;
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.opts.camera.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.opts.camera.quaternion);
    dir.addScaledVector(right, Math.cos(theta) * r);
    dir.addScaledVector(up, Math.sin(theta) * r);
    return dir.normalize();
  }

  // ---------------------------------------------------------------------------
  // Effects
  // ---------------------------------------------------------------------------

  private spawnTracer(from: THREE.Vector3, to: THREE.Vector3, dir: THREE.Vector3): void {
    const dist = from.distanceTo(to);
    if (dist < 0.4) return;
    const geo = new THREE.BoxGeometry(0.012, 0.012, dist);
    const mesh = new THREE.Mesh(geo, this.tracerMat.clone());
    mesh.position.copy(from).addScaledVector(dir, dist * 0.5);
    mesh.lookAt(to);
    mesh.userData.noHit = true;
    this.opts.scene.add(mesh);
    this.tracers.push({ mesh, life: 0.055 });
  }

  private ejectShell(spec: WeaponSpec): void {
    if (spec.shell === 'none') return;

    const isHull = spec.shell === 'hull_red';
    const isLarge = spec.shell === 'brass_large';
    const geo = isHull
      ? new THREE.CylinderGeometry(0.0105, 0.0105, 0.058, 8)
      : new THREE.CylinderGeometry(isLarge ? 0.0058 : 0.0045, isLarge ? 0.0058 : 0.0045, isLarge ? 0.03 : 0.019, 8);

    const mesh = new THREE.Mesh(geo, isHull ? this.hullMat : this.shellMat);
    const origin = new THREE.Vector3(0.02, -0.02, -0.34);
    const camQuat = this.opts.camera.quaternion;

    // Eject up and to the right, in world space
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camQuat);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camQuat);

    const camPos = this.opts.camera.getWorldPosition(new THREE.Vector3());
    mesh.position.copy(camPos).addScaledVector(right, 0.14).addScaledVector(up, -0.06);
    mesh.position.addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(camQuat), 0.34);
    void origin;

    const vel = new THREE.Vector3()
      .addScaledVector(right, 1.4 + Math.random() * 0.9)
      .addScaledVector(up, 1.5 + Math.random() * 0.9)
      .addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(camQuat), -0.25);

    this.opts.scene.add(mesh);
    this.shells.push({
      mesh,
      vel,
      spin: new THREE.Vector3(Math.random() * 14, Math.random() * 14, Math.random() * 14),
      life: 3.2
    });
  }

  // ---------------------------------------------------------------------------
  // Per-frame
  // ---------------------------------------------------------------------------

  public update(dt: number, moveAmount: number, lookDelta: { x: number; y: number }): void {
    if (this.disposed) return;

    // ---- Cadence ------------------------------------------------------
    if (this.cooldown > 0) this.cooldown -= dt;
    if (this.pumpT > 0) this.pumpT -= dt;
    if (this.boltT > 0) this.boltT -= dt;
    this.triggerPull = Math.max(0, this.triggerPull - dt * 9);
    this.arms.right.setTrigger(this.triggerPull);

    // Fire
    if (this.firing && this.canFire()) {
      const auto = this.current.fireMode === 'auto';
      if (auto || this.cooldown <= 0) this.fire();
    }

    // Reload
    if (this.reloading) {
      this.reloadT += dt;
      const t = this.reloadT / this.current.reloadS;
      if (t >= 1) {
        this.reloading = false;
        this.ammo = this.current.magazine;
        this.emitState();
      }
    }

    // ---- Recoil spring ------------------------------------------------
    const k = 92;
    const damp = 13;
    this.recoilVZ += (-this.recoilZ * k - this.recoilVZ * damp) * dt;
    this.recoilZ += this.recoilVZ * dt;
    this.recoilVPitch += (-this.recoilPitch * k - this.recoilVPitch * damp) * dt;
    this.recoilPitch += this.recoilVPitch * dt;
    this.recoilVYaw += (-this.recoilYaw * k - this.recoilVYaw * damp) * dt;
    this.recoilYaw += this.recoilVYaw * dt;

    // ---- Sway ---------------------------------------------------------
    this.swayX = THREE.MathUtils.lerp(this.swayX, THREE.MathUtils.clamp(-lookDelta.x * 0.0016, -SWAY_AMOUNT, SWAY_AMOUNT), dt * 7);
    this.swayY = THREE.MathUtils.lerp(this.swayY, THREE.MathUtils.clamp(-lookDelta.y * 0.0016, -SWAY_AMOUNT, SWAY_AMOUNT), dt * 7);

    // ---- Walk bob -----------------------------------------------------
    this.bobPhase += dt * (6.4 + moveAmount * 4.2);
    const bobAmp = moveAmount * 0.011;
    const bobX = Math.sin(this.bobPhase) * bobAmp;
    const bobY = Math.abs(Math.cos(this.bobPhase)) * bobAmp * 0.8;

    // ---- Hip ↔ ADS blend ---------------------------------------------
    const targetPos = this.aiming ? ADS_POS : HIP_POS;
    const base = targetPos.clone().add(this.rigBaseOffset);
    this.rig.position.lerp(base, 1 - Math.pow(0.0016, dt));

    // Reload dips the weapon out of frame
    let reloadDip = 0;
    let reloadRoll = 0;
    if (this.reloading) {
      const t = Math.min(1, this.reloadT / this.current.reloadS);
      const arc = Math.sin(Math.PI * t);
      reloadDip = arc * 0.13;
      reloadRoll = arc * 0.55;
    }

    // Pump / bolt cycle animation
    const pumpOffset = this.pumpT > 0 ? Math.sin((1 - this.pumpT / 0.42) * Math.PI) * 0.05 : 0;
    const boltOffset = this.boltT > 0 ? Math.sin((1 - this.boltT / 0.7) * Math.PI) * 0.03 : 0;

    this.rig.position.x += this.swayX + bobX;
    this.rig.position.y += this.swayY + bobY - reloadDip - pumpOffset * 0.2 - boltOffset * 0.2;
    this.rig.position.z += this.recoilZ * 0.55 - pumpOffset;
    this.rig.rotation.x = this.recoilPitch + this.swayY * 1.4 + reloadRoll * 0.35;
    this.rig.rotation.y = this.recoilYaw + this.swayX * 1.6;
    this.rig.rotation.z = reloadRoll;

    this.arms.update(performance.now() * 0.001, moveAmount);

    // ADS narrows the world FOV slightly for a real sense of zoom
    const targetFov = this.aiming ? 52 : 68;
    if (Math.abs(this.opts.camera.fov - targetFov) > 0.05) {
      this.opts.camera.fov = THREE.MathUtils.lerp(this.opts.camera.fov, targetFov, 1 - Math.pow(0.002, dt));
      this.opts.camera.updateProjectionMatrix();
    }

    // ---- Muzzle flash decay -------------------------------------------
    if (this.muzzleT > 0) {
      this.muzzleT -= dt;
      this.muzzleLight.intensity *= Math.pow(0.0005, dt);
      if (this.muzzleT <= 0) {
        this.muzzleSprite.visible = false;
        this.muzzleLight.intensity = 0;
      }
    }

    // ---- Tracers -------------------------------------------------------
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.life -= dt;
      const mat = tr.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, tr.life / 0.055) * 0.85;
      if (tr.life <= 0) {
        this.opts.scene.remove(tr.mesh);
        tr.mesh.geometry.dispose();
        mat.dispose();
        this.tracers.splice(i, 1);
      }
    }

    // ---- Shells --------------------------------------------------------
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const s = this.shells[i];
      s.life -= dt;
      s.vel.y -= 9.81 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.rotation.x += s.spin.x * dt;
      s.mesh.rotation.y += s.spin.y * dt;
      s.mesh.rotation.z += s.spin.z * dt;
      if (s.mesh.position.y < 0.02 && s.vel.y < 0) {
        s.mesh.position.y = 0.02;
        s.vel.y *= -0.32;
        s.vel.x *= 0.6;
        s.vel.z *= 0.6;
        s.spin.multiplyScalar(0.5);
      }
      if (s.life <= 0) {
        this.opts.scene.remove(s.mesh);
        s.mesh.geometry.dispose();
        this.shells.splice(i, 1);
      }
    }

    // Keep the overlay camera in sync with the world camera's aspect
    this.viewCamera.aspect = this.opts.camera.aspect;
    this.viewCamera.updateProjectionMatrix();
  }

  /** Draw the view model over the world, with the depth buffer cleared first. */
  public renderOverlay(renderer: THREE.WebGLRenderer): void {
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(this.viewScene, this.viewCamera);
    renderer.autoClear = true;
  }

  // ---------------------------------------------------------------------------
  // Live tuning — used to nudge grip/arm alignment against a real screenshot
  // ---------------------------------------------------------------------------

  public tune(
    slot: number,
    tweak: {
      gripRearT?: number;
      gripForeT?: number;
      dropYScale?: number;
      armRotZ?: number;
      /** Rotate the MODEL inside the weapon group — fixes a gun that loads facing the wrong way. */
      modelYaw?: number;
      modelPitch?: number;
      modelRoll?: number;
      /** Nudge the whole view model on screen (metres, camera space). */
      screenX?: number;
      screenY?: number;
      screenZ?: number;
    }
  ): void {
    const w = this.cache.get(slot);
    if (!w) return;
    const spec = w.spec;
    if (tweak.gripRearT !== undefined) spec.gripRearT = tweak.gripRearT;
    if (tweak.gripForeT !== undefined) spec.gripForeT = tweak.gripForeT;
    const drop = tweak.dropYScale ?? (spec.cls === 'pistol' || spec.cls === 'revolver' ? -0.13 : -0.045);
    w.gripRear.set(spec.lengthM * spec.gripRearT, spec.lengthM * drop, 0);
    w.gripFore.set(
      spec.lengthM * (spec.grip === 'pistol' ? spec.gripRearT : spec.gripForeT),
      spec.lengthM * drop * 0.7,
      0
    );
    // Model-space orientation fix (the GLBs are assumed +X = forward, +Y = up)
    const model = w.root.children[0];
    if (model) {
      if (tweak.modelYaw !== undefined) model.rotation.y = tweak.modelYaw;
      if (tweak.modelPitch !== undefined) model.rotation.x = tweak.modelPitch;
      if (tweak.modelRoll !== undefined) model.rotation.z = tweak.modelRoll;
    }
    if (tweak.screenX !== undefined) this.rigBaseOffset.x = tweak.screenX;
    if (tweak.screenY !== undefined) this.rigBaseOffset.y = tweak.screenY;
    if (tweak.screenZ !== undefined) this.rigBaseOffset.z = tweak.screenZ;
    if (tweak.armRotZ !== undefined) this.arms.right.root.rotation.z = tweak.armRotZ;
    if (this.current.slot === slot) this.arms.poseOnWeapon(w.gripRear, w.gripFore, spec);
  }

  public dispose(): void {
    this.disposed = true;
  }
}
