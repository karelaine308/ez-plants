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
 * Procedural plate for the two leaf shapes, two cells side by side (2 x 192 px
 * wide, 384 tall), neutral so the instance colour sets the hue. v = 0 is the
 * base.
 *
 * Cell 0, the rosette leaf: a spoon, narrow stalk widening to a broad blunt
 * tip with a small point, untoothed, one pale midrib, woolly speckle.
 * Cell 1, the stalk leaf: a narrow strap with a small papery flag at the tip
 * (the renderer paints the flag tan).
 */
export function createPussytoesLeafPlate({ cell = 192, height = 384 } = {}) {
  validatePositiveInteger(cell, 'cell');
  validatePositiveInteger(height, 'height');
  const width = cell * 2;
  const data = new Uint8Array(width * height * 4);
  const aa = 3 / cell;
  for (let y = 0; y < height; y += 1) {
    const v = (y + 0.5) / height;
    for (let x = 0; x < width; x += 1) {
      const which = x < cell ? 0 : 1;
      const across = ((x - which * cell + 0.5) / cell - 0.5) * 2;
      const ax = Math.abs(across);
      let edge;
      let shade;
      if (which === 0) {
        // Widest at about 72 percent of the length, rounded to the tip.
        const half = v < 0.72
          ? 0.19 + 0.73 * Math.pow(smooth(v, 0.08, 0.72), 1.15)
          : 0.92 * Math.sqrt(Math.max(0, 1 - Math.pow((v - 0.72) / 0.27, 2)));
        edge = half - ax;
        const rib = 1 - smooth(ax, 0.02, 0.07);
        const wool = hash2(Math.floor(x / 3), Math.floor(y / 3), 7);
        const margin = smooth(ax / Math.max(0.1, half), 0.6, 1);
        shade = 0.84 + 0.1 * (wool - 0.5) + 0.1 * margin + 0.12 * rib * (1 - smooth(v, 0.7, 0.95));
      } else {
        const half = v > 0.84
          ? 0.3 * Math.sin((Math.PI * (v - 0.84)) / 0.16)
          : 0.16 + 0.2 * Math.sin(Math.PI * clamp01(v / 0.84) * 0.8);
        edge = v > 0.84 ? Math.max(half, 0.1 * (1 - v) / 0.16) - ax : half - ax;
        shade = 0.86 + 0.1 * (hash2(Math.floor(x / 3), Math.floor(y / 3), 19) - 0.5);
      }
      const alpha = clamp01(0.5 + edge / aa);
      const value = Math.round(clamp01(shade) * 255);
      const index = (y * width + x) * 4;
      data[index] = value;
      data[index + 1] = value;
      data[index + 2] = value;
      data[index + 3] = Math.round(alpha * 255);
    }
  }
  return finishTexture(data, width, height, 'Antennaria_LeafPlate');
}

/** A leaf card in unit space (rooted at y = 0, left cell UVs), the edges cupped up from the midrib so a flat leaf is never under the soil. */
export function createPussytoesLeafGeometry({ fold = true } = {}) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const xs = fold ? [-0.5, 0, 0.5] : [-0.5, 0.5];
  for (const y of [0, 1]) {
    for (const x of xs) {
      positions.push(x, y, fold && x !== 0 ? 0.09 : 0);
      uvs.push(0.5 * (x + 0.5), y);
    }
  }
  const n = xs.length;
  for (let k = 0; k < n - 1; k += 1) indices.push(k, k + 1, n + k + 1, k, n + k + 1, n + k);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  geometry.userData = { organ: 'antennaria-leaf', fold };
  return geometry;
}

/**
 * Head plate, four cells side by side (4 x 192 px): the silky tuft seen from
 * the side (fine threads in a rounded dome), the fuzzy surface of the tuft's
 * dome, the round seed puff, and the wrap of the bract cup (narrow
 * overlapping bracts with pointed tips; u runs round the cup, v up it).
 */
export function createPussytoesHeadTexture({ size = 192 } = {}) {
  validatePositiveInteger(size, 'size');
  const width = size * 4;
  const data = new Uint8Array(width * size * 4);
  const aa = 2 / size;
  for (let y = 0; y < size; y += 1) {
    const v = (y + 0.5) / size;
    for (let x = 0; x < width; x += 1) {
      const cell = Math.floor(x / size);
      const u = (x - cell * size + 0.5) / size;
      const px = u * 2 - 1;
      const py = v * 2 - 1;
      let alpha;
      let shade;
      if (cell === 0) {
        // Many fine threads fanning from the base to a rounded, soft outline.
        const angle = Math.atan2(px, v + 0.35);
        const strand = angle * 26;
        const id = Math.floor(strand);
        const thread = 1 - smooth(Math.abs(strand - id - 0.5), 0.16, 0.42);
        const reach = Math.sqrt(px * px * 1.15 + Math.pow(v * 1.02, 2));
        const end = 0.78 + 0.2 * hash2(id, 3, 5);
        const core = 1 - smooth(reach, 0.35, 0.62);
        alpha = Math.max(core, thread * (1 - smooth(reach, end - 0.12, end)));
        shade = 0.9 + 0.1 * thread * smooth(v, 0.2, 0.8);
      } else if (cell === 1) {
        // The dome's fuzz: solid, with soft pale and shaded flecks.
        alpha = 1;
        shade = 0.88 + 0.12 * hash2(Math.floor(x / 5), Math.floor(y / 5), 31);
      } else if (cell === 2) {
        const r = Math.hypot(px, py);
        const theta = Math.atan2(py, px) + Math.PI;
        const sector = Math.floor((theta / (Math.PI * 2)) * 60);
        const reach = 0.72 + 0.26 * hash2(sector, 2, 11);
        const hair = 1 - smooth(Math.abs((theta / (Math.PI * 2)) * 60 - sector - 0.5), 0.2, 0.5);
        alpha = Math.max(1 - smooth(r, 0.35, 0.72), hair * (1 - smooth(r, reach - 0.2, reach)));
        shade = 0.9 + 0.1 * hash2(Math.floor(x / 4), Math.floor(y / 4), 37);
      } else {
        // Two staggered rows of narrow bracts: rounded, paler down the middle,
        // shaded along their edges, the upper row ending in separate points.
        const row = (count, offset, top) => {
          const k = u * count + offset;
          const across = Math.abs(k - Math.floor(k) - 0.5) * 2;
          const tip = top - 0.2 * Math.pow(across, 1.4);
          return { across, inside: clamp01((tip - v) / (2 * aa) + 0.5) };
        };
        const outer = row(9, 0, 0.66);
        const inner = row(9, 0.5, 1);
        const bract = outer.inside > 0.5 ? outer : inner;
        alpha = Math.max(outer.inside, inner.inside);
        shade = 1 - 0.16 * Math.pow(bract.across, 2.5);
      }
      const index = (y * width + x) * 4;
      const value = Math.round(clamp01(shade) * 255);
      data[index] = value;
      data[index + 1] = value;
      data[index + 2] = value;
      data[index + 3] = Math.round(clamp01(alpha) * 255);
    }
  }
  return finishTexture(data, width, size, 'Antennaria_HeadPlate');
}

// Vertex colours; the stage tint multiplies them. All painted at full base brightness.
const SILK = new THREE.Color(0xf6f4ee);
const BUD = new THREE.Color(0xcfd3c0);
const PUFF = new THREE.Color(0xf1ede2);

/** The urn of the bract cup, base to tips: radius, height and colour. */
const CUP_PROFILE = [
  { r: 0.0011, y: 0, colour: new THREE.Color(0x9a9e80) },
  { r: 0.0025, y: 0.0018, colour: new THREE.Color(0x9ea57c) },
  { r: 0.0028, y: 0.0039, colour: new THREE.Color(0xae897c) },
  { r: 0.00245, y: 0.0055, colour: new THREE.Color(0xcbaea0) },
  { r: 0.0027, y: 0.0067, colour: new THREE.Color(0xeeeae0) },
];
// An oval "shaving brush": the bract cup is the lower two thirds, fine threads the top.
const CUP_TOP = 0.0063;
const DOME_R = 0.0021;
const DOME_TOP = 0.0082;
const BRUSH_TOP = 0.0096;
const BRUSH_HALF = 0.0032;
// The seed puff is drawn in its own right, larger and looser than the bloom.
const PUFF_HALF = 0.0076;
const PUFF_CENTRE = 0.0092;

/** Drawn width and length of an open head at unit scale (the tuft). */
export const HEAD_DRAWN_DIAMETER_M = 0.00635;
export const HEAD_DRAWN_LENGTH_M = BRUSH_TOP;

/**
 * One female head in one draw, in metres, local +Y along the head: an oval
 * urn of overlapping bracts (`sides` round, `bands` up, `sides` 0 for none), a
 * soft tuft made of a fuzzy dome (`domeRings`, 0 for none) inside `cards`
 * crossed thread cards, and `puff` upright cards (plus a level one) for the
 * seed puff. Tuft vertices carry `magnusRay` (collapsed on a seed head; a bud
 * folds them to a tight white-green tip), puff vertices `magnusHead` (shown
 * only on seed and spent heads). The attribute names are the library's
 * head-morph contract.
 */
export function createPussytoesHeadGeometry({ sides = 8, bands = 4, domeRings = 2, cards = 3, puff = 3 } = {}) {
  if (!Number.isInteger(sides) || (sides !== 0 && (sides < 4 || sides > 12))) {
    throw new RangeError('sides must be 0 or an integer from 4 to 12.');
  }
  if (![1, 2, 4].includes(bands)) throw new RangeError('bands must be 1, 2 or 4.');
  if (![0, 1, 2].includes(domeRings)) throw new RangeError('domeRings must be 0, 1 or 2.');
  if (![1, 2, 3].includes(cards)) throw new RangeError('cards must be 1 to 3.');
  if (![1, 2, 3].includes(puff)) throw new RangeError('puff must be 1 to 3.');
  const b = { positions: [], colors: [], indices: [], ray: [], head: [], normals: [], uvs: [], budPositions: [], budColors: [] };
  const push = (position, colour, uv, normal, { ray = 0, head = 0, bud = position, budColour = colour } = {}) => {
    b.positions.push(...position);
    b.colors.push(colour.r, colour.g, colour.b);
    b.uvs.push(...uv);
    const n = new THREE.Vector3(...normal).normalize();
    b.normals.push(n.x, n.y, n.z);
    b.ray.push(ray);
    b.head.push(head);
    b.budPositions.push(...bud);
    b.budColors.push(budColour.r, budColour.g, budColour.b);
    return b.positions.length / 3 - 1;
  };
  const quad = (a, c, d, e) => b.indices.push(a, c, d, a, d, e);
  /** A uv in cell `cell` of the four. */
  const uvIn = (cell, u, v) => [(cell + u) / 4, v];
  /** Join rings of `n + 1` vertices into a smooth surface. */
  const stitch = (rings, closed = false) => {
    for (let r = 0; r < rings.length - 1; r += 1) {
      for (let s = 0; s < rings[r].length - 1; s += 1) {
        // The last ring of a closed dome is one point: a single triangle there.
        if (closed && r === rings.length - 2) b.indices.push(rings[r][s], rings[r][s + 1], rings[r + 1][s]);
        else quad(rings[r][s], rings[r][s + 1], rings[r + 1][s + 1], rings[r + 1][s]);
      }
    }
  };
  if (sides > 0) {
    const stride = 4 / bands;
    const profile = CUP_PROFILE.filter((_, i) => i % stride === 0);
    stitch(
      profile.map((ring) =>
        Array.from({ length: sides + 1 }, (_, s) => {
          const a = (s / sides) * Math.PI * 2;
          // Normals lean skyward, so the underside of the cup is not black.
          return push(
            [Math.cos(a) * ring.r, ring.y, Math.sin(a) * ring.r],
            ring.colour,
            uvIn(3, s / sides, 0.02 + 0.96 * (ring.y / CUP_PROFILE.at(-1).y)),
            [Math.cos(a), 0.8, Math.sin(a)],
          );
        }),
      ),
    );
  }
  if (domeRings > 0) {
    const n = Math.max(5, sides);
    const rings = [];
    for (let r = 0; r <= domeRings; r += 1) {
      const t = (r / domeRings) * (Math.PI / 2);
      const radius = DOME_R * Math.cos(t);
      const y = CUP_TOP - 0.0004 + (DOME_TOP - CUP_TOP + 0.0004) * Math.sin(t);
      rings.push(
        Array.from({ length: n + 1 }, (_, s) => {
          const a = (s / n) * Math.PI * 2;
          return push(
            [Math.cos(a) * radius, y, Math.sin(a) * radius],
            SILK,
            uvIn(1, 0.05 + 0.9 * (s / n), 0.05 + 0.9 * (r / domeRings)),
            [Math.cos(a) * Math.cos(t), Math.sin(t) + 0.5, Math.sin(a) * Math.cos(t)],
            { ray: 1, bud: [Math.cos(a) * radius * 0.7, CUP_TOP + (y - CUP_TOP) * 0.3, Math.sin(a) * radius * 0.7], budColour: BUD },
          );
        }),
      );
    }
    stitch(rings, true);
  }
  for (let c = 0; c < cards; c += 1) {
    const a = (c / cards) * Math.PI;
    const ax = Math.cos(a);
    const az = Math.sin(a);
    // Without a cup (the coarsest band) the cards reach down to the stalk and
    // carry the cup's colour at their foot.
    const foot = sides > 0 ? CUP_TOP - 0.0008 : 0.0008;
    const footColour = sides > 0 ? SILK : CUP_PROFILE[2].colour;
    const corner = (s, t) =>
      push([s * BRUSH_HALF * ax, t ? BRUSH_TOP + 0.0004 : foot, s * BRUSH_HALF * az], t ? SILK : footColour, uvIn(0, (s + 1) / 2, t), [-az * 0.4, 1, ax * 0.4], {
        ray: 1,
        bud: [s * 0.0018 * ax, t ? CUP_TOP + 0.0012 : foot, s * 0.0018 * az],
        budColour: BUD,
      });
    quad(corner(-1, 0), corner(1, 0), corner(1, 1), corner(-1, 1));
  }
  const h = PUFF_HALF;
  const square = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => uvIn(2, u, v));
  const puffQuad = (points) => quad(...points.map((p, i) => push(p, PUFF, square[i], [p[0], 1 * h, p[2]], { head: 1 })));
  const upright = puff === 3 ? 3 : puff;
  for (let c = 0; c < upright; c += 1) {
    const a = (c / upright) * Math.PI;
    const x = Math.cos(a) * h;
    const z = Math.sin(a) * h;
    puffQuad([[-x, PUFF_CENTRE - h, -z], [x, PUFF_CENTRE - h, z], [x, PUFF_CENTRE + h, z], [-x, PUFF_CENTRE + h, -z]]);
  }
  if (puff > 1) puffQuad([[-h, PUFF_CENTRE, h], [h, PUFF_CENTRE, h], [h, PUFF_CENTRE, -h], [-h, PUFF_CENTRE, -h]]);
  const geometry = finishGeometry({
    positions: b.positions,
    colors: b.colors,
    indices: b.indices,
    normals: b.normals,
    uvs: b.uvs,
    userData: { organ: 'antennaria-head', sides, bands, domeRings, cards, puff },
  });
  geometry.setAttribute('magnusRay', new THREE.Float32BufferAttribute(b.ray, 1));
  geometry.setAttribute('magnusHead', new THREE.Float32BufferAttribute(b.head, 1));
  geometry.setAttribute('magnusBudPos', new THREE.Float32BufferAttribute(b.budPositions, 3));
  geometry.setAttribute('magnusBudColor', new THREE.Float32BufferAttribute(b.budColors, 3));
  return geometry;
}
