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
 * Procedural leaf plate for slender mountain mint: a fan of five narrow,
 * needle-like lances with pale midribs, no teeth, springing from one point at
 * the bottom (v = 0) and reaching the top edge (v = 1), all inside the inverted
 * triangle of `createNeedleTriangleGeometry`. One triangle then carries five
 * needles, which is how the plant's leafy axillary shoots read at this size.
 * Neutral so instance colour sets the gray-green.
 */
export function createNeedleLeafTexture({ width = 128, height = 128 } = {}) {
  validatePositiveInteger(width, 'width');
  validatePositiveInteger(height, 'height');
  const data = new Uint8Array(width * height * 4);
  const tips = [0.1, 0.3, 0.5, 0.7, 0.9];
  // Needle half-width as a share of the card width, at its widest (a 3 mm needle on a 28 mm fan).
  const HALF = 0.05;
  for (let y = 0; y < height; y += 1) {
    const v = (y + 0.5) / height;
    for (let x = 0; x < width; x += 1) {
      const u = (x + 0.5) / width;
      let alpha = 0;
      let shade = 0.88;
      for (let k = 0; k < tips.length; k += 1) {
        // Needle k runs from (0.5, 0) to (tips[k], 1); s is the position along it.
        const dx = tips[k] - 0.5;
        const len2 = dx * dx + 1;
        const s = clamp01(((u - 0.5) * dx + v) / len2);
        const px = 0.5 + dx * s;
        const py = s;
        const d = Math.hypot(u - px, v - py);
        const taper = Math.pow(Math.sin(Math.PI * Math.pow(clamp01(s), 0.7)), 0.8);
        const half = Math.max(0.012, HALF * (0.4 + 0.6 * (k === 2 ? 1 : 0.9)) * taper);
        const aa = 1.2 / width;
        const a = 1 - smooth(d, half - aa, half + aa);
        if (a > alpha) {
          alpha = a;
          const midrib = 1 - smooth(d, half * 0.12, half * 0.3);
          shade = Math.max(0.86 * (1 - 0.1 * smooth(d / Math.max(1e-4, half), 0.5, 1)), midrib * 0.96) * (0.95 + 0.05 * hash2(x, y, 43));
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
  return finishTexture(data, width, height, 'Pycnanthemum_NeedleFan', THREE.SRGBColorSpace);
}

/**
 * A leaf fan as ONE triangle: point at the stem end (y = 0), the wide edge at
 * y = 1, in the unit frame of a leaf card (width 1, length 1). The fan plate's
 * five needles all lie inside it. Scaled in x by the fan's span, in y by the
 * needle length, so the needles keep the sourced length.
 */
export function createNeedleTriangleGeometry() {
  const geometry = new THREE.BufferGeometry();
  const verts = [0, 0, 0, -0.5, 1, 0, 0.5, 1, 0];
  const normals = [];
  for (let i = 0; i < 3; i += 1) {
    const n = new THREE.Vector3(0, 0, 1).add(new THREE.Vector3(verts[i * 3], verts[i * 3 + 1] * 0.5, verts[i * 3 + 2])).normalize();
    normals.push(n.x, n.y, n.z);
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0.5, 0, 0, 1, 1, 1], 2));
  geometry.setIndex([0, 2, 1]);
  geometry.computeBoundingSphere();
  return geometry;
}

/* ------------------------------------------------------------------ *
 * The cluster plate
 * ------------------------------------------------------------------ */

export const ATLAS_WIDTH = 1024;
export const ATLAS_HEIGHT = 256;
/** Pixel rectangles of the plate cells: [x0, y0, x1, y1], y up from the bottom of the plate. */
export const CELL_TOP = Object.freeze([0, 0, 256, 256]);
export const CELL_SIDE = Object.freeze([256, 0, 512, 128]);
export const CELL_SIDE_B = Object.freeze([256, 128, 512, 256]);
export const CELL_BRACT = Object.freeze([520, 0, 584, 192]);
/** Eight 96 px cells, each one painted ball with its own small flowers, for the real 3D ball tufts. */
export const BALL_CELL = 96;
export const CELL_BALLS = Object.freeze(
  Array.from({ length: 8 }, (_, i) => {
    const x0 = 640 + (i % 4) * BALL_CELL;
    const y0 = Math.floor(i / 4) * BALL_CELL;
    return Object.freeze([x0, y0, x0 + BALL_CELL, y0 + BALL_CELL]);
  }),
);

/** Ball plate colours (sRGB 0-1): gray-green hairy calyx and bracts, about #b4bfa0 (research, eyeballed). */
const BALL = [0.706, 0.749, 0.627];
const FORK = [0.42, 0.5, 0.33];
const BRACT = [0.5, 0.62, 0.32];

/**
 * Layout of one painted ball in cell coordinates (cell width = 1, y up).
 * Radii are in cluster-diameter units. 0.07 with a spiky rim up to 1.18 times
 * wider is at most 0.087, so on the largest cluster (44 mm) a ball is at most
 * 7.6 mm wide, inside the flora's 3 to 8 mm (NYBG).
 */
export const BALL_RADIUS = 0.035;
export const BALL_RADIUS_MIN = 0.024;
/** Largest radius factor of a ball's bristly rim (spikyRadius). */
export const BALL_RIM = 1.2;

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
  for (let attempt = 0; attempt < 6000 && balls.length < 115; attempt += 1) {
    const a = rng() * Math.PI * 2;
    const rr = 0.41 * Math.sqrt(rng());
    const r = BALL_RADIUS_MIN + (BALL_RADIUS - BALL_RADIUS_MIN) * Math.pow(rng(), 0.8);
    const x = 0.5 + Math.cos(a) * rr;
    const y = 0.5 + Math.sin(a) * rr * 0.94;
    const fits = balls.every((o) => Math.hypot(o.x - x, o.y - y) > 0.72 * (o.r + r));
    if (fits) balls.push({ x, y, r, tone: 0.86 + 0.24 * rng() });
  }
  return balls;
}

/** Balls seen from the side at uneven heights (a low dome with jitter), for one side cell. */
function sideLayout(seed) {
  const rng = makeRng(seed);
  const balls = [];
  const count = 20;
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
 * Ragged rim of a ball: about 34 small, soft bract tips of unequal height
 * (radius factor 1.0 to 1.2), so the edge is bristly and not a regular scallop.
 */
function spikyRadius(angle, ballId) {
  const bins = 34;
  const f = (angle / (Math.PI * 2) + 1) * bins + hash2(ballId, 7, 1) * bins;
  const i = Math.floor(f);
  const t = f - i;
  const tip = 0.35 + 0.65 * hash2(i % bins, ballId, 5);
  const tri = 1 - Math.abs(t - 0.5) * 2;
  return 1.0 + 0.2 * tip * Math.pow(tri, 1.4);
}

/**
 * Paint the cluster plate into two textures that share one atlas layout.
 *
 * Ball plate: RGB colour with alpha, the gray-green hairy balls on dark forks,
 * the narrow green bracts. Flower plate (linear data, not colour): r = the
 * flower's rank 0..1 (a flower shows once the cluster's openness passes its
 * rank, so flowers open and fall one by one), g = purple (dots and anthers),
 * b = petal shade, a = coverage. Flowers live in their own plate so the shader
 * can keep them white whatever stage tint the ball takes.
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

  // Disc with a ragged, bristly rim in pixel space; centre and radius in pixels.
  const ballShape = (cx, cy, rad, id, tone, clip) => {
    const reach = rad * 1.3;
    paint(
      ball,
      [cx - reach, cy - reach, cx + reach, cy + reach],
      (px, py) => {
        const dx = px - cx;
        const dy = py - cy;
        const d = Math.hypot(dx, dy);
        const edge = rad * spikyRadius(Math.atan2(dy, dx), id);
        return 1 - smooth(d, edge - 1.1, edge + 0.9);
      },
      (px, py) => {
        const dx = px - cx;
        const dy = py - cy;
        const d = Math.hypot(dx, dy) / rad;
        // A little sphere lit from the upper left, with a soft darker rim and hairy grain.
        const lit = clamp01(((-dx + dy) / (rad * 1.4)) * 0.5 + 0.5);
        const light = 0.82 + 0.26 * lit;
        const rim = 1 - 0.28 * smooth(d, 0.55, 1.1);
        const hair = 0.93 + 0.12 * hash2(Math.floor(px * 1.3), Math.floor(py * 1.3), id + 11);
        const k = tone * light * rim * hair;
        return [clamp01(BALL[0] * k), clamp01(BALL[1] * k), clamp01(BALL[2] * k), 1];
      },
      clip,
    );
  };

  // A tapering curved branch (quadratic curve) painted as short segments.
  const branch = (ax, ay, cx, cy, bx, by, w0, w1, clip) => {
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
        () => [FORK[0] * dark, FORK[1] * dark, FORK[2] * dark, 1],
        clip,
      );
      px = x;
      py = y;
    }
  };

  // One small two-lipped flower: a small upper lip, a wider three-lobed lower lip, purple dots.
  // `tilt` (0.55 to 1) squashes it along its facing axis; `mask` hides it where a later ball
  // covers it and where it sinks into the hairs of its own ball.
  const flowerShape = (cx, cy, size, angle, tilt, rank, id, mask, clip) => {
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    const rot = (lx, ly) => [cx + (lx * ca - ly * sa * tilt) * size, cy + (lx * sa + ly * ca * tilt) * size];
    const lobe = (lx, ly, lr, colour) => {
      const [px, py] = rot(lx, ly);
      const rad = Math.max(1.0, lr * size);
      paint(
        flower,
        [px - rad - 1, py - rad - 1, px + rad + 1, py + rad + 1],
        (x, y) => (1 - smooth(Math.hypot(x - px, y - py), rad - 0.7, rad + 0.7)) * mask(x, y),
        colour,
        clip,
      );
    };
    const petal = (x, y) => [rank, 0, 0.9 + 0.1 * hash2(Math.floor(x), Math.floor(y), id + 3), 1];
    // Wider three-lobed lower lip, then the small upper lip.
    lobe(-0.46, -0.22, 0.4, petal);
    lobe(0.46, -0.22, 0.4, petal);
    lobe(0, -0.5, 0.44, petal);
    lobe(0, 0.3, 0.3, petal);
    lobe(0, -0.2, 0.34, petal);
    // Purple dots on the lower lip, and two purple anthers over the upper lip.
    const spot = (lx, ly, lr) => lobe(lx, ly, lr, () => [rank, 0.85, 0.95, 1]);
    spot(-0.38, -0.3, 0.13);
    spot(0.38, -0.3, 0.13);
    spot(0, -0.62, 0.13);
    spot(-0.16, -0.5, 0.1);
    spot(-0.2, 0.48, 0.12);
    spot(0.2, 0.48, 0.12);
    flowerCount += 1;
  };

  // Flowers sit partly buried in the ball: placed near the ball's face, clipped to the ball
  // and hidden wherever a ball painted later (in front) covers them.
  const placeFlowers = (balls, toPx, rng, clip, view) => {
    balls.forEach((b, id) => {
      const [bx, by] = toPx(b);
      const rad = b.r * 256;
      const later = balls
        .slice(id + 1)
        .filter((o) => Math.hypot(...[o.x - b.x, o.y - b.y]) < (o.r + b.r) * 1.6)
        .map((o) => [...toPx(o), o.r * 256 * 0.95]);
      const mask = (x, y) => {
        const d = Math.hypot(x - bx, y - by);
        let m = 1 - smooth(d, rad * 0.88, rad * 1.0);
        for (const [ox, oy, orad] of later) m *= smooth(Math.hypot(x - ox, y - oy), orad * 0.9, orad * 1.05);
        return m;
      };
      const n = 1 + Math.floor(rng() * 2);
      for (let f = 0; f < n; f += 1) {
        const a = rng() * Math.PI * 2;
        const off = rad * (view === 'top' ? 0.2 + 0.5 * rng() : 0.15 + 0.4 * rng());
        const fx = bx + Math.cos(a) * off;
        const fy = by + (view === 'top' ? Math.sin(a) * off : Math.abs(Math.sin(a)) * off + rad * 0.2);
        const size = rad * (0.4 + 0.3 * rng());
        const angle = view === 'top' ? rng() * Math.PI * 2 : (rng() - 0.5) * 1.6;
        const rank = clamp01(0.04 + 0.94 * rng());
        flowerShape(fx, fy, size, angle, 0.55 + 0.45 * rng(), rank, 100 * id + f, mask, clip);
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
    // Curved branches from near the centre, unequal, one to each ball (mostly under the balls).
    balls.forEach((b, id) => {
      const [bx, by] = toPx(b);
      const ax = x0 + w * (0.5 + 0.04 * (rng() - 0.5));
      const ay = y0 + w * (0.5 + 0.04 * (rng() - 0.5));
      const bend = (rng() - 0.5) * 0.12 * w;
      branch(ax, ay, (ax + bx) / 2 - (by - ay) * 0.25 + bend, (ay + by) / 2 + (bx - ax) * 0.25 + bend, bx, by, 1.5, 1.0, CELL_TOP);
    });
    // A small calyx patch at the centre so gaps there read as dark green, not holes.
    paint(
      ball,
      [x0, y0, x1, y1],
      (x, y) => (1 - smooth(Math.hypot(x - (x0 + w * 0.5), y - (y0 + w * 0.5)) / (w * 0.5), 0.1, 0.2)) * 0.9,
      () => [FORK[0] * 0.95, FORK[1] * 0.95, FORK[2] * 0.95, 1],
      CELL_TOP,
    );
    // Back to front: farther (smaller y) balls first so nearer ones overlap them.
    balls.sort((p, q) => p.y - q.y);
    balls.forEach((b, id) => {
      const [bx, by] = toPx(b);
      ballShape(bx, by, b.r * w, id, b.tone, CELL_TOP);
    });
    placeFlowers(balls, toPx, makeRng(77), CELL_TOP, 'top');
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
      branch(sx, y0, sx + (bx - sx) * 0.35 + bend, y0 + w * joint, bx, by - b.r * w * 0.2, 2.0, 1.1, cell);
    });
    // Farther balls (higher in the cell here is nearer the top), lower ones painted first.
    balls.forEach((b, id) => {
      const [bx, by] = toPx(b);
      ballShape(bx, by, b.r * w, 40 + seed + id, b.tone, cell);
    });
    placeFlowers(balls, toPx, makeRng(seed + 91), cell, 'side');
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
    const mask = (x, y) => 1 - smooth(Math.hypot(x - cx, y - cy), rad * 0.82, rad * 0.95);
    const n = 2 + Math.floor(rng() * 3);
    for (let f = 0; f < n; f += 1) {
      const a = rng() * Math.PI * 2;
      const off = rad * (0.1 + 0.5 * rng());
      flowerShape(cx + Math.cos(a) * off, cy + Math.sin(a) * off, rad * (0.26 + 0.14 * rng()), rng() * Math.PI * 2, 0.6 + 0.4 * rng(), clamp01(0.04 + 0.94 * rng()), 900 + index * 10 + f, mask, cell);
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
        const rib = 1 - smooth(Math.abs(x - (x0 + w * 0.5)), 0.6, 1.8);
        const k = 0.92 + 0.12 * rib + 0.05 * hash2(Math.floor(x), Math.floor(y), 17) - 0.05 * v;
        return [clamp01(BRACT[0] * k), clamp01(BRACT[1] * k), clamp01(BRACT[2] * k), 1];
      },
    );
  }

  const toBytes = (layer, name, colorSpace) => {
    const data = new Uint8Array(width * height * 4);
    for (let i = 0; i < width * height * 4; i += 1) data[i] = Math.round(clamp01(layer[i]) * 255);
    return finishTexture(data, width, height, name, colorSpace);
  };
  return {
    ball: toBytes(ball, 'Pycnanthemum_ClusterBalls', THREE.SRGBColorSpace),
    flowers: toBytes(flower, 'Pycnanthemum_ClusterFlowers', THREE.NoColorSpace),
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
