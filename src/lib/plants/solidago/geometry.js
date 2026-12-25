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

/** The widest the blade gets, as a share of the card width (the rest is margin). */
export const LEAF_BLADE_FILL = 0.77;

/**
 * Procedural leaf plate: a hairy, gray-green blade that is spoon-shaped to
 * oblong, widest a little past the middle and drawn to a point (v = 1), on a
 * narrow winged stalk (v = 0). Neutral grey so instance colour sets the hue;
 * a pale midrib and a soft hairy mottle. Stem leaves are the same plate drawn
 * narrower. The card is about 1.3 times the blade's own width.
 */
export function createGoldenrodLeafTexture({ width = 128, height = 384 } = {}) {
  validatePositiveInteger(width, 'width');
  validatePositiveInteger(height, 'height');
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    const v = (y + 0.5) / height;
    const vv = clamp01((v - 0.07) / 0.93);
    const blade = v < 0.07 ? 0.06 : Math.max(0.06, Math.pow(Math.sin(Math.PI * vv), 0.9) * LEAF_BLADE_FILL);
    for (let x = 0; x < width; x += 1) {
      const u = (x + 0.5) / width;
      const across = Math.abs(u - 0.5) * 2;
      const aa = 1.5 / width;
      const alpha = 1 - smooth(across, blade - aa, blade + aa);
      const midrib = (1 - smooth(across, 0.014, 0.04)) * (v > 0.03 ? 1 : 0);
      const marginShade = 1 - 0.14 * smooth(across / Math.max(0.001, blade), 0.55, 1);
      const hairs =
        0.93 +
        0.05 * Math.sin(v * 31 + u * 13) * Math.sin(v * 11 - u * 17) +
        0.03 * hash2(Math.floor(x / 4), Math.floor(y / 4), 17);
      const grain = 0.95 + 0.05 * hash2(x, y, 29);
      let shade = 0.9 * marginShade * hairs * grain;
      shade = Math.max(shade, midrib * 0.97);
      const index = (y * width + x) * 4;
      const value = Math.round(clamp01(shade) * 255);
      data[index] = value;
      data[index + 1] = value;
      data[index + 2] = value;
      data[index + 3] = Math.round(clamp01(alpha) * 255);
    }
  }
  return finishTexture(data, width, height, 'Solidago_Nemoralis_Leaf');
}

/** One cluster card is this wide and long, metres; two rows of four heads. */
export const CLUSTER_WIDTH_M = 0.0155;
export const CLUSTER_LENGTH_M = 0.0258;
/** A head's painted diameter as a share of the card width: 6.4 mm of 15.5 mm, the 1/4 in the sources give. */
const HEAD_FRACTION = 0.4129;
const HEAD_COLUMNS = [0.28, 0.72];
const RAYS = 7;
const CELL_WIDTH = 192;
const CELL_HEIGHT = 320;

/**
 * Procedural plate for one cluster of eight heads, two rows of four (192 x 320
 * pixels, so a head is about 79 pixels across). Each head is a deeper yellow
 * disc ringed with seven short rays; the heads touch and a few overlap.
 * Neutral grey so the instance colour sets bud green, open yellow, fading
 * brown or the near-white of the fluff; the same plate serves every stage and
 * the instance scale grows it for the fluff. Fuzz is a texture, not geometry
 * (rule 9): eight heads cost no triangles.
 */
export function createGoldenrodClusterTexture({ width = CELL_WIDTH, height = CELL_HEIGHT } = {}) {
  validatePositiveInteger(width, 'width');
  validatePositiveInteger(height, 'height');
  const radius = (HEAD_FRACTION * width) / 2;
  const heads = [];
  for (let row = 0; row < 4; row += 1) {
    for (let column = 0; column < 2; column += 1) {
      const id = row * 2 + column;
      heads.push({
        cx: HEAD_COLUMNS[column] * width + (hash2(id, 1, 5) - 0.5) * 0.06 * width,
        cy: ((36 + row * 76 + (column ? 20 : 0)) / 320) * height + (hash2(id, 2, 5) - 0.5) * 0.02 * height,
        r: radius * (0.93 + 0.1 * hash2(id, 3, 5)),
        phase: hash2(id, 4, 5) * Math.PI * 2,
      });
    }
  }
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let alpha = 0;
      let shade = 0.9;
      for (const head of heads) {
        const dx = x + 0.5 - head.cx;
        const dy = y + 0.5 - head.cy;
        const distance = Math.hypot(dx, dy);
        if (distance > head.r * 1.1) continue;
        const theta = Math.atan2(dy, dx);
        const petal = 0.5 + 0.5 * Math.cos(RAYS * (theta + head.phase));
        const reach = head.r * (0.82 + 0.18 * smooth(petal, 0.15, 0.85));
        const a = 1 - smooth(distance, reach - 1.4, reach + 1.4);
        if (a <= alpha) continue;
        alpha = a;
        const disc = 1 - smooth(distance, head.r * 0.22, head.r * 0.34);
        const tip = smooth(distance, head.r * 0.35, head.r);
        shade = (0.86 + 0.14 * tip) * (1 - 0.1 * disc) * (0.96 + 0.04 * hash2(x, y, 9));
      }
      const index = (y * width + x) * 4;
      const value = Math.round(clamp01(shade) * 255);
      data[index] = value;
      data[index + 1] = value;
      data[index + 2] = value;
      data[index + 3] = Math.round(clamp01(alpha) * 255);
    }
  }
  return finishTexture(data, width, height, 'Solidago_Nemoralis_Cluster');
}

/**
 * The drawn width of one painted head, metres, measured on a row of the plate
 * through the middle of its first head (alpha above one half).
 */
export function measureClusterHeadWidthM(texture) {
  const { data, width, height } = texture.image;
  const row = Math.round((36 / 320) * height);
  const left = (HEAD_COLUMNS[0] * width) | 0;
  let from = left;
  let to = left;
  const opaque = (x) => data[(row * width + x) * 4 + 3] > 127;
  while (from > 0 && opaque(from - 1)) from -= 1;
  while (to < width - 1 && opaque(to + 1)) to += 1;
  return ((to - from + 1) / width) * CLUSTER_WIDTH_M;
}

/**
 * One cluster of heads, authored in metres from y = 0 at the branch tip to y =
 * 0.03 along the cluster, with `planes` crossed cards (3, then 2 for the far
 * bands) so the cluster reads as a rounded clump from every side. Normals lean
 * out from the middle of the cluster and along it, so it shades like a clump
 * and not a flat card. Every vertex is white; the instance colour sets the stage.
 */
export function createGoldenrodClusterGeometry({ planes = 3 } = {}) {
  if (!Number.isInteger(planes) || planes < 1 || planes > 4) {
    throw new RangeError('planes must be an integer from 1 to 4.');
  }
  const positions = [];
  const colors = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  const half = CLUSTER_WIDTH_M / 2;
  const centre = new THREE.Vector3(0, CLUSTER_LENGTH_M / 2, 0);
  for (let plane = 0; plane < planes; plane += 1) {
    const angle = (plane / planes) * Math.PI;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const corners = [
      [-half, CLUSTER_LENGTH_M, 0, 1],
      [-half, 0, 0, 0],
      [half, 0, 1, 0],
      [half, CLUSTER_LENGTH_M, 1, 1],
    ];
    const base = positions.length / 3;
    for (const [x, y, u, v] of corners) {
      const point = new THREE.Vector3(x * cos, y, x * sin);
      // Mostly along the cluster, so the heads are lit on top and not black underneath.
      const normal = point.clone().sub(centre).normalize().multiplyScalar(0.45).add(new THREE.Vector3(0, 0.55, 0)).normalize();
      positions.push(point.x, point.y, point.z);
      normals.push(normal.x, normal.y, normal.z);
      colors.push(1, 1, 1);
      uvs.push(u, v);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  return finishGeometry({
    positions,
    colors,
    indices,
    normals,
    uvs,
    userData: { organ: 'solidago-cluster', planes, unitLength: CLUSTER_LENGTH_M },
  });
}
