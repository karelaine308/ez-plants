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
import { getSiphiliticaCareHints, getSiphiliticaPhenology } from './siphilitica-phenology.js';
import {
  SIPHILITICA_PROFILE,
  SIPHILITICA_RENDER_ASSUMPTIONS,
  SIPHILITICA_SOURCES,
} from './siphilitica.js';

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const UP = vector(0, 1, 0);
const DEG = Math.PI / 180;
const MODEL_KIND = 'lobelia-siphilitica-growth-model';
const ARCH = SIPHILITICA_PROFILE.architecture;
const STEM = SIPHILITICA_PROFILE.stem;
const LEAF = SIPHILITICA_PROFILE.leaf;
const SPIKE = SIPHILITICA_PROFILE.spike;
const FLOWER = SIPHILITICA_PROFILE.flower;
const MATURE_AGE = 5;
const MAX_STEMS = ARCH.maximumPrimaryShoots;
/** Leaves on a full stem. */
const FULL_NODES = 32;
/** Days a flower shows as a red bud before it opens; earlier ones are hidden in the tip ball. */
const BUD_LEAD_DAYS = 2;
/** Days a flower takes to unfold. */
const UNFOLD_DAYS = 1.5;
/** Days a capsule takes to ripen from green to dark brown. */
const CAPSULE_RIPEN_DAYS = 40;
const LEAF_CARD_ASPECT = 1.15;
const MAIN_SPIKE_SPAN = [19, 23];
const SIDE_SPIKE_SPAN = [10, 13];
const LATE_START = [252, 265];
/** A late side spike is not drawn until this many days before its first flower opens. */
const LATE_APPEAR_DAYS = 3;
/** Rosette leaves on the main rosette and on an offset. */
const MAIN_ROSETTE_LEAVES = 20;
/** Leaves the main rosette shows after the first year (fewer once the old crown is declining); the first-year plug shows up to all 20. */
const GROWN_MAIN_ROSETTE_LEAVES = 14;
const OLD_MAIN_ROSETTE_LEAVES = 8;
const OFFSET_ROSETTE_LEAVES = 9;
const MAX_OFFSETS = 3;
/** A winter rosette leaf is a little narrower than a summer one, but plain broad green. */
const WINTER_WIDTH_RATIO = 0.27;
/** Share of the top flowers (weighted to the tip) that stay open for extra days, and how many. */
const LONG_OPEN_SHARE = 1;
const LONG_OPEN_EXTRA = [8, 18];
/** No flower stays open past this day (mid October). */
const LAST_OPEN_DAY = 289;
/** Day on which the main spikes finish opening, centre and spread (days). */
const MAIN_LAST_OPEN = 248;
const MAIN_LAST_SPREAD = 2.8;
/** About 1 main spike in 10 starts early (the owner's July start). */
const EARLY_SHARE = 0.1;

const ageIndex = (age) => Math.min(age, MATURE_AGE);

function axisFromGrowth({ seed, id, origin, direction, length, radius, sectionCount }) {
  const sections = growWoodyAxis({
    origin,
    orientation: orientationFor(direction),
    length,
    radius,
    sectionCount,
    gnarliness: 0.0001,
    taper: 0.5,
    force: { direction: UP, strength: radius * 0.002 },
    rng: axisRng(seed, id),
  });
  return {
    points: sections.map((s) => vector(s.origin.x, s.origin.y, s.origin.z)),
    radii: sections.map((s) => s.radius),
  };
}

/** A point a fraction `u` of the way along a polyline of equal-ish sections. */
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

/** Stem and offset counts for every age, one seeded draw per age, not forced to rise. */
function countsByAge(seed, maxYears, vigor) {
  const stems = [];
  const offsets = [];
  for (let age = 0; age <= maxYears; age += 1) {
    const at = ageIndex(age);
    const [, lo, hi] = ARCH.shootCountRanges[at];
    const [, olo, ohi] = ARCH.offsetCountRanges[at];
    const q = 0.6 * vigor + 0.4 * keyedRandom(seed, 'stems', age);
    const qo = 0.4 * (1 - vigor) + 0.6 * keyedRandom(seed, 'offsets', age);
    if (age === 0) {
      stems.push(0);
      offsets.push(0);
    } else if (age === 1) {
      // One main flowering stem, two if the plant is large.
      stems.push(vigor > 2 / 3 ? 2 : 1);
      offsets.push(olo + Math.round((ohi - olo) * qo));
    } else {
      const drawn = Math.min(MAX_STEMS, lo + Math.round((hi - lo) * q));
      // A clump only gains stems while it is still filling out (ages 2 and 3); the later
      // fall in the ranges stays a free draw, so a January stand never beats the December before it.
      stems.push(age <= 3 ? Math.max(stems[age - 1], drawn) : drawn);
      offsets.push(olo + Math.round((ohi - olo) * qo));
    }
  }
  return { stems, offsets };
}

/** Order in which stem leaves are present as a stem is younger: spread up the stem. */
const NODE_RANK = (() => {
  const order = Array.from({ length: FULL_NODES }, (_, node) => node).sort(
    (a, b) => ((a * 0.6180339887) % 1) - ((b * 0.6180339887) % 1),
  );
  return Array.from({ length: FULL_NODES }, (_, node) => order.indexOf(node));
})();

const nodeFraction = (node) => 0.04 + (LEAF.leavesUpToShare - 0.04) * Math.pow((node + 0.5) / FULL_NODES, 0.9);

function sideChance(age, slot) {
  if (age < 2) return 0;
  const rows = ARCH.sideSpikeChanceAnchors;
  const at = Math.min(age, rows.at(-1)[0]);
  for (let i = 1; i < rows.length; i += 1) {
    if (at <= rows[i][0]) {
      const t = (at - rows[i - 1][0]) / Math.max(1e-6, rows[i][0] - rows[i - 1][0]);
      return lerp(rows[i - 1][1 + slot], rows[i][1 + slot], t);
    }
  }
  return rows.at(-1)[1 + slot];
}

/** A random variable with a triangular spread in [-1, 1]. */
function triangular(seed, ...keys) {
  return keyedRandom(seed, 'tri-a', ...keys) + keyedRandom(seed, 'tri-b', ...keys) - 1;
}

function makeSpike(seed, { id, stemId, axisId, slot, u0, flowerCount, startDay, spanDays, late = false }) {
  return {
    late,
    id,
    stemId,
    axisId,
    slot,
    lateral: slot > 0,
    u0,
    flowerCount,
    startDay,
    spanDays,
    openDays: randomRange(seed, [id, 'open'], ...SIPHILITICA_PROFILE.flowering.openDurationDays),
    fadeDays: randomRange(seed, [id, 'fade'], ...SIPHILITICA_PROFILE.flowering.fadeDays),
    spin: randomRange(seed, [id, 'spin'], 0, Math.PI * 2),
    winterRetention: keyedRandom(seed, id, 'winter-retention'),
  };
}

function makeStem(seed, sequence, ctx) {
  const id = `siphilitica:stem:${String(sequence).padStart(2, '0')}`;
  const radialFraction = Math.sqrt((sequence + 0.35) / MAX_STEMS);
  const azimuth = sequence * GOLDEN_ANGLE + randomRange(seed, [id, 'azimuth'], -0.6, 0.6);
  const reach = Math.min(1, radialFraction * randomRange(seed, [id, 'reach'], 0.8, 1.1));
  const unitRoot = vector(Math.cos(azimuth) * reach, 0, Math.sin(azimuth) * reach);
  const leanAzimuth = azimuth + randomRange(seed, [id, 'lean-azimuth'], -0.5, 0.5);
  const outward = vector(Math.cos(leanAzimuth), 0, Math.sin(leanAzimuth));
  const tipTilt = Math.max(
    0.4,
    lerp(ARCH.leanTipDegreesCentre, ARCH.leanTipDegreesEdge, radialFraction) +
      randomRange(seed, [id, 'lean-jitter'], -ARCH.leanJitterDeg, ARCH.leanJitterDeg),
  );
  const randomTilt = randomRange(seed, [id, 'random-lean'], 0, ARCH.randomLeanMaxDeg);
  const randomAzimuth = randomRange(seed, [id, 'random-lean-azimuth'], 0, Math.PI * 2);
  const randomDir = vector(Math.cos(randomAzimuth), 0, Math.sin(randomAzimuth));
  const height =
    STEM.stemMaxHeightM *
    ctx.sizeFactor *
    randomRange(seed, [id, 'height'], ...STEM.heightShare) *
    (1 - 0.06 * radialFraction * radialFraction);
  const radius = randomRange(seed, [id, 'radius'], ...STEM.baseRadiusM);
  const mainId = `${id}:axis:main`;
  const grown = axisFromGrowth({
    seed,
    id: mainId,
    origin: vector(0, 0, 0),
    direction: UP,
    length: height,
    radius,
    sectionCount: STEM.mainAxisSections,
  });
  const baseSlope = Math.tan(tipTilt * DEG);
  const topSlope = Math.tan(ARCH.leanTopDegrees * DEG);
  const a = baseSlope * height;
  const b = ((baseSlope - topSlope) / 2) * height;
  const kr = Math.tan(randomTilt * DEG) * height;
  const last = grown.points.length - 1;
  const main = {
    id: mainId,
    shootId: id,
    kind: 'main',
    parentAxisId: null,
    parentU: null,
    tipTiltDegrees: tipTilt,
    points: grown.points.map((p, i) =>
      add(p, add(scale(outward, a * (i / last) - b * (i / last) ** 2), scale(randomDir, kr * (i / last) ** 1.5))),
    ),
    radii: grown.radii,
  };
  const axes = [main];
  const spikes = [];

  // Main spike on the stem tip: 0.27 to 0.40 of the stem. It finishes opening within about five
  // days of the peak; about 1 spike in 10 starts early (the owner's July start).
  const mainFrac = randomRange(seed, [id, 'spike-frac'], ...SPIKE.mainShareOfStem);
  const mainCount = Math.round(randomRange(seed, [id, 'spike-count'], SPIKE.mainFlowers[0] - 0.49, SPIKE.mainFlowers[1] + 0.49));
  const mainSpan = randomRange(seed, [id, 'span'], ...MAIN_SPIKE_SPAN);
  const early = keyedRandom(seed, id, 'early') < EARLY_SHARE;
  const mainStart = early
    ? randomRange(seed, [id, 'early-start'], 205, 215)
    : MAIN_LAST_OPEN + MAIN_LAST_SPREAD * triangular(seed, id, 'main-last') - mainSpan;
  spikes.push(makeSpike(seed, { id: `${mainId}:spike:0`, stemId: id, axisId: mainId, slot: 0, u0: 1 - mainFrac, flowerCount: mainCount, startDay: mainStart, spanDays: mainSpan }));
  const mainLast = mainStart + mainSpan;

  // Side spikes on short branches from upper leaf axils: slot 0 is a rare side spike that ends with the
  // main one, slot 1 a late spike that opens a few flowers in September and October.
  const nodeAzimuth0 = azimuth + randomRange(seed, [id, 'node-azimuth'], 0, Math.PI);
  for (let slot = 0; slot < STEM.sideSlotsPerStem; slot += 1) {
    const branchId = `${id}:axis:branch:${slot}`;
    const isLate = slot === 1;
    const u = STEM.sideSlotU[slot] + randomRange(seed, [branchId, 'u'], -0.03, 0.03);
    const origin = pointAlong(main.points, u);
    const az = leanAzimuth + (slot === 0 ? 0.9 : -1.1) + randomRange(seed, [branchId, 'azimuth'], -0.3, 0.3);
    const phi0 = randomRange(seed, [branchId, 'phi'], ...STEM.sideBranchAngleDeg) * DEG;
    const spikeLen = height * randomRange(seed, [branchId, 'share'], ...(isLate ? STEM.lateSpikeHeightShare : STEM.sideSpikeHeightShare));
    const total = spikeLen + STEM.sideStalkM;
    const points = [origin];
    const n = 4;
    let p = origin;
    for (let k = 0; k < n; k += 1) {
      const t = (k + 0.5) / n;
      const phi = lerp(phi0, 6 * DEG, Math.pow(t, 0.8));
      const dir = vector(Math.sin(phi) * Math.cos(az), Math.cos(phi), Math.sin(phi) * Math.sin(az));
      p = add(p, scale(dir, total / n));
      points.push(p);
    }
    const rb = Math.max(0.0012, radius * 0.4);
    axes.push({
      id: branchId,
      shootId: id,
      kind: 'branch',
      slot,
      parentAxisId: mainId,
      parentU: u,
      points,
      radii: points.map((_, k) => rb * (1 - 0.4 * (k / n))),
    });
    let count;
    let start;
    let span;
    if (isLate) {
      count = Math.round(randomRange(seed, [branchId, 'count'], SPIKE.lateFlowers[0] - 0.49, SPIKE.lateFlowers[1] + 0.49));
      start = randomRange(seed, [branchId, 'late-start'], ...LATE_START);
      span = Math.max(8, count * 1.3);
    } else {
      count = Math.round(randomRange(seed, [branchId, 'count'], SPIKE.sideFlowers[0] - 0.49, SPIKE.sideFlowers[1] + 0.49));
      span = randomRange(seed, [branchId, 'span'], ...SIDE_SPIKE_SPAN);
      start = mainLast + randomRange(seed, [branchId, 'side-last'], -3, 1) - span;
    }
    spikes.push(
      makeSpike(seed, {
        id: `${branchId}:spike:${slot + 1}`,
        stemId: id,
        axisId: branchId,
        slot: slot + 1,
        u0: STEM.sideStalkM / total,
        flowerCount: count,
        startDay: start,
        spanDays: span,
        late: isLate,
      }),
    );
  }

  // Stem leaves: alternate, a spiral up to 0.66 of the stem, where the bracts under the flowers take over.
  const leaves = [];
  for (let node = 0; node < FULL_NODES; node += 1) {
    const f = nodeFraction(node);
    const t = clamp01((f - 0.04) / (LEAF.leavesUpToShare - 0.04));
    const leafId = `${id}:leaf:${node}`;
    leaves.push({
      id: leafId,
      kind: 'stem',
      axisId: mainId,
      node,
      rank: NODE_RANK[node],
      parentU: f,
      fraction: f,
      azimuth: nodeAzimuth0 + node * GOLDEN_ANGLE,
      lengthM: lerp(LEAF.lowerLengthM, LEAF.upperLengthM, Math.pow(t, 0.85)) * randomRange(seed, [leafId, 'size'], 0.9, 1.1),
      elevation: lerp(0.35, 1.05, Math.pow(t, 0.8)) + randomRange(seed, [leafId, 'elevation'], -0.12, 0.12),
      roll: randomRange(seed, [leafId, 'roll'], -0.25, 0.25),
      dropOrder: keyedRandom(seed, leafId, 'drop-order'),
      dropJitter: randomRange(seed, [leafId, 'drop-jitter'], -5, 5),
    });
  }
  return { id, sequence, unitRoot, mainId, height, axes, spikes, leaves, azimuth: leanAzimuth };
}

function makeRosette(seed, index) {
  const id = `siphilitica:rosette:${String(index).padStart(2, '0')}`;
  const leafCount = index === 0 ? MAIN_ROSETTE_LEAVES : OFFSET_ROSETTE_LEAVES;
  const azimuth = index * GOLDEN_ANGLE * 1.7 + randomRange(seed, [id, 'azimuth'], -0.4, 0.4);
  const leaves = Array.from({ length: leafCount }, (_, i) => {
    const leafId = `${id}:leaf:${String(i).padStart(2, '0')}`;
    return {
      id: leafId,
      rank: i,
      azimuth: i * GOLDEN_ANGLE + randomRange(seed, [leafId, 'azimuth'], -0.2, 0.2),
      sizeFactor: randomRange(seed, [leafId, 'size'], 0.78, 1.05),
      elevation: randomRange(seed, [leafId, 'elevation'], 0.1, 0.5),
      roll: randomRange(seed, [leafId, 'roll'], -0.3, 0.3),
      reach: 0.006 + 0.03 * Math.sqrt(keyedRandom(seed, leafId, 'reach')),
    };
  });
  return {
    id,
    index,
    azimuth,
    // Offsets stand 0.4 to 1.0 of the crown radius out, a little beyond it.
    distanceShare: index === 0 ? 0 : randomRange(seed, [id, 'distance'], 0.6, 1.5),
    sizeShare: index === 0 ? 1 : randomRange(seed, [id, 'size'], 0.72, 0.95),
    leaves,
  };
}

/** Build the finite all-ages clump once. */
export function createSiphiliticaModel({ seed = 'siphilitica-demo', maxYears = ARCH.modelHorizonYears } = {}) {
  if (!['string', 'number'].includes(typeof seed)) throw new TypeError('seed must be a string or number');
  if (!Number.isInteger(maxYears) || maxYears < 1 || maxYears > 50) {
    throw new RangeError('maxYears must be an integer from 1 to 50');
  }
  const vigor = keyedRandom(seed, 'vigor');
  const sizeFactor = lerp(STEM.sizeFactor[0], STEM.sizeFactor[1], 0.5 * vigor + 0.5 * keyedRandom(seed, 'size'));
  const counts = countsByAge(seed, maxYears, vigor);
  const ctx = { sizeFactor };
  const shoots = Array.from({ length: MAX_STEMS }, (_, sequence) => makeStem(seed, sequence, ctx));
  const rosettes = Array.from({ length: MAX_OFFSETS + 1 }, (_, index) => makeRosette(seed, index));
  return deepFreeze({
    schemaVersion: 1,
    kind: MODEL_KIND,
    species: SIPHILITICA_PROFILE.species,
    cultivar: SIPHILITICA_PROFILE.cultivar,
    seed: String(seed),
    maxYears,
    metresPerUnit: SIPHILITICA_PROFILE.metresPerUnit,
    vigor,
    sizeFactor,
    counts,
    shoots,
    rosettes,
  });
}

function plantMode(phenology, ageYears) {
  const day = phenology.dayOfYear;
  if (day < phenology.calendar.stemBreakEnd) {
    return ageYears > 0 && phenology.standingDryVisibility > 0.01 ? 'previous-dry' : 'dormant';
  }
  if (day >= phenology.calendar.dryFull) return 'current-dry';
  return 'current';
}

function overwinterWeathering(phenology) {
  const { dayOfYear: day, calendar } = phenology;
  const elapsed = day >= calendar.dryFull ? day - calendar.dryFull : day + 365 - calendar.dryFull;
  return clamp01(elapsed / 120);
}

const crownRadiusAt = (age) => sampleAnchors(ARCH.crownRadiusAnchorsM, ageIndex(age));

function transformMain(axis, root, stemScale) {
  const points = axis.points.map((p) => add(root, vector(p.x * stemScale, p.y * stemScale, p.z * stemScale)));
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

/** Stem leaves fall from 25 October to 30 November, lowest first. */
function leafDropDay(leaf, calendar) {
  const order = 0.6 * clamp01(leaf.fraction / LEAF.leavesUpToShare) + 0.4 * leaf.dropOrder;
  return calendar.leafFallStart + order * (calendar.leafFallEnd - calendar.leafFallStart) + leaf.dropJitter;
}

function leafLengthAtAge(leaf, age) {
  return leaf.lengthM * lerp(0.7, 1, clamp01(sampleAnchors(ARCH.stemHeightScaleAnchors, ageIndex(age))));
}

function evaluateStandingLeaf(leaf, ctx) {
  const { mode, axisMap, phenology, cohortAge, stemGrowth, leafExpansion, dropDay, day, seed } = ctx;
  const axis = axisMap.get(leaf.axisId);
  if (!axis || day >= dropDay) return null;
  const dead = mode === 'current-dry';
  const local = dead ? 1 : clamp01(0.2 + (stemGrowth - 0.7 * leaf.fraction) / 0.35);
  const expansion = dead ? 1 : smoothstep01(Math.min(leafExpansion, local));
  if (expansion <= 0.01) return null;
  const position = pointAlong(axis.points, leaf.parentU);
  const { direction, normal } = leafFrame(leaf.azimuth, leaf.elevation);
  const yellow = progress(day, dropDay - 10, dropDay);
  const droop = smoothstep01(yellow) * 0.5;
  const hanging = normalize(add(scale(leafFrame(leaf.azimuth, 0).outward, 0.5), vector(0, -0.8, 0)));
  const length = leafLengthAtAge(leaf, cohortAge) * lerp(0.15, 1, expansion) * (1 - 0.1 * droop);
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
    // Young leaves are yellow-green; they darken as they expand and yellow before they fall.
    newGrowth: 1 - expansion,
    autumnProgress: phenology.autumnProgress,
    senescence: yellow,
    winterForm: 0,
    tuft: 0,
    seed,
  };
}

/** A fallen leaf lying nearly flat within the plant's spread. Never tidied. */
function evaluateLitterLeaf(leaf, ctx) {
  if (LEAF.leafLitterDecomposition === 'fast') return null;
  const { litterAge, seed, previous } = ctx;
  const around = keyedRandom(seed, leaf.id, 'litter-around') * Math.PI * 2;
  const reach = crownRadiusAt(litterAge) + 0.1;
  const radius = Math.max(0.02, reach - 0.03) * Math.sqrt(keyedRandom(seed, leaf.id, 'litter-radius'));
  const azimuth = keyedRandom(seed, leaf.id, 'litter-azimuth') * Math.PI * 2;
  const full = leafLengthAtAge(leaf, litterAge) * LEAF.litterScale;
  const lengthM = Math.min(full, Math.max(0.03, reach - radius));
  const { direction, normal } = leafFrame(azimuth, 0.03);
  return {
    id: previous ? `${leaf.id}:previous` : leaf.id,
    visible: true,
    kind: 'stem',
    litter: true,
    position: vector(Math.cos(around) * radius, 0.004 + 0.008 * keyedRandom(seed, leaf.id, 'litter-height'), Math.sin(around) * radius),
    direction,
    normal,
    roll: leaf.roll,
    fraction: 0,
    lengthM,
    widthM: lengthM * LEAF.widthToLength * LEAF_CARD_ASPECT * 1.2,
    newGrowth: 0,
    autumnProgress: previous ? 1 : ctx.autumnProgress,
    senescence: 1,
    winterForm: 0,
    tuft: 0,
    seed,
  };
}

/** Rosette leaves: low, evergreen, narrower and darker in winter. */
function evaluateRosettes(model, ageYears, phenology, seed) {
  const leaves = [];
  const day = phenology.dayOfYear;
  const crown = crownRadiusAt(ageYears);
  // This year's leaves are in summer form from the start and only turn to winter form in autumn.
  const wNew = day < phenology.calendar.foliageFullExpansion ? 0 : phenology.winterFormProgress;
  const offsetCount = model.counts.offsets[ageYears] ?? 0;
  const { calendar } = phenology;
  // New spring leaves are yellow-green and darken as the rosette fills out.
  const flush =
    day >= phenology.calendar.emergenceStart && day < phenology.calendar.foliageFullExpansion
      ? 1 - progress(day, phenology.calendar.emergenceStart, phenology.calendar.foliageFullExpansion)
      : 0;
  for (const rosette of model.rosettes) {
    if (rosette.index > offsetCount) continue;
    let radialCentre = 0;
    let centre = vector(0, 0, 0);
    if (rosette.index > 0) {
      radialCentre = Math.max(0.045, crown * rosette.distanceShare + 0.03);
      centre = vector(Math.cos(rosette.azimuth) * radialCentre, 0, Math.sin(rosette.azimuth) * radialCentre);
    }
    // The plug: a rosette 1.4 in across rising to 6.3 in by autumn, 14 to 20 broad young leaves
    // held a little off the ground.
    let plugLength = null;
    let plugCount = rosette.index === 0 ? (ageYears >= 4 ? OLD_MAIN_ROSETTE_LEAVES : GROWN_MAIN_ROSETTE_LEAVES) : rosette.leaves.length;
    if (ageYears === 0) {
      const grown = progress(day, 110, 290);
      const diameter = lerp(0.035, 0.16, Math.pow(grown, 0.6));
      plugLength = (diameter / 2) * 0.95;
      plugCount = Math.round(lerp(14, 20, grown));
    }
    // A young plug's leaves spring from a smaller crown.
    const reachScale = plugLength !== null ? Math.min(1, plugLength / 0.095) : 1;
    const emerge = progress(day, calendar.emergenceStart, calendar.foliageFullExpansion);
    for (const leaf of rosette.leaves) {
      if (leaf.rank >= plugCount) continue;
      const { outward, direction, normal } = leafFrame(
        leaf.azimuth,
        plugLength !== null ? Math.min(0.9, leaf.elevation + 0.35) : leaf.elevation,
      );
      const place = (id, length, widthRatio, newGrowth, winterForm) => {
        if (length < 0.006) return;
        leaves.push({
          id,
          visible: true,
          kind: 'basal',
          litter: false,
          position: vector(centre.x + outward.x * leaf.reach * reachScale, 0.022, centre.z + outward.z * leaf.reach * reachScale),
          direction,
          normal,
          roll: leaf.roll,
          fraction: 0,
          lengthM: length,
          widthM: length * widthRatio * LEAF_CARD_ASPECT,
          newGrowth,
          autumnProgress: 0,
          senescence: 0,
          winterForm,
          tuft: 1,
          seed,
        });
      };
      if (plugLength !== null) {
        // Broad blades, light yellow-green when young, darkening through the season.
        place(
          leaf.id,
          plugLength * leaf.sizeFactor,
          Math.min(0.45, LEAF.widthToLength * 1.35),
          0.85 * (1 - progress(day, 110, 290)) + 0.2,
          0,
        );
        continue;
      }
      const grownLength = LEAF.basalLengthM * leaf.sizeFactor * rosette.sizeShare * (ageYears === 1 ? 0.9 : 1);
      // The overwintered leaves lie in winter form until spring emergence, then go over the
      // emergence window, each on its own day; the year's new leaves grow from the crown.
      const goneBy = calendar.emergenceStart + 8 + 17 * keyedRandom(seed, leaf.id, 'rosette-old-gone');
      if (ageYears >= 1 && day < goneBy) {
        const fade = day < calendar.emergenceStart ? 1 : 1 - progress(day, calendar.emergenceStart, goneBy);
        place(leaf.id, grownLength * LEAF.winterLengthShare * Math.max(fade, 0.01), WINTER_WIDTH_RATIO, 0, 1);
      }
      if (day >= calendar.emergenceStart || ageYears === 0) {
        const grow = smoothstep01(emerge);
        place(`${leaf.id}:new`, grownLength * lerp(0.12, 1, grow) * lerp(1, LEAF.winterLengthShare, wNew), lerp(LEAF.widthToLength, WINTER_WIDTH_RATIO, wNew), flush, wNew);
      }
    }
  }
  return leaves;
}

function spikeFlowerState(spike, flowerIndex, day, dryMode, weathering, seed, startDay, spanDays, count) {
  if (dryMode) {
    const retained = keyedRandom(seed, spike.id, flowerIndex, 'retain') > 0.5 * weathering;
    return retained ? { stage: 'capsule', openProgress: 1, rayVisibility: 0, fade: 1, maturity: 1, weathering } : null;
  }
  const n = count;
  const t =
    startDay +
    spanDays * (flowerIndex / Math.max(1, n - 1)) +
    randomRange(seed, [spike.id, flowerIndex, 'jitter'], -0.4, 0.4);
  // Longer open periods: a share of the upper flowers stay open for 10 to 24 extra days, which
  // carries a thin tail of open flowers into late September and October without holding any
  // flower in bud.
  const s = flowerIndex / Math.max(1, n - 1);
  const longer = keyedRandom(seed, spike.id, flowerIndex, 'long') < LONG_OPEN_SHARE * s * s;
  const extra = longer ? LONG_OPEN_EXTRA[0] + (LONG_OPEN_EXTRA[1] - LONG_OPEN_EXTRA[0]) * keyedRandom(seed, spike.id, flowerIndex, 'long-days') : 0;
  // None stays open past mid October: the longer periods end by day 289.
  const closes = Math.min(t + spike.openDays + extra, Math.max(t + spike.openDays, LAST_OPEN_DAY));
  const spent = closes + spike.fadeDays;
  if (day < t - BUD_LEAD_DAYS) return { stage: 'hidden' };
  if (day < t) return { stage: 'bud', openProgress: 0, rayVisibility: 0, fade: 0, maturity: 0, weathering: 0, t };
  if (day < closes) {
    const unfold = progress(day, t, t + UNFOLD_DAYS);
    return { stage: unfold < 1 ? 'opening' : 'open', openProgress: unfold, rayVisibility: unfold, fade: 0, maturity: 0, weathering: 0, t };
  }
  if (day < spent) {
    const fade = progress(day, closes, spent);
    return { stage: 'faded', openProgress: 1, rayVisibility: lerp(0.8, 0.35, smoothstep01(fade)), fade, maturity: 0, weathering: 0, t };
  }
  return { stage: 'capsule', openProgress: 1, rayVisibility: 0, fade: 1, maturity: progress(day, spent, spent + CAPSULE_RIPEN_DAYS), weathering: 0, t };
}

function perpendicularFrame(tangent) {
  const ref = Math.abs(tangent.x) < 0.9 ? vector(1, 0, 0) : vector(0, 0, 1);
  const e1 = normalize(cross(tangent, ref));
  const e2 = normalize(cross(tangent, e1));
  return { e1, e2 };
}

/**
 * A late side spike is not drawn at all until a few days before its first flower opens, so none of
 * its flowers is a bud on the peak day; the rest of the spikes are always on their stems.
 */
function spikeShown(spike, shiftedDay, dryMode) {
  return !spike.late || dryMode || shiftedDay >= spike.startDay - LATE_APPEAR_DAYS;
}

/** Flowers (and the tip ball) of one spike on its axis, at one day. */
function evaluateSpike(spike, axis, ctx) {
  const { day, dryMode, weathering, seed, shiftDays, ballVisible, lateralGrowth } = ctx;
  const flowers = [];
  const counts = { hidden: 0, bud: 0, open: 0, faded: 0, capsule: 0 };
  const n = spike.flowerCount;
  const startDay = spike.startDay;
  const spanDays = spike.spanDays;
  const uTop = 1 - 0.025;
  const shifted = day - shiftDays;
  /** A short pedicel: the flower's base stands this far off the stem axis (research: 0.1 to 0.4 in). */
  const radiusStem = 0.0052;
  if (!spikeShown(spike, shifted, dryMode)) return { flowers, counts: { ...counts, ball: 0 } };
  for (let i = 0; i < n; i += 1) {
    const state = spikeFlowerState(spike, i, shifted, dryMode, weathering, seed, startDay, spanDays, n);
    if (!state) continue;
    if (state.stage === 'hidden') {
      counts.hidden += 1;
      continue;
    }
    const u = spike.u0 + (uTop - spike.u0) * (i / Math.max(1, n - 1));
    const s = i / Math.max(1, n - 1);
    const tangent = tangentAlong(axis.points, u);
    const { e1, e2 } = perpendicularFrame(tangent);
    const phi = i * GOLDEN_ANGLE + spike.spin;
    const radial = add(scale(e1, Math.cos(phi)), scale(e2, Math.sin(phi)));
    const theta = (lerp(62, 40, Math.pow(s, 1.2)) + randomRange(seed, [spike.id, i, 'theta'], -6, 6)) * DEG;
    const direction = normalize(add(scale(radial, Math.sin(theta)), scale(tangent, Math.cos(theta))));
    const position = add(pointAlong(axis.points, u), scale(radial, radiusStem));
    const sizeScale = lerp(1.07, 0.92, Math.pow(s, 1.3)) * randomRange(seed, [spike.id, i, 'size'], 0.97, 1.03);
    const key = state.stage === 'opening' ? 'open' : state.stage;
    counts[key] += 1;
    flowers.push({
      id: `${spike.id}:flower:${String(i).padStart(2, '0')}`,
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
    });
  }
  // The tip ball: up to two green bracted buds on the stem tip for the flowers still hidden.
  let ballBuds = 0;
  if (ballVisible && !dryMode && counts.hidden > 0) {
    const tip = axis.points.at(-1);
    const tangent = tangentAlong(axis.points, 1);
    const { e1, e2 } = perpendicularFrame(tangent);
    ballBuds = Math.min(SPIKE.ballBudsMax, counts.hidden);
    const grow = lateralGrowth;
    const big = lerp(0.7, 1.15, clamp01(counts.hidden / Math.max(1, n * 0.5)));
    for (let k = 0; k < ballBuds; k += 1) {
      const a = k * GOLDEN_ANGLE * 2 + spike.spin;
      const radial = add(scale(e1, Math.cos(a)), scale(e2, Math.sin(a)));
      const lean = k === 0 ? 0 : 0.55;
      const direction = normalize(add(scale(tangent, Math.cos(lean)), scale(radial, Math.sin(lean))));
      flowers.push({
        id: `${spike.id}:ball:${k}`,
        headId: spike.id,
        axisId: spike.axisId,
        index: -1 - k,
        ball: true,
        visible: true,
        position: add(add(tip, scale(tangent, -0.006 + 0.002 * k)), scale(radial, k === 0 ? 0 : 0.003)),
        direction,
        tangent,
        sizeScale: big * grow,
        spin: 0,
        stage: 'bud',
        openProgress: 0,
        rayVisibility: 0,
        fade: 0,
        maturity: 0,
        weathering: 0,
      });
    }
  }
  counts.ball = ballBuds;
  return { flowers, counts };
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
    const tip = add(f.position, scale(f.direction, 0.03));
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
    headZoneFraction: flowers.length ? (highest - lowest) / heightM : null,
  };
}

/** Mean chord tilt of the standing stems, in degrees. */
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

/** Evaluate the immutable clump at one age and calendar day. */
export function evaluateSiphiliticaModel(
  model,
  { ageYears = 0, dayOfYear = 228, events = [], seasonProfile = 'typical', offsetDays = 0 } = {},
) {
  if (!model || model.kind !== MODEL_KIND) {
    throw new TypeError('Expected a model returned by createSiphiliticaModel');
  }
  if (!Number.isInteger(ageYears) || ageYears < 0 || ageYears > model.maxYears) {
    throw new RangeError(`ageYears must be an integer between 0 and ${model.maxYears}`);
  }
  if (!Array.isArray(events)) throw new TypeError('events must be an array');
  if (events.length > 0) {
    throw new RangeError('Great blue lobelia exposes no care events; the winter stand and spring breakdown are part of its calendar.');
  }
  const seed = model.seed;
  const phenology = getSiphiliticaPhenology(dayOfYear, { seasonProfile, offsetDays });
  const { calendar } = phenology;
  const day = phenology.dayOfYear;
  const mode = plantMode(phenology, ageYears);
  const cohortAge = mode === 'previous-dry' ? Math.max(0, ageYears - 1) : ageYears;
  const dryMode = mode === 'previous-dry' || mode === 'current-dry';
  const weathering = dryMode ? overwinterWeathering(phenology) : 0;
  const ageScale = sampleAnchors(ARCH.stemHeightScaleAnchors, ageIndex(cohortAge));
  const crown = crownRadiusAt(cohortAge);
  const stemGrowth = dryMode ? 1 : mode === 'current' ? smoothstep01(phenology.stemGrowthProgress) : 0;
  const emergence = mode === 'current' ? smoothstep01(phenology.emergenceProgress * 4) : 1;
  const primaryGrowth = dryMode ? 1 : Math.max(stemGrowth, 0.06 * emergence);
  const lateralGrowth = dryMode ? 1 : smoothstep01(progress(stemGrowth, 0.55, 1));
  const stemCount = model.counts.stems[cohortAge] ?? 0;
  const active = mode === 'dormant' ? [] : model.shoots.filter((s) => s.sequence < stemCount);

  const axes = [];
  const axisMap = new Map();
  for (const shoot of active) {
    if (mode === 'previous-dry' && keyedRandom(seed, shoot.id, 'stem-break-order') >= phenology.standingDryVisibility) continue;
    const root = scale(shoot.unitRoot, crown);
    const main = transformMain(shoot.axes[0], root, ageScale * primaryGrowth);
    Object.assign(main, {
      visible: true,
      cohort: dryMode ? 'dry' : 'current',
      weathering,
      radiusScale: lerp(0.6, 1, ageScale) * lerp(0.6, 1, primaryGrowth),
    });
    axes.push(main);
    axisMap.set(main.id, main);
    for (const branch of shoot.axes.slice(1)) {
      if (sideChance(cohortAge, branch.slot) <= 0 || keyedRandom(seed, shoot.id, 'side-rank', branch.slot) >= sideChance(cohortAge, branch.slot)) continue;
      if (lateralGrowth <= 0.002) continue;
      const branchSpike = shoot.spikes.find((k) => k.axisId === branch.id);
      if (branchSpike && !spikeShown(branchSpike, day - phenology.shiftDays, dryMode)) continue;
      const parent = axisMap.get(branch.parentAxisId);
      if (!parent) continue;
      const lateral = transformBranch(branch, parent, ageScale * lateralGrowth);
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

  // Leaves: this year's standing and fallen, last year's litter, and the evergreen rosettes.
  const leaves = [];
  const leafExpansion = Math.max(phenology.leafProgress, phenology.emergenceProgress * 0.8);
  const nodeCount = Math.round(sampleAnchors(ARCH.leavesPerStemAnchors, ageIndex(ageYears)));
  const previousAge = ageYears - 1;
  const previousCount = previousAge >= 0 ? (model.counts.stems[previousAge] ?? 0) : 0;
  const previousNodes = previousAge >= 0 ? Math.round(sampleAnchors(ARCH.leavesPerStemAnchors, ageIndex(previousAge))) : 0;
  for (const shoot of model.shoots) {
    for (const leaf of shoot.leaves) {
      const dropDay = leafDropDay(leaf, calendar);
      if (mode !== 'previous-dry' && mode !== 'dormant' && shoot.sequence < model.counts.stems[ageYears] && leaf.rank < nodeCount) {
        const standing = evaluateStandingLeaf(leaf, {
          mode,
          axisMap,
          phenology,
          cohortAge: ageYears,
          stemGrowth: Math.max(stemGrowth, 0.1 * emergence),
          leafExpansion,
          dropDay,
          day,
          seed,
        });
        if (standing) leaves.push(standing);
        else if (day >= dropDay && day >= calendar.leafFallStart - 10) {
          const fallen = evaluateLitterLeaf(leaf, { litterAge: ageYears, seed, previous: false, autumnProgress: phenology.autumnProgress });
          if (fallen) leaves.push(fallen);
        }
      }
      if (
        previousAge >= 0 &&
        shoot.sequence < previousCount &&
        leaf.rank < previousNodes &&
        (day < calendar.emergenceStart || keyedRandom(seed, leaf.id, 'litter-cover') * 20 + calendar.emergenceStart > day)
      ) {
        const fallen = evaluateLitterLeaf(leaf, { litterAge: previousAge, seed, previous: true, autumnProgress: 1 });
        if (fallen) leaves.push(fallen);
      }
    }
  }
  leaves.push(...evaluateRosettes(model, ageYears, phenology, seed));

  // Spikes and their flowers.
  const heads = [];
  const flowers = [];
  const ballVisible = !dryMode && day >= calendar.budStart;
  const counts = { hidden: 0, bud: 0, open: 0, faded: 0, capsule: 0, ball: 0 };
  for (const shoot of active) {
    for (const spike of shoot.spikes) {
      const axis = axisMap.get(spike.axisId);
      if (!axis) continue;
      const evaluated = evaluateSpike(spike, axis, {
        day,
        dryMode,
        weathering,
        seed,
        calendar,
        shiftDays: phenology.shiftDays,
        ballVisible,
        lateralGrowth: spike.lateral ? lateralGrowth : Math.max(0.4, smoothstep01(progress(day, calendar.budStart, calendar.budStart + 25))),
      });
      const c = evaluated.counts;
      const anyFlower = evaluated.flowers.length > 0;
      if (!anyFlower && !(ballVisible && c.hidden > 0)) continue;
      for (const key of Object.keys(counts)) counts[key] += c[key] ?? 0;
      const tip = axis.points.at(-1);
      const direction = tangentAlong(axis.points, 1);
      let stage;
      if (dryMode) stage = 'winter';
      else if (c.open > 0) stage = 'open';
      else if (c.faded > 0) stage = 'faded';
      else if (c.capsule > 0 && c.bud + c.hidden === 0) stage = 'seed';
      else stage = 'bud';
      heads.push({
        id: spike.id,
        axisId: spike.axisId,
        stemId: spike.stemId,
        lateral: spike.lateral,
        visible: true,
        position: tip,
        direction,
        stage,
        flowerCount: spike.flowerCount,
        openFlowers: c.open,
        spin: spike.spin,
      });
      flowers.push(...evaluated.flowers);
    }
  }

  const visibleStems = axes.filter((a) => a.kind === 'main').length;
  // Every flower not yet open counts as a bud, whether drawn as a dark bud, one of the two tip-ball
  // buds, or hidden inside the ball; capsules and faded flowers are not counted.
  const budFlowers = counts.bud + counts.hidden;
  const openFlowers = flowers.filter((f) => f.stage === 'open' || f.stage === 'opening').length;
  const rosetteCount = 1 + (model.counts.offsets[ageYears] ?? 0);
  const stats = {
    visibleShoots: visibleStems,
    visibleStems,
    visibleAxes: axes.length,
    visibleLeaves: leaves.length,
    visibleBasalLeaves: leaves.filter((l) => l.kind === 'basal').length,
    visibleLitterLeaves: leaves.filter((l) => l.litter).length,
    visibleRosettes: rosetteCount,
    visibleOffsetRosettes: rosetteCount - 1,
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
    crown: { radiusM: crownRadiusAt(ageYears), shootSites: active.length },
    dimensions: dimensionsFor(axes, leaves, flowers),
    phenology,
    careHints: getSiphiliticaCareHints(day, { seasonProfile, offsetDays }),
    provenance: {
      observedDisplay: SIPHILITICA_PROFILE.flowering.observedDisplay,
      sources: SIPHILITICA_SOURCES,
      rendererAssumptions: SIPHILITICA_RENDER_ASSUMPTIONS,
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
