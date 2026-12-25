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
import {
  getLaeveCareHints,
  getLaevePhenology,
  getNovaeAngliaeCareHints,
  getNovaeAngliaePhenology,
} from './phenology.js';
import { LAEVE_MODEL_PARAMS, LAEVE_PROFILE, LAEVE_RENDER_ASSUMPTIONS, LAEVE_SOURCES } from './laeve.js';
import {
  NOVAE_ANGLIAE_PROFILE,
  NOVAE_ANGLIAE_RENDER_ASSUMPTIONS,
  NOVAE_ANGLIAE_SOURCES,
} from './novaeangliae.js';

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const UP = vector(0, 1, 0);
const DEG = Math.PI / 180;
const MATURE_AGE = 5;
const LEAF_CARD_ASPECT = 1.3;
const ageIndex = (age) => Math.min(age, MATURE_AGE);

/**
 * The aster species in this folder share one growth model. Everything that
 * differs lives in a species bundle: its profile, calendar, sources and the
 * model parameters below. The New England aster's values are the original
 * constants of this file, unchanged.
 */
const NOVAE_MODEL_PARAMS = Object.freeze({
  speciesKey: 'novae-angliae',
  idPrefix: 'novae',
  modelKind: 'symphyotrichum-novae-angliae-growth-model',
  stemFactor: Object.freeze([0.94, 1.08]),
  stemLeafTop: null,
  headPositions: Object.freeze([1, 0.7, 0.45, 0.2]),
  headUnitDiameterM: 0.038,
  headOffsetScale: 1,
  branchPhiDegrees: Object.freeze([22, 58]),
  leafElevation: Object.freeze([0.4, 1.15]),
  basalWidthToLength: 0.22,
  leafLagFloor: 0,
  basalLitter: false,
  bloom: Object.freeze({
    // Mean day a mature head opens: the owner peak of open heads (266) less half the open period.
    meanDay: 256,
    minDay: 228,
    maxDay: 272,
    // Days a head's open date moves with the age of the plant (assumed).
    shiftAnchors: Object.freeze([[0, 8], [1, 8], [2, 3], [3, 0], [50, 0]]),
    spreadAnchors: Object.freeze([[0, 5], [1, 5], [2, 8], [3, 9], [50, 9]]),
    branchLag: 0.4,
    twigLag: 1,
    lateShare: 0,
    lateOpenRange: Object.freeze([0, 0]),
    lateDurationDays: Object.freeze([0, 0]),
    fadedStage: false,
    fadedDays: 7,
  }),
});

function createSpeciesModelApi(S) {
const MODEL_KIND = S.params.modelKind;
const ID = S.params.idPrefix;
const BLOOM = S.params.bloom;
const HEAD_POSITIONS = S.params.headPositions;
const ARCH = S.profile.architecture;
const STEM = S.profile.stem;
const LEAF = S.profile.leaf;
const HEAD = S.profile.head;
const NO_TUFT = LEAF.winterTuftSize === 0;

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

/** The unit direction of the polyline at fraction `u` (by point index, as pointAlong). */
function directionAlong(points, u) {
  const last = points.length - 1;
  const i = Math.min(last - 1, Math.floor(clamp01(u) * last));
  return normalize(subtract(points[i + 1], points[i]));
}

/** The mid point of a gently bowed stalk: the chord's middle pushed 5 percent of its length upward and sideways. */
function bowPoint(a, b) {
  const chord = subtract(b, a);
  const len = Math.hypot(chord.x, chord.y, chord.z) || 1e-9;
  const dir = scale(chord, 1 / len);
  const up = subtract(UP, scale(dir, dir.y));
  const upLen = Math.hypot(up.x, up.y, up.z);
  const side = upLen > 0.2 ? scale(up, 1 / upLen) : vector(1, 0, 0);
  return add(add(a, scale(chord, 0.5)), scale(side, 0.045 * len));
}

/** A unit vector at `angleRad` from `axis`, turned by `azimuthRad` around it. */
function deviate(axis, angleRad, azimuthRad) {
  const ref = Math.abs(axis.y) > 0.95 ? vector(1, 0, 0) : UP;
  const a = normalize(vector(ref.y * axis.z - ref.z * axis.y, ref.z * axis.x - ref.x * axis.z, ref.x * axis.y - ref.y * axis.x));
  const b = vector(axis.y * a.z - axis.z * a.y, axis.z * a.x - axis.x * a.z, axis.x * a.y - axis.y * a.x);
  return normalize(
    add(scale(axis, Math.cos(angleRad)), add(scale(a, Math.sin(angleRad) * Math.cos(azimuthRad)), scale(b, Math.sin(angleRad) * Math.sin(azimuthRad)))),
  );
}

/**
 * A smooth arc: the direction turns from `start` toward a more upright, outward
 * `end` along a smoothstep, in `segments` equal steps (no elbow).
 */
function arcPoints(origin, start, length, segments, uprightness) {
  const flat = normalize(vector(start.x, 0.0001, start.z));
  const target = normalize(add(scale(flat, 0.55), scale(UP, 0.85)));
  const end = normalize(add(scale(start, 1 - uprightness), scale(target, uprightness)));
  const points = [origin];
  const step = length / segments;
  let p = origin;
  for (let i = 0; i < segments; i += 1) {
    const t = (i + 0.5) / segments;
    const w = t * t * (3 - 2 * t);
    p = add(p, scale(normalize(add(scale(start, 1 - w), scale(end, w))), step));
    points.push(p);
  }
  return points;
}

/** A point a fraction `u` of the way along a polyline's length of points. */
function pointAlong(points, u) {
  const last = points.length - 1;
  const f = clamp01(u) * last;
  const i = Math.min(last - 1, Math.floor(f));
  const t = f - i;
  return add(scale(points[i], 1 - t), scale(points[i + 1], t));
}

/** Per-age stem counts, varied by seed and never falling with age. */
function countsByAge(seed, maxYears) {
  const stemFactor = randomRange(seed, ['stem-factor'], ...S.params.stemFactor);
  const headFactor =
    0.9 + 0.2 * ((keyedRandom(seed, 'head-factor', 1) + keyedRandom(seed, 'head-factor', 2)) / 2);
  const basalFactor = randomRange(seed, ['basal-factor'], 0.9, 1.1);
  const stems = [];
  const basal = [];
  for (let age = 0; age <= maxYears; age += 1) {
    const at = ageIndex(age);
    const s = Math.round(sampleAnchors(ARCH.shootCountAnchors, at) * stemFactor);
    stems.push(Math.min(ARCH.maximumPrimaryShoots, Math.max(stems.at(-1) ?? 0, s)));
    const b = Math.round(sampleAnchors(ARCH.basalLeafCountAnchors, at) * basalFactor);
    basal.push(Math.max(basal.at(-1) ?? 0, b));
  }
  return { stems, basal, headFactor };
}

/** Heads on one stem at each age, never falling: age 0 has none. */
function headCountsForStem(seed, stemId, birthAgeYears, weight, headFactor, maxYears) {
  const out = [];
  for (let age = 0; age <= maxYears; age += 1) {
    let count = 0;
    if (age >= Math.max(1, birthAgeYears)) {
      const target = sampleAnchors(ARCH.headsPerStemAnchors, ageIndex(age)) * weight * headFactor;
      count = Math.min(STEM.maxHeadsPerStem, Math.max(1, Math.round(target)));
    }
    out.push(Math.max(out.at(-1) ?? 0, count));
  }
  return out;
}

const birthOfSlot = (counts, slot) => {
  const age = counts.findIndex((n) => n > slot);
  return age < 0 ? Infinity : age;
};

function makeLeaf(seed, { id, axisId, parentU, fraction, birthAgeYears, azimuth, lengthM, elevation, branchLeaf, bareShare = STEM.bareShare }) {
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
    bareShare,
    roll: randomRange(seed, [id, 'roll'], ...(S.params.leafRollRange ?? [-0.3, 0.3])),
    dropOrder: keyedRandom(seed, id, 'drop-order'),
    dropJitter: randomRange(seed, [id, 'drop-jitter'], 0.85, 1.15),
    retained: keyedRandom(seed, id, 'retained') < LEAF.retainedShare,
  };
}

function makeStem(seed, sequence, birthAgeYears, ctx) {
  const id = `${ID}:stem:${String(sequence).padStart(2, '0')}`;
  const radialFraction = Math.sqrt((sequence + 0.35) / ARCH.maximumPrimaryShoots);
  const azimuth = sequence * GOLDEN_ANGLE + randomRange(seed, [id, 'azimuth'], -0.25, 0.25);
  const rootRadius = ARCH.matureCrownRadiusM * radialFraction;
  const root = vector(Math.cos(azimuth) * rootRadius, 0, Math.sin(azimuth) * rootRadius);
  // Flare outward from the crown, edge stems most, in the stem's own direction
  // (not all the same), plus an individual lean in any direction.
  const leanAzimuth = azimuth + randomRange(seed, [id, 'lean-azimuth'], -0.5, 0.5);
  const outward = vector(Math.cos(leanAzimuth), 0, Math.sin(leanAzimuth));
  // Outer stems keep leaves lower down; a typical inner stem is bare in its lower third.
  const bareShare = lerp(STEM.bareShare, STEM.outerBareShare, clamp01((radialFraction - 0.4) / 0.4));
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
    (1 - 0.1 * radialFraction * radialFraction);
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
    gnarliness: 0.00014,
  });
  // A vase: the stem leaves the crown at its base lean and eases toward the
  // top lean, so the offset is a*t - b*t^2 of the height.
  const baseSlope = Math.tan(tipTilt * DEG);
  const topSlope = Math.tan(lerp(ARCH.leanTopCentreDegrees, ARCH.leanTopDegrees, radialFraction) * DEG);
  const a = baseSlope * height;
  const b = ((baseSlope - topSlope) / 2) * height;
  const kr = Math.tan(randomTilt * DEG) * height;
  // Optional flare: stems rise nearly straight to an onset height, then lean out
  // (slope ramps to the lean over the next third, then eases to the top lean).
  const flare = ARCH.flareOnset === undefined ? null : (() => {
    const onset = ARCH.flareOnset;
    const s0 = Math.tan(ARCH.leanBaseDegrees * DEG);
    const peakAt = onset + 0.3;
    const smooth = (x) => {
      const c = Math.max(0, Math.min(1, x));
      return c * c * (3 - 2 * c);
    };
    // One smooth curve of height: near-straight at the base, flaring through the middle, easing at the top.
    const slopeAt = (t) =>
      lerp(s0, baseSlope, smooth((t - onset) / (peakAt - onset + 0.15))) +
      (topSlope - baseSlope) * smooth((t - peakAt) / (1 - peakAt)) * smooth((t - onset) / (peakAt - onset + 0.15));
    return (t) => {
      const n = 40;
      let sum = 0;
      for (let k = 0; k < n; k += 1) sum += slopeAt(((k + 0.5) / n) * t);
      return (sum / n) * t * height;
    };
  })();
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
      add(p, add(scale(outward, flare ? flare(i / last) : a * (i / last) - b * (i / last) ** 2), scale(randomDir, kr * (i / last) ** 1.5))),
    ),
    radii: grown.radii,
  };
  const axes = [main];

  const weight = randomRange(seed, [id, 'vigour'], 0.75, 1.25);
  const counts = headCountsForStem(seed, id, birthAgeYears, weight, ctx.headFactor, ctx.maxYears);
  const slots = counts.at(-1);
  const B = STEM.branchesPerStem;

  const leaves = [];
  const heads = [];

  // Stem leaves: alternate, a node every 1/44 of the stem, each kept by its
  // rank so a young plant has fewer.
  // Leaves born in the same year spread round the stem by the golden angle among themselves.
  const cohortCount = Array.from({ length: ctx.maxYears + 2 }, () => 0);
  const nodes = LEAF.nodesPerStem;
  for (let node = 0; node < nodes; node += 1) {
    const f = 0.02 + 0.97 * ((node + 0.5) / nodes);
    // The head zone's leaves are the branch leaves, under the heads: no stem leaves over them.
    if (f > (S.params.stemLeafTop ?? STEM.branchZone[0] - 0.02)) continue;
    const rank = (node * 0.6180339887) % 1;
    let birth = null;
    for (let age = 0; age <= ctx.maxYears; age += 1) {
      if ((f < (S.params.lowLeavesAlways ?? 0) && rank < 0.45) || sampleAnchors(LEAF.densityAnchors, ageIndex(age)) > rank) {
        birth = age;
        break;
      }
    }
    if (birth === null) continue;
    const leafId = `${id}:leaf:${node}`;
    leaves.push(
      makeLeaf(seed, {
        id: leafId,
        axisId: mainId,
        parentU: f,
        fraction: f,
        birthAgeYears: Math.max(birth, birthAgeYears),
        azimuth:
          azimuth +
          (S.params.cohortPhyllotaxis ? (cohortCount[birth] += 1) * GOLDEN_ANGLE + birth * 0.9 : node * GOLDEN_ANGLE) +
          randomRange(seed, [leafId, 'azimuth'], -0.25, 0.25),
        lengthM:
          lerp(LEAF.lowerLengthM, LEAF.upperLengthM, Math.pow(f, 0.9)) *
          randomRange(seed, [leafId, 'size'], 0.85, 1.1),
        // In the head zone leaves turn outward and down, so they sit below the heads, not over them.
        elevation:
          (f < 0.62
            ? lerp(S.params.leafElevation[0], S.params.leafElevation[1], Math.pow(f, 0.8))
            : lerp(lerp(S.params.leafElevation[0], S.params.leafElevation[1], Math.pow(0.62, 0.8)), S.params.upperLeafElevation ?? 0.3, clamp01((f - 0.62) / 0.38))) +
          randomRange(seed, [leafId, 'elevation'], -0.12, 0.12),
        branchLeaf: false,
        bareShare,
      }),
    );
  }

  if (S.params.branching) {
    // A branching panicle: side branches that each fork once, plus low axillary shoots, every
    // axis ending in a rounded cluster of heads (Karen photo, 10 Dec 2026, eyeballed).
    const BR = S.params.branching;
    const P = BR.primaryCount;
    const Q = BR.axillaryCount;
    const clusterAxes = [];
    const addLeaves = (axisId, birth, baseAz, fraction, count) => {
      for (let l = 0; l < count; l += 1) {
        const leafId = `${axisId}:leaf:${l}`;
        leaves.push(
          makeLeaf(seed, {
            id: leafId,
            axisId,
            parentU: [0, 0.05, 0.12, 0.22][l],
            fraction,
            birthAgeYears: birth,
            azimuth: baseAz + [-0.9, 0.9, 0, 2.4][l],
            lengthM: randomRange(seed, [leafId, 'size'], ...LEAF.branchLeafLengthM),
            elevation: randomRange(seed, [leafId, 'elevation'], 0.0, 0.45),
            branchLeaf: true,
          }),
        );
      }
    };
    const pushBranch = (index, branchId, parentAxis, u, origin, direction, length, leafCount, baseAz) => {
      const birth = birthOfSlot(counts, index);
      const rb = STEM.branchRadiusM;
      const segs = S.params.branching.segments;
      const pts = arcPoints(origin, direction, length, segs, S.params.branching.uprightness);
      const axis = {
        id: branchId,
        shootId: id,
        shootRoot: root,
        kind: 'branch',
        birthAgeYears: birth,
        parentAxisId: parentAxis,
        parentU: u,
        points: pts,
        radii: pts.map((_, i) => lerp(rb, rb * 0.85, i / segs)),
      };
      axes.push(axis);
      clusterAxes.push({ id: branchId, index });
      heads.push(makeHead(seed, id, branchId, index, 0, birth));
      addLeaves(branchId, birth, baseAz, u, leafCount);
      return axis;
    };
    // Primary side branches, top first: lower ones longer, upper ones shorter.
    const primaries = [];
    for (let b = 0; b < P && b < slots; b += 1) {
      const branchId = `${id}:axis:branch:${b}`;
      const t = b / (P - 1);
      const u =
        STEM.branchZone[1] -
        (STEM.branchZone[1] - STEM.branchZone[0]) * Math.pow(t, 0.9) +
        randomRange(seed, [branchId, 'u'], -0.012, 0.012);
      // The top branch sits exactly at the stem tip: the stem ends at its top cluster.
      const uu = b === 0 ? 1 : Math.min(u, 0.985);
      const origin = pointAlong(main.points, uu);
      const az = azimuth + b * GOLDEN_ANGLE + randomRange(seed, [branchId, 'azimuth'], -0.3, 0.3);
      const phi = (lerp(BR.departDegrees[0], BR.departDegrees[1], t) + randomRange(seed, [branchId, 'phi'], -3, 3)) * DEG;
      const length =
        lerp(STEM.branchLengthM[0], STEM.branchLengthM[1], Math.pow(t, 0.9)) *
        randomRange(seed, [branchId, 'length'], 0.85, 1.15);
      const dir0 = deviate(directionAlong(main.points, uu), phi, az);
      const axis = pushBranch(b, branchId, mainId, uu, origin, dir0, length, BR.leavesPrimary ?? 3, az);
      primaries.push({ axis, az, length, dir0, u: uu });
    }
    // Each primary forks once part-way out; the fork carries its own cluster.
    primaries.forEach((primary, k) => {
      const index = P + k;
      if (index >= slots) return;
      const forkId = `${id}:axis:branch:${index}`;
      const forkU = BR.forkAt + randomRange(seed, [forkId, 'u'], -0.08, 0.08);
      const origin = pointAlong(primary.axis.points, forkU);
      const side = randomRange(seed, [forkId, 'side'], 0, 1) < 0.5 ? 0 : Math.PI;
      const forkAngle = randomRange(seed, [forkId, 'angle'], ...BR.forkDegrees) * DEG;
      const dir = deviate(directionAlong(primary.axis.points, forkU), forkAngle, primary.az + Math.PI / 2 + side);
      const length = primary.length * BR.forkLength * randomRange(seed, [forkId, 'length'], 0.85, 1.15);
      pushBranch(index, forkId, primary.axis.id, forkU, origin, dir, length, BR.leavesFork ?? 2, primary.az);
    });
    // Low axillary shoots below the main branch zone, each ending in a small cluster.
    for (let q = 0; q < Q; q += 1) {
      const index = 2 * P + q;
      if (index >= slots) break;
      const shootId = `${id}:axis:branch:${index}`;
      const u = lerp(BR.axillaryZone[0], BR.axillaryZone[1], Q === 1 ? 0.5 : q / (Q - 1)) + randomRange(seed, [shootId, 'u'], -0.02, 0.02);
      const origin = pointAlong(main.points, u);
      const az = azimuth + (q + 0.5) * Math.PI + randomRange(seed, [shootId, 'azimuth'], -0.5, 0.5);
      const phi = randomRange(seed, [shootId, 'phi'], ...BR.axillaryPhiDegrees) * DEG;
      const dir0 = deviate(directionAlong(main.points, u), phi, az);
      const length = randomRange(seed, [shootId, 'length'], ...BR.axillaryLengthM);
      pushBranch(index, shootId, mainId, u, origin, dir0, length, BR.leavesAxillary ?? 2, az);
    }
    const A = 2 * P + Q;
    for (let slot = A; slot < slots; slot += 1) {
      const target = clusterAxes[slot % A];
      if (!target) continue;
      heads.push(makeHead(seed, id, target.id, target.index, Math.floor(slot / A), birthOfSlot(counts, slot), slot));
    }
  } else {
  // Side branches, top first; a branch exists once it has a head.
  for (let b = 0; b < B && b < slots; b += 1) {
    const branchId = `${id}:axis:branch:${b}`;
    const branchBirth = birthOfSlot(counts, b);
    const t = b / (B - 1);
    const u = STEM.branchZone[1] - (STEM.branchZone[1] - STEM.branchZone[0]) * Math.pow(t, 0.9) +
      randomRange(seed, [branchId, 'u'], -0.012, 0.012);
    const origin = pointAlong(main.points, u);
    const az = azimuth + b * GOLDEN_ANGLE + randomRange(seed, [branchId, 'azimuth'], -0.3, 0.3);
    const phi = (lerp(S.params.branchPhiDegrees[0], S.params.branchPhiDegrees[1], t) + randomRange(seed, [branchId, 'phi'], -6, 6)) * DEG;
    const length =
      lerp(STEM.branchLengthM[0], STEM.branchLengthM[1], Math.pow(t, 0.9)) *
      randomRange(seed, [branchId, 'length'], 0.85, 1.15);
    const dir0 = vector(Math.sin(phi) * Math.cos(az), Math.cos(phi), Math.sin(phi) * Math.sin(az));
    const p1 = add(origin, scale(dir0, length));
    const rb = STEM.branchRadiusM;
    axes.push({
      id: branchId,
      shootId: id,
      shootRoot: root,
      kind: 'branch',
      birthAgeYears: branchBirth,
      parentAxisId: mainId,
      parentU: u,
      points: [origin, p1],
      radii: [rb, rb * 0.6],
    });
    heads.push(makeHead(seed, id, branchId, b, 0, branchBirth));
    // Three leaves along the branch, so the cluster is leafy.
    for (let l = 0; l < 3; l += 1) {
      const leafId = `${branchId}:leaf:${l}`;
      leaves.push(
        makeLeaf(seed, {
          id: leafId,
          axisId: branchId,
          // Leaves hang from the base of the branch, under its heads.
          parentU: [0, 0.05, 0.12][l],
          fraction: u,
          birthAgeYears: branchBirth,
          azimuth: az + [-0.9, 0.9, 0][l],
          lengthM: randomRange(seed, [leafId, 'size'], ...LEAF.branchLeafLengthM),
          elevation: randomRange(seed, [leafId, 'elevation'], 0.0, 0.45),
          branchLeaf: true,
        }),
      );
    }
  }
  // Heads beyond the first on a branch sit along it on short offsets (no twig
  // axes: a 2-4 cm stalk is hidden in the leafy cluster and cost a segment).
  for (let slot = B; slot < slots; slot += 1) {
    const b = slot % B;
    const j = Math.floor(slot / B);
    const branch = axes.find((a) => a.id === `${id}:axis:branch:${b}`);
    if (!branch) continue;
    heads.push(makeHead(seed, id, branch.id, b, j, birthOfSlot(counts, slot), slot));
  }
  }
  heads.forEach((head, order) => {
    head.slot = head.slot ?? order;
  });
  return { id, sequence, birthAgeYears, root, axes, leaves, heads };
}

/**
 * A head's place in its cluster: the cluster is a small dome at the end of its
 * axis, the first head on top and the rest on rings below it, at different
 * heights, so the cluster reads as a ball of heads.
 */
function clusterDome(seed, axisId, headId, index) {
  const { radiusM, heightM, capacity, stalkM } = S.params.cluster;
  const phase = keyedRandom(seed, axisId, 'dome-phase') * Math.PI * 2;
  const k = Math.min(index, capacity - 1);
  const r = index === 0 ? 0 : radiusM * Math.sqrt(k / (capacity - 1)) * randomRange(seed, [headId, 'dome-r'], 0.85, 1.1);
  const angle = phase + k * GOLDEN_ANGLE;
  const rise = heightM * (1 - (r / radiusM) ** 2) + randomRange(seed, [headId, 'dome-y'], -0.004, 0.004);
  return {
    offset: vector(Math.cos(angle) * r, stalkM + rise, Math.sin(angle) * r),
    out: vector(Math.cos(angle), 0, Math.sin(angle)),
  };
}

function makeHead(seed, stemId, axisId, branchIndex, twigIndex, birthAgeYears, slot = branchIndex) {
  const id = `${axisId}:head:${twigIndex}`;
  const z =
    (keyedRandom(seed, 'open-a', id) + keyedRandom(seed, 'open-b', id) + keyedRandom(seed, 'open-c', id) - 1.5) * 2;
  const tiltAzimuth = randomRange(seed, [id, 'tilt-azimuth'], 0, Math.PI * 2);
  const tilt = randomRange(seed, [id, 'tilt'], 0.05, 0.4);
  const dome = S.params.cluster ? clusterDome(seed, axisId, id, twigIndex) : null;
  return {
    id,
    stemId,
    axisId,
    slot,
    branchIndex,
    twigIndex,
    birthAgeYears,
    along: dome ? 1 : HEAD_POSITIONS[Math.min(twigIndex, HEAD_POSITIONS.length - 1)],
    ...(dome ? { domeOut: dome.out } : {}),
    offset: dome ? dome.offset : vector(
      randomRange(seed, [id, 'ox'], -0.018, 0.018) * (S.params.headOffsetSidewaysScale ?? S.params.headOffsetScale),
      ((twigIndex > 0 ? randomRange(seed, [id, 'oy'], 0.004, 0.02) : 0) + 0.022) * S.params.headOffsetScale,
      randomRange(seed, [id, 'oz'], -0.018, 0.018) * (S.params.headOffsetSidewaysScale ?? S.params.headOffsetScale),
    ),
    openZ: z,
    late: BLOOM.lateShare > 0 && keyedRandom(seed, 'late-head', id) < BLOOM.lateShare,
    lateOpenDay: randomRange(seed, [id, 'late-open'], ...BLOOM.lateOpenRange),
    durationDays:
      BLOOM.lateShare > 0 && keyedRandom(seed, 'late-head', id) < BLOOM.lateShare
        ? randomRange(seed, [id, 'late-duration'], ...BLOOM.lateDurationDays)
        : randomRange(seed, [id, 'duration'], ...S.profile.flowering.openDurationDays),
    tiltX: Math.cos(tiltAzimuth) * tilt,
    tiltZ: Math.sin(tiltAzimuth) * tilt,
    spin: randomRange(seed, [id, 'spin'], 0, Math.PI * 2),
    sizeScale: randomRange(seed, [id, 'size'], ...HEAD.diameterM) / S.params.headUnitDiameterM,
    winterRetention: keyedRandom(seed, id, 'winter-retention'),
  };
}

/** Build the finite all-ages clump and annual shoot sites once. */
function createModel({
  seed = `${S.params.speciesKey}-demo`,
  maxYears = ARCH.modelHorizonYears,
} = {}) {
  if (!['string', 'number'].includes(typeof seed)) throw new TypeError('seed must be a string or number');
  if (!Number.isInteger(maxYears) || maxYears < 1 || maxYears > 50) {
    throw new RangeError('maxYears must be an integer from 1 to 50');
  }
  const counts = countsByAge(seed, maxYears);
  const ctx = { headFactor: counts.headFactor, maxYears };
  const shoots = [];
  for (let sequence = 0; sequence < counts.stems.at(-1); sequence += 1) {
    const birth = counts.stems.findIndex((n) => n > sequence);
    shoots.push(makeStem(seed, sequence, birth, ctx));
  }
  const basalLeaves = [];
  for (let index = 0; index < counts.basal.at(-1); index += 1) {
    const birth = counts.basal.findIndex((n) => n > index);
    const id = `${ID}:basal:${String(index).padStart(2, '0')}`;
    basalLeaves.push({
      id,
      kind: 'basal',
      birthAgeYears: birth,
      azimuth: index * GOLDEN_ANGLE + randomRange(seed, [id, 'azimuth'], -0.2, 0.2),
      root: Math.sqrt(keyedRandom(seed, id, 'root')),
      sizeFactor: randomRange(seed, [id, 'size'], 0.75, 1),
      // Rosette leaves of this species spring from the base of a stem, not from empty air.
      stemSequence: S.params.basalOnStems ? index % counts.stems[birth] : null,
      elevationSpring: randomRange(seed, [id, 'el-spring'], ...(S.params.basalElevation ?? [0.7, 1.2])),
      elevationWinter: randomRange(seed, [id, 'el-winter'], 0.15, 0.5),
      roll: randomRange(seed, [id, 'roll'], -0.3, 0.3),
      witherJitter: randomRange(seed, [id, 'wither'], -7, 7),
      tuftJitter: randomRange(seed, [id, 'tuft'], -5, 5),
    });
  }
  return deepFreeze({
    schemaVersion: 1,
    kind: MODEL_KIND,
    species: S.profile.species,
    cultivar: S.profile.cultivar,
    speciesKey: S.params.speciesKey,
    seed: String(seed),
    maxYears,
    metresPerUnit: S.profile.metresPerUnit,
    counts,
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

function transformPrimaryAxis(axis, crownScale, stemScale) {
  const root = scale(axis.shootRoot, crownScale);
  const points = axis.points.map((p) => add(root, scale(subtract(p, axis.shootRoot), stemScale)));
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
      visible: head.winterRetention > 0.45 * weathering,
      stage: 'winter',
      budProgress: 1,
      openProgress: 1,
      rayVisibility: 0,
      maturity: 1,
      visualScale: lerp(0.95, 0.85, weathering),
      weathering,
    };
  }
  const day = phenology.dayOfYear;
  const baseOpen =
    BLOOM.meanDay +
    sampleAnchors(BLOOM.shiftAnchors, cohortAgeYears) +
    sampleAnchors(BLOOM.spreadAnchors, cohortAgeYears) * head.openZ +
    BLOOM.branchLag * head.branchIndex +
    (head.twigIndex > 0 ? BLOOM.twigLag : 0);
  // Heads open in sequence down each panicle; a few late heads open after the main flush.
  const open = (head.late ? head.lateOpenDay : Math.max(BLOOM.minDay, Math.min(BLOOM.maxDay, baseOpen))) + phenology.shiftDays;
  const budStart = Math.min(open - 16, phenology.calendar.budStart);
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
  } else if (BLOOM.fadedStage && day < closes + BLOOM.fadedDays) {
    // Rays collapse and the disc darkens before the pappus puff shows.
    stage = 'faded';
    rayVisibility = 1 - progress(day, closes, closes + BLOOM.fadedDays);
  } else {
    stage = 'seed';
    rayVisibility = BLOOM.fadedStage ? 0 : 1 - progress(day, closes, closes + 7);
  }
  return {
    visible: true,
    stage,
    budProgress,
    openProgress,
    rayVisibility,
    maturity: progress(day, open, closes + 40),
    visualScale: day < open ? lerp(0.65, 0.95, smoothstep01(budProgress)) : 1,
    weathering: phenology.dryProgress * 0.5,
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

/** Day (in the cohort's own year, past 365 for the winter after) a leaf lets go. */
function leafDropDay(leaf, calendar, calendarFallDays) {
  if (!leaf.branchLeaf && leaf.fraction < leaf.bareShare) {
    return calendar.lowerLeafDropStart + (leaf.fraction / leaf.bareShare) * 50 * leaf.dropJitter;
  }
  if (leaf.retained) return Infinity;
  return calendar.leafFallStart + leaf.dropOrder * calendarFallDays;
}

function fullLeafLength(leaf, cohortAge) {
  return leaf.lengthM * sampleAnchors(LEAF.ageScaleAnchors, ageIndex(cohortAge));
}

/** A leaf on a standing stem, or null if it has fallen or not yet grown. */
function evaluateStandingLeaf(leaf, ctx) {
  const { mode, axisMap, phenology, cohortAge, stemGrowth, leafExpansion, seed, dropDay, sd } = ctx;
  const position = axisMap.get(leaf.axisId) && pointAlong(axisMap.get(leaf.axisId).points, leaf.parentU);
  if (!position || sd >= dropDay) return null;
  const dead = mode === 'previous-dry' || mode === 'current-dry';
  const local = dead ? 1 : Math.max(S.params.leafLagFloor, clamp01(0.2 + (stemGrowth - 0.7 * leaf.fraction) / 0.35));
  const expansion = dead ? 1 : smoothstep01(Math.min(leafExpansion, local));
  if (expansion <= 0.01) return null;
  const { direction, normal, outward } = leafFrame(leaf.azimuth, leaf.elevation);
  const wilt = mode === 'previous-dry' ? 1 : smoothstep01(phenology.wiltProgress);
  const hanging = normalize(add(scale(outward, 0.35), vector(0, -0.9, 0)));
  const length = fullLeafLength(leaf, cohortAge) * lerp(0.15, 1, expansion) * (1 - 0.12 * wilt);
  const lowerDrop = !leaf.branchLeaf && leaf.fraction < leaf.bareShare;
  return {
    id: leaf.id,
    visible: true,
    kind: 'stem',
    litter: false,
    position,
    direction: normalize(add(scale(direction, 1 - wilt), scale(hanging, wilt))),
    normal: normalize(add(scale(normal, 1 - wilt), scale(outward, wilt))),
    roll: leaf.roll,
    fraction: leaf.fraction,
    lengthM: length,
    widthM: length * LEAF.widthToLength * LEAF_CARD_ASPECT * (1 - 0.4 * wilt),
    autumnProgress: mode === 'previous-dry' ? 1 : lowerDrop ? 0 : phenology.autumnProgress,
    senescence: lowerDrop ? progress(sd, dropDay - 20, dropDay) : 0,
    wilt,
    tuft: 0,
    young: cohortAge === 0 ? 1 : 0,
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
  const spreadRadius = sampleAnchors(ARCH.spreadByAgeM, ageIndex(litterAge)) / 2;
  const radius = Math.max(0.02, spreadRadius - 0.05) * Math.sqrt(keyedRandom(seed, leaf.id, 'litter-radius'));
  const around = keyedRandom(seed, leaf.id, 'litter-around') * Math.PI * 2;
  const azimuth = keyedRandom(seed, leaf.id, 'litter-azimuth') * Math.PI * 2;
  const full = fullLeafLength(leaf, litterAge) * LEAF.litterScale;
  const lengthM = Math.min(full, Math.max(0.03, spreadRadius - radius - 0.02));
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
    wilt: 1,
    tuft: 0,
    seed,
  };
}

/** A withered rosette leaf lying flat inside the plant spread (no tuft species). */
function basalLitterLeaf(leaf, litterAge, seed, id) {
  const spreadRadius = sampleAnchors(ARCH.spreadByAgeM, ageIndex(litterAge)) / 2;
  const radius = Math.max(0.02, spreadRadius - 0.05) * Math.sqrt(keyedRandom(seed, id, 'litter-radius'));
  const around = keyedRandom(seed, id, 'litter-around') * Math.PI * 2;
  const azimuth = keyedRandom(seed, id, 'litter-azimuth') * Math.PI * 2;
  const full =
    LEAF.basalLengthM * leaf.sizeFactor * sampleAnchors(LEAF.ageScaleAnchors, ageIndex(litterAge)) * LEAF.litterScale;
  const lengthM = Math.min(full, Math.max(0.03, spreadRadius - radius - 0.02));
  const { direction, normal } = leafFrame(azimuth, 0.03);
  return {
    id,
    visible: true,
    kind: 'stem',
    litter: true,
    position: vector(Math.cos(around) * radius, 0.012, Math.sin(around) * radius),
    direction,
    normal,
    roll: leaf.roll,
    fraction: 0,
    lengthM,
    widthM: lengthM * S.params.basalWidthToLength * LEAF_CARD_ASPECT,
    autumnProgress: 1,
    senescence: 1,
    wilt: 1,
    tuft: 0,
    young: 0,
    seed,
  };
}

/**
 * Rosette leaf of a species with no winter tuft: it grows from the crown at
 * emergence, withers by flowering (or in autumn for the non-flowering plug) and
 * then lies as litter. Before emergence there is no rosette at all.
 */
function evaluateRosetteLeaf(leaf, ctx) {
  const { mode, phenology, rosetteAge, leafExpansion, ageYears, seed } = ctx;
  const day = phenology.dayOfYear;
  const { calendar } = phenology;
  if (day < calendar.emergenceStart) return null;
  const floor = ageYears === 0 ? 0.35 : 0;
  const spring = floor + (1 - floor) * smoothstep01(leafExpansion);
  const wither =
    ageYears === 0
      ? smoothstep01(progress(day, calendar.autumnStart + leaf.witherJitter, calendar.dryFull + leaf.witherJitter))
      : smoothstep01(
          progress(day, calendar.basalWitherStart + leaf.witherJitter, calendar.basalWitherEnd + leaf.witherJitter),
        );
  if (wither >= 0.999) return basalLitterLeaf(leaf, rosetteAge, seed, leaf.id);
  const size = spring * (1 - wither);
  if (size <= 0.01) return null;
  const elevation = leaf.elevationSpring;
  const rootRadius = ARCH.matureCrownRadiusM * crownScaleAt(rosetteAge) * leaf.root;
  const { outward, direction, normal } = leafFrame(leaf.azimuth, elevation);
  const lengthM = LEAF.basalLengthM * leaf.sizeFactor * size * sampleAnchors(LEAF.ageScaleAnchors, ageIndex(rosetteAge));
  return {
    id: leaf.id,
    visible: true,
    kind: 'basal',
    litter: false,
    position: ctx.stemRoot
      ? vector(ctx.stemRoot.x * crownScaleAt(rosetteAge) + outward.x * 0.004, 0.02, ctx.stemRoot.z * crownScaleAt(rosetteAge) + outward.z * 0.004)
      : vector(outward.x * rootRadius, 0.02, outward.z * rootRadius),
    direction,
    normal,
    roll: leaf.roll,
    fraction: 0,
    lengthM,
    widthM: lengthM * S.params.basalWidthToLength * LEAF_CARD_ASPECT,
    // Dry leaves brown with the wither; the plug's young light green fades as it ages.
    autumnProgress: wither,
    senescence: wither,
    wilt: 0,
    tuft: 0,
    young: ageYears === 0 ? 1 - 0.6 * smoothstep01(progress(day, 182, 258)) : 0.3 * (1 - wither),
    seed,
    mode,
  };
}

/** Basal leaf: spring rosette, withered by flowering, a small green tuft from late September. */
function evaluateBasalLeaf(leaf, ctx) {
  const { mode, phenology, rosetteAge, leafExpansion, ageYears, seed } = ctx;
  const day = phenology.dayOfYear;
  const { calendar } = phenology;
  if (NO_TUFT) return evaluateRosetteLeaf(leaf, ctx);
  const tuftSize = LEAF.winterTuftSize;
  let size;
  let tuft;
  if (day < calendar.emergenceStart) {
    size = tuftSize;
    tuft = 1;
  } else {
    const floor = leaf.birthAgeYears < ageYears ? tuftSize : ageYears === 0 ? 0.35 : 0;
    const spring = floor + (1 - floor) * smoothstep01(leafExpansion);
    const tuftT = smoothstep01(progress(day, calendar.tuftStart + leaf.tuftJitter, calendar.tuftEnd + leaf.tuftJitter));
    if (ageYears === 0) {
      size = lerp(spring, tuftSize, tuftT);
    } else {
      const wither = smoothstep01(
        progress(day, calendar.basalWitherStart + leaf.witherJitter, calendar.basalWitherEnd + leaf.witherJitter),
      );
      size = Math.max(spring * (1 - wither), tuftSize * tuftT);
    }
    tuft = tuftT;
  }
  if (size <= 0.01) return null;
  const winterness = tuft;
  const elevation = lerp(leaf.elevationSpring, leaf.elevationWinter, winterness);
  const rootRadius = ARCH.matureCrownRadiusM * crownScaleAt(rosetteAge) * leaf.root;
  const { outward, direction, normal } = leafFrame(leaf.azimuth, elevation);
  const lengthM = LEAF.basalLengthM * leaf.sizeFactor * size * sampleAnchors(LEAF.ageScaleAnchors, ageIndex(rosetteAge));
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
    widthM: lengthM * S.params.basalWidthToLength * LEAF_CARD_ASPECT,
    autumnProgress: 0,
    senescence: 0,
    wilt: 0,
    tuft,
    seed,
    mode,
  };
}

function dimensionsFor(axes, leaves, heads) {
  let heightM = 0;
  let radiusM = 0;
  let baseRadiusM = 0;
  const BASE_ZONE_M = 0.3;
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
    heightM = Math.max(heightM, head.position.y + 0.012);
    const reach = Math.hypot(head.position.x, head.position.z) + 0.02;
    radiusM = Math.max(radiusM, reach);
    headRadiusM = Math.max(headRadiusM, reach);
    lowestHeadM = Math.min(lowestHeadM, head.position.y);
    highestHeadM = Math.max(highestHeadM, head.position.y);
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
function evaluateModel(
  model,
  { ageYears = 0, dayOfYear = 266, events = [], seasonProfile = 'typical', offsetDays = 0 } = {},
) {
  if (!model || model.kind !== MODEL_KIND) {
    throw new TypeError('Expected a model returned by createSymphyotrichumModel for this species');
  }
  if (!Number.isInteger(ageYears) || ageYears < 0 || ageYears > model.maxYears) {
    throw new RangeError(`ageYears must be an integer between 0 and ${model.maxYears}`);
  }
  if (!Array.isArray(events)) throw new TypeError('events must be an array');
  if (events.length > 0) {
    throw new RangeError(`${S.profile.commonName} exposes no care events; the winter stand and spring breakdown are part of its calendar.`);
  }
  const phenology = S.getPhenology(dayOfYear, { seasonProfile, offsetDays });
  const { calendar } = phenology;
  const day = phenology.dayOfYear;
  const mode = plantMode(phenology, ageYears);
  const cohortAge = mode === 'previous-dry' ? Math.max(0, ageYears - 1) : ageYears;
  const dryMode = mode === 'previous-dry' || mode === 'current-dry';
  const ageScale = sampleAnchors(ARCH.stemHeightScaleAnchors, ageIndex(cohortAge));
  const crownRadius = sampleAnchors(ARCH.crownRadiusAnchorsM, ageIndex(cohortAge));
  const crownScale = crownRadius / ARCH.matureCrownRadiusM;
  const stemGrowth = dryMode ? 1 : mode === 'current' ? smoothstep01(phenology.stemGrowthProgress) : 0;
  const emergence = mode === 'current' ? smoothstep01(phenology.emergenceProgress * 4) : 1;
  const primaryGrowth = dryMode ? 1 : Math.max(stemGrowth, 0.1 * emergence);
  const lateralGrowth = dryMode ? 1 : smoothstep01(progress(stemGrowth, 0.7, 1));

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
      const main = transformPrimaryAxis(shoot.axes[0], crownScale, ageScale * primaryGrowth);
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
  const fallDays = 100;
  // Last year's cohort lies as litter (or still stands, dead) until covered
  // by growth after the April emergence; this year's fallen leaves from July.
  const previousAge = ageYears - 1;
  const previousLitterAllowed = previousAge >= 0 && day < calendar.emergenceStart + 14;
  for (const shoot of model.shoots) {
    for (const leaf of shoot.leaves) {
      // This year's cohort.
      if (mode !== 'previous-dry' && mode !== 'dormant') {
        if (shoot.birthAgeYears <= ageYears && leaf.birthAgeYears <= ageYears) {
          const dropDay = leafDropDay(leaf, calendar, fallDays);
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
            const fallen = evaluateLitterLeaf(leaf, {
              litterAge: ageYears,
              seed: model.seed,
              summerDrop: !leaf.branchLeaf && leaf.fraction < leaf.bareShare,
            });
            if (fallen) leaves.push(fallen);
          }
        }
      }
      // Last year's cohort.
      if (
        previousLitterAllowed &&
        shoot.birthAgeYears <= previousAge &&
        leaf.birthAgeYears <= previousAge &&
        (day < calendar.emergenceStart ||
          keyedRandom(model.seed, leaf.id, 'litter-cover') * 14 + calendar.emergenceStart > day)
      ) {
        const dropDay = leafDropDay(leaf, calendar, fallDays);
        if (mode === 'previous-dry') {
          const standing = evaluateStandingLeaf(leaf, {
            mode,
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
        const fallen = evaluateLitterLeaf(leaf, {
          litterAge: previousAge,
          seed: model.seed,
          summerDrop: !leaf.branchLeaf && leaf.fraction < leaf.bareShare,
        });
        if (fallen) leaves.push(fallen);
      }
    }
  }
  const rosetteAge = day < calendar.emergenceStart ? ageYears - 1 : ageYears;
  if (rosetteAge >= 0) {
    for (const leaf of model.basalLeaves) {
      if (leaf.birthAgeYears > rosetteAge) continue;
      const evaluated = evaluateBasalLeaf(leaf, {
        mode,
        phenology,
        rosetteAge,
        leafExpansion,
        ageYears,
        seed: model.seed,
        stemRoot: leaf.stemSequence === null ? null : model.shoots[leaf.stemSequence]?.root,
      });
      if (evaluated) leaves.push(evaluated);
    }
  }
  // Last year's withered rosette lies as litter until covered by new growth (no tuft species).
  if (NO_TUFT && S.params.basalLitter && previousAge >= 0 && day < calendar.emergenceStart + 14) {
    for (const leaf of model.basalLeaves) {
      if (leaf.birthAgeYears > previousAge) continue;
      if (day >= calendar.emergenceStart && keyedRandom(model.seed, leaf.id, 'litter-cover') * 14 + calendar.emergenceStart <= day) continue;
      leaves.push(basalLitterLeaf(leaf, previousAge, model.seed, `${leaf.id}:prev`));
    }
  }

  const heads = [];
  const twigOf = new Map();
  const headScale = lerp(0.85, 1, ageScale);
  for (const shoot of active) {
    for (const head of shoot.heads) {
      if (head.birthAgeYears > cohortAge) continue;
      const axis = axisMap.get(head.axisId);
      if (!axis) continue;
      const state = localHeadState(head, phenology, cohortAge, dryMode);
      if (!state.visible) continue;
      const tip = tangentAt(axis.points, axis.points.length - 1);
      const node = pointAlong(axis.points, head.along);
      let offset = head.offset;
      let domeOut = head.domeOut;
      if (head.domeOut) {
        // A cluster is a dome in the frame of its twig tip (axial = along the twig), so every
        // stalk leaves the tip at no more than about 45 degrees from the twig.
        const T = directionAlong(axis.points, 1);
        const q = deviate(T, Math.PI / 2, 0);
        const r = deviate(T, Math.PI / 2, Math.PI / 2);
        offset = add(scale(T, head.offset.y), add(scale(q, head.offset.x), scale(r, head.offset.z)));
        domeOut = add(scale(q, head.domeOut.x), scale(r, head.domeOut.z));
      }
      const position = add(node, scale(offset, ageScale * lateralGrowth));
      const out = normalize(vector(position.x, 0.0001, position.z));
      twigOf.set(head.id, head.twigIndex);
      heads.push({
        id: head.id,
        axisId: head.axisId,
        lateral: head.slot > 0,
        visible: true,
        position,
        // Heads in a panicle face up and outward at all angles, not all skyward.
        direction: normalize(
          add(
            add(add(scale(UP, 0.5), scale(out, 0.6)), add(scale(tip, 0.2), vector(head.tiltX * 2, 0, head.tiltZ * 2))),
            // Heads in a cluster also face away from its centre, up and out like a dome.
            domeOut ? scale(domeOut, 0.5) : vector(0, 0, 0),
          ),
        ),
        spin: head.spin,
        headScale: headScale * head.sizeScale,
        ...state,
      });
    }
  }

  if (S.params.cluster) {
    // Every head sits on a short drawn stalk from its cluster node (the branch tip),
    // so no head hangs free. The stalk ends just under the head's centre.
    for (const head of heads) {
      const branch = axisMap.get(head.axisId);
      const node = branch.points.at(-1);
      const end = add(head.position, scale(head.direction, -0.004));
      // The first heads of a cluster (the crown) hang on gently bowed 2-segment stalks; the rest are straight, to hold the triangle budget.
      const bowed = twigOf.get(head.id) < S.params.cluster.bowedStalksPerCluster;
      axes.push({
        id: `${head.id}:stalk`,
        shootId: branch.shootId,
        kind: 'stalk',
        birthAgeYears: branch.birthAgeYears,
        parentAxisId: head.axisId,
        parentU: 1,
        points: bowed ? [node, bowPoint(node, end), end] : [node, end],
        radii: bowed
          ? [S.params.cluster.stalkRadiusM, S.params.cluster.stalkRadiusM * 0.9, S.params.cluster.stalkRadiusM * 0.8]
          : [S.params.cluster.stalkRadiusM, S.params.cluster.stalkRadiusM * 0.8],
        visible: true,
        cohort: branch.cohort,
        weathering: branch.weathering,
        radiusScale: 1,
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
    visibleSeedHeads: heads.filter((h) => h.stage === 'seed' || h.stage === 'winter').length,
    ...(BLOOM.fadedStage ? { visibleFadedHeads: heads.filter((h) => h.stage === 'faded').length } : {}),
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
    careHints: S.getCareHints(day, { seasonProfile, offsetDays }),
    provenance: {
      observedDisplay: S.profile.flowering.observedDisplay,
      sources: S.sources,
      rendererAssumptions: S.assumptions,
    },
    shoots: active.map((s) => ({ id: s.id, sequence: s.sequence, birthAgeYears: s.birthAgeYears })),
    axes,
    leaves,
    heads,
    stats,
    appliedEvents: [],
  };
}

return { createModel, evaluateModel };
}

const NOVAE_SPECIES = Object.freeze({
  params: NOVAE_MODEL_PARAMS,
  profile: NOVAE_ANGLIAE_PROFILE,
  sources: NOVAE_ANGLIAE_SOURCES,
  assumptions: NOVAE_ANGLIAE_RENDER_ASSUMPTIONS,
  getPhenology: getNovaeAngliaePhenology,
  getCareHints: getNovaeAngliaeCareHints,
});

const LAEVE_SPECIES = Object.freeze({
  params: LAEVE_MODEL_PARAMS,
  profile: LAEVE_PROFILE,
  sources: LAEVE_SOURCES,
  assumptions: LAEVE_RENDER_ASSUMPTIONS,
  getPhenology: getLaevePhenology,
  getCareHints: getLaeveCareHints,
});

const APIS = Object.freeze({
  'novae-angliae': createSpeciesModelApi(NOVAE_SPECIES),
  laeve: createSpeciesModelApi(LAEVE_SPECIES),
});

/** Species this folder can build, by key. */
export const SYMPHYOTRICHUM_SPECIES_KEYS = Object.freeze(Object.keys(APIS));

function apiFor(species) {
  const api = APIS[species];
  if (!api) throw new RangeError(`species must be one of ${SYMPHYOTRICHUM_SPECIES_KEYS.join(', ')}`);
  return api;
}

/** Build the finite all-ages clump of the named species. */
export function createSymphyotrichumModel(species, options) {
  return apiFor(species).createModel(options);
}

/** Evaluate a clump built by `createSymphyotrichumModel` at one age and day. */
export function evaluateSymphyotrichumModel(model, options) {
  return apiFor(model?.speciesKey ?? 'novae-angliae').evaluateModel(model, options);
}

export const createNovaeAngliaeModel = APIS['novae-angliae'].createModel;
export const evaluateNovaeAngliaeModel = APIS['novae-angliae'].evaluateModel;
