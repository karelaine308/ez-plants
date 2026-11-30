import { growWoodyAxis } from '../../woody-axis.js';
import { keyedRandom, keyedRange as randomRange } from '../../keyed-random.js';
import {
  add,
  axisRng,
  clamp01,
  deepFreeze,
  lerp,
  normalize,
  orientationFor,
  progress,
  sampleAnchors,
  scale,
  smoothstep01,
  subtract,
  tangentAt,
  vector,
} from '../../model-math.js';
import { getFistulosaCareHints, getFistulosaPhenology } from './phenology.js';
import {
  FISTULOSA_PROFILE,
  FISTULOSA_RENDER_ASSUMPTIONS,
  FISTULOSA_SOURCES,
} from './fistulosa.js';

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const UP = vector(0, 1, 0);
const DEG = Math.PI / 180;
const MODEL_KIND = 'monarda-fistulosa-growth-model';
const ARCH = FISTULOSA_PROFILE.architecture;
const STEM = FISTULOSA_PROFILE.stem;
const LEAF = FISTULOSA_PROFILE.leaf;
const HEAD = FISTULOSA_PROFILE.head;
const MATURE_AGE = 5;
/** Leaf pairs on a full stem, and the share of the stem each node sits at. */
const FULL_PAIRS = 15;
/** Where on the stem the first, second and third side branch leave (upper half). */
const SLOT_U = [0.82, 0.68, 0.54];
/** The card is a little wider than the blade, as the leaf plate leaves room for the teeth. */
const LEAF_CARD_ASPECT = 1.15;
/** Days a head's open date moves with the age of the plant (assumed). */
const BLOOM_SHIFT_ANCHORS = [[0, 2], [1, 2], [2, 1], [3, 0], [50, 0]];
const BLOOM_SPREAD_ANCHORS = [[0, 2], [1, 2], [2, 2.2], [3, 2.2], [50, 2.2]];
/** Mean day a terminal head opens; side heads open 9 to 13 days later, so the owner peak (195) is where terminal and side heads overlap. */
const OPEN_MEAN_DAY = 184;
const OPEN_MIN_DAY = 183;
/** The last heads close by about 20 September (day 263): the latest a head may open is set by its own open period. */
const LAST_CLOSE_DAY = 262;

const ageIndex = (age) => Math.min(age, MATURE_AGE);

function axisFromGrowth({ seed, id, origin, direction, length, radius, sectionCount, gnarliness }) {
  const sections = growWoodyAxis({
    origin,
    orientation: orientationFor(direction),
    length,
    radius,
    sectionCount,
    gnarliness,
    taper: 0.5,
    force: { direction: UP, strength: radius * 0.002 },
    rng: axisRng(seed, id),
  });
  return {
    points: sections.map((s) => vector(s.origin.x, s.origin.y, s.origin.z)),
    radii: sections.map((s) => s.radius),
  };
}

/** A point a fraction `u` of the way along a polyline's length of points. */
function pointAlong(points, u) {
  const last = points.length - 1;
  const f = clamp01(u) * last;
  const i = Math.min(last - 1, Math.floor(f));
  const t = f - i;
  return add(scale(points[i], 1 - t), scale(points[i + 1], t));
}

/** Per-age stem counts inside the owner ranges, one seeded position in each, never falling with age. */
function countsByAge(seed, maxYears) {
  const position =
    (keyedRandom(seed, 'stem-position', 1) + keyedRandom(seed, 'stem-position', 2)) / 2;
  const basalFactor = randomRange(seed, ['basal-factor'], 0.9, 1.1);
  const stems = [];
  const basal = [];
  for (let age = 0; age <= maxYears; age += 1) {
    const at = ageIndex(age);
    const [, lo, hi] = ARCH.shootCountRanges[at];
    const s = Math.round(lo + position * (hi - lo));
    stems.push(Math.min(ARCH.maximumPrimaryShoots, Math.max(stems.at(-1) ?? 0, s)));
    const b = Math.round(sampleAnchors(ARCH.basalLeafCountAnchors, at) * basalFactor);
    basal.push(Math.max(basal.at(-1) ?? 0, b));
  }
  return { stems, basal };
}

/** Leaf pairs on a stem at each age, never falling. */
function pairsByAge(maxYears) {
  const out = [];
  for (let age = 0; age <= maxYears; age += 1) {
    out.push(Math.max(out.at(-1) ?? 0, Math.round(sampleAnchors(LEAF.pairsByAge, ageIndex(age)))));
  }
  return out;
}

/** Order in which the 11 nodes take their leaves as the plant ages: spread up the stem, not bottom first. */
const NODE_ORDER = Array.from({ length: FULL_PAIRS }, (_, node) => node).sort(
  (a, b) => ((a * 0.6180339887) % 1) - ((b * 0.6180339887) % 1),
);

/** Leaf pairs run all the way up the stem to just below the head, crowding low and getting smaller toward the top. */
const nodeFraction = (node) => 0.04 + 0.9 * Math.pow((node + 0.5) / FULL_PAIRS, 1.15);

/** The leaf node whose height is nearest `u`. */
const nearestNode = (u) =>
  Array.from({ length: FULL_PAIRS }, (_, node) => node).reduce((best, node) =>
    Math.abs(nodeFraction(node) - u) < Math.abs(nodeFraction(best) - u) ? node : best,
  );

/** Lobed, uneven outline of the rhizome patch: radius as a share of the mean, by direction. */
function patchRadiusAt(patch, angle) {
  let r = 1;
  for (let k = 0; k < patch.amps.length; k += 1) r += patch.amps[k] * Math.cos(patch.harmonics[k] * angle + patch.phases[k]);
  return Math.max(0.3, r);
}

function makePatch(seed) {
  const harmonics = [1, 2, 3, 5];
  return {
    harmonics,
    amps: [
      randomRange(seed, ['patch', 'a1'], 0.08, 0.22),
      randomRange(seed, ['patch', 'a2'], 0.18, 0.32),
      randomRange(seed, ['patch', 'a3'], 0.12, 0.24),
      randomRange(seed, ['patch', 'a5'], 0.06, 0.14),
    ],
    phases: harmonics.map((h) => randomRange(seed, ['patch', 'phase', h], 0, Math.PI * 2)),
  };
}

/** First age a side head slot exists on a stem, or Infinity if this stem never carries it. */
function sideHeadBirth(seed, stemId, slot, stemBirth, maxYears) {
  const firstFlowerAge = Math.max(1, stemBirth);
  if (slot <= 1) return firstFlowerAge;
  const rank = keyedRandom(seed, stemId, 'side-rank', slot);
  for (let age = firstFlowerAge; age <= maxYears; age += 1) {
    if (sampleAnchors(ARCH.extraSideHeadChanceAnchors, ageIndex(age)) > rank) return age;
  }
  return Infinity;
}

function makeLeaf(seed, { id, axisId, parentU, fraction, birthAgeYears, azimuth, lengthM, elevation, branchLeaf, pairIndex = 0 }) {
  return {
    id,
    kind: 'stem',
    axisId,
    parentU,
    fraction,
    birthAgeYears,
    azimuth,
    elevation,
    lengthM,
    branchLeaf,
    pairIndex,
    roll: randomRange(seed, [id, 'roll'], -0.25, 0.25),
    dropOrder: keyedRandom(seed, id, 'drop-order'),
    dropJitter: randomRange(seed, [id, 'drop-jitter'], -8, 8),
  };
}

function makeStem(seed, sequence, birthAgeYears, ctx) {
  const id = `fistulosa:stem:${String(sequence).padStart(2, '0')}`;
  const radialFraction = Math.sqrt((sequence + 0.35) / ARCH.maximumPrimaryShoots);
  // Rhizome shoots rise from points scattered over an uneven, lobed patch (different for every seed).
  const azimuth = sequence * GOLDEN_ANGLE + randomRange(seed, [id, 'azimuth'], -0.6, 0.6);
  const reach = Math.min(1, radialFraction * randomRange(seed, [id, 'reach'], 0.8, 1.12));
  const rootRadius = ARCH.matureCrownRadiusM * reach * patchRadiusAt(ctx.patch, azimuth);
  const root = vector(Math.cos(azimuth) * rootRadius, 0, Math.sin(azimuth) * rootRadius);
  // Lean outward in the stem's own direction (not all the same), edge stems most.
  const leanAzimuth = azimuth + randomRange(seed, [id, 'lean-azimuth'], -0.5, 0.5);
  const outward = vector(Math.cos(leanAzimuth), 0, Math.sin(leanAzimuth));
  const tipTilt = Math.max(
    0.5,
    lerp(ARCH.leanTipDegreesCentre, ARCH.leanTipDegreesEdge, radialFraction) +
      randomRange(seed, [id, 'lean-jitter'], -ARCH.leanJitterDeg, ARCH.leanJitterDeg),
  );
  const randomTilt = randomRange(seed, [id, 'random-lean'], 0, ARCH.randomLeanMaxDeg);
  const randomAzimuth = randomRange(seed, [id, 'random-lean-azimuth'], 0, Math.PI * 2);
  const randomDir = vector(Math.cos(randomAzimuth), 0, Math.sin(randomAzimuth));
  // Centre stems stand a little taller than the edge ones, so the top is a dome.
  const height =
    STEM.stemMaxHeightM *
    randomRange(seed, [id, 'height'], ...STEM.heightShare) *
    (1 - 0.08 * radialFraction * radialFraction);
  const radius = randomRange(seed, [id, 'radius'], ...STEM.baseRadiusM);
  const mainId = `${id}:axis:main`;
  const grown = axisFromGrowth({
    seed,
    id: mainId,
    origin: root,
    direction: UP,
    length: height,
    radius,
    sectionCount: STEM.mainAxisSections,
    gnarliness: 0.0001,
  });
  // A gentle vase: the stem leaves the crown at its base lean and eases toward
  // the top lean, so the offset is a*t - b*t^2 of the height.
  const baseSlope = Math.tan(tipTilt * DEG);
  const topSlope = Math.tan(lerp(ARCH.leanTopCentreDegrees, ARCH.leanTopDegrees, radialFraction) * DEG);
  const a = baseSlope * height;
  const b = ((baseSlope - topSlope) / 2) * height;
  const kr = Math.tan(randomTilt * DEG) * height;
  const last = grown.points.length - 1;
  const main = {
    id: mainId,
    shootId: id,
    shootRoot: root,
    kind: 'main',
    birthAgeYears,
    parentAxisId: null,
    parentU: null,
    tipTiltDegrees: tipTilt,
    points: grown.points.map((p, i) =>
      add(p, add(scale(outward, a * (i / last) - b * (i / last) ** 2), scale(randomDir, kr * (i / last) ** 1.5))),
    ),
    radii: grown.radii,
  };
  const axes = [main];
  const leaves = [];
  const heads = [];

  // Opposite leaf pairs: each pair turned a quarter turn from the pair below.
  const pairAges = ctx.pairsByAge;
  const nodeAzimuth0 = azimuth + randomRange(seed, [id, 'node-azimuth'], 0, Math.PI);
  for (let node = 0; node < FULL_PAIRS; node += 1) {
    const rank = NODE_ORDER.indexOf(node);
    const birth = pairAges.findIndex((count) => count > rank);
    if (birth < 0) continue;
    const f = nodeFraction(node);
    const nodeAzimuth = nodeAzimuth0 + node * (Math.PI / 2) + randomRange(seed, [id, node, 'turn'], -0.12, 0.12);
    const baseLength = LEAF.lowerLengthM * (1 - 0.45 * clamp01((f - 0.2) / 0.6) - 0.22 * clamp01((f - 0.8) / 0.2));
    const baseElevation = lerp(0.3, 0.95, Math.pow(f, 0.8));
    for (let side = 0; side < 2; side += 1) {
      const leafId = `${id}:leaf:${node}:${side}`;
      leaves.push(
        makeLeaf(seed, {
          id: leafId,
          axisId: mainId,
          parentU: f,
          fraction: f,
          birthAgeYears: Math.max(birth, birthAgeYears),
          azimuth: nodeAzimuth + side * Math.PI,
          lengthM: baseLength * randomRange(seed, [leafId, 'size'], 0.88, 1.1),
          elevation: baseElevation + randomRange(seed, [leafId, 'elevation'], -0.12, 0.12),
          branchLeaf: false,
          pairIndex: node,
        }),
      );
    }
  }

  // The terminal head, then up to three side heads on branches in the upper half.
  const headBirth = Math.max(1, birthAgeYears);
  heads.push(makeHead(seed, id, mainId, 0, headBirth, 1));
  for (let slot = 0; slot < STEM.sideSlotsPerStem; slot += 1) {
    const birth = sideHeadBirth(seed, id, slot, birthAgeYears, ctx.maxYears);
    if (!Number.isFinite(birth)) continue;
    const branchId = `${id}:axis:branch:${slot}`;
    // Snap to the leaf node nearest the slot, so the branch leaves a leaf axil.
    const node = nearestNode(SLOT_U[slot]);
    const u = nodeFraction(node);
    const origin = pointAlong(main.points, u);
    const nodeAzimuth = nodeAzimuth0 + node * (Math.PI / 2);
    // Side branches reach out toward the outside of the clump, so their heads sit at its surface and show from every side.
    const az = leanAzimuth + [-0.7, 0.7, 2.4][slot] + randomRange(seed, [branchId, 'azimuth'], -0.3, 0.3);
    const phi = randomRange(seed, [branchId, 'phi'], ...STEM.branchAngleDeg) * DEG;
    // Lower branches are longer, so the heads sit in a loose dome.
    const lengthBand = lerp(STEM.branchLengthM[0], STEM.branchLengthM[1], slot / (STEM.sideSlotsPerStem - 1));
    const length = lengthBand * randomRange(seed, [branchId, 'length'], 0.85, 1.15);
    const dir0 = vector(Math.sin(phi) * Math.cos(az), Math.cos(phi), Math.sin(phi) * Math.sin(az));
    const p1 = add(origin, scale(dir0, length));
    const rb = STEM.branchRadiusM;
    axes.push({
      id: branchId,
      shootId: id,
      shootRoot: root,
      kind: 'branch',
      birthAgeYears: birth,
      parentAxisId: mainId,
      parentU: u,
      points: [origin, p1],
      radii: [rb, rb * 0.6],
    });
    heads.push(makeHead(seed, id, branchId, slot + 1, birth, (ctx.lateOffset + (sequence * 3 + slot) * 0.6180339887) % 1));
    // Two small pairs of leaves on the branch, sideways to it: one near its base and one just under the head.
    for (const [pair, along, sizeScale] of [[0, 0.3, 1], [1, 0.78, 0.7]]) {
      for (let side = 0; side < 2; side += 1) {
        const leafId = `${branchId}:leaf:${pair}:${side}`;
        leaves.push(
          makeLeaf(seed, {
            id: leafId,
            axisId: branchId,
            parentU: along,
            fraction: u,
            birthAgeYears: birth,
            azimuth: az + Math.PI / 2 + side * Math.PI,
            lengthM: LEAF.branchLeafLengthM * sizeScale * randomRange(seed, [leafId, 'size'], 0.85, 1.15),
            elevation: randomRange(seed, [leafId, 'elevation'], 0.45, 0.9),
            branchLeaf: true,
          }),
        );
      }
    }
  }
  return { id, sequence, birthAgeYears, root, axes, leaves, heads };
}

function makeHead(seed, stemId, axisId, slot, birthAgeYears, lateRank) {
  const id = `${axisId}:head:${slot}`;
  const z =
    (keyedRandom(seed, 'open-a', id) + keyedRandom(seed, 'open-b', id) + keyedRandom(seed, 'open-c', id) - 1.5) * 2;
  const tiltAzimuth = randomRange(seed, [id, 'tilt-azimuth'], 0, Math.PI * 2);
  const tilt = randomRange(seed, [id, 'tilt'], 0.03, slot === 0 ? 0.18 : 0.35);
  // Peak means fully in bloom: terminal heads and nearly every side head are open by mid July. The September
  // tail is a small share of late side heads (about 9 percent of side heads, chosen in a fixed spread through
  // the clump, so no seed has more) plus long open periods; no stem is late as a whole.
  const stemLateDays = 0;
  const sideExtraDays =
    slot === 0
      ? 0
      : lateRank < 0.07
        ? 14 + keyedRandom(seed, id, 'side-far') * 44
        : Math.min(2.5, -Math.log(1 - keyedRandom(seed, id, 'side-soon') * 0.999) * 0.8);
  return {
    id,
    stemId,
    axisId,
    slot,
    stemLateDays,
    sideExtraDays,
    fadeDays: randomRange(seed, [id, 'fade'], 12, 16),
    birthAgeYears,
    along: 1,
    // The head's base sits on the end of its stem or branch: no lift.
    offset: vector(0, 0, 0),
    openZ: z,
    durationDays: randomRange(seed, [id, 'duration'], ...FISTULOSA_PROFILE.flowering.openDurationDays),
    tiltX: Math.cos(tiltAzimuth) * tilt,
    tiltZ: Math.sin(tiltAzimuth) * tilt,
    spin: randomRange(seed, [id, 'spin'], 0, Math.PI * 2),
    sizeScale: randomRange(seed, [id, 'size'], ...HEAD.diameterM) / HEAD.crownUnitDiameterM,
    winterRetention: keyedRandom(seed, id, 'winter-retention'),
  };
}

/** Build the finite all-ages clump and annual shoot sites once. */
export function createFistulosaModel({
  seed = 'fistulosa-demo',
  maxYears = ARCH.modelHorizonYears,
} = {}) {
  if (!['string', 'number'].includes(typeof seed)) throw new TypeError('seed must be a string or number');
  if (!Number.isInteger(maxYears) || maxYears < 1 || maxYears > 50) {
    throw new RangeError('maxYears must be an integer from 1 to 50');
  }
  const counts = countsByAge(seed, maxYears);
  const ctx = { maxYears, pairsByAge: pairsByAge(maxYears), patch: makePatch(seed), lateOffset: randomRange(seed, ['late-offset'], 0, 1) };
  const shoots = [];
  for (let sequence = 0; sequence < counts.stems.at(-1); sequence += 1) {
    const birth = counts.stems.findIndex((n) => n > sequence);
    shoots.push(makeStem(seed, sequence, birth, ctx));
  }
  const basalLeaves = [];
  for (let index = 0; index < counts.basal.at(-1); index += 1) {
    const birth = counts.basal.findIndex((n) => n > index);
    const id = `fistulosa:basal:${String(index).padStart(2, '0')}`;
    basalLeaves.push({
      id,
      kind: 'basal',
      birthAgeYears: birth,
      azimuth: index * GOLDEN_ANGLE + randomRange(seed, [id, 'azimuth'], -0.2, 0.2),
      root: Math.sqrt(keyedRandom(seed, id, 'root')),
      sizeFactor: randomRange(seed, [id, 'size'], 0.75, 1),
      elevation: randomRange(seed, [id, 'elevation'], 0.15, 0.6),
      roll: randomRange(seed, [id, 'roll'], -0.3, 0.3),
      tuftJitter: randomRange(seed, [id, 'tuft'], -6, 6),
    });
  }
  return deepFreeze({
    schemaVersion: 1,
    kind: MODEL_KIND,
    species: FISTULOSA_PROFILE.species,
    cultivar: FISTULOSA_PROFILE.cultivar,
    seed: String(seed),
    maxYears,
    metresPerUnit: FISTULOSA_PROFILE.metresPerUnit,
    counts,
    patch: ctx.patch,
    shoots,
    basalLeaves,
  });
}

function plantMode(phenology, ageYears) {
  const day = phenology.dayOfYear;
  if (day < phenology.calendar.stemBreakEnd) {
    return ageYears > 0 && phenology.standingDryVisibility > 0.01 ? 'previous-dry' : 'dormant';
  }
  if (day >= phenology.calendar.dryFull) return 'current-dry';
  if (day >= phenology.calendar.emergenceStart) return 'current';
  return 'dormant';
}

function overwinterWeathering(phenology) {
  const { dayOfYear: day, calendar } = phenology;
  const elapsed = day >= calendar.dryFull ? day - calendar.dryFull : day + 365 - calendar.dryFull;
  return clamp01(elapsed / 120);
}

const leanScaleAt = (age) => sampleAnchors(ARCH.leanScaleAnchors, ageIndex(age));

/** Scale a primary axis about its root: height by stem growth and age, sideways reach by the age's lean. */
function transformPrimaryAxis(axis, crownScale, stemScale, leanScale) {
  const root = scale(axis.shootRoot, crownScale);
  const points = axis.points.map((p) => {
    const d = subtract(p, axis.shootRoot);
    return add(root, vector(d.x * stemScale * leanScale, d.y * stemScale, d.z * stemScale * leanScale));
  });
  return { ...axis, root, points };
}

function transformLateralAxis(axis, parent, branchScale) {
  const root = pointAlong(parent.points, axis.parentU);
  const sourceRoot = axis.points[0];
  const points = axis.points.map((p) => add(root, scale(subtract(p, sourceRoot), branchScale)));
  return { ...axis, root, points };
}

function localHeadState(head, phenology, cohortAgeYears, dryMode) {
  if (dryMode) {
    const weathering = overwinterWeathering(phenology);
    return {
      visible: head.winterRetention > 0.4 * weathering,
      stage: 'winter',
      budProgress: 1,
      openProgress: 1,
      rayVisibility: 0,
      maturity: 1,
      // The seed ball is about 1 to 1.5 in across, a little larger than the flower crown's scale.
      visualScale: lerp(1.3, 1.2, weathering),
      weathering,
    };
  }
  const day = phenology.dayOfYear;
  const baseOpen =
    OPEN_MEAN_DAY +
    sampleAnchors(BLOOM_SHIFT_ANCHORS, cohortAgeYears) +
    sampleAnchors(BLOOM_SPREAD_ANCHORS, cohortAgeYears) * head.openZ +
    (head.slot > 0 ? 0.5 + 0.3 * (head.slot - 1) : 0) +
    head.stemLateDays +
    head.sideExtraDays;
  const open = Math.max(OPEN_MIN_DAY, Math.min(LAST_CLOSE_DAY - head.durationDays, baseOpen)) + phenology.shiftDays;
  const budStart = Math.min(open - 10, phenology.calendar.budStart);
  if (day < budStart) return { visible: false };
  const closes = open + head.durationDays;
  const budProgress = progress(day, budStart, open);
  const openProgress = progress(day, open, open + 3);
  let stage;
  let rayVisibility;
  if (day < open) {
    stage = 'bud';
    rayVisibility = 0;
  } else if (day < closes) {
    stage = openProgress < 1 ? 'opening' : 'open';
    rayVisibility = openProgress;
  } else if (day < closes + head.fadeDays) {
    // Spent but not yet seed: pale, washed-out white-lilac, the tubes thinning and drooping in.
    stage = 'faded';
    rayVisibility = lerp(1, 0.55, smoothstep01(progress(day, closes, closes + head.fadeDays)));
  } else {
    stage = 'seed';
    rayVisibility = 0.55 * (1 - progress(day, closes + head.fadeDays, closes + head.fadeDays + 5));
  }
  const seedStart = closes + head.fadeDays;
  const fade = progress(day, closes, closes + head.fadeDays * 0.5);
  return {
    visible: true,
    stage,
    budProgress,
    openProgress,
    rayVisibility,
    maturity: progress(day, open, closes + 40),
    fade,
    visualScale: day < open ? lerp(0.85, 1.1, smoothstep01(budProgress)) : day < seedStart ? 1 : lerp(1, 1.3, progress(day, seedStart, seedStart + 7)),
    weathering: phenology.dryProgress * 0.6,
  };
}

function leafFrame(azimuth, elevation) {
  const outward = vector(Math.cos(azimuth), 0, Math.sin(azimuth));
  const direction = normalize(add(scale(outward, Math.cos(elevation)), scale(UP, Math.sin(elevation))));
  const sideways = vector(-outward.z, 0, outward.x);
  const normal = normalize(
    vector(
      sideways.y * direction.z - sideways.z * direction.y,
      sideways.z * direction.x - sideways.x * direction.z,
      sideways.x * direction.y - sideways.y * direction.x,
    ),
  );
  return { outward, direction, normal };
}

const crownScaleAt = (age) => sampleAnchors(ARCH.crownRadiusAnchorsM, ageIndex(age)) / ARCH.matureCrownRadiusM;

/**
 * Day (in the cohort's own year, past 365 never) a leaf lets go. The lower
 * 60% of the stem loses its leaves to mildew between 22 July and 28 September,
 * lowest first and patchily; the upper leaves colour and fall from 1 October.
 */
function leafDropDay(leaf, calendar) {
  if (!leaf.branchLeaf && leaf.fraction < 0.6) {
    const span = calendar.leafFallStart - 3 - calendar.lowerLeafDropStart;
    return calendar.lowerLeafDropStart + (leaf.fraction / 0.6) * span + leaf.dropJitter;
  }
  const upper = clamp01(leaf.branchLeaf ? 0.4 + 0.6 * leaf.dropOrder : (leaf.fraction - 0.6) / 0.4 * 0.5 + 0.5 * leaf.dropOrder);
  return calendar.leafFallStart + upper * (calendar.leafFallEnd - calendar.leafFallStart);
}

function fullLeafLength(leaf, cohortAge) {
  return leaf.lengthM * sampleAnchors(LEAF.ageScaleAnchors, ageIndex(cohortAge));
}

/** A leaf on a standing stem, or null if it has fallen or not yet grown. */
function evaluateStandingLeaf(leaf, ctx) {
  const { mode, axisMap, phenology, cohortAge, stemGrowth, leafExpansion, seed, dropDay, sd } = ctx;
  const position = axisMap.get(leaf.axisId) && pointAlong(axisMap.get(leaf.axisId).points, leaf.parentU);
  if (!position || sd >= dropDay) return null;
  const dead = mode === 'current-dry';
  const local = dead ? 1 : clamp01(0.2 + (stemGrowth - 0.7 * leaf.fraction) / 0.35);
  const expansion = dead ? 1 : smoothstep01(Math.min(leafExpansion, local));
  if (expansion <= 0.01) return null;
  const { direction, normal } = leafFrame(leaf.azimuth, leaf.elevation);
  const lowerDrop = !leaf.branchLeaf && leaf.fraction < 0.6;
  // A leaf droops a little as it yellows before it goes.
  const yellow = lowerDrop ? progress(sd, dropDay - 20, dropDay) : phenology.autumnProgress;
  const droop = smoothstep01(yellow) * 0.5;
  const hanging = normalize(add(scale(leafFrame(leaf.azimuth, 0).outward, 0.5), vector(0, -0.8, 0)));
  const length = fullLeafLength(leaf, cohortAge) * lerp(0.15, 1, expansion) * (1 - 0.1 * droop);
  const mildew = clamp01(phenology.mildewProgress * (1.5 - 0.8 * leaf.fraction));
  return {
    id: leaf.id,
    visible: true,
    kind: 'stem',
    litter: false,
    position,
    direction: normalize(add(scale(direction, 1 - droop), scale(hanging, droop))),
    normal: normalize(add(scale(normal, 1 - droop), scale(leafFrame(leaf.azimuth, 0).outward, droop))),
    roll: leaf.roll,
    fraction: leaf.fraction,
    lengthM: length,
    widthM: length * LEAF.widthToLength * LEAF_CARD_ASPECT,
    autumnProgress: lowerDrop ? 0 : phenology.autumnProgress,
    senescence: lowerDrop ? progress(sd, dropDay - 20, dropDay) : 0,
    mildew,
    wilt: droop,
    tuft: 0,
    seed,
  };
}

/**
 * A fallen leaf lying flat inside the plant spread. It is never cleaned up:
 * it stays from its drop through winter and is covered by new growth after
 * the April emergence. A fast decomposer leaves no litter.
 */
function evaluateLitterLeaf(leaf, ctx) {
  if (LEAF.leafLitterDecomposition === 'fast') return null;
  const { litterAge, seed, summerDrop } = ctx;
  const around = keyedRandom(seed, leaf.id, 'litter-around') * Math.PI * 2;
  // Litter lies over the lobed patch and a leaf's length beyond it.
  const patchRadius = sampleAnchors(ARCH.crownRadiusAnchorsM, ageIndex(litterAge)) * patchRadiusAt(ctx.patch, around);
  const spreadRadius = patchRadius + 0.1;
  const radius = Math.max(0.02, spreadRadius - 0.03) * Math.sqrt(keyedRandom(seed, leaf.id, 'litter-radius'));
  const azimuth = keyedRandom(seed, leaf.id, 'litter-azimuth') * Math.PI * 2;
  const full = fullLeafLength(leaf, litterAge) * LEAF.litterScale;
  const lengthM = Math.min(full, Math.max(0.025, spreadRadius - radius - 0.02));
  const { direction, normal } = leafFrame(azimuth, 0.03);
  return {
    id: leaf.id,
    visible: true,
    kind: 'stem',
    litter: true,
    position: vector(Math.cos(around) * radius, 0.012, Math.sin(around) * radius),
    direction,
    normal,
    roll: leaf.roll,
    fraction: 0,
    lengthM,
    widthM: lengthM * LEAF.widthToLength * LEAF_CARD_ASPECT,
    autumnProgress: summerDrop ? 0.7 : 1,
    senescence: summerDrop ? 1 : 0,
    mildew: summerDrop ? 1 : 0,
    wilt: 1,
    tuft: 0,
    seed,
  };
}

/** Low green leaves: small oval pairs round the crown from September, gone by late November. */
function evaluateBasalLeaf(leaf, ctx) {
  const { phenology, ageYears, seed } = ctx;
  const day = phenology.dayOfYear;
  const { calendar } = phenology;
  const grow = smoothstep01(progress(day, calendar.tuftStart + leaf.tuftJitter, calendar.tuftFull + leaf.tuftJitter));
  const gone = smoothstep01(progress(day, calendar.tuftGoneStart + leaf.tuftJitter * 0.3, calendar.tuftGoneEnd + leaf.tuftJitter * 0.3));
  const size = grow * (1 - gone);
  if (size <= 0.02) return null;
  const rootRadius = ARCH.matureCrownRadiusM * crownScaleAt(ageYears) * leaf.root * patchRadiusAt(ctx.patch, leaf.azimuth);
  const { outward, direction, normal } = leafFrame(leaf.azimuth, leaf.elevation);
  const lengthM = LEAF.basalLengthM * leaf.sizeFactor * size * sampleAnchors(LEAF.ageScaleAnchors, ageIndex(ageYears)) * 1.2;
  return {
    id: leaf.id,
    visible: true,
    kind: 'basal',
    litter: false,
    position: vector(outward.x * rootRadius, 0.02, outward.z * rootRadius),
    direction,
    normal,
    roll: leaf.roll,
    fraction: 0,
    lengthM,
    widthM: lengthM * 0.6 * LEAF_CARD_ASPECT,
    autumnProgress: 0,
    senescence: 0,
    mildew: 0,
    wilt: 0,
    tuft: size,
    seed,
  };
}

/** Mean width of a point set seen from 12 directions: what a viewer walking round the clump sees. */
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

function dimensionsFor(axes, leaves, heads) {
  let heightM = 0;
  let radiusM = 0;
  let baseRadiusM = 0;
  const BASE_ZONE_M = 0.3;
  const bodyPoints = [];
  const basePoints = [];
  for (const axis of axes) {
    for (const p of axis.points) {
      heightM = Math.max(heightM, p.y);
      radiusM = Math.max(radiusM, Math.hypot(p.x, p.z));
      bodyPoints.push({ x: p.x, z: p.z });
      if (p.y <= BASE_ZONE_M) {
        baseRadiusM = Math.max(baseRadiusM, Math.hypot(p.x, p.z));
        basePoints.push({ x: p.x, z: p.z });
      }
    }
  }
  for (const leaf of leaves) {
    const tip = add(leaf.position, scale(leaf.direction, leaf.lengthM));
    heightM = Math.max(heightM, tip.y);
    radiusM = Math.max(radiusM, Math.hypot(tip.x, tip.z));
    bodyPoints.push({ x: tip.x, z: tip.z });
    if (leaf.position.y <= BASE_ZONE_M && tip.y <= BASE_ZONE_M + 0.1) {
      baseRadiusM = Math.max(baseRadiusM, Math.hypot(tip.x, tip.z));
      basePoints.push({ x: tip.x, z: tip.z });
    }
  }
  let headRadiusM = 0;
  let lowestHeadM = Infinity;
  let highestHeadM = 0;
  const headPoints = [];
  for (const head of heads) {
    heightM = Math.max(heightM, head.position.y + 0.03);
    const reach = Math.hypot(head.position.x, head.position.z) + 0.03;
    radiusM = Math.max(radiusM, reach);
    headRadiusM = Math.max(headRadiusM, reach);
    lowestHeadM = Math.min(lowestHeadM, head.position.y);
    highestHeadM = Math.max(highestHeadM, head.position.y);
    headPoints.push({ x: head.position.x, z: head.position.z, r: 0.03 * head.headScale });
  }
  const bodyWidth = meanProjectedWidth([...bodyPoints, ...headPoints]);
  return {
    heightM,
    radiusM,
    // Mean width seen from all round the clump (not twice the farthest point, which an uneven patch overstates).
    spreadM: bodyWidth,
    maxSpreadM: radiusM * 2,
    baseSpreadM: meanProjectedWidth(basePoints),
    headWidthM: heads.length ? meanProjectedWidth(headPoints) : 0,
    lowestHeadFraction: heads.length ? lowestHeadM / heightM : null,
    headZoneFraction: heads.length ? (highestHeadM - lowestHeadM) / heightM : null,
  };
}

/** Mean chord tilt and tip-tangent tilt of the standing stems, in degrees. */
function leanStats(axes) {
  const mains = axes.filter((a) => a.kind === 'main');
  if (mains.length === 0) return { degrees: 0, tipDegrees: 0, maxTipDegrees: 0 };
  const deg = (x, y, z) => (Math.atan2(Math.hypot(x, z), y) * 180) / Math.PI;
  const chords = mains.map((a) => {
    const t = a.points.at(-1);
    return deg(t.x - a.root.x, t.y - a.root.y, t.z - a.root.z);
  });
  const tips = mains.map((a) => {
    const n = a.points.length;
    const p = a.points[n - 1];
    const q = a.points[n - 2];
    return deg(p.x - q.x, p.y - q.y, p.z - q.z);
  });
  const mean = (v) => v.reduce((x, y) => x + y, 0) / v.length;
  return { degrees: mean(chords), tipDegrees: mean(tips), maxTipDegrees: Math.max(...tips) };
}

/** Evaluate the immutable clump at one age and calendar day. */
export function evaluateFistulosaModel(
  model,
  { ageYears = 0, dayOfYear = 195, events = [], seasonProfile = 'typical', offsetDays = 0 } = {},
) {
  if (!model || model.kind !== MODEL_KIND) {
    throw new TypeError('Expected a model returned by createFistulosaModel');
  }
  if (!Number.isInteger(ageYears) || ageYears < 0 || ageYears > model.maxYears) {
    throw new RangeError(`ageYears must be an integer between 0 and ${model.maxYears}`);
  }
  if (!Array.isArray(events)) throw new TypeError('events must be an array');
  if (events.length > 0) {
    throw new RangeError('Wild bergamot exposes no care events; the winter stand and spring breakdown are part of its calendar.');
  }
  const phenology = getFistulosaPhenology(dayOfYear, { seasonProfile, offsetDays });
  const { calendar } = phenology;
  const day = phenology.dayOfYear;
  const mode = plantMode(phenology, ageYears);
  const cohortAge = mode === 'previous-dry' ? Math.max(0, ageYears - 1) : ageYears;
  const dryMode = mode === 'previous-dry' || mode === 'current-dry';
  const ageScale = sampleAnchors(ARCH.stemHeightScaleAnchors, ageIndex(cohortAge));
  const leanScale = leanScaleAt(cohortAge);
  const crownRadius = sampleAnchors(ARCH.crownRadiusAnchorsM, ageIndex(cohortAge));
  const crownScale = crownRadius / ARCH.matureCrownRadiusM;
  const stemGrowth = dryMode ? 1 : mode === 'current' ? smoothstep01(phenology.stemGrowthProgress) : 0;
  const emergence = mode === 'current' ? smoothstep01(phenology.emergenceProgress * 4) : 1;
  const primaryGrowth = dryMode ? 1 : Math.max(stemGrowth, 0.1 * emergence);
  const lateralGrowth = dryMode ? 1 : smoothstep01(progress(stemGrowth, 0.6, 1));

  const active = model.shoots.filter((s) => s.birthAgeYears <= cohortAge);
  const axes = [];
  const axisMap = new Map();
  if (mode !== 'dormant') {
    for (const shoot of active) {
      if (
        mode === 'previous-dry' &&
        keyedRandom(model.seed, shoot.id, 'stem-break-order') >= phenology.standingDryVisibility
      ) {
        continue;
      }
      const main = transformPrimaryAxis(shoot.axes[0], crownScale, ageScale * primaryGrowth, leanScale);
      Object.assign(main, {
        visible: true,
        cohort: dryMode ? 'dry' : 'current',
        weathering: dryMode ? overwinterWeathering(phenology) : 0,
        radiusScale: lerp(0.6, 1, ageScale) * lerp(0.6, 1, primaryGrowth),
      });
      axes.push(main);
      axisMap.set(main.id, main);
      for (const lateral of shoot.axes.slice(1)) {
        if (lateral.birthAgeYears > cohortAge || lateralGrowth <= 0.002) continue;
        const parent = axisMap.get(lateral.parentAxisId);
        if (!parent) continue;
        const branch = transformLateralAxis(lateral, parent, ageScale * lateralGrowth);
        Object.assign(branch, {
          visible: true,
          cohort: dryMode ? 'dry' : 'current',
          weathering: dryMode ? overwinterWeathering(phenology) : 0,
          radiusScale: lerp(0.7, 1, ageScale),
        });
        axes.push(branch);
        axisMap.set(branch.id, branch);
      }
    }
  }

  const leaves = [];
  const leafExpansion = Math.max(phenology.leafProgress, phenology.emergenceProgress * 0.8);
  // Last year's cohort lies as litter until covered by growth after the
  // emergence; this year's fallen leaves from July.
  const previousAge = ageYears - 1;
  const previousLitterAllowed = previousAge >= 0 && day < calendar.emergenceStart + 14;
  for (const shoot of model.shoots) {
    for (const leaf of shoot.leaves) {
      const summerDrop = !leaf.branchLeaf && leaf.fraction < 0.6;
      const dropDay = leafDropDay(leaf, calendar);
      // This year's cohort.
      if (mode !== 'previous-dry' && mode !== 'dormant') {
        if (shoot.birthAgeYears <= ageYears && leaf.birthAgeYears <= ageYears) {
          const standing = evaluateStandingLeaf(leaf, {
            mode,
            axisMap,
            phenology,
            cohortAge: ageYears,
            stemGrowth: Math.max(stemGrowth, 0.12 * emergence),
            leafExpansion,
            seed: model.seed,
            dropDay,
            sd: day,
          });
          if (standing) {
            leaves.push(standing);
          } else if (day >= dropDay && day >= calendar.lowerLeafDropStart) {
            const fallen = evaluateLitterLeaf(leaf, { litterAge: ageYears, seed: model.seed, summerDrop, patch: model.patch });
            if (fallen) leaves.push(fallen);
          }
        }
      }
      // Last year's cohort: every leaf has fallen by the end of November.
      if (
        previousLitterAllowed &&
        shoot.birthAgeYears <= previousAge &&
        leaf.birthAgeYears <= previousAge &&
        (day < calendar.emergenceStart ||
          keyedRandom(model.seed, leaf.id, 'litter-cover') * 14 + calendar.emergenceStart > day)
      ) {
        const fallen = evaluateLitterLeaf(leaf, { litterAge: previousAge, seed: model.seed, summerDrop, patch: model.patch });
        if (fallen) leaves.push(fallen);
      }
    }
  }
  // The low green leaves belong to this year's growth only; they are gone by the winter.
  if (day >= calendar.tuftStart - 10) {
    for (const leaf of model.basalLeaves) {
      if (leaf.birthAgeYears > ageYears) continue;
      const evaluated = evaluateBasalLeaf(leaf, { phenology, ageYears, seed: model.seed, patch: model.patch });
      if (evaluated) leaves.push(evaluated);
    }
  }

  const heads = [];
  const headScale = 1;
  for (const shoot of active) {
    for (const head of shoot.heads) {
      if (head.birthAgeYears > cohortAge) continue;
      const axis = axisMap.get(head.axisId);
      if (!axis) continue;
      const state = localHeadState(head, phenology, cohortAge, dryMode);
      if (!state.visible) continue;
      const tip = tangentAt(axis.points, axis.points.length - 1);
      const position = add(pointAlong(axis.points, head.along), scale(head.offset, ageScale * lateralGrowth));
      const out = normalize(vector(position.x - axis.points[0].x, 0.0001, position.z - axis.points[0].z));
      heads.push({
        id: head.id,
        axisId: head.axisId,
        lateral: head.slot > 0,
        visible: true,
        position,
        // The terminal head faces up; side heads face up and outward along their branch.
        direction: normalize(
          add(
            add(scale(UP, head.slot === 0 ? 1.4 : 1), scale(out, head.slot === 0 ? 0.05 : 0.45)),
            add(scale(tip, 0.3), vector(head.tiltX, 0, head.tiltZ)),
          ),
        ),
        spin: head.spin,
        headScale: headScale * head.sizeScale,
        ...state,
      });
    }
  }

  const visibleStems = axes.filter((a) => a.kind === 'main').length;
  const stats = {
    visibleShoots: visibleStems,
    visibleStems,
    visibleAxes: axes.length,
    visibleLeaves: leaves.length,
    visibleBasalLeaves: leaves.filter((l) => l.kind === 'basal').length,
    visibleLitterLeaves: leaves.filter((l) => l.litter).length,
    visibleHeads: heads.length,
    visibleFlowers: heads.filter((h) => h.stage === 'open' || h.stage === 'opening').length,
    visibleFlowerBuds: heads.filter((h) => h.stage === 'bud').length,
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
    crown: { radiusM: crownRadius, shootSites: active.length },
    dimensions: dimensionsFor(axes, leaves, heads),
    phenology,
    careHints: getFistulosaCareHints(day, { seasonProfile, offsetDays }),
    provenance: {
      observedDisplay: FISTULOSA_PROFILE.flowering.observedDisplay,
      sources: FISTULOSA_SOURCES,
      rendererAssumptions: FISTULOSA_RENDER_ASSUMPTIONS,
    },
    shoots: active.map((s) => ({ id: s.id, sequence: s.sequence, birthAgeYears: s.birthAgeYears })),
    axes,
    leaves,
    heads,
    stats,
    appliedEvents: [],
  };
}
