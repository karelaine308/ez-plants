import * as THREE from 'three';

import { finishGeometry, validatePositiveInteger } from '../../organ-geometry.js';
import { STRICTA_PROFILE } from './stricta.js';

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
 * Procedural leaf plate: a stalkless oval to obovate blade, coarsely toothed,
 * with a pale midrib, a net of side veins and a haze of pale hairs. Neutral
 * grey so instance colour sets the hue. `plate` (from the profile) sets where
 * the blade is widest, how many teeth a side has and how strong the hair haze
 * is. v = 0 is the base.
 */
export function createVerbenaLeafTexture({ width = 96, height = 192, plate = STRICTA_PROFILE.leaf.plate } = {}) {
  validatePositiveInteger(width, 'width');
  validatePositiveInteger(height, 'height');
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    const v = (y + 0.5) / height;
    // Widest at `widestAt`, narrowing to a blunt base and a pointed tip.
    const rise = v < plate.widestAt ? Math.pow(Math.sin((Math.PI / 2) * (v / plate.widestAt)), 0.7) : Math.pow(Math.cos((Math.PI / 2) * ((v - plate.widestAt) / (1 - plate.widestAt))), 0.85);
    const blade = v < 0.015 || v > 0.99 ? 0 : rise * 0.95;
    // Coarse teeth: a saw along the margin.
    const tooth = 1 - (plate.toothDepth ?? 0.09) * Math.pow((v * plate.teeth) % 1, 1.5) * Math.sin(Math.PI * Math.min(1, v * 1.1));
    const halfWidth = blade * tooth;
    for (let x = 0; x < width; x += 1) {
      const u = (x + 0.5) / width;
      const across = Math.abs(u - 0.5) * 2;
      const aa = 1.6 / width;
      const alpha = halfWidth <= 0 ? 0 : 1 - smooth(across, halfWidth - aa, halfWidth + aa);
      const midrib = (1 - smooth(across, 0.02, 0.07)) * (v > 0.01 ? 1 : 0);
      const veinPhase = (v * 11 - across * 1.4 + 8) % 1;
      const vein = across > 0.07 ? (1 - smooth(Math.abs(veinPhase - 0.5), 0.04, 0.12)) * (1 - across) * 0.6 : 0;
      const net = 0.5 + 0.5 * Math.sin(x * 1.7 + y * 0.6) * Math.sin(y * 1.3 - x * 0.5);
      const hair = plate.hair * (hash2(x, y, 31) > 0.82 ? 0.14 : 0);
      let shade = 0.88 - 0.04 * net + hair;
      shade = Math.max(shade, 0.88 + vein * 0.1, midrib * 0.98);
      shade *= 1 - 0.1 * smooth(across / Math.max(0.001, halfWidth), 0.65, 1);
      const index = (y * width + x) * 4;
      const value = Math.round(clamp01(shade) * 255);
      data[index] = value;
      data[index + 1] = value;
      data[index + 2] = value;
      data[index + 3] = Math.round(clamp01(alpha) * 255);
    }
  }
  return finishTexture(data, width, height, 'Verbena_Leaf');
}

const PLATE_CELLS = 3;
const CELL_STAR = 0;
const CELL_EYE = 1;
const CELL_SOLID = 2;
/** A solid light-grey spot in the corner of the last cell, for tubes and other plain surfaces. */
const SOLID_UV = [(CELL_SOLID + 0.5) / PLATE_CELLS, 0.5];

/**
 * Procedural plate for a vervain flower, three square cells side by side, all
 * neutral so vertex and instance colour set the hue:
 *
 * 0. the corolla: five rounded lobes round a centre (the lower lobe is a little larger);
 * 1. the pale eye: a soft round disc;
 * 2. solid.
 * Anti-aliased edges, 192 px a cell.
 */
export function createVerbenaFlowerTexture({ size = 192 } = {}) {
  validatePositiveInteger(size, 'size');
  const width = size * PLATE_CELLS;
  const data = new Uint8Array(width * size * 4);
  const aa = 0.035;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const cell = Math.floor(x / size);
      const u = ((x - cell * size) + 0.5) / size;
      const v = (y + 0.5) / size;
      let alpha = 0;
      let shade = 0.92;
      if (cell === CELL_STAR) {
        const px = (u - 0.5) * 2;
        const py = (v - 0.5) * 2;
        const r = Math.hypot(px, py);
        const theta = Math.atan2(py, px);
        // Broad rounded lobes that overlap a little: tips at r = 0.97, notches at 0.7; the lobe at the bottom of the card is a little larger.
        const lobe = Math.pow(0.5 + 0.5 * Math.cos(5 * (theta + Math.PI / 2)), 0.45);
        const bigger = 1 + 0.05 * Math.max(0, Math.cos(theta + Math.PI / 2));
        // The lobes fill 0.8 of the cell, so the pentagon of the cupped fan covers them whole.
        // A slight ruffle along the margin.
        const ruffle = 1 + 0.035 * Math.sin(17 * theta + 3 * hash2(Math.floor(theta * 3), 1, 7));
        const edge = 0.8 * (0.62 + 0.35 * lobe) * bigger * ruffle;
        alpha = 1 - smooth(r, Math.min(0.99, edge) - aa, Math.min(0.995, edge) + aa);
        // A faint darker vein down each lobe, lighter at the throat.
        const vein = Math.pow(Math.max(0, Math.cos(5 * (theta + Math.PI / 2))), 6) * smooth(r, 0.15, 0.8);
        shade = 0.93 - 0.05 * vein + 0.02 * hash2(x, y, 5);
      } else if (cell === CELL_EYE) {
        const r = Math.hypot(u - 0.5, v - 0.5) * 2;
        // A small ring with a tiny open centre, through which the pale throat of the lobes shows.
        alpha = (1 - smooth(r, 0.78, 0.95)) * smooth(r, 0.16, 0.3);
        shade = 1;
      } else {
        alpha = 1;
        shade = 0.92;
      }
      const index = (y * width + x) * 4;
      const value = Math.round(clamp01(shade) * 255);
      data[index] = value;
      data[index + 1] = value;
      data[index + 2] = value;
      data[index + 3] = Math.round(clamp01(alpha) * 255);
    }
  }
  return finishTexture(data, width, size, 'Verbena_FlowerPlate');
}

const cellU = (cell, local) => (cell + local) / PLATE_CELLS;

/** Unit frame, metres: +Y along the flower, away from the spike. */
// The flower is modelled at 7 mm and scaled up to the owner's 1/3 in (8.5 mm), the top of the
// sourced 1/4 to 1/3 in range, so the tube, eye, calyx and capsule grow with it.
const MODEL_STAR_HALF_M = 0.0047;
const FLOWER_SCALE = 0.0085 / 0.007;
export const FLOWER_FRAME = Object.freeze({
  tubeTopY: 0.0035 * FLOWER_SCALE,
  /** Half the width of the star card; the lobe tips sit at 0.78 of it. */
  starHalfM: MODEL_STAR_HALF_M * FLOWER_SCALE,
  /** The drawn open flower from lobe tip to lobe tip, metres at unit scale. */
  openWidthM: 0.0085,
});

const NEUTRAL = new THREE.Color(0xe6e6e6);
// Vertex colours are the lit albedo: linear of the lit hex divided by the plate's grey.
const lit = (hex) => {
  const c = new THREE.Color(hex);
  const grey = 0.92 ** 2.2;
  return new THREE.Color(Math.min(1, c.r / grey), Math.min(1, c.g / grey), Math.min(1, c.b / grey));
};
const LOBE_COLOUR = lit(STRICTA_PROFILE.flower.flowerColour);
const EYE_COLOUR = lit(STRICTA_PROFILE.flower.eyeColour);

/**
 * One open vervain flower in one draw, authored in metres with local +Y along the
 * flower: a five-sided fan whose plate cuts the lobes out, and on rung 0 a
 * slight cup and a small eye card. Buds, spent flowers, capsules and the calyx are
 * counted by the model and not drawn (a spike must cost about 200 triangles).
 * The attribute names are the shared morph contract; no vertex carries the
 * capsule weight.
 */
export function createVerbenaFlowerGeometry({ eye = true, cup = false } = {}) {
  const buffers = { positions: [], colors: [], normals: [], uvs: [], indices: [], ray: [], head: [], budPos: [], budCol: [], tip: [], tint: [] };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const push = (point, colour, normal, uv, tip = 0) => {
    buffers.positions.push(point.x, point.y, point.z);
    buffers.colors.push(colour.r, colour.g, colour.b);
    buffers.normals.push(normal.x, normal.y, normal.z);
    buffers.uvs.push(uv[0], uv[1]);
    buffers.ray.push(1);
    buffers.head.push(0);
    buffers.budPos.push(point.x * 0.12, 0.0039, point.z * 0.12);
    buffers.budCol.push(NEUTRAL.r, NEUTRAL.g, NEUTRAL.b);
    buffers.tip.push(tip);
    buffers.tint.push(1);
    return buffers.positions.length / 3 - 1;
  };
  const y = 0.0035;
  const half = MODEL_STAR_HALF_M;
  // The pentagon's corners lie between the lobes; the lobe tips sit at 0.78 of the half width.
  const R = half * 0.97;
  const lift = cup ? 0.0016 : 0;
  const uvAt = (x, z) => [cellU(CELL_STAR, 0.5 + (0.5 * x) / half), 0.5 + (0.5 * z) / half];
  // Two corollas to an instance: the flower itself and a neighbour beside and a little behind it,
  // turned to follow the spike round, so the open band reads as a full collar with no gaps. The stats
  // count the model's flowers, not these.
  for (const [dx, dy, dz, turn] of [[0, 0, 0, 0], NEIGHBOUR]) {
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    const place = (x, rise, z) => V(x * cos - rise * sin + dx, y + x * sin + rise * cos + dy, z + dz);
    const corners = Array.from({ length: 5 }, (_, k) => {
      const a = -Math.PI / 2 + ((k + 0.5) / 5) * Math.PI * 2;
      const x = Math.cos(a) * R;
      const z = Math.sin(a) * R;
      const n = V(Math.cos(a) * (cup ? 0.45 : 0) - sin, cos, Math.sin(a) * (cup ? 0.45 : 0)).normalize();
      return push(place(x, lift, z), LOBE_COLOUR, n, uvAt(x, z));
    });
    if (cup) {
      const centre = push(place(0, -0.001, 0), LOBE_COLOUR, V(-sin, cos, 0), uvAt(0, 0));
      for (let k = 0; k < 5; k += 1) buffers.indices.push(centre, corners[(k + 1) % 5], corners[k]);
    } else {
      buffers.indices.push(corners[0], corners[2], corners[1], corners[0], corners[3], corners[2], corners[0], corners[4], corners[3]);
    }
  }
  if (eye) {
    const e = 0.001;
    const ids = [[-e, -e, 0.02, 0.02], [e, -e, 0.98, 0.02], [e, e, 0.98, 0.98], [-e, e, 0.02, 0.98]].map(([x, z, u, v]) =>
      push(V(x, y - 0.0003, z), EYE_COLOUR, V(0, 1, 0), [cellU(CELL_EYE, u), v], 1),
    );
    buffers.indices.push(ids[0], ids[2], ids[1], ids[0], ids[3], ids[2]);
  }

  for (let i = 0; i < buffers.positions.length; i += 1) buffers.positions[i] *= FLOWER_SCALE;
  for (let i = 0; i < buffers.budPos.length; i += 1) buffers.budPos[i] *= FLOWER_SCALE;
  const geometry = finishGeometry({
    positions: buffers.positions,
    colors: buffers.colors,
    indices: buffers.indices,
    normals: buffers.normals,
    uvs: buffers.uvs,
    userData: { organ: 'verbena-flower', cup, eye, openFlowerWidthM: FLOWER_FRAME.openWidthM },
  });
  geometry.setAttribute('magnusRay', new THREE.Float32BufferAttribute(buffers.ray, 1));
  geometry.setAttribute('magnusHead', new THREE.Float32BufferAttribute(buffers.head, 1));
  geometry.setAttribute('magnusBudPos', new THREE.Float32BufferAttribute(buffers.budPos, 3));
  geometry.setAttribute('magnusBudColor', new THREE.Float32BufferAttribute(buffers.budCol, 3));
  geometry.setAttribute('cardinalTip', new THREE.Float32BufferAttribute(buffers.tip, 1));
  geometry.setAttribute('vervainTint', new THREE.Float32BufferAttribute(buffers.tint, 1));
  return geometry;
}

/** The second corolla of an instance: offset sideways, back and along, metres, and its turn, radians. */
const NEIGHBOUR = Object.freeze([0.0052, -0.0022, 0.0016, -0.6]);

/** The rungs of the flower: the first is band 0, then bands 1 and 2. */
export const FLOWER_LADDER = Object.freeze([
  Object.freeze({ cup: true, eye: true }),
  Object.freeze({ cup: false, eye: false }),
  Object.freeze({ cup: false, eye: false }),
]);

/**
 * The unit stem of this plant: an open four-sided tube from y 0 to 1, a little
 * wider at the foot than at the head, so a column of segments has the stepped
 * outline of overlapping scales at no extra triangle.
 */
export function createVerbenaStemGeometry() {
  const geometry = new THREE.CylinderGeometry(0.8, 1.12, 1, 4, 1, true);
  geometry.translate(0, 0.5, 0);
  return geometry;
}

/**
 * Neutral plate of overlapping scales for the spike column (and, too fine to read
 * as scales, the hairy stalks): pointed bracts in staggered rows, each with a
 * pale tip and a shaded foot. One repeat is one segment long.
 */
export function createVerbenaScaleTexture({ size = 128, rows = 4, columns = 4 } = {}) {
  validatePositiveInteger(size, 'size');
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      // The highest scale covering this point wins: its pointed tip overlaps the foot of the row above.
      const v = ((y + 0.5) / size) * rows;
      let shade = 0.55;
      for (let row = Math.floor(v) - 1; row <= Math.floor(v); row += 1) {
        const u = ((x + 0.5) / size) * columns + (((row % 2) + 2) % 2) * 0.5;
        const across = Math.abs((u % 1) - 0.5) * 2;
        const top = row + 1.45 - 0.75 * across;
        if (v <= top && v >= row) {
          const up = (v - row) / Math.max(0.2, top - row);
          shade = 0.66 + 0.34 * up - 0.14 * across + 0.05 * hash2(x, y, 11);
          break;
        }
      }
      const value = Math.round(clamp01(shade) * 255);
      data.set([value, value, value, 255], (y * size + x) * 4);
    }
  }
  const texture = finishTexture(data, size, size, 'Verbena_Scales');
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}
