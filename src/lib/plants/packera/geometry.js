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

/** Where the blade starts on the leaf card (the petiole fills the rest below it). */
const BLADE_START = 0.38;
/** Depth of the heart's basal sinus, as a share of the blade length. */
const SINUS_DEPTH = 0.17;

/** Half-width (0 to 1 across the card) of a rounded, heart-based blade at height s (0 base, 1 tip). */
function bladeHalfWidth(s) {
  // s^0.36 (1 - s)^0.85 peaks about a quarter of the way up, so the base is
  // broad and rounded and the tip blunt. Normalised to reach 0.97.
  const peak = Math.pow(0.4 / 0.95, 0.4) * Math.pow(0.55 / 0.95, 0.55);
  return (0.97 * Math.pow(s, 0.4) * Math.pow(1 - s, 0.55)) / peak;
}

/**
 * Procedural plate for the two leaf shapes, two cells side by side (2 x 192 px
 * wide, 512 tall). Both are neutral so the instance colour sets the hue.
 *
 * Cell 0, the basal leaf, is one card with its own petiole: the lower 48
 * percent is a slim stalk, the upper 52 percent a rounded blade (width about
 * 0.8 of its length) with a heart-shaped base (two rounded lobes round a narrow
 * sinus) and about 14 shallow rounded scallops round the margin, a pale
 * midrib and three faint side veins on each side. Cell 1, the stem leaf, is a
 * narrow stalkless feathery leaf with about seven pinnate lobes (v = 0 is the
 * base, as on every leaf plate in the library).
 */
export function createRagwortLeafPlate({ cell = 192, height = 512 } = {}) {
  validatePositiveInteger(cell, 'cell');
  validatePositiveInteger(height, 'height');
  const width = cell * 2;
  const data = new Uint8Array(width * height * 4);
  const aa = 2.2 / cell;
  for (let y = 0; y < height; y += 1) {
    const v = (y + 0.5) / height;
    for (let x = 0; x < width; x += 1) {
      const which = x < cell ? 0 : 1;
      const cx = x - which * cell;
      const across = ((cx + 0.5) / cell - 0.5) * 2; // -1 to 1
      const ax = Math.abs(across);
      let edge = -1; // positive inside
      let shade = 0.88;
      if (which === 0) {
        if (v < BLADE_START) {
          // Petiole: slim, a little broader toward the crown.
          const half = 0.034 + 0.03 * (1 - v / BLADE_START);
          edge = half - ax;
          shade = 0.93;
        } else {
          const s = (v - BLADE_START) / (1 - BLADE_START);
          const theta = Math.atan2((s - 0.42) * 1.3, across);
          // About 14 rounded scallops, none near the sinus.
          const tooth = 0.03 * (1 - Math.pow(Math.abs(Math.sin(7 * theta)), 0.55));
          const hw = bladeHalfWidth(s) * (1 - tooth * smooth(s, 0.12, 0.3));
          edge = hw - ax;
          // The heart: a wedge sinus below its apex at the centre line.
          if (s < SINUS_DEPTH) {
            const gap = 1.25 * (SINUS_DEPTH - s);
            edge = Math.min(edge, ax - gap);
            // Join the petiole to the sinus apex.
            edge = Math.max(edge, 0.05 - ax);
          }
          const rib = 1 - smooth(ax, 0.012, 0.03);
          let vein = 0;
          for (let k = 0; k < 3; k += 1) {
            const s0 = 0.2 + 0.2 * k;
            const along = (s - s0) * 0.9;
            const d = Math.abs(ax - Math.max(0, along) * 1.4);
            vein = Math.max(vein, (1 - smooth(d, 0.008, 0.022)) * (ax > 0.03 && along > 0 && along < 0.3 ? 0.55 : 0));
          }
          const margin = 1 - 0.14 * smooth(ax / Math.max(0.05, hw), 0.6, 1);
          const mottle = 0.93 + 0.05 * Math.sin(s * 17 + across * 7) * Math.sin(s * 8 - across * 9) + 0.02 * hash2(Math.floor(x / 6), Math.floor(y / 6), 17);
          shade = 0.84 * margin * mottle;
          shade = Math.max(shade, 0.84 * margin * mottle + vein * 0.16, rib * 0.97);
        }
      } else {
        // Stem leaf: stalkless, narrow at the base, widest low down, pointed.
        const env = 0.95 * Math.pow(Math.sin(Math.PI * Math.pow(clamp01(v), 0.75)), 0.8);
        const lobes = 7;
        const phase = Math.abs(Math.sin(Math.PI * v * lobes));
        const notch = 0.3 + 0.7 * Math.pow(phase, 0.6);
        const hw = 0.045 + (env - 0.045) * notch * smooth(v, 0.04, 0.16);
        edge = Math.max(hw, 0.045 * (1 - v)) - ax;
        const rib = 1 - smooth(ax, 0.014, 0.034);
        shade = Math.max(0.86 * (0.93 + 0.05 * hash2(Math.floor(x / 5), Math.floor(y / 5), 29)), rib * 0.95);
      }
      const alpha = clamp01(0.5 + edge / aa);
      const grain = 0.96 + 0.04 * hash2(x, y, 43);
      const value = Math.round(clamp01(shade * grain) * 255);
      const index = (y * width + x) * 4;
      data[index] = value;
      data[index + 1] = value;
      data[index + 2] = value;
      data[index + 3] = Math.round(alpha * 255);
    }
  }
  return finishTexture(data, width, height, 'Packera_LeafPlate');
}

/**
 * One leaf card in unit space (width 1, length 1, rooted at y = 0), its UVs
 * in the left cell of the plate (u from 0 to 0.5; the renderer shifts a stem
 * leaf to the right cell). `cupped` bends it: the petiole rises straight, the
 * blade lies on past it and its tip droops, and the two halves of the blade
 * lift about 10 degrees along the midrib. Without it the card is flat (the
 * coarse bands).
 */
export function createRagwortLeafGeometry({ cupped = true } = {}) {
  const rows = cupped
    ? [
        { y: 0, zc: 0, ze: 0 },
        { y: 0.5, zc: -0.02, ze: 0.05 },
        { y: 0.98, zc: -0.28, ze: -0.23 },
      ]
    : [
        { y: 0, zc: 0, ze: 0 },
        { y: 1, zc: 0, ze: 0 },
      ];
  const positions = [];
  const uvs = [];
  const indices = [];
  for (const row of rows) {
    for (const [i, x] of [-0.5, 0, 0.5].entries()) {
      positions.push(x, row.y, i === 1 ? row.zc : row.ze);
      uvs.push(0.5 * (x + 0.5), row.y);
    }
  }
  for (let r = 0; r < rows.length - 1; r += 1) {
    const a = r * 3;
    const b = (r + 1) * 3;
    for (const k of [0, 1]) {
      indices.push(a + k, a + k + 1, b + k + 1, a + k, b + k + 1, b + k);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  geometry.userData = { organ: 'packera-leaf', cupped };
  return geometry;
}

const RAYS = 11;
/** The ray star fills this share of its half of the plate, leaving room for a polygonal fan. */
const STAR_FILL = 0.8;

/**
 * Procedural plate for a ragwort head, two cells side by side (2 x 192 px).
 *
 * Left cell: a ring of 11 broad rays (the sources give 8 to 13) around a
 * solid disc, seen from above, each ray notched at its tip and a little
 * uneven in length. Right cell: the round fluffy tuft of a seed head (the
 * white pappus), a fuzzy edge of uneven hairs. Both neutral so the vertex and
 * instance colours set the yellow, the golden disc and the fluff white.
 */
export function createRagwortHeadTexture({ size = 256 } = {}) {
  validatePositiveInteger(size, 'size');
  const width = size * 3;
  const data = new Uint8Array(width * size * 4);
  const step = (Math.PI * 2) / RAYS;
  // Pixel size in ray-plate units, for anti-aliased edges (about 1.5 px wide).
  const pixel = 2 / size / STAR_FILL;
  const aa = 1.5 * pixel;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const cell = Math.floor(x / size);
      const cx = x - cell * size;
      const px = ((cx + 0.5) / size - 0.5) * 2;
      const py = ((y + 0.5) / size - 0.5) * 2;
      let alpha = 0;
      let shade = 0.9;
      if (cell === 0) {
        // Separate long oblong petals: each is widest at its base (where it
        // overlaps its neighbours), then narrows to a rounded tip, leaving
        // clear gaps between rays toward the tips.
        const r = Math.hypot(px, py) / STAR_FILL;
        const theta = Math.atan2(py, px) + Math.PI;
        const j = Math.round(theta / step);
        const id = ((j % RAYS) + RAYS) % RAYS;
        const delta = theta - j * step - (hash2(id, 5, 2) - 0.5) * step * 0.3;
        const length = 0.99 - 0.14 * hash2(id, 3, 7);
        const across = Math.abs(delta) * r;
        const t = clamp01((r - 0.24) / Math.max(0.1, length - 0.24));
        const wide = 0.14 + 0.02 * hash2(id, 8, 1);
        const halfWidth = wide * Math.sqrt(Math.max(0, 1 - Math.pow(t, 5)));
        const sideEdge = halfWidth - across;
        const tipEdge = (length - r) * 0.7;
        const edge = r < 0.24 ? 1 : Math.min(sideEdge, tipEdge);
        alpha = clamp01(0.5 + edge / (2 * aa));
        // A darker golden vein down the middle and a paler margin, brighter toward the tip.
        const vein = 1 - smooth(across / Math.max(1e-4, halfWidth), 0.0, 0.35);
        const margin = smooth(across / Math.max(1e-4, halfWidth), 0.7, 1);
        shade = (0.86 + 0.1 * smooth(r, 0.3, 0.9) - 0.12 * vein * smooth(r, 0.2, 0.5) + 0.04 * margin) * (0.95 + 0.05 * hash2(id, 9, 3));
      } else if (cell === 1) {
        const r = Math.hypot(px, py);
        const theta = Math.atan2(py, px) + Math.PI;
        const sector = Math.floor((theta / (Math.PI * 2)) * 44);
        const reach = 0.62 + 0.3 * hash2(sector, 4, 11);
        const hair = 0.5 + 0.5 * Math.sin(theta * 96 + hash2(sector, 7, 3) * 6);
        alpha = 1 - smooth(r, reach - 0.12, reach + 0.04 * hair);
        shade = 0.9 + 0.1 * smooth(r, 0.1, 0.8) * (0.8 + 0.2 * hair);
      } else {
        // The disc button: a round mask with a coarse floret texture (dots on a grid).
        const r = Math.hypot(px, py);
        alpha = clamp01(0.5 + (0.86 - r) / (2 * (2 / size)));
        const grid = 9;
        const gx = ((px + 1) / 2) * grid;
        const gy = ((py + 1) / 2) * grid;
        const fx = gx - Math.floor(gx) - 0.5 + (hash2(Math.floor(gx), Math.floor(gy), 4) - 0.5) * 0.3;
        const fy = gy - Math.floor(gy) - 0.5 + (hash2(Math.floor(gx), Math.floor(gy), 9) - 0.5) * 0.3;
        const dot = smooth(Math.hypot(fx, fy), 0.18, 0.5);
        shade = 0.62 + 0.38 * (1 - dot) - 0.1 * smooth(r, 0.5, 0.86);
      }
      const index = (y * width + x) * 4;
      const value = Math.round(clamp01(shade) * 255);
      data[index] = value;
      data[index + 1] = value;
      data[index + 2] = value;
      data[index + 3] = Math.round(clamp01(alpha) * 255);
    }
  }
  return finishTexture(data, width, size, 'Packera_HeadPlate');
}

// Vertex colours; the stage tint multiplies them. Rays yellow, a little
// deeper at the tip; the disc golden; the bracts green; the fluff near white.
// All parts are painted at the same base brightness.
const RAY_CENTRE = new THREE.Color(0xf0bc0e);
const RAY_TIP = new THREE.Color(0xf2c010);
const DISC_BASE = new THREE.Color(0xe0701a);
const DISC_APEX = new THREE.Color(0xe8821c);
const BRACT = new THREE.Color(0x7d9b4a);
const PUFF_COLOUR = new THREE.Color(0xf3f1ea);

// The closed bud the same head folds into: a dark maroon ball about 7 mm wide
// (dark purple buds on purple stalks, MoBot 135910), a little lighter at the tip.
const BUD_MAROON = new THREE.Color(0x56292f);
const BUD_TIP = new THREE.Color(0x6a3636);
const BUD_RADIUS = 0.0036;
const BUD_EQUATOR = 0.003;
const BUD_TOP = 0.0066;
const BUD_BOTTOM = -0.0006;

/** A fixed pseudo-random number in [0, 1) for ray k, so every head is drawn the same way. */
const hashUnit = (k) => hash2(k, 11, 5);

const PUFF_SIZE = 0.026;
const PUFF_CENTRE = 0.007;
/** Ray tips reach 0.97 of this, so a head is 1.94 of it across (2.2 cm). */
export const STAR_RADIUS = 0.0116;
const DISC_RADIUS = 0.0042;
/** Half the width the disc cell spans in metres (the mask circle is 0.86 of it). */
const DISC_CELL_HALF = DISC_RADIUS / 0.86;
export const HEAD_UNIT_DIAMETER_M = 0.022;
/** The drawn width of an open head at unit scale: the ray tips' reach. */
export const HEAD_DRAWN_DIAMETER_M = 2 * 0.97 * STAR_RADIUS;

function pushVertex(buffers, point, colour, ray, head = 0, uv = null, bud = null, normal = null) {
  buffers.positions.push(point.x, point.y, point.z);
  const budPoint = bud?.point ?? new THREE.Vector3();
  const budColour = bud?.colour ?? BUD_MAROON;
  buffers.budPositions.push(budPoint.x, budPoint.y, budPoint.z);
  buffers.budColors.push(budColour.r, budColour.g, budColour.b);
  buffers.colors.push(colour.r, colour.g, colour.b);
  buffers.rayWeights.push(ray);
  buffers.headWeights.push(head);
  if (normal) buffers.normals.push(normal.x, normal.y, normal.z);
  else buffers.normals.push(0, 1, 0);
  if (uv) buffers.uvs.push(uv[0], uv[1]);
  else {
    // Planar over the star, in the left half of the plate.
    const k = (1 / 3) / (2 * STAR_RADIUS * (1 / STAR_FILL));
    buffers.uvs.push(1 / 6 + point.x * k, 0.5 + (point.z / (2 * STAR_RADIUS)) * STAR_FILL);
  }
  return buffers.positions.length / 3 - 1;
}

/**
 * One ragwort capitulum in one draw, authored in metres (2.2 cm across) with
 * local +Y along the head axis: a shallow dish of ray plate (the rays held up around the disc, cupped), a small golden
 * disc cone above it, a ring of green bracts under it and the round fluffy
 * puff of a seed head. The star is a fan of `sides` triangles, or a quad when
 * `sides` is 0; the disc a pyramid of `discSides` triangles, or one flat
 * triangle when it is 1, or none at 0; `bracts` is the number of bract cone
 * sides (0 none); `puff` is the number of textured cards (0 none, 1 or 2
 * crossed). Ray vertices carry `magnusRay` (the renderer collapses them as a
 * head buds or sheds its rays); puff vertices carry `magnusHead`, so they show
 * only on heads whose instance red carries the head flag (the seed stage).
 * Every vertex also carries its bud-state position and colour.
 */
export function createRagwortHeadGeometry({ sides = 10, discSides = 3, bracts = 5, puff = 1 } = {}) {
  if (!Number.isInteger(sides) || (sides !== 0 && (sides < 5 || sides > 24))) {
    throw new RangeError('sides must be 0 (a quad) or an integer from 5 to 24.');
  }
  if (!Number.isInteger(discSides) || discSides < 0 || discSides > 8) {
    throw new RangeError('discSides must be an integer from 0 to 8.');
  }
  if (!Number.isInteger(bracts) || (bracts !== 0 && (bracts < 3 || bracts > 8))) {
    throw new RangeError('bracts must be 0 or an integer from 3 to 8.');
  }
  if (![0, 1, 2].includes(puff)) throw new RangeError('puff must be 0, 1 or 2.');
  const buffers = { positions: [], colors: [], indices: [], rayWeights: [], headWeights: [], normals: [], uvs: [], budPositions: [], budColors: [] };
  const rim = 0.0007;
  // Each ray droops a little from the raised centre, by its own amount, so the face is soft and uneven.
  const centreY = 0.0014;
  const rayRim = (k) => 0.001 + 0.0016 * hashUnit(k);
  if (sides === 0) {
    const corners = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([sx, sz], k) =>
      pushVertex(buffers, new THREE.Vector3(sx * STAR_RADIUS, rim, sz * STAR_RADIUS), RAY_TIP, 1, 0, null, {
        point: new THREE.Vector3(sx * BUD_RADIUS * 0.7, k % 2 ? BUD_TOP - 0.0015 : BUD_BOTTOM + 0.0015, sz * BUD_RADIUS * 0.7),
        colour: k % 2 ? BUD_TIP : BUD_MAROON,
      }),
    );
    buffers.indices.push(corners[0], corners[2], corners[1], corners[0], corners[3], corners[2]);
  } else {
    const centre = pushVertex(buffers, new THREE.Vector3(0, centreY, 0), RAY_CENTRE, 1, 0, null, {
      point: new THREE.Vector3(0, BUD_TOP, 0),
      colour: BUD_TIP,
    }, new THREE.Vector3(0, 1, 0));
    const ring = [];
    // Circumscribe the circle of rays, so a polygon still holds the whole star.
    const ringRadius = STAR_RADIUS / Math.cos(Math.PI / sides);
    for (let side = 0; side < sides; side += 1) {
      // Vertices sit on the ray centre lines of the plate (half a ray off the plate's zero).
      const angle = (side / sides) * Math.PI * 2 + Math.PI;
      const rimY = rayRim(side);
      const droop = (centreY - rimY) / STAR_RADIUS;
      ring.push(
        pushVertex(buffers, new THREE.Vector3(Math.cos(angle) * ringRadius, rimY, Math.sin(angle) * ringRadius), RAY_TIP, 1, 0, null, {
          point: new THREE.Vector3(Math.cos(angle) * BUD_RADIUS, BUD_EQUATOR, Math.sin(angle) * BUD_RADIUS),
          colour: BUD_MAROON,
        }, new THREE.Vector3(droop * Math.cos(angle), 1, droop * Math.sin(angle)).normalize()),
      );
    }
    for (let side = 0; side < sides; side += 1) {
      buffers.indices.push(centre, ring[(side + 1) % sides], ring[side]);
    }
  }
  if (discSides === 1) {
    const flat = [0, 1, 2].map((k) => {
      const a = (k / 3) * Math.PI * 2;
      return pushVertex(buffers, new THREE.Vector3(Math.cos(a) * DISC_RADIUS * 1.6, 0.0018, Math.sin(a) * DISC_RADIUS * 1.6), DISC_BASE, 0, 0, null, {
        point: new THREE.Vector3(Math.cos(a) * BUD_RADIUS * 0.7, [0.0, 0.0035, 0.0065][k], Math.sin(a) * BUD_RADIUS * 0.7),
        colour: BUD_MAROON,
      });
    });
    buffers.indices.push(flat[0], flat[2], flat[1]);
  } else if (discSides > 1) {
    // On a bud the disc pyramid turns over to become the ball's lower half.
    const apex = pushVertex(buffers, new THREE.Vector3(0, 0.0036, 0), DISC_APEX, 0, 0, [2 / 3 + 1 / 6, 0.5], {
      point: new THREE.Vector3(0, BUD_BOTTOM, 0),
      colour: BUD_MAROON,
    }, new THREE.Vector3(0, 1, 0));
    const base = [];
    // The visible button is round (an alpha mask in its own plate cell, DISC_RADIUS across);
    // the polygon only has to contain it, and the normals make it a soft dome.
    const baseRadius = DISC_RADIUS / Math.cos(Math.PI / discSides);
    for (let side = 0; side < discSides; side += 1) {
      const a = (side / discSides) * Math.PI * 2;
      const bx = Math.cos(a) * baseRadius;
      const bz = Math.sin(a) * baseRadius;
      base.push(
        pushVertex(buffers, new THREE.Vector3(bx, 0.0017, bz), DISC_BASE, 0, 0, [2 / 3 + 1 / 6 + (bx / DISC_CELL_HALF) / 6, 0.5 + (bz / DISC_CELL_HALF) / 2], {
          point: new THREE.Vector3(Math.cos(a) * BUD_RADIUS, BUD_EQUATOR, Math.sin(a) * BUD_RADIUS),
          colour: BUD_MAROON,
        }, new THREE.Vector3(Math.cos(a) * 0.6, 0.8, Math.sin(a) * 0.6)),
      );
    }
    for (let side = 0; side < discSides; side += 1) {
      buffers.indices.push(apex, base[(side + 1) % discSides], base[side]);
    }
  }
  if (bracts > 0) {
    // A short cone of green bracts under the rays: seen from the side it is the
    // cup the head sits in. It stays under the ball on a bud, in the bud colour.
    const tip = pushVertex(buffers, new THREE.Vector3(0, -0.0052, 0), BRACT, 0, 0, [1 / 6, 0.5], {
      point: new THREE.Vector3(0, -0.0024, 0),
      colour: BUD_MAROON,
    }, new THREE.Vector3(0, 1, 0));
    const upper = [];
    for (let side = 0; side < bracts; side += 1) {
      const a = (side / bracts) * Math.PI * 2;
      upper.push(
        pushVertex(buffers, new THREE.Vector3(Math.cos(a) * 0.0046, -0.0004, Math.sin(a) * 0.0046), BRACT, 0, 0, [1 / 6, 0.5], {
          point: new THREE.Vector3(Math.cos(a) * BUD_RADIUS * 0.85, 0.0002, Math.sin(a) * BUD_RADIUS * 0.85),
          colour: BUD_MAROON,
        }, new THREE.Vector3(Math.cos(a) * 0.85, 0.35, Math.sin(a) * 0.85)),
      );
    }
    for (let side = 0; side < bracts; side += 1) {
      buffers.indices.push(tip, upper[side], upper[(side + 1) % bracts]);
    }
  }
  if (puff > 0) {
    const h = PUFF_SIZE / 2;
    const quad = (axisX, axisZ) => {
      const pts = [
        [-1, -1, 0, 0],
        [1, -1, 1, 0],
        [1, 1, 1, 1],
        [-1, 1, 0, 1],
      ].map(([sx, sy, u, v]) =>
        pushVertex(buffers, new THREE.Vector3(sx * h * axisX, PUFF_CENTRE + sy * h * 0.9, sx * h * axisZ), PUFF_COLOUR, 0, 1, [1 / 3 + u / 3, v]),
      );
      buffers.indices.push(pts[0], pts[1], pts[2], pts[0], pts[2], pts[3]);
    };
    quad(1, 0);
    if (puff === 2) quad(0, 1);
  }
  const geometry = finishGeometry({
    positions: buffers.positions,
    colors: buffers.colors,
    indices: buffers.indices,
    normals: buffers.normals,
    uvs: buffers.uvs,
    userData: { organ: 'packera-capitulum', sides, discSides, bracts, puff, unitDiameter: HEAD_UNIT_DIAMETER_M },
  });
  geometry.setAttribute('magnusRay', new THREE.Float32BufferAttribute(buffers.rayWeights, 1));
  geometry.setAttribute('magnusHead', new THREE.Float32BufferAttribute(buffers.headWeights, 1));
  geometry.setAttribute('magnusBudPos', new THREE.Float32BufferAttribute(buffers.budPositions, 3));
  geometry.setAttribute('magnusBudColor', new THREE.Float32BufferAttribute(buffers.budColors, 3));
  return geometry;
}
