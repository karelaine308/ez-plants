import * as THREE from 'three';

import { finishGeometry, validatePositiveInteger } from '../../organ-geometry.js';

const clamp01 = (value) => Math.max(0, Math.min(1, value));
const smooth = THREE.MathUtils.smoothstep;

/** Deterministic hash in [0, 1) for texture grain and layout. */
function hash2(x, y, salt = 0) {
  const value = Math.sin(x * 127.1 + y * 311.7 + salt * 74.7) * 43758.5453;
  return value - Math.floor(value);
}

function finishTexture(data, width, height, name, colorSpace) {
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  texture.name = name;
  texture.colorSpace = colorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Leaves of the sprig plate as [start height on the axis, tip u offset, tip v], with u
 * across the card and v up it: four opposite pairs, shorter toward the tip, and one end leaf.
 */
const SPRIG_LEAVES = Object.freeze([
  ...[[0.02, 0.29, 0.44], [0.24, 0.2, 0.63], [0.44, 0.12, 0.8], [0.62, 0.055, 0.91]].flatMap(([y, du, v]) => [
    [y, -du, v],
    [y + 0.015, du, v + 0.015],
  ]),
  [0.62, 0, 0.995],
]);

/**
 * Procedural leaf plate for slender mountain mint: a short sprig, a thin central axis
 * carrying narrow, smooth-edged leaves in opposite pairs, all inside the upright triangle
 * of `createNeedleTriangleGeometry` (base at v = 0, point at v = 1). On the card as the
 * renderer scales it a leaf is about 3 mm wide. Neutral so instance colour sets the green.
 */
export function createNeedleLeafTexture({ width = 256, height = 256 } = {}) {
  validatePositiveInteger(width, 'width');
  validatePositiveInteger(height, 'height');
  const data = new Uint8Array(width * height * 4);
  const aa = 0.8 / width;
  for (let y = 0; y < height; y += 1) {
    const v = (y + 0.5) / height;
    for (let x = 0; x < width; x += 1) {
      const u = (x + 0.5) / width - 0.5;
      // The axis.
      let alpha = v < 0.66 ? 1 - smooth(Math.abs(u), 0.008 - aa, 0.008 + aa) : 0;
      let shade = 0.68;
      for (let k = 0; k < SPRIG_LEAVES.length; k += 1) {
        const [y0, tu, tv] = SPRIG_LEAVES[k];
        const dy = tv - y0;
        const s = clamp01((u * tu + (v - y0) * dy) / (tu * tu + dy * dy));
        const d = Math.hypot(u - tu * s, v - y0 - dy * s);
        const half = 0.026 * Math.pow(Math.sin(Math.PI * clamp01(0.04 + 0.95 * s)), 0.55);
        const a = 1 - smooth(d, half - aa, half + aa);
        if (a > 0.02 && a >= alpha * 0.6) {
          alpha = Math.max(alpha, a);
          const midrib = 1 - smooth(d, 0.002, 0.007);
          const tone = 0.8 + 0.14 * hash2(k, 3, 41);
          shade = (tone + 0.12 * midrib) * (0.96 + 0.04 * hash2(x, y, 43));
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
  const texture = finishTexture(data, width, height, 'Pycnanthemum_NeedleSprig', THREE.SRGBColorSpace);
  dilate(data, width, height, 3);
  // Thin leaves would vanish at the alpha test in plain mip levels.
  texture.mipmaps = buildMipmaps(data, width, height, LEAF_ALPHA_TEST);
  texture.generateMipmaps = false;
  texture.anisotropy = 4;
  return texture;
}

/**
 * A leaf sprig as ONE triangle: the wide edge at the stem end (y = 0), the point at
 * y = 1, in the unit frame of a leaf card (width 1, length 1). The lower pairs of the
 * plate are the longest, so all of them lie inside it.
 */
export function createNeedleTriangleGeometry() {
  const geometry = new THREE.BufferGeometry();
  const verts = [-0.5, 0, 0, 0.5, 0, 0, 0, 1, 0];
  const normals = [];
  for (let i = 0; i < 3; i += 1) {
    const n = new THREE.Vector3(0, 0, 1).add(new THREE.Vector3(verts[i * 3], verts[i * 3 + 1] * 0.5, verts[i * 3 + 2])).normalize();
    normals.push(n.x, n.y, n.z);
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2));
  geometry.setIndex([0, 1, 2]);
  geometry.computeBoundingSphere();
  return geometry;
}

/* ------------------------------------------------------------------ *
 * The cluster plate
 * ------------------------------------------------------------------ */

/** Plate pixels per layout unit of the original 1024 x 256 plate: 2 keeps the flower edges crisp up close. */
const S = 2;
export const ATLAS_WIDTH = 1024 * S;
export const ATLAS_HEIGHT = 256 * S;
const rect = (...r) => Object.freeze(r.map((value) => value * S));
/** Pixel rectangles of the plate cells: [x0, y0, x1, y1], y up from the bottom of the plate. */
export const CELL_TOP = rect(0, 0, 256, 256);
export const CELL_SIDE = rect(256, 0, 512, 128);
export const CELL_SIDE_B = rect(256, 128, 512, 256);
export const CELL_BRACT = rect(520, 0, 584, 192);
/** Eight cells, each one painted ball with its own small flowers, for the real 3D ball tufts. */
export const BALL_CELL = 96 * S;
export const CELL_BALLS = Object.freeze(
  Array.from({ length: 8 }, (_, i) => {
    const x0 = 640 * S + (i % 4) * BALL_CELL;
    const y0 = Math.floor(i / 4) * BALL_CELL;
    return Object.freeze([x0, y0, x0 + BALL_CELL, y0 + BALL_CELL]);
  }),
);

/** Alpha test of the cluster materials; the ball plate's mip levels keep their coverage at it. */
export const CLUSTER_ALPHA_TEST = 0.55;
/** The leaf material's alpha test (the shared default for a mapped leaf). */
const LEAF_ALPHA_TEST = 0.5;

/** Ball plate colours (sRGB 0-1): pale gray-green hairy calyx and bracts (eyeballed from the owner's and reviewer's reading of photos). */
const BALL = [0.66, 0.74, 0.56];
const FORK = [0.42, 0.5, 0.33];
const BRACT = [0.5, 0.62, 0.32];

/**
 * Layout of one painted ball in cell coordinates (cell width = 1, y up).
 * Radii are in cluster-diameter units. A button with its rim of calyx tips is at
 * most 2 x 0.038 x 1.12 = 0.085, so on the largest cluster (3.7 in) it is at most
 * 8 mm wide, the top of the flora's 3 to 8 mm (NYBG); on a typical one 6 to 7 mm.
 */
export const BALL_RADIUS = 0.038;
export const BALL_RADIUS_MIN = 0.032;
/** Largest radius factor of a ball's pointed rim (spikyRadius). */
export const BALL_RIM = 1.12;
/** Drawn face of one flower (upper lip tip to lower lip tip), in cluster diameters: 3 to 4 mm. */
const FLOWER_MIN = 0.038;
const FLOWER_MAX = 0.046;

/** Small seeded generator so the painted layouts are fixed but irregular. */
function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Dense, irregular scatter of balls over a disc (cell width = 1). Rejection sampled, no rings. */
function topLayout() {
  const rng = makeRng(9171);
  const balls = [];
  for (let attempt = 0; attempt < 60000 && balls.length < 66; attempt += 1) {
    const a = rng() * Math.PI * 2;
    const rr = 0.395 * Math.sqrt(rng());
    const r = BALL_RADIUS_MIN + (BALL_RADIUS - BALL_RADIUS_MIN) * Math.pow(rng(), 0.8);
    const x = 0.5 + Math.cos(a) * rr;
    const y = 0.5 + Math.sin(a) * rr * 0.94;
    const fits = balls.every((o) => Math.hypot(o.x - x, o.y - y) > 0.93 * (o.r + r));
    if (fits) balls.push({ x, y, r, tone: 0.86 + 0.24 * rng() });
  }
  return balls;
}

/** Balls seen from the side at uneven heights (a low dome with jitter), for one side cell. */
function sideLayout(seed) {
  const rng = makeRng(seed);
  const balls = [];
  const count = 13;
  for (let i = 0; i < count; i += 1) {
    const x = 0.12 + 0.76 * ((i + 0.15 + 0.7 * rng()) / count);
    const dome = 1 - Math.pow(Math.abs(x - 0.5) * 2, 1.6);
    const y = 0.22 + 0.08 * dome + 0.1 * rng();
    const r = BALL_RADIUS_MIN + (BALL_RADIUS - BALL_RADIUS_MIN) * rng();
    balls.push({ x, y, r, tone: 0.86 + 0.24 * rng() });
  }
  return balls.sort((p, q) => p.y - q.y);
}

/**
 * Ragged rim of a ball: about 18 pointed bract and calyx tips of unequal height
 * (radius factor 1.0 to 1.2), so the edge is bristly and not a regular scallop.
 */
function spikyRadius(angle, ballId) {
  const bins = 14;
  const f = (angle / (Math.PI * 2) + 1) * bins + hash2(ballId, 7, 1) * bins;
  const i = Math.floor(f);
  const t = f - i;
  const tip = 0.35 + 0.65 * hash2(i % bins, ballId, 5);
  const tri = 1 - Math.abs(t - 0.5) * 2;
  return 0.94 + (BALL_RIM - 0.94) * tip * Math.pow(tri, 1.6);
}

/** Give empty texels the colour of their painted neighbours, so filtering never pulls in black. */
function dilate(data, width, height, passes) {
  let filled = new Uint8Array(width * height);
  for (let i = 0; i < filled.length; i += 1) filled[i] = data[i * 4 + 3] > 0 ? 1 : 0;
  for (let pass = 0; pass < passes; pass += 1) {
    const next = filled.slice();
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const i = y * width + x;
        if (filled[i]) continue;
        for (let side = 0; side < 4; side += 1) {
          const j = side === 0 ? (x > 0 ? i - 1 : -1) : side === 1 ? (x < width - 1 ? i + 1 : -1) : side === 2 ? i - width : i + width;
          if (j < 0 || j >= filled.length || !filled[j]) continue;
          data[i * 4] = data[j * 4];
          data[i * 4 + 1] = data[j * 4 + 1];
          data[i * 4 + 2] = data[j * 4 + 2];
          next[i] = 1;
          break;
        }
      }
    }
    filled = next;
  }
}

/**
 * Own mip chain. Colour is averaged by alpha weight, so empty texels never gray
 * or darken it (the flowers stay white far away). With `cutoff` (the material's
 * alpha test), each level's alpha is rescaled so the share of texels that pass
 * matches the full plate, and the balls do not thin out with distance.
 */
function buildMipmaps(base, width, height, cutoff = null) {
  const passing = (data, scale) => {
    let n = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] * scale >= cutoff * 255) n += 1;
    return n / (data.length / 4);
  };
  const target = cutoff === null ? 0 : passing(base, 1);
  const levels = [{ data: base, width, height }];
  let source = { data: base, width, height };
  while (source.width > 1 || source.height > 1) {
    const w = Math.max(1, source.width >> 1);
    const h = Math.max(1, source.height >> 1);
    const data = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const sum = [0, 0, 0];
        let alpha = 0;
        for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
          const sx = Math.min(source.width - 1, x * 2 + dx);
          const sy = Math.min(source.height - 1, y * 2 + dy);
          const j = (sy * source.width + sx) * 4;
          const a = source.data[j + 3];
          alpha += a;
          for (let c = 0; c < 3; c += 1) sum[c] += source.data[j + c] * a;
        }
        const i = (y * w + x) * 4;
        for (let c = 0; c < 3; c += 1) data[i + c] = alpha > 0 ? Math.round(sum[c] / alpha) : 0;
        data[i + 3] = Math.round(alpha / 4);
      }
    }
    dilate(data, w, h, 2);
    source = { data, width: w, height: h };
    let out = data;
    if (cutoff !== null) {
      let low = 0.5;
      let high = 3;
      for (let step = 0; step < 10; step += 1) {
        const mid = (low + high) / 2;
        if (passing(data, mid) < target) low = mid;
        else high = mid;
      }
      out = data.slice();
      for (let i = 3; i < out.length; i += 4) out[i] = Math.min(255, Math.round(data[i] * high));
    }
    levels.push({ data: out, width: w, height: h });
  }
  return levels;
}

/**
 * Paint the cluster plate into two textures that share one atlas layout.
 *
 * Ball plate: RGB colour with alpha, the gray-green heads made of separate small
 * buds and calyx tips, on thin forks, and the narrow green bracts. Flower plate
 * (linear data, not colour): r = the flower's rank 0..1 (a flower shows once the
 * cluster's openness passes its rank, so flowers open and fall one by one),
 * g = pinkish purple (spots, blush and anthers), b = petal shade (darker rim), a = coverage.
 * Flowers live in their own plate so the shader can keep them white whatever
 * stage tint the ball takes.
 */
export function createClusterPlates() {
  const width = ATLAS_WIDTH;
  const height = ATLAS_HEIGHT;
  const ball = new Float32Array(width * height * 4);
  const flower = new Float32Array(width * height * 4);
  let flowerCount = 0;

  // Fill with a neutral ball colour at alpha 0 so mip levels never dim the edges.
  for (let i = 0; i < width * height; i += 1) {
    ball[i * 4] = BALL[0];
    ball[i * 4 + 1] = BALL[1];
    ball[i * 4 + 2] = BALL[2];
  }

  const put = (layer, x, y, rgba) => {
    const px = Math.round(x);
    const py = Math.round(y);
    if (px < 0 || py < 0 || px >= width || py >= height) return;
    const i = (py * width + px) * 4;
    const a = rgba[3];
    if (a <= 0) return;
    const base = layer[i + 3];
    const out = a + base * (1 - a);
    for (let c = 0; c < 3; c += 1) layer[i + c] = (rgba[c] * a + layer[i + c] * base * (1 - a)) / Math.max(1e-6, out);
    layer[i + 3] = out;
  };

  // A filled shape painted by a coverage function over a pixel box (clipped to a cell).
  const paint = (layer, box, coverage, colour, clip) => {
    const [x0, y0, x1, y1] = box;
    const [cx0, cy0, cx1, cy1] = clip ?? [0, 0, width, height];
    for (let y = Math.max(cy0, Math.floor(y0)); y <= Math.min(cy1 - 1, Math.ceil(y1)); y += 1) {
      for (let x = Math.max(cx0, Math.floor(x0)); x <= Math.min(cx1 - 1, Math.ceil(x1)); x += 1) {
        const c = coverage(x + 0.5, y + 0.5);
        if (c <= 0.003) continue;
        const col = colour(x + 0.5, y + 0.5);
        put(layer, x, y, [col[0], col[1], col[2], clamp01(c) * (col[3] ?? 1)]);
      }
    }
  };

  // One head, a small spiky dome: a softly shaded base and many small
  // uneven calyx tips, round where they face the viewer and long and pointed toward the rim,
  // some breaking the outline. Count, turn, squash, tone and warmth differ from head to head.
  const ballShape = (cx, cy, rad, id, tone, clip) => {
    const rng = makeRng(5000 + id * 131);
    const turn = rng() * Math.PI * 2;
    const squash = 0.86 + 0.14 * rng();
    const lean = rng() * Math.PI;
    const size = tone * (0.93 + 0.12 * rng());
    const warm = (rng() - 0.5) * 0.05;
    // Head-local offset of a pixel, with the squash taken out.
    const unsquash = (px, py) => {
      const u = (px - cx) * Math.cos(lean) + (py - cy) * Math.sin(lean);
      const v = (-(px - cx) * Math.sin(lean) + (py - cy) * Math.cos(lean)) / squash;
      return [u * Math.cos(lean) - v * Math.sin(lean), u * Math.sin(lean) + v * Math.cos(lean)];
    };
    // Dome light from above: lit upper side, darker lower rim.
    const light = (px, py) => {
      const nx = (px - cx) / rad;
      const ny = (py - cy) / rad;
      const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      const facing = clamp01(-0.2 * nx + 0.68 * ny + 0.7 * nz);
      return 0.82 + 0.25 * facing;
    };
    const shaded = (k) => [clamp01(BALL[0] * k * (1 + warm)), clamp01(BALL[1] * k), clamp01(BALL[2] * k * (1 - warm)), 1];
    const reach = rad * 1.4;
    paint(
      ball,
      [cx - reach, cy - reach, cx + reach, cy + reach],
      (px, py) => {
        const [dx, dy] = unsquash(px, py);
        const edge = 0.9 * rad * spikyRadius(Math.atan2(dy, dx), id);
        return 1 - smooth(Math.hypot(dx, dy), edge - 0.8, edge + 0.6);
      },
      (px, py) => shaded(size * 0.93 * light(px, py)),
      clip,
    );
    const count = 30 + Math.floor(rng() * 16);
    for (let i = 0; i < count; i += 1) {
      // A power under one half crowds the tips toward the rim, as on a dome.
      const out = Math.pow((i + 0.3 + 0.6 * rng()) / count, 0.42);
      const a = turn + i * 2.39996 + (rng() - 0.5) * 0.5;
      const dir = a + (rng() - 0.5) * 0.7 * out;
      const long = rad * (0.12 + 0.13 * out) * (0.75 + 0.45 * rng());
      const short = rad * (0.085 + 0.035 * rng()) * (1.1 - 0.35 * out);
      const at = rad * Math.min(out * 0.9, 1.1 - long / rad);
      const bx = cx + Math.cos(a) * at;
      const by = cy + Math.sin(a) * at * squash;
      const pale = 0.9 + 0.26 * rng();
      const co = Math.cos(dir);
      const si = Math.sin(dir);
      const local = (px, py) => [((px - bx) * co + (py - by) * si) / long, (-(px - bx) * si + (py - by) * co) / short];
      paint(
        ball,
        [bx - long - 1, by - long - 1, bx + long + 1, by + long + 1],
        (px, py) => {
          const [u, v] = local(px, py);
          // Round at the inner end, narrowing to a point at the outer end.
          const d = u > 0 ? u + Math.abs(v) : Math.hypot(u, v);
          return 1 - smooth((d - 1) * short, -0.6, 0.6);
        },
        (px, py) => {
          const [u] = local(px, py);
          // Shaded at the root, pale at the point.
          return shaded(size * pale * light(px, py) * (0.9 + 0.2 * clamp01(u * 0.7 + 0.5)));
        },
        clip,
      );
    }
  };

  // A tapering curved branch (quadratic curve) painted as short segments.
  const branch = (ax, ay, cx, cy, bx, by, w0, w1, clip, tint = FORK) => {
    const segs = 14;
    let px = ax;
    let py = ay;
    for (let s = 1; s <= segs; s += 1) {
      const t = s / segs;
      const x = (1 - t) * (1 - t) * ax + 2 * (1 - t) * t * cx + t * t * bx;
      const y = (1 - t) * (1 - t) * ay + 2 * (1 - t) * t * cy + t * t * by;
      const hw = w0 + (w1 - w0) * t;
      const dark = 0.9 + 0.12 * hash2(s, Math.round(ax + bx), 6);
      const vx = x - px;
      const vy = y - py;
      const len2 = Math.max(1e-6, vx * vx + vy * vy);
      paint(
        ball,
        [Math.min(px, x) - hw - 1, Math.min(py, y) - hw - 1, Math.max(px, x) + hw + 1, Math.max(py, y) + hw + 1],
        (qx, qy) => {
          const u = clamp01(((qx - px) * vx + (qy - py) * vy) / len2);
          const d = Math.hypot(px + vx * u - qx, py + vy * u - qy);
          return 1 - smooth(d, hw - 0.7, hw + 0.7);
        },
        () => [tint[0] * dark, tint[1] * dark, tint[2] * dark, 1],
        clip,
      );
      px = x;
      py = y;
    }
  };

  // One two-lipped flower, `len` pixels from the tip of the upper lip to the tip of the lower:
  // an unlobed upper lip, a three-lobed lower lip with purple dots, and two stamens with purple
  // anthers reaching past the upper lip. A darker rim keeps neighbouring flowers separate.
  // `tilt` (0.65 to 1) squashes it along its own axis; `mask` hides it under nearer heads.
  const flowerShape = (cx, cy, len, angle, tilt, rank, mask, clip) => {
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    const sy = len * tilt;
    // Petals as ellipses [x, y, half width, half length, turn], in flower units; the upper lip is +y.
    const petals = [
      [0, 0.25, 0.17, 0.25, 0],
      [0, -0.27, 0.15, 0.24, 0],
      [-0.22, -0.14, 0.12, 0.23, -0.95],
      [0.22, -0.14, 0.12, 0.23, 0.95],
      [0, 0, 0.14, 0.14, 0],
    ];
    // Large spots on the three lobes of the lower lip.
    const dots = [
      [-0.01, -0.3, 0.085],
      [-0.23, -0.16, 0.068],
      [0.23, -0.15, 0.068],
      [0.02, -0.11, 0.055],
    ];
    const anthers = [[-0.17, 0.62], [0.15, 0.66]];
    const reach = len * 0.75;
    const local = (x, y) => [((x - cx) * ca + (y - cy) * sa) / len, (-(x - cx) * sa + (y - cy) * ca) / sy];
    const turned = petals.map(([px, py, rx, ry, turn]) => [px, py, rx, ry, Math.cos(turn), Math.sin(turn)]);
    const petalDistance = (lx, ly) => {
      let best = Infinity;
      for (let i = 0; i < turned.length; i += 1) {
        const [px, py, rx, ry, c, s] = turned[i];
        const u = (lx - px) * c + (ly - py) * s;
        const v = -(lx - px) * s + (ly - py) * c;
        best = Math.min(best, (Math.sqrt((u / rx) ** 2 + (v / ry) ** 2) - 1) * Math.min(rx, ry) * len);
      }
      return best;
    };
    const antherRadius = Math.max(1.4, 0.085 * len);
    const antherDistance = (lx, ly) => {
      let best = Infinity;
      for (let i = 0; i < anthers.length; i += 1) {
        const dx = lx - anthers[i][0];
        const dy = ly - anthers[i][1];
        best = Math.min(best, Math.sqrt(dx * dx + dy * dy) * len - antherRadius);
      }
      return best;
    };
    const filamentDistance = (lx, ly) => {
      let best = Infinity;
      for (let i = 0; i < anthers.length; i += 1) {
        const ax = anthers[i][0];
        const ay = anthers[i][1];
        const u = clamp01((lx * ax + ly * ay) / (ax * ax + ay * ay));
        const dx = lx - ax * u;
        const dy = ly - ay * u;
        best = Math.min(best, Math.sqrt(dx * dx + dy * dy) * len - 0.8);
      }
      return best;
    };
    paint(
      flower,
      [cx - reach, cy - reach, cx + reach, cy + reach],
      (x, y) => {
        const [lx, ly] = local(x, y);
        const d = Math.min(petalDistance(lx, ly), filamentDistance(lx, ly), antherDistance(lx, ly));
        return (1 - smooth(d, -0.6, 0.6)) * mask(x, y);
      },
      (x, y) => {
        const [lx, ly] = local(x, y);
        if (antherDistance(lx, ly) < 0.5) return [rank, 1, 0.95, 1];
        const d = petalDistance(lx, ly);
        const spot = dots.some(([dx, dy, r]) => Math.hypot(lx - dx, ly - dy) * len < Math.max(1, r * len));
        if (spot && d < -0.5) return [rank, 0.94, 0.95, 1];
        // Thin darker rim, then a clean white face with a faint shadow in the throat.
        const rim = d > -1.1 && d < 0.6;
        const throat = 1 - 0.14 * (1 - smooth(Math.hypot(lx, ly), 0.04, 0.16));
        // A pinkish blush over the throat and lower lip, so the colour still shows when small.
        const blush = 0.3 * (1 - smooth(Math.hypot(lx, ly + 0.14), 0.1, 0.34));
        return [rank, blush, (rim ? 0.7 : 1) * throat, 1];
      },
      clip,
    );
    flowerCount += 1;
  };

  // One or two small flowers on about half the buttons (the rest in bud), at the edge of the button and
  // pointing out, so most of the button still shows; hidden where a nearer button covers them.
  const placeFlowers = (balls, toPx, w, rng, clip, view) => {
    balls.forEach((b, id) => {
      const [bx, by] = toPx(b);
      const rad = b.r * w;
      const later = balls
        .slice(id + 1)
        .filter((o) => Math.hypot(o.x - b.x, o.y - b.y) < (o.r + b.r) * 1.6)
        .map((o) => [...toPx(o), o.r * w * 0.6]);
      const mask = (x, y) => {
        let m = 1;
        for (const [ox, oy, orad] of later) m *= smooth(Math.hypot(x - ox, y - oy), orad * 0.9, orad * 1.1);
        return m;
      };
      const pick = rng();
      const n = pick < 0.45 ? 0 : pick < 0.75 ? 1 : 2;
      const turn = rng() * Math.PI * 2;
      for (let f = 0; f < n; f += 1) {
        const a = view === 'top' ? turn + (f / n) * Math.PI * 2 + (rng() - 0.5) * 0.7 : Math.PI * (0.5 + (f - (n - 1) / 2) * 0.55) + (rng() - 0.5) * 0.5;
        const off = rad * (0.68 + 0.24 * rng());
        const len = w * (FLOWER_MIN + (FLOWER_MAX - FLOWER_MIN) * rng());
        // The upper lip points out from the head's centre.
        const angle = a - Math.PI / 2 + (rng() - 0.5) * 0.5;
        const rank = clamp01(0.04 + 0.94 * rng());
        flowerShape(bx + Math.cos(a) * off, by + Math.sin(a) * off, len, angle, 0.65 + 0.35 * rng(), rank, mask, clip);
      }
    });
  };

  // --- Top cell: an irregular, dense patch of balls seen from above ---------
  {
    const [x0, y0, x1, y1] = CELL_TOP;
    const w = x1 - x0;
    const rng = makeRng(331);
    const balls = topLayout();
    const toPx = (b) => [x0 + b.x * w, y0 + b.y * w];
    // Forks in two steps: a few limbs from the centre, then a thin stalk from the nearest limb
    // to each head, so the centre does not fill in as one green patch.
    const mid = [x0 + w * 0.5, y0 + w * 0.5];
    const hubs = Array.from({ length: 7 }, (_, i) => {
      const a = ((i + 0.7 * rng()) / 7) * Math.PI * 2;
      const rr = w * (0.16 + 0.09 * rng());
      return [mid[0] + Math.cos(a) * rr, mid[1] + Math.sin(a) * rr];
    });
    const stalk = (ax, ay, bx, by, w0, w1) => {
      const bend = (rng() - 0.5) * 0.25;
      branch(ax, ay, (ax + bx) / 2 - (by - ay) * bend, (ay + by) / 2 + (bx - ax) * bend, bx, by, w0 * S, w1 * S, CELL_TOP);
    };
    hubs.forEach(([hx, hy]) => stalk(mid[0], mid[1], hx, hy, 0.75, 0.55));
    balls.forEach((b) => {
      const [bx, by] = toPx(b);
      const [hx, hy] = hubs.reduce((near, hub) =>
        Math.hypot(hub[0] - bx, hub[1] - by) < Math.hypot(near[0] - bx, near[1] - by) ? hub : near,
      );
      stalk(hx, hy, bx, by, 0.45, 0.35);
    });
    // Two or three short narrow green bracts under each button, their points showing past it.
    balls.forEach((b) => {
      const [bx, by] = toPx(b);
      const n = 2 + Math.floor(rng() * 2);
      const turn = rng() * Math.PI * 2;
      for (let i = 0; i < n; i += 1) {
        const a = turn + ((i + 0.5 * rng()) / n) * Math.PI * 2;
        const reach = b.r * w * (1.35 + 0.35 * rng());
        const ex = bx + Math.cos(a) * reach;
        const ey = by + Math.sin(a) * reach;
        branch(bx, by, (bx + ex) / 2, (by + ey) / 2, ex, ey, 2 * S, 0.3 * S, CELL_TOP, BRACT);
      }
    });
    // Back to front: farther (smaller y) balls first so nearer ones overlap them.
    balls.sort((p, q) => p.y - q.y);
    balls.forEach((b, id) => {
      const [bx, by] = toPx(b);
      ballShape(bx, by, b.r * w, id, b.tone, CELL_TOP);
    });
    placeFlowers(balls, toPx, w, makeRng(77), CELL_TOP, 'top');
  }

  // --- Two side cells: balls at uneven heights on curved, unequal branches ---
  const paintSide = (cell, seed) => {
    const [x0, y0, x1] = cell;
    const w = x1 - x0;
    const rng = makeRng(seed + 5);
    const balls = sideLayout(seed);
    const toPx = (b) => [x0 + b.x * w, y0 + b.y * w];
    balls.forEach((b) => {
      const [bx, by] = toPx(b);
      const sx = x0 + w * (0.5 + 0.06 * (rng() - 0.5));
      const joint = 0.1 + 0.2 * rng();
      const bend = (rng() - 0.5) * 0.3 * w;
      branch(sx, y0, sx + (bx - sx) * 0.35 + bend, y0 + w * joint, bx, by - b.r * w * 0.2, 0.8 * S, 0.45 * S, cell);
    });
    // Short narrow bracts tucked under each button, pointing out and down.
    balls.forEach((b) => {
      const [bx, by] = toPx(b);
      for (const side of [-1, 1]) {
        const a = -Math.PI / 2 + side * (0.7 + 0.6 * rng());
        const reach = b.r * w * (1.35 + 0.35 * rng());
        const ex = bx + Math.cos(a) * reach;
        const ey = by + Math.sin(a) * reach;
        branch(bx, by, (bx + ex) / 2, (by + ey) / 2, ex, ey, 1.6 * S, 0.3 * S, cell, BRACT);
      }
    });
    // Farther balls (higher in the cell here is nearer the top), lower ones painted first.
    balls.forEach((b, id) => {
      const [bx, by] = toPx(b);
      ballShape(bx, by, b.r * w, 40 + seed + id, b.tone, cell);
    });
    placeFlowers(balls, toPx, w, makeRng(seed + 91), cell, 'side');
  };
  paintSide(CELL_SIDE, 4103);
  paintSide(CELL_SIDE_B, 7919);

  // --- Eight single-ball cells for the real 3D ball tufts ---------------------
  CELL_BALLS.forEach((cell, index) => {
    const rng = makeRng(600 + index * 17);
    const cx = (cell[0] + cell[2]) / 2;
    const cy = (cell[1] + cell[3]) / 2;
    const rad = BALL_CELL * 0.38;
    ballShape(cx, cy, rad, 300 + index, 0.9 + 0.2 * rng(), cell);
    const n = 2 + (index % 2);
    const turn = rng() * Math.PI * 2;
    for (let f = 0; f < n; f += 1) {
      const a = turn + (f / n) * Math.PI * 2 + (rng() - 0.5) * 0.7;
      const off = rad * (0.55 + 0.15 * rng());
      const len = BALL_CELL * (0.38 + 0.06 * rng());
      flowerShape(cx + Math.cos(a) * off, cy + Math.sin(a) * off, len, a - Math.PI / 2, 0.7 + 0.3 * rng(), clamp01(0.04 + 0.94 * rng()), () => 1, cell);
    }
  });

  // --- Bract cell: one narrow green leaf-like bract (base at the bottom) ----
  {
    const [x0, y0, x1, y1] = CELL_BRACT;
    const w = x1 - x0;
    const h = y1 - y0;
    paint(
      ball,
      [x0, y0, x1, y1],
      (x, y) => {
        const v = (y - y0) / h;
        const half = Math.pow(Math.sin(Math.PI * Math.pow(clamp01(v), 0.75)), 0.8) * 0.46 * w;
        const d = Math.abs(x - (x0 + w * 0.5));
        return 1 - smooth(d, half - 0.8, half + 0.8);
      },
      (x, y) => {
        const v = (y - y0) / h;
        const rib = 1 - smooth(Math.abs(x - (x0 + w * 0.5)), 0.6 * S, 1.8 * S);
        const k = 0.92 + 0.12 * rib + 0.05 * hash2(Math.floor(x), Math.floor(y), 17) - 0.05 * v;
        return [clamp01(BRACT[0] * k), clamp01(BRACT[1] * k), clamp01(BRACT[2] * k), 1];
      },
    );
  }

  const toBytes = (layer, name, colorSpace, cutoff) => {
    const data = new Uint8Array(width * height * 4);
    for (let i = 0; i < width * height * 4; i += 1) data[i] = Math.round(clamp01(layer[i]) * 255);
    dilate(data, width, height, 3);
    const texture = finishTexture(data, width, height, name, colorSpace);
    texture.mipmaps = buildMipmaps(data, width, height, cutoff);
    texture.generateMipmaps = false;
    texture.anisotropy = 4;
    return texture;
  };
  return {
    ball: toBytes(ball, 'Pycnanthemum_ClusterBalls', THREE.SRGBColorSpace, CLUSTER_ALPHA_TEST),
    flowers: toBytes(flower, 'Pycnanthemum_ClusterFlowers', THREE.NoColorSpace, null),
    flowerCount,
  };
}

/** Stable factory functions, so the shared-texture cache can key them. */
export function createClusterBallTexture() {
  return createClusterPlates().ball;
}
export function createClusterFlowerTexture() {
  return createClusterPlates().flowers;
}

/** Plate uv of a point given as fractions (0-1) of a cell. */
const uvOf = (cell, fx, fy) => [
  (cell[0] + fx * (cell[2] - cell[0])) / ATLAS_WIDTH,
  (cell[1] + fy * (cell[3] - cell[1])) / ATLAS_HEIGHT,
];

/** Shapes of the rungs of the head ladder: [top fan sides, crossed side cards, bracts]. */
export const CLUSTER_RUNGS = Object.freeze([
  Object.freeze({ topSides: 8, sideCards: 3, bracts: 4, balls: 8 }),
  Object.freeze({ topSides: 6, sideCards: 1, bracts: 1, balls: 4 }),
  Object.freeze({ topSides: 4, sideCards: 0, bracts: 0, balls: 0 }),
]);

/** Height of the cluster's flat top above the stem tip, in cluster diameters. */
export const TOP_Y = 0.3;
/** Side cards run from here up (cluster diameters); the stalks start at the stem tip. */
export const SIDE_BOTTOM = -0.14;

/**
 * One flower cluster in one draw, at unit diameter with local +Y up and the
 * stem tip at the origin: a slightly domed top card carrying the balls seen
 * from above, crossed upright cards carrying them seen from the side, and a few
 * narrow green bracts at the base. The balls, forks and flowers are painted in
 * the plate (rule 9: fuzz is a texture), not modelled.
 */
export function createClusterGeometry({ topSides = 8, sideCards = 3, bracts = 4, balls = 0 } = {}) {
  validatePositiveInteger(topSides, 'topSides');
  const positions = [];
  const colors = [];
  const indices = [];
  const uvs = [];
  const normals = [];
  const push = (p, uv, shade, normal) => {
    positions.push(p[0], p[1], p[2]);
    colors.push(shade, shade, shade);
    uvs.push(uv[0], uv[1]);
    const n = new THREE.Vector3(...normal).normalize();
    normals.push(n.x, n.y, n.z);
  };

  // The top: a fan of triangles, raised a little at the centre.
  {
    const base = positions.length / 3;
    const cell = CELL_TOP;
    const cellMap = (x, z) => uvOf(cell, (0.5 + x) * 1, (0.5 + z) * 1);
    push([0, TOP_Y + 0.1, 0], cellMap(0, 0), 1, [0, 1, 0]);
    for (let i = 0; i < topSides; i += 1) {
      const a = (i / topSides) * Math.PI * 2;
      const x = Math.cos(a) * 0.5;
      const z = Math.sin(a) * 0.5;
      push([x, TOP_Y - 0.02, z], cellMap(x, z), 0.86, [x * 1.2, 1, z * 1.2]);
    }
    for (let i = 0; i < topSides; i += 1) {
      indices.push(base, base + 1 + i, base + 1 + ((i + 1) % topSides));
    }
  }

  // Crossed upright cards at uneven angles and heights; the cards alternate between two
  // different painted side cells, so no two views repeat.
  const CARD_ANGLES = [0.4, 1.78, 2.62];
  const CARD_BOTTOMS = [SIDE_BOTTOM, SIDE_BOTTOM + 0.04, SIDE_BOTTOM - 0.03];
  const CARD_HALF = [0.42, 0.4, 0.43];
  for (let k = 0; k < sideCards; k += 1) {
    const base = positions.length / 3;
    const a = CARD_ANGLES[k % CARD_ANGLES.length];
    // The painted balls span about 0.08 to 0.92 of the cell, so the card is cropped to them.
    const ax = Math.cos(a) * CARD_HALF[k % 3];
    const az = Math.sin(a) * CARD_HALF[k % 3];
    const flip = k % 2 === 1 ? -1 : 1;
    const cell = k % 2 === 1 ? CELL_SIDE_B : CELL_SIDE;
    const corners = [
      [-1, 0, 0.08, 0],
      [1, 0, 0.92, 0],
      [1, 1, 0.92, 1],
      [-1, 1, 0.08, 1],
    ];
    for (const [sx, sy, u, v] of corners) {
      const x = ax * sx * flip;
      const z = az * sx * flip;
      const y = CARD_BOTTOMS[k % 3] + 0.5 * sy;
      push([x, y, z], uvOf(cell, u, v), 0.84 + 0.16 * sy, [x * 0.7, 1.2, z * 0.7]);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  // Narrow green bracts leaning out from the base of the cluster.
  for (let k = 0; k < bracts; k += 1) {
    const base = positions.length / 3;
    const a = (k / bracts) * Math.PI * 2 + 0.5;
    const out = [Math.cos(a), Math.sin(a)];
    const side = [-out[1], out[0]];
    const lean = 0.5;
    const half = 0.05;
    const length = 0.34;
    const corners = [
      [-1, 0, 0, 0],
      [1, 0, 1, 0],
      [1, 1, 1, 1],
      [-1, 1, 0, 1],
    ];
    for (const [sx, sy, u, v] of corners) {
      const reach = 0.06 + lean * length * sy;
      const x = out[0] * reach + side[0] * half * sx * (1 - 0.4 * sy);
      const z = out[1] * reach + side[1] * half * sx * (1 - 0.4 * sy);
      const y = -0.1 + length * Math.sqrt(1 - lean * lean) * sy;
      push([x, y, z], uvOf(CELL_BRACT, u, v), 0.88 + 0.12 * sy, [out[0] * 0.6, 1, out[1] * 0.6]);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  // Real 3D balls: each a tuft of three crossed painted cards (6 triangles), standing on
  // the dome half-buried in the top card, at irregular positions, sizes and yaws.
  if (balls > 0) {
    const rng = makeRng(4242);
    const placed = [];
    for (let attempt = 0; attempt < 4000 && placed.length < balls; attempt += 1) {
      const a = rng() * Math.PI * 2;
      const rho = 0.37 * Math.sqrt(rng());
      const x = Math.cos(a) * rho;
      const z = Math.sin(a) * rho;
      const dmin = placed.length < 4 ? 0.3 : 0.17;
      if (placed.some((o) => Math.hypot(o.x - x, o.z - z) < dmin)) continue;
      placed.push({ x, z, rho, r: BALL_RADIUS * (0.8 + 0.2 * rng()), yaw: rng() * Math.PI, shade: 1.0 + 0.18 * rng() });
    }
    placed.forEach((ball, index) => {
      const cardY = TOP_Y + 0.1 - 0.12 * Math.min(1, ball.rho / 0.5);
      const cx = ball.x;
      const cy = cardY + ball.r * 0.7 + 0.01 * (rng() - 0.5);
      const cz = ball.z;
      const half = ball.r * (48 / 38);
      const quads = [
        // Horizontal, tipped a little outward, so it reads from above.
        { u: new THREE.Vector3(1, 0, 0), v: new THREE.Vector3(0, 0.25, 1).normalize(), tone: 1 },
        { u: new THREE.Vector3(Math.cos(ball.yaw), 0, Math.sin(ball.yaw)), v: new THREE.Vector3(0, 1, 0), tone: 0.96 },
        { u: new THREE.Vector3(-Math.sin(ball.yaw), 0, Math.cos(ball.yaw)), v: new THREE.Vector3(0, 1, 0), tone: 0.92 },
      ];
      quads.forEach((quad, q) => {
        const base = positions.length / 3;
        const cell = CELL_BALLS[(index * 3 + q * 2 + 1) % CELL_BALLS.length];
        for (const [sx, sy, uu, vv] of [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]]) {
          const px = cx + (quad.u.x * sx + quad.v.x * sy) * half;
          const py = cy + (quad.u.y * sx + quad.v.y * sy) * half;
          const pz = cz + (quad.u.z * sx + quad.v.z * sy) * half;
          const lift = 0.92 + 0.08 * (sy > 0 && q > 0 ? 1 : 0.6);
          push([px, py, pz], uvOf(cell, uu, vv), ball.shade * quad.tone * lift, [(px - cx) * 0.15, ball.r * 1.2, (pz - cz) * 0.15]);
        }
        indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
      });
    });
  }

  return finishGeometry({
    positions,
    colors,
    indices,
    uvs,
    normals,
    userData: { organ: 'pycnanthemum-flower-cluster', topSides, sideCards, bracts, balls, unitDiameter: 1 },
  });
}
