/**
 * The organs: one flower head that carries every stage, and one narrow leaf.
 * Sizes and colours come from the profile.
 */
import * as THREE from 'three';

import { finishGeometry } from '../../organ-geometry.js';

const TAU = Math.PI * 2;

/** Triangle buffers that keep every face turned up or outward. */
function buffersFor() {
  return { positions: [], colors: [], uvs: [], indices: [], rayWeights: [], headWeights: [] };
}

function vertex(buffers, x, y, z, colour, ray = 0, head = 0, uv = PLAIN_UV) {
  buffers.uvs.push(uv[0], uv[1]);
  buffers.positions.push(x, y, z);
  buffers.colors.push(colour.r, colour.g, colour.b);
  buffers.rayWeights.push(ray);
  buffers.headWeights.push(head);
  return buffers.positions.length / 3 - 1;
}

/** A face wound so its normal points up (flat organs seen from above). */
function upFace(buffers, a, b, c) {
  const p = (i) => new THREE.Vector3().fromArray(buffers.positions, i * 3);
  const normal = p(b).sub(p(a)).cross(p(c).sub(p(a)));
  if (normal.y >= 0) buffers.indices.push(a, b, c);
  else buffers.indices.push(a, c, b);
}

/**
 * The head plate: three ray shapes side by side, then a disc of florets over a
 * plain white patch that every untextured part samples.
 */
const CELL = 192;
const PLATE = Object.freeze({ width: CELL * 4, height: CELL * 2 });
const PLAIN_UV = Object.freeze([0.875, 0.25]);

/**
 * Three ray outlines, each three or four soft lobes: [centre across -1..1,
 * length 0..1, half width of the lobe]. The middle ones reach furthest.
 */
const RAY_SHAPES = Object.freeze([
  { lobes: [[-0.68, 0.89, 0.24], [-0.24, 0.995, 0.23], [0.24, 0.965, 0.22], [0.7, 0.87, 0.23]], grooves: [-0.46, 0.0, 0.47] },
  { lobes: [[-0.57, 0.91, 0.31], [0.05, 1, 0.3], [0.64, 0.9, 0.29]], grooves: [-0.3, 0.34] },
  { lobes: [[-0.72, 0.86, 0.23], [-0.3, 0.94, 0.21], [0.18, 1, 0.27], [0.69, 0.915, 0.24]], grooves: [-0.5, -0.07, 0.43] },
]);

const smooth = (value, from, to) => THREE.MathUtils.smoothstep(value, from, to);

/** Coverage and grey level of one ray at (across -1..1, along 0..1). */
function rayTexel(shape, u, v, pixel) {
  // Narrow at the claw, widest near the tip.
  const side = 0.24 + 0.76 * Math.pow(Math.sin(Math.min(1, v / 0.76) * (Math.PI / 2)), 1.25) - 0.1 * smooth(v, 0.78, 1);
  let top = 0;
  for (const [centre, length, half] of shape.lobes) {
    const d = Math.abs(u - centre) / half;
    top = Math.max(top, length - 0.11 * Math.pow(d, 1.6));
  }
  const alpha = Math.min(smooth(side - Math.abs(u), -pixel, pixel), smooth(top - v, -pixel * 0.4, pixel * 0.4));
  let shade = 0.99;
  for (const groove of shape.grooves) {
    // Veins fan out from the claw.
    const at = groove * side;
    const line = 1 - smooth(Math.abs(u - at), 0.015, 0.085);
    shade -= 0.13 * line * smooth(v, 0.04, 0.3) * (1 - 0.35 * smooth(v, 0.8, 1));
  }
  // A darker rim keeps the edge of an overlapping ray readable.
  shade -= 0.14 * smooth(Math.abs(u) / Math.max(side, 0.001), 0.72, 1);
  return [alpha, shade];
}

/** Florets packed in a golden-angle spiral. */
const FLORETS = Object.freeze(
  Array.from({ length: 74 }, (_, i) => {
    const r = 0.9 * Math.sqrt((i + 0.5) / 74);
    const a = i * Math.PI * (3 - Math.sqrt(5));
    return [Math.cos(a) * r, Math.sin(a) * r];
  }),
);

/** Coverage and grey level of the disc at (x, z) in disc radii. */
function discTexel(x, z, pixel) {
  const radius = Math.hypot(x, z);
  const alpha = 1 - smooth(radius, 1 - pixel, 1 + pixel);
  let nearest = 1;
  let which = 0;
  FLORETS.forEach(([fx, fz], i) => {
    const d = Math.hypot(x - fx, z - fz);
    if (d < nearest) {
      nearest = d;
      which = i;
    }
  });
  // Each floret a small lit bead with a dark gap round it.
  let shade = 1 - 0.16 * smooth(nearest, 0.045, 0.125);
  shade *= 0.9 + 0.1 * ((which * 7) % 5) / 4;
  // A touch darker toward the rim, with short dark anthers round the edge.
  shade *= 1 - 0.05 * smooth(radius, 0.55, 1);
  if (radius > 0.7 && (which * 5) % 9 < 4) shade *= 1 - 0.26 * (1 - smooth(nearest, 0.03, 0.08));
  return [alpha, shade];
}

let plate = null;

/** The plate's pixels, painted once however often the texture is remade. */
function paintPlate() {
  const { width, height } = PLATE;
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const cell = Math.floor(x / CELL);
      const u = ((x - cell * CELL + 0.5) / CELL) * 2 - 1;
      let alpha = 1;
      let shade = 1;
      if (cell < 3) {
        [alpha, shade] = rayTexel(RAY_SHAPES[cell], u, (y + 0.5) / height, 2 / CELL);
      } else if (y >= CELL) {
        const z = ((y - CELL + 0.5) / CELL) * 2 - 1;
        // The disc fills most of its cell; its surround keeps the rim colour.
        [alpha, shade] = discTexel(u / 0.92, z / 0.92, 2 / CELL);
      }
      const at = (y * width + x) * 4;
      const grey = Math.round(Math.max(0, Math.min(1, shade)) * 255);
      data[at] = grey;
      data[at + 1] = grey;
      data[at + 2] = grey;
      data[at + 3] = Math.round(alpha * 255);
    }
  }
  return data;
}

export function createCoreopsisHeadTexture() {
  const { width, height } = PLATE;
  plate ??= paintPlate();
  const texture = new THREE.DataTexture(plate, width, height, THREE.RGBAFormat);
  texture.name = 'Coreopsis_HeadPlate';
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
 * Eight rays, each its own: [turn off the even spacing in degrees, half width
 * and length as shares of the head radius, lift in metres, tilt across].
 * Some neighbours overlap, some only touch, some leave a narrow wedge.
 */
const RAYS = Object.freeze([
  [3.5, 0.3, 1, 0.0007, 0.0002],
  [-3, 0.255, 0.92, 0.0001, -0.0002],
  [1, 0.318, 0.99, 0.0009, 0.0003],
  [-4.5, 0.235, 0.95, 0.0003, 0.0001],
  [2.5, 0.33, 1, 0.0006, -0.0003],
  [-1, 0.27, 0.89, 0, 0.0002],
  [4.5, 0.238, 0.97, 0.0008, -0.0001],
  [-2.5, 0.29, 0.94, 0.0002, 0.0003],
]);

/** Rows along a ray for each rung; rung 2 is one wedge. */
const RAY_ROWS = Object.freeze([[0, 0.5, 1], [0, 1], null]);

function appendRays(buffers, level, { rays, radiusM, discRadiusM, base, tip }) {
  const inner = discRadiusM * 0.6;
  const rows = RAY_ROWS[level];
  for (let ray = 0; ray < rays; ray += 1) {
    const [turn, width, long, lift, tilt] = RAYS[ray % RAYS.length];
    const angle = (ray / rays) * TAU + THREE.MathUtils.degToRad(turn);
    const rx = Math.cos(angle);
    const rz = Math.sin(angle);
    const length = radiusM * long - inner;
    const half = radiusM * width;
    const cell = (ray * 2) % 3;
    const point = (along, across) => {
      const r = inner + length * along;
      const w = half * across;
      // Shallow saucer: rising from the disc and levelling toward the tip.
      const y = 0.0028 + lift + 0.0042 * along - 0.0012 * along * along + tilt * across;
      const uv = [(cell + 0.5 + across * 0.495) / 4, 0.004 + along * 0.992];
      const colour = base.clone().lerp(tip, Math.min(1, along * 1.5));
      return vertex(buffers, rx * r - rz * w, y, rz * r + rx * w, colour, 1, 0, uv);
    };
    if (!rows) {
      upFace(buffers, point(0, 0), point(1, -1), point(1, 1));
      continue;
    }
    const ids = rows.map((along) => [point(along, -1), point(along, 1)]);
    for (let row = 0; row < ids.length - 1; row += 1) {
      upFace(buffers, ids[row][0], ids[row][1], ids[row + 1][1]);
      upFace(buffers, ids[row][0], ids[row + 1][1], ids[row + 1][0]);
    }
  }
}

/**
 * The raised button of florets: a low dome whose round, grainy outline is the
 * plate's, with short tufts standing round its edge.
 */
function appendDisc(buffers, { segments, mid, tufts }, { radiusM, rim, centre }) {
  // The polygon circumscribes the painted circle.
  const outer = radiusM / Math.cos(Math.PI / segments);
  const at = (r, angle, y, colour) => {
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    const uv = [0.875 + (x / radiusM) * 0.115, 0.75 + (z / radiusM) * 0.23];
    return vertex(buffers, x, y, z, colour, 1, 0, uv);
  };
  const top = at(0, 0, 0.0092, centre);
  const ring = (r, y, colour) => Array.from({ length: segments }, (_, i) => at(r, (i / segments) * TAU, y, colour));
  const edge = ring(outer, 0.0052, rim);
  const shoulder = mid ? ring(outer * 0.66, 0.0083, centre.clone().lerp(rim, 0.25)) : null;
  for (let i = 0; i < segments; i += 1) {
    const j = (i + 1) % segments;
    if (shoulder) {
      upFace(buffers, edge[i], edge[j], shoulder[j]);
      upFace(buffers, edge[i], shoulder[j], shoulder[i]);
      upFace(buffers, shoulder[i], shoulder[j], top);
    } else {
      upFace(buffers, edge[i], edge[j], top);
    }
  }
  const dark = rim.clone().multiplyScalar(0.72);
  for (let i = 0; i < tufts; i += 1) {
    const angle = ((i + 0.3 * Math.sin(i * 4.1)) / tufts) * TAU;
    const root = (turn) => {
      const x = Math.cos(angle + turn) * radiusM * 0.88;
      const z = Math.sin(angle + turn) * radiusM * 0.88;
      return vertex(buffers, x, 0.0066, z, dark, 1);
    };
    const reach = radiusM * (0.98 + 0.08 * Math.sin(i * 2.7));
    const point = vertex(
      buffers,
      Math.cos(angle) * reach,
      0.0089 + 0.0007 * Math.sin(i * 1.9),
      Math.sin(angle) * reach,
      dark,
      1,
    );
    upFace(buffers, root(-0.09), root(0.09), point);
  }
}

/** The star of narrow pointed bracts under the head and round the bud. */
function appendBracts(buffers, count, { colour, reachM }) {
  for (let i = 0; i < count; i += 1) {
    const angle = ((i + 0.5) / count) * TAU;
    const rx = Math.cos(angle);
    const rz = Math.sin(angle);
    const w = 0.0022;
    const a = vertex(buffers, rx * 0.002 - rz * w, 0.0012, rz * 0.002 + rx * w, colour);
    const b = vertex(buffers, rx * 0.002 + rz * w, 0.0012, rz * 0.002 - rx * w, colour);
    const tip = vertex(buffers, rx * reachM, 0.0022, rz * reachM, colour);
    upFace(buffers, a, b, tip);
  }
}

/**
 * The round bud, which tinted brown is also the seed cup. Its vertices carry
 * the head flag, so it shows only while the rays are away.
 */
function appendBall(buffers, { segments, middle, teeth, colour }) {
  const rings = middle ? [[0.0062, 0.0034], [0.0056, 0.0088]] : [[0.0064, 0.0062]];
  const height = 0.012;
  const outward = (a, b, c) => {
    const p = (i) => new THREE.Vector3().fromArray(buffers.positions, i * 3);
    const normal = p(b).sub(p(a)).cross(p(c).sub(p(a)));
    const out = p(a).add(p(b)).add(p(c)).multiplyScalar(1 / 3).sub(new THREE.Vector3(0, height / 2, 0));
    if (normal.dot(out) >= 0) buffers.indices.push(a, b, c);
    else buffers.indices.push(a, c, b);
  };
  const shade = colour.clone().multiplyScalar(0.8);
  const bottom = vertex(buffers, 0, 0, 0, shade, 0, 1);
  const top = vertex(buffers, 0, height, 0, colour, 0, 1);
  const grid = rings.map(([r, y]) =>
    Array.from({ length: segments }, (_, i) => {
      const angle = (i / segments) * TAU;
      return vertex(buffers, Math.cos(angle) * r, y, Math.sin(angle) * r, y < height / 2 ? shade : colour, 0, 1);
    }),
  );
  for (let i = 0; i < segments; i += 1) {
    const j = (i + 1) % segments;
    outward(bottom, grid[0][i], grid[0][j]);
    if (middle) {
      outward(grid[0][i], grid[1][i], grid[1][j]);
      outward(grid[0][i], grid[1][j], grid[0][j]);
    }
    outward(grid.at(-1)[i], top, grid.at(-1)[j]);
  }
  for (let i = 0; i < teeth; i += 1) {
    const angle = ((i + 0.5) / teeth) * TAU;
    const at = (turn, r, y) => vertex(buffers, Math.cos(angle + turn) * r, y, Math.sin(angle + turn) * r, shade, 0, 1);
    outward(at(-0.35, 0.0042, 0.0102), at(0, 0.0052, 0.0138), at(0.35, 0.0042, 0.0102));
  }
}

const HEAD_RUNGS = Object.freeze([
  { disc: { segments: 10, mid: true, tufts: 12 }, bracts: 8, segments: 6, middle: true, teeth: 6 },
  { disc: { segments: 6, mid: false, tufts: 0 }, bracts: 4, segments: 5, middle: false, teeth: 0 },
  { disc: { segments: 4, mid: false, tufts: 0 }, bracts: 0, segments: 4, middle: false, teeth: 0 },
]);

/**
 * One whole head in one draw, in metres with +Y along the head axis and the
 * base of the bracts at the origin. `magnusRay` marks the rays and disc, which
 * the renderer draws in or away; `magnusHead` marks the bud and seed cup. The
 * names are the library's shared ray-morph contract.
 */
export function createCoreopsisHeadGeometry({
  level = 0,
  rays = 8,
  diameterM = 0.044,
  discRadiusM = 0.0064,
  colours,
} = {}) {
  const rung = HEAD_RUNGS[level];
  if (!rung) throw new RangeError('level must be 0, 1 or 2.');
  const colour = (key) => new THREE.Color(colours[key]);
  const buffers = buffersFor();
  appendBracts(buffers, rung.bracts, { colour: colour('bract'), reachM: diameterM * 0.33 });
  appendRays(buffers, level, {
    rays,
    radiusM: diameterM / 2,
    discRadiusM,
    base: colour('rayBase'),
    tip: colour('rayTip'),
  });
  appendDisc(buffers, rung.disc, { radiusM: discRadiusM, rim: colour('discRim'), centre: colour('discCentre') });
  appendBall(buffers, { ...rung, colour: colour('bud') });
  const geometry = finishGeometry({
    ...buffers,
    // The longest ray tip, as painted; the card corners beyond it are cut away.
    userData: {
      organ: 'coreopsis-head',
      level,
      rays,
      diameterM,
      drawnDiameterM: diameterM * Math.max(...RAYS.slice(0, rays).map((ray) => ray[2])),
    },
  });
  geometry.setAttribute('magnusRay', new THREE.Float32BufferAttribute(buffers.rayWeights, 1));
  geometry.setAttribute('magnusHead', new THREE.Float32BufferAttribute(buffers.headWeights, 1));
  return geometry;
}

/** Leaf outline rows as [along, half width] in a unit card. */
const LEAF_RUNGS = Object.freeze([
  [[0, 0.09], [0.3, 0.16], [0.56, 0.45], [0.74, 0.5], [0.9, 0.3], [1, 0]],
  [[0, 0.1], [0.66, 0.5], [1, 0]],
  [[0, 0], [0.64, 0.5], [1, 0]],
]);

/**
 * A narrow lance leaf on a thin stalk, widest past the middle, rising and
 * bending over at the tip. Unit width and length; +Z is its upper face.
 */
export function createCoreopsisLeafGeometry({ level = 0 } = {}) {
  const rows = LEAF_RUNGS[level];
  if (!rows) throw new RangeError('level must be 0, 1 or 2.');
  const positions = [];
  const colors = [];
  const uvs = [];
  const indices = [];
  const ids = rows.map(([s, half]) => {
    const sides = half === 0 ? [0] : [-half, half];
    return sides.map((x) => {
      positions.push(x, s, -0.2 * s * s);
      const shade = 0.86 + 0.14 * s;
      colors.push(shade, shade, shade);
      uvs.push(0.5, s);
      return positions.length / 3 - 1;
    });
  });
  for (let row = 0; row < ids.length - 1; row += 1) {
    const [a, b = a] = ids[row];
    const [c, d = c] = ids[row + 1];
    if (a !== b) indices.push(a, b, d);
    if (c !== d) indices.push(a, d, c);
  }
  return finishGeometry({
    positions,
    colors,
    indices,
    uvs,
    userData: { organ: 'coreopsis-leaf', level },
  });
}
