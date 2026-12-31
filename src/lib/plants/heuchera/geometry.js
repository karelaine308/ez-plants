import * as THREE from 'three';

import { finishGeometry, validatePositiveInteger } from '../../organ-geometry.js';
import { AMERICANA_COLOURS } from './americana.js';

const clamp01 = (value) => Math.max(0, Math.min(1, value));
const smooth = THREE.MathUtils.smoothstep;
const DEG = Math.PI / 180;

function hash2(x, y, salt = 0) {
  const value = Math.sin(x * 127.1 + y * 311.7 + salt * 74.7) * 43758.5453;
  return value - Math.floor(value);
}

function valueNoise(x, y, salt) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, salt);
  const b = hash2(ix + 1, iy, salt);
  const c = hash2(ix, iy + 1, salt);
  const d = hash2(ix + 1, iy + 1, salt);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

/** Where the leaf stalk joins the blade, as a share of the plate (and card) height from its bottom. */
export const BLADE_ATTACH = 0.24;

const linearOf = (hex) => {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
};
const SUMMER = linearOf(AMERICANA_COLOURS.leafSummer);
const SILVER = linearOf(AMERICANA_COLOURS.leafSilver);
const VEIN = linearOf(AMERICANA_COLOURS.leafVein);
/** The summer colours are scaled up so the plate keeps its precision; the instance tint divides it out. */
const PLATE_GAIN = 0.95 / Math.max(...SILVER);

/**
 * The plate's green in linear light. The instance tint multiplies the plate, so
 * a leaf of tint T shows its ground as T x PLATE_GREEN.
 */
export const PLATE_GREEN = Object.freeze(SUMMER.map((v) => v * PLATE_GAIN));

/**
 * Outline radius from the attachment point (card units) by the angle from the
 * tip, in degrees: rounded lobes with soft dips between them, and a deep notch
 * at the stalk.
 */
const OUTLINE = [
  [0, 0.73],
  [16, 0.69],
  [30, 0.555],
  [43, 0.645],
  [57, 0.66],
  [70, 0.61],
  [84, 0.485],
  [97, 0.56],
  [111, 0.57],
  [126, 0.45],
  [137, 0.335],
  [150, 0.3],
  [163, 0.24],
  [172, 0.13],
  [180, 0.02],
];
const LOBE_TIPS = [0, 56, 108, 148];
const TOOTH_DEGREES = 14;

function outlineRadius(degrees) {
  let i = 0;
  while (i < OUTLINE.length - 2 && degrees > OUTLINE[i + 1][0]) i += 1;
  const [a0, r0] = OUTLINE[i];
  const [a1, r1] = OUTLINE[i + 1];
  const t = clamp01((degrees - a0) / (a1 - a0));
  let radius = r0 + (r1 - r0) * smooth(t, 0, 1);
  // Rounded scalloped teeth, uneven from one to the next.
  if (degrees < 156) {
    const at = degrees / TOOTH_DEGREES + 0.18 * Math.sin(degrees * 0.11);
    const off = Math.abs(at - Math.round(at)) * 2;
    radius *= 1 - 0.065 * off ** 3;
  }
  return radius * 0.91;
}

function segmentDistance(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = clamp01(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy));
  return { d: Math.hypot(px - ax - dx * t, py - ay - dy * t), t };
}

/** Thin main veins fanning from the hub to the lobe tips, each with a few side veins. */
function buildVeins() {
  const veins = [];
  const angles = [0, ...LOBE_TIPS.slice(1).flatMap((a) => [a, -a])];
  for (const angle of angles) {
    const reach = outlineRadius(Math.abs(angle)) * 0.92;
    const dir = [Math.sin(angle * DEG), Math.cos(angle * DEG)];
    const end = [dir[0] * reach, dir[1] * reach];
    veins.push({ a: [0, 0], b: end, w0: angle === 0 ? 0.0058 : 0.0048, w1: 0.0014, main: true });
    for (const at of [0.42, 0.66]) {
      for (const side of [-1, 1]) {
        const branch = (angle + side * 36) * DEG;
        const from = [end[0] * at, end[1] * at];
        const length = reach * (1 - at) * 0.55;
        veins.push({ a: from, b: [from[0] + Math.sin(branch) * length, from[1] + Math.cos(branch) * length], w0: 0.0026, w1: 0.0011, main: false });
      }
    }
  }
  return veins;
}

/** The fine vein net: distance to the wall between the two nearest cells, and the cell's own random number. */
function netCell(px, py, pitch) {
  const gx = px / pitch;
  const gy = py / pitch;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  let first = 9;
  let second = 9;
  let id = 0;
  for (let y = iy - 1; y <= iy + 1; y += 1) {
    for (let x = ix - 1; x <= ix + 1; x += 1) {
      const d = Math.hypot(gx - x - hash2(x, y, 31), gy - y - hash2(x, y, 57));
      if (d < first) {
        second = first;
        first = d;
        id = hash2(x, y, 71);
      } else if (d < second) second = d;
    }
  }
  return { wall: (second - first) * pitch, id };
}

const linearToSRGB = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

/**
 * The blade of one leaf: heart-shaped to round, 5 to 7 broad lobes with small
 * pointed teeth and a deep notch at the stalk. The silver is a fine netted
 * veil: small pale cells between a dense net of darker green veinlets,
 * patchy from cell to cell and strongest in the middle of each area between the main veins and fading to
 * green along them and toward the margin. `silver` (0 to 1) is its strength
 * (it differs from plant to plant); `dusky` flushes the veins at the hub purple.
 */
export function createAlumrootLeafPlate({ size = 512, silver = 0.78, dusky = false } = {}) {
  validatePositiveInteger(size, 'size');
  const veins = buildVeins();
  const data = new Uint8Array(size * size * 4);
  const aa = 1.6 / size;
  for (let y = 0; y < size; y += 1) {
    const v = (y + 0.5) / size;
    for (let x = 0; x < size; x += 1) {
      const px = (x + 0.5) / size - 0.5;
      const py = v - BLADE_ATTACH;
      const radius = Math.hypot(px, py);
      const theta = Math.abs(Math.atan2(px, py)) / DEG;
      const limit = outlineRadius(theta);
      const edge = radius < 0.012 ? 1 : limit - radius;
      // Where the outline cuts across the radius, measure the edge squarely to it.
      const slope = (outlineRadius(theta + 0.5) - outlineRadius(theta - 0.5)) / (DEG * Math.max(0.012, radius));
      const alpha = clamp01(0.5 + edge / (aa * Math.hypot(1, slope)));

      let line = 0;
      let side = 0;
      let fromMain = 1;
      for (const seg of veins) {
        const { d, t } = segmentDistance(px, py, seg.a[0], seg.a[1], seg.b[0], seg.b[1]);
        const w = seg.w0 + (seg.w1 - seg.w0) * t;
        const drawn = 1 - smooth(d, w * 0.35, w);
        if (seg.main) {
          fromMain = Math.min(fromMain, d);
          line = Math.max(line, drawn);
        } else side = Math.max(side, drawn);
      }
      const rim = radius / Math.max(0.05, limit);
      // Two sizes of wobble, so the veinlets wander and the cells differ in size.
      const wx = px + 0.022 * (valueNoise(px * 19, v * 19, 3) - 0.5) + 0.009 * (valueNoise(px * 55, v * 55, 13) - 0.5);
      const wy = py + 0.022 * (valueNoise(px * 19, v * 19, 4) - 0.5) + 0.009 * (valueNoise(px * 55, v * 55, 14) - 0.5);
      const cell = netCell(wx, wy, 0.023);
      const inCell = smooth(cell.wall, 0, 0.0038);
      const region =
        smooth(fromMain, 0.012, 0.062) * (1 - 0.8 * smooth(rim, 0.68, 0.93)) * (0.8 + 0.2 * valueNoise(px * 7 + 3, v * 7, 5));
      // The silver is uneven, in soft patches and from one cell to the next.
      const patch = 0.55 + 0.9 * valueNoise(px * 17 + 11, v * 17, 9);
      const veil = clamp01(silver * region * patch * (0.72 + 0.45 * cell.id) * (0.72 + 0.28 * inCell));
      // Pale green where the veins meet, fading into the ground farther out.
      const pale = line * (1 - 0.75 * smooth(radius, 0.08, 0.45));
      const purple = dusky ? (1 - smooth(fromMain, 0.008, 0.035)) * (1 - smooth(radius, 0.06, 0.34)) : 0;
      const grain = 0.95 + 0.05 * valueNoise(px * 90, v * 90, 21) + 0.04 * (hash2(x, y, 43) - 0.5);
      const margin = 1 - 0.08 * smooth(rim, 0.85, 1);
      // Crinkle painted on: small blisters lit from one side, and a shallow trough along each main vein.
      const crinkle = valueNoise(px * 24, v * 24, 61) - valueNoise((px - 0.014) * 24, (v + 0.014) * 24, 61);
      const trough = 0.08 * (1 - smooth(fromMain, 0.006, 0.03));
      const wallShade = 1 - 0.012 * (1 - inCell) - 0.04 * side + 0.34 * crinkle - trough;

      const index = (y * size + x) * 4;
      for (let c = 0; c < 3; c += 1) {
        let value = SUMMER[c] + (SILVER[c] - SUMMER[c]) * veil;
        value *= wallShade;
        value += (VEIN[c] - value) * pale * 0.16;
        value *= 1 + ([0.45, -0.3, 0.15][c]) * purple;
        data[index + c] = Math.round(clamp01(linearToSRGB(clamp01(value * PLATE_GAIN * grain * margin))) * 255);
      }
      data[index + 3] = Math.round(alpha * 255);
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.name = 'Heuchera_LeafPlate';
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 4;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/**
 * The blade card, rooted at the point where the stalk joins (y = 0, so the two
 * basal lobes reach a little behind it), one unit wide and long. It is cupped
 * along the midrib and its tip droops; `flat` drops that for the coarse bands.
 */
export function createAlumrootBladeGeometry({ flat = false } = {}) {
  const rows = flat
    ? [
        { v: 0, zc: 0, ze: 0 },
        { v: 1, zc: 0, ze: 0 },
      ]
    : [
        { v: 0, zc: 0.02, ze: 0.01 },
        { v: BLADE_ATTACH, zc: 0, ze: 0.045 },
        { v: 0.62, zc: 0.008, ze: 0.05 },
        { v: 1, zc: -0.07, ze: -0.035 },
      ];
  const positions = [];
  const uvs = [];
  const indices = [];
  const columns = flat ? [-0.5, 0.5] : [-0.5, 0, 0.5];
  for (const row of rows) {
    for (const x of columns) {
      positions.push(x, row.v - BLADE_ATTACH, x === 0 ? row.zc : row.ze);
      uvs.push(x + 0.5, row.v);
    }
  }
  const n = columns.length;
  for (let r = 0; r < rows.length - 1; r += 1) {
    for (let c = 0; c < n - 1; c += 1) {
      const a = r * n + c;
      const b = a + n;
      indices.push(a, a + 1, b + 1, a, b + 1, b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  geometry.userData = { organ: 'alumroot-blade', flat };
  return geometry;
}

const BELL_SHADE = new THREE.Color().setRGB(0.6, 0.72, 0.55);

/** Length (m) of the unit flower's bell, from the point of the cup to the mouth. */
export const FLOWER_UNIT_LENGTH_M = 0.0043;
const CUP_RADIUS = 0.0018;

/**
 * One tiny bell in metres, hanging along -y from the point where it joins its
 * branch: a four-lobed open bell 4.3 mm long and two stamens with orange-red anthers
 * reaching past the mouth. The stamens carry
 * `magnusRay` 1, so the renderer draws them only on open flowers. `level` 1 and
 * 2 are the far bands: a flat diamond and a single triangle.
 */
export function createAlumrootFlowerGeometry({ level = 0 } = {}) {
  const positions = [];
  const colors = [];
  const normals = [];
  const indices = [];
  const ray = [];
  const push = (p, hex, n, stamen = 0) => {
    // The review light washes pale greens to cream: the bells are painted deeper and greener.
    const colour = new THREE.Color(hex);
    if (hex !== AMERICANA_COLOURS.anther) colour.multiply(BELL_SHADE);
    positions.push(p[0], p[1], p[2]);
    colors.push(colour.r, colour.g, colour.b);
    const normal = new THREE.Vector3(...n).normalize();
    normals.push(normal.x, normal.y, normal.z);
    ray.push(stamen);
    return positions.length / 3 - 1;
  };
  const apexY = -0.0003;
  const mouthY = apexY - FLOWER_UNIT_LENGTH_M;
  const up = [0, 0.7, 1];
  if (level === 0) {
    // An open bell of four lobes: a cup that widens from the point to a
    // shoulder, then one pointed lobe to each side. Small buds read as balls.
    const apex = push([0, apexY, 0], AMERICANA_COLOURS.flowerCupBase, [0, 1, 0]);
    const shoulderY = apexY - 0.0027;
    const ring = [];
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2;
      ring.push(push([Math.cos(a) * CUP_RADIUS, shoulderY, Math.sin(a) * CUP_RADIUS], AMERICANA_COLOURS.flowerCup, [Math.cos(a), 0.2, Math.sin(a)]));
    }
    for (let i = 0; i < 4; i += 1) {
      const a = ((i + 0.5) / 4) * Math.PI * 2;
      // Paler at the mouth, so each bell has a visible rim.
      const tip = push([Math.cos(a) * CUP_RADIUS * 1.05, mouthY, Math.sin(a) * CUP_RADIUS * 1.05], 0xdfe2b6, [Math.cos(a), 0, Math.sin(a)]);
      indices.push(apex, ring[(i + 1) % 4], ring[i], ring[i], ring[(i + 1) % 4], tip);
    }
    for (let k = 0; k < 2; k += 1) {
      const a = k * Math.PI + 0.6;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      const tipY = mouthY - 0.0016;
      const root = push([0, mouthY + 0.0012, 0], 0xd8d6b0, [cos, 0.3, sin], 1);
      const left = push([cos * 0.0009 - sin * 0.00024, tipY, sin * 0.0009 + cos * 0.00024], AMERICANA_COLOURS.anther, [cos, 0.3, sin], 1);
      const right = push([cos * 0.0009 + sin * 0.00024, tipY, sin * 0.0009 - cos * 0.00024], AMERICANA_COLOURS.anther, [cos, 0.3, sin], 1);
      indices.push(root, left, right);
    }
  } else {
    const apex = push([0, apexY, 0], AMERICANA_COLOURS.flowerCupBase, up);
    const left = push([-CUP_RADIUS * 1.2, mouthY + 0.0012, 0], AMERICANA_COLOURS.flowerCup, up);
    const right = push([CUP_RADIUS * 1.2, mouthY + 0.0012, 0], AMERICANA_COLOURS.flowerCup, up);
    indices.push(apex, left, right);
    if (level === 1) {
      const bottom = push([0, mouthY, 0], AMERICANA_COLOURS.flowerCup, up);
      indices.push(left, bottom, right);
    }
  }
  const geometry = finishGeometry({ positions, colors, indices, normals, userData: { organ: 'alumroot-flower', level } });
  geometry.setAttribute('magnusRay', new THREE.Float32BufferAttribute(ray, 1));
  geometry.setAttribute('magnusHead', new THREE.Float32BufferAttribute(new Array(ray.length).fill(0), 1));
  return geometry;
}
