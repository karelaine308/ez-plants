import * as THREE from 'three';

import { finishGeometry, fract } from '../../organ-geometry.js';

/**
 * Ray-and-cone head geometry for a Rudbeckia, plus the painted atlas it and the
 * hairy stem share. Every species figure arrives as an argument.
 */

const CELL = 256;
/** Atlas cells, left to right. */
const CELLS = Object.freeze({ ray: 0, rayNotched: 1, disk: 2, bract: 3, stem: 4, pollen: 5 });
const COLUMNS = Object.keys(CELLS).length;
/** Texels kept clear at each cell edge so mipmaps do not bleed. */
const PAD = 6;

const clamp01 = (value) => Math.max(0, Math.min(1, value));
const smooth = THREE.MathUtils.smoothstep;

/** Cell-local (u, v) in 0..1, inside the padding, to atlas UV. */
function atlasUv(cell, u, v) {
  const inner = CELL - 2 * PAD;
  return [(CELLS[cell] * CELL + PAD + u * inner) / (CELL * COLUMNS), (PAD + v * inner) / CELL];
}

const rgb = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
const mix = (a, b, t) => a.map((c, i) => c + (b[i] - c) * t);
const scale = (a, k) => a.map((c) => c * k);
const hash = (n) => fract(Math.sin(n * 127.1) * 43758.5453);

/** Half-width of the ray blade along its length, as a share of the card half. */
function rayProfile(v) {
  if (v < 0.55) return 0.55 + 0.45 * Math.sin((v / 0.55) * (Math.PI / 2));
  if (v < 0.72) return 1 - 0.06 * ((v - 0.55) / 0.17);
  // A rounded end.
  return 0.94 * Math.sqrt(Math.max(0, 1 - Math.pow((v - 0.72) / 0.27, 2)));
}

function paintRay(u, v, colours, notched = false) {
  const x = u * 2 - 1;
  // At most a slight nick in the rounded tip.
  const tip = notched ? 0.99 - 0.035 * Math.max(0, 1 - Math.abs(x - 0.08) / 0.16) : 1;
  const half = rayProfile(v) * 0.97;
  const aa = 0.035;
  const cover = (1 - smooth(Math.abs(x), half - aa, half + aa)) * (1 - smooth(v, tip - 0.008, tip + 0.008));
  let colour = mix(rgb(colours.rayInner), rgb(colours.ray), smooth(v, 0.35, 0.62));
  // Two shallow grooves, following the blade.
  const g = Math.abs(Math.abs(x) - 0.36 * half);
  colour = scale(colour, 1 - 0.1 * (1 - smooth(g, 0.02, 0.075)) * smooth(v, 0.05, 0.2) * (1 - smooth(v, 0.8, 0.95)));
  return [colour, cover];
}

/** u runs round the disk, v from its rim (0) to its crown (1). */
function paintDisk(u, v, colours) {
  const columns = 40;
  const rows = 16;
  const row = Math.floor(v * rows);
  const cu = fract(u * columns + (row % 2) * 0.5);
  const cv = fract(v * rows);
  const bump = 1 - smooth(Math.hypot(cu - 0.5, cv - 0.5), 0.18, 0.46);
  const purple = smooth(v, 0.3, 0.85);
  const base = mix(rgb(colours.disk), rgb(colours.diskTop), purple);
  const raised = mix(rgb(colours.diskBump), rgb(colours.diskTopBump), purple);
  return [mix(base, raised, bump * 0.8), 1];
}

/** One open floret's grain of pollen: a small round dot. */
function paintPollen(u, v, colours) {
  const d = Math.hypot(u - 0.5, v - 0.5);
  return [scale(rgb(colours.pollen), 1 - 0.18 * smooth(d, 0.12, 0.45)), 1 - smooth(d, 0.43, 0.49)];
}

/** Distance from a point to a segment. */
function distanceToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = clamp01(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy));
  return Math.hypot(px - ax - dx * t, py - ay - dy * t);
}

// Hairs are drawn one by one in millimetres, each with its own place, length
// and slant, so they never line up into a comb.
const BRACT_HALF_MM = 3.4;
const BRACT_LENGTH_MM = 24;
const FIN_WIDTH_MM = 1.6;
const SEGMENT_MM = 40;
const HAIR_RADIUS_MM = 0.085;

const bractHalfAt = (v) =>
  0.5 * Math.pow(Math.max(0, 1 - v), 0.55) * (0.75 + 0.25 * Math.min(1, v * 4)) * BRACT_HALF_MM;

const BRACT_HAIRS = Array.from({ length: 90 }, (_, i) => {
  const side = i % 2 === 0 ? -1 : 1;
  const v = hash(i + 1.3) * 0.96;
  const x = side * bractHalfAt(v) * 0.92;
  const length = 0.25 + 0.6 * hash(i + 17.7);
  const angle = 0.15 + 1.1 * hash(i + 31.1);
  const y = v * BRACT_LENGTH_MM;
  return [x, y, x + side * Math.cos(angle) * length, y + Math.sin(angle) * length * 1.6];
});

const STEM_HAIRS = Array.from({ length: 120 }, (_, i) => {
  const y = hash(i + 5.9) * SEGMENT_MM;
  const reach = FIN_WIDTH_MM * (0.3 + 0.7 * hash(i + 11.3));
  return [0, y, reach, y + (hash(i + 23.1) - 0.5) * 2.6];
});

function hairCover(hairs, x, y) {
  let nearest = Infinity;
  for (const [ax, ay, bx, by] of hairs) {
    if (y < Math.min(ay, by) - 0.3 || y > Math.max(ay, by) + 0.3) continue;
    nearest = Math.min(nearest, distanceToSegment(x, y, ax, ay, bx, by));
  }
  return 1 - smooth(nearest, HAIR_RADIUS_MM * 0.5, HAIR_RADIUS_MM * 1.5);
}

/** A narrow pointed bract with fine pale hairs along its edges. */
function paintBract(u, v, colours) {
  const x = (u * 2 - 1) * BRACT_HALF_MM;
  const half = bractHalfAt(v);
  let cover = 1 - smooth(Math.abs(x), half - 0.1, half + 0.1);
  let colour = scale(rgb(colours.bract), 1 - 0.14 * (1 - smooth(Math.abs(x), 0.05, 0.3)));
  if (Math.abs(x) > half - 0.1) {
    const hair = hairCover(BRACT_HAIRS, x, v * BRACT_LENGTH_MM);
    if (hair > cover) {
      cover = hair;
      colour = rgb(colours.hair);
    }
  }
  if (hash(Math.floor(u * 55) * 57 + Math.floor(v * 110)) > 0.9) colour = mix(colour, rgb(colours.hair), 0.35);
  return [colour, cover];
}

/**
 * The stem cell: the left quarter is the stem skin, the rest is the fringe of
 * hairs, u outward from the skin and v along the stem.
 */
function paintStem(u, v, colours) {
  if (u < 0.25) {
    let colour = scale(rgb(colours.stem), 0.95 + 0.1 * hash(Math.floor(u * 160)));
    if (hash(Math.floor(u * 130) * 31 + Math.floor(v * 170)) > 0.9) colour = mix(colour, rgb(colours.hair), 0.35);
    return [colour, 1];
  }
  const out = (u - 0.3) / 0.7;
  if (out < 0) return [rgb(colours.hair), 0];
  return [rgb(colours.hair), hairCover(STEM_HAIRS, out * FIN_WIDTH_MM, v * SEGMENT_MM)];
}

const PAINTERS = [
  paintRay,
  (u, v, colours) => paintRay(u, v, colours, true),
  paintDisk,
  paintBract,
  paintStem,
  paintPollen,
];

/** One painted RGBA atlas: rays, disk, bract, stem and pollen cells. */
export function createRudbeckiaAtlas(colours) {
  const width = CELL * COLUMNS;
  const data = new Uint8Array(width * CELL * 4);
  const inner = CELL - 2 * PAD;
  for (let cell = 0; cell < COLUMNS; cell += 1) {
    for (let y = 0; y < CELL; y += 1) {
      const v = clamp01((y + 0.5 - PAD) / inner);
      for (let x = 0; x < CELL; x += 1) {
        const u = clamp01((x + 0.5 - PAD) / inner);
        const [colour, cover] = PAINTERS[cell](u, v, colours);
        const index = (y * width + cell * CELL + x) * 4;
        data[index] = Math.round(Math.min(255, colour[0]));
        data[index + 1] = Math.round(Math.min(255, colour[1]));
        data[index + 2] = Math.round(Math.min(255, colour[2]));
        data[index + 3] = Math.round(clamp01(cover) * 255);
      }
    }
  }
  const texture = new THREE.DataTexture(data, width, CELL, THREE.RGBAFormat);
  texture.name = 'Rudbeckia_Atlas';
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

const buffers = () => ({ positions: [], colors: [], uvs: [], normals: [], indices: [], part: [] });

/** Head parts, as the renderer's shader reads them. */
const PART = Object.freeze({ ray: 0, disk: 1, bract: 2, pollen: 3, cup: 4 });

function push(b, p, uv, normal, part = PART.disk, pivot = 0) {
  b.part.push(part, pivot);
  b.positions.push(p.x, p.y, p.z);
  b.colors.push(1, 1, 1);
  b.uvs.push(uv[0], uv[1]);
  b.normals.push(normal.x, normal.y, normal.z);
  return b.positions.length / 3 - 1;
}

/** Join rows of equal width into quads. */
function stitch(b, rows) {
  for (let row = 0; row < rows.length - 1; row += 1) {
    for (let col = 0; col < rows[row].length - 1; col += 1) {
      const [a, c] = [rows[row][col], rows[row + 1][col]];
      const [d, e] = [rows[row][col + 1], rows[row + 1][col + 1]];
      b.indices.push(a, d, c, d, e, c);
    }
  }
}

/** A ribbon from the disk rim outward, its midrib set a little low. */
function appendStrap(b, { angle, start, startY, length, width, drop0, drop1, segments, cell, part, twist = 0, fold = 0.12 }) {
  const radial = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
  const tangent = new THREE.Vector3(-Math.sin(angle), 0, Math.cos(angle));
  let r = start;
  let y = startY;
  const rows = [];
  for (let row = 0; row <= segments; row += 1) {
    const s = row / segments;
    const drop = THREE.MathUtils.lerp(drop0, drop1, Math.pow(s, 0.8));
    const normal = radial.clone().multiplyScalar(Math.sin(drop));
    normal.y = Math.cos(drop);
    const half = width / 2;
    rows.push(
      [-1, 0, 1].map((col) => {
        const p = radial.clone().multiplyScalar(r).addScaledVector(tangent, col * half);
        p.y = y + col * half * Math.sin(twist * s) - (col === 0 ? fold * half : 0);
        const n = normal.clone().addScaledVector(tangent, -col * 0.22).normalize();
        return push(b, p, atlasUv(cell, (col + 1) / 2, s), n, part, start);
      }),
    );
    r += (length / segments) * Math.cos(drop);
    y -= (length / segments) * Math.sin(drop);
  }
  stitch(b, rows);
}

const domeRadius = (radius, a) => radius * Math.max(0.02, Math.pow(Math.cos(a), 0.75));
const domeHeight = (height, a) => height * Math.pow(Math.sin(a), 0.95);
const domeNormal = (radius, height, a, angle) =>
  new THREE.Vector3(
    (Math.cos(angle) * Math.cos(a)) / radius,
    Math.sin(a) / height,
    (Math.sin(angle) * Math.cos(a)) / radius,
  ).normalize();

/** The domed disk, its base on y = 0. */
function appendDisk(b, { radius, height, radial, rings }) {
  const rows = [];
  for (let ring = 0; ring <= rings; ring += 1) {
    const t = ring / rings;
    const a = t * (Math.PI / 2);
    const rr = domeRadius(radius, a);
    const y = domeHeight(height, a);
    const line = [];
    for (let side = 0; side <= radial; side += 1) {
      const angle = (side / radial) * Math.PI * 2;
      const p = new THREE.Vector3(Math.cos(angle) * rr, y, Math.sin(angle) * rr);
      line.push(push(b, p, atlasUv('disk', side / radial, t), domeNormal(radius, height, a, angle)));
    }
    rows.push(line);
  }
  stitch(b, rows);
}

/** The green cup under the disk, so gaps between ray bases never show through. */
function appendReceptacle(b, { radius, depth, radial }) {
  const rows = [
    [radius * 0.25, -depth],
    [radius * 0.85, -depth * 0.55],
    [radius * 1.12, 0.0004],
  ].map(([r, y], ring) =>
    Array.from({ length: radial + 1 }, (_, side) => {
      const angle = (side / radial) * Math.PI * 2;
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      const n = new THREE.Vector3(c, ring === 2 ? 1.2 : -0.6, s).normalize();
      return push(b, new THREE.Vector3(c * r, y, s * r), atlasUv('bract', 0.53 + 0.02 * (side % 2), 0.12 + 0.05 * ring), n, PART.cup);
    }),
  );
  stitch(b, rows);
}

/**
 * The open florets: separate round grains standing low round the dome, unevenly
 * spaced and sized. The renderer collapses them on young and old heads.
 */
function appendPollen(b, { radius, height, count, size }) {
  for (let i = 0; i < count; i += 1) {
    const angle = ((i + 0.85 * (hash(i + 2.1) - 0.5)) / count) * Math.PI * 2;
    const a = (0.26 + 0.17 * hash(i + 8.4)) * (Math.PI / 2);
    const normal = domeNormal(radius, height, a, angle);
    const centre = new THREE.Vector3(
      Math.cos(angle) * domeRadius(radius, a),
      domeHeight(height, a),
      Math.sin(angle) * domeRadius(radius, a),
    ).addScaledVector(normal, 0.00035);
    const across = new THREE.Vector3(-Math.sin(angle), 0, Math.cos(angle));
    const up = new THREE.Vector3().crossVectors(across, normal).normalize();
    const half = (size / 2) * (0.7 + 0.6 * hash(i + 4.7));
    stitch(
      b,
      [-1, 1].map((sv) =>
        [-1, 1].map((su) => {
          const p = centre.clone().addScaledVector(across, su * half).addScaledVector(up, sv * half);
          return push(b, p, atlasUv('pollen', (su + 1) / 2, (sv + 1) / 2), normal, PART.pollen);
        }),
      ),
    );
  }
}

/**
 * One whole head, in metres, local +Y along the head axis and the disk base at
 * the origin: rays, domed disk, its pollen grains and a star of hairy bracts.
 * Attribute `headPart` holds (part, hinge radius) so one instanced head can be a
 * bud, open, fading or seed head.
 */
export function createRudbeckiaHeadGeometry({
  diameterM,
  rays,
  rayWidthM,
  rayStartDropDeg,
  rayEndDropDeg,
  diskRadiusM,
  diskHeightM,
  pollenDots,
  pollenDotM,
  bracts,
  bractLengthM,
  bractWidthM,
  raySegments = 3,
  radialSegments = 16,
  diskRings = 5,
  bractSegments = 2,
  cupSegments = 10,
}) {
  const b = buffers();
  const rad = THREE.MathUtils.degToRad;
  const start = diskRadiusM * 0.86;
  const reach = diameterM / 2 - start;
  for (let i = 0; i < rays; i += 1) {
    const k = i + 1;
    const lengthShare = 0.88 + 0.18 * fract(k * 0.754877666);
    const drop1 = rad(rayEndDropDeg + 18 * (fract(k * 0.569840291) - 0.5));
    appendStrap(b, {
      angle: (i / rays) * Math.PI * 2 + 0.11 * (fract(k * 0.618034) - 0.5),
      start,
      startY: 0.0012 + (i % 2) * 0.0005,
      // Longer than the straight reach by the amount the droop takes back.
      length: (reach * lengthShare) / Math.cos(rad(rayEndDropDeg) * 0.6),
      width: rayWidthM * (0.84 + 0.3 * fract(k * 0.819172513)),
      drop0: rad(rayStartDropDeg),
      drop1,
      segments: raySegments,
      cell: fract(k * 0.3819) > 0.66 ? 'rayNotched' : 'ray',
      part: PART.ray,
      twist: (fract(k * 0.4301597) - 0.5) * 0.6,
    });
  }
  // Bracts stand in the gaps between rays, so the star shows from above.
  for (let i = 0; i < bracts; i += 1) {
    const long = i % 2 === 0;
    appendStrap(b, {
      angle: ((i + 0.5) / bracts) * Math.PI * 2 + 0.09 * (fract(i * 0.618034) - 0.5),
      start: diskRadiusM * 0.45,
      startY: -0.0012,
      length: bractLengthM[long ? 1 : 0] * (0.9 + 0.2 * fract(i * 0.7548)),
      // The painted blade fills half the card; the rest is room for its hair.
      width: bractWidthM * 2,
      drop0: rad(long ? -2 : -8),
      drop1: rad(long ? 20 + 14 * fract(i * 0.4301) : 12),
      segments: bractSegments,
      cell: 'bract',
      part: PART.bract,
      fold: 0.25,
    });
  }
  if (cupSegments) appendReceptacle(b, { radius: diskRadiusM, depth: diskRadiusM * 0.5, radial: cupSegments });
  appendDisk(b, { radius: diskRadiusM, height: diskHeightM, radial: radialSegments, rings: diskRings });
  appendPollen(b, { radius: diskRadiusM, height: diskHeightM, count: pollenDots, size: pollenDotM });
  const geometry = finishGeometry({
    ...b,
    userData: { organ: 'rudbeckia-capitulum', rays, raySegments, unitDiameter: diameterM },
  });
  geometry.setAttribute('headPart', new THREE.Float32BufferAttribute(b.part, 2));
  return geometry;
}

/**
 * A unit stem (radius 1, y 0 to 1) with four see-through fins of hair standing
 * off it, so it shows a pale halo close up.
 */
/** Atlas u past which a stem vertex belongs to a hair fin, not the skin. */
export const stemHairBoundaryU = () => atlasUv('stem', 0.27, 0)[0];

export function createHairyStemGeometry({ radialSegments = 5, fins = 4, reach = 2.1 } = {}) {
  const b = buffers();
  const rows = [0, 1].map((y) =>
    Array.from({ length: radialSegments + 1 }, (_, side) => {
      const angle = (side / radialSegments) * Math.PI * 2;
      const n = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
      return push(b, new THREE.Vector3(n.x, y, n.z), atlasUv('stem', (side / radialSegments) * 0.23, y), n);
    }),
  );
  stitch(b, rows);
  for (let fin = 0; fin < fins; fin += 1) {
    const angle = ((fin + 0.5) / fins) * Math.PI * 2;
    const n = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
    stitch(
      b,
      [0, 1].map((y) =>
        [0.9, reach].map((r, col) =>
          // Alternate fins read the cell upside down, so no two neighbours match.
          push(b, new THREE.Vector3(n.x * r, y, n.z * r), atlasUv('stem', col === 0 ? 0.3 : 1, fin % 2 ? 1 - y : y), n),
        ),
      ),
    );
  }
  return finishGeometry({ ...b, userData: { organ: 'rudbeckia-hairy-stem' } });
}

/**
 * A simple spoon-to-lance leaf with a stalk, a few blunt teeth, a midrib, fine
 * pale speckle and a hairy edge. Neutral, so the instance colour sets the hue.
 */
export function createRudbeckiaLeafTexture({ width = 192, height = 384, aspect = 0.36 } = {}) {
  const data = new Uint8Array(width * height * 4);
  const aa = 1.4 / height;
  const stalk = 0.2;
  const bladeHalf = (v) => {
    if (v < stalk) return 0.022 * aspect * 2;
    const t = (v - stalk) / (1 - stalk);
    const body = Math.pow(Math.sin(Math.PI * Math.pow(t, 0.85)), 0.8);
    const teeth = 1 - 0.07 * fract(t * 5) * (t > 0.2 && t < 0.85 ? 1 : 0);
    return Math.max(0.016 * (1 - t), 0.43 * aspect * body * teeth);
  };
  for (let y = 0; y < height; y += 1) {
    const v = (y + 0.5) / height;
    for (let x = 0; x < width; x += 1) {
      const px = ((x + 0.5) / width - 0.5) * aspect;
      const half = bladeHalf(v);
      const d = Math.abs(px);
      let cover = 1 - smooth(d, half - aa, half + aa);
      let shade = 0.8 + 0.05 * hash(Math.floor(x / 7) * 13 + Math.floor(y / 7) * 131);
      // Midrib and two side veins.
      const veins = Math.min(d, Math.abs(d - Math.max(0, v - 0.28) * 0.14));
      shade += 0.16 * (1 - smooth(veins, 0.002, 0.007));
      if (hash(x * 57 + y * 913) > 0.93) shade = 0.98;
      // A fringe of short hairs standing off the edge.
      const out = d - half;
      if (out > -aa && v > 0.03 && v < 0.99) {
        const strand = 1 - smooth(Math.abs(fract(v * 70 - out * 40 + (px < 0 ? 0.4 : 0)) - 0.5), 0.1, 0.22);
        const hair = strand * (1 - smooth(out, 0.006, 0.012 + 0.006 * hash(Math.floor(v * 70))));
        if (hair > cover) {
          cover = hair;
          shade = 0.99;
        }
      }
      const index = (y * width + x) * 4;
      const value = Math.round(clamp01(shade) * 255);
      data[index] = value;
      data[index + 1] = value;
      data[index + 2] = value;
      data[index + 3] = Math.round(clamp01(cover) * 255);
    }
  }
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  texture.name = 'Rudbeckia_Leaf';
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}
