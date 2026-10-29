/**
 * Part 2 — First-person arms.
 *
 * There is no rigged hand asset in the free CC0 pack, so the hands are authored
 * procedurally: every phalanx is a real capsule on a real joint hierarchy, which means
 * the fingers genuinely curl around the grip instead of sitting on top of it in a T-pose.
 *
 * Proportions are in metres and follow an adult male hand (~190 mm palm-to-fingertip)
 * wearing a close-fitting tactical glove. The trigger index finger is a separate joint
 * chain so it can flex independently during the trigger pull.
 *
 * Coordinate convention for a hand:
 *   +X = toward the fingertips, +Y = toward the back of the hand, +Z = out of the palm
 * A "curl" of 0 is flat; 1 is a closed fist.
 */

import * as THREE from 'three';
import type { GripStyle, WeaponSpec } from './weaponData';

const GLOVE = 0x23262c;
const GLOVE_PANEL = 0x2f333b;
const CUFF = 0x191b1f;

interface FingerChain {
  root: THREE.Group;
  joints: THREE.Group[];
  /** Rest curl bias so fingers never read as perfectly straight. */
  baseCurl: number;
}

export class Hand {
  public readonly root = new THREE.Group();
  public readonly fingers: FingerChain[] = [];
  public readonly triggerFinger?: FingerChain;
  private readonly side: 'left' | 'right';

  constructor(side: 'left' | 'right', materials: { glove: THREE.Material; panel: THREE.Material; cuff: THREE.Material }) {
    this.side = side;

    // ---- Forearm -------------------------------------------------------
    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.039, 0.19, 6, 14), materials.glove);
    forearm.rotation.z = Math.PI / 2;
    forearm.scale.set(1, 1, 0.86); // slight oval, not a perfect tube
    forearm.position.set(-0.145, 0, 0);
    this.root.add(forearm);

    // Forearm tapers toward the wrist
    const taper = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.039, 0.10, 14, 1, true), materials.glove);
    taper.rotation.z = Math.PI / 2;
    taper.scale.set(1, 1, 0.86);
    taper.position.set(-0.035, 0, 0);
    this.root.add(taper);

    // Elastic cuff band at the wrist
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.0335, 0.0335, 0.032, 14, 1, true), materials.cuff);
    cuff.rotation.z = Math.PI / 2;
    cuff.scale.set(1, 1, 0.9);
    cuff.position.set(-0.086, 0, 0);
    this.root.add(cuff);

    // ---- Palm ----------------------------------------------------------
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.030, 0.084), materials.glove);
    palm.position.set(0.040, 0, 0);
    this.root.add(palm);

    // heel of the hand, rounded so the palm isn't a hard slab
    const heel = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.030, 4, 12), materials.glove);
    heel.rotation.z = Math.PI / 2;
    heel.scale.set(1, 0.62, 1);
    heel.position.set(-0.004, -0.001, 0);
    this.root.add(heel);

    // Knuckle ridge (back of hand)
    const knuckles = new THREE.Mesh(new THREE.BoxGeometry(0.020, 0.016, 0.078), materials.panel);
    knuckles.position.set(0.080, 0.0135, 0);
    this.root.add(knuckles);

    // Back-of-hand padded panel
    const backPanel = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.006, 0.058), materials.panel);
    backPanel.position.set(0.048, 0.0175, 0);
    this.root.add(backPanel);

    // ---- Four fingers --------------------------------------------------
    const fingerZ = [0.0295, 0.0098, -0.0098, -0.0295];
    const fingerLen = [1.0, 1.03, 0.97, 0.84]; // index … little
    const baseCurls = [0.16, 0.2, 0.26, 0.32];

    for (let f = 0; f < 4; f++) {
      const chain = this.buildFinger(
        materials,
        [0.042 * fingerLen[f], 0.026 * fingerLen[f], 0.021 * fingerLen[f]],
        [0.0095, 0.0088, 0.0080],
        baseCurls[f]
      );
      chain.root.position.set(0.084, 0.0, fingerZ[f]);
      // Fingers splay very slightly outward
      chain.root.rotation.y = (f - 1.5) * 0.035;
      this.root.add(chain.root);
      this.fingers.push(chain);
    }

    // Index finger is also the trigger finger — keep the reference
    this.triggerFinger = this.fingers[0];

    // ---- Thumb ---------------------------------------------------------
    const thumbBase = new THREE.Group();
    thumbBase.position.set(0.026, -0.010, this.side === 'right' ? -0.040 : 0.040);
    thumbBase.rotation.set(0, this.side === 'right' ? 0.85 : -0.85, -0.35);

    const thumbMeta = new THREE.Mesh(new THREE.CapsuleGeometry(0.0125, 0.030, 5, 12), materials.glove);
    thumbMeta.rotation.z = Math.PI / 2;
    thumbMeta.position.set(0.020, 0, 0);
    thumbBase.add(thumbMeta);

    const thumbProx = this.segment(materials.glove, 0.0115, 0.026);
    thumbProx.group.position.set(0.042, 0, 0);
    thumbBase.add(thumbProx.group);

    const thumbDist = this.segment(materials.glove, 0.0105, 0.021);
    thumbProx.group.add(thumbDist.group);
    thumbDist.group.position.set(0.028, 0, 0);

    const thumbChain: FingerChain = { root: thumbBase, joints: [thumbProx.group, thumbDist.group], baseCurl: 0.35 };
    this.root.add(thumbBase);
    this.fingers.push(thumbChain);
  }

  private segment(mat: THREE.Material, radius: number, length: number) {
    const group = new THREE.Group();
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, length - radius * 2, 5, 10), mat);
    mesh.rotation.z = Math.PI / 2;
    mesh.position.set(length * 0.5, 0, 0);
    group.add(mesh);
    return { group, mesh };
  }

  private buildFinger(
    materials: { glove: THREE.Material; panel: THREE.Material },
    lengths: number[],
    radii: number[],
    baseCurl: number
  ): FingerChain {
    const joints: THREE.Group[] = [];
    let parent: THREE.Group | null = null;

    for (let i = 0; i < 3; i++) {
      const seg = this.segment(i === 0 ? materials.panel : materials.glove, radii[i], lengths[i]);
      if (parent) {
        seg.group.position.set(lengths[i - 1] - radii[i - 1] * 2, 0, 0);
        parent.add(seg.group);
      }
      joints.push(seg.group);
      parent = seg.group;
    }

    const root = new THREE.Group();
    root.add(joints[0]);
    // Start slightly bent so the hand never looks flat/robotic
    joints[0].rotation.z = -baseCurl;
    joints[1].rotation.z = -baseCurl * 1.15;
    joints[2].rotation.z = -baseCurl * 0.9;

    return { root, joints, baseCurl };
  }

  /**
   * Curl the whole hand. `amount` 0 = open, 1 = fist.
   * Each joint takes a different share so the fingers arc around the grip rather than
   * hinging like a claw.
   */
  public setCurl(amount: number, spread = 0): void {
    const a = THREE.MathUtils.clamp(amount, 0, 1);
    for (let f = 0; f < this.fingers.length; f++) {
      const chain = this.fingers[f];
      const isThumb = f === 4;
      const jointShare = isThumb ? [0.9, 1.25] : [1.35, 1.55, 1.15];
      const base = chain.baseCurl;

      for (let j = 0; j < chain.joints.length; j++) {
        const target = -(base * 0.55 + a * jointShare[j]);
        chain.joints[j].rotation.z = target;
      }

      if (!isThumb && spread !== 0) {
        chain.root.rotation.y = (f - 1.5) * 0.035 + (f - 1.5) * spread;
      }
    }
  }

  /** Trigger finger flexes on its own — 0 = off the trigger, 1 = fully pulled. */
  public setTrigger(pull: number): void {
    if (!this.triggerFinger) return;
    const p = THREE.MathUtils.clamp(pull, 0, 1);
    const j = this.triggerFinger.joints;
    j[0].rotation.z = -(this.triggerFinger.baseCurl * 0.55 - p * 0.28);
    j[1].rotation.z = -(this.triggerFinger.baseCurl * 0.63 + p * 0.62);
    j[2].rotation.z = -(this.triggerFinger.baseCurl * 0.5 + p * 0.35);
  }
}

export class FPSArms {
  public readonly root = new THREE.Group();
  public readonly right: Hand;
  public readonly left: Hand;

  private gloveMat: THREE.MeshStandardMaterial;
  private panelMat: THREE.MeshStandardMaterial;
  private cuffMat: THREE.MeshStandardMaterial;

  constructor() {
    this.gloveMat = new THREE.MeshStandardMaterial({ color: GLOVE, roughness: 0.86, metalness: 0.02 });
    this.panelMat = new THREE.MeshStandardMaterial({ color: GLOVE_PANEL, roughness: 0.72, metalness: 0.06 });
    this.cuffMat = new THREE.MeshStandardMaterial({ color: CUFF, roughness: 0.94, metalness: 0.0 });
    const mats = { glove: this.gloveMat, panel: this.panelMat, cuff: this.cuffMat };

    this.right = new Hand('right', mats);
    this.left = new Hand('left', mats);
    this.root.add(this.right.root, this.left.root);

    // Arms live in the weapon's local space, so nothing in them should cast shadow
    // onto the world (they are only ever ~0.6 m from the camera anyway).
    this.root.traverse((o) => {
      o.frustumCulled = false;
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = false;
        o.receiveShadow = false;
      }
    });
  }

  /**
   * Pose both hands onto a weapon.
   *
   * @param gripRear   world-space (weapon local) point where the trigger hand wraps
   * @param gripFore   world-space (weapon local) point where the support hand wraps
   * @param spec       the weapon, for grip style
   */
  public poseOnWeapon(gripRear: THREE.Vector3, gripFore: THREE.Vector3, spec: WeaponSpec): void {
    const style: GripStyle = spec.grip;

    // ---- Trigger hand -------------------------------------------------
    this.right.root.position.copy(gripRear);
    this.right.root.rotation.set(0.06, -0.12, 0.30);
    this.right.setCurl(style === 'pistol' ? 0.82 : 0.78, -0.02);
    this.right.setTrigger(0);

    // ---- Support hand -------------------------------------------------
    this.left.root.position.copy(gripFore);
    if (style === 'pistol' || style === 'throwable') {
      // Cupping under the trigger hand
      this.left.root.rotation.set(-0.1, 0.35, -0.15);
      this.left.root.position.x -= 0.012;
      this.left.root.position.y -= 0.028;
      this.left.setCurl(0.72, 0.05);
    } else if (style === 'pump') {
      // Wrapped around the pump/forend
      this.left.root.rotation.set(-0.05, 0.12, -0.42);
      this.left.setCurl(0.88, 0.0);
    } else {
      // Long gun: support hand wraps the handguard from below
      this.left.root.rotation.set(-0.08, 0.1, -0.55);
      this.left.root.position.y -= 0.018;
      this.left.setCurl(0.85, 0.0);
    }
  }

  /** Slight idle animation so the arms never look frozen. */
  public update(t: number, moveAmount: number): void {
    const breathe = Math.sin(t * 1.1) * 0.0022;
    const sway = Math.sin(t * 0.73) * 0.0016;
    this.right.root.position.y += breathe - moveAmount * 0.004;
    this.left.root.position.y += breathe * 0.85 + sway * 0.5 - moveAmount * 0.004;
  }
}
