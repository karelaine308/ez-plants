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
 * Procedural leaf plate for calico aster: a narrow lance, widest about 40
 * percent of the way up, tapering to a point (v = 1) and tapering to the stem
 * (v = 0) with NO ear lobes (the stem leaves are sessile or tapering, never
 * clasping: FNA), a few shallow teeth toward the tip, a pale midrib. Neutral
 * so instance colour sets the hue. The card is about as wide as the blade.
 */
export function createLanceLeafTexture({ width = 96, height = 384 } = {}) {
  validatePositiveInteger(width, 'width');
  validatePositiveInteger(height, 'height');
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    const v = (y + 0.5) / height;
    let halfWidth = Math.pow(Math.sin(Math.PI * Math.pow(clamp01(v), 0.66)), 0.9) * 0.95;
    // A hint of base: the blade tapers but never closes to nothing before v = 0.02.
    if (v < 0.04) halfWidth = Math.max(halfWidth, 0.1 * (v / 0.04));
    // Shallow teeth toward the tip only.
    if (v > 0.55 && v < 0.95) halfWidth *= 1 - 0.07 * Math.abs(Math.sin(v * 46));
    for (let x = 0; x < width; x += 1) {
      const u = (x + 0.5) / width;
      const across = Math.abs(u - 0.5) * 2;
      const aa = 1.5 / width;
      const alpha = halfWidth <= 0 ? 0 : 1 - smooth(across, halfWidth - aa, halfWidth + aa);
      const midrib = (1 - smooth(across, 0.02, 0.06)) * (v > 0.03 ? 1 : 0);
      const marginShade = 1 - 0.12 * smooth(across / Math.max(0.001, halfWidth), 0.55, 1);
      const grain = 0.95 + 0.05 * hash2(x, y, 43);
      let shade = 0.9 * marginShade * grain;
      shade = Math.max(shade, midrib * 0.97);
      const index = (y * width + x) * 4;
      const value = Math.round(clamp01(shade) * 255);
      data[index] = value;
      data[index + 1] = value;
      data[index + 2] = value;
      data[index + 3] = Math.round(clamp01(alpha) * 255);
    }
  }
  return finishTexture(data, width, height, 'Lateriflorum_LanceLeaf');
}

/**
 * Ray counts of the plate's three ray cells. FNA gives 8 to 15 (-23) rays; the owner chose
 * 14, 17 and 20 to match a photograph of large late-season heads (15 to 22 narrow rays).
 * Each head takes one of the three (chosen by its position in the vertex shader).
 */
export const CALICO_RAY_VARIANTS = Object.freeze([14, 17, 20]);
/** The ray star fills this share of its half of the plate. */
const STAR_FILL = 0.8;
/** Disc radius as a share of the star radius: about a quarter (0.25 to 0.28) of the tip-to-tip width of the rays, whose mean reach is 0.9 of the star radius. */
const DISC_SHARE = 0.24;
/** Ray half-width as a share of the star radius: straps of constant width ending in a round cap. */
const RAY_HALF = 0.0675;
/** Ray width over the star radius at unit scale (the half-width is drawn constant, about 0.15 of the ray length). */
export const CALICO_RAY_HALF_WIDTH = RAY_HALF;
/** Plate cells, left to right: one per ray variant, the round disc, the pappus tuft. */
const CELLS = CALICO_RAY_VARIANTS.length + 2;
const DISC_CELL = CALICO_RAY_VARIANTS.length;
const CELL_WIDTH = 1 / CELLS;

/** Small seeded generator so the ray layout is the same everywhere and well mixed. */
function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The rays of each plate variant: evenly spread round the whole circle with only a
 * small jitter (+/-15 percent of the spacing), a length of 0.9 of the star
 * radius (+/- 5 percent), and a bend of about +/-3 degrees. The texture draws exactly these,
 * and the tests measure them.
 */
export const CALICO_RAY_LAYOUT = Object.freeze(
  CALICO_RAY_VARIANTS.map((count, variant) => {
    const random = mulberry(1000 + variant * 77);
    const step = (Math.PI * 2) / count;
    const turn = random() * step;
    return Object.freeze(
      Array.from({ length: count }, (_, id) =>
        Object.freeze({
          angle: turn + id * step + (random() - 0.5) * step * 0.1,
          length: 0.9 + (random() - 0.5) * 0.09,
          curl: (random() - 0.5) * 0.105, // radians per unit length: up to +/-3 degrees at the tip
          half: 0.95 + 0.1 * random(),
          shade: 0.9 + 0.1 * random(),
        }),
      ),
    );
  }),
);

/** Disc diameter in metres at unit scale. */
export const CALICO_DISC_DIAMETER_M = 2 * DISC_SHARE * 0.0057;

/**
 * Procedural plate for a calico aster head: one cell per ray variant (14, 17
 * and 20 rays) and a last cell with the soft white pappus tuft of a spent head
 * (5 cells, 5 x size by size). Each ray is a thin strap that tapers to a
 * rounded tip, with its own length (about +/-20 percent), its own slight bend,
 * and uneven spacing around a solid centre that the disc geometry covers.
 * Neutral grey so the instance tint sets the colour. Fuzz is a texture, not
 * geometry (rule 9).
 */
export function createCalicoHeadTexture({ size = 256 } = {}) {
  validatePositiveInteger(size, 'size');
  const width = size * CELLS;
  const data = new Uint8Array(width * size * 4);
  const cellRays = CALICO_RAY_LAYOUT;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const cell = Math.floor(x / size);
      const cx = x - cell * size;
      const px = ((cx + 0.5) / size - 0.5) * 2;
      const py = ((y + 0.5) / size - 0.5) * 2;
      let alpha = 0;
      let shade = 0.9;
      if (cell === DISC_CELL) {
        // A smooth circle filling the cell: the disc geometry is a few triangles, the round edge is this alpha.
        // The circle sits well inside its cell (r = 0.8), so mip levels never pull in the next cell's
        // pixels and the edge stays clean; the centre is darker, as a calico disc's is.
        const r = Math.hypot(px, py);
        alpha = 1 - smooth(r, 0.74, 0.8);
        // A sharp-edged centre dot (one third of the disc's width) is darker in the plate; the
        // fragment shader turns that mark into the orange-red (or dark) centre colour.
        shade = (1 - 0.55 * (1 - smooth(r, 0.13, 0.19))) * (0.97 + 0.03 * hash2(x, y, 11));
      } else if (cell < DISC_CELL) {
        const r = Math.hypot(px, py) / STAR_FILL;
        const theta = Math.atan2(py, px);
        if (r < DISC_SHARE * 0.95) {
          alpha = 1;
          shade = 0.95;
        } else {
          for (const ray of cellRays[cell]) {
            if (r > 1.05) break;
            // The ray's centreline bends a little as it goes out.
            let d = theta - (ray.angle + ray.curl * r);
            d = Math.atan2(Math.sin(d), Math.cos(d));
            const along = r * Math.cos(d);
            const across = Math.abs(r * Math.sin(d));
            if (along <= 0) continue;
            // A strap: constant width, then a round cap at the tip.
            const halfWidth = RAY_HALF * ray.half;
            // Capsule end: the tip is rounded, the ray is a distance field around its centreline.
            const overshoot = Math.max(0, along - (ray.length - halfWidth));
            const dist = Math.hypot(overshoot, across);
            const value = 1 - smooth(dist, halfWidth * 0.7, halfWidth);
            if (value > alpha) {
              alpha = value;
              shade = (0.8 + 0.2 * smooth(r, 0.3, 0.9)) * ray.shade;
            }
          }
        }
      } else {
        const r = Math.hypot(px, py);
        const theta = Math.atan2(py, px) + Math.PI;
        const sector = Math.floor((theta / (Math.PI * 2)) * 40);
        const reach = 0.62 + 0.3 * hash2(sector, 4, 11);
        const hair = 0.5 + 0.5 * Math.sin(theta * 90 + hash2(sector, 7, 3) * 6);
        alpha = 1 - smooth(r, reach - 0.12, reach + 0.04 * hair);
        shade = 0.74 + 0.26 * smooth(r, 0.1, 0.8) * (0.8 + 0.2 * hair);
      }
      const index = (y * width + x) * 4;
      const value = Math.round(clamp01(shade) * 255);
      data[index] = value;
      data[index + 1] = value;
      data[index + 2] = value;
      data[index + 3] = Math.round(clamp01(alpha) * 255);
    }
  }
  return finishTexture(data, width, size, 'Lateriflorum_HeadPlate');
}

// Head frame: +Y along the head axis, origin where the peduncle meets the cup.
// Metres. The cup is 4 mm tall (FNA involucre 4 to 6 mm), the ray plate sits on
// its rim and the disc sits almost flat on it (a very low cone, so its outline stays round from every side).
const STAR_RADIUS = 0.0057;
const PLATE_Y = 0.004;
const RAY_LIFT = 0.0004;
const CUP_RIM_RADIUS = 0.0017;
const CUP_RIM_Y = 0.0036;
const DISC_RADIUS = STAR_RADIUS * DISC_SHARE;
const DISC_APEX_Y = 0.0046;
const PUFF_SIZE = 0.009;
const PUFF_CENTRE_Y = 0.0055;

const WHITE = new THREE.Color(1, 1, 1);
const CUP_GREEN = new THREE.Color(0x6f9448);
// Bud: the head folded into a green ovoid about 5 mm tall with a slightly purple tip.
const BUD_GREEN = new THREE.Color(0x6f9448);
const BUD_TIP = new THREE.Color(0x6f9448).lerp(new THREE.Color(0x7a4f8a), 0.3);
const PUFF_COLOUR = new THREE.Color(0xf1ece2);
const BUD_RADIUS = 0.0017;
const BUD_RING_Y = 0.0032;
const BUD_TOP_Y = 0.0052;
const BUD_DISC_APEX_Y = 0.0006;
const BUD_DISC_RING_Y = 0.0024;

/** Drawn width of an open head at unit scale: the ray tips (0.99 of the star radius at most). */
export const CALICO_STAR_RADIUS_M = STAR_RADIUS;
export const CALICO_HEAD_DRAWN_WIDTH_M = 2 * STAR_RADIUS * 0.945;

function pushVertex(buffers, point, colour, { ray = 0, head = 0, disc = 0, uv = null, bud = null } = {}) {
  buffers.positions.push(point.x, point.y, point.z);
  const budPoint = bud?.point ?? point;
  const budColour = bud?.colour ?? colour;
  buffers.budPositions.push(budPoint.x, budPoint.y, budPoint.z);
  buffers.budColors.push(budColour.r, budColour.g, budColour.b);
  buffers.colors.push(colour.r, colour.g, colour.b);
  buffers.rayWeights.push(ray);
  buffers.headWeights.push(head);
  buffers.discWeights.push(disc);
  buffers.normals.push(0, 1, 0);
  if (uv) buffers.uvs.push(uv[0], uv[1]);
  else {
    // Planar over the star, in the left half of the plate; the star radius maps to the star's
    // unit radius on the plate.
    // Variant 0's cell is centred at u = CELL_WIDTH / 2; the vertex shader moves a head to its own
    // variant's cell.
    const k = (CELL_WIDTH / 2) * STAR_FILL / STAR_RADIUS;
    buffers.uvs.push(CELL_WIDTH / 2 + point.x * k, 0.5 + point.z * k * (2 / CELL_WIDTH));
  }
  return buffers.positions.length / 3 - 1;
}

/**
 * One calico aster capitulum in one draw, authored in metres (about 11 mm
 * across) with local +Y along the head axis: a green cup, a flat plate of 11
 * white rays, a small disc cone above it, and the soft pappus tuft of a spent
 * head. The star is a fan of `sides` triangles, or a quad when `sides` is 0;
 * the disc is a textured cone of `discSides` triangles whose plate cell cuts it to a circle, or one flat triangle when it
 * is 1; the cup is a cone of `cupSides` triangles (0 none); the puff is
 * `puff` textured cards.
 *
 * Vertex attributes carry the contract with the renderer's shader:
 * `calicoRay` (ray vertices collapse as a head buds or sheds its rays),
 * `calicoHead` (puff vertices show only on spent heads), `calicoDisc` (disc
 * vertices take their colour from the per-head disc hue, independent of the
 * white rays), `calicoBudPos` and `calicoBudColor` (the folded bud).
 */
export function createCalicoHeadGeometry({ sides = 6, discSides = 5, cupSides = 5, puff = 1 } = {}) {
  if (!Number.isInteger(sides) || (sides !== 0 && (sides < 5 || sides > 24))) {
    throw new RangeError('sides must be 0 (a quad) or an integer from 5 to 24.');
  }
  if (!Number.isInteger(discSides) || discSides < 1 || discSides > 8) {
    throw new RangeError('discSides must be an integer from 1 to 8.');
  }
  if (!Number.isInteger(cupSides) || (cupSides !== 0 && (cupSides < 3 || cupSides > 8))) {
    throw new RangeError('cupSides must be 0 or an integer from 3 to 8.');
  }
  if (![0, 1, 2].includes(puff)) throw new RangeError('puff must be 0, 1 (an upright card) or 2 (crossed cards).');
  const buffers = {
    positions: [], colors: [], indices: [], rayWeights: [], headWeights: [], discWeights: [],
    normals: [], uvs: [], budPositions: [], budColors: [],
  };
  const P = (x, y, z) => new THREE.Vector3(x, y, z);

  if (sides === 0) {
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz], k) =>
      pushVertex(buffers, P(sx * STAR_RADIUS, PLATE_Y, sz * STAR_RADIUS), WHITE, {
        ray: 1,
        bud: { point: P(sx * BUD_RADIUS * 0.7, k % 2 ? BUD_TOP_Y - 0.001 : BUD_DISC_APEX_Y + 0.002, sz * BUD_RADIUS * 0.7), colour: k % 2 ? BUD_TIP : BUD_GREEN },
      }),
    );
    buffers.indices.push(corners[0], corners[2], corners[1], corners[0], corners[3], corners[2]);
  } else {
    const centre = pushVertex(buffers, P(0, PLATE_Y + 0.0002, 0), WHITE, {
      ray: 1,
      bud: { point: P(0, BUD_TOP_Y, 0), colour: BUD_TIP },
    });
    const ring = [];
    // Circumscribe the circle of rays, so a hexagon still holds the whole star.
    const ringRadius = STAR_RADIUS / Math.cos(Math.PI / sides);
    for (let side = 0; side < sides; side += 1) {
      const angle = (side / sides) * Math.PI * 2;
      ring.push(
        pushVertex(buffers, P(Math.cos(angle) * ringRadius, PLATE_Y + RAY_LIFT, Math.sin(angle) * ringRadius), WHITE, {
          ray: 1,
          bud: { point: P(Math.cos(angle) * BUD_RADIUS, BUD_RING_Y, Math.sin(angle) * BUD_RADIUS), colour: BUD_GREEN },
        }),
      );
    }
    for (let side = 0; side < sides; side += 1) {
      buffers.indices.push(centre, ring[(side + 1) % sides], ring[side]);
    }
  }

  // Disc: a small cone above the plate whose colour is the per-head disc hue.
  if (discSides === 1) {
    const flat = [0, 1, 2].map((k) => {
      const a = (k / 3) * Math.PI * 2;
      return pushVertex(buffers, P(Math.cos(a) * DISC_RADIUS * 1.6, PLATE_Y + 0.0012, Math.sin(a) * DISC_RADIUS * 1.6), WHITE, {
        disc: 1,
        bud: { point: P(Math.cos(a) * BUD_RADIUS * 0.7, [0.001, 0.0035, 0.005][k], Math.sin(a) * BUD_RADIUS * 0.7), colour: BUD_GREEN },
      });
    });
    buffers.indices.push(flat[0], flat[2], flat[1]);
  } else {
    // A textured fan: the base polygon circumscribes the disc's circle and the plate's disc cell
    // cuts it round, so a four-triangle cone reads as a smooth circle. UVs map the circle to the cell.
    const discUv = (x, z) => [
      DISC_CELL * CELL_WIDTH + CELL_WIDTH / 2 + (x / (2 * DISC_RADIUS)) * 0.8 * CELL_WIDTH,
      0.5 + (z / (2 * DISC_RADIUS)) * 0.8,
    ];
    // discSides 2 is a flat quad of two triangles (the cone rises only 0.3 mm, so it reads the same).
    const quad = discSides === 2;
    const sidesDrawn = quad ? 4 : discSides;
    const apex = quad ? -1 : pushVertex(buffers, P(0, DISC_APEX_Y, 0), WHITE, {
      disc: 1,
      uv: discUv(0, 0),
      bud: { point: P(0, BUD_DISC_APEX_Y, 0), colour: BUD_GREEN },
    });
    const base = [];
    // The polygon's inradius is 1.2 disc radii, so the circle in the plate never meets a polygon edge.
    const baseRadius = (DISC_RADIUS * 1.2) / Math.cos(Math.PI / sidesDrawn);
    for (let side = 0; side < sidesDrawn; side += 1) {
      const a = ((side + 0.5) / sidesDrawn) * Math.PI * 2;
      const x = Math.cos(a) * baseRadius;
      const z = Math.sin(a) * baseRadius;
      base.push(
        pushVertex(buffers, P(x, PLATE_Y + 0.0003, z), WHITE, {
          disc: 1,
          uv: discUv(x, z),
          bud: { point: P(Math.cos(a) * BUD_RADIUS, BUD_DISC_RING_Y, Math.sin(a) * BUD_RADIUS), colour: BUD_GREEN },
        }),
      );
    }
    if (quad) buffers.indices.push(base[0], base[3], base[2], base[0], base[2], base[1]);
    else {
      for (let side = 0; side < sidesDrawn; side += 1) {
        buffers.indices.push(apex, base[(side + 1) % sidesDrawn], base[side]);
      }
    }
  }

  // Cup: the green involucre, a cone from the peduncle tip up to the ray plate. It stays put on a bud.
  if (cupSides > 0) {
    const apex = pushVertex(buffers, P(0, 0, 0), CUP_GREEN);
    const rim = [];
    for (let side = 0; side < cupSides; side += 1) {
      const a = (side / cupSides) * Math.PI * 2;
      rim.push(pushVertex(buffers, P(Math.cos(a) * CUP_RIM_RADIUS, CUP_RIM_Y, Math.sin(a) * CUP_RIM_RADIUS), CUP_GREEN));
    }
    for (let side = 0; side < cupSides; side += 1) {
      buffers.indices.push(apex, rim[side], rim[(side + 1) % cupSides]);
    }
  }

  if (puff > 0) {
    const h = PUFF_SIZE / 2;
    const quad = (axisX, axisZ) => {
      const pts = [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]].map(([sx, sy, u, v]) =>
        pushVertex(buffers, P(sx * h * axisX, PUFF_CENTRE_Y + sy * h * 0.9, sx * h * axisZ), PUFF_COLOUR, {
          head: 1,
          uv: [1 - CELL_WIDTH + u * CELL_WIDTH, v],
        }),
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
    userData: { organ: 'lateriflorum-capitulum', sides, discSides, cupSides, puff, unitDiameter: CALICO_HEAD_DRAWN_WIDTH_M },
  });
  geometry.setAttribute('calicoRay', new THREE.Float32BufferAttribute(buffers.rayWeights, 1));
  geometry.setAttribute('calicoHead', new THREE.Float32BufferAttribute(buffers.headWeights, 1));
  geometry.setAttribute('calicoDisc', new THREE.Float32BufferAttribute(buffers.discWeights, 1));
  geometry.setAttribute('calicoBudPos', new THREE.Float32BufferAttribute(buffers.budPositions, 3));
  geometry.setAttribute('calicoBudColor', new THREE.Float32BufferAttribute(buffers.budColors, 3));
  return geometry;
}

/** Cells of the bloom plate: young (yellow-cream centres), mid (pink) and late (magenta). */
export const CALICO_BLOOM_CELLS = 3;
const BLOOM_MIX = [
  [0.8, 0.2, 0],
  [0.25, 0.5, 0.25],
  [0, 0.1, 0.9],
];
const BLOOM_DOT = [
  [255, 189, 26],
  [225, 133, 133],
  [158, 31, 97],
];

/**
 * Plate for the bloom cards: three cells (young, mid, late) each a soft strip of tiny
 * white-ray flowers with a coloured centre dot, in the same yellow / pink / magenta mix
 * the heads move through. Each flower is a 12-ray star about 7 mm across at card scale;
 * a strip is 96 x 256 texels for a card about 2.4 x 6 cm. Colour is baked, the card tint
 * is white, and brown for seed comes from the shader.
 */
export function createCalicoBloomTexture({ cellWidth = 96, height = 256 } = {}) {
  validatePositiveInteger(cellWidth, 'cellWidth');
  validatePositiveInteger(height, 'height');
  const width = cellWidth * CALICO_BLOOM_CELLS;
  const data = new Uint8Array(width * height * 4);
  const reach = 15;
  for (let cell = 0; cell < CALICO_BLOOM_CELLS; cell += 1) {
    const random = mulberry(5000 + cell * 31);
    const flowers = [];
    for (let i = 0; i < 34; i += 1) {
      const pick = random();
      const mix = BLOOM_MIX[cell];
      const colour = pick < mix[0] ? 0 : pick < mix[0] + mix[1] ? 1 : 2;
      flowers.push({
        x: reach + 2 + random() * (cellWidth - 2 * reach - 4),
        y: reach + 2 + random() * (height - 2 * reach - 4),
        turn: random() * Math.PI,
        size: 0.8 + 0.35 * random(),
        colour,
      });
    }
    flowers.sort((a, b) => a.y - b.y);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < cellWidth; x += 1) {
        let alpha = 0;
        let r = 0;
        let g = 0;
        let b = 0;
        for (const flower of flowers) {
          const dx = x + 0.5 - flower.x;
          const dy = y + 0.5 - flower.y;
          const d = Math.hypot(dx, dy) / flower.size;
          if (d > reach) continue;
          const theta = Math.atan2(dy, dx) + flower.turn;
          const star = 0.55 + 0.45 * Math.pow(Math.abs(Math.cos(theta * 6)), 2.2);
          const rayEdge = reach * 0.92 * star;
          const a = 1 - smooth(d, rayEdge - 1.6, rayEdge);
          if (a <= 0.02) continue;
          const dot = 1 - smooth(d, 3.4, 4.2);
          const [dr, dg, db] = BLOOM_DOT[flower.colour];
          const shade = 0.96 - 0.04 * hash2(x, y, 7);
          const cr = 255 * shade * (1 - dot) + dr * dot;
          const cg = 255 * shade * (1 - dot) + dg * dot;
          const cb = 255 * shade * (1 - dot) + db * dot;
          // Later (lower) flowers sit in front.
          const over = a + alpha * (1 - a);
          r = (cr * a + r * alpha * (1 - a)) / Math.max(over, 1e-6);
          g = (cg * a + g * alpha * (1 - a)) / Math.max(over, 1e-6);
          b = (cb * a + b * alpha * (1 - a)) / Math.max(over, 1e-6);
          alpha = over;
        }
        const index = (y * width + cell * cellWidth + x) * 4;
        data[index] = Math.round(r);
        data[index + 1] = Math.round(g);
        data[index + 2] = Math.round(b);
        data[index + 3] = Math.round(clamp01(alpha) * 255);
      }
    }
  }
  return finishTexture(data, width, height, 'Lateriflorum_BloomPlate');
}
