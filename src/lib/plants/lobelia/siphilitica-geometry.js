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
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Procedural leaf plate: a lance-to-oblong blade, widest about two fifths of
 * the way up and pointed at both ends (a little blunter than cardinal flower's),
 * with a finely toothed margin, a pale midrib and fine side veins. Neutral so
 * instance colour sets the hue. v = 0 is the base.
 */
export function createSiphiliticaLeafTexture({ width = 192, height = 512 } = {}) {
  validatePositiveInteger(width, 'width');
  validatePositiveInteger(height, 'height');
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    const v = (y + 0.5) / height;
    const blade = v < 0.03 || v > 0.985 ? 0 : Math.pow(Math.sin(Math.PI * Math.pow(v, 0.85)), 0.62) * 0.96;
    // Teeth: a small ramp along the margin.
    const tooth = 1 - 0.05 * ((v * 30) % 1) * Math.sin(Math.PI * v);
    const halfWidth = blade * tooth;
    for (let x = 0; x < width; x += 1) {
      const u = (x + 0.5) / width;
      const across = Math.abs(u - 0.5) * 2;
      const aa = 1.6 / width;
      const alpha = halfWidth <= 0 ? 0 : 1 - smooth(across, halfWidth - aa, halfWidth + aa);
      const midrib = (1 - smooth(across, 0.025, 0.06)) * (v > 0.01 ? 1 : 0);
      const veinPhase = (v * 11 - across * 1.4 + 6) % 1;
      const vein = across > 0.08 ? (1 - smooth(Math.abs(veinPhase - 0.5), 0.025, 0.08)) * (1 - across) * 0.55 : 0;
      const marginShade = 1 - 0.08 * smooth(across / Math.max(0.001, halfWidth), 0.6, 1);
      const grain = 0.96 + 0.04 * hash2(x, y, 29);
      let shade = 0.82 * marginShade * grain;
      shade = Math.max(shade, 0.82 + vein * 0.16, midrib * 0.98);
      const index = (y * width + x) * 4;
      const value = Math.round(clamp01(shade) * 255);
      data[index] = value;
      data[index + 1] = value;
      data[index + 2] = value;
      data[index + 3] = Math.round(clamp01(alpha) * 255);
    }
  }
  return finishTexture(data, width, height, 'Siphilitica_Leaf');
}

const PLATE_CELLS = 6;
const CELL_LIP = 0;
const CELL_UPPER = 1;
const CELL_CALYX = 2;
const CELL_BRACT = 3;
const CELL_RIBS = 4;
const CELL_TUBE = 5;
/** Where the tube cell's stripes start; to the left of it is a solid near-white patch for the anther tube. */
const TUBE_STRIPES_FROM = 0.1;
const SOLID_WHITE_UV = [(CELL_TUBE + 0.04) / PLATE_CELLS, 0.5];

/**
 * The corolla's base colour in the plate (sRGB), one colour for the tube, the
 * lower lip and the upper lip so every part of the flower has the same base
 * brightness. The renderer's vertex colour on the corolla is neutral white.
 * Eyeballed lit colour of the research is #6a62c8; the sun is warm and the sky
 * blue, so the plate keeps the blue a little ahead of it. Lightened from 82, 76, 168
 * on 24 Dec 2026 after the owner found the planner render darker than her photo.
 */
export const COROLLA_BASE_RGB = Object.freeze([95, 88, 186]);
/** White stripes and patches, about #f0f0fa. */
export const COROLLA_WHITE_RGB = Object.freeze([240, 240, 250]);

/** Pointed lobe: 1 inside, 0 outside, at (u, v) for a lobe centred on `uc`, from `v0` to the tip at 1. */
function lobeAlpha(u, v, uc, v0, halfWidth, aa, bluntness = 0.6) {
  if (v < v0 || v > 1) return 0;
  const t = (v - v0) / (1 - v0);
  // A neck, swelling to the widest part about two fifths out, then a pointed tip.
  const half = halfWidth * Math.pow(1 - t, bluntness) * (0.55 + 0.9 * t);
  if (half <= 0.001) return 0;
  return 1 - smooth(Math.abs(u - uc), Math.max(0.001, half - aa), half + aa);
}

/** 0 outside, 1 inside an ellipse centred on (uc, vc). */
function ellipse(u, v, uc, vc, ru, rv, aa) {
  const d = Math.hypot((u - uc) / ru, (v - vc) / rv);
  return 1 - smooth(d, 1 - aa / Math.min(ru, rv), 1 + aa / Math.min(ru, rv));
}

/**
 * Procedural plate for a great blue lobelia, six square cells side by side.
 * The corolla cells are painted in colour (blue-violet with white stripes and
 * patches) at one base brightness; the green and brown cells are neutral grey
 * so vertex and instance colour set them:
 *
 * 0. the lower lip: three oblong-pointed lobes fanned from the throat, two
 *    small white patches on the central lobe and faint white veins;
 * 1. the upper lip: two slender lobes;
 * 2. the calyx: five long narrow teeth with a small ear-like auricle between
 *    each pair, painted for the cone the geometry makes;
 * 3. a broad lance-shaped leaf-like bract with a pale midrib;
 * 4. the capsule's ribs (from 0.1 across) and a solid patch in the corner;
 * 5. the tube: blue with thin white stripes (from 0.1 across) and a solid
 *    near-white patch in the corner for the anther tube.
 *
 * Every cell is 192 px or more square with anti-aliased edges, and the colour
 * is the same inside and outside the alpha edge so a mipmapped edge never
 * fringes dark or grey.
 */
export function createSiphiliticaFlowerTexture({ size = 192 } = {}) {
  validatePositiveInteger(size, 'size');
  const width = size * PLATE_CELLS;
  const data = new Uint8Array(width * size * 4);
  const aa = 2.6 / size;
  const blue = COROLLA_BASE_RGB;
  const white = COROLLA_WHITE_RGB;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const cell = Math.floor(x / size);
      const u = ((x - cell * size) + 0.5) / size;
      const v = (y + 0.5) / size;
      let alpha = 0;
      let r = 230;
      let g = 230;
      let b = 230;
      if (cell === CELL_LIP) {
        // Throat, then three lobes: the middle one straight, the others spread.
        const throat = v < 0.42 ? 1 - smooth(Math.abs(u - 0.5), 0.3 - (0.42 - v) * 0.1, 0.34 - (0.42 - v) * 0.1 + aa) : 0;
        const mid = lobeAlpha(u, v, 0.5, 0.3, 0.19, aa, 0.5);
        const left = lobeAlpha(u, v, 0.17 + 0.04 * (1 - v), 0.3, 0.15, aa, 0.5);
        const right = lobeAlpha(u, v, 0.83 - 0.04 * (1 - v), 0.3, 0.15, aa, 0.5);
        alpha = Math.max(throat, mid, left, right);
        // Two small white patches near the throat on the central lobe.
        const patch = Math.max(
          ellipse(u, v, 0.43, 0.42, 0.095, 0.12, aa * 2),
          ellipse(u, v, 0.57, 0.42, 0.095, 0.12, aa * 2),
          // The white runs on down the central lobe as a narrower blaze.
          ellipse(u, v, 0.5, 0.56, 0.085, 0.22, aa * 2) * 0.85,
        );
        // Faint white veins running out along the lobes.
        const veinU = Math.abs(((u - 0.5) * 5 + 0.5) % 1 - 0.5);
        const vein = (1 - smooth(veinU, 0.0, 0.07)) * smooth(v, 0.3, 0.55) * (1 - smooth(v, 0.8, 1)) * 0.3;
        const k = clamp01(Math.max(patch, vein));
        r = blue[0] + (white[0] - blue[0]) * k;
        g = blue[1] + (white[1] - blue[1]) * k;
        b = blue[2] + (white[2] - blue[2]) * k;
      } else if (cell === CELL_UPPER) {
        alpha = Math.max(lobeAlpha(u, v, 0.27, 0.1, 0.15, aa, 0.55), lobeAlpha(u, v, 0.73, 0.1, 0.15, aa, 0.55));
        [r, g, b] = blue;
      } else if (cell === CELL_CALYX) {
        const px = (u - 0.5) * 2;
        const py = (v - 0.5) * 2;
        const rad = Math.hypot(px, py);
        const theta = Math.atan2(py, px);
        let tooth = 0;
        let ear = 0;
        for (let k = 0; k < 5; k += 1) {
          const a = (k / 5) * Math.PI * 2 + Math.PI / 2;
          const d = Math.abs(Math.atan2(Math.sin(theta - a), Math.cos(theta - a)));
          const half = 0.15 * Math.max(0, 1 - rad / 0.97) + 0.012;
          tooth = Math.max(tooth, rad < 0.97 ? 1 - smooth(d * rad, half - 0.02, half) : 0);
          // The ear-like auricle: a rounded lobe half way between two teeth, reaching out to 0.58.
          const mid = a + Math.PI / 5;
          const dm = Math.abs(Math.atan2(Math.sin(theta - mid), Math.cos(theta - mid)));
          ear = Math.max(ear, rad < 0.58 ? 1 - smooth(dm * rad, 0.1 * (1 - rad / 0.58) + 0.02, 0.1 * (1 - rad / 0.58) + 0.045) : 0);
        }
        alpha = Math.max(tooth, ear, rad < 0.22 ? 1 : 0);
        const shade = 0.96 - 0.05 * hash2(x, y, 7);
        r = g = b = shade * 255;
      } else if (cell === CELL_BRACT) {
        const blade = v < 0.02 || v > 0.99 ? 0 : Math.pow(Math.sin(Math.PI * Math.pow(v, 0.7)), 0.7) * 0.92;
        alpha = blade <= 0 ? 0 : 1 - smooth(Math.abs(u - 0.5) * 2, blade - aa * 2, blade + aa * 2);
        const shade = Math.abs(u - 0.5) < 0.025 ? 1 : 0.94;
        r = g = b = shade * 255;
      } else if (cell === CELL_RIBS) {
        alpha = 1;
        let shade;
        if (u < 0.1) {
          shade = 0.9;
        } else {
          // Ribs: darker lines at the facet edges, a lighter wall between.
          const f = (u - 0.1) / 0.9;
          const rib = 1 - smooth(Math.min(f, 1 - f), 0.0, 0.14);
          shade = 0.95 - 0.28 * rib + 0.03 * hash2(Math.floor(x / 2), Math.floor(y / 2), 9);
        }
        r = g = b = shade * 255;
      } else {
        // The tube, and a solid near-white patch for the anther tube.
        alpha = 1;
        if (u < TUBE_STRIPES_FROM) {
          [r, g, b] = white;
        } else {
          const f = (u - TUBE_STRIPES_FROM) / (1 - TUBE_STRIPES_FROM);
          // Stripes at the tube's edges, which sit at multiples of a sixth for a tube of six sides or of three.
          const sides = 6;
          const along = Math.abs(((f * sides) % 1 + 1) % 1);
          const d = Math.min(along, 1 - along);
          const stripe = (1 - smooth(d, 0.03, 0.09)) * smooth(v, 0.1, 0.3);
          r = blue[0] + (white[0] - blue[0]) * stripe * 0.32;
          g = blue[1] + (white[1] - blue[1]) * stripe * 0.32;
          b = blue[2] + (white[2] - blue[2]) * stripe * 0.32;
        }
      }
      const index = (y * width + x) * 4;
      data[index] = Math.round(clamp01(r / 255) * 255);
      data[index + 1] = Math.round(clamp01(g / 255) * 255);
      data[index + 2] = Math.round(clamp01(b / 255) * 255);
      data[index + 3] = Math.round(clamp01(alpha) * 255);
    }
  }
  return finishTexture(data, width, size, 'Siphilitica_FlowerPlate');
}

const cellU = (cell, local) => (cell + local) / PLATE_CELLS;

// Vertex colours; the instance tint multiplies them where the shader lets it.
// The corolla is neutral white because its hue is painted in the plate.
const CAROLLA_VERTEX = new THREE.Color(1, 1, 1);
// A near-white anther tube (about #e6e6ef), kept off every tint by the shader.
const ANTHER_PALE = new THREE.Color(0xe9e9f2);
const CALYX_COLOUR = new THREE.Color(0x6f9a4c);
const BRACT_COLOUR = new THREE.Color(0x6a9b45);
// The capsule is one mid colour and the instance tint takes it green (#7f9f55) or tan (#b8a07c);
// a tint cannot take a channel past 2, so the base sits between the two.
const CAPSULE_COLOUR = new THREE.Color(0.38, 0.4, 0.17);
const CAPSULE_TOP = new THREE.Color(0.34, 0.36, 0.15);
// The closed bud the flower folds into: the blue-violet corolla seen dark, in its own plate colour.
const BUD_VIOLET = new THREE.Color(0.55, 0.46, 0.55);

/** Unit frame, metres: +Y along the flower, +Z toward the stem's tip side (the upper lip and anther tube). */
export const FLOWER_FRAME = Object.freeze({
  calyxY: 0.004,
  tubeMouthY: 0.0167,
  lipTipY: 0.0294,
  /** Corolla length from the calyx plane to the lower lobe tips: 1 in. */
  openLengthM: 0.0294 - 0.004,
});

/**
 * One great blue lobelia flower in one draw, authored in metres with local +Y
 * along the flower and +Z toward the side the upper lip and anther tube turn
 * to. The same geometry carries the flower, its capsule and its bud; the
 * renderer shows one by weights packed into the instance colour (the shared
 * attribute names `magnusRay` and `magnusHead` are the contract for the morph):
 *
 * - corolla (ray weight 1): a six-sided tube with a soft flare at the mouth
 *   (white stripes in its plate cell), a lower lip of three oblong lobes flaring
 *   out and down, an upper lip card of two slender erect lobes, and a short
 *   near-white anther tube at the throat;
 * - calyx cone of five teeth bent back with an auricle between each pair, and a
 *   leaf-like bract under the flower (weight 0, always shown, so a bud instance
 *   reads as a small bracted bud and two of them make the green tip ball);
 * - rounded capsule (head weight 1), shown only on a spent flower.
 *
 * A rung is `{ tubeSegments, tubeSides, antherSegments, upper, calyx, bract, capsuleSides }`.
 * Triangles at rung 0: 24 + 4 + 2 + 16 + 5 + 4 + 10 = 65.
 */
export function createSiphiliticaFlowerGeometry({
  tubeSegments = 2,
  tubeSides = 6,
  antherSegments = 2,
  upper = true,
  calyx = true,
  bract = true,
  capsuleSides = 5,
} = {}) {
  if (![1, 2].includes(tubeSegments)) throw new RangeError('tubeSegments must be 1 or 2.');
  if (!Number.isInteger(tubeSides) || tubeSides < 3 || tubeSides > 8) throw new RangeError('tubeSides must be an integer from 3 to 8.');
  if (![0, 1, 2].includes(antherSegments)) throw new RangeError('antherSegments must be 0, 1 or 2.');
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
   * A tube along `path` ([{ p, r, colour, bud, budR, budColour, tip }]) with `sides` sides, rings
   * perpendicular to the path, smooth radial normals. Open ended. `striped` maps the sides onto the
   * stripe cell of the plate (the seam vertex is doubled so the stripes do not smear); otherwise every
   * vertex takes the solid white patch.
   */
  const tube = (path, sides, striped) => {
    const rings = path.map((node, i) => {
      const a = path[Math.max(0, i - 1)].p;
      const b = path[Math.min(path.length - 1, i + 1)].p;
      const t = b.clone().sub(a).normalize();
      const ref = Math.abs(t.x) < 0.9 ? V(1, 0, 0) : V(0, 0, 1);
      const e1 = t.clone().cross(ref).normalize();
      const e2 = t.clone().cross(e1).normalize();
      const v = path.length > 1 ? i / (path.length - 1) : 0;
      return Array.from({ length: sides + 1 }, (_, k) => {
        const ang = ((k % sides) / sides) * Math.PI * 2;
        const dir = e1.clone().multiplyScalar(Math.cos(ang)).addScaledVector(e2, Math.sin(ang));
        const point = node.p.clone().addScaledVector(dir, node.r);
        const budPoint = node.bud ? node.bud.clone().addScaledVector(dir, node.budR ?? node.r * 0.8) : null;
        noteCorolla(point);
        const uv = striped
          ? [cellU(CELL_TUBE, TUBE_STRIPES_FROM + (1 - TUBE_STRIPES_FROM) * (k / sides)), 0.05 + 0.9 * v]
          : SOLID_WHITE_UV;
        return push(point, node.colour, dir, uv, 1, 0, budPoint, node.budColour, node.tip ?? 0);
      });
    });
    for (let s = 0; s < rings.length - 1; s += 1) {
      for (let k = 0; k < sides; k += 1) {
        const k2 = k + 1;
        buffers.indices.push(rings[s][k], rings[s][k2], rings[s + 1][k], rings[s][k2], rings[s + 1][k2], rings[s + 1][k]);
      }
    }
  };

  /** A flat card from four corners (bl, br, tr, tl) with a cell and a normal. */
  const card = (bl, br, tr, tl, cell, colour, ray, normalHint, budCentre = null, budColour = null) => {
    const normal = br.clone().sub(bl).cross(tl.clone().sub(bl)).normalize();
    if (normalHint && normal.dot(normalHint) < 0) normal.negate();
    const corner = (p, u, v) => {
      if (ray) noteCorolla(p);
      return push(p, colour, normal, [cellU(cell, u), v], ray, 0, budCentre, budColour);
    };
    const a = corner(bl, 0.02, 0.02);
    const b = corner(br, 0.98, 0.02);
    const c = corner(tr, 0.98, 0.98);
    const d = corner(tl, 0.02, 0.98);
    buffers.indices.push(a, b, c, a, c, d);
  };

  /** A strip of quads from rows of [left, right, v] (base to tip), all in one plate cell. */
  const strip = (rows, cell, colour, ray, normalHint, budCentre, budColour) => {
    const normal = rows[0][1].clone().sub(rows[0][0]).cross(rows[rows.length - 1][0].clone().sub(rows[0][0])).normalize();
    if (normalHint && normal.dot(normalHint) < 0) normal.negate();
    const ids = rows.map(([l, rr, v]) => {
      if (ray) {
        noteCorolla(l);
        noteCorolla(rr);
      }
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
  const budCentre = V(0, 0.0088, 0);
  const budColour = BUD_VIOLET;

  // Corolla tube: narrow at the base, widest at the mouth, about half the flower long from the
  // calyx. It folds into the bud ovoid, which is shorter than the open flower.
  const tubeNodes =
    tubeSegments === 2
      ? [
          { p: V(0, 0, 0), r: 0.0012, colour: CAROLLA_VERTEX, bud: V(0, 0, 0), budR: 0.0012, budColour },
          { p: V(0, 0.0105, 0), r: 0.0024, colour: CAROLLA_VERTEX, bud: V(0, 0.0066, 0), budR: 0.0029, budColour },
          { p: V(0, tubeMouthY, 0), r: 0.0034, colour: CAROLLA_VERTEX, bud: V(0, 0.0118, 0), budR: 0.0012, budColour },
        ]
      : [
          { p: V(0, 0, 0), r: 0.0012, colour: CAROLLA_VERTEX, bud: V(0, 0, 0), budR: 0.0012, budColour },
          { p: V(0, tubeMouthY, 0), r: 0.0031, colour: CAROLLA_VERTEX, bud: V(0, 0.0118, 0), budR: 0.0012, budColour },
        ];
  tube(tubeNodes, tubeSides, true);

  // Lower lip: three oblong lobes flaring out and down. At the fine rung it bows out and then droops
  // (two strips) instead of lying as one flat card.
  const lipBase = [V(-0.0042, tubeMouthY - 0.001, -0.0005), V(0.0042, tubeMouthY - 0.001, -0.0005)];
  const lipTip = [V(-0.012, lipTipY, -0.0098), V(0.012, lipTipY, -0.0098)];
  if (tubeSegments === 2) {
    strip(
      [
        [lipBase[0], lipBase[1], 0.02],
        [V(-0.0088, tubeMouthY + 0.0072, -0.0032), V(0.0088, tubeMouthY + 0.0072, -0.0032), 0.5],
        [lipTip[0], lipTip[1], 0.98],
      ],
      CELL_LIP,
      CAROLLA_VERTEX,
      1,
      V(0, 0.4, 0.9),
      budCentre,
      budColour,
    );
  } else {
    card(lipBase[0], lipBase[1], lipTip[1], lipTip[0], CELL_LIP, CAROLLA_VERTEX, 1, V(0, 0.4, 0.9), budCentre, budColour);
  }
  // Upper lip: two slender lobes standing erect.
  if (upper) {
    card(
      V(-0.0018, tubeMouthY - 0.001, 0.001),
      V(0.0018, tubeMouthY - 0.001, 0.001),
      V(0.0058, tubeMouthY + 0.003, 0.012),
      V(-0.0058, tubeMouthY + 0.003, 0.012),
      CELL_UPPER,
      CAROLLA_VERTEX,
      1,
      V(0, 0.2, 0.9),
      budCentre,
      budColour,
    );
  }
  // Anther tube: short, near white, just above the throat between the upper lobes; it does not reach
  // over the lower lip. Flagged in `siphiliticaTip` so the shader keeps every tint and the glow off it.
  if (antherSegments > 0) {
    const archAt = (t) => V(0, tubeMouthY - 0.002 + 0.0037 * t, 0.0022 + 0.0046 * Math.pow(t, 1.3));
    const anther =
      antherSegments === 2
        ? [
            { p: archAt(0), r: 0.0017, colour: ANTHER_PALE, tip: 1, bud: budCentre, budR: 0.0004, budColour },
            { p: archAt(0.55), r: 0.0021, colour: ANTHER_PALE, tip: 1, bud: budCentre, budR: 0.0004, budColour },
            { p: archAt(1), r: 0.0013, colour: ANTHER_PALE, tip: 1, bud: budCentre, budR: 0.0004, budColour },
          ]
        : [
            { p: archAt(0), r: 0.0018, colour: ANTHER_PALE, tip: 1, bud: budCentre, budR: 0.0004, budColour },
            { p: archAt(1), r: 0.0016, colour: ANTHER_PALE, tip: 1, bud: budCentre, budR: 0.0004, budColour },
          ];
    tube(anther, 4, false);
  }

  // Calyx: a shallow cone of five teeth bent back, with an auricle between each pair, round the base of
  // the corolla; stays on a bud and a capsule.
  if (calyx) {
    const radius = 0.0068;
    const apex = V(0, calyxY + 0.001, 0);
    const ringY = calyxY - 0.0016;
    const apexId = push(apex, CALYX_COLOUR, V(0, 1, 0), [cellU(CELL_CALYX, 0.5), 0.5], 0, 0);
    const ring = Array.from({ length: 5 }, (_, k) => {
      const a = (k / 5) * Math.PI * 2 + Math.PI / 2;
      const x = Math.cos(a) * radius;
      const z = Math.sin(a) * radius;
      const normal = V(x, 0.5 * radius, z).normalize();
      return push(V(x, ringY, z), CALYX_COLOUR, normal, [cellU(CELL_CALYX, 0.5 + 0.5 * 0.97 * Math.cos(a)), 0.5 + 0.5 * 0.97 * Math.sin(a)], 0, 0);
    });
    for (let k = 0; k < 5; k += 1) buffers.indices.push(apexId, ring[k], ring[(k + 1) % 5]);
  }
  // A leaf-like bract under every flower, up along the stem: lance-shaped, about as long as the flower.
  if (bract) {
    strip(
      [
        [V(-0.0016, 0.0025, 0.0006), V(0.0016, 0.0025, 0.0006), 0.02],
        [V(-0.0042, 0.0082, 0.0058), V(0.0042, 0.0082, 0.0058), 0.45],
        [V(-0.0003, 0.0118, 0.0186), V(0.0003, 0.0118, 0.0186), 0.98],
      ],
      CELL_BRACT,
      BRACT_COLOUR,
      0,
      V(0, -0.7, 0.7),
      null,
      null,
    );
  }

  // Rounded capsule: a spindle round the axis, a facet of the ribs texture on each side.
  {
    const bottom = V(0, 0.003, 0);
    const widest = 0.0085;
    const top = V(0, 0.0145, 0);
    const radius = 0.0042;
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
      organ: 'siphilitica-flower',
      tubeSegments,
      tubeSides,
      antherSegments,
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
  geometry.setAttribute('siphiliticaTip', new THREE.Float32BufferAttribute(buffers.tipMasks, 1));
  geometry.setAttribute('magnusBudColor', new THREE.Float32BufferAttribute(buffers.budColors, 3));
  return geometry;
}

/** The rungs of the flower: the first is band 0, then bands 1 and 2. */
export const FLOWER_LADDER = Object.freeze([
  Object.freeze({ tubeSegments: 2, tubeSides: 6, antherSegments: 2, upper: true, calyx: true, bract: true, capsuleSides: 5 }),
  Object.freeze({ tubeSegments: 1, tubeSides: 3, antherSegments: 1, upper: false, calyx: false, bract: true, capsuleSides: 4 }),
  Object.freeze({ tubeSegments: 1, tubeSides: 3, antherSegments: 0, upper: false, calyx: false, bract: true, capsuleSides: 3 }),
]);
