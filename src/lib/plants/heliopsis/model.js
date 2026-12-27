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
  vector,
} from '../../model-math.js';
import { getHelianthoidesCareHints, getHelianthoidesPhenology } from './phenology.js';
import {
  HELIANTHOIDES_PROFILE,
  HELIANTHOIDES_RENDER_ASSUMPTIONS,
  HELIANTHOIDES_SOURCES,
} from './helianthoides.js';

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const UP = vector(0, 1, 0);
const MODEL_KIND = 'heliopsis-helianthoides-growth-model';
const ARCH = HELIANTHOIDES_PROFILE.architecture;
const STEM = HELIANTHOIDES_PROFILE.stem;
const LEAF = HELIANTHOIDES_PROFILE.leaf;
const HEAD = HELIANTHOIDES_PROFILE.head;
const FLOWER = HELIANTHOIDES_PROFILE.flowering;
const MATURE_AGE = 5;
const LATE_HEAD_EVERY = 6;
/** Radius of the mound's surface at a share of its stem's height. */
const moundRadius = (share) =>
  ARCH.moundRadiusM * Math.sqrt(Math.max(0.2, 1 - ((share - 0.5) / 0.68) ** 2));
/** Heights of a stem's flowering branches, as shares of its height. */
const HEAD_SHARES = Object.freeze([0.97, 0.82, 0.68, 0.91, 0.75, 1, 0.6, 0.86, 0.72, 0.94, 0.65, 0.79]);
const atAge = (anchors, age) => sampleAnchors(anchors, Math.min(age, MATURE_AGE));

/** Days later than a mature clump that a young clump blooms (assumption). */
const bloomDelayDays = (ageYears) => (ageYears <= 1 ? 7 : ageYears === 2 ? 3 : 0);

function countsByAge(seed, maxYears) {
  const headFactor = randomRange(seed, ['head-factor'], 0.92, 1.08);
  const firstYear = Math.floor(randomRange(seed, ['first-year-heads'], 3, 6));
  const stems = [];
  const heads = [];
  for (let age = 0; age <= maxYears; age += 1) {
    stems.push(Math.round(atAge(ARCH.shootCountAnchors, age)));
    const h = age === 0 ? firstYear : Math.round(atAge(ARCH.headCountAnchors, age) * headFactor);
    heads.push(Math.max(heads.at(-1) ?? 0, h));
  }
  return { stems, heads };
}

/** Which stem carries each head, as the clump grows year by year. */
function allocateHeads(counts, maxYears) {
  const stems = [];
  let total = 0;
  const newHead = (stem, age) => {
    stem.heads.push({ slot: stem.heads.length, birthAgeYears: age, index: total });
    total += 1;
  };
  for (let age = 0; age <= maxYears; age += 1) {
    while (stems.length < counts.stems[age]) {
      const stem = { sequence: stems.length, birthAgeYears: age, heads: [] };
      stems.push(stem);
      newHead(stem, age);
    }
    while (total < counts.heads[age]) {
      // The stem with the fewest heads takes the next one.
      newHead(stems.reduce((a, b) => (b.heads.length < a.heads.length ? b : a)), age);
    }
  }
  return stems;
}

/** Point a given share of the way along a polyline of near-equal sections. */
function pointAt(points, fraction) {
  const x = clamp01(fraction) * (points.length - 1);
  const i = Math.min(points.length - 2, Math.floor(x));
  const t = x - i;
  return add(points[i], scale(subtract(points[i + 1], points[i]), t));
}

/** A smooth single arc that leaves its parent outward and ends near upright. */
function arc(origin, target, out, sections) {
  const rise = target.y - origin.y;
  const control = add(origin, add(scale(out, 0.9), scale(UP, rise * 0.3)));
  return Array.from({ length: sections + 1 }, (_, i) => {
    const t = i / sections;
    return add(
      add(scale(origin, (1 - t) ** 2), scale(control, 2 * t * (1 - t))),
      scale(target, t * t),
    );
  });
}

function makeHead(seed, stemId, axisId, head, late) {
  const id = `${axisId}:head${late ? ':late' : ''}`;
  const u = keyedRandom(seed, id, 'open');
  const early = !late && keyedRandom(seed, id, 'early') < 0.06;
  // Baseline opening day: a few early heads from mid June, the main flush from
  // late June into July, and a small late share for August and September.
  const openDay = late ? 232 + 26 * u : early ? 166 + 8 * u : 176 + 28 * Math.pow(u, 0.9);
  const durationDays = late
    ? randomRange(seed, [id, 'duration'], ...FLOWER.lateDurationDays)
    : randomRange(seed, [id, 'duration'], ...FLOWER.openDurationDays);
  const tiltAzimuth = randomRange(seed, [id, 'tilt-azimuth'], 0, Math.PI * 2);
  const tilt = randomRange(seed, [id, 'tilt'], 0.03, 0.3);
  return {
    id,
    stemId,
    axisId,
    birthAgeYears: head.birthAgeYears,
    openDay,
    durationDays,
    // A first-year plug flowers only in August and September (owner).
    firstYearOpenDay: 214 + 26 * keyedRandom(seed, id, 'first-open'),
    firstYearDurationDays: randomRange(seed, [id, 'first-duration'], 24, 32),
    late,
    tiltX: Math.cos(tiltAzimuth) * tilt,
    tiltZ: Math.sin(tiltAzimuth) * tilt,
    spin: randomRange(seed, [id, 'spin'], 0, Math.PI * 2),
    sizeScale: randomRange(seed, [id, 'size'], 0.92, 1.1),
    winterRetention: keyedRandom(seed, id, 'winter-retention'),
  };
}

function makeLeaf(seed, id, axisId, fraction, azimuth, birthAgeYears, sizeFactor, elevation) {
  return {
    id,
    axisId,
    fraction,
    azimuth,
    birthAgeYears,
    sizeFactor,
    elevation,
    roll: randomRange(seed, [id, 'roll'], -0.75, 0.75),
    dropOrder: keyedRandom(seed, id, 'drop-order'),
    clings: keyedRandom(seed, id, 'clings') < 0.03,
  };
}

/** A pair of opposite leaves at one node. */
function leafPair(seed, idBase, axisId, fraction, azimuth, birthAgeYears, size, elevation) {
  return [0, 1].map((k) => {
    const id = `${idBase}:${k}`;
    return makeLeaf(
      seed,
      id,
      axisId,
      fraction,
      azimuth + k * Math.PI + randomRange(seed, [id, 'azimuth'], -0.2, 0.2),
      birthAgeYears,
      size * randomRange(seed, [id, 'size'], 0.88, 1.1),
      elevation + randomRange(seed, [id, 'elevation'], -0.35, 0.3),
    );
  });
}

function makeStem(seed, plan) {
  const id = `helianthoides:stem:${String(plan.sequence).padStart(2, '0')}`;
  // The first stem is the centre of the clump; later ones fill outward.
  const radialFraction = Math.sqrt((plan.sequence + 0.2) / ARCH.maximumPrimaryShoots);
  const azimuth = plan.sequence * GOLDEN_ANGLE + randomRange(seed, [id, 'azimuth'], -0.25, 0.25);
  const rootRadius = ARCH.matureCrownRadiusM * radialFraction;
  const root = vector(Math.cos(azimuth) * rootRadius, 0, Math.sin(azimuth) * rootRadius);
  const leanAzimuth = azimuth + randomRange(seed, [id, 'lean-azimuth'], -0.3, 0.3);
  const outward = vector(Math.cos(leanAzimuth), 0, Math.sin(leanAzimuth));
  const tipTiltDegrees = Math.max(
    0.5,
    lerp(ARCH.leanTipDegreesCentre, ARCH.leanTipDegreesEdge, Math.pow(radialFraction, 1.5)) +
      randomRange(seed, [id, 'lean-jitter'], -ARCH.leanJitterDeg, ARCH.leanJitterDeg),
  );
  // The central stem is the tallest and the outer ones shorter: a domed mound.
  const height =
    STEM.stemMaxHeightM *
    (plan.sequence === 0
      ? 1
      : lerp(1, 0.8, radialFraction ** 2) * randomRange(seed, [id, 'height'], ...STEM.heightShare));
  const mainId = `${id}:axis:main`;
  const sections = growWoodyAxis({
    origin: root,
    orientation: orientationFor(UP),
    length: height,
    radius: randomRange(seed, [id, 'radius'], ...STEM.baseRadiusM),
    sectionCount: STEM.mainAxisSections,
    gnarliness: 0.0001,
    taper: 0.45,
    force: { direction: UP, strength: 0.000008 },
    rng: axisRng(seed, mainId),
  });
  const flare = (Math.tan((tipTiltDegrees * Math.PI) / 180) / 2) * height;
  const last = sections.length - 1;
  const main = {
    id: mainId,
    shootId: id,
    shootRoot: root,
    kind: 'main',
    birthAgeYears: plan.birthAgeYears,
    parentAxisId: null,
    parentFraction: 0,
    tipTiltDegrees,
    points: sections.map((s, i) =>
      add(vector(s.origin.x, s.origin.y, s.origin.z), scale(outward, flare * (i / last) ** 2)),
    ),
    radii: sections.map((s) => s.radius),
  };
  const axes = [main];
  const leaves = [];
  const heads = [];
  const turn = azimuth + randomRange(seed, [id, 'turn'], 0, Math.PI);

  const pairs = plan.birthAgeYears === 0 ? STEM.leafPairsFirstYear : STEM.leafPairs;
  for (let node = 0; node < pairs; node += 1) {
    const share = node / (pairs - 1);
    const fraction = lerp(0.07, STEM.leafReachFraction, share);
    const size = lerp(0.9, 1, clamp01(share * 4)) * lerp(1, LEAF.topCardLengthM / LEAF.cardLengthM, clamp01((share - 0.6) / 0.4));
    leaves.push(
      ...leafPair(seed, `${id}:leaf:${node}`, mainId, fraction, turn + node * (Math.PI / 2),
        plan.birthAgeYears, size, lerp(0.05, 0.55, share ** 2)),
    );
  }

  const top = main.points[last];
  const addAxis = (target, parentFraction, key, birthAgeYears, extra = {}) => {
    const origin = pointAt(main.points, parentFraction);
    const count = extra.count ?? STEM.lateralAxisSections;
    const out = vector((target.x - origin.x) * 0.7, 0, (target.z - origin.z) * 0.7);
    const axis = {
      id: `${id}:axis:${key}`,
      shootId: id,
      shootRoot: root,
      kind: 'lateral',
      birthAgeYears,
      parentAxisId: mainId,
      parentFraction,
      points: arc(origin, target, out, count),
      radii: Array.from({ length: count + 1 }, (_, i) => STEM.branchRadiusM * (1 - 0.3 * (i / count))),
      ...extra,
    };
    axes.push(axis);
    return axis;
  };
  /** A branch from the main stem out to the surface of the mound. */
  const toMound = (key, azimuthAt, share, depth, rise, birthAgeYears, extra) => {
    const y = top.y * share;
    const radial = moundRadius(share) * depth;
    const target = vector(Math.cos(azimuthAt) * radial, y, Math.sin(azimuthAt) * radial);
    const fraction = clamp01(Math.max(0.06, Math.min(0.88 * top.y, y - rise) / top.y));
    return addAxis(target, fraction, key, birthAgeYears, extra);
  };
  // The stem's own side of the clump; the central stem branches all round.
  const sector = plan.sequence === 0 ? Math.PI : 1.15;

  // Leafy side shoots fill the lower and middle of the mound. They are soft
  // growth that does not stand through winter.
  const shoots = plan.birthAgeYears > 0 ? STEM.leafyShoots : 2;
  for (let index = 0; index < shoots; index += 1) {
    const key = `shoot:${index}`;
    const side = azimuth + randomRange(seed, [id, key, 'side'], -1, 1) * sector +
      (plan.sequence === 0 ? index * 2.2 : 0);
    const share = 0.14 + (0.5 * (index + randomRange(seed, [id, key, 'share'], 0.1, 0.9))) / shoots;
    const axis = toMound(key, side, share, randomRange(seed, [id, key, 'depth'], 0.75, 1),
      randomRange(seed, [id, key, 'rise'], 0.08, 0.18), plan.birthAgeYears, { count: 1, leafy: true });
    leaves.push(
      ...leafPair(seed, `${axis.id}:leaf:2`, axis.id, 0.3, side + 0.5, plan.birthAgeYears, 0.85, 0.05),
      ...leafPair(seed, `${axis.id}:leaf:0`, axis.id, 0.65, side + Math.PI / 2, plan.birthAgeYears, 0.82, 0.15),
      ...leafPair(seed, `${axis.id}:leaf:1`, axis.id, 1, side + 0.2, plan.birthAgeYears, 0.68, 0.35),
    );
  }

  for (const head of plan.heads) {
    const { slot } = head;
    let axis = main;
    if (slot > 0) {
      // Flowering branches end on the mound's surface, over the top and down
      // the outer face.
      const key = `lateral:${slot}`;
      const side = azimuth + ((keyedRandom(seed, id, key, 'side') + slot * 0.618) % 1 * 2 - 1) * sector +
        (plan.sequence === 0 ? slot * GOLDEN_ANGLE : 0);
      const share = HEAD_SHARES[(slot - 1) % HEAD_SHARES.length] + randomRange(seed, [id, key, 'share'], -0.04, 0.04);
      axis = toMound(key, side, share, randomRange(seed, [id, key, 'depth'], 0.72, 1.02),
        randomRange(seed, [id, key, 'rise'], 0.28, 0.46), head.birthAgeYears);
      // Leaves right under the head; only a short bare stalk above them.
      const length = axis.points.slice(1).reduce((sum, p, i) => {
        const d = subtract(p, axis.points[i]);
        return sum + Math.hypot(d.x, d.y, d.z);
      }, 0);
      const under = Math.max(0.3, Math.min(0.9, 1 - STEM.bareStalkM / length));
      leaves.push(
        ...leafPair(seed, `${axis.id}:leaf:0`, axis.id, under, side + Math.PI / 2, head.birthAgeYears, 0.72, 0.35),
      );
      // A second pair half way along the longer branches.
      if (length > 0.34) {
        leaves.push(
          ...leafPair(seed, `${axis.id}:leaf:1`, axis.id, under * 0.62, side, head.birthAgeYears, 0.8, 0.2),
        );
      }
    }
    heads.push(makeHead(seed, id, axis.id, head, false));
  }
  // Extra late heads for August to October, on their own short forks.
  for (const head of plan.heads) {
    if (head.index % LATE_HEAD_EVERY !== 5) continue;
    const key = `late:${head.slot}`;
    const side = azimuth + randomRange(seed, [id, key, 'side'], -1, 1) * sector;
    const axis = toMound(key, side, randomRange(seed, [id, key, 'height'], 0.6, 0.88), 0.95, 0.22,
      head.birthAgeYears, { count: 2, late: true });
    heads.push(makeHead(seed, id, axis.id, head, true));
  }

  return { id, sequence: plan.sequence, birthAgeYears: plan.birthAgeYears, root, axes, leaves, heads };
}

/** Build the finite all-ages clump and annual shoot sites once. */
export function createHelianthoidesModel({ seed = 'heliopsis-demo', maxYears = ARCH.modelHorizonYears } = {}) {
  if (!['string', 'number'].includes(typeof seed)) throw new TypeError('seed must be a string or number');
  if (!Number.isInteger(maxYears) || maxYears < 1 || maxYears > 50) {
    throw new RangeError('maxYears must be an integer from 1 to 50');
  }
  const counts = countsByAge(seed, maxYears);
  const shoots = allocateHeads(counts, maxYears).map((plan) => makeStem(seed, plan));
  return deepFreeze({
    schemaVersion: 1,
    kind: MODEL_KIND,
    species: HELIANTHOIDES_PROFILE.species,
    cultivar: HELIANTHOIDES_PROFILE.cultivar,
    seed: String(seed),
    maxYears,
    metresPerUnit: HELIANTHOIDES_PROFILE.metresPerUnit,
    counts,
    shoots,
  });
}

function plantMode(phenology, ageYears) {
  const day = phenology.dayOfYear;
  const { calendar } = phenology;
  if (day < calendar.cutbackEnd) {
    return ageYears > 0 && phenology.standingDryVisibility > 0.01 ? 'previous-dry' : 'dormant';
  }
  if (day >= calendar.dryFull) return 'current-dry';
  if (day >= calendar.emergenceStart) return 'current';
  return 'dormant';
}

function overwinterWeathering(phenology) {
  const { dayOfYear: day, calendar } = phenology;
  const elapsed = day >= calendar.dryFull ? day - calendar.dryFull : day + 365 - calendar.dryFull;
  return clamp01(elapsed / 140);
}

/** Share of full stem height reached on a day. A plug grows more slowly. */
function stemGrowthAt(day, shiftDays, ageYears) {
  const anchors = ageYears === 0
    ? [[99, 0], [100, 0.17], [140, 0.26], [175, 0.62], [213, 1]]
    : [[99, 0], [100, 0.05], [118, 0.15], [145, 0.55], [169, 1]];
  return sampleAnchors(anchors, day - shiftDays);
}

function headState(head, phenology, cohortAgeYears, dryMode) {
  if (dryMode) {
    const weathering = overwinterWeathering(phenology);
    return {
      visible: head.winterRetention > 0.02 + weathering * 0.08,
      stage: 'winter',
      openProgress: 1,
      rayVisibility: 0,
      rays: null,
      coneRise: 1,
      visualScale: 1,
      weathering,
    };
  }
  const first = cohortAgeYears === 0;
  if (first && head.late) return { visible: false };
  const day = phenology.dayOfYear;
  const open =
    (first ? head.firstYearOpenDay : head.openDay + bloomDelayDays(cohortAgeYears)) + phenology.shiftDays;
  const closes = open + (first ? head.firstYearDurationDays : head.durationDays);
  // Small buds sit on the stalk tips as soon as the stems are up, so no stalk
  // ends bare; late heads bud on their own forks, which appear with them.
  const budFrom = head.late
    ? open - FLOWER.budDays
    : Math.min(
        open - FLOWER.budDays,
        phenology.calendar.budStart + (first ? 25 : bloomDelayDays(cohortAgeYears)),
      );
  if (day < budFrom) return { visible: false };
  const faded = closes + FLOWER.fadingDays;
  const base = { visible: true, rayVisibility: 0, rays: null, openProgress: 0, coneRise: 0, weathering: 0, visualScale: 1, maturity: 0 };
  if (day < open) {
    const t = progress(day, open - FLOWER.budDays, open);
    return { ...base, stage: 'bud', visualScale: lerp(0.45, 0.9, smoothstep01(t)) };
  }
  if (day < open + FLOWER.openingDays) {
    const t = progress(day, open, open + FLOWER.openingDays);
    // Short pale rays standing up, then lowering.
    return {
      ...base,
      stage: 'opening',
      openProgress: t,
      visualScale: lerp(0.9, 1, t),
      rays: { tone: 'opening', count: 8, elevation: lerp(1.25, 0.4, t), length: lerp(0.4, 0.85, t) },
    };
  }
  if (day < closes) {
    return { ...base, stage: 'open', openProgress: 1, rayVisibility: 1, maturity: progress(day, open, closes) };
  }
  if (day < faded) {
    const t = progress(day, closes, faded);
    return {
      ...base,
      stage: 'fading',
      openProgress: 1,
      coneRise: 0.5 * t,
      maturity: 1,
      rays: { tone: 'faded', count: 5, elevation: -lerp(0.5, 1.25, t), length: 1 },
    };
  }
  const old = progress(day, faded, faded + 24);
  return {
    ...base,
    stage: 'seed',
    openProgress: 1,
    coneRise: lerp(0.5, 1, old),
    maturity: 1,
    rays: old < 1 && head.winterRetention > 0.35
      ? { tone: 'dry', count: 2, elevation: -1.35, length: lerp(0.8, 0.45, old) }
      : null,
  };
}

function leafFrame(azimuth, elevation) {
  const outward = vector(Math.cos(azimuth), 0, Math.sin(azimuth));
  const direction = normalize(add(scale(outward, Math.cos(elevation)), scale(UP, Math.sin(elevation))));
  const normal = normalize(add(scale(outward, -Math.sin(elevation)), scale(UP, Math.cos(elevation))));
  return { direction, normal };
}

/** Green or browning leaf on the growing stem, or a curled one left clinging. */
function evaluateStemLeaf(leaf, ctx) {
  const { mode, axisMap, phenology, cohortAgeYears, stemGrowth, seed } = ctx;
  const day = phenology.dayOfYear;
  const { calendar } = phenology;
  const axis = axisMap.get(leaf.axisId);
  if (!axis || mode === 'dormant') return null;
  const dry = mode !== 'current';
  const fallDay = calendar.leafFallStart + leaf.dropOrder * (calendar.leafFallEnd - calendar.leafFallStart);
  const gone = dry || day >= fallDay;
  if (gone && !leaf.clings) return null;
  if (gone && mode === 'current-dry' && day < fallDay) return null;
  const position = pointAt(axis.points, leaf.fraction);
  const firstYear = cohortAgeYears === 0;
  const full = LEAF.cardLengthM * leaf.sizeFactor * (firstYear ? 0.68 : cohortAgeYears === 1 ? 0.9 : 1);
  if (gone) {
    // Curled narrow and hanging down along its own stalk, a little clear of it,
    // so that even from a distance it belongs to the stem.
    const along = normalize(subtract(
      pointAt(axis.points, Math.min(1, leaf.fraction + 0.05)),
      pointAt(axis.points, Math.max(0, leaf.fraction - 0.05))));
    const out = vector(Math.cos(leaf.azimuth), 0, Math.sin(leaf.azimuth));
    const direction = normalize(add(scale(along, -1), scale(out, 0.16)));
    const lengthM = full * 0.65;
    return {
      id: leaf.id, axisId: leaf.axisId, visible: true, kind: 'stem', litter: false, clinging: true,
      position, direction, normal: out, roll: leaf.roll * 0.3, fraction: leaf.fraction,
      lengthM, widthM: lengthM * 0.42,
      autumnProgress: 1, youngness: 0, seed,
    };
  }
  // Low nodes open first; every node shows at least a small young leaf.
  const expansion = lerp(0.38, 1, smoothstep01(clamp01((stemGrowth * 1.3 - leaf.fraction * 0.6) / 0.5)));
  const lengthM = full * expansion;
  // Young shoots hold their leaves up.
  const youngness = 1 - smoothstep01(progress(stemGrowth, 0.2, 0.8));
  const { direction, normal } = leafFrame(leaf.azimuth, lerp(leaf.elevation, 0.75, youngness));
  return {
    id: leaf.id, axisId: leaf.axisId, visible: true, kind: 'stem', litter: false, clinging: false,
    position, direction, normal, roll: leaf.roll, fraction: leaf.fraction,
    lengthM, widthM: lengthM * LEAF.widthToLength * lerp(1, 1.2, youngness),
    autumnProgress: phenology.autumnProgress, youngness, seed,
  };
}

/**
 * A fallen leaf lying flat near the crown. It is never cleaned up: it stays
 * from its drop day through winter and is covered by new growth over the month
 * after emergence. A fast decomposer leaves no litter.
 */
function evaluateLitterLeaf(leaf, ctx) {
  if (LEAF.leafLitterDecomposition === 'fast') return null;
  const { phenology, litterAge, seed } = ctx;
  const day = phenology.dayOfYear;
  const { calendar } = phenology;
  if (day < calendar.stemElongationStart + 14) {
    const coverDay = calendar.emergenceStart + 2 + keyedRandom(seed, leaf.id, 'litter-cover') * LEAF.litterCoverDays;
    if (day >= coverDay) return null;
  } else if (day < calendar.leafFallStart + leaf.dropOrder * (calendar.leafFallEnd - calendar.leafFallStart)) {
    return null;
  }
  const spreadRadius = atAge(ARCH.spreadByAgeM, litterAge) / 2;
  const crownRadius = Math.max(0.03, atAge(ARCH.crownRadiusAnchorsM, litterAge)) * 1.3;
  const radius = crownRadius * Math.sqrt(keyedRandom(seed, leaf.id, 'litter-radius'));
  const around = keyedRandom(seed, leaf.id, 'litter-around') * Math.PI * 2;
  const azimuth = keyedRandom(seed, leaf.id, 'litter-azimuth') * Math.PI * 2;
  const lengthM = Math.min(
    LEAF.cardLengthM * leaf.sizeFactor * LEAF.litterScale,
    Math.max(0.025, spreadRadius - radius),
  );
  const { direction, normal } = leafFrame(azimuth, 0.02);
  return {
    id: `${leaf.id}:litter`, visible: true, kind: 'stem', litter: true, clinging: false,
    position: vector(Math.cos(around) * radius, 0.003 + 0.004 * keyedRandom(seed, leaf.id, 'litter-y'), Math.sin(around) * radius),
    direction, normal, roll: leaf.roll * 0.3, fraction: 0,
    lengthM, widthM: lengthM * LEAF.widthToLength,
    autumnProgress: 1, youngness: 0, seed,
  };
}

function dimensionsFor(axes, leaves, heads) {
  let heightM = 0;
  let radiusM = 0;
  let headRadiusM = 0;
  let lowestHeadM = Infinity;
  for (const axis of axes) {
    for (const p of axis.points) {
      heightM = Math.max(heightM, p.y);
      radiusM = Math.max(radiusM, Math.hypot(p.x, p.z));
    }
  }
  for (const leaf of leaves) {
    const tip = add(leaf.position, scale(leaf.direction, leaf.lengthM));
    heightM = Math.max(heightM, tip.y);
    if (!leaf.litter) radiusM = Math.max(radiusM, Math.hypot(tip.x, tip.z) * 0.9);
    else radiusM = Math.max(radiusM, Math.hypot(tip.x, tip.z));
  }
  for (const head of heads) {
    heightM = Math.max(heightM, head.position.y + HEAD.coneHeightM * head.visualScale * head.headScale);
    const reach = Math.hypot(head.position.x, head.position.z) + HEAD.diameterM / 2;
    radiusM = Math.max(radiusM, reach);
    headRadiusM = Math.max(headRadiusM, reach);
    lowestHeadM = Math.min(lowestHeadM, head.position.y);
  }
  return {
    heightM,
    radiusM,
    spreadM: radiusM * 2,
    headWidthM: headRadiusM * 2,
    lowestHeadFraction: heads.length ? lowestHeadM / heightM : null,
  };
}

/** Mean chord tilt and tip-tangent tilt of the standing stems, in degrees. */
function leanStats(axes) {
  const mains = axes.filter((a) => a.kind === 'main');
  if (mains.length === 0) return { degrees: 0, tipDegrees: 0, maxTipDegrees: 0 };
  const deg = (v) => (Math.atan2(Math.hypot(v.x, v.z), v.y) * 180) / Math.PI;
  const chords = mains.map((a) => deg(subtract(a.points.at(-1), a.points[0])));
  const tips = mains.map((a) => deg(subtract(a.points.at(-1), a.points.at(-2))));
  const mean = (v) => v.reduce((x, y) => x + y, 0) / v.length;
  return { degrees: mean(chords), tipDegrees: mean(tips), maxTipDegrees: Math.max(...tips) };
}

/** Evaluate the immutable clump at one age and calendar day. */
export function evaluateHelianthoidesModel(
  model,
  { ageYears = 0, dayOfYear = 208, events = [], seasonProfile = 'typical', offsetDays = 0 } = {},
) {
  if (!model || model.kind !== MODEL_KIND) throw new TypeError('Expected a model returned by createHelianthoidesModel');
  if (!Number.isInteger(ageYears) || ageYears < 0 || ageYears > model.maxYears) {
    throw new RangeError(`ageYears must be an integer between 0 and ${model.maxYears}`);
  }
  if (!Array.isArray(events)) throw new TypeError('events must be an array');
  if (events.length > 0) {
    throw new RangeError('False sunflower exposes no care events; the winter stand and spring cutback are part of its calendar.');
  }
  const phenology = getHelianthoidesPhenology(dayOfYear, { seasonProfile, offsetDays });
  const day = phenology.dayOfYear;
  const { calendar } = phenology;
  const mode = plantMode(phenology, ageYears);
  const cohortAgeYears = mode === 'previous-dry' ? ageYears - 1 : ageYears;
  const dryMode = mode === 'previous-dry' || mode === 'current-dry';
  const ageScale = atAge(ARCH.stemHeightScaleAnchors, cohortAgeYears);
  const crownRadius = atAge(ARCH.crownRadiusAnchorsM, cohortAgeYears);
  const crownScale = crownRadius / ARCH.matureCrownRadiusM;
  const stemGrowth = dryMode ? 1 : mode === 'current' ? stemGrowthAt(day, phenology.shiftDays, cohortAgeYears) : 0;
  const lateralGrowth = dryMode ? 1 : smoothstep01(progress(stemGrowth, 0.65, 0.95));
  const weathering = dryMode ? overwinterWeathering(phenology) : 0;
  const active = model.shoots.filter((s) => s.birthAgeYears <= cohortAgeYears);

  const axes = [];
  const axisMap = new Map();
  if (mode !== 'dormant' && stemGrowth > 0.001) {
    for (const shoot of active) {
      if (
        mode === 'previous-dry' &&
        keyedRandom(model.seed, shoot.id, 'spring-cutback-order') >= phenology.standingDryVisibility
      ) {
        continue;
      }
      const root = scale(shoot.root, crownScale);
      for (const source of shoot.axes) {
        if (source.birthAgeYears > cohortAgeYears || (source.late && cohortAgeYears === 0)) continue;
        if (source.leafy && dryMode) continue;
        let points;
        if (source.kind === 'main') {
          points = source.points.map((p) => add(root, scale(subtract(p, shoot.root), ageScale * stemGrowth)));
        } else {
          const parent = axisMap.get(source.parentAxisId);
          if (!parent || lateralGrowth <= 0.002) continue;
          const origin = pointAt(parent.points, source.parentFraction);
          // Dead stalks draw in and stand more upright.
          const wide = ageScale * lateralGrowth * atAge(ARCH.moundWidthScaleAnchors, cohortAgeYears) *
            (dryMode ? 0.78 : 1);
          points = source.points.map((p) => {
            const d = subtract(p, source.points[0]);
            return add(origin, vector(d.x * wide, d.y * ageScale * lateralGrowth, d.z * wide));
          });
        }
        const axis = {
          ...source,
          root: points[0],
          points,
          visible: true,
          cohort: dryMode ? 'dry' : 'current',
          weathering,
          radiusScale: lerp(0.65, 1, ageScale) * lerp(0.6, 1, stemGrowth),
        };
        axes.push(axis);
        axisMap.set(axis.id, axis);
      }
    }
  }

  const leaves = [];
  const litterAge =
    day < calendar.stemElongationStart + 14 ? ageYears - 1 : day >= calendar.leafFallStart ? ageYears : -1;
  const ctx = { mode, axisMap, phenology, cohortAgeYears, stemGrowth, litterAge, seed: model.seed };
  for (const shoot of model.shoots) {
    for (const leaf of shoot.leaves) {
      if (shoot.birthAgeYears <= cohortAgeYears && leaf.birthAgeYears <= cohortAgeYears) {
        const standing = evaluateStemLeaf(leaf, ctx);
        if (standing) leaves.push(standing);
        // A leaf still on the stem this season is not also on the ground.
        if (standing && day >= calendar.stemElongationStart + 14) continue;
      }
      if (
        litterAge >= 0 &&
        !leaf.clings &&
        shoot.birthAgeYears <= litterAge &&
        leaf.birthAgeYears <= litterAge
      ) {
        const fallen = evaluateLitterLeaf(leaf, ctx);
        if (fallen) leaves.push(fallen);
      }
    }
  }

  const heads = [];
  const headScale = lerp(0.94, 1, ageScale);
  for (const shoot of active) {
    for (const head of shoot.heads) {
      if (head.birthAgeYears > cohortAgeYears) continue;
      const axis = axisMap.get(head.axisId);
      if (!axis) continue;
      const state = headState(head, phenology, cohortAgeYears, dryMode);
      if (!state.visible) continue;
      heads.push({
        id: head.id,
        axisId: head.axisId,
        lateral: axis.kind !== 'main',
        position: axis.points.at(-1),
        direction: normalize(add(UP, vector(
          head.tiltX + axis.points.at(-1).x * 1.6, 0, head.tiltZ + axis.points.at(-1).z * 1.6))),
        spin: head.spin,
        headScale: headScale * head.sizeScale,
        ...state,
      });
    }
  }

  // A late head's fork is only drawn once it carries a head.
  const carrying = new Set(heads.map((h) => h.axisId));
  const drawnAxes = axes.filter((a) => !a.late || carrying.has(a.id));

  const count = (stage) => heads.filter((h) => h.stage === stage).length;
  const visibleStems = drawnAxes.filter((a) => a.kind === 'main').length;
  const stats = {
    visibleShoots: visibleStems,
    visibleStems,
    visibleAxes: drawnAxes.length,
    visibleLeaves: leaves.length,
    visibleBasalLeaves: 0,
    visibleLitterLeaves: leaves.filter((l) => l.litter).length,
    visibleHeads: heads.length,
    visibleFlowers: count('open') + count('opening'),
    visibleFlowerBuds: count('bud'),
    visibleFadedHeads: count('fading'),
    visibleSeedHeads: count('seed') + count('winter'),
    flowersOnCurrentSeasonStems: true,
  };

  return {
    species: model.species,
    cultivar: model.cultivar,
    seed: model.seed,
    ageYears,
    dayOfYear: day,
    mode,
    lean: leanStats(drawnAxes),
    crown: { radiusM: crownRadius, shootSites: active.length },
    dimensions: dimensionsFor(drawnAxes, leaves, heads),
    phenology,
    careHints: getHelianthoidesCareHints(day, { seasonProfile, offsetDays }),
    provenance: {
      observedDisplay: FLOWER.observedDisplay,
      sources: HELIANTHOIDES_SOURCES,
      rendererAssumptions: HELIANTHOIDES_RENDER_ASSUMPTIONS,
    },
    shoots: active.map((s) => ({ id: s.id, sequence: s.sequence, birthAgeYears: s.birthAgeYears })),
    axes: drawnAxes,
    leaves,
    heads,
    stats,
    appliedEvents: [],
  };
}
