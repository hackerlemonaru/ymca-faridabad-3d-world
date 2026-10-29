import * as THREE from 'three';
import { WalkableWorldPhysics } from '../world/WalkableWorldPhysics';

export class PlayerSandboxController {
  public camera: THREE.PerspectiveCamera;
  private scene: THREE.Scene;
  private domElement: HTMLElement;
  private physics: WalkableWorldPhysics;

  public isLocked = false;
  public flyMode = false;
  /** Read by the weapon system for walk bob. */
  public isMoving = false;
  public isSprinting = false;

  // Looking due East (+X) through Golden Jubilee Sandstone Gate down Z = -22m Main Boulevard!
  private yaw = -Math.PI * 0.5;
  private pitch = 0.02;
  public feetY = 0.0;
  private velY = 0.0;
  private onGround = true;
  private keys = new Set<string>();
  private bobTimer = 0;

  public onFlyModeChange?: (fly: boolean) => void;

  constructor(
    camera: THREE.PerspectiveCamera,
    scene: THREE.Scene,
    domElement: HTMLElement,
    physics: WalkableWorldPhysics
  ) {
    this.camera = camera;
    this.scene = scene;
    this.domElement = domElement;
    this.physics = physics;

    this.feetY = 0.0;
    this.camera.position.set(-184, this.feetY + this.physics.eyeHeight, -24);
    this.scene.add(this.camera);

    this.bindEvents();
  }

  private bindEvents(): void {
    document.addEventListener('pointerlockchange', () => {
      this.isLocked = document.pointerLockElement === this.domElement;
      if (!this.isLocked) {
        this.keys.clear();
      }
    });

    document.addEventListener('mousemove', (e) => {
      if (!this.isLocked) return;
      const sens = 0.0021;
      this.yaw -= e.movementX * sens;
      this.pitch = THREE.MathUtils.clamp(
        this.pitch - e.movementY * sens,
        -Math.PI * 0.47,
        Math.PI * 0.47
      );
    });

    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      if (e.code === 'KeyF') {
        this.toggleFlyMode();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
  }

  /**
   * Weapon recoil kick. Applied to the private yaw/pitch rather than camera.rotation,
   * because update() rebuilds the camera quaternion from those every frame — writing to
   * camera.rotation directly would be overwritten on the next tick.
   */
  public addShotKick(pitchKick: number, yawKick: number): void {
    this.pitch = THREE.MathUtils.clamp(this.pitch + pitchKick, -Math.PI * 0.47, Math.PI * 0.47);
    this.yaw += yawKick;
  }

  public requestLock(): void {
    this.domElement.requestPointerLock?.();
  }

  public toggleFlyMode(): void {
    this.flyMode = !this.flyMode;
    if (!this.flyMode) {
      const sup = this.physics.getSupportY(
        this.camera.position.x,
        this.camera.position.z,
        Math.max(0, this.camera.position.y - this.physics.eyeHeight)
      );
      this.feetY = Math.max(sup, this.camera.position.y - this.physics.eyeHeight);
      this.velY = 0;
    }
    this.onFlyModeChange?.(this.flyMode);
  }

  public teleportTo(pos: [number, number, number], lookAt: [number, number, number]): void {
    this.flyMode = false;
    this.onFlyModeChange?.(false);

    const sup = this.physics.getSupportY(pos[0], pos[2], Math.max(0, pos[1] - 1.2));
    this.feetY = sup;
    this.velY = 0;
    this.onGround = true;

    this.camera.position.set(pos[0], this.feetY + this.physics.eyeHeight, pos[2]);

    const dx = lookAt[0] - pos[0];
    const dy = lookAt[1] - this.camera.position.y;
    const dz = lookAt[2] - pos[2];
    this.yaw = Math.atan2(-dx, -dz);
    this.pitch = Math.atan2(dy, Math.hypot(dx, dz));
  }

  public update(dt: number): void {
    const clamped = Math.min(dt, 0.05);

    const euler = new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(euler);

    let moving = false;
    let sprinting = false;

    if (this.isLocked) {
      sprinting = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
      const speed = this.flyMode ? (sprinting ? 48 : 22) : sprinting ? 10.2 : 5.6;

      const fwd = new THREE.Vector3();
      if (this.flyMode) {
        fwd.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
      } else {
        fwd.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();
      }
      const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).normalize();

      const move = new THREE.Vector3();
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) move.add(fwd);
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) move.sub(fwd);
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) move.add(right);
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) move.sub(right);

      if (this.flyMode) {
        if (this.keys.has('Space') || this.keys.has('KeyE')) move.y += 1;
        if (this.keys.has('KeyQ') || this.keys.has('ControlLeft')) move.y -= 1;
      }

      if (move.lengthSq() > 0.0005) {
        moving = true;
        move.normalize().multiplyScalar(speed * clamped);
        if (this.flyMode) {
          this.camera.position.add(move);
          this.camera.position.y = THREE.MathUtils.clamp(this.camera.position.y, 1.2, 195);
        } else {
          this.slideHorizontal(move.x, move.z);
        }
      }

      if (!this.flyMode) {
        const supportY = this.physics.getSupportY(
          this.camera.position.x,
          this.camera.position.z,
          this.feetY
        );

        if (this.keys.has('Space') && this.onGround) {
          this.velY = 6.6;
          this.onGround = false;
        }

        if (this.onGround && supportY >= this.feetY - 0.42) {
          // Smoothly glide up/down stairs, ramps & plinths!
          this.feetY = THREE.MathUtils.lerp(this.feetY, supportY, Math.min(1, clamped * 24));
          this.velY = 0;
        } else {
          this.onGround = false;
          this.velY -= 18.5 * clamped;
          this.feetY += this.velY * clamped;
          if (this.feetY <= supportY) {
            this.feetY = supportY;
            this.velY = 0;
            this.onGround = true;
          }
        }

        this.isMoving = moving;
        this.isSprinting = sprinting;

        // Subtle natural footstep head-bob
        let bobOffset = 0;
        if (moving && this.onGround) {
          this.bobTimer += clamped * (sprinting ? 13.5 : 9.0);
          bobOffset = Math.sin(this.bobTimer) * 0.028;
        } else {
          this.bobTimer = 0;
        }
        this.camera.position.y = this.feetY + this.physics.eyeHeight + bobOffset;
      }
    }

    // Playable world bounds (Campus + 300m surrounding Faridabad ring)
    this.camera.position.x = THREE.MathUtils.clamp(this.camera.position.x, -460, 460);
    this.camera.position.z = THREE.MathUtils.clamp(this.camera.position.z, -450, 430);
  }

  private slideHorizontal(dx: number, dz: number): void {
    const nx = this.camera.position.x + dx;
    if (!this.physics.isBlockedAt(nx, this.camera.position.z, this.feetY)) {
      this.camera.position.x = nx;
    }

    const nz = this.camera.position.z + dz;
    if (!this.physics.isBlockedAt(this.camera.position.x, nz, this.feetY)) {
      this.camera.position.z = nz;
    }
  }
}
