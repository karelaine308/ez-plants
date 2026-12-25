import { keyedRandom, keyedRange as randomRange } from '../../keyed-random.js';
import {
  add,
  clamp01,
  cross,
  deepFreeze,
  lerp,
  normalize,
  progress,
  sampleAnchors,
  scale,
  smoothstep01,
  subtract,
  vector,
} from '../../model-math.js';
import { getNemoralisCareHints, getNemoralisPhenology } from './phenology.js';
import { NEMORALIS_PROFILE, NEMORALIS_RENDER_ASSUMPTIONS, NEMORALIS_SOURCES } from './nemoralis.js';

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const UP = vector(0, 1, 0);
const DEG = Math.PI / 180;
const MODEL_KIND = 'solidago-nemoralis-growth-model';
const ARCH = NEMORALIS_PROFILE.architecture;
const STEM = NEMORALIS_PROFILE.stem;
const LEAF = NEMORALIS_PROFILE.leaf;
const HEAD = NEMORALIS_PROFILE.head;
const MATURE_AGE = ARCH.matureAge;
const LEAF_CARD_ASPECT = 1.3;
const LOWER = STEM.lowerSections;
const ARC = STEM.arcSections;
/** Fallen leaves lie on the ground: a hair above it, pitched 1 degree, barely rolled. */
const LITTER_HEIGHT_M = 0.003;
const LITTER_PITCH = 0.02;
const LITTER_ROLL_SHARE = 0.25;
/** First side-branch position that lies above the split of a branching panicle. */
const SPRAY_FIRST_POSITION = 8;

/**
 * The order side branches come into being along the panicle (position 0 is
 * the lowest, 15 the tip), so any prefix of it is spread along the whole
 * panicle with the tip always present.
 */
const BRANCH_ORDER = Object.freeze([15, 8, 3, 11, 0, 6, 13, 4, 9, 1, 14, 7, 2, 10, 5, 12]);
/** Mean day a mature cluster opens: the open share peaks 12 days later, on day 255 (assumed). */
const OPEN_MEAN_DAY = 243;
const BLOOM_SHIFT_ANCHORS = [[0, 8], [1, 2], [2, 0], [50, 0]];
/** Days between the lowest and the highest cluster of one panicle opening (assumed). */
const SWEEP_DAYS = 10;
const BUD_LEAD_DAYS = 22;
const OPENING_DAYS = 3;
const FADE_DAYS = 7;
const FLUFF_DAYS = 10;
const OPEN_DURATION_ANCHORS = [[0, 36], [1, 29], [2, 24], [3, 22], [50, 22]];
/** Late clusters open between these days (to about 10 November). */
const LATE_OPEN_FROM = 268;
const LATE_OPEN_SPAN = 18;
/** The late clusters are the outermost branch ranks, about a seventh of a panicle (assumed). */
const LATE_FROM_RANK = 10;
/** Late clusters stay open longer and show colour only a few days before opening (assumed). */
const LATE_OPEN_DURATION = 38;
const LATE_BUD_LEAD_DAYS = 5;
/** Share of fluffy clusters lost per day after the dry stand begins (assumed). */
const FLUFF_LOSS_PER_DAY = 0.0062;
const STUB_HEIGHT_M = 0.05;

const ageIndex = (age) => Math.min(age, MATURE_AGE);

/** Stems alive at one age: a step table, the owner table to age 5 and the assumed thinning after. */
export function stemCountAtAge(age) {
  let count = ARCH.stemCountSteps[0][1];
  for (const [from, stems] of ARCH.stemCountSteps) if (age >= from) count = stems;
  return count;
}

const firstAge = (test, maxYears) => {
  for (let age = 0; age <= maxYears; age += 1) if (test(age)) return age;
  return Infinity;
};

/** Heading (degrees from vertical) and azimuth to a unit direction. */
const direction = (phi, theta) => vector(Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta));

/**
 * One stem: a nearly straight, slightly leaning lower stem, then a smooth hook
 * through the panicle zone that turns the stem a quarter to a half turn with
 * the tip nodding (owner photographs). Authored at mature size from the root.
 */
/** The arc of a stem relative to its start: `ARC` sections turning through `turn` (radians). */
function arcRelative({ leanAz, hookAz, lean1 }, panicleLenM, turn) {
  const arc = [vector(0, 0, 0)];
  const ds = panicleLenM / ARC;
  for (let i = 0; i < ARC; i += 1) {
    const u = (i + 0.5) / ARC;
    const phi = lean1 + turn * Math.pow(u, 1.6);
    const theta = lerp(leanAz, hookAz, smoothstep01(u));
    arc.push(add(arc[i], scale(direction(phi, theta), ds)));
  }
  return arc;
}

/** How much of its full hook a stem of this height share carries (young, short stems nod less). */
function hookShare(heightScale) {
  const t = clamp01((heightScale - 0.6) / 0.4);
  return lerp(ARCH.hookTurnYoungShare, 1, t * t);
}

/**
 * The limbs of a branching panicle, relative to the split point: each leaves
 * the arch at the split, fans to its own side and nods a little further over.
 */
function sprayLimbsRelative(spec, limb, panicleLenM, turn) {
  const phi0 = spec.lean1 + turn * Math.pow(ARCH.spraySplitU, 1.6);
  const theta0 = lerp(spec.leanAz, spec.hookAz, smoothstep01(ARCH.spraySplitU)) + limb.fan;
  const sections = 3;
  const ds = (panicleLenM * (1 - ARCH.spraySplitU) * limb.lengthFactor) / sections;
  const points = [vector(0, 0, 0)];
  for (let i = 0; i < sections; i += 1) {
    const phi = phi0 + turn * limb.nod * Math.pow((i + 0.5) / sections, 1.3);
    points.push(add(points[i], scale(direction(phi, theta0), ds)));
  }
  return points;
}

function buildStemPath({ seed, id, root, leanAz, hookAz, heightM, panicleLenM, lean0, turn }) {
  const lean1 = lean0 + 3 * DEG;
  const lowerHeadings = [];
  for (let i = 0; i < LOWER; i += 1) {
    lowerHeadings.push(lerp(lean0, lean1, (i + 0.5) / LOWER) + randomRange(seed, [id, 'low', i], -1, 1) * DEG);
  }
  const meanCos = lowerHeadings.reduce((sum, phi) => sum + Math.cos(phi), 0) / LOWER;
  // Arc relative to its start, at mature length.
  const arc = arcRelative({ leanAz, hookAz, lean1 }, panicleLenM, turn);
  const arcRise = Math.max(...arc.map((p) => p.y));
  const lowerLength = Math.max(0.3 * heightM, (heightM - arcRise) / meanCos);
  const points = [root];
  for (let i = 0; i < LOWER; i += 1) {
    points.push(add(points[i], scale(direction(lowerHeadings[i], leanAz), lowerLength / LOWER)));
  }
  const top = points[LOWER];
  for (let i = 1; i <= ARC; i += 1) points.push(add(top, arc[i]));
  const radius0 = randomRange(seed, [id, 'radius'], ...STEM.baseRadiusM);
  const radii = points.map((_, i) => lerp(radius0, STEM.tipRadiusM, i / (points.length - 1)));
  return { points, radii, arcRise, lowerRise: top.y - root.y, arcSpec: { leanAz, hookAz, lean1, turn } };
}

function makeLeaf(seed, { id, axisId, x, fraction, birthAgeYears, azimuth, lengthM, elevation, small = false, bareShare = STEM.bareShare }) {
  return {
    id,
    kind: 'stem',
    axisId,
    x,
    fraction,
    birthAgeYears,
    azimuth,
    elevation,
    lengthM,
    small,
    bareShare,
    roll: randomRange(seed, [id, 'roll'], -0.3, 0.3),
    dropOrder: keyedRandom(seed, id, 'drop-order'),
    dropJitter: randomRange(seed, [id, 'drop-jitter'], 0.85, 1.15),
    retained: keyedRandom(seed, id, 'retained') < LEAF.retainedShare,
  };
}

function makeStem(seed, sequence, ctx) {
  const id = `nemoralis:stem:${String(sequence).padStart(2, '0')}`;
  const birthAgeYears = ARCH.stemBirthAges[sequence];
  const radialFraction = ARCH.stemRadialFractions[sequence];
  const azimuth = sequence * GOLDEN_ANGLE + randomRange(seed, [id, 'azimuth'], -0.25, 0.25);
  const rootRadius = ARCH.matureCrownRadiusM * radialFraction;
  const root = vector(Math.cos(azimuth) * rootRadius, 0, Math.sin(azimuth) * rootRadius);
  // Each stem leans outward in its own direction, the edge stems most.
  const leanAz = azimuth + randomRange(seed, [id, 'lean-azimuth'], -0.4, 0.4);
  const hookAz = leanAz + randomRange(seed, [id, 'hook-azimuth'], -2.2, 2.2);
  const lean0 = (lerp(ARCH.leanBaseDegrees[0], ARCH.leanBaseDegrees[1], radialFraction) + randomRange(seed, [id, 'lean-jitter'], -1.5, 1.5)) * DEG;
  const turn = randomRange(seed, [id, 'turn'], ...ARCH.hookTurnDegrees) * DEG;
  // The centre stands a little taller than the edge, so the top is a low dome.
  const heightM =
    STEM.stemMaxHeightM *
    randomRange(seed, [id, 'height'], ...STEM.heightShare) *
    (1 - 0.08 * radialFraction * radialFraction);
  const matureLength = sampleAnchors(ARCH.panicleLengthAnchorsM, MATURE_AGE);
  const grown = buildStemPath({ seed, id, root, leanAz, hookAz, heightM, panicleLenM: matureLength, lean0, turn });
  const mainId = `${id}:axis:main`;
  const main = {
    id: mainId,
    shootId: id,
    shootRoot: root,
    kind: 'main',
    birthAgeYears,
    parentAxisId: null,
    parentU: null,
    heightM,
    lowerSections: LOWER,
    arcSections: ARC,
    arcRise: grown.arcRise,
    lowerRise: grown.lowerRise,
    leanAzimuth: leanAz,
    hookAzimuth: hookAz,
    arcSpec: grown.arcSpec,
    points: grown.points,
    radii: grown.radii,
  };

  const weight = randomRange(seed, [id, 'vigour'], 0.88, 1.12);
  const openOffset = randomRange(seed, [id, 'open-offset'], -5, 5);
  const branches = [];
  const heads = [];
  const maxYears = ctx.maxYears;
  for (let position = 0; position < STEM.branchesMax; position += 1) {
    const rank = BRANCH_ORDER.indexOf(position);
    const t = 0.05 + 0.93 * ((position + 0.5) / STEM.branchesMax);
    const branchId = `${id}:axis:branch:${position}`;
    const twigId = `${id}:axis:twig:${position}`;
    const outerBirth = firstAge((age) => sampleAnchors(ARCH.branchAnchors, ageIndex(age)) > rank, maxYears);
    const innerBirth = firstAge(
      (age) =>
        Math.round(sampleAnchors(ARCH.clusterAnchors, ageIndex(age))) - Math.round(sampleAnchors(ARCH.branchAnchors, ageIndex(age))) > rank,
      maxYears,
    );
    if (!Number.isFinite(outerBirth)) continue;
    branches.push({
      id: branchId,
      twigId,
      position,
      rank,
      t,
      roll: randomRange(seed, [branchId, 'roll'], -0.55, 0.55),
      lengthFactor: randomRange(seed, [branchId, 'length'], 0.85, 1.15),
      twigSide: keyedRandom(seed, branchId, 'twig-side') < 0.5 ? -1 : 1,
      outerBirth,
      innerBirth,
    });
    const make = (clusterId, axisId, birthAge, inner, late) => ({
      id: clusterId,
      stemId: id,
      axisId,
      branchId,
      position,
      t,
      inner,
      birthAgeYears: Math.max(birthAge, birthAgeYears),
      headCount: Math.max(3, Math.round(HEAD.headsPerCluster * ctx.headFactor * weight * randomRange(seed, [clusterId, 'heads'], 0.94, 1.06))),
      openOffset:
        openOffset +
        (t - 0.5) * SWEEP_DAYS +
        (inner ? -0.8 : 0.8) +
        randomRange(seed, [clusterId, 'open-jitter'], -2, 2),
      late,
      lateDay: LATE_OPEN_FROM + keyedRandom(seed, clusterId, 'late-day') * LATE_OPEN_SPAN,
      durationJitter: randomRange(seed, [clusterId, 'duration'], -3, 3),
      sizeScale: randomRange(seed, [clusterId, 'size'], 0.94, 1.06),
      spin: randomRange(seed, [clusterId, 'spin'], 0, Math.PI * 2),
      winterRetention: keyedRandom(seed, clusterId, 'winter-retention'),
    });
    heads.push(make(`${branchId}:head:0`, branchId, outerBirth, false, rank >= LATE_FROM_RANK));
    if (Number.isFinite(innerBirth)) heads.push(make(`${twigId}:head:0`, twigId, innerBirth, true, false));
  }

  // Stem leaves: alternate, sessile, on the lower stem; each kept by its rank so a young stem has fewer.
  const leaves = [];
  const nodes = LEAF.stemLeavesAnchors.at(-1)[1];
  for (let node = 0; node < nodes; node += 1) {
    const x = 0.05 + 0.95 * ((node + 0.5) / nodes);
    const rank = (node * 0.6180339887) % 1;
    const birth = firstAge((age) => sampleAnchors(LEAF.stemLeavesAnchors, ageIndex(age)) / nodes > rank, maxYears);
    if (!Number.isFinite(birth)) continue;
    const leafId = `${id}:leaf:${node}`;
    leaves.push(
      makeLeaf(seed, {
        id: leafId,
        axisId: mainId,
        x,
        fraction: x,
        birthAgeYears: Math.max(birth, birthAgeYears),
        azimuth: azimuth + node * GOLDEN_ANGLE + randomRange(seed, [leafId, 'azimuth'], -0.25, 0.25),
        lengthM: lerp(LEAF.lowerLengthM, LEAF.upperLengthM, Math.pow(x, 0.9)) * randomRange(seed, [leafId, 'size'], 0.85, 1.1),
        elevation: lerp(0.55, 1.15, Math.pow(x, 0.8)) + randomRange(seed, [leafId, 'elevation'], -0.12, 0.12),
      }),
    );
  }
  // Small leaf clusters in the axils of the middle and upper leaves.
  for (let k = 0; k < LEAF.axillaryLeaves; k += 1) {
    const leafId = `${id}:axil:${k}`;
    const x = 0.35 + 0.6 * ((k + 0.5) / LEAF.axillaryLeaves);
    leaves.push(
      makeLeaf(seed, {
        id: leafId,
        axisId: mainId,
        x,
        fraction: x,
        birthAgeYears: Math.max(firstAge((age) => age >= 1 + (k % 3), maxYears), birthAgeYears),
        azimuth: azimuth + (k + 0.5) * 2.3 + randomRange(seed, [leafId, 'azimuth'], -0.3, 0.3),
        lengthM: LEAF.axillaryLengthM * randomRange(seed, [leafId, 'size'], 0.8, 1.2),
        elevation: randomRange(seed, [leafId, 'elevation'], 0.7, 1.2),
        small: true,
      }),
    );
  }
  let spray = null;
  if (ctx.sprayStems.has(sequence)) {
    const count = ARCH.sprayLimbs[0] + Math.floor(keyedRandom(seed, id, 'spray-count') * (ARCH.sprayLimbs[1] - ARCH.sprayLimbs[0] + 1));
    const limbs = Array.from({ length: count }, (_, k) => ({
      id: `${id}:axis:spray:${k}`,
      // Fanned evenly about the hook direction, a little jittered.
      fan: (count === 1 ? 0 : (k / (count - 1) - 0.5) * 1.5) + randomRange(seed, [id, 'spray-fan', k], -0.12, 0.12),
      lengthFactor: randomRange(seed, [id, 'spray-length', k], 0.75, 1),
      nod: randomRange(seed, [id, 'spray-nod', k], 0.25, 0.5),
    }));
    spray = { limbs };
  }
  return { id, sequence, birthAgeYears, radialFraction, root, axes: [main], branches, leaves, heads, spray };
}

/** Build the finite all-ages clump once. */
export function createNemoralisModel({ seed = 'nemoralis-demo', maxYears = ARCH.modelHorizonYears } = {}) {
  if (!['string', 'number'].includes(typeof seed)) throw new TypeError('seed must be a string or number');
  if (!Number.isInteger(maxYears) || maxYears < 1 || maxYears > 50) {
    throw new RangeError('maxYears must be an integer from 1 to 50');
  }
  // One seed factor moves every cluster's head count together (assumed range).
  const headFactor = randomRange(seed, ['head-factor'], 0.82, 1.17);
  // Two stalks carry the branching panicle: the two with the lowest seeded draw.
  const sprayStems = new Set(
    Array.from({ length: ARCH.maximumPrimaryShoots }, (_, sequence) => sequence)
      .sort((a, b) => keyedRandom(seed, `nemoralis:stem:${a}`, 'spray-rank') - keyedRandom(seed, `nemoralis:stem:${b}`, 'spray-rank'))
      .slice(0, ARCH.sprayStems),
  );
  const ctx = { headFactor, maxYears, sprayStems };
  const shoots = [];
  for (let sequence = 0; sequence < ARCH.maximumPrimaryShoots; sequence += 1) shoots.push(makeStem(seed, sequence, ctx));
  const basalLeaves = [];
  const basalMax = ARCH.basalLeafCountAnchors.at(-1)[1];
  for (let index = 0; index < basalMax; index += 1) {
    const birth = firstAge((age) => Math.round(sampleAnchors(ARCH.basalLeafCountAnchors, ageIndex(age))) > index, maxYears);
    const id = `nemoralis:basal:${String(index).padStart(2, '0')}`;
    basalLeaves.push({
      id,
      kind: 'basal',
      birthAgeYears: birth,
      azimuth: index * GOLDEN_ANGLE + randomRange(seed, [id, 'azimuth'], -0.2, 0.2),
      root: Math.sqrt(keyedRandom(seed, id, 'root')),
      sizeFactor: randomRange(seed, [id, 'size'], 0.78, 1),
      elevationSpring: randomRange(seed, [id, 'el-spring'], 0.55, 1.05),
      elevationWinter: randomRange(seed, [id, 'el-winter'], 0.1, 0.3),
      roll: randomRange(seed, [id, 'roll'], -0.3, 0.3),
      witherJitter: randomRange(seed, [id, 'wither'], -8, 8),
    });
  }
  return deepFreeze({
    schemaVersion: 1,
    kind: MODEL_KIND,
    species: NEMORALIS_PROFILE.species,
    cultivar: NEMORALIS_PROFILE.cultivar,
    seed: String(seed),
    maxYears,
    metresPerUnit: NEMORALIS_PROFILE.metresPerUnit,
    headFactor,
    shoots,
    basalLeaves,
  });
}

/** Stems alive in one cohort year: the outer ones when the clump has thinned. */
function aliveShoots(model, cohortAge) {
  const born = model.shoots.filter((s) => s.birthAgeYears <= cohortAge);
  const count = stemCountAtAge(cohortAge);
  if (born.length <= count) return born;
  return [...born].sort((a, b) => b.radialFraction - a.radialFraction).slice(0, count);
}

/** A point on the lower stem, `x` of the way up it (0 to 1). */
function pointOnLower(points, lowerSections, x) {
  const f = clamp01(x) * lowerSections;
  const i = Math.min(lowerSections - 1, Math.floor(f));
  const t = f - i;
  return add(scale(points[i], 1 - t), scale(points[i + 1], t));
}

/** A point a fraction `u` of the way along the arc of a stem (0 at its start, 1 at the tip). */
function pointOnArc(points, lowerSections, u) {
  const arcCount = points.length - 1 - lowerSections;
  const f = clamp01(u) * arcCount;
  const i = Math.min(arcCount - 1, Math.floor(f));
  const t = f - i;
  return add(scale(points[lowerSections + i], 1 - t), scale(points[lowerSections + i + 1], t));
}

function transformPrimaryAxis(axis, crownScale, lowerScale, arcScale, growth, arcRel) {
  const root = scale(axis.shootRoot, crownScale);
  const points = [];
  for (let i = 0; i <= axis.lowerSections; i += 1) {
    points.push(add(root, scale(subtract(axis.points[i], axis.points[0]), lowerScale * growth)));
  }
  const lowerTop = points[axis.lowerSections];
  for (let i = 1; i < arcRel.length; i += 1) {
    points.push(add(lowerTop, scale(arcRel[i], arcScale * growth)));
  }
  return { ...axis, root, points };
}

/** The outer-side frame of a hooked stem at `u` along its arc: tangent, outer normal, binormal. */
function arcFrame(points, lowerSections, u, hookAzimuth) {
  const du = 0.09;
  const a = pointOnArc(points, lowerSections, Math.max(0, u - du));
  const b = pointOnArc(points, lowerSections, u);
  const c = pointOnArc(points, lowerSections, Math.min(1, u + du));
  const t0 = normalize(subtract(b, a));
  const t1 = normalize(subtract(c, b));
  const tangent = normalize(add(t0, t1));
  let outer = scale(subtract(t1, t0), -1);
  let length = Math.hypot(outer.x, outer.y, outer.z);
  if (length < 1e-4) {
    outer = vector(-Math.cos(hookAzimuth) * 0.6, 0.8, -Math.sin(hookAzimuth) * 0.6);
    length = 1;
  }
  // Keep the outer normal square to the tangent.
  const d = outer.x * tangent.x + outer.y * tangent.y + outer.z * tangent.z;
  const normal = normalize(subtract(scale(outer, 1 / length), scale(tangent, d / length)));
  return { tangent, normal, binormal: normalize(cross(tangent, normal)) };
}

const openDurationAt = (age) => sampleAnchors(OPEN_DURATION_ANCHORS, age);

/** Share of the dry stand's fluff that has blown away, 0 until the dry stand begins. */
function fluffLoss(day, calendar) {
  const elapsed = day >= calendar.dryFull ? day - calendar.dryFull : day + 365 - calendar.dryFull;
  return { loss: Math.min(1, elapsed * FLUFF_LOSS_PER_DAY), elapsed: clamp01(elapsed / 120) };
}

function headState(head, phenology, cohortAge, dryMode, previous) {
  const { calendar } = phenology;
  // Last year's stems are read in their own year's days.
  const day = previous ? phenology.dayOfYear + 365 : phenology.dayOfYear;
  const base = OPEN_MEAN_DAY + sampleAnchors(BLOOM_SHIFT_ANCHORS, cohortAge) + head.openOffset;
  const open = (head.late ? head.lateDay : base) + phenology.shiftDays;
  const closes = open + (head.late ? LATE_OPEN_DURATION : openDurationAt(cohortAge)) + head.durationJitter;
  const seedAt = closes + FADE_DAYS;
  if (day >= seedAt && (dryMode || day >= calendar.dryFull)) {
    const { loss, elapsed } = fluffLoss(phenology.dayOfYear, calendar);
    if (head.winterRetention <= loss) return { visible: false };
    return {
      visible: true,
      stage: 'winter',
      fluff: 1,
      fade: 1,
      openProgress: 1,
      visualScale: lerp(1.15, 1.02, elapsed),
      weathering: elapsed,
    };
  }
  const budStart = open - (head.late ? LATE_BUD_LEAD_DAYS : BUD_LEAD_DAYS);
  if (day < budStart) return { visible: false };
  let stage;
  if (day < open) stage = 'bud';
  else if (day < open + OPENING_DAYS) stage = 'opening';
  else if (day < closes) stage = 'open';
  else if (day < seedAt) stage = 'fading';
  else stage = 'seed';
  const budProgress = progress(day, budStart, open);
  return {
    visible: true,
    stage,
    budProgress,
    openProgress: progress(day, open, open + OPENING_DAYS),
    fade: progress(day, closes, seedAt),
    fluff: progress(day, seedAt, seedAt + FLUFF_DAYS),
    visualScale:
      stage === 'bud'
        ? lerp(0.45, 0.7, smoothstep01(budProgress))
        : stage === 'opening'
          ? lerp(0.7, 1, smoothstep01(progress(day, open, open + OPENING_DAYS)))
          : stage === 'seed'
            ? lerp(1, 1.15, smoothstep01(progress(day, seedAt, seedAt + FLUFF_DAYS)))
            : 1,
    weathering: 0,
  };
}

function leafFrame(azimuth, elevation) {
  const outward = vector(Math.cos(azimuth), 0, Math.sin(azimuth));
  const dir = normalize(add(scale(outward, Math.cos(elevation)), scale(UP, Math.sin(elevation))));
  const sideways = vector(-outward.z, 0, outward.x);
  const normal = normalize(
    vector(
      sideways.y * dir.z - sideways.z * dir.y,
      sideways.z * dir.x - sideways.x * dir.z,
      sideways.x * dir.y - sideways.y * dir.x,
    ),
  );
  return { outward, direction: dir, normal };
}

const crownScaleAt = (age) => sampleAnchors(ARCH.crownRadiusAnchorsM, ageIndex(age)) / ARCH.matureCrownRadiusM;
const stemLeafScale = (age) => sampleAnchors(LEAF.ageScaleAnchors, ageIndex(age));
const basalLeafScale = (age) => sampleAnchors(LEAF.basalAgeScaleAnchors, ageIndex(age));

/** Day (in the cohort's own year, past 365 for the winter after) a leaf lets go. */
function leafDropDay(leaf, calendar) {
  if (!leaf.small && leaf.fraction < leaf.bareShare) {
    return calendar.lowerLeafDropStart + (leaf.fraction / leaf.bareShare) * 45 * leaf.dropJitter;
  }
  if (leaf.retained) return Infinity;
  return calendar.leafFallStart + leaf.dropOrder * 50;
}

/** A leaf on a standing stem, or null if it has fallen or not yet grown. */
function evaluateStandingLeaf(leaf, ctx) {
  const { dead, axisMap, phenology, cohortAge, stemGrowth, leafExpansion, seed, dropDay, sd } = ctx;
  const axis = axisMap.get(leaf.axisId);
  if (!axis || sd >= dropDay) return null;
  const position = pointOnLower(axis.points, axis.lowerSections, leaf.x);
  const local = dead ? 1 : clamp01(0.2 + (stemGrowth - 0.55 * leaf.fraction) / 0.35);
  const expansion = dead ? 1 : smoothstep01(Math.min(leafExpansion, local));
  if (expansion <= 0.01) return null;
  const { direction: dir, normal, outward } = leafFrame(leaf.azimuth, leaf.elevation);
  const wilt = dead ? 1 : smoothstep01(phenology.wiltProgress);
  const hanging = normalize(add(scale(outward, 0.35), vector(0, -0.9, 0)));
  const length = leaf.lengthM * stemLeafScale(cohortAge) * lerp(0.15, 1, expansion) * (1 - 0.12 * wilt);
  const lowerDrop = !leaf.small && leaf.fraction < leaf.bareShare;
  return {
    id: leaf.id,
    visible: true,
    kind: 'stem',
    litter: false,
    position,
    direction: normalize(add(scale(dir, 1 - wilt), scale(hanging, wilt))),
    normal: normalize(add(scale(normal, 1 - wilt), scale(outward, wilt))),
    roll: leaf.roll,
    fraction: leaf.fraction,
    lengthM: length,
    widthM: length * LEAF.stemWidthToLength * LEAF_CARD_ASPECT * (1 - 0.4 * wilt),
    autumnProgress: dead ? 1 : lowerDrop ? 0 : phenology.autumnProgress,
    senescence: lowerDrop ? progress(sd, dropDay - 20, dropDay) : 0,
    wilt,
    young: 0,
    seed,
  };
}

/**
 * A fallen leaf lying flat inside the plant spread. It is never cleaned up:
 * it stays from its drop through winter and is covered by new growth after
 * emergence. A fast decomposer leaves no litter.
 */
function evaluateLitterLeaf(leaf, ctx) {
  if (LEAF.leafLitterDecomposition === 'fast') return null;
  const { litterAge, seed, id = leaf.id } = ctx;
  const spreadRadius = sampleAnchors(ARCH.spreadByAgeM, ageIndex(litterAge)) / 2;
  const radius = Math.max(0.015, spreadRadius - 0.04) * Math.sqrt(keyedRandom(seed, leaf.id, 'litter-radius'));
  const around = keyedRandom(seed, leaf.id, 'litter-around') * Math.PI * 2;
  const azimuth = keyedRandom(seed, leaf.id, 'litter-azimuth') * Math.PI * 2;
  const full = leaf.lengthM * stemLeafScale(litterAge) * LEAF.litterScale;
  const lengthM = Math.min(full, Math.max(0.02, spreadRadius - radius));
  const { direction: dir, normal } = leafFrame(azimuth, LITTER_PITCH);
  return {
    id,
    visible: true,
    kind: 'stem',
    litter: true,
    position: vector(Math.cos(around) * radius, LITTER_HEIGHT_M, Math.sin(around) * radius),
    direction: dir,
    normal,
    roll: leaf.roll * LITTER_ROLL_SHARE,
    fraction: 0,
    lengthM,
    widthM: lengthM * LEAF.stemWidthToLength * LEAF_CARD_ASPECT,
    autumnProgress: 1,
    senescence: 1,
    wilt: 1,
    young: 0,
    seed,
  };
}

/**
 * Basal leaf. `phase` is 'current' (this year's tuft, growing from emergence
 * and browning from October), 'litter' (last year's tuft, brown and flat) or
 * 'winter-plug' (the small tuft an age-0 plant carries before it emerges).
 */
function evaluateBasalLeaf(leaf, ctx) {
  const { phase, phenology, rosetteAge, ageYears, seed, id = leaf.id } = ctx;
  const day = phenology.dayOfYear;
  const { calendar } = phenology;
  let size;
  let senescence;
  if (phase === 'litter') {
    size = 0.92;
    senescence = 1;
  } else if (phase === 'winter-plug') {
    size = 0.35;
    senescence = 0;
  } else {
    const floor = ageYears === 0 ? 0.6 : leaf.birthAgeYears < ageYears ? 0.14 : 0.3;
    size = floor + (1 - floor) * smoothstep01(phenology.leafProgress);
    senescence = smoothstep01(
      progress(day, calendar.basalSenesceStart + leaf.witherJitter, calendar.basalSenesceEnd + leaf.witherJitter),
    );
    size *= 1 - 0.08 * senescence;
  }
  const dead = phase === 'litter' || senescence >= 0.95;
  const elevation = dead ? LITTER_PITCH : lerp(phase === 'winter-plug' ? 0.35 : leaf.elevationSpring, leaf.elevationWinter, senescence);
  const rootRadius = ARCH.matureCrownRadiusM * crownScaleAt(rosetteAge) * leaf.root;
  const { outward, direction: dir, normal } = leafFrame(leaf.azimuth, elevation);
  const lengthM = LEAF.basalLengthM * leaf.sizeFactor * size * basalLeafScale(rosetteAge);
  return {
    id,
    visible: true,
    kind: 'basal',
    litter: dead,
    position: vector(outward.x * rootRadius, dead ? LITTER_HEIGHT_M : 0.02, outward.z * rootRadius),
    direction: dir,
    normal,
    roll: dead ? leaf.roll * LITTER_ROLL_SHARE : leaf.roll,
    fraction: 0,
    lengthM,
    widthM: lengthM * LEAF.basalWidthToLength * LEAF_CARD_ASPECT,
    autumnProgress: senescence,
    senescence,
    wilt: senescence,
    // A plug's young leaves are lighter green.
    young: ageYears === 0 && phase === 'current' ? 1 - smoothstep01(progress(day, calendar.foliageFullExpansion, calendar.stemFullHeight)) * 0.6 : 0,
    seed,
  };
}

function dimensionsFor(axes, leaves, heads) {
  let heightM = 0;
  let radiusM = 0;
  let baseRadiusM = 0;
  const BASE_ZONE_M = 0.2;
  for (const axis of axes) {
    for (const p of axis.points) {
      heightM = Math.max(heightM, p.y);
      radiusM = Math.max(radiusM, Math.hypot(p.x, p.z));
      if (p.y <= BASE_ZONE_M) baseRadiusM = Math.max(baseRadiusM, Math.hypot(p.x, p.z));
    }
  }
  for (const leaf of leaves) {
    const tip = add(leaf.position, scale(leaf.direction, leaf.lengthM));
    heightM = Math.max(heightM, tip.y);
    radiusM = Math.max(radiusM, Math.hypot(tip.x, tip.z));
    if (leaf.position.y <= BASE_ZONE_M && tip.y <= BASE_ZONE_M + 0.1) {
      baseRadiusM = Math.max(baseRadiusM, Math.hypot(tip.x, tip.z));
    }
  }
  let headRadiusM = 0;
  let lowestHeadM = Infinity;
  let highestHeadM = 0;
  for (const head of heads) {
    const top = add(head.position, scale(head.direction, HEAD.clusterLengthM * head.headScale));
    heightM = Math.max(heightM, top.y);
    const reach = Math.max(Math.hypot(head.position.x, head.position.z), Math.hypot(top.x, top.z));
    radiusM = Math.max(radiusM, reach);
    headRadiusM = Math.max(headRadiusM, reach);
    lowestHeadM = Math.min(lowestHeadM, head.position.y);
    highestHeadM = Math.max(highestHeadM, top.y);
  }
  return {
    heightM,
    radiusM,
    spreadM: radiusM * 2,
    baseSpreadM: baseRadiusM * 2,
    headWidthM: headRadiusM * 2,
    lowestHeadFraction: heads.length ? lowestHeadM / heightM : null,
    headZoneFraction: heads.length ? (highestHeadM - lowestHeadM) / heightM : null,
  };
}

/** Lean of the lower stems (chord tilt from root to the top of the straight part) and of the tips, in degrees. */
function leanStats(axes) {
  const mains = axes.filter((a) => a.kind === 'main');
  if (mains.length === 0) return { degrees: 0, tipDegrees: 0, maxTipDegrees: 0 };
  const deg = (x, y, z) => (Math.atan2(Math.hypot(x, z), y) * 180) / Math.PI;
  const chords = mains.map((a) => {
    const t = a.points[a.lowerSections];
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

/** A cut stem's stub: the stem up to the cut height. */
function stubOf(main, crownScale, stubHeight = STUB_HEIGHT_M) {
  const root = scale(main.shootRoot, crownScale);
  const pts = [root];
  for (let i = 1; i <= main.lowerSections; i += 1) {
    const p = add(root, subtract(main.points[i], main.points[0]));
    const prev = pts.at(-1);
    if (p.y - root.y >= stubHeight) {
      const f = (stubHeight - (prev.y - root.y)) / Math.max(1e-9, p.y - prev.y);
      pts.push(add(prev, scale(subtract(p, prev), clamp01(f))));
      break;
    }
    pts.push(p);
  }
  const radii = pts.map((_, i) => main.radii[0] * (1 - 0.15 * i));
  return { ...main, kind: 'stub', root, points: pts, radii };
}

/** Evaluate the immutable clump at one age and calendar day. */
export function evaluateNemoralisModel(
  model,
  { ageYears = 0, dayOfYear = 255, events = [], seasonProfile = 'typical', offsetDays = 0 } = {},
) {
  if (!model || model.kind !== MODEL_KIND) {
    throw new TypeError('Expected a model returned by createNemoralisModel');
  }
  if (!Number.isInteger(ageYears) || ageYears < 0 || ageYears > model.maxYears) {
    throw new RangeError(`ageYears must be an integer between 0 and ${model.maxYears}`);
  }
  if (!Array.isArray(events)) throw new TypeError('events must be an array');
  if (events.length > 0) {
    throw new RangeError('Gray goldenrod exposes no care events; the late-winter cut and the winter stand are part of its calendar.');
  }
  const phenology = getNemoralisPhenology(dayOfYear, { seasonProfile, offsetDays });
  const { calendar } = phenology;
  const day = phenology.dayOfYear;
  const coverDays = 30;
  const previousAge = ageYears - 1;
  // previous-dry: last year's stems still stand, the owner cutting them over days 68 to 78;
  // dormant: cut, bare; current: this year's stems; current-dry: the stand after the leaves are down.
  let mode;
  if (day < calendar.cutEnd && ageYears > 0) mode = 'previous-dry';
  else if (day < calendar.emergenceStart) mode = 'dormant';
  else mode = day >= calendar.dryFull ? 'current-dry' : 'current';
  const dryMode = mode === 'previous-dry' || mode === 'current-dry';
  const cohortAge = mode === 'previous-dry' ? previousAge : ageYears;
  const heightScale = sampleAnchors(ARCH.heightScaleAnchors, ageIndex(cohortAge));
  const arcScale = sampleAnchors(ARCH.panicleLengthAnchorsM, ageIndex(cohortAge)) / sampleAnchors(ARCH.panicleLengthAnchorsM, MATURE_AGE);
  const crownScale = crownScaleAt(cohortAge);
  const stemGrowth = dryMode ? 1 : mode === 'current' ? smoothstep01(phenology.stemGrowthProgress) : 0;
  const emergence = mode === 'current' ? smoothstep01(phenology.emergenceProgress * 4) : 1;
  const growth = dryMode ? 1 : Math.max(stemGrowth, 0.1 * emergence);

  const active = mode === 'dormant' ? [] : aliveShoots(model, cohortAge);
  const axes = [];
  const axisMap = new Map();
  const headList = [];
  const dryColourWeathering = dryMode ? fluffLoss(day, calendar).elapsed : 0;
  for (const shoot of active) {
    if (mode === 'previous-dry' && keyedRandom(model.seed, shoot.id, 'cut-order') < phenology.cutProgress) {
      // Cut already: a stub stands (the cut is the owner's, the litter stays).
      const stub = stubOf(shoot.axes[0], crownScale);
      Object.assign(stub, { visible: true, cohort: 'dry', weathering: 1, radiusScale: 1 });
      axes.push(stub);
      continue;
    }
    const mainSource = shoot.axes[0];
    const heightM = mainSource.heightM * heightScale;
    const matureLength = sampleAnchors(ARCH.panicleLengthAnchorsM, MATURE_AGE);
    const turn = mainSource.arcSpec.turn * hookShare(heightScale);
    const arcRel = arcRelative(mainSource.arcSpec, matureLength, turn);
    const arcRise = Math.max(...arcRel.map((p) => p.y));
    const lowerScale = Math.max(0.15, (heightM - arcScale * arcRise) / mainSource.lowerRise);
    const main = transformPrimaryAxis(mainSource, crownScale, lowerScale, arcScale, growth, arcRel);
    const sprayed = shoot.spray !== null && cohortAge >= ARCH.sprayFromAge;
    const splitCount = Math.round(ARC * ARCH.spraySplitU);
    if (sprayed) {
      main.points = main.points.slice(0, main.lowerSections + 1 + splitCount);
      main.radii = main.radii.slice(0, main.points.length);
    }
    Object.assign(main, {
      visible: true,
      cohort: dryMode ? 'dry' : 'current',
      weathering: dryColourWeathering,
      radiusScale: lerp(0.6, 1, heightScale) * lerp(0.6, 1, growth),
    });
    axes.push(main);
    axisMap.set(main.id, main);
    const limbAxes = [];
    if (sprayed) {
      const split = main.points[main.points.length - 1];
      const splitRadius = main.radii[main.radii.length - 1];
      for (const limb of shoot.spray.limbs) {
        const rel = sprayLimbsRelative(mainSource.arcSpec, limb, matureLength, turn);
        const axis = {
          id: limb.id,
          shootId: shoot.id,
          shootRoot: main.root,
          kind: 'spray',
          birthAgeYears: ARCH.sprayFromAge,
          parentAxisId: main.id,
          parentU: ARCH.spraySplitU,
          points: rel.map((r) => add(split, scale(r, arcScale * growth))),
          radii: rel.map((_, i) => lerp(splitRadius * 0.8, STEM.tipRadiusM, i / (rel.length - 1))),
          visible: true,
          cohort: dryMode ? 'dry' : 'current',
          weathering: dryColourWeathering,
          radiusScale: main.radiusScale,
        };
        axes.push(axis);
        axisMap.set(axis.id, axis);
        limbAxes.push(axis);
      }
    }

    const lateralGrowth = dryMode ? 1 : smoothstep01(progress(stemGrowth, 0.5, 0.9));
    if (lateralGrowth <= 0.002) continue;
    const branchScale = arcScale * lateralGrowth * growth;
    const dryAxis = { visible: true, cohort: dryMode ? 'dry' : 'current', weathering: dryColourWeathering, radiusScale: 1 };
    for (const head of shoot.heads) {
      if (head.birthAgeYears > cohortAge) continue;
      const state = headState(head, phenology, cohortAge, dryMode, mode === 'previous-dry');
      if (!state.visible) continue;
      const branch = shoot.branches.find((b) => b.id === head.branchId);
      // Upper clusters of a branching panicle sit on its limbs, the rest on the arch below the split.
      let hostAxis = main;
      let hostLower = main.lowerSections;
      let hostU = sprayed ? Math.min(1, branch.t / ARCH.spraySplitU) : branch.t;
      if (sprayed && branch.t >= ARCH.spraySplitU) {
        const upper = branch.position - SPRAY_FIRST_POSITION;
        const k = limbAxes.length;
        const limbIndex = upper % k;
        const onLimb = Math.ceil((STEM.branchesMax - SPRAY_FIRST_POSITION - limbIndex) / k);
        hostAxis = limbAxes[limbIndex];
        hostLower = 0;
        hostU = 0.08 + 0.92 * ((Math.floor(upper / k) + 1) / onLimb);
      }
      const { tangent, normal, binormal } = arcFrame(hostAxis.points, hostLower, hostU, main.hookAzimuth);
      const origin = pointOnArc(hostAxis.points, hostLower, hostU);
      const lengthM = lerp(0.017, 0.005, Math.pow(branch.t, 0.9)) * branch.lengthFactor * branchScale;
      const outward = normalize(
        add(add(scale(tangent, 0.8), scale(normal, 0.6 * Math.cos(branch.roll))), scale(binormal, 0.5 * Math.sin(branch.roll))),
      );
      const branchTip = add(origin, scale(outward, lengthM));
      // The side branch is drawn whenever either of its clusters is, so a twig never floats.
      if (!axisMap.has(branch.id)) {
        const axis = {
          id: branch.id,
          shootId: shoot.id,
          shootRoot: main.root,
          kind: 'branch',
          birthAgeYears: branch.outerBirth,
          parentAxisId: hostAxis.id,
          parentU: hostU,
          points: [origin, branchTip],
          radii: [STEM.branchRadiusM, STEM.branchRadiusM * 0.6],
          ...dryAxis,
        };
        axes.push(axis);
        axisMap.set(axis.id, axis);
      }
      let clusterBase = branchTip;
      let clusterDir = normalize(add(scale(outward, 0.6), scale(tangent, 0.7)));
      if (head.inner) {
        const twigStart = add(origin, scale(outward, 0.35 * lengthM));
        const twigDir = normalize(add(add(scale(outward, 0.55), scale(tangent, 0.45)), scale(binormal, 0.5 * branch.twigSide)));
        clusterBase = add(twigStart, scale(twigDir, 0.6 * lengthM + 0.004));
        clusterDir = normalize(add(twigDir, scale(tangent, 0.3)));
        const axis = {
          id: branch.twigId,
          shootId: shoot.id,
          shootRoot: main.root,
          kind: 'twig',
          birthAgeYears: branch.innerBirth,
          parentAxisId: main.id,
          parentU: branch.t,
          points: [twigStart, clusterBase],
          radii: [STEM.branchRadiusM * 0.9, STEM.branchRadiusM * 0.55],
          ...dryAxis,
        };
        axes.push(axis);
        axisMap.set(axis.id, axis);
      }
      headList.push({
        id: head.id,
        stemId: head.stemId,
        axisId: head.inner ? branch.twigId : branch.id,
        lateral: true,
        visible: true,
        position: clusterBase,
        direction: clusterDir,
        spin: head.spin,
        headScale: head.sizeScale * (0.9 + 0.2 * Math.min(1, arcScale + 0.2)),
        headCount: head.headCount,
        ...state,
      });
    }
  }

  const leaves = [];
  const leafExpansion = Math.max(phenology.leafProgress, phenology.emergenceProgress * 0.8);
  const previousLitterAllowed = previousAge >= 0 && day < calendar.emergenceStart + coverDays;
  const coverVisible = (id) =>
    day < calendar.emergenceStart || keyedRandom(model.seed, id, 'litter-cover') * coverDays + calendar.emergenceStart > day;
  for (const shoot of model.shoots) {
    const aliveNow = mode === 'previous-dry' || mode === 'dormant' ? null : active.includes(shoot);
    const alivePrevious = previousAge >= 0 && aliveShoots(model, previousAge).includes(shoot);
    for (const leaf of shoot.leaves) {
      // This year's cohort.
      if (mode !== 'previous-dry' && mode !== 'dormant' && aliveNow && leaf.birthAgeYears <= ageYears) {
        const dropDay = leafDropDay(leaf, calendar);
        const standing = evaluateStandingLeaf(leaf, {
          dead: mode === 'current-dry',
          axisMap,
          phenology,
          cohortAge: ageYears,
          stemGrowth: Math.max(stemGrowth, 0.12 * emergence),
          leafExpansion,
          seed: model.seed,
          dropDay,
          sd: day,
        });
        if (standing) leaves.push(standing);
        else if (day >= dropDay) {
          const fallen = evaluateLitterLeaf(leaf, { litterAge: ageYears, seed: model.seed });
          if (fallen) leaves.push(fallen);
        }
      }
      // Last year's cohort: standing dead until the cut, otherwise litter until the new growth covers it.
      if (previousLitterAllowed && alivePrevious && leaf.birthAgeYears <= previousAge && coverVisible(leaf.id)) {
        const dropDay = leafDropDay(leaf, calendar);
        if (mode === 'previous-dry') {
          const stem = axisMap.get(leaf.axisId);
          if (stem) {
            const standing = evaluateStandingLeaf(leaf, {
              dead: true,
              axisMap,
              phenology,
              cohortAge: previousAge,
              stemGrowth: 1,
              leafExpansion: 1,
              seed: model.seed,
              dropDay,
              sd: day + 365,
            });
            if (standing) {
              leaves.push(standing);
              continue;
            }
          }
        }
        const fallen = evaluateLitterLeaf(leaf, { litterAge: previousAge, seed: model.seed, id: `${leaf.id}:prev` });
        if (fallen) leaves.push(fallen);
      }
    }
  }
  // Basal leaves: this year's tuft and last year's brown litter, or the small winter tuft of an age-0 plug.
  if (ageYears === 0 && day < calendar.emergenceStart) {
    for (const leaf of model.basalLeaves.slice(0, LEAF.winterTuftLeaves)) {
      leaves.push(evaluateBasalLeaf(leaf, { phase: 'winter-plug', phenology, rosetteAge: 0, ageYears, seed: model.seed }));
    }
  }
  if (day >= calendar.emergenceStart) {
    for (const leaf of model.basalLeaves) {
      if (leaf.birthAgeYears > ageYears) continue;
      leaves.push(evaluateBasalLeaf(leaf, { phase: 'current', phenology, rosetteAge: ageYears, ageYears, seed: model.seed }));
    }
  }
  if (previousAge >= 0 && previousLitterAllowed) {
    for (const leaf of model.basalLeaves) {
      if (leaf.birthAgeYears > previousAge || !coverVisible(`${leaf.id}:prev`)) continue;
      leaves.push(
        evaluateBasalLeaf(leaf, { phase: 'litter', phenology, rosetteAge: previousAge, ageYears, seed: model.seed, id: `${leaf.id}:prev` }),
      );
    }
  }

  // Cut stubs stand (not a cleanup: the owner cuts the stems and leaves the litter) until the new growth covers them.
  if (mode === 'dormant' && previousAge >= 0 && day < calendar.emergenceStart + coverDays) {
    for (const shoot of aliveShoots(model, previousAge)) {
      if (!coverVisible(`${shoot.id}:stub`)) continue;
      const stub = stubOf(shoot.axes[0], crownScaleAt(previousAge));
      Object.assign(stub, { visible: true, cohort: 'dry', weathering: 1, radiusScale: 1 });
      axes.push(stub);
    }
  }
  if (mode === 'current' && previousAge >= 0 && day < calendar.emergenceStart + coverDays) {
    for (const shoot of aliveShoots(model, previousAge)) {
      if (!coverVisible(`${shoot.id}:stub`)) continue;
      const stub = stubOf(shoot.axes[0], crownScaleAt(previousAge));
      Object.assign(stub, { id: `${stub.id}:stub`, visible: true, cohort: 'dry', weathering: 1, radiusScale: 1 });
      axes.push(stub);
    }
  }

  const sum = (list, test) => list.filter(test).reduce((total, h) => total + h.headCount, 0);
  const headStats = {
    visibleHeads: sum(headList, () => true),
    visibleHeadClusters: headList.length,
    visibleFlowers: sum(headList, (h) => h.stage === 'open' || h.stage === 'opening'),
    visibleFlowerBuds: sum(headList, (h) => h.stage === 'bud'),
    visibleBuds: sum(headList, (h) => h.stage === 'bud'),
    visibleFadedHeads: sum(headList, (h) => h.stage === 'fading'),
    visibleSeedHeads: sum(headList, (h) => h.stage === 'seed' || h.stage === 'winter'),
  };
  const visibleStems = axes.filter((a) => a.kind === 'main').length;
  const stats = {
    visibleShoots: visibleStems,
    visibleStems,
    visibleAxes: axes.length,
    visibleLeaves: leaves.length,
    visibleBasalLeaves: leaves.filter((l) => l.kind === 'basal').length,
    visibleLitterLeaves: leaves.filter((l) => l.litter).length,
    ...headStats,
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
    crown: { radiusM: sampleAnchors(ARCH.crownRadiusAnchorsM, ageIndex(cohortAge)), shootSites: active.length },
    dimensions: dimensionsFor(axes, leaves, headList),
    phenology,
    careHints: getNemoralisCareHints(day, { seasonProfile, offsetDays }),
    provenance: {
      observedDisplay: NEMORALIS_PROFILE.flowering.observedDisplay,
      sources: NEMORALIS_SOURCES,
      rendererAssumptions: NEMORALIS_RENDER_ASSUMPTIONS,
    },
    shoots: active.map((s) => ({ id: s.id, sequence: s.sequence, birthAgeYears: s.birthAgeYears })),
    axes,
    leaves,
    heads: headList,
    stats,
    appliedEvents: [],
  };
}
