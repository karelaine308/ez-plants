/**
 * Lays a mat over the ground it grows on: it follows a gentle slope, and where the ground stops sharply (the
 * face of a wall) it bends over the edge and hangs. Species-free, and only moves what the model already made,
 * so it adds no geometry.
 *
 * `ground(x, z)` is the surface height at a point in the plant's own frame, in metres above its base.
 * All heights and sizes here are modelling choices, not measurements.
 */

const RAYS = 96;
const STEP_M = 0.015;
/** A fall this big within one step is an edge; a garden slope stays well under it. */
const CLIFF_M = 0.035;
/** Distance over which the mat turns from flat to hanging. */
const BEND_M = 0.035;
/** Clear of the face, so nothing sits inside the wall. */
const STANDOFF_M = 0.008;
/** The mat lies flatter against a face than it stands on the soil. */
const FLATTEN = 0.7;
/** A mat whose rim is this close to an edge has crept over it. */
const CREEP_M = 0.3;
/** How far it trails past the edge, as a share of the drop (over 1 reaches the ground), and the most it will. */
const TRAIL_SHARE = 1.15;
/** How far toward the edge the middle of a creeping mat moves. */
const MIDDLE_SHARE = 0.8;
const TRAIL_MAX_M = 0.3;
/** Hanging leaves and flowers still turn up to the light; faces turned to the ground read as black. */
const MIN_UP = 0.6;

/** Sample the ground along rays out from the plant. Returns null where the ground is level all round. */
export function createDrape(ground, reachM) {
  if (typeof ground !== 'function') return null;
  const count = Math.ceil(reachM / STEP_M) + 1;
  let level = true;
  const rays = Array.from({ length: RAYS }, (_, k) => {
    const theta = (k / RAYS) * Math.PI * 2;
    const ux = Math.cos(theta);
    const uz = Math.sin(theta);
    const sample = (r) => ground(ux * r, uz * r);
    const heights = [];
    let edge = null;
    for (let i = 0; i < count; i += 1) {
      const h = sample(i * STEP_M);
      if (Math.abs(h) > 0.002) level = false;
      if (i > 0 && edge === null && heights[i - 1] - h > CLIFF_M) {
        let inside = (i - 1) * STEP_M;
        let outside = i * STEP_M;
        for (let n = 0; n < 4; n += 1) {
          const mid = (inside + outside) / 2;
          if (heights[i - 1] - sample(mid) > CLIFF_M) outside = mid;
          else inside = mid;
        }
        edge = { r: inside, top: heights[i - 1], low: h };
      }
      heights.push(h);
    }
    return { heights, edge };
  });
  if (level) return null;
  // The closest edge is the one the mat creeps toward.
  let nearest = null;
  rays.forEach(({ edge }, k) => {
    if (edge && (!nearest || edge.r < nearest.r)) nearest = { r: edge.r, drop: edge.top - edge.low, theta: (k / RAYS) * Math.PI * 2 };
  });
  return { rays, nearest };
}

/**
 * How a mat of this radius grows toward a nearby edge so that a good part of it trails over. Its far side stays
 * where it is; the middle moves most of the way to the edge, and the near side runs on over and down. Null when
 * the edge is out of reach, or the mat already hangs that far.
 */
function creepTo(drape, radiusM) {
  const { nearest } = drape;
  if (!nearest || radiusM <= 0 || nearest.r - radiusM > CREEP_M) return null;
  const rim = nearest.r + Math.min(TRAIL_MAX_M, nearest.drop * TRAIL_SHARE);
  if (rim <= radiusM) return null;
  const middle = nearest.r * MIDDLE_SHARE;
  const ux = Math.cos(nearest.theta);
  const uz = Math.sin(nearest.theta);
  return (p) => {
    const along = p.x * ux + p.z * uz;
    const t = clamp(along / radiusM, -1, 1);
    const moved = t < 0 ? along + middle * (1 + t) : middle + (rim - middle) * t + (along - t * radiusM);
    const extra = moved - along;
    return { x: p.x + ux * extra, y: p.y, z: p.z + uz * extra };
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Where a point of the flat mat ends up, and how far (radians) it has turned to face outward. */
export function drapePoint(drape, point) {
  const r = Math.hypot(point.x, point.z);
  const theta = Math.atan2(point.z, point.x);
  const k = ((Math.round((theta / (Math.PI * 2)) * RAYS) % RAYS) + RAYS) % RAYS;
  const { heights, edge } = drape.rays[k];
  const ux = r > 0 ? point.x / r : 1;
  const uz = r > 0 ? point.z / r : 0;
  if (!edge || r <= edge.r) {
    const at = Math.min(heights.length - 1, r / STEP_M);
    const i = Math.floor(at);
    const next = Math.min(heights.length - 1, i + 1);
    const g = heights[i] + (heights[next] - heights[i]) * (at - i);
    // Follows the soil down a slope; never climbs more than a little.
    return { position: { x: point.x, y: point.y + Math.min(g, 0.02), z: point.z }, angle: 0, ux, uz };
  }
  const over = r - edge.r;
  const drop = edge.top - edge.low;
  const h = Math.max(0, point.y) * FLATTEN;
  let out;
  let y;
  let angle = 0;
  if (over <= drop) {
    angle = (Math.PI / 2) * clamp(over / BEND_M, 0, 1);
    out = edge.r + STANDOFF_M + h * Math.sin(angle);
    y = Math.max(edge.low + 0.004, edge.top + h * Math.cos(angle) - over);
  } else {
    // Longer than the wall is high: the rest lies out on the ground below.
    out = edge.r + STANDOFF_M + h + (over - drop);
    y = edge.low + Math.max(0.004, point.y);
  }
  return { position: { x: ux * out, y, z: uz * out }, angle, ux, uz, floor: edge.low };
}

/** Turn a direction with the mat: straight up becomes straight out from the face. */
function turn(v, { angle, ux, uz }) {
  if (angle === 0) return v;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  // Rotation about the horizontal tangent (uz, 0, -ux).
  const out = v.x * ux + v.z * uz;
  let across = v.x * uz - v.z * ux;
  let radial = out * c + v.y * s;
  let up = v.y * c - out * s;
  const floor = MIN_UP * Math.min(1, angle / (Math.PI / 2));
  if (up < floor) {
    const flat = Math.hypot(radial, across);
    const keep = flat > 0 ? Math.sqrt(1 - floor * floor) / flat : 0;
    radial *= keep;
    across *= keep;
    up = floor;
  }
  return { x: ux * radial + uz * across, y: up, z: uz * radial - ux * across };
}

/** A copy of the snapshot with every organ moved onto the ground. Counts and sizes are unchanged. */
export function drapeSnapshot(snapshot, drape) {
  if (!drape) return snapshot;
  const creep = creepTo(drape, snapshot.dimensions.radiusM) ?? ((p) => p);
  const move = (p) => drapePoint(drape, creep(p)).position;
  const leaves = snapshot.leaves.map((leaf) => {
    const moved = drapePoint(drape, creep(leaf.tip));
    const direction = turn(leaf.direction, moved);
    const tip = moved.position;
    const position = {
      x: tip.x - direction.x * leaf.lengthM,
      // A shoot's base never goes into the ground below the wall.
      y: Math.max(moved.floor ?? -Infinity, tip.y - direction.y * leaf.lengthM),
      z: tip.z - direction.z * leaf.lengthM,
    };
    // Once over the edge nothing is under another layer, so it is not shaded as if it were.
    const lower = leaf.lower && moved.angle === 0;
    return { ...leaf, tip, direction, position, lower };
  });
  const faced = (organ) => {
    const moved = drapePoint(drape, creep(organ.position));
    return { ...organ, position: moved.position, direction: turn(organ.direction, moved) };
  };
  return {
    ...snapshot,
    leaves,
    flowers: snapshot.flowers.map(faced),
    fallen: snapshot.fallen.map(faced),
    axes: snapshot.axes.map((axis) => ({ ...axis, points: axis.points.map(move) })),
  };
}
