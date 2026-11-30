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
 * Procedural leaf plate: a short petiole (v = 0) into an ovate-lanceolate
 * blade, widest about a third of the way up and tapering to a point (v = 1),
 * with a toothed margin, a pale midrib and pale side veins. Neutral so
 * instance colour sets the hue. The blade spans nearly the full card width.
 */
export function createBergamotLeafTexture({ width = 128, height = 256 } = {}) {
  validatePositiveInteger(width, 'width');
  validatePositiveInteger(height, 'height');
  const data = new Uint8Array(width * height * 4);
  const bladeStart = 0.12;
  for (let y = 0; y < height; y += 1) {
    const v = (y + 0.5) / height;
    const t = clamp01((v - bladeStart) / (1 - bladeStart));
    const blade = v < bladeStart ? 0 : Math.pow(Math.sin(Math.PI * Math.pow(t, 0.62)), 0.85) * 0.92;
    // Saw teeth: a ramp along the margin, deeper at the middle of the blade.
    const tooth = 1 - 0.07 * ((v * 30) % 1) * Math.sin(Math.PI * t);
    const petiole = v < bladeStart + 0.02 ? 0.045 : 0;
    const halfWidth = Math.max(blade * tooth, petiole);
    for (let x = 0; x < width; x += 1) {
      const u = (x + 0.5) / width;
      const across = Math.abs(u - 0.5) * 2;
      const aa = 1.5 / width;
      const alpha = halfWidth <= 0 ? 0 : 1 - smooth(across, halfWidth - aa, halfWidth + aa);
      const midrib = (1 - smooth(across, 0.015, 0.04)) * (v > 0.02 ? 1 : 0);
      // Side veins slant toward the tip from the midrib.
      const veinPhase = (v * 11 - across * 0.9 + 4) % 1;
      const vein = across > 0.04 && t > 0.05 ? (1 - smooth(Math.abs(veinPhase - 0.5), 0.02, 0.07)) * (1 - across) : 0;
      const marginShade = 1 - 0.14 * smooth(across / Math.max(0.001, halfWidth), 0.6, 1);
      const mottle =
        0.93 + 0.04 * Math.sin(v * 21 + u * 9) * Math.sin(v * 7 - u * 13) + 0.03 * hash2(Math.floor(x / 4), Math.floor(y / 4), 17);
      const grain = 0.95 + 0.05 * hash2(x, y, 29);
      let shade = 0.88 * marginShade * mottle * grain;
      shade = Math.max(shade, vein * 0.97, midrib * 0.98);
      const index = (y * width + x) * 4;
      const value = Math.round(clamp01(shade) * 255);
      data[index] = value;
      data[index + 1] = value;
      data[index + 2] = value;
      data[index + 3] = Math.round(clamp01(alpha) * 255);
    }
  }
  return finishTexture(data, width, height, 'Fistulosa_Leaf');
}

/**
 * Procedural plate for a bergamot head, two square cells side by side.
 *
 * Left cell: one alpha-cut card of three slender curved tubes, base (v = 0) to
 * mouth (v = 1): each tube widens from a narrow throat, ends in a narrow
 * hooded upper lip with two thin stamens poking past it, and carries a short
 * curled lower lip to one side. Crossed and fanned, a few dozen cards make the
 * shaggy crown of a real head, with gaps between. Right cell: the round seed
 * head, a solid ball with a ring of hollow calyx tubes (pale rim, dark
 * middle). Both are neutral grey so vertex and instance colour set lilac and
 * brown.
 */
export function createBergamotHeadTexture({ size = 256 } = {}) {
  validatePositiveInteger(size, 'size');
  const width = size * 3;
  const data = new Uint8Array(width * size * 4);
  const tubes = [
    { x0: 0.24, bend: 0.1, lipSide: 1 },
    { x0: 0.5, bend: -0.04, lipSide: -1 },
    { x0: 0.76, bend: -0.12, lipSide: 1 },
  ];
  const centre = (tube, v) => tube.x0 + tube.bend * Math.pow(v, 1.5);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const cell = Math.floor(x / size);
      const cx = x - cell * size;
      let alpha = 0;
      let shade = 0.9;
      if (cell === 0) {
        const u = (cx + 0.5) / size;
        // Row 0 of the data is v = 0, the base of the card (the calyx end); the mouths are at v = 1.
        const v = (y + 0.5) / size;
        for (const tube of tubes) {
          const c = centre(tube, v);
          const dx = u - c;
          // Slender tube: narrow throat widening toward the mouth.
          const bodyHalf = 0.075 + 0.07 * smooth(v, 0.05, 0.62);
          if (v < 0.8) {
            const a = 1 - smooth(Math.abs(dx), bodyHalf - 0.012, bodyHalf);
            if (a > alpha) {
              alpha = a;
              shade = (0.78 + 0.22 * smooth(v, 0.05, 0.6)) * (0.94 + 0.06 * hash2(x, y, 3));
              // A fine darker centre line along the tube.
              if (Math.abs(dx) < 0.012) shade *= 0.88;
            }
          }
          // Hooded upper lip: a narrowing hood past the body.
          if (v >= 0.74 && v < 0.94) {
            const t = (v - 0.74) / 0.2;
            const half = 0.13 * Math.pow(1 - t, 0.6) + 0.012;
            const a = 1 - smooth(Math.abs(dx), half - 0.01, half);
            if (a > alpha) {
              alpha = a;
              shade = 0.84;
            }
          }
          // Two thin stamens that stick out past the hood and splay a little.
          if (v >= 0.84) {
            const t = (v - 0.84) / 0.16;
            for (const side of [-1, 1]) {
              const sx = c + side * (0.02 + 0.05 * t);
              const a = 1 - smooth(Math.abs(u - sx), 0.009, 0.017);
              if (a > alpha) {
                alpha = a;
                shade = 1;
              }
            }
          }
          // Short curled lower lip to one side, lower on the tube than the hood.
          {
            const lx = centre(tube, 0.62) + tube.lipSide * (0.1 + 0.05 * smooth(v, 0.5, 0.72));
            const ly = 0.64;
            const dxl = (u - lx) / 0.1;
            const dyl = (v - ly) / 0.13;
            const d = dxl * dxl + dyl * dyl;
            if (d < 1) {
              const a = 1 - smooth(d, 0.65, 1);
              if (a > alpha) {
                alpha = a;
                shade = 0.8 + 0.12 * smooth(dyl, -0.6, 0.8);
              }
            }
          }
        }
      } else if (cell === 1) {
        // Seed ball, wrapped round it: a honeycomb of short hollow calyx tubes seen end-on. Twelve
        // columns round the equator (the plate tiles in u), seven rows pole to pole, alternate rows
        // offset. Each tube is a dark rim round a pale hollow; the wall between is mid brown.
        const u = (cx + 0.5) / size;
        const v = (y + 0.5) / size;
        const columns = 12;
        const rows = 7;
        const row0 = Math.floor(v * rows);
        let best = 9;
        let bdx = 0;
        let bdy = 0;
        let bid = 0;
        for (let j = row0 - 1; j <= row0 + 1; j += 1) {
          const cy = (j + 0.5) / rows;
          const shift = (j & 1) * 0.5;
          const i0 = Math.round(u * columns - shift);
          for (let i = i0 - 1; i <= i0 + 1; i += 1) {
            const cxu = (i + shift) / columns + 0.5 / columns * 0;
            const dx = (u - cxu) * columns;
            const dy = (v - cy) * rows * 0.92;
            const d = Math.hypot(dx, dy);
            if (d < best) {
              best = d;
              bdx = dx;
              bdy = dy;
              bid = ((i % columns) + columns) % columns + j * 31;
            }
          }
        }
        alpha = 1;
        shade = 0.55 + 0.08 * hash2(Math.floor(x / 4), Math.floor(y / 4), 6);
        if (best < 0.47) {
          if (best < 0.27) {
            // The hollow: pale inside, a touch darker toward the throat.
            shade = 0.9 - 0.25 * smooth(0.27 - best, 0.0, 0.27) * 0.6;
            if (best < 0.08) shade = 0.62;
          } else {
            shade = 0.26 + 0.1 * hash2(bid, 3, 5);
          }
        } else if (best < 0.56) {
          // Fine pale bristle tips at the tube mouths.
          const ang = Math.atan2(bdy, bdx);
          if (hash2(bid, Math.round(ang * 2), 9) > 0.62) shade = 0.98;
        }
      } else {
        // Fuzz cell: a ring of fine pale bristles standing off the edge of the seed ball, for a
        // soft outline; the middle is clear. A small solid patch in the corner is the plain surface
        // the bracts and calyx sample.
        const px = ((cx + 0.5) / size - 0.5) * 2;
        const py = ((y + 0.5) / size - 0.5) * 2;
        // The cards sample the middle 86% of this cell, so the corner patch below stays out of view.
        const r = Math.hypot(px, py) / 0.86;
        const theta = Math.atan2(py, px);
        const slot = Math.round((theta / (Math.PI * 2)) * 60);
        const slotAngle = (slot / 60) * Math.PI * 2;
        const reach = 0.84 + 0.16 * hash2(((slot % 60) + 60) % 60, 2, 4);
        const across = Math.abs(theta - slotAngle) * r;
        if (r > 0.8 && r < reach && across < 0.012 + 0.012 * (1 - (r - 0.8) / Math.max(0.01, reach - 0.8))) {
          alpha = 1;
          shade = 0.97;
        }
        if (cx < size * 0.05 && y < size * 0.05) {
          alpha = 1;
          shade = 0.8;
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
  return finishTexture(data, width, size, 'Fistulosa_HeadPlate');
}

// Vertex colours; the stage tint multiplies them.
const TUBE_BASE = new THREE.Color(0xa9b98c);
const TUBE_TIP = new THREE.Color(0xb27fde);
const CALYX_COLOUR = new THREE.Color(0x8aa066);
const BRACT_BASE = new THREE.Color(0xa7c48c);
const BRACT_TIP = new THREE.Color(0xb3c795);
const SEED_COLOUR = new THREE.Color(0xa59a8c);
const DRY_BRACT_BASE = new THREE.Color(0xb59d78);
const DRY_BRACT_TIP = new THREE.Color(0xa88e68);

// The closed bud the head folds into: the tubes pull in to a narrow green-lilac
// bundle on the calyx, and the bracts close over its base. Tube vertices carry a
// bud-state position and colour; the renderer moves them there while the head is
// a bud and eases them back as the flowers open (centre outward).
const BUD_GREEN = new THREE.Color(0x86a65f);
const BUD_TIP = new THREE.Color(0x86a65f).lerp(new THREE.Color(0xb48cd0), 0.3);
const BUD_RADIUS = 0.006;
const BUD_TOP = 0.026;

/** The seed ball: a little wider than tall, standing straight on the stem tip. */
const SEED_R = 0.017;
const SEED_RY = 0.0135;
const SEED_CY = 0.0145;
/** Where the tubes spring from: the top of the calyx ball. */
const CALYX_TOP = 0.014;

function pushVertex(buffers, point, colour, ray, head, uv, bud, normal = null) {
  buffers.positions.push(point.x, point.y, point.z);
  buffers.budPositions.push(bud.point.x, bud.point.y, bud.point.z);
  buffers.budColors.push(bud.colour.r, bud.colour.g, bud.colour.b);
  buffers.colors.push(colour.r, colour.g, colour.b);
  buffers.rayWeights.push(ray);
  buffers.headWeights.push(head);
  if (normal) buffers.normals.push(normal.x, normal.y, normal.z);
  else buffers.normals.push(0, 1, 0);
  buffers.uvs.push(uv[0], uv[1]);
  return buffers.positions.length / 3 - 1;
}

/** A solid, mid-grey spot in the corner of the fuzz cell, for the plain bract and calyx surfaces. */
const SOLID_UV = [0.675, 0.01];

/**
 * One bergamot head in one draw, authored in metres (about 6.5 cm across and
 * 4.5 cm tall) with local +Y along the head axis. A real head is a green
 * calyx ball with many long slender tubes splaying up and out from it, widest
 * at the top, open and ragged; so the head is:
 *
 * - a small green calyx ball (`calyxSides` x 2 triangles per ring, 0 for none);
 * - tube cards in tiers, `tiers` = [[count, tiltDegrees, lengthM, turn], ...]:
 *   each card is a flat alpha-cut quad from the calyx to the mouth, tilted up
 *   and out, carrying a plate of three curved tubes with hooded lip and
 *   stamens; fanned round the axis they make the shaggy crown;
 * - a round seed ball (`seedSides` round, polar rings at `seedLat` degrees,
 *   `fuzz` crossed bristle cards) standing on the stem tip, wider than tall,
 *   shown only at seed and winter;
 * - `bracts` leafy kites under the head, curving out and down.
 *
 * Tube vertices carry the `magnusRay` attribute (the renderer collapses them as
 * the flowers fall or a bud closes); seed vertices carry `magnusHead`, so they
 * show only on heads whose instance red carries the head flag. The attribute
 * names are the shared contract with the coneflower's ray morph.
 */
export function createBergamotHeadGeometry({
  tiers = [[8, 55, 0.042, 0], [8, 30, 0.036, 0.5], [6, 66, 0.03, 0.25]],
  calyxSides = 6,
  seedSides = 8,
  seedLat = [35, 70, 110, 145],
  fuzz = 3,
  bracts = 5,
} = {}) {
  if (!Array.isArray(tiers) || tiers.length === 0) throw new RangeError('tiers must list at least one tier of cards.');
  for (const [count, tilt, length] of tiers) {
    if (!Number.isInteger(count) || count < 2 || count > 16) throw new RangeError('a tier needs 2 to 16 cards.');
    if (!(tilt >= 0 && tilt <= 85) || !(length > 0)) throw new RangeError('a tier needs a tilt of 0 to 85 degrees and a length.');
  }
  if (!Array.isArray(seedLat) || seedLat.some((a) => !(a > 0 && a < 180))) throw new RangeError('seedLat must list polar angles between 0 and 180 degrees.');
  if (![0, 3].includes(fuzz)) throw new RangeError('fuzz must be 0 or 3 cards.');
  if (!Number.isInteger(seedSides) || (seedSides !== 0 && (seedSides < 3 || seedSides > 16))) {
    throw new RangeError('seedSides must be 0 or an integer from 3 to 16.');
  }
  if (!Number.isInteger(calyxSides) || calyxSides < 0 || calyxSides > 12) {
    throw new RangeError('calyxSides must be an integer from 0 to 12.');
  }
  if (!Number.isInteger(bracts) || bracts < 0 || bracts > 10) {
    throw new RangeError('bracts must be an integer from 0 to 10.');
  }
  const buffers = { positions: [], colors: [], indices: [], rayWeights: [], headWeights: [], normals: [], uvs: [], budPositions: [], budColors: [] };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const outward = (x, y, z, centreY) => V(x, y - centreY, z).normalize();
  const ringAt = (n, radius, y, colour, bud, uvFn, ray, head, offset = 0, centreY = 0.0175) =>
    Array.from({ length: n }, (_, i) => {
      const a = ((i + offset) / n) * Math.PI * 2;
      const x = Math.cos(a) * radius;
      const z = Math.sin(a) * radius;
      return pushVertex(buffers, V(x, y, z), colour, ray, head, uvFn(x, z), bud(a), outward(x, y, z, centreY));
    });
  const fan = (apex, ring, down = false) => {
    for (let i = 0; i < ring.length; i += 1) {
      const a = ring[(i + 1) % ring.length];
      const b = ring[i];
      if (down) buffers.indices.push(apex, b, a);
      else buffers.indices.push(apex, a, b);
    }
  };
  const band = (inner, outer) => {
    const n = inner.length;
    for (let i = 0; i < n; i += 1) {
      const j = (i + 1) % n;
      buffers.indices.push(inner[i], inner[j], outer[i], inner[j], outer[j], outer[i]);
    }
  };
  const tip = (x, y, z, colour, ray, head, uv, bud, centreY) =>
    pushVertex(buffers, V(x, y, z), colour, ray, head, uv, bud, outward(x, y, z, centreY));
  const own = (x, y, z, colour) => ({ point: V(x, y, z), colour });

  // Green calyx ball at the base: stays on a bud and a spent head.
  if (calyxSides > 0) {
    const top = tip(0, 0.0165, 0, CALYX_COLOUR, 0, 0, SOLID_UV, own(0, 0.0165, 0, CALYX_COLOUR), 0.009);
    const bottom = tip(0, 0.0005, 0, CALYX_COLOUR, 0, 0, SOLID_UV, own(0, 0.0005, 0, CALYX_COLOUR), 0.009);
    const ring = ringAt(calyxSides, 0.0105, 0.009, CALYX_COLOUR, (a) => own(Math.cos(a) * 0.0105, 0.009, Math.sin(a) * 0.0105, CALYX_COLOUR), () => SOLID_UV, 0, 0, 0, 0.009);
    fan(top, ring);
    fan(bottom, ring, true);
  }

  // Tube cards, tier by tier: the outer, flatter tiers droop a little, the inner ones stand up.
  let cardIndex = 0;
  for (const [count, tiltDeg, length, turn] of tiers) {
    for (let i = 0; i < count; i += 1) {
      const a = ((i + turn) / count) * Math.PI * 2 + (((cardIndex * 0.618) % 1) - 0.5) * 0.35;
      const tilt = ((tiltDeg + (((cardIndex * 0.37) % 1) - 0.5) * 12) * Math.PI) / 180;
      const len = length * (0.88 + 0.24 * ((cardIndex * 0.73) % 1));
      cardIndex += 1;
      const dir = V(Math.sin(tilt) * Math.cos(a), Math.cos(tilt), Math.sin(tilt) * Math.sin(a));
      const side = V(-Math.sin(a), 0, Math.cos(a));
      const base = V(Math.cos(a) * 0.004, CALYX_TOP - 0.002, Math.sin(a) * 0.004);
      const tipC = base.clone().addScaledVector(dir, len);
      const half0 = 0.008;
      const half1 = 0.0155;
      const normal = side.clone().cross(dir).normalize();
      const corner = (centre, half, sign, v, colour) => {
        const p = centre.clone().addScaledVector(side, half * sign);
        const closedR = v === 0 ? BUD_RADIUS * 0.5 : BUD_RADIUS;
        const closed = V(Math.cos(a) * closedR + side.x * sign * 0.0018, v === 0 ? CALYX_TOP : BUD_TOP + (cardIndex % 3) * 0.0015, Math.sin(a) * closedR + side.z * sign * 0.0018);
        return pushVertex(buffers, p, colour, 1, 0, [(sign < 0 ? 0.024 : 0.976) / 3, v], {
          point: closed,
          colour: v === 0 ? BUD_GREEN : BUD_TIP,
        }, normal);
      };
      const bl = corner(base, half0, -1, 0, TUBE_BASE);
      const br = corner(base, half0, 1, 0, TUBE_BASE);
      const tr = corner(tipC, half1, 1, 1, TUBE_TIP);
      const tl = corner(tipC, half1, -1, 1, TUBE_TIP);
      buffers.indices.push(bl, br, tr, bl, tr, tl);
    }
  }

  // Round seed head: a full ball, a little wider than tall, standing straight on the stem tip, its whole
  // surface a honeycomb of short hollow tubes (texture), with a fuzzy ring of bristle cards for the
  // outline. Only shown when the instance carries the head flag (seed and winter).
  if (seedSides > 0) {
    const none = own(0, 0, 0, BUD_GREEN);
    // Normals lean up, so a ball seen from underneath is not black.
    const ellipsoidNormal = (x, y, z) => V(x / (SEED_R * SEED_R), (y - SEED_CY) / (SEED_RY * SEED_RY) + 90, z / (SEED_R * SEED_R)).normalize();
    const polar = [0, ...seedLat.map((d) => (d * Math.PI) / 180).sort((p, q) => p - q), Math.PI];
    const cellU = (u) => (1 + 0.004 + u * 0.992) / 3;
    const rows = polar.map((theta, k) => {
      const radius = SEED_R * Math.sin(theta);
      const y = SEED_CY + SEED_RY * Math.cos(theta);
      if (k === 0 || k === polar.length - 1) {
        return [pushVertex(buffers, V(0, y, 0), SEED_COLOUR, 0, 1, [cellU(0.5), theta / Math.PI], none, ellipsoidNormal(0, y + (k === 0 ? 0.001 : -0.001), 0))];
      }
      return Array.from({ length: seedSides + 1 }, (_, i) => {
        const a = (i / seedSides) * Math.PI * 2;
        const x = Math.cos(a) * radius;
        const z = Math.sin(a) * radius;
        return pushVertex(buffers, V(x, y, z), SEED_COLOUR, 0, 1, [cellU(i / seedSides), theta / Math.PI], none, ellipsoidNormal(x, y, z));
      });
    });
    const last = rows.length - 1;
    for (let i = 0; i < seedSides; i += 1) {
      buffers.indices.push(rows[0][0], rows[1][i + 1], rows[1][i]);
      buffers.indices.push(rows[last][0], rows[last - 1][i], rows[last - 1][i + 1]);
    }
    for (let k = 1; k < last - 1; k += 1) {
      for (let i = 0; i < seedSides; i += 1) {
        const a0 = rows[k][i];
        const a1 = rows[k][i + 1];
        const b0 = rows[k + 1][i];
        const b1 = rows[k + 1][i + 1];
        buffers.indices.push(a0, a1, b0, a1, b1, b0);
      }
    }
    // Fuzz: crossed upright cards carrying a ring of fine bristles just past the ball's edge.
    for (let i = 0; i < fuzz; i += 1) {
      const a = (i / fuzz) * Math.PI;
      const c = Math.cos(a);
      const sn = Math.sin(a);
      const half = SEED_R * 1.18;
      const corners = [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]].map(([sx, sy, u, v]) =>
        pushVertex(buffers, V(c * half * sx, SEED_CY + half * sy, sn * half * sx), SEED_COLOUR, 0, 1, [(2 + 0.07 + u * 0.86) / 3, 0.07 + v * 0.86], none, V(-sn, 0, c)),
      );
      buffers.indices.push(corners[0], corners[1], corners[2], corners[0], corners[2], corners[3]);
    }
  }

  // Leafy bracts: pale green kites springing from under the calyx, curving out and down; they close over a bud.
  // They ride the flower weight, so they fold away with the flowers at the seed stage; a second, dry set
  // (tan to brown, shorter, curled down and in) rides the head weight and shows only from the seed stage on.
  for (let i = 0; i < bracts; i += 1) {
    const a = ((i + 0.3) / bracts) * Math.PI * 2;
    const c = Math.cos(a);
    const sn = Math.sin(a);
    const side = V(-sn, 0, c);
    for (const dry of [false, true]) {
      const ray = dry ? 0 : 1;
      const head = dry ? 1 : 0;
      const baseColour = dry ? DRY_BRACT_BASE : BRACT_BASE;
      const tipColour = dry ? DRY_BRACT_TIP : BRACT_TIP;
      const at = (r, y, w) => V(c * r, y, sn * r).addScaledVector(side, w);
      const vert = (r, y, w, colour, br, by, bw) =>
        pushVertex(buffers, at(r, y, w), colour, ray, head, SOLID_UV, {
          point: dry ? V(0, 0, 0) : at(br, by, bw),
          colour: colour === BRACT_TIP ? BRACT_BASE.clone().lerp(BRACT_TIP, 0.3) : BRACT_BASE,
        });
      // Dry remnants hang lower and curl back in toward the ball.
      const b0 = vert(0.006, dry ? 0.004 : 0.006, 0, baseColour, 0.006, 0.006, 0);
      const bl = vert(dry ? 0.014 : 0.017, dry ? 0.002 : 0.007, dry ? -0.0065 : -0.0085, baseColour, 0.01, 0.012, -0.004);
      const br = vert(dry ? 0.014 : 0.017, dry ? 0.002 : 0.007, dry ? 0.0065 : 0.0085, baseColour, 0.01, 0.012, 0.004);
      const bt = dry ? vert(0.02, -0.013, 0, tipColour, 0, 0, 0) : vert(0.031, -0.006, 0, tipColour, 0.011, 0.016, 0);
      buffers.indices.push(b0, bl, br, bl, bt, br);
    }
  }

  const geometry = finishGeometry({
    positions: buffers.positions,
    colors: buffers.colors,
    indices: buffers.indices,
    normals: buffers.normals,
    uvs: buffers.uvs,
    userData: { organ: 'fistulosa-verticillaster', tiers, calyxSides, seedSides, seedLat, fuzz, bracts, unitDiameter: 0.08 },
  });
  geometry.setAttribute('magnusRay', new THREE.Float32BufferAttribute(buffers.rayWeights, 1));
  geometry.setAttribute('magnusHead', new THREE.Float32BufferAttribute(buffers.headWeights, 1));
  geometry.setAttribute('magnusBudPos', new THREE.Float32BufferAttribute(buffers.budPositions, 3));
  geometry.setAttribute('magnusBudColor', new THREE.Float32BufferAttribute(buffers.budColors, 3));
  return geometry;
}
