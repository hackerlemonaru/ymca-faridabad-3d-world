import * as THREE from 'three';

export interface FlatSlab {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  topY: number;
}

export interface SlopedRamp {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  yAtMin: number;
  yAtMax: number;
  axis: 'x' | 'z';
}

export interface WallBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export class WalkableWorldPhysics {
  public slabs: FlatSlab[] = [];
  public ramps: SlopedRamp[] = [];
  public walls: WallBox[] = [];

  public readonly eyeHeight = 1.70;
  public readonly radius = 0.35;
  public readonly maxStepUp = 0.58;

  public addFlatSlab(minX: number, minZ: number, maxX: number, maxZ: number, topY: number): void {
    this.slabs.push({
      minX: Math.min(minX, maxX),
      maxX: Math.max(minX, maxX),
      minZ: Math.min(minZ, maxZ),
      maxZ: Math.max(minZ, maxZ),
      topY
    });
  }

  public addRamp(
    minX: number,
    minZ: number,
    maxX: number,
    maxZ: number,
    yAtMin: number,
    yAtMax: number,
    axis: 'x' | 'z'
  ): void {
    this.ramps.push({
      minX: Math.min(minX, maxX),
      maxX: Math.max(minX, maxX),
      minZ: Math.min(minZ, maxZ),
      maxZ: Math.max(minZ, maxZ),
      yAtMin,
      yAtMax,
      axis
    });
  }

  public addWallBox(
    minX: number,
    minY: number,
    minZ: number,
    maxX: number,
    maxY: number,
    maxZ: number
  ): void {
    this.walls.push({
      minX: Math.min(minX, maxX),
      maxX: Math.max(minX, maxX),
      minY: Math.min(minY, maxY),
      maxY: Math.max(minY, maxY),
      minZ: Math.min(minZ, maxZ),
      maxZ: Math.max(minZ, maxZ)
    });
  }

  public addWallCenterSize(center: THREE.Vector3, size: THREE.Vector3): void {
    this.addWallBox(
      center.x - size.x * 0.5,
      center.y - size.y * 0.5,
      center.z - size.z * 0.5,
      center.x + size.x * 0.5,
      center.y + size.y * 0.5,
      center.z + size.z * 0.5
    );
  }

  /**
   * Returns highest walkable floor/stair/ramp Y reachable from currentFeetY.
   */
  public getSupportY(x: number, z: number, currentFeetY: number): number {
    let bestY = 0.0;
    const maxReach = currentFeetY + this.maxStepUp;
    const pad = 0.18;

    for (let i = 0; i < this.slabs.length; i++) {
      const s = this.slabs[i];
      if (x >= s.minX - pad && x <= s.maxX + pad && z >= s.minZ - pad && z <= s.maxZ + pad) {
        if (s.topY <= maxReach && s.topY > bestY) {
          bestY = s.topY;
        }
      }
    }

    for (let i = 0; i < this.ramps.length; i++) {
      const r = this.ramps[i];
      if (x >= r.minX - pad && x <= r.maxX + pad && z >= r.minZ - pad && z <= r.maxZ + pad) {
        const t =
          r.axis === 'x'
            ? THREE.MathUtils.clamp((x - r.minX) / Math.max(0.01, r.maxX - r.minX), 0, 1)
            : THREE.MathUtils.clamp((z - r.minZ) / Math.max(0.01, r.maxZ - r.minZ), 0, 1);
        const ry = THREE.MathUtils.lerp(r.yAtMin, r.yAtMax, t);
        if (ry <= maxReach && ry > bestY) {
          bestY = ry;
        }
      }
    }

    return bestY;
  }

  public isBlockedAt(x: number, z: number, feetY: number): boolean {
    const r = this.radius;
    const bodyBottom = feetY + this.maxStepUp;
    const bodyTop = feetY + this.eyeHeight + 0.1;

    for (let i = 0; i < this.walls.length; i++) {
      const w = this.walls[i];
      if (
        x + r > w.minX &&
        x - r < w.maxX &&
        z + r > w.minZ &&
        z - r < w.maxZ &&
        bodyTop > w.minY &&
        bodyBottom < w.maxY
      ) {
        return true;
      }
    }
    return false;
  }
}
