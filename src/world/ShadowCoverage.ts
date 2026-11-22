import * as THREE from 'three';

/**
 * MAKES THE WHOLE BOOK-KEPT WORLD CAST AND RECEIVE SHADOWS.
 *
 * `castShadow` defaults to FALSE in three.js, and the campus is built by a few dozen
 * builders that each set it on the objects they considered important. Everything else —
 * parapet caps, sills, ledges, rainwater downpipes, rooftop AC units, water tanks on their
 * stands, kerbs, benches — was therefore invisible to the depth pass. Two things follow,
 * and both are visible in the aerial:
 *
 *   1. Rooftop clutter casts nothing, so tanks and units sit on a clean roof with no
 *      shadow under them: the "shadows floating above the roof" the user reported.
 *   2. Buildings cast onto the ground but never onto each other, so a box's contact with
 *      the ground is a single edge and the whole scene reads as pasted together.
 *
 * Running this once after the static merge costs a few milliseconds (no geometry is
 * touched, only flags; the centre-height test reuses the bounding sphere the merge already
 * computed) and turns the depth pass into a complete one. It is deliberately conservative:
 * ground planes and instanced foliage are left alone (foliage sets its own flags and a
 * canopy in the depth pass was already handled), and transparent surfaces are skipped
 * because a glass pane casting an opaque shadow is worse than no shadow.
 */
export function enableWorldShadows(root: THREE.Object3D): { casters: number; receivers: number } {
  let casters = 0;
  let receivers = 0;
  const tmp = new THREE.Vector3();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    // Instanced foliage / merged batches that already manage their own flags.
    if ((mesh as unknown as THREE.InstancedMesh).isInstancedMesh) return;

    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const opaque = mats.every((m) => m && !m.transparent && (m as THREE.Material).opacity === 1);
    if (!opaque) return;

    if (!mesh.receiveShadow) {
      mesh.receiveShadow = true;
      receivers++;
    }

    if (mesh.castShadow) return;

    const g = mesh.geometry as THREE.BufferGeometry;
    if (!g.boundingSphere) g.computeBoundingSphere();
    const bs = g.boundingSphere;
    if (!bs) return;

    mesh.updateWorldMatrix(true, false);
    // World height of the piece's centre. Ground planes and painted markings sit at y ~ 0
    // and casting them buys nothing but depth fighting; anything with mass above the
    // ground is a caster.
    tmp.copy(bs.center).applyMatrix4(mesh.matrixWorld);
    if (tmp.y > 0.08) {
      mesh.castShadow = true;
      casters++;
    }
  });

  return { casters, receivers };
}
