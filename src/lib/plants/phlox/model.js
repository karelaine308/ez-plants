import { keyedRandom, keyedRange as range } from '../../keyed-random.js';
import { add, clamp01, deepFreeze, lerp, normalize, progress, sampleAnchors, scale, smoothstep01, vector } from '../../model-math.js';
import { getPhloxCalendar, getPhloxCareHints, getPhloxPhenology } from './phenology.js';

/**
 * Pure model of a mat phlox: age and day in, plain data out. Species-free; the
 * profile carries every size, date and colour.
 *
 * The mat is a low dome. Leafy shoot tufts sit on it (and a lower layer fills
 * it), flower clusters float just above them, and main stems run out under the
 * leaves. Every slot keeps its identity across ages.
 */

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const MODEL_KIND = 'phlox-mat-growth-model';
/** Flower faces sit this far above the leaf surface, at most. */
const FLOWER_LIFT_M = 0.009;
/** Leaf-surface height at the very edge of the mat: clear of a planner bed about half an inch up. */
const EDGE_Y_M = 0.022;
/** No shoot base goes below this; only the outermost leaf tips meet the bed. */
const BASE_Y_MIN_M = 0.009;
const FADED_DAYS = 10;
const OPENING_DAYS = 2;
const EDGE_INSET_M = 0.008;
// This share of the clusters clothes the side of the mat, from the shoulder
// down to just above the ground.
const SIDE_SHARE = 0.22;
// A first-year clump is small and keeps more of its flowers on top.
const SIDE_SHARE_YOUNG = 0.14;
const SIDE_LOW_Y_M = 0.018;

const ageIndex = (profile, age) => Math.min(age, profile.architecture.holdAgeYears);
const at = (profile, anchors, age) => sampleAnchors(anchors, ageIndex(profile, age));
const smooth = (day, start, end) => smoothstep01(progress(day, start, end));

function mainValues(profile, age) {
  const a = profile.architecture;
  return {
    radius: at(profile, a.matWidthAnchorsM, age) / 2,
    // A plug has no flower layer, so its leaves reach the full height.
    height: at(profile, a.heightAnchorsM, age) + (age === 0 ? FLOWER_LIFT_M * 0.75 : 0),
    lump: at(profile, a.edgeLumpiness, age),
    thinning: at(profile, a.centreThinning, age),
  };
}

/** Ragged outline: a radius factor by direction, averaging about 1. */
function outline(model, theta, lump) {
  const [p, q] = model.phases;
  return 1 + lump * (0.62 * Math.sin(3 * theta + p) + 0.38 * Math.sin(5 * theta + q));
}

/** Leaf surface height at normalised radius rho (0 centre, 1 edge): a flat dome with a rounded rim. */
function surfaceY(shape, rho) {
  const top = shape.height - FLOWER_LIFT_M;
  const dome = Math.sqrt(Math.max(0, 1 - Math.pow(Math.min(1, rho), 4)));
  return EDGE_Y_M + (top - EDGE_Y_M) * dome;
}

/** 0 to 1: how thin the mat is at this normalised place. */
function thinAt(model, shape, age, rho, theta) {
  let thin = shape.thinning * (1 - smoothstep01(rho / 0.42));
  if (age >= model.profile.architecture.patchesFromAge) {
    const x = rho * Math.cos(theta);
    const z = rho * Math.sin(theta);
    for (const patch of model.patches) {
      const d = Math.hypot(x - patch.x, z - patch.z);
      thin = Math.max(thin, 0.85 * (1 - smoothstep01((d - patch.r * 0.6) / (patch.r * 0.4))));
    }
  }
  return clamp01(thin);
}

/** Point on the dome at (rho, theta), in metres. */
function place(model, shape, rho, theta) {
  const r = rho * Math.max(0.006, shape.radius * outline(model, theta, shape.lump) - EDGE_INSET_M);
  return vector(Math.cos(theta) * r, surfaceY(shape, rho), Math.sin(theta) * r);
}

function surfaceNormal(rho, theta) {
  const lean = Math.min(1.25, 1.35 * rho * rho * rho);
  return normalize(vector(Math.cos(theta) * Math.sin(lean), Math.cos(lean), Math.sin(theta) * Math.sin(lean)));
}

/**
 * Where a side cluster hangs: somewhere between the shoulder and the ground,
 * with a lower limit that rises and falls round the mat so the hem is ragged.
 */
function sideSpot(model, shape, cluster) {
  const theta = cluster.azimuth;
  const [p, q] = model.phases;
  const hem = SIDE_LOW_Y_M + 0.012 * (0.5 + 0.3 * Math.sin(7 * theta + q) + 0.2 * Math.sin(13 * theta + p));
  const shoulder = surfaceY(shape, 0.87) + FLOWER_LIFT_M * 0.55;
  const y = lerp(shoulder, Math.min(hem, shoulder), cluster.dropU);
  // Lower flowers sit a little further out, so the mat drapes.
  const edge = Math.max(0.006, shape.radius * outline(model, theta, shape.lump) - 0.002);
  const r = edge * (0.89 + 0.11 * Math.sqrt(cluster.dropU));
  const lean = 0.7 + 0.6 * cluster.dropU;
  return {
    position: vector(Math.cos(theta) * r, y, Math.sin(theta) * r),
    normal: normalize(vector(Math.cos(theta) * Math.sin(lean), Math.cos(lean), Math.sin(theta) * Math.sin(lean))),
  };
}

function makeShoot(seed, k) {
  const id = `phlox:shoot:${k}`;
  return {
    id,
    k,
    azimuth: k * GOLDEN_ANGLE + range(seed, [id, 'azimuth'], -0.35, 0.35),
    radial: range(seed, [id, 'radial'], -0.35, 0.35),
    // About a third of the shoots make a lower layer that fills the dome, and
    // about one in seven hangs as a skirt round the edge.
    lower: k % 3 === 2,
    skirt: k % 7 === 5,
    depth: keyedRandom(seed, id, 'depth'),
    bump: range(seed, [id, 'bump'], -1, 1),
    tiltA: range(seed, [id, 'tilt-a'], -0.35, 0.35),
    tiltB: range(seed, [id, 'tilt-b'], -0.35, 0.35),
    spin: range(seed, [id, 'spin'], 0, Math.PI * 2),
    size: range(seed, [id, 'size'], 0.85, 1.15),
    shade: keyedRandom(seed, id, 'shade'),
    strawU: keyedRandom(seed, id, 'straw'),
    newU: keyedRandom(seed, id, 'new'),
    thinU: keyedRandom(seed, id, 'thin'),
    goneU: keyedRandom(seed, id, 'gone'),
  };
}

function makeCluster(seed, k, [minFlowers, maxFlowers]) {
  const id = `phlox:cluster:${k}`;
  const count = minFlowers + Math.floor(keyedRandom(seed, id, 'count') * (maxFlowers - minFlowers + 1));
  const classU = keyedRandom(seed, id, 'class');
  const kind = classU < 0.03 ? 'early' : classU < 0.05 ? 'late' : classU < 0.13 ? 'long' : 'bulk';
  const flowers = Array.from({ length: count }, (_, j) => {
    const fid = `${id}:flower:${j}`;
    return {
      id: fid,
      // The first flower sits in the middle, the rest in a ring.
      offset: j === 0 ? 0 : range(seed, [fid, 'offset'], 0.009, 0.017),
      azimuth: (j * Math.PI * 2) / Math.max(1, count - 1) + range(seed, [fid, 'azimuth'], -0.4, 0.4),
      lift: keyedRandom(seed, fid, 'lift'),
      tiltA: range(seed, [fid, 'tilt-a'], -0.3, 0.3),
      tiltB: range(seed, [fid, 'tilt-b'], -0.3, 0.3),
      spin: range(seed, [fid, 'spin'], 0, Math.PI * 2),
      sizeU: keyedRandom(seed, fid, 'size'),
      openU: keyedRandom(seed, fid, 'open'),
      durationU: keyedRandom(seed, fid, 'duration'),
      pale: keyedRandom(seed, fid, 'pale'),
      // A few stay as slim buds beside their open neighbours.
      straggler: keyedRandom(seed, fid, 'straggler') < 0.045,
    };
  });
  return {
    id,
    k,
    kind,
    azimuth: k * GOLDEN_ANGLE + 2.1 + range(seed, [id, 'azimuth'], -0.3, 0.3),
    radial: range(seed, [id, 'radial'], -0.3, 0.3),
    openU: keyedRandom(seed, id, 'open'),
    budU: keyedRandom(seed, id, 'bud'),
    sideU: keyedRandom(seed, id, 'side'),
    dropU: keyedRandom(seed, id, 'drop'),
    thinU: keyedRandom(seed, id, 'thin'),
    flowers,
  };
}

function makeStem(seed, i) {
  const id = `phlox:stem:${i}`;
  return {
    id,
    azimuth: i * GOLDEN_ANGLE + range(seed, [id, 'azimuth'], -0.3, 0.3),
    reach: range(seed, [id, 'reach'], 0.7, 0.95),
    bend: range(seed, [id, 'bend'], -0.35, 0.35),
    patch: keyedRandom(seed, id, 'patch'),
    kink: range(seed, [id, 'kink'], -0.3, 0.3),
  };
}

/** Build the finite all-ages plant once. */
export function createPhloxModel({ profile, seed = 'phlox-demo', maxYears } = {}) {
  if (!profile) throw new TypeError('A species profile is required.');
  if (!['string', 'number'].includes(typeof seed)) throw new TypeError('seed must be a string or number');
  const horizon = maxYears ?? profile.architecture.modelHorizonYears;
  if (!Number.isInteger(horizon) || horizon < 1 || horizon > 50) {
    throw new RangeError('maxYears must be an integer from 1 to 50');
  }
  const top = ageIndex(profile, horizon);
  const factor = range(seed, ['count-factor'], 0.93, 1.07);
  const count = (anchors) => Math.round(sampleAnchors(anchors, top) * factor);
  const arch = profile.architecture;
  return deepFreeze({
    schemaVersion: 1,
    kind: MODEL_KIND,
    species: profile.species,
    cultivar: profile.cultivar,
    profile,
    seed: String(seed),
    maxYears: horizon,
    metresPerUnit: profile.metresPerUnit,
    factor,
    phases: [range(seed, ['phase', 1], 0, 6.28), range(seed, ['phase', 2], 0, 6.28)],
    patches: Array.from({ length: arch.patchCount }, (_, i) => {
      const a = i * 2.2 + range(seed, ['patch', i, 'a'], 0, 1.2);
      const d = range(seed, ['patch', i, 'd'], 0.18, 0.55);
      return { x: Math.cos(a) * d, z: Math.sin(a) * d, r: range(seed, ['patch', i, 'r'], 0.18, 0.27) };
    }),
    shoots: Array.from({ length: count(arch.shootCountAnchors) }, (_, k) => makeShoot(seed, k)),
    clusters: Array.from({ length: count(arch.clusterCountAnchors) }, (_, k) => makeCluster(seed, k, arch.flowersPerCluster)),
    stems: Array.from({ length: count(arch.stemCountAnchors) }, (_, i) => makeStem(seed, i)),
    fallen: Array.from({ length: arch.fallenLeafCount }, (_, i) => ({
      id: `phlox:fallen:${i}`,
      rho: Math.sqrt(keyedRandom(seed, 'fallen', i, 'rho')) * 0.85,
      azimuth: range(seed, ['fallen', i, 'azimuth'], 0, Math.PI * 2),
      spin: range(seed, ['fallen', i, 'spin'], 0, Math.PI * 2),
      tiltA: range(seed, ['fallen', i, 'tilt-a'], -0.35, 0.35),
      tiltB: range(seed, ['fallen', i, 'tilt-b'], -0.35, 0.35),
      lengthM: range(seed, ['fallen', i, 'length'], 0.035, 0.055),
      arriveU: keyedRandom(seed, 'fallen', i, 'arrive'),
      goneU: keyedRandom(seed, 'fallen', i, 'gone'),
    })),
  });
}

const tilted = (normal, a, b) => normalize(add(normal, vector(a, 0, b)));

const keyedShare = (shoot) => (shoot.shade * 7.31) % 1;

/** Season weights for the foliage. */
function seasonTone(c, day) {
  const winter = day >= c.winterStart
    ? smooth(day, c.winterStart, c.winterFull)
    : day < c.springGreen
      ? 1 - smooth(day, c.winterEnd, c.springGreen)
      : 0;
  const fresh = day < c.newGrowthStart ? 0 : smooth(day, c.newGrowthStart, c.newGrowthStart + 25) * (1 - smooth(day, c.newGrowthEnd - 20, c.newGrowthEnd + 40));
  return { winter, fresh };
}

function shootsOn(model, age, day, cal, shape) {
  const profile = model.profile;
  const n = Math.min(model.shoots.length, Math.round(at(profile, profile.architecture.shootCountAnchors, age) * model.factor));
  const { winter, fresh } = seasonTone(cal, day);
  const plug = age === 0;
  const leaf = profile.leaf;
  const shootLength = leaf.shootLengthM * (plug ? 0.88 : 1);
  const out = [];
  for (let k = 0; k < n; k += 1) {
    const s = model.shoots[k];
    const skirt = !plug && s.skirt;
    const rho = skirt ? 0.9 + 0.1 * s.depth : Math.min(1, Math.sqrt((k + 0.5) / n) * (1 + s.radial * 0.12));
    const theta = s.azimuth;
    const thin = thinAt(model, shape, age, rho, theta);
    if (s.thinU < thin * 0.6) continue;
    const tip = place(model, shape, rho, theta);
    const bumpy = 0.002 + shape.lump * 0.05;
    let y = tip.y + s.bump * bumpy - thin * 0.014;
    if (s.lower) y = lerp(Math.min(y - 0.008, EDGE_Y_M - 0.004), y - 0.006, s.depth);
    // Growth tops stay under the flower layer.
    y = Math.max(EDGE_Y_M - 0.006, Math.min(y, shape.height - FLOWER_LIFT_M + 0.003));
    // The skirt droops to just above the bed and hides the underside of the dome.
    if (skirt) y = lerp(0.016, 0.03, keyedShare(s));
    // Straw: the plant's own old leaves. Winter ones count as litter until spring growth hides them.
    const strawGone = day < cal.strawGoneStart ? 0 : smooth(day, cal.strawGoneStart, cal.strawGoneEnd);
    const winterStraw = day >= cal.winterStart ? smooth(day, cal.winterStart, cal.winterFull) : 1 - strawGone;
    const winterShare = plug ? leaf.plugStrawShare : leaf.winterStrawShare + thin * 0.3;
    const litter = s.strawU < winterShare * winterStraw;
    const dry = litter || (!plug && s.strawU > 1 - leaf.summerStrawShare);
    let length = shootLength * s.size * (1 - 0.14 * winter) * (dry ? 0.85 : 1);
    // Young shoots near the middle of a plug stand up; edge shoots of an old mat lie out.
    let axis = skirt
      ? normalize(vector(Math.cos(theta) + s.tiltA * 0.5, 0.22 + s.tiltB * 0.3, Math.sin(theta) + s.tiltB * 0.5))
      : tilted(surfaceNormal(rho * (plug ? 0.75 : 1), theta), s.tiltA, s.tiltB);
    const minUp = clamp01((y - BASE_Y_MIN_M) / length);
    if (axis.y > minUp && y - axis.y * length < BASE_Y_MIN_M) length = (y - BASE_Y_MIN_M) / axis.y;
    const tipPoint = vector(tip.x, y - (litter ? 0.003 : 0), tip.z);
    const base = add(tipPoint, scale(axis, -length));
    base.y = Math.max(BASE_Y_MIN_M * 0.6, base.y);
    out.push({
      id: s.id,
      axisId: `${s.id}:axis`,
      position: base,
      tip: tipPoint,
      direction: axis,
      spin: s.spin,
      lengthM: length,
      widthScale: plug ? 1.5 : 1.3,
      litter,
      lower: s.lower,
      // The understory is drawn as flat sprigs; the plug keeps every needle.
      card: s.lower && !skirt && !plug && rho < 0.84,
      tone: {
        winter,
        fresh: !s.lower && s.newU < 0.55 ? fresh : 0,
        straw: dry ? 1 : 0,
        young: plug ? 1 : 0,
        shade: s.shade,
      },
    });
  }
  return out;
}

/** Stage of one flower on one day, or null when nothing shows. */
function flowerState(cluster, flower, day, cal) {
  const within = (flower.openU - 0.5) * 3;
  let open;
  let close;
  if (cluster.kind === 'early') {
    open = lerp(...cal.earlyOpen, cluster.openU) + within;
    close = open + lerp(30, 36, flower.durationU);
  } else if (cluster.kind === 'late') {
    open = lerp(...cal.lateOpen, cluster.openU) + within;
    close = Math.min(cal.longClose[1], open + lerp(12, 17, flower.durationU));
  } else {
    open = Math.min(cal.bulkOpen[1], lerp(...cal.bulkOpen, cluster.openU ** 0.85) + within);
    close = cluster.kind === 'long' ? lerp(...cal.longClose, flower.durationU) : open + lerp(20, 28, flower.durationU);
    if (flower.straggler) {
      open = lerp(cal.lateOpen[0] - 6, cal.lateOpen[1], flower.openU);
      close = open + lerp(12, 17, flower.durationU);
    }
  }
  const budDay = Math.min(open - 4, lerp(cal.budStart, cal.budEnd, cluster.budU) + within * 1.5 + (cluster.kind === 'late' ? 30 : 0));
  if (day < budDay || day >= close + FADED_DAYS) return null;
  if (day < open) return { stage: 'bud', grow: smooth(day, budDay, open) };
  if (day < open + OPENING_DAYS) return { stage: 'opening', grow: (day - open + 1) / (OPENING_DAYS + 1) };
  if (day < close) return { stage: 'open', grow: 1 };
  return { stage: 'faded', grow: (day - close) / FADED_DAYS };
}

function clustersOn(model, age, day, cal, shape) {
  const profile = model.profile;
  const n = Math.min(model.clusters.length, Math.round(at(profile, profile.architecture.clusterCountAnchors, age) * model.factor));
  const heads = [];
  const flowers = [];
  const [dMin, dMax] = profile.head.diameterM;
  const young = age === 1 ? 0.95 : 1;
  for (let k = 0; k < n; k += 1) {
    const cluster = model.clusters[k];
    // Biased outward so the sides of the dome are clothed as well as the top.
    const side = cluster.sideU < (age <= 1 ? SIDE_SHARE_YOUNG : SIDE_SHARE);
    const rho = side ? 0.95 : 0.91 * Math.min(1, Math.pow((k + 0.5) / n, 0.5) * (1 + cluster.radial * 0.1));
    const theta = cluster.azimuth;
    const thin = thinAt(model, shape, age, rho, theta);
    if (cluster.thinU < thin * 0.75) continue;
    const spot = side ? sideSpot(model, shape, cluster) : null;
    const normal = side ? spot.normal : surfaceNormal(rho, theta);
    const position = side ? spot.position : add(place(model, shape, rho, theta), scale(normal, FLOWER_LIFT_M * 0.55));
    position.y = Math.min(shape.height - 0.004, position.y - thin * 0.012);
    const drawn = [];
    for (const flower of cluster.flowers) {
      const state = flowerState(cluster, flower, day, cal);
      if (!state) continue;
      const u = vector(-Math.sin(theta), 0, Math.cos(theta));
      const v = normalize(vector(normal.y * Math.cos(theta), -Math.hypot(normal.x, normal.z), normal.y * Math.sin(theta)));
      const offset = add(scale(u, flower.offset * Math.cos(flower.azimuth)), scale(v, flower.offset * Math.sin(flower.azimuth)));
      // Buds stand a little proud of the open faces.
      const p = add(add(position, offset), scale(normal, lerp(-0.002, 0.004, flower.lift) + (state.stage === 'bud' ? 0.003 : 0)));
      // Uneven lowest height, so no two neighbours stop on one line.
      const low = side ? 0.011 + 0.008 * flower.lift : EDGE_Y_M - 0.006;
      p.y = Math.max(low, Math.min(p.y, shape.height - 0.0018));
      // A ring flower never hangs out past the leaves.
      const edge = Math.max(0.006, shape.radius * outline(model, theta, shape.lump) - (side ? 0 : EDGE_INSET_M));
      const reach = Math.hypot(p.x, p.z);
      if (reach > edge) {
        p.x *= edge / reach;
        p.z *= edge / reach;
      }
      drawn.push({
        id: flower.id,
        headId: cluster.id,
        position: p,
        direction: tilted(normal, flower.tiltA, flower.tiltB),
        spin: flower.spin,
        diameterM: lerp(dMin, dMax, flower.sizeU) * young,
        stage: state.stage,
        grow: state.grow,
        pale: flower.pale,
        // How high this flower sits in its cluster: low ones are a little shaded.
        lift: flower.lift,
      });
    }
    if (drawn.length === 0) continue;
    flowers.push(...drawn);
    const stages = drawn.map((f) => f.stage);
    heads.push({
      id: cluster.id,
      axisId: `${cluster.id}:axis`,
      position,
      direction: normal,
      stage: stages.includes('open') ? 'open' : stages.includes('opening') ? 'opening' : stages.includes('bud') ? 'bud' : 'faded',
      flowers: drawn.length,
      // Side stalks are short, so they stay tucked behind their flowers.
      root: add(position, scale(normal, side ? -0.01 : -0.022)),
    });
  }
  return { heads, flowers };
}

/**
 * Main stems running out from the crown. They trail near the ground under the
 * leaves, wandering as they go, and show only where the mat is thin or, for a
 * few of them in winter, where the foliage has drawn back.
 */
function stemsOn(model, age, day, cal, shape) {
  const profile = model.profile;
  const n = Math.min(model.stems.length, Math.round(at(profile, profile.architecture.stemCountAnchors, age) * model.factor));
  const { winter } = seasonTone(cal, day);
  return model.stems.slice(0, n).map((stem) => {
    // Each stem leaves the woody crown a little off the middle, not from one point.
    const crown = Math.min(0.018, shape.radius * 0.15) * stem.patch;
    const points = [vector(Math.cos(stem.azimuth + 2) * crown, 0.012, Math.sin(stem.azimuth + 2) * crown)];
    const shows = stem.patch < 0.3 ? winter : 0;
    let thinnest = 0;
    for (let i = 1; i <= 4; i += 1) {
      const rho = (stem.reach * i) / 4;
      const theta = stem.azimuth + stem.bend * (i / 4) ** 2 + (i % 2 === 0 ? -0.5 : 0.5) * stem.kink;
      const thin = thinAt(model, shape, age, rho, theta);
      thinnest = Math.max(thinnest, thin);
      const p = place(model, shape, rho, theta);
      const buried = 0.014 + 0.006 * i * (1 - rho);
      const raised = p.y - 0.012 - thin * 0.008;
      const lift = i === 2 || i === 3 ? clamp01(Math.max(shows, (thin - 0.35) * 2)) : clamp01((thin - 0.35) * 2);
      p.y = Math.max(0.012, lerp(buried, raised, lift));
      points.push(p);
    }
    return { id: `${stem.id}:axis`, kind: 'stem', points, bare: clamp01(Math.max(winter * 0.8, thinnest)) };
  });
}

function fallenOn(model, age, day, cal, shape) {
  if (age < model.profile.architecture.fallenLeavesFromAge) return [];
  return model.fallen
    .filter((leaf) => day >= lerp(cal.fallenStart, cal.fallenFull, leaf.arriveU) || day < lerp(cal.fallenGoneStart, cal.fallenGoneEnd, leaf.goneU))
    .map((leaf) => {
      const p = place(model, shape, leaf.rho, leaf.azimuth);
      p.y += 0.001;
      return {
        id: leaf.id,
        position: p,
        direction: tilted(surfaceNormal(leaf.rho, leaf.azimuth), leaf.tiltA, leaf.tiltB),
        spin: leaf.spin,
        lengthM: leaf.lengthM,
      };
    });
}

/** Evaluate the plant at one age and day. */
export function evaluatePhloxModel(model, { ageYears = 5, dayOfYear, events = [], seasonProfile = 'typical', offsetDays = 0 } = {}) {
  if (model?.kind !== MODEL_KIND) throw new TypeError('A phlox model is required.');
  const profile = model.profile;
  if (!Number.isInteger(ageYears) || ageYears < 0) throw new RangeError('ageYears must be a non-negative integer');
  const age = Math.min(ageYears, model.maxYears);
  const day = dayOfYear ?? profile.calendar.floweringPeak;
  const cal = getPhloxCalendar(profile, { seasonProfile, offsetDays });
  const phenology = getPhloxPhenology(profile, day, { seasonProfile, offsetDays });
  const shape = mainValues(profile, age);

  const leaves = shootsOn(model, age, day, cal, shape);
  const { heads, flowers } = age === 0 ? { heads: [], flowers: [] } : clustersOn(model, age, day, cal, shape);
  const stems = stemsOn(model, age, day, cal, shape);
  const fallen = fallenOn(model, age, day, cal, shape);

  const axes = [
    ...stems,
    ...leaves.map((s) => ({ id: s.axisId, kind: 'shoot', points: [s.position, s.tip] })),
    ...heads.map((h) => ({ id: h.axisId, kind: 'flower-stalk', points: [h.root, h.position] })),
  ];

  let heightM = 0;
  for (const s of leaves) heightM = Math.max(heightM, s.tip.y, s.position.y);
  for (const f of flowers) heightM = Math.max(heightM, f.position.y + 0.0016);
  let reach = 0;
  for (const s of leaves) reach = Math.max(reach, Math.hypot(s.tip.x, s.tip.z) + 0.006);
  const spreadM = shape.radius * 2;

  const count = (stage) => flowers.filter((f) => f.stage === stage).length;
  const litter = leaves.filter((s) => s.litter).length + fallen.length;
  return {
    kind: 'phlox-mat-snapshot',
    species: profile.species,
    cultivar: profile.cultivar,
    ageYears: age,
    dayOfYear: day,
    events,
    phenology,
    careHints: getPhloxCareHints(profile, day, { seasonProfile, offsetDays }),
    heads,
    flowers,
    leaves,
    axes,
    fallen,
    lean: 0,
    crown: { x: 0, y: 0, z: 0 },
    dimensions: { heightM, spreadM, radiusM: spreadM / 2, leafReachM: reach },
    stats: {
      visibleHeads: heads.length,
      visibleFlowers: count('open') + count('opening'),
      visibleFlowerBuds: count('bud'),
      visibleBuds: count('bud'),
      visibleFadedFlowers: count('faded'),
      visibleFadedHeads: heads.filter((h) => h.stage === 'faded').length,
      visibleSeedHeads: 0,
      visibleStems: stems.length,
      visibleShoots: leaves.length,
      visibleLeaves: leaves.length * 19,
      visibleLitterLeaves: litter,
      visibleFallenLeaves: fallen.length,
    },
  };
}

