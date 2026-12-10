import * as THREE from 'three';

import { finishGeometry, validatePositiveInteger } from '../../organ-geometry.js';

const clamp01 = (value) => Math.max(0, Math.min(1, value));
const smooth = THREE.MathUtils.smoothstep;

function hash2(x, y, salt = 0) {
  const value = Math.sin(x * 127.1 + y * 311.7 + salt * 74.7) * 43758.5453;
  return value - Math.floor(value);
}

function finishTexture(data, width, height, name) {
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  texture.name = name;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Procedural leaf plate: a lance-shaped blade, widest about two fifths of the
 * way up and pointed at both ends, with a finely toothed margin, a pale
 * midrib and fine side veins. Neutral so instance colour sets the hue; a
 * slightly glossy look comes from the contrast of the veins. v = 0 is the base.
 */
export function createCardinalLeafTexture({ width = 64, height = 256 } = {}) {
  validatePositiveInteger(width, 'width');
  validatePositiveInteger(height, 'height');
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    const v = (y + 0.5) / height;
    const blade = v < 0.03 || v > 0.985 ? 0 : Math.pow(Math.sin(Math.PI * Math.pow(v, 0.78)), 0.8) * 0.94;
    // Fine teeth: a small ramp along the margin.
    const tooth = 1 - 0.05 * ((v * 44) % 1) * Math.sin(Math.PI * v);
    const halfWidth = blade * tooth;
    for (let x = 0; x < width; x += 1) {
      const u = (x + 0.5) / width;
      const across = Math.abs(u - 0.5) * 2;
      const aa = 1.5 / width;
      const alpha = halfWidth <= 0 ? 0 : 1 - smooth(across, halfWidth - aa, halfWidth + aa);
      const midrib = (1 - smooth(across, 0.03, 0.08)) * (v > 0.01 ? 1 : 0);
      const veinPhase = (v * 14 - across * 1.1 + 6) % 1;
      const vein = across > 0.08 ? (1 - smooth(Math.abs(veinPhase - 0.5), 0.03, 0.09)) * (1 - across) * 0.5 : 0;
      const marginShade = 1 - 0.1 * smooth(across / Math.max(0.001, halfWidth), 0.6, 1);
      const grain = 0.96 + 0.04 * hash2(x, y, 29);
      let shade = 0.84 * marginShade * grain;
      shade = Math.max(shade, 0.84 + vein * 0.14, midrib * 0.98);
      const index = (y * width + x) * 4;
      const value = Math.round(clamp01(shade) * 255);
      data[index] = value;
      data[index + 1] = value;
      data[index + 2] = value;
      data[index + 3] = Math.round(clamp01(alpha) * 255);
    }
  }
  return finishTexture(data, width, height, 'Cardinalis_Leaf');
}

const PLATE_CELLS = 5;
const CELL_LIP = 0;
const CELL_UPPER = 1;
const CELL_CALYX = 2;
const CELL_BRACT = 3;
const CELL_RIBS = 4;
/** A solid mid-grey spot in the corner of the last cell, for tubes and other plain surfaces. */
const SOLID_UV = [(CELL_RIBS + 0.04) / PLATE_CELLS, 0.5];

/** Pointed lobe: 1 inside, 0 outside, at (u, v) for a lobe centred on `uc`, from `v0` to the tip at 1. */
function lobeAlpha(u, v, uc, v0, halfWidth, aa) {
  if (v < v0 || v > 1) return 0;
  const t = (v - v0) / (1 - v0);
  // A neck, swelling to the widest part about two fifths out, then a pointed tip.
  const half = halfWidth * Math.pow(1 - t, 0.6) * (0.55 + 0.9 * t);
  if (half <= 0.001) return 0;
  return 1 - smooth(Math.abs(u - uc), Math.max(0.001, half - aa), half + aa);
}

/**
 * Procedural plate for a cardinal flower, five square cells side by side, all
 * neutral grey so vertex and instance colour set the red, green and brown:
 *
 * 0. the lower lip: three pointed lobes fanned from the throat;
 * 1. the upper lip: two small narrow lobes;
 * 2. the calyx: a star of five narrow teeth;
 * 3. a slender leaflike bract;
 * 4. the capsule's ribs (from 0.15 across) and a solid patch in the corner.
 */
export function createCardinalFlowerTexture({ size = 192 } = {}) {
  validatePositiveInteger(size, 'size');
  const width = size * PLATE_CELLS;
  const data = new Uint8Array(width * size * 4);
  const aa = 2.6 / size;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const cell = Math.floor(x / size);
      const u = ((x - cell * size) + 0.5) / size;
      const v = (y + 0.5) / size;
      let alpha = 0;
      let shade = 0.9;
      if (cell === CELL_LIP) {
        // Throat, then three lobes: the middle one straight, the others spread.
        const throat = v < 0.42 ? 1 - smooth(Math.abs(u - 0.5), 0.3 - (0.42 - v) * 0.1, 0.34 - (0.42 - v) * 0.1 + aa) : 0;
        const mid = lobeAlpha(u, v, 0.5, 0.3, 0.17, aa);
        const left = lobeAlpha(u, v, 0.16 + 0.04 * (1 - v), 0.3, 0.14, aa);
        const right = lobeAlpha(u, v, 0.84 - 0.04 * (1 - v), 0.3, 0.14, aa);
        alpha = Math.max(throat, mid, left, right);
        const vein = 1 - smooth(Math.abs(((u - 0.5) * 6 + 0.5) % 1 - 0.5), 0.0, 0.12);
        // Same grey as the tube's solid patch, so lobes and tube are one red once lit.
        shade = 0.8 - 0.06 * vein * smooth(v, 0.3, 0.9) + 0.025 * hash2(x, y, 3);
      } else if (cell === CELL_UPPER) {
        alpha = Math.max(lobeAlpha(u, v, 0.27, 0.1, 0.17, aa), lobeAlpha(u, v, 0.73, 0.1, 0.17, aa));
        shade = 0.8 + 0.025 * hash2(x, y, 5);
      } else if (cell === CELL_CALYX) {
        const px = (u - 0.5) * 2;
        const py = (v - 0.5) * 2;
        const r = Math.hypot(px, py);
        const theta = Math.atan2(py, px);
        let tooth = 0;
        for (let k = 0; k < 5; k += 1) {
          const a = (k / 5) * Math.PI * 2 + Math.PI / 2;
          const d = Math.abs(Math.atan2(Math.sin(theta - a), Math.cos(theta - a)));
          const half = 0.2 * Math.max(0, 1 - r / 0.95) + 0.015;
          tooth = Math.max(tooth, r < 0.95 ? 1 - smooth(d * r, half - 0.02, half) : 0);
        }
        alpha = Math.max(tooth, r < 0.2 ? 1 : 0);
        shade = 0.82 + 0.06 * hash2(x, y, 7);
      } else if (cell === CELL_BRACT) {
        const blade = v < 0.02 || v > 0.99 ? 0 : Math.pow(Math.sin(Math.PI * Math.pow(v, 0.7)), 0.8) * 0.9;
        alpha = blade <= 0 ? 0 : 1 - smooth(Math.abs(u - 0.5) * 2, blade - aa * 2, blade + aa * 2);
        shade = Math.abs(u - 0.5) < 0.03 ? 0.98 : 0.86;
      } else {
        alpha = 1;
        if (u < 0.1) {
          shade = 0.8;
        } else {
          // Ribs: dark lines at the facet edges, a lighter wall between.
          const f = (u - 0.1) / 0.9;
          const rib = 1 - smooth(Math.min(f, 1 - f), 0.0, 0.16);
          shade = 0.9 - 0.45 * rib + 0.04 * hash2(Math.floor(x / 2), Math.floor(y / 2), 9);
        }
      }
      const index = (y * width + x) * 4;
      const value = Math.round(clamp01(shade) * 255);
      data[index] = value;
      data[index + 1] = value;
      data[index + 2] = value;
      data[index + 3] = Math.round(clamp01(alpha) * 255);
    }
  }
  return finishTexture(data, width, size, 'Cardinalis_FlowerPlate');
}

const cellU = (cell, local) => (cell + local) / PLATE_CELLS;

// Vertex colours; the instance tint multiplies them.
const TUBE_BASE = new THREE.Color(0xa01428);
const TUBE_MOUTH = new THREE.Color(0xcc1226);
const LIP_COLOUR = new THREE.Color(0xc8101f);
const UPPER_COLOUR = new THREE.Color(0xb8101e);
const STAMEN_RED = new THREE.Color(0xc4122a);
const ANTHER_GREY = new THREE.Color(0xf2f0e8);
const CALYX_COLOUR = new THREE.Color(0x6f8a45);
const BRACT_COLOUR = new THREE.Color(0x7d9a4c);
const CAPSULE_COLOUR = new THREE.Color(0x7a5230);
const CAPSULE_TOP = new THREE.Color(0x5e3e24);
// The closed bud the flower folds into: pale green at the base, red-pink tip.
const BUD_BASE = new THREE.Color(0x86a65a);
const BUD_TIP = new THREE.Color(0xb05058);

/** Unit frame, metres: +Y along the flower, +Z toward the stem's tip side (upper lip and stamen arch). */
export const FLOWER_FRAME = Object.freeze({
  calyxY: 0.01,
  tubeMouthY: 0.031,
  lipTipY: 0.0481,
  /** Corolla length from the calyx plane to the lower lobe tips: 1.5 in. */
  openLengthM: 0.0481 - 0.01,
});

/**
 * One cardinal flower in one draw, authored in metres with local +Y along the
 * flower and +Z toward the side the upper lip and stamens turn to. The same
 * geometry carries the flower, its capsule and its bud; the renderer shows one
 * by weights packed into the instance colour (the bergamot head's scheme, and
 * the same attribute names, `magnusRay` and `magnusHead`, which are the shared
 * contract for the morph):
 *
 * - corolla (ray weight 1): a slender five-sided tube, nearly parallel-sided with a soft flare at the mouth,, a lower lip card of
 *   three pointed lobes spread forward and down, an upper lip card of two small
 *   lobes pointing up and back, and an arched stamen tube over the lower lip
 *   whose tip is grey-white;
 * - calyx star of five teeth and one slender leaflike bract (weight 0, always
 *   shown, so a bud instance reads as a small bracted bud and four of them make
 *   the green bud ball at a spike tip);
 * - ribbed capsule (head weight 1), shown only on a spent flower.
 *
 * A rung is `{ tubeSegments, tubeSides, stamenSegments, upper, calyx, bract, capsuleSides }`.
 * Triangles: 20 + 18 + 2 + 2 + 2 + 2 + 10 = 56 at rung 0 (a five-sided tube with smooth radial normals).
 */
export function createCardinalFlowerGeometry({
  tubeSegments = 2,
  tubeSides = 5,
  stamenSegments = 2,
  upper = true,
  calyx = true,
  bract = true,
  capsuleSides = 5,
} = {}) {
  if (![1, 2].includes(tubeSegments)) throw new RangeError('tubeSegments must be 1 or 2.');
  if (!Number.isInteger(tubeSides) || tubeSides < 3 || tubeSides > 8) throw new RangeError('tubeSides must be an integer from 3 to 8.');
  if (![0, 1, 2].includes(stamenSegments)) throw new RangeError('stamenSegments must be 0, 1 or 2.');
  if (!Number.isInteger(capsuleSides) || capsuleSides < 3 || capsuleSides > 8) {
    throw new RangeError('capsuleSides must be an integer from 3 to 8.');
  }
  const buffers = {
    positions: [],
    colors: [],
    normals: [],
    uvs: [],
    indices: [],
    rayWeights: [],
    headWeights: [],
    budPositions: [],
    budColors: [],
    tipMasks: [],
  };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const push = (point, colour, normal, uv, ray, head, budPoint, budColour, tip = 0) => {
    buffers.tipMasks.push(tip);
    buffers.positions.push(point.x, point.y, point.z);
    buffers.colors.push(colour.r, colour.g, colour.b);
    buffers.normals.push(normal.x, normal.y, normal.z);
    buffers.uvs.push(uv[0], uv[1]);
    buffers.rayWeights.push(ray);
    buffers.headWeights.push(head);
    const b = budPoint ?? point;
    buffers.budPositions.push(b.x, b.y, b.z);
    const bc = budColour ?? colour;
    buffers.budColors.push(bc.r, bc.g, bc.b);
    return buffers.positions.length / 3 - 1;
  };
  let corollaMaxY = -Infinity;
  const noteCorolla = (p) => {
    corollaMaxY = Math.max(corollaMaxY, p.y);
  };

  /**
   * A tube along `path` ([{ p, r, colour, bud, budColour }]) with `sides` sides,
   * rings perpendicular to the path. Open ended. Returns nothing.
   */
  const tube = (path, sides, ray, uv) => {
    const rings = path.map((node, i) => {
      const a = path[Math.max(0, i - 1)].p;
      const b = path[Math.min(path.length - 1, i + 1)].p;
      const t = b.clone().sub(a).normalize();
      const ref = Math.abs(t.x) < 0.9 ? V(1, 0, 0) : V(0, 0, 1);
      const e1 = t.clone().cross(ref).normalize();
      const e2 = t.clone().cross(e1).normalize();
      return Array.from({ length: sides }, (_, k) => {
        const ang = (k / sides) * Math.PI * 2;
        const dir = e1.clone().multiplyScalar(Math.cos(ang)).addScaledVector(e2, Math.sin(ang));
        const point = node.p.clone().addScaledVector(dir, node.r);
        const budPoint = node.bud ? node.bud.clone().addScaledVector(dir, node.budR ?? node.r * 0.8) : null;
        if (ray) noteCorolla(point);
        return push(point, node.colour, dir, uv, ray, 0, budPoint, node.budColour, node.tip ?? 0);
      });
    });
    for (let s = 0; s < rings.length - 1; s += 1) {
      for (let k = 0; k < sides; k += 1) {
        const k2 = (k + 1) % sides;
        buffers.indices.push(rings[s][k], rings[s][k2], rings[s + 1][k], rings[s][k2], rings[s + 1][k2], rings[s + 1][k]);
      }
    }
  };

  /** A flat card from four corners (bl, br, tr, tl) with a cell and a normal. */
  const card = (bl, br, tr, tl, cell, colour, ray, normalHint, budCentre = null, budColour = null, budSpread = 0.2) => {
    const normal = br.clone().sub(bl).cross(tl.clone().sub(bl)).normalize();
    if (normalHint && normal.dot(normalHint) < 0) normal.negate();
    const corner = (p, u, v) => {
      if (ray) noteCorolla(p);
      const budPoint = budCentre ? budCentre.clone().lerp(p, budSpread * 0) : null;
      return push(p, colour, normal, [cellU(cell, u), v], ray, 0, budPoint, budColour);
    };
    const a = corner(bl, 0.02, 0.02);
    const b = corner(br, 0.98, 0.02);
    const c = corner(tr, 0.98, 0.98);
    const d = corner(tl, 0.02, 0.98);
    buffers.indices.push(a, b, c, a, c, d);
  };

  /** A strip of quads from rows of [left, right, v] (base to tip), all in one plate cell. */
  const strip = (rows, cell, colour, ray, normalHint, budColour) => {
    const normal = rows[0][1].clone().sub(rows[0][0]).cross(rows[rows.length - 1][0].clone().sub(rows[0][0])).normalize();
    if (normalHint && normal.dot(normalHint) < 0) normal.negate();
    const ids = rows.map(([l, rr, v]) => {
      noteCorolla(l);
      noteCorolla(rr);
      return [
        push(l, colour, normal, [cellU(cell, 0.02), v], ray, 0, budCentre, budColour),
        push(rr, colour, normal, [cellU(cell, 0.98), v], ray, 0, budCentre, budColour),
      ];
    });
    for (let i = 0; i < ids.length - 1; i += 1) {
      const [a, b] = ids[i];
      const [c, d] = ids[i + 1];
      buffers.indices.push(a, b, d, a, d, c);
    }
  };

  const { calyxY, tubeMouthY, lipTipY } = FLOWER_FRAME;
  const budCentre = V(0, 0.0185, 0);
  const budRed = BUD_TIP;

  // Corolla tube: narrow at the base, widest at the mouth. Folds into the bud ovoid.
  // A slender tube, narrow for most of its length (radius 1.4 to 2.5 mm over the first 0.016 m,
  // 3.6 mm at the mouth), whose soft flare meets the lobes only at the mouth.
  const tubeNodes =
    tubeSegments === 2
      ? [
          { p: V(0, 0, 0), r: 0.0014, colour: TUBE_BASE, bud: V(0, 0, 0), budR: 0.0014, budColour: BUD_BASE },
          { p: V(0, 0.016, 0), r: 0.0025, colour: TUBE_BASE.clone().lerp(TUBE_MOUTH, 0.55), bud: V(0, 0.0105, 0), budR: 0.0032, budColour: BUD_BASE.clone().lerp(BUD_TIP, 0.5) },
          { p: V(0, tubeMouthY, 0), r: 0.0036, colour: TUBE_MOUTH, bud: V(0, 0.0195, 0), budR: 0.0014, budColour: budRed },
        ]
      : [
          { p: V(0, 0, 0), r: 0.0014, colour: TUBE_BASE, bud: V(0, 0, 0), budR: 0.0014, budColour: BUD_BASE },
          { p: V(0, tubeMouthY, 0), r: 0.003, colour: TUBE_MOUTH, bud: V(0, 0.0195, 0), budR: 0.0014, budColour: budRed },
        ];
  tube(tubeNodes, tubeSides, 1, SOLID_UV);

  // Lower lip: three pointed lobes spread forward and drooping. At the fine rung it bows
  // out and then droops (two strips) instead of lying as one flat card.
  const lipBase = [V(-0.0035, tubeMouthY - 0.001, -0.0005), V(0.0035, tubeMouthY - 0.001, -0.0005)];
  const lipTip = [V(-0.0145, lipTipY, -0.0125), V(0.0145, lipTipY, -0.0125)];
  if (tubeSegments === 2) {
    strip(
      [
        [lipBase[0], lipBase[1], 0.02],
        [V(-0.0105, 0.0392, -0.0042), V(0.0105, 0.0392, -0.0042), 0.5],
        [lipTip[0], lipTip[1], 0.98],
      ],
      CELL_LIP,
      LIP_COLOUR,
      1,
      V(0, 0.4, 0.9),
      budRed,
    );
  } else {
    card(lipBase[0], lipBase[1], lipTip[1], lipTip[0], CELL_LIP, LIP_COLOUR, 1, V(0, 0.4, 0.9), budCentre, budRed);
  }
  // Upper lip: two small narrow lobes pointing up and back.
  if (upper) {
    card(
      V(-0.002, tubeMouthY - 0.001, 0.0012),
      V(0.002, tubeMouthY - 0.001, 0.0012),
      V(0.0062, tubeMouthY - 0.0015, 0.0145),
      V(-0.0062, tubeMouthY - 0.0015, 0.0145),
      CELL_UPPER,
      UPPER_COLOUR,
      1,
      V(0, 0.2, 0.9),
      budCentre,
      budRed,
    );
  }
  // Stamen tube: over the lower lip, arching up, grey-white at the tip.
  if (stamenSegments > 0) {
    // The anther tip stands 0.3 to 0.5 flower lengths above the upper lip, fatter than the
    // filament and flagged in `cardinalTip` so the shader keeps it from the red glow.
    const tipColour = ANTHER_GREY;
    // One smooth arc: it leaves the mouth almost straight up and leans over the lip
    // gradually (z grows as t^2.2), so there is no elbow.
    const archAt = (t) => V(0, 0.029 + 0.0335 * t, 0.0032 + 0.0243 * Math.pow(t, 2.2));
    const arch =
      stamenSegments === 2
        ? [
            { p: archAt(0), r: 0.0014, colour: STAMEN_RED, bud: budCentre, budR: 0.0004, budColour: budRed },
            { p: archAt(1 / 3), r: 0.0012, colour: STAMEN_RED, bud: budCentre, budR: 0.0004, budColour: budRed },
            { p: archAt(2 / 3), r: 0.0013, colour: STAMEN_RED, bud: budCentre, budR: 0.0004, budColour: budRed },
            { p: archAt(1), r: 0.0021, colour: tipColour, tip: 1, bud: budCentre, budR: 0.0004, budColour: budRed },
          ]
        : [
            { p: archAt(0), r: 0.0014, colour: STAMEN_RED, bud: budCentre, budR: 0.0004, budColour: budRed },
            { p: V(0, 0.0605, 0.0255), r: 0.002, colour: tipColour, tip: 1, bud: budCentre, budR: 0.0004, budColour: budRed },
          ];
    tube(arch, 3, 1, SOLID_UV);
  }

  // Calyx: five teeth in a star round the base of the corolla; stays on a bud and a capsule.
  if (calyx) {
    const half = 0.0055;
    card(
      V(-half, calyxY, -half),
      V(half, calyxY, -half),
      V(half, calyxY, half),
      V(-half, calyxY, half),
      CELL_CALYX,
      CALYX_COLOUR,
      0,
      V(0, 1, 0),
    );
  }
  // One slender leaflike bract under the flower, up along the stem.
  if (bract) {
    card(
      V(-0.0013, 0.002, 0.0006),
      V(0.0013, 0.002, 0.0006),
      V(0.0005, 0.0125, 0.0165),
      V(-0.0005, 0.0125, 0.0165),
      CELL_BRACT,
      BRACT_COLOUR,
      0,
      V(0, -0.7, 0.7),
    );
  }

  // Ribbed capsule: a spindle round the axis, a facet of the ribs texture on each side.
  {
    const bottom = V(0, 0.0045, 0);
    const widest = 0.0125;
    const top = V(0, 0.0215, 0);
    const radius = 0.0048;
    const n = capsuleSides;
    for (let k = 0; k < n; k += 1) {
      const a0 = (k / n) * Math.PI * 2;
      const a1 = ((k + 1) / n) * Math.PI * 2;
      const p0 = V(Math.cos(a0) * radius, widest, Math.sin(a0) * radius);
      const p1 = V(Math.cos(a1) * radius, widest, Math.sin(a1) * radius);
      const amid = (a0 + a1) / 2;
      const nrm = V(Math.cos(amid), 0.15, Math.sin(amid)).normalize();
      const uL = cellU(CELL_RIBS, 0.1);
      const uR = cellU(CELL_RIBS, 1);
      const uM = cellU(CELL_RIBS, 0.55);
      const lower = push(bottom, CAPSULE_COLOUR, nrm, [uM, 0.05], 0, 1);
      const upperApex = push(top, CAPSULE_TOP, nrm, [uM, 0.95], 0, 1);
      const l = push(p0, CAPSULE_COLOUR, nrm, [uL, 0.5], 0, 1);
      const r = push(p1, CAPSULE_COLOUR, nrm, [uR, 0.5], 0, 1);
      buffers.indices.push(lower, r, l, upperApex, l, r);
    }
  }

  const geometry = finishGeometry({
    positions: buffers.positions,
    colors: buffers.colors,
    indices: buffers.indices,
    normals: buffers.normals,
    uvs: buffers.uvs,
    userData: {
      organ: 'cardinalis-flower',
      tubeSegments,
      tubeSides,
      stamenSegments,
      upper,
      calyx,
      bract,
      capsuleSides,
      // The drawn open flower from the calyx to the lower lobe tips, in metres at unit scale.
      openFlowerLengthM: FLOWER_FRAME.openLengthM,
      corollaTipY: corollaMaxY,
    },
  });
  geometry.setAttribute('magnusRay', new THREE.Float32BufferAttribute(buffers.rayWeights, 1));
  geometry.setAttribute('magnusHead', new THREE.Float32BufferAttribute(buffers.headWeights, 1));
  geometry.setAttribute('magnusBudPos', new THREE.Float32BufferAttribute(buffers.budPositions, 3));
  geometry.setAttribute('cardinalTip', new THREE.Float32BufferAttribute(buffers.tipMasks, 1));
  geometry.setAttribute('magnusBudColor', new THREE.Float32BufferAttribute(buffers.budColors, 3));
  return geometry;
}

/** The rungs of the flower: the first is band 0, then bands 1 and 2. */
export const FLOWER_LADDER = Object.freeze([
  Object.freeze({ tubeSegments: 2, tubeSides: 5, stamenSegments: 2, upper: true, calyx: true, bract: true, capsuleSides: 4 }),
  Object.freeze({ tubeSegments: 1, tubeSides: 3, stamenSegments: 1, upper: false, calyx: false, bract: true, capsuleSides: 3 }),
  Object.freeze({ tubeSegments: 1, tubeSides: 3, stamenSegments: 0, upper: false, calyx: false, bract: false, capsuleSides: 3 }),
]);
