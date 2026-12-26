import { growWoodyAxis } from '../../woody-axis.js';
import { keyedRandom, keyedRange as randomRange } from '../../keyed-random.js';
import {
  add,
  axisRng,
  clamp01,
  cross,
  deepFreeze,
  lerp,
  normalize,
  orientationFor,
  progress,
  sampleAnchors,
  scale,
  smoothstep01,
  subtract,
  vector,
} from '../../model-math.js';
import { getVerbenaCareHints, getVerbenaPhenology } from './phenology.js';
import { STRICTA_PROFILE, STRICTA_RENDER_ASSUMPTIONS, STRICTA_SOURCES } from './stricta.js';

const TAU = Math.PI * 2;
const UP = vector(0, 1, 0);
const DEG = Math.PI / 180;
const MODEL_KIND = 'verbena-growth-model';
const MATURE_AGE = 5;
const MAX_NODES = 20;
const UNFOLD_DAYS = 0.6;
const CAPSULE_RIPEN_DAYS = 40;
/** Break points of the spike body, 0 at the first flower and 1 at the tip. */
export const SPIKE_CUTS = Object.freeze([0, 0.2, 0.4, 0.6, 0.77, 0.9, 1.0001]);
const LEAF_CARD_ASPECT = 1.15;
const PLUG_TUFT_LEAVES = 6;
/** Days a leaf takes to reach full size after it appears. */
const LEAF_GROW_DAYS = 20;
/** Blade angle above horizontal of a leaf on a shoot that has only just come up, radians. */
const PLUG_LIFT = 0.95;

const ageIndex = (age) => Math.min(age, MATURE_AGE);

function axisFromGrowth({ seed, id, origin, direction, length, radius, sectionCount }) {
  const sections = growWoodyAxis({
    origin,
    orientation: orientationFor(direction),
    length,
    radius,
    sectionCount,
    gnarliness: 0.0001,
    taper: 0.9,
    force: { direction: UP, strength: radius * 0.002 },
    rng: axisRng(seed, id),
  });
  return {
    points: sections.map((s) => vector(s.origin.x, s.origin.y, s.origin.z)),
    radii: sections.map((s) => s.radius),
  };
}

function pointAlong(points, u) {
  const last = points.length - 1;
  const f = clamp01(u) * last;
  const i = Math.min(last - 1, Math.floor(f));
  const t = f - i;
  return add(scale(points[i], 1 - t), scale(points[i + 1], t));
}

function tangentAlong(points, u) {
  return normalize(subtract(pointAlong(points, Math.min(1, u + 0.03)), pointAlong(points, Math.max(0, u - 0.03))));
}

const triangular = (seed, ...keys) => (keyedRandom(seed, 'tri-a', ...keys) + keyedRandom(seed, 'tri-b', ...keys)) / 2;

const pickCount = (rowsByAge, age, q) => {
  const [, lo, hi] = rowsByAge[ageIndex(age)];
  return lo + Math.round((hi - lo) * q);
};

/** Stems, spikes, side-branch allocation and late spikes for every age. */
function countsByAge(seed, maxYears, vigor, profile) {
  const ARCH = profile.architecture;
  const stems = [];
  const spikes = [];
  const sideSlots = [];
  const late = [];
  for (let age = 0; age <= maxYears; age += 1) {
    const q = 0.5 * vigor + 0.5 * keyedRandom(seed, 'stems', age);
    const k = pickCount(ARCH.stemCountRanges, age, q);
    stems.push(k);
    const qs = 0.4 * vigor + 0.6 * keyedRandom(seed, 'spikes', age);
    let total = pickCount(ARCH.spikeCountRanges, age, qs);
    if (age >= 1) total = Math.max(total, k);
    else total = 0;
    spikes.push(total);
    const slots = Array.from({ length: ARCH.maximumPrimaryShoots }, () => 0);
    let remaining = Math.max(0, total - k);
    const order = Array.from({ length: k }, (_, s) => s).sort(
      (a, b) => keyedRandom(seed, 'side-order', age, a) - keyedRandom(seed, 'side-order', age, b),
    );
    let guard = 0;
    while (remaining > 0 && order.length > 0 && guard < 100) {
      for (const s of order) {
        if (remaining > 0 && slots[s] < ARCH.maxSideSpikesPerStem) {
          slots[s] += 1;
          remaining -= 1;
        }
      }
      guard += 1;
    }
    sideSlots.push(slots);
    const sideTotal = slots.reduce((a, b) => a + b, 0);
    const u = keyedRandom(seed, 'late', age);
    let lateCount = 0;
    if (sideTotal > 0) {
      if (age === 1) lateCount = u < ARCH.lateSpikeChanceAge1 ? 1 : 0;
      else if (age >= 2) lateCount = Math.max(1, Math.floor(total * ARCH.lateSpikeShare + u));
    }
    late.push(Math.min(lateCount, sideTotal));
  }
  return { stems, spikes, sideSlots, late };
}

function makeSpike(seed, profile, { id, stemId, axisId, slot, u0, lengthM, startDay, lateRank }) {
  const SPIKE = profile.spike;
  const FL = profile.flowering;
  const flowerCount = Math.round(Math.min(SPIKE.flowersPerSpike[1], Math.max(SPIKE.flowersPerSpike[0], SPIKE.flowersPerMetre * lengthM)));
  const lateLength = lengthM * profile.stem.lateBranchShare;
  return {
    id,
    stemId,
    axisId,
    slot,
    lateral: slot > 0,
    u0,
    lengthM,
    flowerCount,
    startDay,
    rate: randomRange(seed, [id, 'rate'], ...SPIKE.openFlowersPerDay),
    lateCount: Math.round(36 + 10 * keyedRandom(seed, id, 'late-count')),
    lateStartDay: randomRange(seed, [id, 'late-start'], ...FL.lateStartDay),
    lateRate: randomRange(seed, [id, 'late-rate'], ...SPIKE.lateFlowersPerDay),
    lateLengthM: lateLength,
    openDays: randomRange(seed, [id, 'open'], ...SPIKE.openDays),
    fadeDays: randomRange(seed, [id, 'fade'], ...SPIKE.fadeDays),
    lateRank,
    spin: randomRange(seed, [id, 'spin'], 0, TAU),
  };
}

function makeStem(seed, sequence, ctx) {
  const { profile } = ctx;
  const ARCH = profile.architecture;
  const STEM = profile.stem;
  const SPIKE = profile.spike;
  const FL = profile.flowering;
  const id = `verbena:stem:${String(sequence).padStart(2, '0')}`;
    // The first stem is near the crown's centre; the others stand on a ring round it.
  const radialFraction = sequence === 0 ? 0.15 : 0.72 + 0.28 * keyedRandom(seed, id, 'ring');
  const azimuth = sequence * 2.399963 + randomRange(seed, [id, 'azimuth'], -0.5, 0.5);
  const reach = Math.min(1, radialFraction * randomRange(seed, [id, 'reach'], 0.9, 1.1));
  const unitRoot = vector(Math.cos(azimuth) * reach, 0, Math.sin(azimuth) * reach);
  const leanAzimuth = azimuth + randomRange(seed, [id, 'lean-azimuth'], -0.4, 0.4);
  const outward = vector(Math.cos(leanAzimuth), 0, Math.sin(leanAzimuth));
  const spreadOut = (sequence === 0 ? 0.15 : radialFraction) * randomRange(seed, [id, 'stem-spread'], ...ARCH.stemSpreadM);
  const share = sequence === 0 ? ARCH.firstStemHeightShare : ARCH.otherStemHeightShare;
  const height = ARCH.stemMaxHeightM * ctx.sizeFactor * randomRange(seed, [id, 'height'], ...share);
  const radius = randomRange(seed, [id, 'radius'], ...ARCH.baseRadiusM);
  const mainId = `${id}:axis:main`;
  const grown = axisFromGrowth({
    seed,
    id: mainId,
    origin: vector(0, 0, 0),
    direction: UP,
    length: height,
    radius,
    sectionCount: ARCH.mainAxisSections,
  });
  const last = grown.points.length - 1;
  const main = {
    id: mainId,
    shootId: id,
    kind: 'main',
    parentAxisId: null,
    parentU: null,
    // An S curve: upright at the crown and at the tip, leaning out between.
    points: grown.points.map((p, i) => add(p, scale(outward, spreadOut * smoothstep01(i / last)))),
    radii: grown.radii,
  };
  const axes = [main];
  const spikes = [];
  const terminalLength = randomRange(seed, [id, 'terminal-length'], ...SPIKE.terminalLengthM);
  const plantStart = ctx.plantStart;
  // The first stem opens first, so the plant's first flower is early whatever its stem count.
  const spread = sequence === 0 ? FL.firstStemStartSpreadDays : FL.spikeStartSpreadDays;
  const start = plantStart + (spread[1] - spread[0]) * triangular(seed, id, 'start') + spread[0];
  spikes.push(
    makeSpike(seed, profile, {
      id: `${mainId}:spike:0`,
      stemId: id,
      axisId: mainId,
      slot: 0,
      u0: 1 - terminalLength / height,
      lengthM: terminalLength,
      startDay: start,
      lateRank: 0,
    }),
  );
  const primaries = STEM.primaryU.length;
  const turn = randomRange(seed, [id, 'branch-turn'], 0, TAU);
  const branchLeaves = [];
  for (let slot = 0; slot < ARCH.maxSideSpikesPerStem; slot += 1) {
    const branchId = `${id}:axis:branch:${slot}`;
    const secondary = slot >= primaries;
    const [parentSlot, along] = secondary ? STEM.secondarySlots[slot - primaries] : [null, null];
    const parent = secondary ? axes[1 + parentSlot] : main;
    const u = secondary
      ? along + randomRange(seed, [branchId, 'u'], -0.05, 0.05)
      : STEM.primaryU[slot] + randomRange(seed, [branchId, 'u'], -0.02, 0.02);
    const origin = pointAlong(parent.points, u);
    // Primaries spiral round the stem; a secondary leaves its parent off to one side.
    const az = secondary
      ? parent.azimuth + (slot % 2 === 0 ? 1 : -1) * randomRange(seed, [branchId, 'azimuth'], 0.7, 1.4)
      : turn + slot * 2.399963 + randomRange(seed, [branchId, 'azimuth'], -0.3, 0.3);
    const phi0 = randomRange(seed, [branchId, 'phi'], ...STEM.sideBranchAngleDeg) * DEG;
    const total = secondary
      ? randomRange(seed, [branchId, 'length'], ...STEM.secondaryLengthM) * (height / 0.92)
      : height * (1 - u) * randomRange(seed, [branchId, 'length'], ...STEM.primaryReach);
    const spikeRange = secondary ? STEM.secondarySpikeM : STEM.primarySpikeM;
    const spikeLen = Math.min(total * 0.7, randomRange(seed, [branchId, 'spike'], ...spikeRange));
    // The branch leaves the stem at a sharp angle and turns straight up: hoary vervain spikes stand
    // upright, so it has finished turning before the spike starts. Outer branches keep a little more tilt.
    const outer = secondary ? 1 : 1 - slot / Math.max(1, primaries - 1);
    const phiEnd = (lerp(...STEM.spikeTiltDeg, outer) + randomRange(seed, [branchId, 'tilt'], -4, 4)) * DEG;
    const stalkShare = 1 - spikeLen / total;
    const points = [origin];
    const n = 6;
    let p = origin;
    for (let k = 0; k < n; k += 1) {
      const t = (k + 0.5) / n;
      const phi = lerp(phi0, phiEnd, smoothstep01(progress(t, stalkShare * 0.5, stalkShare)));
      const dir = vector(Math.sin(phi) * Math.cos(az), Math.cos(phi), Math.sin(phi) * Math.sin(az));
      p = add(p, scale(dir, total / n));
      points.push(p);
    }
    const rb = Math.max(0.0019, radius * (secondary ? 0.45 : 0.62));
    axes.push({
      id: branchId,
      shootId: id,
      kind: 'branch',
      slot,
      azimuth: az,
      parentAxisId: parent.id,
      parentU: u,
      points,
      radii: points.map((_, k) => rb * (1 - 0.4 * (k / n))),
    });
    spikes.push(
      makeSpike(seed, profile, {
        id: `${branchId}:spike:${slot + 1}`,
        stemId: id,
        axisId: branchId,
        slot: slot + 1,
        u0: 1 - spikeLen / total,
        lengthM: spikeLen,
        startDay: start + randomRange(seed, [branchId, 'delay'], ...FL.sideStartDelayDays) + (slot % primaries) * 0.6 + (secondary ? 2 : 0),
        lateRank: keyedRandom(seed, branchId, 'late-rank'),
      }),
    );
    // Small leaf pairs below the spike.
    for (const [pair, share] of (secondary ? profile.leaf.secondaryPairShares : profile.leaf.branchPairShares).entries()) {
      for (let side = 0; side < 2; side += 1) {
        branchLeaves.push({ leafId: `${branchId}:leaf:${pair}:${side}`, node: 4 + pair, side, axisId: branchId, branchSlot: slot, branchFraction: share * stalkShare, turn: az + Math.PI / 2 });
      }
    }
  }

  // Short leafy side shoots near the base: no spikes, they fill out the foot of the plant.
  for (const [index, share] of profile.leaf.shootU.entries()) {
    const shootId = `${id}:axis:shoot:${index}`;
    const origin = pointAlong(main.points, share + randomRange(seed, [shootId, 'u'], -0.02, 0.02));
    const az = turn + 1.2 + index * 2.399963 + randomRange(seed, [shootId, 'azimuth'], -0.3, 0.3);
    const total = randomRange(seed, [shootId, 'length'], ...profile.leaf.shootLengthM);
    const points = [origin];
    let p = origin;
    for (let k = 0; k < 3; k += 1) {
      const phi = lerp(68, 26, k / 2) * DEG;
      p = add(p, scale(vector(Math.sin(phi) * Math.cos(az), Math.cos(phi), Math.sin(phi) * Math.sin(az)), total / 3));
      points.push(p);
    }
    axes.push({ id: shootId, shootId: id, kind: 'shoot', slot: -1, parentAxisId: mainId, parentU: share, points, radii: points.map(() => 0.0018) });
    for (const [pair, at] of [0.4, 0.7, 0.97].entries()) {
      for (let side = 0; side < 2; side += 1) {
        branchLeaves.push({ leafId: `${shootId}:leaf:${pair}:${side}`, node: 3 + pair, side, axisId: shootId, branchFraction: at, turn: az + Math.PI / 2 + pair * (Math.PI / 2) });
      }
    }
  }

  // Leaves: opposite pairs, each pair a quarter turn from the one below.
  const leaves = [];
  const pairTurn = randomRange(seed, [id, 'pair-turn'], 0, Math.PI);
  const addLeaf = (leafId, fields, azimuth) => {
    leaves.push({
      id: leafId,
      ...fields,
      azimuth: azimuth + randomRange(seed, [leafId, 'azimuth'], -0.12, 0.12),
      sizeJitter: randomRange(seed, [leafId, 'size'], 0.9, 1.1),
      elevationJitter: randomRange(seed, [leafId, 'elevation'], -0.12, 0.12),
      roll: randomRange(seed, [leafId, 'roll'], -0.25, 0.25),
      dropOrder: keyedRandom(seed, leafId, 'drop-order'),
      dropJitter: randomRange(seed, [leafId, 'drop-jitter'], -5, 5),
      earlyShed: keyedRandom(seed, leafId, 'early-shed'),
      clingRoll: keyedRandom(seed, leafId, 'cling'),
      clingEnd: keyedRandom(seed, leafId, 'cling-end'),
    });
  };
  for (let node = 0; node < MAX_NODES; node += 1) {
    for (let side = 0; side < 2; side += 1) {
      addLeaf(`${id}:leaf:${node}:${side}`, { node, side, axisId: mainId }, pairTurn + node * (Math.PI / 2) + side * Math.PI);
    }
  }
  for (const { leafId, turn: across, ...fields } of branchLeaves) addLeaf(leafId, fields, across + fields.side * Math.PI);
  return { id, sequence, unitRoot, mainId, height, axes, spikes, leaves, outward, azimuth: leanAzimuth };
}

/** Build the finite all-ages plant once. */
export function createVerbenaModel({ seed = 'verbena-demo', maxYears, profile = STRICTA_PROFILE } = {}) {
  const horizon = maxYears ?? profile.architecture.modelHorizonYears;
  if (!['string', 'number'].includes(typeof seed)) throw new TypeError('seed must be a string or number');
  if (!Number.isInteger(horizon) || horizon < 1 || horizon > 50) {
    throw new RangeError('maxYears must be an integer from 1 to 50');
  }
  const ARCH = profile.architecture;
  const vigor = keyedRandom(seed, 'vigor');
  const sizeFactor = lerp(ARCH.sizeFactor[0], ARCH.sizeFactor[1], (keyedRandom(seed, 'size-a') + keyedRandom(seed, 'size-b')) / 2);
  const counts = countsByAge(seed, horizon, vigor, profile);
  const plantStart = randomRange(seed, ['plant-start'], ...profile.flowering.plantStartDay);
  const ctx = { profile, sizeFactor, plantStart };
  const shoots = Array.from({ length: ARCH.maximumPrimaryShoots }, (_, sequence) => makeStem(seed, sequence, ctx));
  return deepFreeze({
    schemaVersion: 1,
    kind: MODEL_KIND,
    species: profile.species,
    cultivar: profile.cultivar,
    seed: String(seed),
    maxYears: horizon,
    metresPerUnit: profile.metresPerUnit,
    vigor,
    sizeFactor,
    plantStart,
    counts,
    shoots,
    profile,
  });
}

function plantMode(phenology, ageYears) {
  const d = phenology.dayOfYear;
  if (d < phenology.calendar.stemBreakEnd) {
    return ageYears > 0 && phenology.standingDryVisibility > 0.01 ? 'previous-dry' : 'dormant';
  }
  if (d >= phenology.calendar.dryFull) return 'current-dry';
  return 'current';
}

function overwinterWeathering(phenology) {
  const { dayOfYear: d, calendar } = phenology;
  const elapsed = d >= calendar.dryFull ? d - calendar.dryFull : d + 365 - calendar.dryFull;
  return clamp01(elapsed / 120);
}

function transformMain(axis, root, stemScale, fan) {
  const height = axis.points.at(-1).y || 1;
  const points = axis.points.map((p) => {
    let q = vector(p.x, p.y, p.z);
    if (fan) q = add(q, scale(fan.outward, fan.slope * (p.y * p.y) / height));
    return add(root, scale(q, stemScale));
  });
  return { ...axis, root, points };
}

function transformBranch(axis, parent, branchScale) {
  const root = pointAlong(parent.points, axis.parentU);
  const source = axis.points[0];
  const points = axis.points.map((p) => add(root, scale(subtract(p, source), branchScale)));
  return { ...axis, root, points };
}

function leafFrame(azimuth, elevation) {
  const outward = vector(Math.cos(azimuth), 0, Math.sin(azimuth));
  const direction = normalize(add(scale(outward, Math.cos(elevation)), scale(UP, Math.sin(elevation))));
  const sideways = vector(-outward.z, 0, outward.x);
  const normal = normalize(cross(sideways, direction));
  return { outward, direction, normal };
}

const nodesForAge = (LEAF, age) => Math.round(sampleAnchors(LEAF.pairsByAge, ageIndex(age)));
const reachForAge = (LEAF, age) => sampleAnchors(LEAF.reachShareByAge, ageIndex(age));

/** Leaf geometry facts for one node at one cohort age. */
function leafShape(profile, leaf, age) {
  const LEAF = profile.leaf;
  const nodes = nodesForAge(LEAF, age);
  const t = (leaf.node + 0.5) / nodes;
  const fraction = LEAF.lowestShare + (reachForAge(LEAF, age) - LEAF.lowestShare) * Math.pow(t, 0.9);
  let length;
  let widthRatio;
  if (leaf.branchFraction !== undefined) {
    const elevation = LEAF.branchElevation + leaf.elevationJitter;
    return { nodes, t, fraction: leaf.branchFraction, lengthM: LEAF.branchLengthM * leaf.sizeJitter, widthRatio: LEAF.upperWidthToLength, elevation };
  }
  if (age === 0) {
    length = lerp(LEAF.plugLengthM[0], LEAF.plugLengthM[1], Math.pow(t, 0.85));
    widthRatio = LEAF.plugWidthToLength;
  } else {
    length = lerp(LEAF.lowerLengthM, LEAF.upperLengthM, Math.pow(t, 0.85));
    widthRatio = lerp(LEAF.lowerWidthToLength, LEAF.upperWidthToLength, t);
  }
  const angles = age === 0 ? LEAF.plugElevation : LEAF.elevation;
  const elevation = lerp(angles[0], angles[1], Math.pow(t, 0.8)) + leaf.elevationJitter;
  return { nodes, t, fraction, lengthM: length * leaf.sizeJitter, widthRatio, elevation };
}

/** Day a leaf appears this year: two pairs at emergence, the rest evenly up the stem. */
function leafAppearDay(calendar, node, nodes) {
  if (node < 3) return calendar.emergenceStart;
  const lastEarly = nodes <= 9 ? 7 : nodes - 1;
  const step = (170 - calendar.emergenceStart) / Math.max(1, lastEarly - 2);
  return calendar.emergenceStart + (node - 2) * step;
}

/** The day a non-clinging leaf falls; the lowest pairs shed early in drought. */
function leafDropDay(profile, leaf, calendar) {
  const LEAF = profile.leaf;
  if (leaf.node < LEAF.earlyShedPairs) {
    return calendar.lowerLeafShedStart + 40 * leaf.earlyShed;
  }
  const order = 0.5 * clamp01(leaf.node / MAX_NODES) + 0.5 * leaf.dropOrder;
  return calendar.leafFallStart + order * (calendar.leafFallEnd - calendar.leafFallStart) + leaf.dropJitter;
}

const clings = (profile, leaf) => leaf.node >= profile.leaf.earlyShedPairs + 1 && leaf.clingRoll < profile.leaf.clingingShare;

function evaluateStandingLeaf(profile, leaf, ctx) {
  const { axisMap, phenology, cohortAge, stemGrowth, day, seed, cling, dead, previousYear } = ctx;
  const { calendar } = phenology;
  const axis = axisMap.get(leaf.axisId);
  if (!axis) return null;
  const shape = leafShape(profile, leaf, cohortAge);
  if (leaf.node >= shape.nodes) return null;
  let expansion = 1;
  if (!dead && !previousYear) {
    const appear = leafAppearDay(calendar, leaf.node, shape.nodes);
    expansion = smoothstep01(progress(day, appear, appear + LEAF_GROW_DAYS));
    // The first three pairs are there at emergence, at the size of the plug's tuft.
    if (leaf.node < 3) expansion = lerp(0.55, 1, expansion);
    else if (expansion <= 0.01) return null;
  }
  // While the shoot is still growing, the pairs open so far are spread up its whole length (no bare
  // whip above a flat tuft) and held up; they settle flat as the stem finishes.
  let { fraction, elevation } = shape;
  let youngSize = 1;
  if (!dead && !previousYear) {
    const grown = smoothstep01(progress(day, calendar.emergenceStart, 185));
    elevation = lerp(PLUG_LIFT, shape.elevation, grown);
    const step = leafAppearDay(calendar, 3, shape.nodes) - calendar.emergenceStart;
    const open = 2 + Math.max(0, day - calendar.emergenceStart) / Math.max(1e-6, step);
    youngSize = lerp(0.55, 1, grown);
    if (leaf.branchFraction === undefined) {
      const highest = leafShape(profile, { ...leaf, node: Math.min(shape.nodes - 1, Math.max(2, open)) }, cohortAge).fraction;
      const top = leafShape(profile, { ...leaf, node: shape.nodes - 1 }, cohortAge).fraction;
      fraction = Math.min(0.97, (fraction * lerp(0.97, top, grown)) / highest);
    }
  }
  const position = pointAlong(axis.points, fraction);
  const frame = leafFrame(leaf.azimuth, elevation);
  const dropDay = leafDropDay(profile, leaf, calendar);
  const yellow = cling || previousYear ? progress(day, calendar.autumnStart, calendar.leafFallStart + 10) : progress(day, dropDay - 25, dropDay);
  const deadAmount = previousYear ? 1 : dead ? progress(day, calendar.leafFallStart + 5, calendar.leafFallEnd) : 0;
  // A drying leaf curls and hangs.
  const curl = Math.max(smoothstep01(yellow) * 0.35, deadAmount * 0.9);
  const hanging = normalize(add(scale(frame.outward, 0.5), vector(0, -0.8, 0)));
  const length = shape.lengthM * (leaf.node < 3 && !dead && !previousYear ? expansion : lerp(0.15, 1, expansion)) * (1 - 0.22 * deadAmount) * youngSize;
  const widthScale = 1 - 0.4 * deadAmount;
  return {
    id: leaf.id,
    visible: true,
    kind: 'stem',
    litter: false,
    position,
    direction: normalize(add(scale(frame.direction, 1 - curl), scale(hanging, curl))),
    normal: normalize(add(scale(frame.normal, 1 - curl), scale(frame.outward, curl))),
    roll: leaf.roll,
    fraction,
    lengthM: length,
    widthM: length * shape.widthRatio * LEAF_CARD_ASPECT * widthScale,
    newGrowth: cohortAge === 0 ? clamp01(1 - progress(day, calendar.emergenceStart, 250) * 0.9) : 1 - expansion,
    young: cohortAge === 0,
    senescence: yellow,
    dead: deadAmount,
    seed,
  };
}

/** A fallen leaf lying nearly flat within the plant's spread. Never tidied. */
function evaluateLitterLeaf(profile, leaf, ctx) {
  if (profile.leaf.leafLitterDecomposition === 'fast') return null;
  const { litterAge, seed, previous, crownRadius } = ctx;
  const shape = leafShape(profile, leaf, litterAge);
  if (leaf.node >= shape.nodes) return null;
  const around = keyedRandom(seed, leaf.id, 'litter-around') * TAU;
  const reach = crownRadius + 0.25;
  const radius = Math.max(0.02, reach - 0.03) * Math.sqrt(keyedRandom(seed, leaf.id, 'litter-radius'));
  const azimuth = keyedRandom(seed, leaf.id, 'litter-azimuth') * TAU;
  const lengthM = shape.lengthM * profile.leaf.litterScale * 0.85;
  const { direction, normal } = leafFrame(azimuth, 0.03);
  return {
    id: previous ? `${leaf.id}:previous` : leaf.id,
    visible: true,
    kind: 'stem',
    litter: true,
    position: vector(Math.cos(around) * radius, 0.0015 + 0.005 * keyedRandom(seed, leaf.id, 'litter-height'), Math.sin(around) * radius),
    direction,
    normal,
    roll: leaf.roll,
    fraction: 0,
    lengthM,
    widthM: lengthM * shape.widthRatio * LEAF_CARD_ASPECT * 0.9,
    newGrowth: 0,
    young: false,
    senescence: 1,
    dead: previous ? 1 : ctx.dead,
    seed,
  };
}

/** The dormant plug on 1 January: a low tuft of three pairs. */
function evaluatePlugTuft(profile, seed) {
  const LEAF = profile.leaf;
  const leaves = [];
  for (let i = 0; i < PLUG_TUFT_LEAVES; i += 1) {
    const id = `verbena:plug:leaf:${i}`;
    const azimuth = Math.floor(i / 2) * (Math.PI / 2) + (i % 2) * Math.PI + randomRange(seed, [id, 'azimuth'], -0.15, 0.15);
    const { direction, normal, outward } = leafFrame(azimuth, 0.75);
    const lengthM = 0.03 * randomRange(seed, [id, 'size'], 0.9, 1.1);
    leaves.push({
      id,
      visible: true,
      kind: 'basal',
      litter: false,
      position: vector(outward.x * 0.006, 0.012, outward.z * 0.006),
      direction,
      normal,
      roll: randomRange(seed, [id, 'roll'], -0.2, 0.2),
      fraction: 0,
      lengthM,
      widthM: lengthM * LEAF.plugWidthToLength * LEAF_CARD_ASPECT,
      newGrowth: 0.8,
      young: true,
      senescence: 0,
      dead: 0,
      seed,
    });
  }
  return leaves;
}

/** Flower stage on one day. Flower i of a spike opens at start + i / rate. */
function spikeFlowerState(spike, profile, i, day, ctx) {
  const { dryMode, weathering, seed, startDay, rate } = ctx;
  const SPIKE = profile.spike;
  if (dryMode) {
    const retained = keyedRandom(seed, spike.id, i, 'retain') > 0.3 * weathering;
    return retained ? { stage: 'capsule', openProgress: 1, rayVisibility: 0, fade: 1, maturity: 1, weathering, plum: false } : null;
  }
  const t = startDay + i / rate + randomRange(seed, [spike.id, i, 'jitter'], -0.3, 0.3);
  // Cool late-season flowers stay open longer (assumption: no source for flower life).
  const closes = t + spike.openDays * (ctx.isLate ? 1.25 : 1);
  const spent = closes + spike.fadeDays;
  if (day < t - SPIKE.leadDays) return { stage: 'hidden' };
  if (day < t) {
    return { stage: 'bud', openProgress: 0, rayVisibility: 0, fade: 0, maturity: 0, weathering: 0, plum: day >= t - SPIKE.plumBudDays, t };
  }
  if (day < closes) {
    const unfold = progress(day, t, t + UNFOLD_DAYS);
    return { stage: unfold < 1 ? 'opening' : 'open', openProgress: unfold, rayVisibility: unfold, fade: 0, maturity: 0, weathering: 0, plum: false, t };
  }
  if (day < spent) {
    const fade = progress(day, closes, spent);
    return { stage: 'faded', openProgress: 1, rayVisibility: lerp(0.8, 0.35, smoothstep01(fade)), fade, maturity: 0, weathering: 0, plum: false, t };
  }
  return { stage: 'capsule', openProgress: 1, rayVisibility: 0, fade: 1, maturity: progress(day, spent, spent + CAPSULE_RIPEN_DAYS), weathering: 0, plum: false, t };
}

function perpendicularFrame(tangent) {
  const ref = Math.abs(tangent.x) < 0.9 ? vector(1, 0, 0) : vector(0, 0, 1);
  const e1 = normalize(cross(tangent, ref));
  const e2 = normalize(cross(tangent, e1));
  return { e1, e2 };
}

/** Flowers (and the tip cluster) of one spike on its axis, at one day. */
function evaluateSpike(spike, axis, profile, ctx) {
  const { day, dryMode, weathering, seed, shiftDays, ballVisible, lateralGrowth, isLate, flowerFactor } = ctx;
  const SPIKE = profile.spike;
  const FL = profile.flower;
  const flowers = [];
  const counts = { hidden: 0, bud: 0, open: 0, faded: 0, capsule: 0, ball: 0 };
  const n = isLate ? spike.lateCount : Math.max(8, Math.round(spike.flowerCount * flowerFactor));
  const startDay = isLate ? spike.lateStartDay : spike.startDay;
  const rate = isLate ? spike.lateRate : spike.rate;
  const shifted = day - shiftDays;
  const uTop = 0.985;
  let firstHidden = null;
  for (let i = 0; i < n; i += 1) {
    const state = spikeFlowerState(spike, profile, i, shifted, { dryMode, weathering, seed, startDay, rate, isLate });
    if (!state) continue;
    const tight = state.stage === 'hidden';
    if (tight) {
      counts.hidden += 1;
      // The unopened top of the spike is a tight cap of small gray-green buds, drawn from
      // the day the spike shows buds; they are not counted as buds or flowers.
      // One of every three is drawn: the thicker body carries the cap and the budget holds.
      if (!ballVisible || dryMode || i % 3 !== 0) continue;
      firstHidden ??= i;
    }
    // A tight spiral (the golden angle), so the calyces overlap like scales on a fat spike.
    const s = n > 1 ? i / (n - 1) : 1;
    const u = spike.u0 + (uTop - spike.u0) * s;
    const tangent = tangentAlong(axis.points, u);
    const { e1, e2 } = perpendicularFrame(tangent);
    const phi = i * 2.399963 + spike.spin + randomRange(seed, [spike.id, i, 'phi'], -0.1, 0.1);
    const radial = add(scale(e1, Math.cos(phi)), scale(e2, Math.sin(phi)));
    const theta = (lerp(SPIKE.flowerAngleDeg[0], SPIKE.flowerAngleDeg[1], Math.pow(s, 1.1)) + randomRange(seed, [spike.id, i, 'theta'], -5, 5)) * DEG;
    // Open flowers face outward; buds, spent calyces and the cap lie close along the spike.
    const tilt = tight ? 0.35 : { bud: 0.35, opening: 0.8, open: 1, faded: 0.55, capsule: 0.22 }[state.stage] ?? 1;
    const thetaUsed = theta * tilt;
    const direction = normalize(add(scale(radial, Math.sin(thetaUsed)), scale(tangent, Math.cos(thetaUsed))));
    const position = add(pointAlong(axis.points, u), scale(radial, SPIKE.radiusM * (tight ? 0.9 : state.stage === 'open' || state.stage === 'opening' ? 0.8 : 1)));
    let sizeScale = randomRange(seed, [spike.id, i, 'size'], ...FL.sizeScale);
    if (tight) {
      // Largest just above the unfolding buds, smallest at the very tip.
      const along = (i - firstHidden) / Math.max(1, n - firstHidden);
      sizeScale *= lerp(1.0, 0.4, clamp01(along) ** 1.5);
    } else {
      counts[state.stage === 'opening' ? 'open' : state.stage] += 1;
    }
    flowers.push({
      id: `${spike.id}:flower:${String(i).padStart(3, '0')}`,
      headId: spike.id,
      axisId: spike.axisId,
      index: i,
      ball: false,
      visible: true,
      position,
      direction,
      tangent,
      sizeScale,
      spin: 0,
      ...state,
      ...(tight ? { stage: 'bud', openProgress: 0, rayVisibility: 0, fade: 0, maturity: 0, weathering: 0, plum: false, hiddenBud: true } : {}),
    });
  }
  // The tip: up to five gray-green fuzzy buds standing in for the flowers still hidden.
  if (ballVisible && !dryMode && counts.hidden > 0) {
    const tip = axis.points.at(-1);
    const tangent = tangentAlong(axis.points, 1);
    const { e1, e2 } = perpendicularFrame(tangent);
    const ballBuds = Math.min(SPIKE.ballBudsMax, counts.hidden);
    const big = lerp(0.6, 1.05, clamp01(counts.hidden / Math.max(1, n * 0.4)));
    for (let k = 0; k < ballBuds; k += 1) {
      const a = k * 2.399963 + spike.spin;
      const radial = add(scale(e1, Math.cos(a)), scale(e2, Math.sin(a)));
      const lean = k === 0 ? 0 : 0.45;
      const direction = normalize(add(scale(tangent, Math.cos(lean)), scale(radial, Math.sin(lean))));
      flowers.push({
        id: `${spike.id}:ball:${k}`,
        headId: spike.id,
        axisId: spike.axisId,
        index: -1 - k,
        ball: true,
        visible: true,
        position: add(add(tip, scale(tangent, -0.012 + 0.003 * k)), scale(radial, k === 0 ? 0 : 0.0025)),
        direction,
        tangent,
        sizeScale: big * lateralGrowth,
        spin: 0,
        stage: 'bud',
        openProgress: 0,
        rayVisibility: 0,
        fade: 0,
        maturity: 0,
        weathering: 0,
        plum: false,
      });
    }
    counts.ball = ballBuds;
  }
  return { flowers, counts, flowerCount: n };
}

function meanProjectedWidth(points) {
  if (points.length === 0) return 0;
  let total = 0;
  const views = 12;
  for (let k = 0; k < views; k += 1) {
    const a = (k / views) * Math.PI;
    const c = Math.cos(a);
    const sn = Math.sin(a);
    let lo = Infinity;
    let hi = -Infinity;
    for (const p of points) {
      const t = p.x * c + p.z * sn;
      lo = Math.min(lo, t - (p.r ?? 0));
      hi = Math.max(hi, t + (p.r ?? 0));
    }
    total += hi - lo;
  }
  return total / views;
}

function dimensionsFor(axes, leaves, flowers) {
  let heightM = 0;
  let radiusM = 0;
  const body = [];
  for (const axis of axes) {
    for (const p of axis.points) {
      heightM = Math.max(heightM, p.y);
      radiusM = Math.max(radiusM, Math.hypot(p.x, p.z));
      body.push({ x: p.x, z: p.z });
    }
  }
  for (const leaf of leaves) {
    const tip = add(leaf.position, scale(leaf.direction, leaf.lengthM));
    heightM = Math.max(heightM, tip.y);
    radiusM = Math.max(radiusM, Math.hypot(tip.x, tip.z));
    body.push({ x: tip.x, z: tip.z });
  }
  let lowest = Infinity;
  let highest = 0;
  for (const f of flowers) {
    const tip = add(f.position, scale(f.direction, 0.004));
    heightM = Math.max(heightM, tip.y);
    radiusM = Math.max(radiusM, Math.hypot(tip.x, tip.z));
    body.push({ x: tip.x, z: tip.z });
    lowest = Math.min(lowest, f.position.y);
    highest = Math.max(highest, f.position.y);
  }
  return {
    heightM,
    radiusM,
    spreadM: meanProjectedWidth(body),
    maxSpreadM: radiusM * 2,
    headZoneFraction: flowers.length ? (highest - lowest) / Math.max(heightM, 1e-6) : null,
  };
}

function leanStats(axes) {
  const mains = axes.filter((a) => a.kind === 'main');
  if (mains.length === 0) return { degrees: 0, tipDegrees: 0, maxTipDegrees: 0 };
  const deg = (x, y, z) => (Math.atan2(Math.hypot(x, z), y) * 180) / Math.PI;
  const chords = mains.map((a) => {
    const t = a.points.at(-1);
    return deg(t.x - a.root.x, t.y - a.root.y, t.z - a.root.z);
  });
  const tips = mains.map((a) => {
    const p = a.points.at(-1);
    const q = a.points.at(-2);
    return deg(p.x - q.x, p.y - q.y, p.z - q.z);
  });
  const mean = (v) => v.reduce((x, y) => x + y, 0) / v.length;
  return { degrees: mean(chords), tipDegrees: mean(tips), maxTipDegrees: Math.max(...tips) };
}

/** Evaluate the immutable plant at one age and calendar day. */
export function evaluateVerbenaModel(
  model,
  { ageYears = 3, dayOfYear = 193, events = [], seasonProfile = 'typical', offsetDays = 0 } = {},
) {
  if (!model || model.kind !== MODEL_KIND) {
    throw new TypeError('Expected a model returned by createVerbenaModel');
  }
  if (!Number.isInteger(ageYears) || ageYears < 0 || ageYears > model.maxYears) {
    throw new RangeError(`ageYears must be an integer between 0 and ${model.maxYears}`);
  }
  if (!Array.isArray(events)) throw new TypeError('events must be an array');
  if (events.length > 0) {
    throw new RangeError('Hoary vervain exposes no care events; the winter stand and the spring cut are part of its calendar.');
  }
  const profile = model.profile;
  const ARCH = profile.architecture;
  const LEAF = profile.leaf;
  const seed = model.seed;
  const phenology = getVerbenaPhenology(dayOfYear, { profile, seasonProfile, offsetDays });
  const { calendar } = phenology;
  const day = phenology.dayOfYear;
  const mode = plantMode(phenology, ageYears);
  const cohortAge = mode === 'previous-dry' ? Math.max(0, ageYears - 1) : ageYears;
  const dryMode = mode === 'previous-dry' || mode === 'current-dry';
  const weathering = dryMode ? overwinterWeathering(phenology) : 0;
  const ageScale = sampleAnchors(ARCH.stemHeightScaleAnchors, ageIndex(cohortAge));
  const crownAt = (a) => sampleAnchors(ARCH.crownRadiusAnchorsM, ageIndex(a));
  const crown = crownAt(cohortAge);
  const emergence = mode === 'current' ? smoothstep01(progress(day, calendar.emergenceStart, calendar.emergenceStart + 20)) : 1;
  const stemGrowth = dryMode
    ? 1
    : mode === 'current'
      ? ageYears === 0
        ? Math.pow(phenology.plugGrowthProgress, 0.55)
        : smoothstep01(phenology.stemGrowthProgress)
      : 0;
  const primaryGrowth = dryMode ? 1 : Math.max(stemGrowth, 0.1 * emergence);
  const lateralGrowth = dryMode ? 1 : smoothstep01(progress(stemGrowth, 0.55, 1));
  const stemCount = model.counts.stems[cohortAge] ?? 0;
  const active = mode === 'dormant' ? [] : model.shoots.filter((s) => s.sequence < stemCount);
  const sideSlots = model.counts.sideSlots[cohortAge] ?? [];
  const hasSpikes = cohortAge >= 1;

  // Which side spikes are the late-tail ones this cohort.
  const sideCandidates = hasSpikes
    ? active.flatMap((s) => s.spikes.filter((k) => k.slot > 0 && k.slot <= (sideSlots[s.sequence] ?? 0)))
    : [];
  const lateSet = new Set(
    [...sideCandidates].sort((a, b) => b.lateRank - a.lateRank).slice(0, model.counts.late[cohortAge] ?? 0).map((k) => k.id),
  );

  const axes = [];
  const axisMap = new Map();
  for (const shoot of active) {
    if (mode === 'previous-dry' && keyedRandom(seed, shoot.id, 'stem-break-order') >= phenology.standingDryVisibility) continue;
    const root = scale(shoot.unitRoot, crown);
    const fan =
      dryMode
        ? {
            outward: shoot.outward,
            slope: Math.tan(randomRange(seed, [shoot.id, 'fan'], ...ARCH.dryFanDegrees) * DEG) * clamp01(0.4 + weathering * 1.2),
          }
        : null;
    const main = transformMain(shoot.axes[0], root, ageScale * primaryGrowth, fan);
    Object.assign(main, {
      visible: true,
      cohort: dryMode ? 'dry' : 'current',
      weathering,
      radiusScale: lerp(0.6, 1, ageScale) * lerp(0.6, 1, primaryGrowth),
    });
    axes.push(main);
    axisMap.set(main.id, main);
    for (const low of shoot.axes) {
      if (low.kind !== 'shoot' || !hasSpikes || primaryGrowth <= 0.2) continue;
      const side = transformBranch(low, main, ageScale * primaryGrowth);
      Object.assign(side, { visible: true, cohort: dryMode ? 'dry' : 'current', weathering, radiusScale: lerp(0.7, 1, ageScale) });
      axes.push(side);
      axisMap.set(side.id, side);
    }
    for (const branch of shoot.axes.slice(1)) {
      if (branch.kind !== 'branch') continue;
      if (!hasSpikes || branch.slot >= (sideSlots[shoot.sequence] ?? 0)) continue;
      if (lateralGrowth <= 0.002) continue;
      const parent = axisMap.get(branch.parentAxisId);
      if (!parent) continue;
      const spikeId = shoot.spikes[branch.slot + 1].id;
      const factor = lateSet.has(spikeId) ? profile.stem.lateBranchShare ** 0.5 : 1;
      const lateral = transformBranch(branch, parent, ageScale * lateralGrowth * factor);
      Object.assign(lateral, {
        visible: true,
        cohort: dryMode ? 'dry' : 'current',
        weathering,
        radiusScale: lerp(0.7, 1, ageScale),
      });
      axes.push(lateral);
      axisMap.set(lateral.id, lateral);
    }
  }

  // Leaves: this year's standing and fallen; last year's clinging and litter; the dormant plug.
  const leaves = [];
  const previousAge = ageYears - 1;
  const previousCount = previousAge >= 0 ? (model.counts.stems[previousAge] ?? 0) : 0;
  const crownRadius = crownAt(cohortAge);
  for (const shoot of model.shoots) {
    for (const leaf of shoot.leaves) {
      // A branch leaf exists only in a year its branch does.
      const onBranch = (age) => leaf.branchSlot === undefined || leaf.branchSlot < (model.counts.sideSlots[age]?.[shoot.sequence] ?? 0);
      const cling = clings(profile, leaf);
      // This year's leaves.
      if (mode !== 'previous-dry' && mode !== 'dormant' && shoot.sequence < (model.counts.stems[ageYears] ?? 0) && onBranch(ageYears)) {
        const dropDay = cling ? Infinity : leafDropDay(profile, leaf, calendar);
        if (day < dropDay) {
          const standing = evaluateStandingLeaf(profile, leaf, {
            axisMap,
            phenology,
            cohortAge: ageYears,
            stemGrowth,
            day,
            seed,
            cling,
            dead: mode === 'current-dry',
            previousYear: false,
          });
          if (standing) leaves.push(standing);
        } else if (mode !== 'previous-dry') {
          const fallen = evaluateLitterLeaf(profile, leaf, {
            litterAge: ageYears,
            seed,
            previous: false,
            crownRadius: crownAt(ageYears),
            dead: progress(day, dropDay, dropDay + 30),
          });
          if (fallen) leaves.push(fallen);
        }
      }
      // Last year's leaves, before the stems are cut and the litter goes.
      if (previousAge >= 0 && shoot.sequence < previousCount && leaf.node < nodesForAge(LEAF, previousAge) && onBranch(previousAge)) {
        if (mode === 'previous-dry' || day < calendar.litterGoneEnd) {
          const goneBy = calendar.emergenceStart + (calendar.litterGoneEnd - calendar.emergenceStart) * keyedRandom(seed, leaf.id, 'litter-gone');
          const litterShown = mode === 'previous-dry' || day < goneBy;
          const clingEndDay = lerp(calendar.clingFallStart, calendar.clingFallEnd, leaf.clingEnd);
          const stillClinging = cling && mode === 'previous-dry' && day < clingEndDay;
          if (stillClinging) {
            const standing = evaluateStandingLeaf(profile, leaf, {
              axisMap,
              phenology,
              cohortAge: previousAge,
              stemGrowth: 1,
              day,
              seed,
              cling: true,
              dead: true,
              previousYear: true,
            });
            if (standing) leaves.push(standing);
            else if (litterShown) {
              const fallen = evaluateLitterLeaf(profile, leaf, { litterAge: previousAge, seed, previous: true, crownRadius: crownAt(previousAge), dead: 1 });
              if (fallen) leaves.push(fallen);
            }
          } else if (litterShown) {
            const fallen = evaluateLitterLeaf(profile, leaf, { litterAge: previousAge, seed, previous: true, crownRadius: crownAt(previousAge), dead: 1 });
            if (fallen) leaves.push(fallen);
          }
        }
      }
    }
  }
  if (ageYears === 0 && day < calendar.emergenceStart) leaves.push(...evaluatePlugTuft(profile, seed));

  // Spikes and their flowers.
  const heads = [];
  const flowers = [];
  const ballVisible = !dryMode && day >= calendar.budStart;
  const counts = { hidden: 0, bud: 0, open: 0, faded: 0, capsule: 0, ball: 0 };
  const flowerFactor = lerp(0.78, 1, clamp01(ageScale));
  for (const shoot of active) {
    for (const spike of shoot.spikes) {
      if (!hasSpikes) continue;
      if (spike.slot > 0 && spike.slot > (sideSlots[shoot.sequence] ?? 0)) continue;
      const axis = axisMap.get(spike.axisId);
      if (!axis) continue;
      // The renderer draws the part of the axis that carries the spike as a fat fuzzy body.
      const evaluated = evaluateSpike(spike, axis, profile, {
        day,
        dryMode,
        weathering,
        seed,
        shiftDays: phenology.shiftDays,
        ballVisible,
        isLate: lateSet.has(spike.id),
        flowerFactor,
        lateralGrowth: spike.lateral ? lateralGrowth : Math.max(0.4, smoothstep01(progress(day, calendar.budStart, calendar.budStart + 25))),
      });
      const c = evaluated.counts;
      // Share of the spike below the highest open or spent flower: the body above it is still in bud.
      let top = -1;
      for (const f of evaluated.flowers) if (!f.ball && f.stage !== 'bud' && f.index > top) top = f.index;
      axis.openTo = (top + 1) / Math.max(1, evaluated.flowerCount);
      if (evaluated.flowers.length === 0 && !(ballVisible && c.hidden > 0)) continue;
      // Only a spike that exists gets a body: not the bare shoot tips of spring.
      axis.spikeFrom = spike.u0;
      // How ripe the seed is along the spike, bottom to top, in the body's sections: the
      // renderer browns it from the bottom up. The tip stays budlike only while buds remain.
      const ripe = SPIKE_CUTS.slice(1).map(() => ({ sum: 0, n: 0 }));
      for (const f of evaluated.flowers) {
        if (f.ball) continue;
        const at = f.index / Math.max(1, evaluated.flowerCount - 1);
        const section = ripe[Math.max(0, SPIKE_CUTS.findIndex((cut) => at < cut) - 1)] ?? ripe.at(-1);
        section.sum += f.stage === 'capsule' ? f.maturity : 0;
        section.n += 1;
      }
      axis.ripeness = ripe.map((r) => (r.n ? r.sum / r.n : 0));
      axis.budding = c.bud + c.hidden + c.open > 0;
      for (const key of Object.keys(counts)) counts[key] += c[key] ?? 0;
      const tip = axis.points.at(-1);
      const direction = tangentAlong(axis.points, 1);
      let stage;
      if (dryMode) stage = 'winter';
      else if (c.open > 0) stage = 'open';
      else if (c.bud + c.hidden > 0 && c.capsule + c.faded === 0 && c.open === 0) stage = 'bud';
      else if (c.bud + c.hidden > 0) stage = 'between';
      else if (c.faded > 0) stage = 'faded';
      else stage = 'seed';
      heads.push({
        id: spike.id,
        axisId: spike.axisId,
        stemId: spike.stemId,
        lateral: spike.lateral,
        late: lateSet.has(spike.id),
        visible: true,
        position: tip,
        direction,
        stage,
        flowerCount: evaluated.flowerCount,
        openFlowers: c.open,
        unopenedBuds: c.bud + c.hidden,
        capsules: c.capsule,
        spin: spike.spin,
      });
      flowers.push(...evaluated.flowers);
    }
  }

  const visibleStems = axes.filter((a) => a.kind === 'main').length;
  const budFlowers = counts.bud + counts.hidden;
  const openFlowers = flowers.filter((f) => f.stage === 'open' || f.stage === 'opening').length;
  const stats = {
    visibleShoots: visibleStems,
    visibleStems,
    visibleAxes: axes.length,
    visibleLeaves: leaves.length,
    visibleLitterLeaves: leaves.filter((l) => l.litter).length,
    visibleHeads: heads.length,
    visibleFlowers: openFlowers,
    visibleFlowerBuds: budFlowers,
    visibleBuds: budFlowers,
    visibleBallBuds: flowers.filter((f) => f.ball).length,
    visibleFadedFlowers: flowers.filter((f) => f.stage === 'faded').length,
    visibleCapsules: flowers.filter((f) => f.stage === 'capsule').length,
    visibleFadedHeads: heads.filter((h) => h.stage === 'faded').length,
    visibleSeedHeads: heads.filter((h) => h.stage === 'seed' || h.stage === 'winter').length,
    flowersOnCurrentSeasonStems: true,
  };

  return {
    species: model.species,
    cultivar: model.cultivar,
    seed: model.seed,
    ageYears,
    dayOfYear: day,
    mode,
    lean: leanStats(axes),
    crown: { radiusM: crownAt(ageYears), shootSites: active.length },
    dimensions: dimensionsFor(axes, leaves, flowers),
    phenology,
    careHints: getVerbenaCareHints(day, { profile, seasonProfile, offsetDays }),
    provenance: {
      observedDisplay: profile.flowering.observedDisplay,
      sources: STRICTA_SOURCES,
      rendererAssumptions: STRICTA_RENDER_ASSUMPTIONS,
    },
    shoots: active.map((s) => ({ id: s.id, sequence: s.sequence })),
    axes,
    leaves,
    heads,
    flowers,
    stats,
    appliedEvents: [],
  };
}
