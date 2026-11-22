import * as THREE from 'three';
import { DestructibleMesh, FractureOptions } from '@dgreenheck/three-pinata';
import { SoundFX } from '../audio/SoundFX';

export type DestructibleKind = 'glass' | 'light' | 'wall' | 'vehicle' | 'prop';

export interface DestructibleRecord {
  id: number;
  kind: DestructibleKind;
  label: string;
  mesh: THREE.Mesh;
  hp: number;
  maxHp: number;
  broken: boolean;
  isFragment?: boolean;
  innerMat?: THREE.Material;
  // Light-specific state
  lightSource?: THREE.Light;
  origLightIntensity?: number;
  beamMesh?: THREE.Object3D;
  origEmissive?: THREE.Color;
  origEmissiveIntensity?: number;
  // Vehicle/prop callback or parent
  vehicleRoot?: THREE.Group;
  origMaterials?: Map<THREE.Mesh, THREE.Material | THREE.Material[]>;
}

interface DynamicDebris {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  angVel: THREE.Vector3;
  life: number;
  maxLife: number;
  groundY: number;
  settled: boolean;
  fadeOut: boolean;
}

interface ActiveGrenade {
  mesh: THREE.Object3D;
  vel: THREE.Vector3;
  fuse: number;
}

export class DestructionSystem {
  private scene: THREE.Scene;
  private sfx: SoundFX;
  private nextId = 1;

  public records = new Map<THREE.Object3D, DestructibleRecord>();
  private originalRecords: DestructibleRecord[] = [];
  private spawnedFragments: THREE.Mesh[] = [];
  private decals: THREE.Mesh[] = [];
  private debris: DynamicDebris[] = [];
  private grenades: ActiveGrenade[] = [];

  /**
   * True while anything thrown, broken or in flight is moving.
   *
   * The renderer needs this to know whether the static world's shadow map has to be redrawn:
   * nothing in the world moves, so the map only has to be refreshed when it does — which is
   * exactly when this is true.
   */
  public get hasLiveDebris(): boolean {
    return this.debris.length > 0 || this.grenades.length > 0;
  }

  private decalGeo = new THREE.CircleGeometry(0.055, 8);
  private decalMat = new THREE.MeshBasicMaterial({
    color: 0x1a1715,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    transparent: true,
    opacity: 0.88,
    depthWrite: false
  });
  private chipGeo = new THREE.BoxGeometry(0.06, 0.05, 0.06);
  private sparkGeo = new THREE.BoxGeometry(0.035, 0.035, 0.12);
  private sparkMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });

  public onImpactMessage?: (msg: string) => void;
  public nightFactor = 0.0; // 0 = bright day, 1 = night

  constructor(scene: THREE.Scene, sfx: SoundFX) {
    this.scene = scene;
    this.sfx = sfx;
  }

  public registerGlass(mesh: THREE.Mesh, innerMat: THREE.Material, label = 'Window Glass'): DestructibleRecord {
    const rec: DestructibleRecord = {
      id: this.nextId++,
      kind: 'glass',
      label,
      mesh,
      hp: 10,
      maxHp: 10,
      broken: false,
      innerMat
    };
    mesh.userData.destructibleId = rec.id;
    this.records.set(mesh, rec);
    this.originalRecords.push(rec);
    return rec;
  }

  public registerLight(
    mesh: THREE.Mesh,
    label = 'Light Fixture',
    lightSource?: THREE.Light,
    beamMesh?: THREE.Object3D
  ): DestructibleRecord {
    const mat = mesh.material as THREE.MeshStandardMaterial;
    const clonedMat = mat.clone();
    mesh.material = clonedMat;

    const rec: DestructibleRecord = {
      id: this.nextId++,
      kind: 'light',
      label,
      mesh,
      hp: 8,
      maxHp: 8,
      broken: false,
      lightSource,
      origLightIntensity: lightSource ? lightSource.intensity : 0,
      beamMesh,
      origEmissive: clonedMat.emissive ? clonedMat.emissive.clone() : new THREE.Color(0xffeedd),
      origEmissiveIntensity: clonedMat.emissiveIntensity ?? 1.0
    };
    mesh.userData.destructibleId = rec.id;
    this.records.set(mesh, rec);
    this.originalRecords.push(rec);
    return rec;
  }

  public registerWall(
    mesh: DestructibleMesh,
    innerMat: THREE.Material,
    hp = 100,
    label = 'Brick Wall Bay',
    isFragment = false
  ): DestructibleRecord {
    const rec: DestructibleRecord = {
      id: this.nextId++,
      kind: 'wall',
      label,
      mesh,
      hp,
      maxHp: hp,
      broken: false,
      isFragment,
      innerMat
    };
    mesh.userData.destructibleId = rec.id;
    this.records.set(mesh, rec);
    if (!isFragment) this.originalRecords.push(rec);
    return rec;
  }

  public registerVehicle(root: THREE.Group, bodyMeshes: THREE.Mesh[], label = 'Vehicle'): void {
    const origMaterials = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
    for (const m of bodyMeshes) {
      origMaterials.set(m, m.material);
    }
    const primary = bodyMeshes[0];
    if (!primary) return;

    const rec: DestructibleRecord = {
      id: this.nextId++,
      kind: 'vehicle',
      label,
      mesh: primary,
      hp: 170,
      maxHp: 170,
      broken: false,
      vehicleRoot: root,
      origMaterials
    };
    for (const m of bodyMeshes) {
      this.records.set(m, rec);
    }
    this.originalRecords.push(rec);
  }

  public getRaycastTargets(): THREE.Object3D[] {
    const list: THREE.Object3D[] = [];
    for (const [obj, rec] of this.records) {
      if (!rec.broken && obj.visible) list.push(obj);
    }
    return list;
  }

  public applyBulletHit(
    hit: THREE.Intersection,
    rayDir: THREE.Vector3,
    damage: number,
    holeRadius = 1.35
  ): void {
    const obj = hit.object;
    const rec = this.records.get(obj);
    const point = hit.point.clone();
    const normal = hit.face
      ? hit.face.normal.clone().transformDirection(obj.matrixWorld).normalize()
      : rayDir.clone().negate();

    if (!rec) {
      // Static ground/road bullet spark/dust
      this.spawnChips(point, normal, 0x8a8680, 5);
      this.spawnDecal(point, normal);
      this.sfx.playMasonryHit(false);
      return;
    }

    if (rec.broken) return;

    if (rec.kind === 'glass') {
      this.shatterGlass(rec, point, rayDir);
      return;
    }

    if (rec.kind === 'light') {
      this.popLight(rec, point, normal);
      return;
    }

    if (rec.kind === 'vehicle') {
      this.spawnSparks(point, normal, 8);
      this.sfx.playMasonryHit(false);
      rec.hp -= damage;
      if (rec.hp <= 0) {
        this.detonateVehicle(rec, point);
      } else {
        this.emitToast(`${rec.label} hit (${Math.max(0, Math.round((rec.hp / rec.maxHp) * 100))}% hull)`);
      }
      return;
    }

    if (rec.kind === 'wall') {
      this.spawnDecal(point, normal);
      this.spawnChips(point, normal, 0xb85842, 9);
      rec.hp -= damage;
      if (rec.hp <= 0) {
        this.fractureWall(rec, point, rayDir, holeRadius);
      } else {
        this.sfx.playMasonryHit(false);
        this.emitToast(`${rec.label} chipped (${Math.max(0, Math.round((rec.hp / rec.maxHp) * 100))}% intact)`);
      }
    }
  }

  private shatterGlass(rec: DestructibleRecord, worldPoint: THREE.Vector3, impulseDir: THREE.Vector3): void {
    rec.broken = true;
    const mesh = rec.mesh;
    mesh.updateMatrixWorld(true);

    const localHit = mesh.worldToLocal(worldPoint.clone());
    mesh.visible = false;

    this.sfx.playGlassShatter();
    this.emitToast(`💥 ${rec.label} shattered!`);

    try {
      let dMesh: DestructibleMesh;
      if (mesh instanceof DestructibleMesh) {
        dMesh = mesh;
      } else {
        dMesh = new DestructibleMesh(
          mesh.geometry.clone(),
          Array.isArray(mesh.material) ? mesh.material[0] : mesh.material,
          rec.innerMat || (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material)
        );
        dMesh.matrixWorld.copy(mesh.matrixWorld);
      }

      const opts = new FractureOptions({
        fractureMethod: 'voronoi',
        fragmentCount: 12,
        voronoiOptions: {
          mode: '2.5D',
          impactPoint: localHit,
          impactRadius: 0.75,
          projectionAxis: 'auto'
        }
      });

      // Note: three-pinata bakes mesh.matrixWorld directly into each returned fragment's position & geometry!
      const frags = dMesh.fracture(opts);
      for (const frag of frags) {
        this.scene.add(frag);
        this.spawnedFragments.push(frag);

        const radial = frag.position.clone().sub(worldPoint);
        const dist = Math.max(0.15, radial.length());
        radial.normalize();

        const vel = impulseDir
          .clone()
          .multiplyScalar((5.5 + Math.random() * 5.0) / (0.6 + dist))
          .addScaledVector(radial, 2.2 + Math.random() * 2.5);
        vel.y += 1.0 + Math.random() * 2.0;

        this.pushDebris(frag, vel, 8.5, true);
      }
    } catch {
      this.spawnChips(worldPoint, impulseDir.clone().negate(), 0xbbeeff, 14);
    }
  }

  private popLight(rec: DestructibleRecord, worldPoint: THREE.Vector3, normal: THREE.Vector3): void {
    rec.broken = true;
    const mat = rec.mesh.material as THREE.MeshStandardMaterial;
    if (mat.emissive) {
      mat.emissive.setHex(0x000000);
      mat.emissiveIntensity = 0;
    }
    mat.color.setHex(0x181a1d);
    if (rec.lightSource) {
      rec.lightSource.intensity = 0;
      rec.lightSource.visible = false;
    }
    if (rec.beamMesh) {
      rec.beamMesh.visible = false;
    }
    this.spawnSparks(worldPoint, normal, 18);
    this.sfx.playLightPop();
    this.emitToast(`⚡ ${rec.label} blown out!`);
  }

  private fractureWall(
    rec: DestructibleRecord,
    worldPoint: THREE.Vector3,
    impulseDir: THREE.Vector3,
    holeRadius: number
  ): void {
    rec.broken = true;
    const mesh = rec.mesh;
    mesh.updateMatrixWorld(true);

    const localHit = mesh.worldToLocal(worldPoint.clone());
    mesh.visible = false;

    this.sfx.playMasonryHit(true);
    this.spawnChips(worldPoint, impulseDir.clone().negate(), 0xa64935, 22);
    this.emitToast(`🧱 ${rec.label} breached!`);

    try {
      const outerMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      const innerMat = rec.innerMat || outerMat;
      let dMesh: DestructibleMesh;
      if (mesh instanceof DestructibleMesh) {
        dMesh = mesh;
      } else {
        dMesh = new DestructibleMesh(mesh.geometry.clone(), outerMat, innerMat);
        dMesh.matrixWorld.copy(mesh.matrixWorld);
      }

      const fragCount = rec.isFragment ? 7 : 14;
      const opts = new FractureOptions({
        fractureMethod: 'voronoi',
        fragmentCount: fragCount,
        voronoiOptions: {
          mode: '2.5D',
          impactPoint: localHit,
          impactRadius: holeRadius * 0.9,
          projectionAxis: 'auto'
        }
      });

      // three-pinata returns fragments already positioned & oriented in world space!
      const frags = dMesh.fracture(opts);
      for (const frag of frags) {
        frag.castShadow = true;
        frag.receiveShadow = true;
        this.scene.add(frag);
        this.spawnedFragments.push(frag);

        const worldDist = frag.position.distanceTo(worldPoint);
        // Inner impact chunks blast free as physics rubble; outer perimeter stays anchored as jagged hole frame!
        if (rec.isFragment || worldDist <= holeRadius || frag.position.y < 0.55) {
          const outDir = frag.position.clone().sub(worldPoint).normalize();
          const vel = impulseDir
            .clone()
            .multiplyScalar(4.0 + Math.random() * 4.5)
            .addScaledVector(outDir, 2.5 + Math.random() * 3.5);
          vel.y += 1.8 + Math.random() * 2.6;
          this.pushDebris(frag, vel, 18.0, false);
        } else {
          // Remain anchored on building facade as shootable jagged edge!
          this.registerWall(frag, innerMat, 45, `${rec.label} Edge`, true);
        }
      }
    } catch {
      // Fallback rubble cubes if non-manifold edge occurs
      this.spawnChips(worldPoint, impulseDir.clone().negate(), 0x993d2b, 28);
    }
  }

  private detonateVehicle(rec: DestructibleRecord, worldPoint: THREE.Vector3): void {
    if (rec.broken) return;
    rec.broken = true;
    const scorched = new THREE.MeshStandardMaterial({
      color: 0x1e1d1c,
      roughness: 0.92,
      metalness: 0.25
    });
    if (rec.origMaterials) {
      for (const [m] of rec.origMaterials) {
        m.material = scorched;
      }
    }
    if (rec.vehicleRoot) {
      rec.vehicleRoot.userData.destroyed = true;
      // Pop all remaining vehicle lights & windows
      rec.vehicleRoot.traverse((child) => {
        const sub = this.records.get(child);
        if (sub && !sub.broken) {
          if (sub.kind === 'light') this.popLight(sub, worldPoint, new THREE.Vector3(0, 1, 0));
          else if (sub.kind === 'glass') {
            sub.broken = true;
            sub.mesh.visible = false;
          }
        }
      });
    }
    this.triggerExplosion(worldPoint, 6.5);
    this.emitToast(`🔥 ${rec.label} destroyed!`);
  }

  public throwGrenade(startPos: THREE.Vector3, velocity: THREE.Vector3, protoMesh?: THREE.Object3D): void {
    let mesh: THREE.Object3D;
    if (protoMesh) {
      mesh = protoMesh.clone();
      mesh.scale.setScalar(0.11);
    } else {
      mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.1, 12, 12),
        new THREE.MeshStandardMaterial({ color: 0x3b4d2b, roughness: 0.5, metalness: 0.4 })
      );
    }
    mesh.position.copy(startPos);
    this.scene.add(mesh);
    this.grenades.push({ mesh, vel: velocity.clone(), fuse: 2.0 });
  }

  public triggerExplosion(center: THREE.Vector3, radius = 8.5): void {
    this.sfx.playExplosion();

    // Visual fireball flash + expanding shockwave sphere
    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xffaa33,
      transparent: true,
      opacity: 0.92
    });
    const flash = new THREE.Mesh(new THREE.SphereGeometry(1.1, 16, 16), flashMat);
    flash.position.copy(center);
    this.scene.add(flash);
    this.debris.push({
      mesh: flash,
      vel: new THREE.Vector3(0, 1.5, 0),
      angVel: new THREE.Vector3(1, 2, 1),
      life: 0,
      maxLife: 0.38,
      groundY: -999,
      settled: false,
      fadeOut: true
    });

    this.spawnSparks(center, new THREE.Vector3(0, 1, 0), 34);
    this.spawnChips(center, new THREE.Vector3(0, 1, 0), 0x3b3734, 26);

    // Damage all destructible glass, lights, walls & vehicles inside blast radius
    const box = new THREE.Box3();
    const closest = new THREE.Vector3();
    const snapshot = Array.from(this.records.values());
    const processedIds = new Set<number>();

    for (const rec of snapshot) {
      if (rec.broken || processedIds.has(rec.id)) continue;
      processedIds.add(rec.id);

      box.setFromObject(rec.mesh);
      box.clampPoint(center, closest);
      const dist = closest.distanceTo(center);
      const maxR = rec.kind === 'glass' ? radius * 1.45 : radius;
      if (dist > maxR) continue;

      const blastDir = closest.clone().sub(center);
      if (blastDir.lengthSq() < 0.001) blastDir.set(0, 1, 0);
      blastDir.normalize();

      if (rec.kind === 'glass') {
        this.shatterGlass(rec, closest, blastDir);
      } else if (rec.kind === 'light') {
        this.popLight(rec, closest, blastDir);
      } else if (rec.kind === 'wall') {
        const dmg = 260 * (1 - dist / (maxR + 0.5));
        rec.hp -= dmg;
        if (rec.hp <= 0) {
          this.fractureWall(rec, closest, blastDir, 2.7);
        }
      } else if (rec.kind === 'vehicle') {
        const dmg = 240 * (1 - dist / (maxR + 0.5));
        rec.hp -= dmg;
        if (rec.hp <= 0) this.detonateVehicle(rec, closest);
      }
    }
  }

  private spawnDecal(point: THREE.Vector3, normal: THREE.Vector3): void {
    if (this.decals.length > 260) {
      const oldest = this.decals.shift()!;
      this.scene.remove(oldest);
    }
    const d = new THREE.Mesh(this.decalGeo, this.decalMat);
    d.position.copy(point).addScaledVector(normal, 0.014);
    d.lookAt(point.clone().add(normal));
    this.scene.add(d);
    this.decals.push(d);
  }

  private spawnChips(point: THREE.Vector3, normal: THREE.Vector3, colorHex: number, count: number): void {
    const mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.9 });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.chipGeo, mat);
      m.position.copy(point).addScaledVector(normal, 0.05);
      m.scale.setScalar(0.6 + Math.random() * 1.1);
      this.scene.add(m);
      const v = normal
        .clone()
        .multiplyScalar(2.2 + Math.random() * 4.5)
        .add(new THREE.Vector3((Math.random() - 0.5) * 4, 1.5 + Math.random() * 3.5, (Math.random() - 0.5) * 4));
      this.pushDebris(m, v, 3.0, true);
    }
  }

  private spawnSparks(point: THREE.Vector3, normal: THREE.Vector3, count: number): void {
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.sparkGeo, this.sparkMat);
      m.position.copy(point);
      this.scene.add(m);
      const v = normal
        .clone()
        .multiplyScalar(3 + Math.random() * 6)
        .add(new THREE.Vector3((Math.random() - 0.5) * 7, 1 + Math.random() * 5, (Math.random() - 0.5) * 7));
      this.pushDebris(m, v, 0.75, true);
    }
  }

  private pushDebris(mesh: THREE.Mesh, vel: THREE.Vector3, maxLife: number, fadeOut: boolean): void {
    if (this.debris.length > 420) {
      const old = this.debris.shift()!;
      this.scene.remove(old.mesh);
    }
    this.debris.push({
      mesh,
      vel,
      angVel: new THREE.Vector3(
        (Math.random() - 0.5) * 9,
        (Math.random() - 0.5) * 9,
        (Math.random() - 0.5) * 9
      ),
      life: 0,
      maxLife,
      groundY: 0.06,
      settled: false,
      fadeOut
    });
  }

  public update(dt: number): void {
    const clampedDt = Math.min(dt, 0.05);

    // Update live thrown grenades
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.fuse -= clampedDt;
      g.vel.y -= 16.5 * clampedDt;
      g.mesh.position.addScaledVector(g.vel, clampedDt);
      g.mesh.rotation.x += 7 * clampedDt;
      g.mesh.rotation.z += 5 * clampedDt;

      if (g.mesh.position.y < 0.12) {
        g.mesh.position.y = 0.12;
        g.vel.y = Math.abs(g.vel.y) * 0.42;
        g.vel.x *= 0.72;
        g.vel.z *= 0.72;
      }

      if (g.fuse <= 0) {
        const boomPos = g.mesh.position.clone();
        this.scene.remove(g.mesh);
        this.grenades.splice(i, 1);
        this.triggerExplosion(boomPos, 9.0);
      }
    }

    // Update physical shards, masonry chunks, sparks & fireballs
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.life += clampedDt;

      if (d.fadeOut && d.maxLife < 0.5) {
        // Expanding fireball
        const s = 1 + (d.life / d.maxLife) * 5.5;
        d.mesh.scale.setScalar(s);
        const m = d.mesh.material as THREE.MeshBasicMaterial;
        m.opacity = Math.max(0, 0.9 * (1 - d.life / d.maxLife));
      } else if (!d.settled) {
        d.vel.y -= 15.5 * clampedDt;
        d.mesh.position.addScaledVector(d.vel, clampedDt);
        d.mesh.rotation.x += d.angVel.x * clampedDt;
        d.mesh.rotation.y += d.angVel.y * clampedDt;
        d.mesh.rotation.z += d.angVel.z * clampedDt;

        if (d.mesh.position.y <= d.groundY) {
          d.mesh.position.y = d.groundY;
          if (Math.abs(d.vel.y) > 1.3) {
            d.vel.y = Math.abs(d.vel.y) * 0.28;
            d.vel.x *= 0.6;
            d.vel.z *= 0.6;
            d.angVel.multiplyScalar(0.5);
          } else {
            d.settled = true;
          }
        }
      }

      if (d.life >= d.maxLife) {
        this.scene.remove(d.mesh);
        this.debris.splice(i, 1);
      }
    }
  }

  public applyTimeOfDayLights(nightFactor: number): void {
    this.nightFactor = nightFactor;
    for (const rec of this.originalRecords) {
      if (rec.kind === 'light' && !rec.broken) {
        const mat = rec.mesh.material as THREE.MeshStandardMaterial;
        if (mat.emissive && rec.origEmissive) {
          mat.emissive.copy(rec.origEmissive);
          mat.emissiveIntensity = (rec.origEmissiveIntensity ?? 1.0) * (0.35 + nightFactor * 1.15);
        }
        if (rec.lightSource && rec.origLightIntensity !== undefined) {
          rec.lightSource.visible = nightFactor > 0.15;
          rec.lightSource.intensity = rec.origLightIntensity * (0.2 + nightFactor * 1.1);
        }
        if (rec.beamMesh) {
          rec.beamMesh.visible = nightFactor > 0.25;
        }
      }
    }
  }

  public repairAll(): void {
    // Remove all fractured wall/glass pieces
    for (const f of this.spawnedFragments) {
      this.records.delete(f);
      this.scene.remove(f);
      f.geometry.dispose();
    }
    this.spawnedFragments.length = 0;

    for (const d of this.debris) {
      this.scene.remove(d.mesh);
    }
    this.debris.length = 0;

    for (const dec of this.decals) {
      this.scene.remove(dec);
    }
    this.decals.length = 0;

    // Restore original intact records
    for (const rec of this.originalRecords) {
      rec.broken = false;
      rec.hp = rec.maxHp;
      rec.mesh.visible = true;

      if (rec.kind === 'light') {
        const mat = rec.mesh.material as THREE.MeshStandardMaterial;
        mat.color.setHex(0xffffff);
        if (mat.emissive && rec.origEmissive) {
          mat.emissive.copy(rec.origEmissive);
          mat.emissiveIntensity = rec.origEmissiveIntensity ?? 1.0;
        }
      } else if (rec.kind === 'vehicle') {
        if (rec.vehicleRoot) rec.vehicleRoot.userData.destroyed = false;
        if (rec.origMaterials) {
          for (const [m, origM] of rec.origMaterials) {
            m.material = origM;
          }
        }
      }
    }

    this.applyTimeOfDayLights(this.nightFactor);
    this.emitToast('✨ Campus & vehicles repaired to pristine condition');
  }

  private emitToast(msg: string): void {
    if (this.onImpactMessage) this.onImpactMessage(msg);
  }
}
