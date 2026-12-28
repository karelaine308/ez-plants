import * as THREE from 'three';

import { finishGeometry, fract, validatePositiveInteger } from '../../organ-geometry.js';

const clamp01 = (value) => Math.max(0, Math.min(1, value));
const smooth = THREE.MathUtils.smoothstep;

/** Share of the leaf card taken by the bare stalk. */
const PETIOLE = 0.1;

/** Half-width of the blade, in card lengths: broad and rounded low, drawn to a point. */
function bladeHalfWidth(t) {
  if (t <= 0 || t >= 1) return 0;
  const base = smooth(t, 0, 0.3);
  return 0.27 * (0.12 + 0.88 * base) * Math.pow(1 - Math.pow(t, 1.7), 1.05);
}

/**
 * Procedural leaf plate: one simple blade, broadly triangular at the base,
 * coarsely toothed, with three main veins, on a short stalk (v = 0). Neutral,
 * so the instance colour sets the hue.
 */
export function createFalseSunflowerLeafTexture({ width = 192, height = 320, aspect = 0.66 } = {}) {
  validatePositiveInteger(width, 'width');
  validatePositiveInteger(height, 'height');
  const data = new Uint8Array(width * height * 4);
  const aa = 1.2 / height;
  for (let y = 0; y < height; y += 1) {
    const v = (y + 0.5) / height;
    for (let x = 0; x < width; x += 1) {
      const px = ((x + 0.5) / width - 0.5) * aspect;
      const d = Math.abs(px);
      const t = (v - PETIOLE) / (1 - PETIOLE - 0.01);
      // Forward-pointing coarse teeth.
      const tooth = 1 - 0.06 * fract(t * 18 - d * 11);
      const half = bladeHalfWidth(t) * tooth;
      let cover = half > 0 ? 1 - smooth(d, half - aa, half + aa) : 0;
      // The stalk's shape comes from the card's geometry; the plate is solid there
      // so that no mipmap level can thin the stalk away and leave a leaf floating.
      // A solid midrib near the stalk does the same for the blade's narrow base.
      if (v < PETIOLE || (t < 0.3 && d < 0.04)) cover = 1;
      const midrib = 1 - smooth(d, 0.002, 0.008);
      const sideAt = 0.145 * Math.sin(Math.PI * clamp01(t / 1.25));
      const side = t > 0 && t < 0.68 ? 1 - smooth(Math.abs(d - sideAt), 0.0015, 0.006) : 0;
      const rib = Math.max(midrib, side);
      const grain = 0.95 + 0.05 * fract(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453);
      const shade = Math.max(0.91 * grain, v < PETIOLE ? 0.95 : rib);
      const index = (y * width + x) * 4;
      const value = Math.round(clamp01(shade) * 255);
      data[index] = value;
      data[index + 1] = value;
      data[index + 2] = value;
      data[index + 3] = Math.round(clamp01(cover) * 255);
    }
  }
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  texture.name = 'Heliopsis_Leaf';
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
 * A leaf on its stalk, seven triangles: a narrow stalk rooted at the origin,
 * then a blade folded along its midrib with a drooping tip. Unit width and
 * length, local +Y along the leaf and +Z out of its top face.
 */
export function createFalseSunflowerLeafGeometry() {
  const positions = [];
  const uvs = [];
  const vertex = (u, v) => {
    positions.push(u, v, Math.abs(u) * 0.3 - 0.5 * v * v * v);
    uvs.push(u + 0.5, v);
    return uvs.length / 2 - 1;
  };
  // The stalk is widest where it joins the stem and runs into the midrib.
  const rootLeft = vertex(-0.065, 0);
  const rootRight = vertex(0.065, 0);
  const neck = vertex(0, PETIOLE + 0.14);
  const base = [vertex(-0.4, PETIOLE), vertex(0, PETIOLE), vertex(0.4, PETIOLE)];
  const mid = [vertex(-0.5, 0.52), vertex(0, 0.52), vertex(0.5, 0.52)];
  const tip = vertex(0, 1);
  const indices = [rootLeft, rootRight, neck];
  for (let column = 0; column < 2; column += 1) {
    indices.push(base[column], base[column + 1], mid[column], base[column + 1], mid[column + 1], mid[column]);
    indices.push(mid[column], mid[column + 1], tip);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

const DISK_RADIUS = 0.0095;
const CONE_HEIGHT = 0.01;
const RAY_LENGTH = 0.025;
export const RAY_HALF_WIDTH = 0.0055;

function push(buffers, x, y, z, colour, ray = 0) {
  buffers.positions.push(x, y, z);
  buffers.colors.push(colour.r, colour.g, colour.b);
  buffers.rayWeights.push(ray);
  buffers.headWeights.push(0);
  return buffers.positions.length / 3 - 1;
}

function appendRay(buffers, { angle, sequence, segments, columns, colour, halfWidth }) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const length = RAY_LENGTH * (0.92 + 0.16 * fract((sequence + 1) * 0.754877666));
  const lift = 0.05 + 0.14 * fract((sequence + 1) * 0.569840291);
  const root = DISK_RADIUS * 0.85;
  const vertex = (s, side, extra, tint) => {
    const r = root + length * s;
    const y = 0.0022 + Math.sin(lift) * length * s + extra + (sequence % 2) * 0.0004;
    return push(buffers, cos * r - sin * side, y, sin * r + cos * side, tint, 1);
  };
  const deep = colour.clone().multiplyScalar(0.86);
  // Narrow at the root, then nearly parallel-sided, widest around the outer two
  // thirds, cupped, and closing quickly to a small tip.
  if (columns === 3) {
    const root = [-1, 1].map((o) => vertex(0, o * halfWidth * 0.42, 0, deep));
    const low = [-1, 1].map((o) => vertex(0.3, o * halfWidth * 0.84, 0.0012, colour));
    const high = [-1, 0, 1].map((o) => vertex(0.76, o * halfWidth, o === 0 ? -0.0003 : 0.0014, colour));
    const tip = vertex(1, 0, 0.0006, colour);
    buffers.indices.push(root[0], root[1], low[0], root[1], low[1], low[0]);
    buffers.indices.push(low[0], high[1], high[0], low[0], low[1], high[1], low[1], high[2], high[1]);
    buffers.indices.push(high[0], high[1], tip, high[1], high[2], tip);
    return;
  }
  const root0 = vertex(0, -halfWidth * 0.4, 0, deep);
  const root1 = vertex(0, halfWidth * 0.4, 0, deep);
  const wide0 = vertex(0.76, -halfWidth, 0, colour);
  const wide1 = vertex(0.76, halfWidth, 0, colour);
  const tip = vertex(1, 0, 0, colour);
  buffers.indices.push(root0, root1, wide0, root1, wide1, wide0, wide0, wide1, tip);
}

function appendCone(buffers, { radialSegments, rings, disk }) {
  const shade = (k) => disk.clone().multiplyScalar(k);
  const grid = [];
  for (let ring = 0; ring < rings; ring += 1) {
    const t = ring / rings;
    const radius = DISK_RADIUS * Math.sqrt(Math.max(0, 1 - t * t * 0.9));
    const line = [];
    for (let side = 0; side < radialSegments; side += 1) {
      const angle = ((side + (ring % 2) * 0.5) / radialSegments) * Math.PI * 2;
      // Mottled, so the disk reads as packed florets.
      const colour = shade([0.62, 1.12, 0.8][(side + ring * 2) % 3]);
      line.push(push(buffers, Math.cos(angle) * radius, 0.0004 + CONE_HEIGHT * 0.75 * t, Math.sin(angle) * radius, colour));
    }
    grid.push(line);
  }
  for (let ring = 0; ring < rings - 1; ring += 1) {
    for (let side = 0; side < radialSegments; side += 1) {
      const next = (side + 1) % radialSegments;
      buffers.indices.push(grid[ring][side], grid[ring + 1][side], grid[ring][next],
        grid[ring][next], grid[ring + 1][side], grid[ring + 1][next]);
    }
  }
  const top = push(buffers, 0, 0.0004 + CONE_HEIGHT * 0.8, 0, shade(0.85));
  const last = grid.at(-1);
  for (let side = 0; side < radialSegments; side += 1) {
    buffers.indices.push(last[side], top, last[(side + 1) % radialSegments]);
  }
}

/** A small upright three-sided spike, the unit of the disk's texture. */
function appendSpike(buffers, x, y, z, width, height, colour, tipColour = colour, lean = 0) {
  const a = push(buffers, x - width, y, z - width * 0.6, colour);
  const b = push(buffers, x + width, y, z - width * 0.6, colour);
  const c = push(buffers, x, y, z + width, colour);
  // `lean` tips the spike outward, so it also reads from above.
  const tip = push(buffers, x * (1 + lean), y + height, z * (1 + lean), tipColour);
  buffers.indices.push(a, tip, b, b, tip, c, c, tip, a);
}

const coneSurface = (radius) =>
  0.0004 + CONE_HEIGHT * 0.75 * Math.sqrt(Math.max(0, 1 - (radius / DISK_RADIUS) ** 2));

/**
 * The raised centre of unopened florets, a few open florets around it, and a
 * ring of thin dark brown anther pins standing out of the disk.
 */
function appendDiskDetail(buffers, { anthers, florets, disk }) {
  appendSpike(buffers, 0, coneSurface(0), 0, DISK_RADIUS * 0.34, 0.0042, disk.clone().multiplyScalar(0.7),
    disk.clone().multiplyScalar(1.1));
  for (let index = 0; index < florets; index += 1) {
    const radius = DISK_RADIUS * (0.6 + 0.3 * ((index % 2)));
    const angle = index * 2.399963;
    appendSpike(buffers, Math.cos(angle) * radius, coneSurface(radius) - 0.0003, Math.sin(angle) * radius,
      0.0012, 0.0017, disk.clone().multiplyScalar(0.75), new THREE.Color(0xf0b020));
  }
  const dark = new THREE.Color(0x2c1608);
  for (let index = 0; index < anthers; index += 1) {
    const radius = DISK_RADIUS * 0.55;
    const angle = (index / anthers) * Math.PI * 2 + 0.3 * Math.sin(index * 2.7);
    appendSpike(buffers, Math.cos(angle) * radius, coneSurface(radius) - 0.0004, Math.sin(angle) * radius,
      0.00085, 0.0056, dark, dark, 0.45);
  }
}

/** Blunt green bracts, the outer tips bent back. */
function appendBracts(buffers, count) {
  const green = new THREE.Color(0x7d9a45);
  for (let index = 0; index < count; index += 1) {
    const angle = (index / count) * Math.PI * 2 + 0.2;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const reach = DISK_RADIUS * (index % 2 ? 1.75 : 1.45);
    const w = 0.0034;
    // Each bract springs from the stalk tip itself, so none can stand apart.
    const a = push(buffers, 0, 0, 0, green);
    const y = index % 2 ? -0.0025 : 0.001;
    const b = push(buffers, cos * reach - sin * w, y, sin * reach + cos * w, green);
    const c = push(buffers, cos * reach + sin * w, y, sin * reach - cos * w, green);
    // Wound so the normal points up: the head material keeps authored normals.
    buffers.indices.push(a, b, c);
  }
}

/**
 * One whole head in one instance, authored in metres with local +Y along the
 * head axis: a low domed disk with dark anther tips, blunt bracts and flat
 * notched rays. Rays carry `magnusRay` (the renderer collapses them when the
 * head is not fully open); `magnusHead` is present and zero, as the shared
 * ray-morph contract expects.
 */
export function createFalseSunflowerHeadGeometry({
  rays = 12,
  raySegments = 2,
  rayColumns = 3,
  radialSegments = 9,
  coneRings = 3,
  anthers = 8,
  florets = 8,
  bracts = 6,
  rayColour = 0xf5bd18,
  diskColour = 0xcf8a1c,
  rayHalfWidth = RAY_HALF_WIDTH,
} = {}) {
  validatePositiveInteger(rays, 'rays');
  validatePositiveInteger(raySegments, 'raySegments');
  validatePositiveInteger(radialSegments, 'radialSegments');
  validatePositiveInteger(coneRings, 'coneRings');
  const buffers = { positions: [], colors: [], indices: [], rayWeights: [], headWeights: [] };
  if (bracts > 0) appendBracts(buffers, bracts);
  const colour = new THREE.Color(rayColour);
  for (let ray = 0; ray < rays; ray += 1) {
    appendRay(buffers, {
      angle: (ray / rays) * Math.PI * 2 + 0.07 * Math.sin(ray * 2.13),
      sequence: ray,
      segments: raySegments,
      columns: rayColumns,
      colour,
      halfWidth: rayHalfWidth,
    });
  }
  appendCone(buffers, { radialSegments, rings: coneRings, disk: new THREE.Color(diskColour) });
  if (anthers > 0) appendDiskDetail(buffers, { anthers, florets, disk: new THREE.Color(diskColour) });
  const geometry = finishGeometry({
    positions: buffers.positions,
    colors: buffers.colors,
    indices: buffers.indices,
    userData: { organ: 'false-sunflower-head', rays, unitDiameter: 1 },
  });
  geometry.setAttribute('magnusRay', new THREE.Float32BufferAttribute(buffers.rayWeights, 1));
  geometry.setAttribute('magnusHead', new THREE.Float32BufferAttribute(buffers.headWeights, 1));
  return geometry;
}
