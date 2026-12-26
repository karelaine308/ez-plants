import * as THREE from 'three';

import { finishGeometry } from '../../organ-geometry.js';
import { CERNUUM_PROFILE } from './cernuum.js';
import { PEDICEL_ARC } from './model.js';

const LEAF = CERNUUM_PROFILE.leaf;
const PEDICEL = CERNUUM_PROFILE.head.pedicelM;

/** The research's flower colours (eyeballed hex), as the linear vertex colours the flower geometry carries. */
export const FLOWER_LILAC = new THREE.Color(0xc9a2cc);
export const PEDICEL_COLOUR = new THREE.Color(0x8c8a6a);
const ANTHER = new THREE.Color(0xf2dc4e);
const FILAMENT = new THREE.Color(0xf6f2f2);

/**
 * A flat strap blade in a shallow V, unit length along +Y, bending toward +Z.
 * Instances scale x by the width and y and z by the length.
 */
export function createOnionBladeGeometry({ segments = 4, keel = true } = {}) {
  const positions = [];
  const colors = [];
  const uvs = [];
  const indices = [];
  const offsets = keel ? [-0.5, 0, 0.5] : [-0.5, 0.5];
  const rows = [];
  let y = 0;
  let z = 0;
  for (let i = 0; i <= segments; i += 1) {
    const s = i / segments;
    if (i > 0) {
      const mid = LEAF.archRadians * ((i - 0.5) / segments) ** LEAF.archPower;
      y += Math.cos(mid) / segments;
      z += Math.sin(mid) / segments;
    }
    const half = i === segments ? 0.08 : 1 - 0.35 * s ** 3;
    const row = [];
    for (const offset of offsets) {
      // The midrib sits back, so the blade is a shallow V.
      const back = keel && offset === 0 ? -0.006 * (1 - s) : 0;
      positions.push(offset * half, y, z + back);
      const tone = keel && offset === 0 ? 0.9 : 1;
      colors.push(tone, tone, tone);
      uvs.push(offset + 0.5, s);
      row.push(positions.length / 3 - 1);
    }
    rows.push(row);
  }
  for (let i = 0; i < segments; i += 1) {
    for (let c = 0; c < offsets.length - 1; c += 1) {
      const a = rows[i][c];
      const b = rows[i][c + 1];
      const d = rows[i + 1][c];
      const e = rows[i + 1][c + 1];
      // Wound so the normals face -Z: up and inward on a leaf, up on litter.
      indices.push(a, d, b, b, d, e);
    }
  }
  return finishGeometry({ positions, colors, indices, uvs, userData: { organ: 'onion-blade', unitLength: 1 } });
}

/** Radius of one anther dot, metres at size 1. */
export const ANTHER_RADIUS_M = 0.0008;

/**
 * One flower on its stalk, in metres at size 1. The bell stands on the +Y axis
 * from the pedicel's end, a small rounded cup flaring into six pointed tepal
 * tips, with stamens poking past it, each a filament ending in a round anther.
 * The pedicel arches to it from the umbel centre (`PEDICEL_ARC.start`, off the
 * axis), so the morphs about the axis leave it alone. It is a two-segment
 * ribbon, `onionWidth` its signed half width, which the renderer turns to the
 * camera.
 *
 * `magnusRay` pulls the tepals to the axis (a closed pointed bud, or a rounded
 * capsule); `magnusHead` marks the stamens, which vanish unless the flower is
 * open. `onionPart` is 1 on the pedicel and 2 on the three tepal faces that
 * show black seed when the capsule is dry. An anther is one triangle around a
 * circle: `onionCorner` places its corners in anther radii, so the renderer
 * can turn it to the camera and cut it round (a plain triangle elsewhere).
 *
 * Rungs: 0 is the full bell (33 triangles), 1 a plain cone, 2 a diamond.
 */
export function createOnionFlowerGeometry({ rung = 0 } = {}) {
  const positions = [];
  const colors = [];
  const normals = [];
  const ray = [];
  const head = [];
  const part = [];
  const corners = [];
  const widths = [];
  const triangle = (a, b, c, k = 0) => {
    for (const v of [a, b, c]) {
      positions.push(v.p[0], v.p[1], v.p[2]);
      colors.push(v.colour.r, v.colour.g, v.colour.b);
      ray.push(v.ray ?? 0);
      head.push(v.head ?? 0);
      part.push(k);
      corners.push(...(v.corner ?? [0, 0]));
      widths.push(v.width ?? 0);
      const n = new THREE.Vector3(...(v.normal ?? [0, 0, 1])).normalize();
      normals.push(n.x, n.y, n.z);
    }
  };
  const around = (i, sides, shift = 0) => {
    const angle = ((i + shift) / sides) * Math.PI * 2;
    return [Math.cos(angle), Math.sin(angle)];
  };
  // A point on a ring, with the normal of a rounded surface of revolution.
  const ring = (colour, radius, y, i, sides, { r = 0, lean = 0, shift = 0 } = {}) => {
    const [x, z] = around(i, sides, shift);
    return { p: [x * radius, y, z * radius], colour, ray: r, normal: [x, lean, z] };
  };
  const anther = (cx, cy, cz) => [[0, 2], [-1.732, -1], [1.732, -1]].map(([u, v]) => ({
    p: [cx + u * ANTHER_RADIUS_M, cy + v * ANTHER_RADIUS_M, cz],
    colour: ANTHER,
    head: 1,
    corner: [u, v],
  }));

  // Pedicel: two chords of an arch, the far end a point hidden in the bell.
  const w = rung === 0 ? 0.00045 : 0.00055;
  const { start, middle, end } = PEDICEL_ARC;
  const side = (at, sign, half) => ({ p: [sign * half, at.y, at.z], colour: PEDICEL_COLOUR, width: sign * half, normal: [0, 0.2, -1] });
  triangle(side(start, -1, w), side(start, 1, w), side(middle, 1, w * 0.85), 1);
  if (rung < 2) triangle(side(start, -1, w), side(middle, 1, w * 0.85), side(middle, -1, w * 0.85), 1);
  triangle(side(middle, -1, w * 0.85), side(middle, 1, w * 0.85), { p: [0, end.y + 0.0004, 0], colour: PEDICEL_COLOUR, normal: [0, 0.2, -1] }, 1);

  const base = { p: [0, PEDICEL - 0.0002, 0], colour: FLOWER_LILAC, normal: [0, -1, 0] };
  if (rung === 0) {
    // A dome at the shoulder, a gently widening wall, then six tips that flare out.
    const shoulder = (i) => ring(FLOWER_LILAC, 0.0028, PEDICEL + 0.0017, i, 6, { r: 0.12, lean: -0.6 });
    const rim = (i) => ring(FLOWER_LILAC, 0.0032, PEDICEL + 0.0054, i, 6, { r: 0.72, lean: -0.08 });
    const tip = (i) => ring(FLOWER_LILAC, 0.0043, PEDICEL + 0.0073, i, 6, { r: 1, lean: -0.45, shift: 0.5 });
    for (let i = 0; i < 6; i += 1) {
      triangle(base, shoulder(i), shoulder(i + 1));
      triangle(shoulder(i), rim(i), shoulder(i + 1), i % 2 === 0 ? 2 : 0);
      triangle(shoulder(i + 1), rim(i), rim(i + 1));
      triangle(rim(i), tip(i), rim(i + 1));
    }
    for (let i = 0; i < 3; i += 1) {
      const angle = (i / 3) * Math.PI * 2 + 0.3;
      const x = Math.cos(angle);
      const z = Math.sin(angle);
      const end = [x * 0.0027, PEDICEL + 0.0095, z * 0.0027];
      const root = (side) => ({ p: [x * 0.0006 - z * side, PEDICEL + 0.002, z * 0.0006 + x * side], colour: FILAMENT, head: 1, normal: [x, 0, z] });
      triangle(root(-0.0003), { p: end, colour: FILAMENT, head: 1, normal: [x, 0, z] }, root(0.0003));
      triangle(...anther(...end));
    }
  } else if (rung === 1) {
    const tip = (i) => ring(FLOWER_LILAC, 0.0035, PEDICEL + 0.0056, i, 5, { r: 1, lean: -0.3 });
    for (let i = 0; i < 5; i += 1) triangle(base, tip(i), tip(i + 1));
    triangle(...anther(0, PEDICEL + 0.0086, 0));
  } else {
    const petal = (x, z) => ({ p: [x, PEDICEL + 0.0045, z], colour: FLOWER_LILAC, ray: 1, normal: [x, 0.2, z] });
    for (const [dx, dz] of [[0.0036, 0], [0, 0.0036]]) triangle(base, petal(dx, dz), petal(-dx, -dz));
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((positions.length / 3) * 2), 2));
  geometry.setAttribute('magnusRay', new THREE.Float32BufferAttribute(ray, 1));
  geometry.setAttribute('magnusHead', new THREE.Float32BufferAttribute(head, 1));
  geometry.setAttribute('onionPart', new THREE.Float32BufferAttribute(part, 1));
  geometry.setAttribute('onionCorner', new THREE.Float32BufferAttribute(corners, 2));
  geometry.setAttribute('onionWidth', new THREE.Float32BufferAttribute(widths, 1));
  geometry.setIndex(Array.from({ length: positions.length / 3 }, (_, i) => i));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  geometry.userData.organ = 'onion-flower';
  return geometry;
}

/** A tube segment for the stalks, unit length up +Y, unit radius, smooth. */
export function createOnionStemGeometry({ sides = 3 } = {}) {
  const geometry = new THREE.CylinderGeometry(1, 1, 1, sides, 1, true);
  geometry.translate(0, 0.5, 0);
  return geometry;
}
