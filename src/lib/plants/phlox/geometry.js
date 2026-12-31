import * as THREE from 'three';

/**
 * Organ geometry for a mat phlox: a tuft of real needle blades, a small card
 * for each flower, bud, stem piece and fallen leaf, and the card's texture.
 * Species-free; colours arrive as options.
 */

const clamp01 = (value) => Math.max(0, Math.min(1, value));
const smooth = THREE.MathUtils.smoothstep;

/** Cells of the card texture, left to right. */
export const CARD_CELLS = Object.freeze({ flower: 0, flowerAlt: 1, bud: 2, faded: 3, stem: 4, fallen: 5, sprig: 6 });
export const CARD_CELL_COUNT = 7;

/**
 * One shoot tip as `leaves` needle blades (a triangle each) spiralling up a
 * thread of stem (one more triangle). Unit frame: base at the origin, tip at
 * y = 1. Lower blades splay wide, upper ones close up. Vertex colours run from
 * a shaded base to a bright tip; normals point out and up so a blade never
 * flashes dark when it turns.
 */
export function createShootGeometry({ leaves = 19, width = 0.05 } = {}) {
  const positions = [];
  const normals = [];
  const colors = [];
  const uvs = [];
  const triangle = (points, shades, normal) => {
    points.forEach((p, i) => {
      positions.push(p[0], p[1], p[2]);
      normals.push(normal.x, normal.y, normal.z);
      colors.push(shades[i], shades[i], shades[i]);
      uvs.push(0, p[1]);
    });
  };
  const n = new THREE.Vector3();
  for (let k = 0; k < leaves; k += 1) {
    const u = (k + 0.5) / leaves;
    const azimuth = k * 2.399963 + (k % 2) * 0.3;
    const height = 0.08 + 0.64 * u;
    const splay = THREE.MathUtils.degToRad(92 - 66 * Math.pow(u, 1.6));
    const length = 0.5 * (0.85 + 0.3 * ((k * 0.618034) % 1));
    const out = [Math.cos(azimuth), Math.sin(azimuth)];
    const side = [-out[1] * width, out[0] * width];
    const dy = Math.cos(splay) * length;
    const dr = Math.sin(splay) * length;
    const tip = [out[0] * dr, height + dy, out[1] * dr];
    n.set(out[0] * 0.55, 1, out[1] * 0.55).normalize();
    const base = 0.62 + 0.24 * u;
    triangle([[side[0], height, side[1]], tip, [-side[0], height, -side[1]]], [base, 1, base], n);
  }
  triangle([[width * 0.7, 0, 0], [0, 0.82, 0], [-width * 0.7, 0, 0]], [0.55, 0.7, 0.55], n.set(0, 1, 0.3).normalize());
  let top = 0;
  for (let i = 1; i < positions.length; i += 3) top = Math.max(top, positions[i]);
  for (let i = 1; i < positions.length; i += 3) positions[i] /= top;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeBoundingSphere();
  geometry.userData = { organ: 'phlox-shoot', leaves };
  return geometry;
}

/**
 * A flat two-triangle card in the XZ plane, one unit square, facing +Y. UVs
 * span the first texture cell; the renderer shifts them to the cell it wants.
 */
export function createCardGeometry() {
  const corners = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(corners.flatMap(([x, z]) => [x, 0, z]), 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(corners.flatMap(([x, z]) => [(x + 0.5) / CARD_CELL_COUNT, z + 0.5]), 2));
  geometry.setIndex([0, 2, 1, 0, 3, 2]);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  geometry.userData = { organ: 'phlox-card' };
  return geometry;
}

const hexBytes = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/**
 * Signed distance (positive inside) to a five-petalled flower, radius 0.97:
 * petals narrow at the throat and widening to a notched tip, with daylight
 * between neighbours so each flower reads as a star.
 */
export function flowerEdge(x, y, notch) {
  const r = Math.hypot(x, y);
  const step = (Math.PI * 2) / 5;
  const theta = Math.atan2(y, x) + Math.PI / 2;
  const a = ((theta % step) + step + step / 2) % step - step / 2;
  const along = Math.cos(a) * r;
  const across = Math.abs(Math.sin(a)) * r;
  const half = 0.085 + 0.34 * smooth(along, 0.2, 0.82);
  // Rounded corners at the tip and a clear notch in its middle.
  const rim = 0.98 - 0.13 * Math.pow(across / 0.43, 4) - notch * Math.max(0, 1 - across / 0.17);
  return Math.max(0.21 - r, Math.min(rim - along, half - across));
}

/**
 * The card texture: seven square cells side by side. Flower cells carry their
 * real colours (petal, dark eye, orange centre); the stem, fallen-leaf and needle-sprig
 * cells are pale and take their hue from the instance colour.
 */
export function createCardTexture({
  size = 192,
  petal = '#b596dc',
  petalShade = '#a887d4',
  eye = '#5b2a80',
  anther = '#f2b42c',
  bud = '#8a62a0',
  calyx = '#6f6070',
  faded = '#b3a082',
} = {}) {
  const width = size * CARD_CELL_COUNT;
  const data = new Uint8Array(width * size * 4);
  const colours = { petal: hexBytes(petal), shade: hexBytes(petalShade), eye: hexBytes(eye), anther: hexBytes(anther), bud: hexBytes(bud), calyx: hexBytes(calyx), faded: hexBytes(faded) };
  const aa = 3 / size;
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * clamp01(t));
  for (let y = 0; y < size; y += 1) {
    const py = ((y + 0.5) / size) * 2 - 1;
    for (let x = 0; x < width; x += 1) {
      const cell = Math.floor(x / size);
      const px = ((x - cell * size + 0.5) / size) * 2 - 1;
      const r = Math.hypot(px, py);
      let alpha = 0;
      let colour = colours.petal;
      if (cell === CARD_CELLS.flower || cell === CARD_CELLS.flowerAlt) {
        const alt = cell === CARD_CELLS.flowerAlt;
        const edge = flowerEdge(px, py, alt ? 0.035 : 0.055);
        alpha = clamp01(0.5 + edge / aa);
        const step = (Math.PI * 2) / 5;
        const theta = Math.atan2(py, px) + Math.PI / 2;
        const a = ((theta % step) + step + step / 2) % step - step / 2;
        const across = Math.abs(Math.sin(a)) * r;
        // Paler around the throat, a faint crease down each petal.
        colour = mix(colours.petal, colours.shade, smooth(r, 0.45, 0.95));
        colour = mix(colour, [255, 255, 255], 0.28 * (1 - smooth(r, 0.26, 0.55)));
        colour = mix(colour, colours.shade, 0.6 * (1 - smooth(across, 0.008, 0.025)) * smooth(r, 0.3, 0.45) * (1 - smooth(r, 0.6, 0.75)));
        // A slightly deeper rim, so overlapping flowers stay separate stars.
        colour = mix(colour, colours.shade.map((c) => c * 0.82), (1 - smooth(edge, 0.01, 0.075)) * smooth(r, 0.3, 0.45));
        // The eye: a fine soft ring at the throat, a pair of tiny streaks at each petal base.
        const stroke = (1 - smooth(Math.abs(across - 0.036), 0.008, 0.028)) * smooth(r, 0.07, 0.1) * (1 - smooth(r, alt ? 0.16 : 0.18, alt ? 0.22 : 0.25));
        colour = mix(colour, colours.eye, 0.75 * stroke);
        colour = mix(colour, colours.eye, 0.7 * (1 - smooth(r, 0.07, 0.12)));
        colour = mix(colour, colours.anther, 0.9 * (1 - smooth(r, 0.04, 0.07)));
      } else if (cell === CARD_CELLS.bud) {
        // A slim furled bud: purple tip over a grey-purple calyx.
        const half = 0.23 * Math.sqrt(Math.max(0, 1 - Math.pow(py / 0.95, 2)));
        alpha = clamp01(0.5 + (half - Math.abs(px)) / aa);
        colour = mix(colours.calyx, colours.bud, smooth(py, -0.25, 0.1));
        colour = mix(colour, colours.eye, (1 - smooth(Math.abs(px - 0.04), 0.01, 0.05)) * smooth(py, 0, 0.3) * 0.6);
      } else if (cell === CARD_CELLS.faded) {
        // Spent flower: a few small tan flecks.
        let edge = -1;
        for (const [fx, fy, fr] of [[0, 0, 0.26], [0.42, 0.2, 0.17], [-0.3, 0.38, 0.14], [-0.22, -0.4, 0.19], [0.3, -0.38, 0.12]]) {
          edge = Math.max(edge, fr - Math.hypot(px - fx, (py - fy) * 1.4));
        }
        alpha = clamp01(0.5 + edge / aa);
        colour = mix(colours.faded, colours.calyx, smooth(r, 0.0, 0.2) * 0.2);
      } else if (cell === CARD_CELLS.stem) {
        alpha = clamp01(0.5 + (0.36 - Math.abs(px - 0.08 * Math.sin(py * 3))) / aa);
        const v = 255 - 45 * smooth(Math.abs(px), 0.1, 0.36);
        colour = [v, v, v];
      } else if (cell === CARD_CELLS.fallen) {
        // A fallen broad leaf: pointed oval with a midrib and side veins.
        const half = 0.62 * Math.pow(Math.max(0, 1 - Math.pow(py / 0.94, 2)), 0.8) * (1 - 0.12 * Math.abs(Math.sin(py * 11)));
        alpha = clamp01(0.5 + (half - Math.abs(px)) / aa);
        const rib = 1 - smooth(Math.abs(px), 0.015, 0.045);
        const vein = 1 - smooth(Math.abs(((py - Math.abs(px) * 0.8) * 4) % 1), 0.04, 0.12);
        const v = 232 - 55 * Math.max(rib, vein * 0.5) - 20 * smooth(r, 0.3, 0.9);
        colour = [v, v, v];
      } else {
        // A sprig of fine needles radiating from the middle, for the understory.
        let edge = -1;
        let v = 220;
        for (let k = 0; k < 26; k += 1) {
          const angle = k * 2.399963;
          const reach = 0.62 + 0.36 * ((k * 0.618034) % 1);
          const t = px * Math.cos(angle) + py * Math.sin(angle);
          if (t < 0 || t > reach) continue;
          const d = 0.05 * (1 - t / reach) + 0.006 - Math.abs(py * Math.cos(angle) - px * Math.sin(angle));
          if (d > edge) {
            edge = d;
            v = 210 + 45 * (t / reach);
          }
        }
        alpha = clamp01(0.5 + edge / aa);
        colour = [v, v, v];
      }
      const index = (y * width + x) * 4;
      data[index] = Math.round(colour[0]);
      data[index + 1] = Math.round(colour[1]);
      data[index + 2] = Math.round(colour[2]);
      data[index + 3] = Math.round(alpha * 255);
    }
  }
  const texture = new THREE.DataTexture(data, width, size, THREE.RGBAFormat);
  texture.name = 'Phlox_CardPlate';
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
