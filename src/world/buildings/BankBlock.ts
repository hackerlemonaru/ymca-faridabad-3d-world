/**
 * INDIAN OVERSEAS BANK BLOCK — rebuilt from IMG_3076.mov (the 360 walk that starts in the
 * bank forecourt, beside Shri Krishna Bhawan, and turns round the building's left side).
 *
 * WHAT THE FOOTAGE ACTUALLY SHOWS, and what this module therefore builds:
 *
 *  1. FOUR storeys. Only the GROUND floor is the bank. The three floors above are ordinary
 *     academic offices — same painted wall, same window type, no bank branding at all. Every
 *     earlier version of this part of the campus put "IOB" on a whole academic block, which
 *     is why the user said the current building is "totally wrong".
 *  2. The bank frontage is a row of square white piers carrying the first floor, with the
 *     premises set BACK behind them — a covered walkway in shadow. Left to right along the
 *     frontage: a steel rolling shutter, the glass bank door, a dark recessed passage with a
 *     dark metal gate. The ATM sits to the RIGHT of the bank entrance (the user's own note,
 *     and the "ए टी एम / ATM" block printed on the right end of the fascia).
 *  3. The fascia is a long blue board, ~5.5 x 1.1 m, spanning about two bays, its bottom edge
 *     ~2.5 m above the pavement. Devanagari "इण्डियन ओवरसीज़ बैंक" on the top line, the Latin
 *     name under it, the branch line beneath, the IOB mark at the left and the ATM mark at
 *     the right. It PROJECTS off the wall on a frame.
 *  4. Upper windows are not flush. Each is set in a projecting plaster BOX surround ~0.30 m
 *     wide, ~0.18 m proud, with the window recessed about 0.25 m behind the box face and a
 *     horizontal-bar grille. The box top doubles as the chajja. This is the dominant rhythm
 *     of the elevation and the thing that makes it read as this building.
 *  5. Condition is extreme and must be modelled: large sheets of paint have fallen off the
 *     upper wall exposing grey render, there are long vertical rain streaks, black mould at
 *     the base, and the plinth is stained. A clean new-looking wall is wrong here.
 *  6. Immediately to the RIGHT of the frontage, past a corner pier, the ground is open paver
 *     up to a black-and-white kerbed road, with a whitewashed compound wall and gate beyond.
 *
 * ORIENTATION. Front elevation faces SOUTH (-z local, at z = maxZ). The long axis runs
 * east-west, i.e. the building is HORIZONTAL in plan — the correction the user asked for.
 */
import * as THREE from 'three';
import type { MaterialLibrary } from '../MaterialLibrary';

export interface BankBlockOpts {
  root: THREE.Group;
  mats: MaterialLibrary;
  /** [minX, minZ, maxX, maxZ] in world metres. */
  rect: [number, number, number, number];
  floors?: number;
}

const WALL = 0xd9dbdc;
const SURROUND = 0x6b5a54;      // brown-grey projecting window boxes
const PIER = 0xe3e4e2;
const BLUE = '#1a3f8f';         // IOB navy-royal blue, sampled off the fascia
const GLASS = 0x2b3236;

/** Painted plaster with a heavy patina: peeling sheets, streaks, mould at grade. */
function wallMap(seed: number, uvSpan: number): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const rnd = (n: number) => {
    const v = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  g.fillStyle = '#d9dbdc';
  g.fillRect(0, 0, S, S);

  // Soft tonal blotching — real painted render is never one flat value.
  for (let i = 0; i < 260; i++) {
    const v = 200 + rnd(i * 3.1) * 40;
    g.fillStyle = `rgba(${v},${v},${v - 4},0.16)`;
    g.beginPath();
    g.ellipse(rnd(i * 1.7) * S, rnd(i * 2.3) * S,
      18 + rnd(i * 5.9) * 110, 14 + rnd(i * 7.3) * 80, rnd(i * 9.1) * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  // PEELING: patches where the paint has come away and the grey render shows. Irregular
  // edges, drawn as a cluster of overlapping blobs — this is the loudest feature of the
  // real elevation and its absence is why earlier versions looked like a new building.
  for (let p = 0; p < 14; p++) {
    const cx = rnd(p * 2.7) * S;
    const cy = rnd(p * 4.9) * S;
    const r = 10 + rnd(p * 6.3) * 46;
    const shade = 186 + rnd(p * 8.1) * 20;
    g.fillStyle = `rgba(${shade},${shade - 2},${shade - 7},0.55)`;
    for (let k = 0; k < 7; k++) {
      g.beginPath();
      g.ellipse(cx + (rnd(p * 11 + k) - 0.5) * r * 1.5,
        cy + (rnd(p * 13 + k) - 0.5) * r * 1.5,
        r * (0.4 + rnd(p * 17 + k) * 0.7), r * (0.3 + rnd(p * 19 + k) * 0.6),
        rnd(p * 23 + k) * Math.PI, 0, Math.PI * 2);
      g.fill();
    }
    // a thin dark lip around the peeled area, reading as the paint edge
    g.strokeStyle = `rgba(120,118,112,0.30)`;
    g.lineWidth = 1.6;
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.stroke();
  }
  // RAIN STREAKS: vertical, denser low down.
  // Streaks are kept WEAK and short. At a 2 m tile they repeat every 2 m, and a strong
  // vertical gradient tiled at that pitch reads as horizontal banding across the elevation.
  // Long rain streaks belong to the decal layer, not to a tiling texture.
  for (let i = 0; i < 90; i++) {
    const x = rnd(i * 2.9) * S;
    const top = rnd(i * 4.1) * S;
    const len = S * (0.12 + rnd(i * 6.7) * 0.30);
    const d = 168 + rnd(i * 8.3) * 34;
    const grad = g.createLinearGradient(0, top, 0, top + len);
    grad.addColorStop(0, `rgba(${d},${d - 3},${d - 9},0.10)`);
    grad.addColorStop(1, 'rgba(200,200,196,0)');
    g.fillStyle = grad;
    g.fillRect(x, top, 1.0 + rnd(i * 5.1) * 4, len);
  }
  // MOULD at the bottom edge of the tile (reads at grade on a wall UV)
  // Mould is added as scattered low blotches rather than a bottom-edge gradient: a gradient
  // at the tile edge produced a hard line every tile once retileScene wrapped it in metres.
  for (let i = 0; i < 40; i++) {
    g.fillStyle = 'rgba(78,84,70,0.10)';
    g.beginPath();
    g.ellipse(rnd(i * 31.7) * S, rnd(i * 37.1) * S,
      16 + rnd(i * 41.3) * 54, 10 + rnd(i * 43.9) * 30, rnd(i * 47.1) * Math.PI, 0, Math.PI * 2);
    g.fill();
  }

  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.repeat.set(uvSpan / 6, uvSpan / 6);
  return t;
}

/** Ribbed galvanised shutter: fine horizontal ribs, slight grain, no staining. */
function shutterRibMap(): THREE.CanvasTexture {
  const W = 64;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#9aa0a4';
  g.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 8) {
    g.fillStyle = 'rgba(255,255,255,0.30)';
    g.fillRect(0, y, W, 2);
    g.fillStyle = 'rgba(60,66,70,0.35)';
    g.fillRect(0, y + 5, W, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.repeat.set(2, 5);
  return t;
}

/** Horizontal-bar security grille, as cutouts. The footage shows HORIZONTAL bars here. */
function grilleMap(): THREE.CanvasTexture {
  const W = 128;
  const H = 128;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, W, H);
  g.strokeStyle = '#4a4038';
  g.lineWidth = 3;
  for (let y = 8; y < H; y += 13) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(W, y);
    g.stroke();
  }
  // three vertical ties
  g.lineWidth = 4;
  for (const x of [4, W / 2, W - 4]) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, H);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildBankBlock(opts: BankBlockOpts): { group: THREE.Group; label: string } {
  const { root, mats, rect } = opts;
  const floors = opts.floors ?? 4;

  // The block is built in LOCAL space, centred on the origin, with the front elevation at
  // +z — so a viewer standing at +z looking at it has local +x on their RIGHT (that is the
  // three.js convention: the default camera looks down -z with +x to the right). Everything
  // below is therefore laid out left-to-right exactly as the footage shows it: shutter,
  // door, passage/gate, ATM. The whole group is then rotated and translated into place, so
  // the "ATM is to the RIGHT of the entrance" rule holds however the block is oriented.
  const [rectMinX, rectMinZ, rectMaxX, rectMaxZ] = rect;
  const W = rectMaxX - rectMinX;
  const D = rectMaxZ - rectMinZ;
  const minX = -W / 2;
  const maxX = W / 2;
  const minZ = -D / 2;
  const maxZ = D / 2;
  const cx = 0;

  const plinthH = 0.45;
  const gfH = 3.90;          // bank floor, taller than the rest
  const upperH = 3.30;
  const parapetH = 0.95;
  const bodyH = gfH + (floors - 1) * upperH;
  const topY = plinthH + bodyH;

  const group = new THREE.Group();
  group.name = 'BankBlockInner';
  const outer = new THREE.Group();
  outer.name = 'BankBlock';
  outer.add(group);
  outer.position.set((rectMinX + rectMaxX) / 2, 0, (rectMinZ + rectMaxZ) / 2);
  // front elevation (+z local) turned to face SOUTH (-z world)
  outer.rotation.y = Math.PI;
  root.add(outer);

  const add = (m: THREE.Mesh) => {
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };

  /* ------------------------------------------------------------- materials */
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallMap(1.7, Math.max(W, D)), roughness: 0.97, metalness: 0
  });
  const wallMatSide = new THREE.MeshStandardMaterial({
    map: wallMap(4.3, D), roughness: 0.97, metalness: 0
  });
  const pierMat = new THREE.MeshStandardMaterial({ color: PIER, roughness: 0.94 });
  const surroundMat = new THREE.MeshStandardMaterial({ color: SURROUND, roughness: 0.9 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: GLASS, roughness: 0.62, metalness: 0.05,
    polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 1 });
  const grilleMat = new THREE.MeshStandardMaterial({
    map: grilleMap(), transparent: true, alphaTest: 0.25, roughness: 0.7,
    metalness: 0.35, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4
  });
  const shutterMat = new THREE.MeshStandardMaterial({ color: 0x8d9296, roughness: 0.55, metalness: 0.5 });
  const acMat = new THREE.MeshStandardMaterial({ color: 0xd6d8d6, roughness: 0.62 });

  // photoscanned surfaces — read by PbrLibrary.applyTagged()
  // The wall keeps the authored peeling/streak/mould map and takes only normal + roughness
  // from the scan (see pbrKeepMap in PbrTextures.ts).
  wallMat.userData.pbrName = 'plaster_worn';
  wallMat.userData.pbrKeepMap = true;
  wallMatSide.userData.pbrName = 'plaster_worn';
  wallMatSide.userData.pbrKeepMap = true;
  pierMat.userData.pbrName = 'plaster_white';
  pierMat.userData.pbrKeepColor = true;
  surroundMat.userData.pbrName = 'plaster_fine';
  surroundMat.userData.pbrKeepColor = true;
  acMat.userData.pbrName = 'metal_painted';
  acMat.userData.pbrKeepColor = true;
  // No PBR tag: a rolling shutter is ribbed sheet steel, and the metal scan's staining read
  // as rust blotches at a 0.4 m tile. The ribs are the detail that matters here.
  shutterMat.map = shutterRibMap();

  /* ---------------------------------------------------------------- plinth */
  const plinthOut = 0.30;
  const plinthMat = new THREE.MeshStandardMaterial({ color: 0xb9b8b3, roughness: 1 });
  plinthMat.userData.pbrName = 'concrete_cast';
  const plinth = add(new THREE.Mesh(
    new THREE.BoxGeometry(W + plinthOut * 2, plinthH, D + plinthOut * 2), plinthMat));
  plinth.position.set(cx, plinthH / 2, (minZ + maxZ) / 2);

  /* ------------------------------------------------------------ wall masses */
  // The front is built as a colonnade at ground level and a solid wall above; the back and
  // the two ends are plain masses. Only the front ever needs voids.
  const frontZ = maxZ;
  const backZ = minZ;
  const wallT = 0.30;

  const backWall = add(new THREE.Mesh(new THREE.BoxGeometry(W, bodyH, wallT), wallMatSide));
  backWall.position.set(cx, plinthH + bodyH / 2, backZ + wallT / 2);
  for (const sx of [minX + wallT / 2, maxX - wallT / 2]) {
    const side = add(new THREE.Mesh(new THREE.BoxGeometry(wallT, bodyH, D), wallMatSide));
    side.position.set(sx, plinthH + bodyH / 2, (minZ + maxZ) / 2);
  }
  // Solid upper mass of the front face (everything above the colonnade).
  const upperFront = add(new THREE.Mesh(
    new THREE.BoxGeometry(W, bodyH - gfH, wallT), wallMat));
  upperFront.position.set(cx, plinthH + gfH + (bodyH - gfH) / 2, frontZ - wallT / 2);
  // Ground-floor wall BEHIND the colonnade — this is the shaded bank wall the premises
  // sit behind, set back 1.5 m so the walkway reads as depth.
  const gfSetback = 1.50;
  const gfWall = add(new THREE.Mesh(
    new THREE.BoxGeometry(W, gfH, wallT), wallMat));
  gfWall.position.set(cx, plinthH + gfH / 2, frontZ - gfSetback - wallT / 2);
  // roof slab + soffit of the colonnade
  const slab = add(new THREE.Mesh(new THREE.BoxGeometry(W, 0.30, D), wallMatSide));
  slab.position.set(cx, plinthH + gfH - 0.15, (minZ + maxZ) / 2);
  const walkwaySlab = add(new THREE.Mesh(
    new THREE.BoxGeometry(W, 0.28, gfSetback + 0.35), pierMat));
  walkwaySlab.position.set(cx, plinthH + gfH - 0.14, frontZ - (gfSetback + 0.35) / 2);

  /* ----------------------------------------------------------- parapet/roof */
  // ROOF DECK. Without this the block was an open-topped box — the plan view looked straight
  // down into the void, because the only slab was the first floor.
  const roofSlab = add(new THREE.Mesh(new THREE.BoxGeometry(W, 0.24, D), wallMatSide));
  roofSlab.position.set(cx, topY - 0.12, (minZ + maxZ) / 2);
  // parapet on all four edges, capped
  const capMat = new THREE.MeshStandardMaterial({ color: 0xa9a8a3, roughness: 0.9 });
  for (const [w, d, px, pz] of [
    [W + 0.12, 0.22, cx, frontZ - 0.11],
    [W + 0.12, 0.22, cx, backZ + 0.11],
    [0.22, D, minX + 0.11, (minZ + maxZ) / 2],
    [0.22, D, maxX - 0.11, (minZ + maxZ) / 2]
  ] as Array<[number, number, number, number]>) {
    const par = add(new THREE.Mesh(new THREE.BoxGeometry(w, parapetH, d), wallMatSide));
    par.position.set(px, topY + parapetH / 2, pz);
    const cap = add(new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.07, d + 0.14), capMat));
    cap.position.set(px, topY + parapetH + 0.035, pz);
  }

  /* ------------------------------------------------- UPPER WINDOWS + BOXES */
  // Measured rhythm off the front elevation: windows sit in projecting plaster boxes whose
  // top edge acts as the chajja. 8 bays across 34 m.
  const bays = Math.max(5, Math.round(W / 4.2));
  const step = W / bays;
  const winW = 1.35;
  const winH = 1.55;
  const boxW = winW + 0.62;     // 0.31 of surround each side
  const boxH = winH + 0.62;
  const boxProj = 0.18;

  const windowUnit = (x: number, y: number) => {
    // recessed back panel (what reads as the opening)
    const back = add(new THREE.Mesh(new THREE.BoxGeometry(winW + 0.1, winH + 0.1, 0.04), darkMat));
    back.position.set(x, y, frontZ + 0.012);

    // glazing, set deep
    const gl = add(new THREE.Mesh(new THREE.BoxGeometry(winW - 0.06, winH - 0.06, 0.03), glassMat));
    gl.position.set(x, y, frontZ + 0.06);

    // timber sub-frame: outer ring + one central mullion (two panes)
    for (const [w, h, dx, dy] of [
      [winW, 0.075, 0, winH / 2 - 0.038],
      [winW, 0.075, 0, -winH / 2 + 0.038],
      [0.075, winH, -winW / 2 + 0.038, 0],
      [0.075, winH, winW / 2 - 0.038, 0],
      [0.065, winH, 0, 0]
    ] as Array<[number, number, number, number]>) {
      const m = add(new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.05), surroundMat));
      m.position.set(x + dx, y + dy, frontZ + 0.10);
    }

    // horizontal-bar grille just inside the box face
    const gr = add(new THREE.Mesh(new THREE.PlaneGeometry(winW, winH), grilleMat));
    gr.position.set(x, y, frontZ + boxProj - 0.03);

    // the projecting BOX: head, sill, two cheeks. Head is deeper = chajja.
    const head = add(new THREE.Mesh(new THREE.BoxGeometry(boxW + 0.08, 0.31, boxProj + 0.16), surroundMat));
    head.position.set(x, y + winH / 2 + 0.155, frontZ + (boxProj + 0.16) / 2);
    const sill = add(new THREE.Mesh(new THREE.BoxGeometry(boxW + 0.10, 0.34, boxProj + 0.20), surroundMat));
    sill.position.set(x, y - winH / 2 - 0.15, frontZ + (boxProj + 0.20) / 2);
    for (const sx of [-(boxW / 2 + 0.155), boxW / 2 + 0.155]) {
      const cheek = add(new THREE.Mesh(new THREE.BoxGeometry(0.31, boxH, boxProj), surroundMat));
      cheek.position.set(x + sx, y, frontZ + boxProj / 2);
    }
  };

  for (let f = 1; f < floors; f++) {
    const y = plinthH + gfH + (f - 1) * upperH + upperH * 0.55;
    for (let b = 0; b < bays; b++) {
      windowUnit(minX + b * step + step / 2, y);
    }
    // AC units under a few first-floor windows, as in the footage
    if (f === 1) {
      for (const b of [1, 4, bays - 2]) {
        if (b < 0 || b >= bays) continue;
        const x = minX + b * step + step / 2 + step * 0.36;
        const ac = add(new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.56, 0.30), acMat));
        ac.position.set(x, plinthH + gfH + 0.45, frontZ + 0.17);
        const fan = add(new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.03, 14),
          new THREE.MeshStandardMaterial({ color: 0x3c4042, roughness: 0.8 })));
        fan.rotation.x = Math.PI / 2;
        fan.position.set(x, plinthH + gfH + 0.45, frontZ + 0.33);
      }
    }
  }

  /* ------------------------------------------------ GROUND-FLOOR COLONNADE */
  // Square piers carrying the first floor, with the shopfront set 1.5 m behind them. The
  // last bay on the RIGHT is the ATM, exactly as the footage shows.
  const pierW = 0.55;
  const pierD = 0.55;
  const nPiers = bays + 1;
  for (let i = 0; i < nPiers; i++) {
    const x = minX + i * step;
    const p = add(new THREE.Mesh(new THREE.BoxGeometry(pierW, gfH - 0.28, pierD), pierMat));
    p.position.set(x === minX ? minX + pierW / 2 : x === maxX ? maxX - pierW / 2 : x,
      plinthH + (gfH - 0.28) / 2, frontZ - 0.28);
  }
  // end piers get a wider pilaster so the corner reads solid
  for (const px of [minX + 0.35, maxX - 0.35]) {
    const p = add(new THREE.Mesh(new THREE.BoxGeometry(0.70, gfH - 0.28, 0.70), pierMat));
    p.position.set(px, plinthH + (gfH - 0.28) / 2, frontZ - 0.35);
  }

  /* ------------------------------------------------------ BANK SHOPFRONT */
  // The premises occupy the middle bays; left-to-right per the footage:
  //   shutter | glass door | dark passage/gate | (ATM to the right of the entrance)
  const shopZ = frontZ - gfSetback - 0.02;
  const bayMid = (i: number) => minX + i * step + step / 2;
  const gfY = plinthH;

  // rolling shutter (left of the door)
  const shW = Math.min(2.6, step * 0.72);
  const shutter = add(new THREE.Mesh(new THREE.BoxGeometry(shW, 2.55, 0.10), shutterMat));
  shutter.position.set(bayMid(1), gfY + 1.275, shopZ + 0.06);
  // shutter guide rails + lintel box
  for (const dx of [-shW / 2 - 0.06, shW / 2 + 0.06]) {
    const r = add(new THREE.Mesh(new THREE.BoxGeometry(0.10, 2.75, 0.16), pierMat));
    r.position.set(bayMid(1) + dx, gfY + 1.375, shopZ + 0.08);
  }
  const lintel = add(new THREE.Mesh(new THREE.BoxGeometry(shW + 0.42, 0.34, 0.22), pierMat));
  lintel.position.set(bayMid(1), gfY + 2.70, shopZ + 0.09);

  // bank glass door
  const doorW = 1.90;
  const doorH = 2.45;
  const doorX = bayMid(2);
  const dBack = add(new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.30, doorH + 0.25, 0.08), darkMat));
  dBack.position.set(doorX, gfY + (doorH + 0.25) / 2, shopZ + 0.03);
  for (const side of [-1, 1]) {
    const leaf = add(new THREE.Mesh(new THREE.BoxGeometry(doorW / 2 - 0.04, doorH, 0.05), glassMat));
    leaf.position.set(doorX + side * doorW / 4, gfY + doorH / 2, shopZ + 0.09);
    const rail = add(new THREE.Mesh(new THREE.BoxGeometry(doorW / 2 - 0.04, 0.09, 0.07),
      new THREE.MeshStandardMaterial({ color: 0x8f9295, roughness: 0.4, metalness: 0.7 })));
    rail.position.set(doorX + side * doorW / 4, gfY + 1.05, shopZ + 0.11);
  }
  // doorstep + the concrete access ramp the footage shows in front of the door
  const rampMat = new THREE.MeshStandardMaterial({ color: 0xb4b3ae, roughness: 1 });
  rampMat.userData.pbrName = 'concrete_cast';
  const ramp = add(new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.16, 1.45), rampMat));
  ramp.position.set(doorX, plinthH + 0.02, frontZ - 0.55);
  ramp.rotation.x = -0.055;

  // dark recessed passage with a dark metal gate (right of the door)
  const passX = bayMid(3);
  const passBack = add(new THREE.Mesh(new THREE.BoxGeometry(step * 0.62, 2.9, 0.08), darkMat));
  passBack.position.set(passX, gfY + 1.45, shopZ + 0.02);
  const gate = add(new THREE.Mesh(new THREE.PlaneGeometry(step * 0.58, 2.8),
    new THREE.MeshStandardMaterial({ map: grilleMap(), transparent: true, alphaTest: 0.25,
      color: 0x2a2622, roughness: 0.6, metalness: 0.5, side: THREE.DoubleSide })));
  gate.position.set(passX, gfY + 1.4, shopZ + 0.10);

  // ---- 24x7 ATM vestibule in the bay to the RIGHT of the bank entrance
  {
    const atmX = bayMid(4);
    const rec = add(new THREE.Mesh(new THREE.BoxGeometry(step * 0.68, 2.75, 0.30), darkMat));
    rec.position.set(atmX, gfY + 1.38, shopZ + 0.16);
    const machine = add(new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.72, 0.62),
      new THREE.MeshStandardMaterial({ color: 0x59606a, roughness: 0.45, metalness: 0.35 })));
    machine.position.set(atmX, gfY + 0.95, shopZ + 0.42);
    const screen = add(new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.40, 0.05),
      new THREE.MeshStandardMaterial({ color: 0x1d2430, roughness: 0.25, metalness: 0.2 })));
    screen.position.set(atmX, gfY + 1.42, shopZ + 0.74);
    const head = add(new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.22, 0.06),
      new THREE.MeshStandardMaterial({ color: BLUE, roughness: 0.7 })));
    head.position.set(atmX, gfY + 1.90, shopZ + 0.74);
  }

  /* ------------------------------------------------------------- THE SIGN */
  // 5.5 x 1.1 m, bottom edge 2.5 m up, PROJECTING off the wall on a frame, spanning the two
  // bays over the shutter and the door — the single most recognisable object on the site.
  const signW = 5.5;
  const signH = 1.10;
  const signX = (bayMid(1) + bayMid(2)) / 2;
  const signY = gfY + 2.50 + signH / 2;
  const signZ = frontZ + 0.34;
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(signW, signH, 0.12),
    mats.makeSignBoardMaterial(
      'इण्डियन ओवरसीज़ बैंक',
      'Indian Overseas Bank',
      BLUE,               // bg  -- the board is NAVY BLUE with white lettering
      '#ffffff',          // fg
      '#2f5bb0'           // accent: IOB's lighter blue rule line
    )
  );
  sign.position.set(signX, signY, signZ);
  sign.castShadow = true;
  group.add(sign);
  // the frame that holds it off the wall
  for (const dx of [-signW / 2 + 0.25, signW / 2 - 0.25]) {
    const br = add(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.42),
      new THREE.MeshStandardMaterial({ color: 0x53565a, roughness: 0.5, metalness: 0.6 })));
    br.position.set(signX + dx, signY + signH / 2 - 0.14, frontZ + 0.17);
    const st = add(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.50, 0.07),
      new THREE.MeshStandardMaterial({ color: 0x53565a, roughness: 0.5, metalness: 0.6 })));
    st.position.set(signX + dx, signY + signH / 2 + 0.20, frontZ + 0.33);
  }
  // "ए टी एम / ATM" plate at the right end of the fascia, standing proud of it
  const atmPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.62, 0.08),
    mats.makeSignBoardMaterial('ए टी एम', 'ATM', BLUE, '#ffffff', '#2f5bb0'));
  atmPlate.position.set(signX + signW / 2 + 0.55, signY + 0.18, signZ);
  atmPlate.castShadow = true;
  group.add(atmPlate);

  // projecting square sign on the corner (visible in the footage past the last pier)
  const cornerSign = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.62, 0.07),
    mats.makeSignBoardMaterial('आई ओ बी', 'IOB', BLUE, '#ffffff', '#2f5bb0'));
  cornerSign.position.set(maxX - 0.55, gfY + 3.05, frontZ + 0.55);
  group.add(cornerSign);
  const csArm = add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.55),
    new THREE.MeshStandardMaterial({ color: 0x53565a, roughness: 0.5, metalness: 0.6 })));
  csArm.position.set(maxX - 0.55, gfY + 3.30, frontZ + 0.28);

  /* ------------------------------------------------------------ forecourt */
  // The bank's own apron: interlocking pavers, with a low kerb along the front.
  // 12 m deep, matching the 8-15 m paver court the survey measured off the footage, with
  // the interlocking block pattern rather than a flat slab.
  const apronMat = new THREE.MeshStandardMaterial({ color: 0xb9b8b1, roughness: 1 });
  apronMat.userData.pbrName = 'paver_block';
  apronMat.userData.pbrKeepColor = true;
  const apron = add(new THREE.Mesh(
    new THREE.BoxGeometry(W + 8.0, 0.06, 12.0), apronMat));
  apron.position.set(cx, 0.03, frontZ + 6.0);

  return { group, label: 'Indian Overseas Bank (IOB) + 24x7 ATM — ground floor of a 4-storey block' };
}
