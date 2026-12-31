import * as THREE from 'three';

import { finishGeometry, fract } from '../../organ-geometry.js';

/**
 * Flower head (flat rays, low dark dome, short bracts, seed-head chaff), the
 * painted atlas it shares with the smooth stem, and the leaf card.
 * Every species figure arrives as an argument.
 */

const CELL = 256;
/** Atlas cells, left to right. */
const CELLS = Object.freeze({ ray: 0, rayNotched: 1, disk: 2, bract: 3, stem: 4, pollen: 5, chaff: 6 });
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

/** Half-width of the ray blade along its length: an even daisy strap with a blunt end. */
function rayProfile(v) {
  if (v < 0.5) return 0.5 + 0.5 * Math.sin((v / 0.5) * (Math.PI / 2));
  if (v < 0.84) return 1 - 0.08 * ((v - 0.5) / 0.34) ** 2;
  return 0.92 * Math.sqrt(Math.max(0, 1 - 0.72 * Math.pow((v - 0.84) / 0.16, 2)));
}

function paintRay(u, v, colours) {
  const x = u * 2 - 1;
  const half = rayProfile(v) * 0.97;
  // One small notch in the middle of the blunt tip.
  const tip = 0.995 - 0.04 * Math.max(0, 1 - Math.abs(x) / 0.16);
  const aa = 0.035;
  const cover = (1 - smooth(Math.abs(x), half - aa, half + aa)) * (1 - smooth(v, tip - 0.008, tip + 0.008));
  let colour = mix(rgb(colours.rayInner), rgb(colours.ray), smooth(v, 0.18, 0.5));
  // Two shallow grooves, following the blade.
  const g = Math.abs(Math.abs(x) - 0.36 * half);
  colour = scale(colour, 1 - 0.1 * (1 - smooth(g, 0.02, 0.075)) * smooth(v, 0.05, 0.2) * (1 - smooth(v, 0.8, 0.95)));
  return [colour, cover];
}

/**
 * u runs round the disk, v from its rim (0) to its crown (1): fine close-set
 * florets, each lit on its upper side so the dome reads bumpy, a dark ring at
 * the foot and a lighter purple crown.
 */
function paintDisk(u, v, colours) {
  const columns = 38;
  const rows = 13;
  const row = Math.floor(v * rows);
  const cu = fract(u * columns + (row % 2) * 0.5);
  const cv = fract(v * rows);
  const d = Math.hypot(cu - 0.5, cv - 0.58);
  const bump = 1 - smooth(d, 0.16, 0.5);
  const purple = smooth(v, 0.35, 0.8);
  const base = mix(rgb(colours.disk), rgb(colours.diskTop), purple);
  const raised = mix(rgb(colours.diskBump), rgb(colours.diskTopBump), purple);
  const gap = 0.55 + 0.45 * (1 - smooth(Math.hypot(cu - 0.5, cv - 0.5), 0.34, 0.6));
  const colour = scale(mix(base, raised, bump), gap);
  return [mix(rgb(colours.diskRing), colour, smooth(v, 0.14, 0.26)), 1];
}

/** One pointed scale of the seed head: dark at the foot, browner at the point. */
function paintChaff(u, v, colours) {
  const half = 0.5 * (1 - v);
  const cover = 1 - smooth(Math.abs(u - 0.5), half - 0.03, half + 0.03);
  return [mix(rgb(colours.disk), rgb(colours.chaff), smooth(v, 0.1, 0.9)), cover];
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

/** A short pointed leafy bract with a darker midline. */
function paintBract(u, v, colours) {
  const x = u * 2 - 1;
  const half = 0.92 * Math.pow(Math.max(0, 1 - v), 0.6) * (0.7 + 0.3 * Math.min(1, v * 4));
  const cover = 1 - smooth(Math.abs(x), half - 0.05, half + 0.05);
  const colour = scale(rgb(colours.bract), 1 - 0.16 * (1 - smooth(Math.abs(x), 0.02, 0.14)));
  return [colour, cover];
}

/** Smooth stem skin with faint lengthwise streaks. */
function paintStem(u, v, colours) {
  return [scale(rgb(colours.stem), 0.93 + 0.12 * hash(Math.floor(u * 24))), 1];
}

const PAINTERS = [
  paintRay,
  paintRay,
  paintDisk,
  paintBract,
  paintStem,
  paintPollen,
  paintChaff,
];

/** One painted RGBA atlas: rays, disk, bract, stem, floret and chaff cells. */
export function createFulgidaAtlas(colours) {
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
  texture.name = 'Fulgida_Atlas';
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
const PART = Object.freeze({ ray: 0, disk: 1, bract: 2, pollen: 3, cup: 4, chaff: 5 });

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
function appendStrap(b, { angle, start, startY, length, width, drop0, drop1, segments, cell, part, twist = 0, fold = 0.12, columns = [-1, 0, 1] }) {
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
      columns.map((col) => {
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
      // Every other vertex stands a touch proud, so the outline is finely grained.
      const lump = ring === 0 || ring === rings ? 1 : (ring + (side % radial)) % 2 ? 1.018 : 0.985;
      const p = new THREE.Vector3(Math.cos(angle) * rr * lump, y * lump, Math.sin(angle) * rr * lump);
      line.push(push(b, p, atlasUv('disk', side / radial, t), domeNormal(radius, height, a, angle)));
    }
    rows.push(line);
  }
  stitch(b, rows);
}

/** The green cup under the disk, so gaps between ray bases never show through. */
function appendReceptacle(b, { radius, depth, radial }) {
  const rows = [
    [radius * 0.3, -depth],
    [radius * 1.12, 0.0004],
  ].map(([r, y], ring) =>
    Array.from({ length: radial + 1 }, (_, side) => {
      const angle = (side / radial) * Math.PI * 2;
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      const n = new THREE.Vector3(c, ring === 1 ? 0.4 : -0.6, s).normalize();
      return push(b, new THREE.Vector3(c * r, y, s * r), atlasUv('bract', 0.53 + 0.02 * (side % 2), 0.12 + 0.05 * ring), n, PART.cup);
    }),
  );
  stitch(b, rows);
}

/** The dark ring of florets round the foot of the dome; the renderer hides it off bloom. */
function appendFringe(b, { radius, height, count, size }) {
  for (let i = 0; i < count; i += 1) {
    const angle = ((i + 0.7 * (hash(i + 2.1) - 0.5)) / count) * Math.PI * 2;
    const a = (0.06 + 0.1 * hash(i + 8.4)) * (Math.PI / 2);
    const normal = domeNormal(radius, height, a, angle);
    const centre = new THREE.Vector3(Math.cos(angle) * domeRadius(radius, a), domeHeight(height, a), Math.sin(angle) * domeRadius(radius, a))
      .addScaledVector(normal, 0.0006);
    const across = new THREE.Vector3(-Math.sin(angle), 0, Math.cos(angle));
    const up = new THREE.Vector3().crossVectors(across, normal).normalize();
    const half = (size / 2) * (0.75 + 0.5 * hash(i + 4.7));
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

/** Pointed scales that only the dried head shows: one triangle each. */
function appendChaff(b, { radius, height, count, length }) {
  for (let i = 0; i < count; i += 1) {
    const angle = i * Math.PI * (3 - Math.sqrt(5));
    const a = (0.08 + 0.86 * ((i + 0.5) / count)) * (Math.PI / 2);
    const normal = domeNormal(radius, height, a, angle);
    const centre = new THREE.Vector3(Math.cos(angle) * domeRadius(radius, a), domeHeight(height, a), Math.sin(angle) * domeRadius(radius, a));
    const across = new THREE.Vector3(-Math.sin(angle), 0, Math.cos(angle)).multiplyScalar(length * 0.5);
    const tip = centre.clone().addScaledVector(normal, length).add(new THREE.Vector3(0, length * 0.45, 0));
    const corners = [
      push(b, centre.clone().sub(across), atlasUv('chaff', 0, 0), normal, PART.chaff),
      push(b, centre.clone().add(across), atlasUv('chaff', 1, 0), normal, PART.chaff),
      push(b, tip, atlasUv('chaff', 0.5, 1), normal, PART.chaff),
    ];
    b.indices.push(...corners);
  }
}

/**
 * One whole head, in metres, local +Y along the head axis and the disk base at
 * the origin: rays, domed disk, its pollen grains and a star of hairy bracts.
 * Attribute `headPart` holds (part, hinge radius) so one instanced head can be a
 * bud, open, fading or seed head.
 */
export function createFulgidaHeadGeometry({
  diameterM,
  rays,
  rayWidthM,
  rayStartDropDeg,
  rayEndDropDeg,
  diskRadiusM,
  diskHeightM,
  fringeDots,
  fringeDotM,
  chaff,
  chaffLengthM,
  bracts,
  bractLengthM,
  bractWidthM,
  raySegments = 2,
  rayColumns = 3,
  radialSegments = 12,
  diskRings = 3,
  bractSegments = 1,
  cupSegments = 6,
}) {
  const b = buffers();
  const rad = THREE.MathUtils.degToRad;
  const start = diskRadiusM * 0.86;
  const reach = diameterM / 2 - start;
  for (let i = 0; i < rays; i += 1) {
    const k = i + 1;
    const lengthShare = 0.97 + 0.04 * fract(k * 0.754877666);
    const drop1 = rad(rayEndDropDeg);
    appendStrap(b, {
      angle: (i / rays) * Math.PI * 2,
      start,
      startY: 0.0012 + (i % 2) * 0.0003,
      // Longer than the straight reach by the amount the droop takes back.
      length: (reach * lengthShare) / Math.cos(rad(rayEndDropDeg) * 0.6),
      width: rayWidthM * (0.97 + 0.06 * fract(k * 0.819172513)),
      drop0: rad(rayStartDropDeg),
      drop1,
      segments: raySegments,
      cell: 'ray',
      part: PART.ray,
      columns: rayColumns === 2 ? [-1, 1] : [-1, 0, 1],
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
      width: bractWidthM,
      // One segment takes its whole slope from here, so it starts already hanging.
      drop0: rad(long ? 16 : 9),
      drop1: rad(long ? 42 + 14 * fract(i * 0.4301) : 30),
      segments: bractSegments,
      cell: 'bract',
      part: PART.bract,
      fold: 0.25,
    });
  }
  if (cupSegments) appendReceptacle(b, { radius: diskRadiusM, depth: diskRadiusM * 0.5, radial: cupSegments });
  appendDisk(b, { radius: diskRadiusM, height: diskHeightM, radial: radialSegments, rings: diskRings });
  appendFringe(b, { radius: diskRadiusM, height: diskHeightM, count: fringeDots, size: fringeDotM });
  appendChaff(b, { radius: diskRadiusM, height: diskHeightM, count: chaff, length: chaffLengthM });
  const geometry = finishGeometry({
    ...b,
    userData: { organ: 'fulgida-capitulum', rays, raySegments, unitDiameter: diameterM },
  });
  geometry.setAttribute('headPart', new THREE.Float32BufferAttribute(b.part, 2));
  return geometry;
}

/** A unit stem: radius 1, y from 0 to 1, smooth. */
export function createStemGeometry({ radialSegments = 5 } = {}) {
  const b = buffers();
  const rows = [0, 1].map((y) =>
    Array.from({ length: radialSegments + 1 }, (_, side) => {
      const angle = (side / radialSegments) * Math.PI * 2;
      const n = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
      return push(b, new THREE.Vector3(n.x, y, n.z), atlasUv('stem', side / radialSegments, y), n);
    }),
  );
  stitch(b, rows);
  return finishGeometry({ ...b, userData: { organ: 'fulgida-stem' } });
}

/**
 * A simple oval-to-lance leaf on a stalk, with a few blunt teeth and a midrib. Neutral, so the instance colour sets the hue.
 */
export function createFulgidaLeafTexture({ width = 192, height = 384, aspect = 0.45 } = {}) {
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
      const index = (y * width + x) * 4;
      const value = Math.round(clamp01(shade) * 255);
      data[index] = value;
      data[index + 1] = value;
      data[index + 2] = value;
      data[index + 3] = Math.round(clamp01(cover) * 255);
    }
  }
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  texture.name = 'Fulgida_Leaf';
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}
