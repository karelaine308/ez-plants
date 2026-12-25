import { keyedRandom, keyedRange as randomRange } from '../../keyed-random.js';
import {
  add,
  clamp01,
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
import { getTenuifoliumCareHints, getTenuifoliumPhenology } from './phenology.js';
import {
  TENUIFOLIUM_PROFILE,
  TENUIFOLIUM_RENDER_ASSUMPTIONS,
  TENUIFOLIUM_SOURCES,
} from './tenuifolium.js';

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const UP = vector(0, 1, 0);
const DEG = Math.PI / 180;
const MODEL_KIND = 'pycnanthemum-tenuifolium-growth-model';
/** Share of clusters that open late (the thin bloom tail): a small assumed share. */
const LATE_CLUSTER_SHARE = 0.05;
/**
 * Share of clusters that open on time but stay open 76 to 86 days. Together with
 * the late share they carry the thin bloom tail to about 20 September (week 38
 * of iNaturalist) at a meaningful share (about 15 percent) of the peak, without
 * holding any cluster in bud at the peak (assumption: research says a plant
 * blooms 1 to 1.5 months and clusters stagger, not how long one cluster lasts).
 */
const LONG_OPEN_CLUSTER_SHARE = 0.18;
/** Share of the fallen leaves drawn as litter (a stable subset; assumption, keeps the pool small). */
export const LITTER_SHARE = 0.5;
/** Spread and offset of the per-stem cluster draw (calibrated so the plant total matches the owner's). */
const CLUSTER_SPREAD = 2.6;
const CLUSTER_BIAS = -0.16;
/** Cluster tops stand this many cluster diameters above the stem tip (the plate's flat top). */
const CLUSTER_TOP = 0.42;

const profile = TENUIFOLIUM_PROFILE;

/** Polyline helpers: a stem is a few points; leaves and branches sit anywhere along it. */
function cumulative(points) {
  const lengths = [0];
  for (let i = 1; i < points.length; i += 1) {
    const d = subtract(points[i], points[i - 1]);
    lengths.push(lengths[i - 1] + Math.hypot(d.x, d.y, d.z));
  }
  return lengths;
}

function pointAt(points, lengths, t) {
  const total = lengths.at(-1);
  const target = clamp01(t) * total;
  let i = 1;
  while (i < points.length - 1 && lengths[i] < target) i += 1;
  const span = Math.max(1e-9, lengths[i] - lengths[i - 1]);
  const f = clamp01((target - lengths[i - 1]) / span);
  return add(points[i - 1], scale(subtract(points[i], points[i - 1]), f));
}

function ageAtCount(anchors, target) {
  if (target <= anchors[0][1]) return anchors[0][0];
  for (let index = 1; index < anchors.length; index += 1) {
    const [startAge, startCount] = anchors[index - 1];
    const [endAge, endCount] = anchors[index];
    if (target <= endCount) {
      return Math.ceil(lerp(startAge, endAge, (target - startCount) / Math.max(1, endCount - startCount)));
    }
  }
  return anchors.at(-1)[0];
}

/** Which leaf nodes a given age carries: the seedling has fewer, wider-spaced pairs. */
function nodeKept(node, age) {
  if (age <= 0) return node % 2 === 0;
  if (age === 1) return node % 3 !== 0;
  return true;
}

function makeLeaf(seed, { id, axisId, t, node, azimuth, kind, birthAgeYears, offset = null, liftBase = null }) {
  const leaf = profile.leaf;
  const outward = vector(Math.cos(azimuth), 0, Math.sin(azimuth));
  let length = randomRange(seed, [id, 'length'], 0.85, 1.15) * lerp(0.044, 0.028, t);
  let width = randomRange(seed, [id, 'width'], ...leaf.widthM) * lerp(1, 0.8, t);
  // Opposite leaves are held a little up and out, the lowest nearly level.
  let lift = (liftBase ?? lerp(0.3, 0.7, t)) + randomRange(seed, [id, 'lift'], -0.15, 0.15);
  if (kind === 'axillary') {
    length *= 0.65;
    width *= 0.8;
    lift = (liftBase ?? 0.9) + randomRange(seed, [id, 'lift'], -0.3, 0.4);
  }
  const direction = normalize(add(scale(outward, 1), scale(UP, lift)));
  return {
    id,
    axisId,
    kind,
    t,
    node,
    azimuth,
    offset,
    direction,
    normal: normalize(vector(-outward.z * 0.2, 1, outward.x * 0.2)),
    lengthM: length,
    widthM: width,
    roll: randomRange(seed, [id, 'roll'], -0.3, 0.3),
    fraction: t,
    fallDay: randomRange(seed, [id, 'fall'], 0, 1),
    birthAgeYears,
  };
}

function makeBasalLeaf(seed, { id, axisId, index, azimuth, birthAgeYears }) {
  const outward = vector(Math.cos(azimuth), 0, Math.sin(azimuth));
  return {
    id,
    axisId,
    kind: 'basal',
    t: 0.01,
    node: 0,
    azimuth,
    direction: normalize(add(scale(outward, 1), scale(UP, 0.3 + 0.2 * keyedRandom(seed, id, 'lift')))),
    normal: vector(0, 1, 0),
    lengthM: randomRange(seed, [id, 'length'], 0.03, 0.045),
    widthM: randomRange(seed, [id, 'width'], 0.0045, 0.006),
    roll: randomRange(seed, [id, 'roll'], -0.3, 0.3),
    fraction: 0,
    fallDay: 0,
    index,
    birthAgeYears,
  };
}

function makeHead(seed, { id, axisId, birthAgeYears, lateral, order }) {
  const infl = profile.inflorescence;
  const diameter = randomRange(seed, [id, 'diameter'], ...infl.diameterM);
  const late = keyedRandom(seed, id, 'late') < LATE_CLUSTER_SHARE;
  const u = keyedRandom(seed, id, 'open');
  // Days after the first-open day. Most clusters open in the first four weeks;
  // a small share open late and run on into the thin tail (assumption).
  const long = !late && keyedRandom(seed, id, 'long') < LONG_OPEN_CLUSTER_SHARE;
  const openOffset = late ? 44 + 22 * u : long ? 12 + 15 * u : 27 * Math.pow(u, 1.25) * 0.97 + (lateral ? 0.3 * order : 0);
  const tilt = randomRange(seed, [id, 'tilt'], 0, lateral ? 0.22 : 0.1);
  const tiltAzimuth = randomRange(seed, [id, 'tilt-azimuth'], 0, Math.PI * 2);
  return {
    id,
    axisId,
    birthAgeYears,
    lateral,
    late,
    long,
    order,
    diameterM: lateral ? diameter * randomRange(seed, [id, 'lateral-scale'], ...infl.lateralScale) : diameter,
    direction: normalize(vector(Math.cos(tiltAzimuth) * tilt, 1, Math.sin(tiltAzimuth) * tilt)),
    spin: randomRange(seed, [id, 'spin'], 0, Math.PI * 2),
    openOffset,
    openDuration: late ? randomRange(seed, [id, 'duration'], 28, 36) : long ? randomRange(seed, [id, 'duration'], 76, 86) : randomRange(seed, [id, 'duration'], ...profile.flowering.bloomDaysPerCluster),
    seedOffset: keyedRandom(seed, id, 'seed-dark'),
    winterRetention: keyedRandom(seed, id, 'winter-retention'),
  };
}

function makeShoot(seed, sequence, birthAgeYears, total) {
  const stem = profile.stem;
  const leafProfile = profile.leaf;
  const id = `tenuifolium:shoot:${String(sequence).padStart(2, '0')}`;
  const radialFraction = Math.sqrt((sequence + 0.35) / total);
  const azimuth = sequence * GOLDEN_ANGLE + randomRange(seed, [id, 'azimuth'], -0.25, 0.25);
  const rootRadius = profile.architecture.matureCrownRadiusM * radialFraction;
  const root = vector(Math.cos(azimuth) * rootRadius, 0, Math.sin(azimuth) * rootRadius);
  // Dome: stems at the edge of the clump stand a little shorter than those in the middle.
  const height = randomRange(seed, [id, 'height'], ...stem.targetHeightM) * lerp(1, 0.8, Math.pow(radialFraction, 1.5));
  const radius = randomRange(seed, [id, 'radius'], ...stem.baseRadiusM);
  const mainId = `${id}:axis:main`;

  // Lean: a small outward tilt, each stem in its own direction (never one
  // direction for the clump). Inner stems are nearly upright; the curve eases
  // slightly further out toward the head and never turns back in.
  const [leanMin, leanMax] = stem.outwardLeanDegrees;
  const lean0 = lerp(leanMin, leanMax, Math.pow(radialFraction, 1.6)) * randomRange(seed, [id, 'lean'], 0.8, 1.2) * DEG;
  const leanAzimuth = azimuth + randomRange(seed, [id, 'lean-azimuth'], -0.9, 0.9);
  const toward = vector(Math.cos(leanAzimuth), 0, Math.sin(leanAzimuth));
  const sections = stem.mainAxisSections;
  const points = [root];
  const radii = [radius];
  for (let j = 1; j <= sections; j += 1) {
    const mid = (j - 0.5) / sections;
    const theta = lean0 * (0.65 + 0.7 * mid);
    const wobble = vector(
      randomRange(seed, [mainId, 'wx', j], -0.03, 0.03),
      0,
      randomRange(seed, [mainId, 'wz', j], -0.03, 0.03),
    );
    const direction = normalize(add(add(scale(UP, Math.cos(theta)), scale(toward, Math.sin(theta))), wobble));
    points.push(add(points[j - 1], scale(direction, height / sections)));
    radii.push(radius * lerp(1, 0.55, j / sections));
  }
  const lengths = cumulative(points);
  const mainAxis = {
    id: mainId,
    shootId: id,
    shootRoot: root,
    kind: 'main',
    birthAgeYears,
    parentAxisId: null,
    parentT: null,
    reddish: randomRange(seed, [id, 'reddish'], 0.6, 1),
    points,
    radii,
  };

  const leaves = [];
  const nodes = leafProfile.nodePairs;
  const nodeAzimuth = azimuth + randomRange(seed, [id, 'node-azimuth'], 0, Math.PI);
  for (let node = 1; node <= nodes; node += 1) {
    const t = lerp(0.06, leafProfile.leafyShare + 0.07, (node - 1) / (nodes - 1));
    const base = nodeAzimuth + (node % 2) * (Math.PI / 2) + randomRange(seed, [id, 'jitter', node], -0.12, 0.12);
    for (let side = 0; side < 2; side += 1) {
      leaves.push(
        makeLeaf(seed, {
          id: `${id}:node:${node}:leaf:${side}`,
          axisId: mainId,
          t,
          node,
          azimuth: base + side * Math.PI,
          kind: 'stem',
          birthAgeYears,
        }),
      );
      // One short axillary leaf per side on most nodes: the leafy side branches (NYBG), drawn as leaves only.
      if (node > nodes - leafProfile.axillaryNodes) {
        leaves.push(
          makeLeaf(seed, {
            id: `${id}:node:${node}:axil:${side}`,
            axisId: mainId,
            t: Math.min(0.97, t + 0.02),
            node,
            azimuth: base + side * Math.PI + 0.2,
            kind: 'axillary',
            birthAgeYears,
          }),
        );
      }
    }
  }
  const basalCount = birthAgeYears === 0 ? leafProfile.seedlingBasalLeaves : leafProfile.basalLeaves;
  for (let index = 0; index < basalCount; index += 1) {
    leaves.push(
      makeBasalLeaf(seed, {
        id: `${id}:basal:${index}`,
        axisId: mainId,
        index,
        azimuth: azimuth + index * GOLDEN_ANGLE + randomRange(seed, [id, 'basal', index], -0.25, 0.25),
        birthAgeYears,
      }),
    );
  }

  // Leafy side branches (NYBG: very leafy, many short axillary branches): from about a
  // fifth of the height up, each a short spray of leaves spreading outward and up. They are
  // longer at the middle and top, so the clump fills out into a dome. Drawn as leaves only.
  const { sideBranches } = leafProfile;
  for (let b = 0; b < sideBranches.count; b += 1) {
    const branchId = `${id}:branch:${b}`;
    const bt = clamp01(lerp(0.17, 0.85, (b + 0.5) / sideBranches.count) + randomRange(seed, [branchId, 't'], -0.03, 0.03));
    const baz = nodeAzimuth + b * GOLDEN_ANGLE + randomRange(seed, [branchId, 'az'], -0.3, 0.3);
    const phi = randomRange(seed, [branchId, 'phi'], 0.95, 1.3);
    const out = vector(Math.cos(baz), 0, Math.sin(baz));
    const dir = normalize(add(scale(out, Math.sin(phi)), scale(UP, Math.cos(phi))));
    const dome = smoothstep01(progress(bt, 0.12, 0.62)) * (1 - 0.4 * smoothstep01(progress(bt, 0.78, 1)));
    const reach = (sideBranches.lengthM[0] + (sideBranches.lengthM[1] - sideBranches.lengthM[0]) * dome) * randomRange(seed, [branchId, 'length'], 0.8, 1.2);
    for (let k = 0; k < sideBranches.leaves; k += 1) {
      const f = (k + 0.7) / sideBranches.leaves;
      const leafAz = baz + (k % 2 === 0 ? 1 : -1) * randomRange(seed, [branchId, 'spread', k], 0.35, 1.2);
      leaves.push(
        makeLeaf(seed, {
          id: `${branchId}:leaf:${k}`,
          axisId: mainId,
          t: bt,
          node: nodes + 1 + b,
          azimuth: leafAz,
          kind: 'axillary',
          birthAgeYears,
          offset: scale(dir, reach * f),
          liftBase: lerp(0.9, 0.5, f),
        }),
      );
    }
  }

  // Clusters: the terminal one, then up to two on side branches from the top 55
  // percent of the stem (owner decision). How many a stem carries (0 to 3) is
  // drawn in evaluate from the plant's age; here are the branches that could hold one.
  const axes = [mainAxis];
  const heads = [
    makeHead(seed, { id: `${mainId}:head`, axisId: mainId, birthAgeYears, lateral: false, order: 0 }),
  ];
  const lateralSections = stem.lateralAxisSections;
  for (let k = 0; k < 2; k += 1) {
    const lateralId = `${id}:axis:lateral:${k}`;
    const t = (k === 0 ? 0.62 : 0.45) + randomRange(seed, [lateralId, 't'], 0, k === 0 ? 0.23 : 0.2);
    const side = azimuth + k * 3.1 + randomRange(seed, [lateralId, 'side'], -0.9, 0.9);
    const sideOut = vector(Math.cos(side), 0, Math.sin(side));
    const phi = randomRange(seed, [lateralId, 'phi'], 0.5, 0.95);
    const direction = normalize(add(scale(sideOut, Math.sin(phi)), scale(UP, Math.cos(phi))));
    // Branch tops stay just below the terminal cluster.
    const reach = (0.95 * height - t * height) / Math.cos(phi * 0.8);
    const length = Math.min(randomRange(seed, [lateralId, 'length'], 0.06, 0.16), Math.max(0.03, reach));
    const offsets = [vector(0, 0, 0)];
    for (let j = 1; j <= lateralSections; j += 1) {
      const f = j / lateralSections;
      // Rises, curving a little more upright toward the cluster.
      const d = normalize(add(scale(direction, 1 - 0.35 * f), scale(UP, 0.35 * f)));
      offsets.push(add(offsets[j - 1], scale(d, length / lateralSections)));
    }
    axes.push({
      id: lateralId,
      shootId: id,
      shootRoot: root,
      kind: 'lateral',
      birthAgeYears,
      parentAxisId: mainId,
      parentT: t,
      reddish: mainAxis.reddish,
      offsets,
      radii: [radius * 0.5, radius * 0.4, radius * 0.32].slice(0, lateralSections + 1),
    });
    heads.push(makeHead(seed, { id: `${lateralId}:head`, axisId: lateralId, birthAgeYears, lateral: true, order: k + 1 }));
  }

  return {
    id,
    sequence,
    birthAgeYears,
    root,
    radialFraction,
    axes,
    leaves,
    heads,
    clusterDraw: keyedRandom(seed, id, 'cluster-draw'),
    mainLengths: lengths,
  };
}

/** Build the finite all-ages crown and its annual shoot sites once. */
export function createTenuifoliumModel({ seed = 'tenuifolium-demo', maxYears = profile.architecture.modelHorizonYears } = {}) {
  if (!['string', 'number'].includes(typeof seed)) throw new TypeError('seed must be a string or number');
  if (!Number.isInteger(maxYears) || maxYears < 1 || maxYears > 50) {
    throw new RangeError('maxYears must be an integer from 1 to 50');
  }
  // Seed varies the stem count by about 12 percent either way; the median over
  // seeds sits on the owner's number.
  const countScale = randomRange(seed, ['stem-count-scale'], 0.88, 1.12);
  const anchors = profile.architecture.shootCountAnchors.map(([age, count]) => [age, Math.max(1, Math.round(count * countScale))]);
  const total = anchors.at(-1)[1];
  const clusterScale = randomRange(seed, ['cluster-count-scale'], ...profile.inflorescence.clusterCountScale);
  const shoots = [];
  for (let sequence = 0; sequence < total; sequence += 1) {
    const birthAgeYears = ageAtCount(anchors, sequence + 1);
    if (birthAgeYears > maxYears) continue;
    shoots.push(makeShoot(seed, sequence, birthAgeYears, total));
  }
  return deepFreeze({
    schemaVersion: 1,
    kind: MODEL_KIND,
    species: profile.species,
    cultivar: profile.cultivar,
    seed: String(seed),
    maxYears,
    metresPerUnit: profile.metresPerUnit,
    stemCountScale: countScale,
    clusterScale,
    shoots,
  });
}

/** Radius of the circle holding 90 percent of the stem bases scaled to this age's footprint. */
function stemRootScale(shoots, age) {
  if (shoots.length === 0) return 1;
  const radii = shoots.map((s) => Math.hypot(s.root.x, s.root.z)).sort((a, b) => a - b);
  const p90 = radii[Math.max(0, Math.ceil(0.9 * radii.length) - 1)] || 1;
  return sampleAnchors(profile.architecture.footprintRadiusAnchorsM, age) / p90;
}

function plantMode(phenology, ageYears) {
  const day = phenology.dayOfYear;
  if (day < phenology.calendar.cutbackEnd) {
    return ageYears > 0 && phenology.standingDryVisibility > 0.01 ? 'previous-dry' : 'dormant';
  }
  if (day >= phenology.calendar.dryFull) return 'current-dry';
  if (day >= phenology.calendar.emergenceStart) return 'current';
  return 'dormant';
}

/** Days since the stand went dry, continuous across New Year, as 0 to 1 over 120 days. */
function overwinterWeathering(phenology) {
  const { dayOfYear: day, calendar } = phenology;
  const elapsed = day >= calendar.dryFull ? day - calendar.dryFull : day + 365 - calendar.dryFull;
  return clamp01(elapsed / 120);
}

/**
 * One cluster's own stage. Clusters open staggered over about four weeks, stay
 * open 36 to 44 days, drop their flowers over ten days, sit pale green, then
 * darken to seed. Durations are assumptions (no source).
 */
function localHeadState(head, phenology, dryMode) {
  const { dayOfYear: day, calendar } = phenology;
  const openDay = calendar.floweringStart + head.openOffset;
  const openEnd = Math.min(openDay + head.openDuration, calendar.floweringEnd + 3);
  const seedStart = Math.max(openEnd + 24, calendar.floweringEnd + 10 + 28 * head.seedOffset);
  if (dryMode) {
    const weathering = overwinterWeathering(phenology);
    return {
      // Seed heads stand all winter (NCBG); a small share shatters by spring.
      visible: head.winterRetention > 0.15 * weathering,
      stage: 'winter',
      openness: 0,
      budProgress: 1,
      greenProgress: 1,
      darkProgress: 1,
      weathering,
      visualScale: lerp(0.9, 0.84, weathering),
    };
  }
  const budStart = Math.max(calendar.budStart, openDay - 22);
  if (day < budStart) return { visible: false };
  const budProgress = progress(day, budStart, openDay);
  const rise = progress(day, openDay, openDay + 5);
  const fall = progress(day, openEnd, openEnd + 10);
  const openness = rise * (1 - fall);
  const greenProgress = progress(day, openEnd + 10, seedStart);
  const darkProgress = progress(day, seedStart, seedStart + 30);
  const stage =
    day < openDay ? 'bud' : day < openDay + 5 ? 'opening' : day < openEnd ? 'open' : day < openEnd + 10 ? 'fading' : day < seedStart ? 'pale' : 'seed';
  const visualScale = lerp(0.5, 0.92, smoothstep01(budProgress)) + 0.08 * smoothstep01(rise) - 0.04 * smoothstep01(darkProgress);
  return { visible: true, stage, openness, budProgress, greenProgress, darkProgress, weathering: 0, visualScale };
}

/** Where a fallen leaf lies: near the foot of its stem, scattered, flat. */
function fallenLeaf(leaf, node, { ageScale, seed, state }) {
  const azimuth = randomRange(seed, [leaf.id, 'ground-azimuth'], 0, Math.PI * 2);
  const reach = randomRange(seed, [leaf.id, 'ground-reach'], 0.01, 0.1);
  const tilt = randomRange(seed, [leaf.id, 'ground-tilt'], -0.18, 0.18);
  return {
    id: leaf.id,
    kind: leaf.kind,
    visible: true,
    fallen: true,
    litter: state,
    position: vector(
      node.x + Math.cos(azimuth) * reach,
      0.004 + randomRange(seed, [leaf.id, 'gy'], 0, 0.012),
      node.z + Math.sin(azimuth) * reach,
    ),
    direction: normalize(vector(Math.cos(azimuth), tilt * 0.4, Math.sin(azimuth))),
    normal: normalize(vector(tilt, 1, -tilt * 0.5)),
    roll: 0,
    fraction: leaf.fraction,
    lengthM: leaf.lengthM * ageScale * 0.85,
    widthM: leaf.widthM * ageScale * 0.6,
    autumnProgress: 1,
  };
}

/** The shape of a stem group at one age: scaled points for each axis. */
function buildCohort(model, cohortAge, { stemScaleOf, stemGrowth, lateralGrowthValue }) {
  const activeShoots = model.shoots.filter((s) => s.birthAgeYears <= cohortAge);
  const ageScale = sampleAnchors(profile.growth.plantAgeScaleAnchors, cohortAge);
  const crownScale = stemRootScale(activeShoots, cohortAge);
  const primaryScale = ageScale * stemScaleOf;
  const lateralScale = ageScale * lateralGrowthValue;
  const mains = new Map();
  for (const shoot of activeShoots) {
    const primary = shoot.axes[0];
    const root = scale(primary.shootRoot, crownScale);
    const points = primary.points.map((p) => add(root, scale(subtract(p, primary.shootRoot), primaryScale)));
    // Leaning stems keep their lean at any height; only the base footprint scales.
    mains.set(primary.id, { ...primary, root, points, lengths: cumulative(points), radiusScale: ageScale * lerp(0.55, 1, stemGrowth) });
  }
  return { activeShoots, ageScale, crownScale, mains, lateralScale, primaryScale };
}

function dimensionsFor(axes, leaves, heads) {
  let heightM = 0;
  let radiusM = 0;
  for (const axis of axes) {
    for (const point of axis.points) {
      heightM = Math.max(heightM, point.y);
      radiusM = Math.max(radiusM, Math.hypot(point.x, point.z));
    }
  }
  for (const leaf of leaves) {
    if (leaf.fallen) continue;
    const tip = add(leaf.position, scale(leaf.direction, leaf.lengthM));
    heightM = Math.max(heightM, tip.y);
    radiusM = Math.max(radiusM, Math.hypot(tip.x, tip.z));
  }
  for (const head of heads) {
    heightM = Math.max(heightM, head.position.y + head.diameterM * CLUSTER_TOP);
    radiusM = Math.max(radiusM, Math.hypot(head.position.x, head.position.z) + head.diameterM * 0.5);
  }
  return { heightM, radiusM, spreadM: radiusM * 2 };
}

/**
 * How many clusters (0 to 3) one stem carries at an age: the owner's clusters
 * per plant (25, 55, 80, 110 at ages 1, 2, 3, 5) spread over the stems, scaled
 * by the seed, so a stem shows 0 to 3 and the plant total lands on the owner's.
 */
function clustersOnStem(shoot, age, clusterScale) {
  const infl = profile.inflorescence;
  const perStem = sampleAnchors(infl.clustersPerPlantAnchors, age) / sampleAnchors(profile.architecture.shootCountAnchors, age);
  const x = perStem * clusterScale + CLUSTER_SPREAD * (shoot.clusterDraw - 0.5) + CLUSTER_BIAS;
  return Math.max(0, Math.min(infl.maxClustersPerStem, Math.round(x)));
}

/** Evaluate the immutable crown at one age and calendar day. */
export function evaluateTenuifoliumModel(
  model,
  { ageYears = 0, dayOfYear = 200, events = [], seasonProfile = 'typical', offsetDays = 0 } = {},
) {
  if (!model || model.kind !== MODEL_KIND) throw new TypeError('Expected a model returned by createTenuifoliumModel');
  if (!Number.isInteger(ageYears) || ageYears < 0 || ageYears > model.maxYears) {
    throw new RangeError(`ageYears must be an integer between 0 and ${model.maxYears}`);
  }
  if (!Array.isArray(events)) throw new TypeError('events must be an array');
  if (events.length > 0) {
    throw new RangeError('Slender mountain mint exposes no care events; the winter stand and late-winter cutback are part of its calendar.');
  }
  const seed = model.seed;
  const phenology = getTenuifoliumPhenology(dayOfYear, { seasonProfile, offsetDays });
  const { calendar } = phenology;
  const day = phenology.dayOfYear;
  const mode = plantMode(phenology, ageYears);
  const dryMode = mode === 'previous-dry' || mode === 'current-dry';
  // Before the spring cutback the standing stems are last year's growth.
  const cohortAge = mode === 'previous-dry' ? Math.max(0, ageYears - 1) : ageYears;

  const stemGrowth = dryMode ? 1 : mode === 'current' ? smoothstep01(phenology.stemGrowthProgress) : 0;
  const emergence = mode === 'current' ? smoothstep01(phenology.emergenceProgress * 6) : 1;
  const stemScaleOf = dryMode ? 1 : Math.max(stemGrowth, 0.12 * emergence);
  const lateralGrowth = dryMode ? 1 : smoothstep01(progress(stemGrowth, 0.7, 1));

  const cohort = mode === 'dormant' ? null : buildCohort(model, cohortAge, { stemScaleOf, stemGrowth, lateralGrowthValue: lateralGrowth });
  const axes = [];
  const axisMap = new Map();
  const weathering = dryMode ? overwinterWeathering(phenology) : 0;

  if (cohort) {
    for (const shoot of cohort.activeShoots) {
      if (mode === 'previous-dry' && keyedRandom(seed, shoot.id, 'spring-cutback-order') >= phenology.standingDryVisibility) continue;
      const main = cohort.mains.get(shoot.axes[0].id);
      const evaluated = {
        ...main,
        visible: true,
        cohort: dryMode ? 'dry' : 'current',
        seedling: cohortAge === 0,
        weathering,
        // Stems are dark reddish when young (seedling photograph) and green by midsummer.
        youth: dryMode ? 0 : clamp01(1 - (stemGrowth - 0.05) / 0.5) * main.reddish,
      };
      axes.push(evaluated);
      axisMap.set(evaluated.id, evaluated);
      for (const lateral of shoot.axes.slice(1)) {
        if (lateral.birthAgeYears > cohortAge || cohort.lateralScale <= 0.002) continue;
        const origin = pointAt(main.points, main.lengths, lateral.parentT);
        const points = lateral.offsets.map((o) => add(origin, scale(o, cohort.lateralScale)));
        const branch = {
          ...lateral,
          root: origin,
          points,
          visible: true,
          cohort: dryMode ? 'dry' : 'current',
          seedling: cohortAge === 0,
          weathering,
          youth: evaluated.youth,
          radiusScale: cohort.ageScale * lerp(0.5, 1, lateralGrowth),
        };
        axes.push(branch);
        axisMap.set(branch.id, branch);
      }
    }
  }

  const leaves = [];
  const leafExpansion = Math.max(phenology.leafProgress, phenology.emergenceProgress * 0.8);
  const basalRamp = (shoot) => {
    let s;
    if (day < calendar.basalFadeStart) s = 1;
    else if (day < calendar.basalFadeEnd) s = 1 - progress(day, calendar.basalFadeStart, calendar.basalFadeEnd);
    else if (day < calendar.basalReturn) s = 0;
    else s = progress(day, calendar.basalReturn, calendar.basalReturn + 25);
    // A shoot new this season rises from the soil at emergence.
    if (mode === 'current' && shoot.birthAgeYears === ageYears && day < calendar.basalFadeStart) {
      s *= progress(day, calendar.emergenceStart, calendar.emergenceStart + 20);
    }
    return s;
  };

  const addLeaves = (cohortData, cohortAgeValue, { phase, litterClearing = false }) => {
    for (const shoot of cohortData.activeShoots) {
      const main = cohortData.mains.get(shoot.axes[0].id);
      for (const leaf of shoot.leaves) {
        if (leaf.kind === 'basal') {
          if (litterClearing) continue;
          const oval = cohortAgeValue === 0 && shoot.birthAgeYears === 0;
          // A first-year plug keeps its basal tuft through the season (it does not fade as the stems grow).
          const s = oval ? Math.max(basalRamp(shoot), 0.9 * (mode === 'current' ? progress(day, calendar.emergenceStart, calendar.emergenceStart + 20) : 1)) : basalRamp(shoot);
          if (s <= 0.01) continue;
          if (!oval && leaf.index >= profile.leaf.basalLeaves) continue;
          const root = main.root;
          const flat = Math.hypot(leaf.direction.x, leaf.direction.z) || 1;
          const reach = oval ? 0.006 + 0.016 * ((leaf.index % 5) / 4) : 0;
          leaves.push({
            id: leaf.id,
            kind: 'basal',
            visible: true,
            fallen: false,
            position: vector(root.x + (leaf.direction.x / flat) * reach, 0.004 + 0.004 * (leaf.index % 4), root.z + (leaf.direction.z / flat) * reach),
            direction: oval ? normalize(vector(leaf.direction.x, leaf.direction.y * 1.5 + 0.35, leaf.direction.z)) : leaf.direction,
            normal: leaf.normal,
            roll: leaf.roll,
            fraction: 0,
            lengthM: leaf.lengthM * s * (oval ? 1.1 : 1),
            widthM: leaf.widthM * s * (oval ? 3.1 : 1),
            autumnProgress: 0,
            seedling: oval,
            newness: oval ? clamp01(1 - phenology.leafProgress * 1.6) : 1,
          });
          continue;
        }
        if (!nodeKept(leaf.node, cohortAgeValue)) continue;
        const nodePoint = leaf.offset
          ? add(pointAt(main.points, main.lengths, leaf.t), scale(leaf.offset, cohortData.primaryScale))
          : pointAt(main.points, main.lengths, leaf.t);
        const fallDay = lerp(calendar.leafFallStart, calendar.leafFallEnd, leaf.fallDay);
        const fallen = phase === 'fallen' || day >= fallDay;
        if (fallen) {
          // Only stem leaves become litter, and only a stable share of them.
          if (leaf.kind !== 'stem' || keyedRandom(seed, leaf.id, 'litter') >= LITTER_SHARE) continue;
          // Last year's litter is removed over the emergence window.
          if (litterClearing && keyedRandom(seed, leaf.id, 'litter-clear') < phenology.litterClearProgress) continue;
          leaves.push(fallenLeaf(leaf, nodePoint, { ageScale: cohortData.ageScale, seed, state: 'litter' }));
          continue;
        }
        if (!dryMode && (mode !== 'current' || leafExpansion <= 0.01)) continue;
        const local = dryMode ? 1 : clamp01(0.2 + (stemGrowth - 0.7 * leaf.fraction) / 0.35);
        const expansion = dryMode ? 1 : smoothstep01(Math.min(leafExpansion, local));
        leaves.push({
          id: leaf.id,
          kind: leaf.kind,
          visible: true,
          fallen: false,
          position: nodePoint,
          direction: leaf.direction,
          normal: leaf.normal,
          roll: leaf.roll,
          fraction: leaf.fraction,
          // A seedling's leaves are drawn a little larger and broader so a first-year plant reads in the planner.
          lengthM: leaf.lengthM * cohortData.ageScale * (cohortAgeValue === 0 ? 2 : 1) * lerp(0.15, 1, expansion),
          widthM: leaf.widthM * cohortData.ageScale * (cohortAgeValue === 0 ? 2 : 1) * lerp(0.3, 1, expansion),
          autumnProgress: phenology.autumnProgress,
          seedling: cohortAgeValue === 0,
          newness: clamp01(1 - phenology.leafProgress * 1.6),
        });
      }
    }
  };

  // This season's leaves (standing, then fallen as litter after their own fall day).
  if (cohort && (mode === 'current' || mode === 'current-dry')) {
    addLeaves(cohort, cohortAge, { phase: 'standing' });
  } else if (cohort && mode === 'previous-dry') {
    // Last year's stand: its leaves have all fallen; the stems still stand.
    addLeaves(cohort, cohortAge, { phase: 'fallen' });
  }
  // Last year's litter and low shoots, where the stems have been cut or are about to be.
  if (ageYears > 0 && (mode === 'dormant' || (mode === 'current' && day < calendar.litterClearEnd))) {
    const previous = buildCohort(model, ageYears - 1, { stemScaleOf: 1, stemGrowth: 1, lateralGrowthValue: 1 });
    addLeaves(previous, ageYears - 1, { phase: 'fallen', litterClearing: mode === 'current' });
  }

  const heads = [];
  if (cohort) {
    for (const shoot of cohort.activeShoots) {
      if (cohortAge < 1) continue;
      const clusterCap = clustersOnStem(shoot, cohortAge, model.clusterScale);
      for (const head of shoot.heads) {
        if (head.order >= clusterCap) continue;
        const axis = axisMap.get(head.axisId);
        if (!axis) continue;
        const state = localHeadState(head, phenology, dryMode);
        if (!state.visible) continue;
        const tip = axis.points.at(-1);
        const before = axis.points.at(-2);
        const stemDirection = normalize(subtract(tip, before));
        heads.push({
          id: head.id,
          axisId: head.axisId,
          lateral: head.lateral,
          visible: true,
          position: tip,
          direction: normalize(add(scale(head.direction, 0.75), scale(stemDirection, 0.25))),
          spin: head.spin,
          diameterM: head.diameterM * (cohortAge === 1 ? 0.92 : 1) * state.visualScale,
          ...state,
        });
      }
    }
  }

  const visibleStems = axes.filter((axis) => axis.kind === 'main').length;
  const flowersPerCluster = (profile.inflorescence.ballsPerCluster[0] + profile.inflorescence.ballsPerCluster[1]) / 2;
  const openFlowersPerBall = (profile.inflorescence.openFlowersPerBall[0] + profile.inflorescence.openFlowersPerBall[1]) / 2;
  const open = heads.filter((h) => h.openness > 0.5);
  const stats = {
    visibleShoots: visibleStems,
    visibleStems,
    visibleAxes: axes.length,
    visibleLeaves: leaves.length,
    visibleLitterLeaves: leaves.filter((l) => l.fallen).length,
    visibleHeads: heads.length,
    // A cluster counts as open when most of its flowers are open (see openness).
    visibleFlowers: open.length,
    visibleFlowerBuds: heads.filter((h) => h.stage === 'bud').length,
    visibleFadedHeads: heads.filter((h) => h.stage === 'fading' || h.stage === 'pale').length,
    visibleSeedHeads: heads.filter((h) => h.stage === 'seed' || h.stage === 'winter').length,
    // Open clusters times balls times open flowers per ball: an estimate built on two assumptions.
    visibleOpenFlowerEstimate: Math.round(heads.reduce((sum, h) => sum + h.openness, 0) * flowersPerCluster * openFlowersPerBall),
    flowersOnCurrentSeasonStems: true,
  };

  return {
    species: model.species,
    cultivar: model.cultivar,
    seed,
    ageYears,
    dayOfYear: day,
    mode,
    crown: {
      radiusM: sampleAnchors(profile.architecture.crownRadiusAnchorsM, cohortAge),
      shootSites: cohort ? cohort.activeShoots.length : 0,
    },
    dimensions: dimensionsFor(axes, leaves, heads),
    phenology,
    careHints: getTenuifoliumCareHints(day, { seasonProfile, offsetDays }),
    provenance: {
      observedDisplay: profile.flowering.observedDisplay,
      sources: TENUIFOLIUM_SOURCES,
      rendererAssumptions: TENUIFOLIUM_RENDER_ASSUMPTIONS,
    },
    shoots: (cohort ? cohort.activeShoots : []).map((shoot) => ({ id: shoot.id, sequence: shoot.sequence, birthAgeYears: shoot.birthAgeYears })),
    axes,
    leaves,
    heads,
    stats,
    appliedEvents: [],
  };
}
