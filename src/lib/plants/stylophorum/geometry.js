import * as THREE from 'three';

import { finishGeometry } from '../../organ-geometry.js';
import { makeBasisQuaternion, vector } from '../../plant-transforms.js';

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = THREE.MathUtils.smoothstep;
const hash = (a, b = 0) => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/* ---------------------------------------------------------------- leaf */

/** Total downward bend of a leaf card from base to tip (radians). */
const LEAF_ARCH = 1.15;
const PATH_STEPS = 24;

/**
 * The centre line of the arched leaf card in unit length: y runs along the
 * starting direction, z toward the upper side. `arch` scales the bend.
 */
export function leafPath(t, arch = 1) {
  let y = 0;
  let z = 0;
  const n = Math.max(1, Math.round(t * PATH_STEPS));
  const step = t / n;
  for (let i = 0; i < n; i += 1) {
    const u = (i + 0.5) * step;
    const a = -LEAF_ARCH * arch * Math.pow(u, 1.5);
    y += Math.cos(a) * step;
    z += Math.sin(a) * step;
  }
  return { y, z };
}

/** Share of each card that is bare stalk below the blade. */
export const PETIOLE_SHARE = 0.1;
/** Blade outlines side by side on the plate. */
export const LEAF_VARIANTS = 4;

/** How a fallen leaf is crumpled, in card units. The shader and `leafVertices` share these. */
export const CRUMPLE = Object.freeze({ ripple: 0.25, rippleY: 11, rippleX: 8, edge: 0.5, pinch: 0.3, pinchY: 7 });

const UP = new THREE.Vector3(0, 1, 0);

/** The instance matrix of one leaf card. The renderer and `leafVertices` both use it. */
export function leafMatrix(leaf, detailScale = 1) {
  const direction = vector(leaf.direction, UP).normalize();
  const normal = vector(leaf.normal, new THREE.Vector3(0, 0, 1)).normalize();
  const quaternion = makeBasisQuaternion(direction, normal);
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(UP, leaf.roll));
  const length = leaf.lengthM * detailScale;
  // z carries the arch.
  return new THREE.Matrix4().compose(
    vector(leaf.position),
    quaternion,
    new THREE.Vector3(leaf.widthM * detailScale, length, length * (leaf.arch ?? 1)),
  );
}

let cardPositions = null;

/** Where the drawn vertices of one leaf card end up, crumple included. */
export function leafVertices(leaf) {
  cardPositions ??= createPoppyLeafGeometry().getAttribute('position');
  const matrix = leafMatrix(leaf);
  return Array.from({ length: cardPositions.count }, (_, i) => {
    let x = cardPositions.getX(i);
    const y = cardPositions.getY(i);
    let z = cardPositions.getZ(i);
    if (leaf.litter) {
      z += CRUMPLE.ripple * Math.sin(y * CRUMPLE.rippleY + x * CRUMPLE.rippleX) + CRUMPLE.edge * x * x;
      x *= 1 - CRUMPLE.pinch * Math.abs(Math.sin(y * CRUMPLE.pinchY));
    }
    return new THREE.Vector3(x, y, z).applyMatrix4(matrix);
  });
}

/**
 * One arched card (width 1, length 1, rooted at the origin). UVs sit in the
 * first cell of the plate; the renderer shifts them to the leaf's outline.
 */
export function createPoppyLeafGeometry({ rows = [0, 0.2, 0.42, 0.62, 0.81, 1] } = {}) {
  const positions = [];
  const uvs = [];
  const indices = [];
  for (const t of rows) {
    const p = leafPath(t);
    for (const [i, x] of [-0.5, 0, 0.5].entries()) {
      // The two halves lift a little from the midrib.
      const lift = i === 1 ? 0 : 0.035 * smooth(t, 0.3, 0.55);
      positions.push(x, p.y, p.z + lift);
      uvs.push((x + 0.5) / LEAF_VARIANTS, t);
    }
  }
  for (let r = 0; r < rows.length - 1; r += 1) {
    const a = r * 3;
    const b = a + 3;
    for (const k of [0, 1]) indices.push(a + k, a + k + 1, b + k + 1, a + k, b + k + 1, b + k);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  geometry.userData = { organ: 'stylophorum-leaf' };
  return geometry;
}

// Lobes in blade units: width 1 (x from -0.5 to 0.5), length 1.54.
// [base y, tip x, tip y, half width]. Each outline is irregular: two or three
// lobes a side and a broad three-part end lobe, joined by a web along the midrib.
const BLADE_LENGTH = 1.54;
const OUTLINES = [
  [
    [0.14, 0.3, 0.27, 0.085], [0.18, -0.34, 0.33, 0.095],
    [0.4, 0.45, 0.66, 0.15], [0.47, -0.43, 0.77, 0.145],
    [0.82, 0.42, 1.1, 0.15], [0.9, -0.4, 1.15, 0.14],
    [1.02, 0.25, 1.36, 0.12], [1.04, -0.23, 1.39, 0.115], [0.9, 0.01, 1.5, 0.17],
  ],
  [
    [0.2, 0.36, 0.38, 0.11], [0.12, -0.27, 0.24, 0.08],
    [0.55, 0.43, 0.9, 0.155], [0.42, -0.46, 0.67, 0.14],
    [0.93, 0.34, 1.23, 0.125], [0.82, -0.44, 1.06, 0.15],
    [1.05, 0.2, 1.4, 0.11], [1.0, -0.27, 1.33, 0.12], [0.9, -0.02, 1.51, 0.165],
  ],
  [
    [0.16, 0.25, 0.3, 0.075], [0.22, -0.3, 0.36, 0.085],
    [0.38, 0.46, 0.6, 0.135], [0.5, -0.44, 0.8, 0.16],
    [0.74, 0.46, 0.99, 0.135], [0.96, -0.34, 1.24, 0.125],
    [0.98, 0.31, 1.3, 0.135], [1.08, -0.16, 1.45, 0.11], [0.92, 0.04, 1.49, 0.16],
  ],
  // The small leaf under the flowers: a whole blade with three broad points a side.
  [
    [0.2, 0.3, 0.45, 0.16], [0.22, -0.3, 0.45, 0.16],
    [0.55, 0.36, 0.9, 0.19], [0.55, -0.36, 0.9, 0.19],
    [0.5, 0.0, 1.47, 0.27],
  ],
];
const WEB_END = 1.24;

/** Blade sample: signed distance inside (blade units) and vein strength. */
function blade(x, y, lobes) {
  let inside = -1;
  let vein = 0;
  for (const [n, [by, tx, ty, half]] of lobes.entries()) {
    const dx = tx;
    const dy = ty - by;
    const len = Math.hypot(dx, dy);
    const t = ((x * dx) + (y - by) * dy) / (len * len);
    const across = ((x * dy) - (y - by) * dx) / len;
    const c = clamp01(t);
    // A little narrower at the web, broad and blunt outward.
    const profile = (0.62 + 0.38 * smooth(c, 0.15, 0.65)) * Math.sqrt(Math.max(0, 1 - Math.pow(c, 4)));
    // Wavy edge of rounded teeth.
    const teeth = 1 + 0.34 * (Math.pow(Math.abs(Math.sin(c * len * 14 + n * 1.7)), 0.6) - 0.6) * smooth(c, 0.25, 0.45);
    const d = t < 0 || t > 1.02 ? -1 : half * profile * teeth - Math.abs(across);
    inside = Math.max(inside, d);
    if (d > 0) vein = Math.max(vein, (1 - smooth(Math.abs(across), 0.004, 0.02)) * (1 - 0.55 * c));
  }
  if (y >= 0 && y < WEB_END) {
    // The web: blade tissue that joins the lobes along the midrib.
    const web = (0.03 + 0.105 * smooth(y, 0.05, 0.55)) * (1 + 0.14 * Math.sin(y * 17));
    inside = Math.max(inside, web - Math.abs(x));
    vein = Math.max(vein, 1 - smooth(Math.abs(x), 0.008, 0.03));
  }
  return { inside, vein };
}

/** One cell per blade outline, on a short stalk. Neutral grey; the instance colour sets the hue. */
export function createPoppyLeafPlate({ cell = 384, height = 640 } = {}) {
  const width = cell * LEAF_VARIANTS;
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    const v = (y + 0.5) / height;
    for (let x = 0; x < width; x += 1) {
      const which = Math.floor(x / cell);
      const across = (x - which * cell + 0.5) / cell - 0.5;
      let inside;
      let shade = 0.8;
      if (v < PETIOLE_SHARE) {
        inside = 0.022 + 0.012 * (1 - v / PETIOLE_SHARE) - Math.abs(across);
        shade = 0.97;
      } else {
        const by = ((v - PETIOLE_SHARE) / (1 - PETIOLE_SHARE)) * BLADE_LENGTH;
        const s = blade(across, by, OUTLINES[which]);
        inside = s.inside;
        shade = 0.8 * (0.98 + 0.02 * hash(x >> 3, y >> 3));
        // Clear pale veins.
        shade += (1 - shade) * s.vein;
      }
      const index = (y * width + x) * 4;
      const value = Math.round(clamp01(shade) * 255);
      data[index] = value;
      data[index + 1] = value;
      data[index + 2] = value;
      data[index + 3] = Math.round(clamp01(0.5 + inside * cell * 0.7) * 255);
    }
  }
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  texture.name = 'Stylophorum_LeafPlate';
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/* --------------------------------------------------- flower, bud, pod */

/** Which stage a vertex belongs to; the shader hides the others. */
export const PART = Object.freeze({ flower: 0, bud: 1, pod: 2, split: 3 });

/** The drawn width of an open flower at unit scale. */
export const FLOWER_DRAWN_DIAMETER_M = 0.044;
const R = FLOWER_DRAWN_DIAMETER_M / 2;

const C = (hex) => new THREE.Color(hex);
const PETAL = C(0xffd800);
const PETAL_BASE = C(0xfbbc00);
const PETAL_EDGE = C(0xffe333);
const PETAL_VEIN = C(0xe89600);
const STAMEN = C(0xffac00);
const ANTHER = C(0xffc61a);
const BUD = C(0xc2d060);
const HAIR = C(0xdde3b4);
const POD = C(0x96ab7c);
const BEAK = C(0x4a4a2c);
const VALVE = C(0xa9a05c);
const SEED = C(0x3a2a1c);

function builder() {
  const b = { positions: [], colors: [], indices: [], parts: [], closed: [] };
  b.v = (p, colour, part, closed = p) => {
    b.positions.push(p[0], p[1], p[2]);
    b.colors.push(colour.r, colour.g, colour.b);
    b.parts.push(part);
    b.closed.push(closed[0], closed[1], closed[2]);
    return b.parts.length - 1;
  };
  b.tri = (i, j, k) => b.indices.push(i, j, k);
  return b;
}

/** Four broad rounded petals in a shallow cup, overlapping near the centre with a notch between each pair, so they read as a cross. */
function petals(b, stations) {
  const rows = stations.length - 1;
  const columns = rows > 3 ? 6 : 4;
  for (let k = 0; k < 4; k += 1) {
    const angle = (k * Math.PI) / 2;
    const ax = [Math.cos(angle), Math.sin(angle)];
    const side = [-ax[1], ax[0]];
    // One opposite pair lies just over the other where the petals overlap.
    const lift = k % 2 ? 0.0009 : 0;
    const grid = [];
    for (let i = 0; i <= rows; i += 1) {
      const s = stations[i];
      const line = [];
      for (let j = 0; j <= columns; j += 1) {
        const w = (j / columns) * 2 - 1;
        const half = i === 0 ? 0.0022 : 0.0112 * Math.sin(Math.PI * s * 0.6);
        // Rounded outer edge: the corners fall short of the middle.
        // The outer edge waves a little.
        const edge = 1 - 0.48 * (1 - Math.sqrt(1 - 0.86 * w * w)) + 0.03 * Math.sin(w * 3 * Math.PI + k) * (1 - w * w) * Math.pow(s, 4);
        const r = 0.002 + (R * edge - 0.002) * s;
        // Each petal is cupped across its width and crinkled toward the edge.
        const crinkle = 0.0013 * Math.sin(w * 3 * Math.PI + k * 1.7) * s * s;
        const y = 0.0015 + 0.0042 * Math.pow(r / R, 2) + 0.001 * w * w * s + crinkle + lift;
        const p = [ax[0] * r + side[0] * w * half, y, ax[1] * r + side[1] * w * half];
        // Where a fading petal goes: narrower and hanging below the centre.
        const closed = [ax[0] * r * 0.7 + side[0] * w * half * 0.65, 0.002 - 0.012 * Math.pow(r / R, 2) + lift, ax[1] * r * 0.7 + side[1] * w * half * 0.65];
        // Deeper at the heart, paler at the rim, with fine veins fanning out from the base.
        const colour = PETAL_BASE.clone().lerp(PETAL, clamp01(s * 1.6)).lerp(PETAL_EDGE, clamp01((s - 0.6) * 2.2));
        if (j % 2 === 1 && i < rows) colour.lerp(PETAL_VEIN, 0.85 * clamp01(1 - s * 0.55));
        // A shaded margin down both sides keeps the four petals apart at a distance.
        if (j === 0 || j === columns) colour.lerp(PETAL_VEIN, 0.75);
        line.push(b.v(p, colour, PART.flower, closed));
      }
      grid.push(line);
    }
    for (let i = 0; i < rows; i += 1) {
      for (let j = 0; j < columns; j += 1) {
        // The diagonal mirrors across the petal, so no corner triangle folds over.
        const [a, c, e, f] = [grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]];
        if (j < columns / 2) {
          b.tri(a, c, f);
          b.tri(c, e, f);
        } else {
          b.tri(a, e, f);
          b.tri(a, c, e);
        }
      }
    }
  }
}

/** A spike from `from` to `to`, a three-sided pyramid. */
function spike(b, from, to, radius, colour, tipColour, part) {
  const d = new THREE.Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]).normalize();
  const u = new THREE.Vector3(d.z, 0, -d.x);
  if (u.lengthSq() < 1e-6) u.set(1, 0, 0);
  u.normalize();
  const w = new THREE.Vector3().crossVectors(d, u);
  const base = [0, 1, 2].map((k) => {
    const a = (k / 3) * Math.PI * 2;
    const p = [0, 1, 2].map((n) => from[n] + (u.getComponent(n) * Math.cos(a) + w.getComponent(n) * Math.sin(a)) * radius);
    return b.v(p, colour, part, [p[0] * 0.3, p[1], p[2] * 0.3]);
  });
  const tip = b.v(to, tipColour, part, [to[0] * 0.3, to[1], to[2] * 0.3]);
  for (let k = 0; k < 3; k += 1) b.tri(base[k], base[(k + 1) % 3], tip);
}

/** A round, dense ball of orange-yellow stamens at the heart of the flower. */
function centre(b, anthers) {
  const radius = 0.0058;
  const lift = 0.0052;
  const golden = 2.399963;
  lathe(b, [[lift - radius * 0.8, radius * 0.6], [lift, radius * 0.82], [lift + radius * 0.6, radius * 0.6], [lift + radius * 0.86, 0.0005]], anthers > 20 ? 8 : 5, () => STAMEN, PART.flower);
  for (let k = 0; k < anthers; k += 1) {
    // Points spread evenly over the upper part of the ball, each a short blunt knob.
    const up = 1 - 1.35 * ((k + 0.5) / anthers);
    const ring = Math.sqrt(1 - up * up);
    const out = [Math.cos(k * golden) * ring, up, Math.sin(k * golden) * ring];
    const at = (r) => [out[0] * r, lift + out[1] * r, out[2] * r];
    spike(b, at(radius * 0.7), at(radius * (1.07 + 0.08 * hash(k, 5))), anthers > 20 ? 0.0012 : 0.0024, ANTHER, ANTHER, PART.flower);
  }
}

/** A lathe along +Y. `profile` is [y, radius] pairs from base to tip. */
function lathe(b, profile, sides, colourAt, part) {
  const rings = profile.map(([y, r], i) =>
    Array.from({ length: sides }, (_, s) => {
      const a = (s / sides) * Math.PI * 2;
      return b.v([Math.cos(a) * r, y, Math.sin(a) * r], colourAt(i, s), part);
    }),
  );
  for (let i = 0; i < rings.length - 1; i += 1) {
    for (let s = 0; s < sides; s += 1) {
      const n = (s + 1) % sides;
      b.tri(rings[i][s], rings[i + 1][s], rings[i + 1][n]);
      b.tri(rings[i][s], rings[i + 1][n], rings[i][n]);
    }
  }
}

function bristles(b, count, length, radius, y0, y1, part) {
  for (let k = 0; k < count; k += 1) {
    const t = (k + 0.5) / count;
    const a = k * 2.399963;
    const y = y0 + (y1 - y0) * t;
    const r = radius * Math.sin(Math.PI * (0.15 + 0.7 * t));
    spike(b, [Math.cos(a) * r, y, Math.sin(a) * r], [Math.cos(a) * (r + length), y + length * 0.6, Math.sin(a) * (r + length)], 0.00035, part === PART.bud ? HAIR : POD, HAIR, part);
  }
}

function valves(b, segments) {
  for (let k = 0; k < 4; k += 1) {
    const a = (k / 4) * Math.PI * 2;
    const ax = [Math.cos(a), Math.sin(a)];
    let y = 0.004;
    let r = 0.0012;
    let prev = null;
    for (let i = 0; i <= segments; i += 1) {
      const s = i / segments;
      const half = 0.0028 * Math.sin(Math.PI * (0.12 + 0.8 * s));
      const row = [-1, 1].map((w) => b.v([ax[0] * r - ax[1] * w * half, y, ax[1] * r + ax[0] * w * half], VALVE, PART.split));
      if (prev) {
        b.tri(prev[0], row[0], row[1]);
        b.tri(prev[0], row[1], prev[1]);
      }
      prev = row;
      // Curls back as it goes.
      const bend = 1.3 * s * s;
      r += (0.022 / segments) * Math.sin(0.15 + bend);
      y += (0.022 / segments) * Math.cos(0.15 + bend);
    }
  }
  for (let k = 0; k < 4; k += 1) {
    const a = k * 1.7 + 0.5;
    spike(b, [Math.cos(a) * 0.001, 0.007 + 0.002 * k, Math.sin(a) * 0.001], [Math.cos(a) * 0.003, 0.008 + 0.002 * k, Math.sin(a) * 0.003], 0.001, SEED, SEED, PART.split);
  }
}

/**
 * Flower, bud, pod and split pod in one geometry, authored in metres with +Y
 * along the organ's axis from its stalk tip. `detail` 0 near, 1 and 2 coarse.
 */
export function createPoppyHeadGeometry({ detail = 0 } = {}) {
  const b = builder();
  // Stations along a petal, closer together toward the rounded tip.
  petals(b, [[0, 0.24, 0.48, 0.7, 0.87, 1], [0, 0.45, 0.8, 1], [0, 0.65, 1]][detail]);
  centre(b, [46, 14, 6][detail]);
  const sides = [7, 5, 4][detail];
  // Bud: an egg about 0.7 in long, fuzzy.
  const budProfile = detail === 2
    ? [[0, 0.001], [0.007, 0.0062], [0.018, 0.0008]]
    : [[0, 0.001], [0.003, 0.0052], [0.008, 0.0066], [0.013, 0.0048], [0.018, 0.0008]];
  lathe(b, budProfile, sides, (i, s) => ((i + s) % 3 === 0 ? BUD.clone().lerp(HAIR, 0.5) : BUD), PART.bud);
  if (detail === 0) bristles(b, 18, 0.0026, 0.0062, 0.002, 0.016, PART.bud);
  // Pod: a spindle about 1 in by 0.4 in with a short dark beak.
  const podProfile = detail === 2
    ? [[0, 0.001], [0.011, 0.0052], [0.027, 0.0005]]
    : [[0, 0.001], [0.004, 0.0042], [0.01, 0.0052], [0.017, 0.0044], [0.022, 0.0018], [0.027, 0.0006]];
  lathe(b, podProfile, sides, (i, s) => (i >= podProfile.length - 1 ? BEAK : (i + s) % 4 === 0 ? POD.clone().lerp(HAIR, 0.2) : POD), PART.pod);
  if (detail === 0) bristles(b, 22, 0.0022, 0.005, 0.002, 0.021, PART.pod);
  valves(b, [5, 3, 2][detail]);
  const geometry = finishGeometry({
    positions: b.positions,
    colors: b.colors,
    indices: b.indices,
    userData: { organ: 'stylophorum-head', detail, unitDiameter: FLOWER_DRAWN_DIAMETER_M },
  });
  geometry.setAttribute('poppyPart', new THREE.Float32BufferAttribute(b.parts, 1));
  geometry.setAttribute('poppyClosed', new THREE.Float32BufferAttribute(b.closed, 3));
  return geometry;
}
