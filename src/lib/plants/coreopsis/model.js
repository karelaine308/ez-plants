/**
 * The pure model: age and day to a plain-data snapshot. No Three.js. All
 * species numbers come from the profile passed in.
 */
import { keyedRandom, keyedRange } from '../../keyed-random.js';
import { add, clamp01, deepFreeze, lerp, normalize, progress, scale, smoothstep01, subtract, vector } from '../../model-math.js';
import { getCoreopsisCareHints, getCoreopsisPhenology } from './phenology.js';
import { LANCEOLATA_PROFILE, LANCEOLATA_SOURCES, LANCEOLATA_RENDER_ASSUMPTIONS } from './lanceolata.js';

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const TAU = Math.PI * 2;
const UP = vector(0, 1, 0);
const MODEL_KIND = 'coreopsis-growth-model';
/** How far a bud or head of size 1 reaches above its own stalk tip. */
const HEAD_RISE_M = 0.012;
const MAIN_POINTS = 4;
const STALK_POINTS = 5;
/** Least rise from the fork of a stalk to its head. */
const MIN_STALK_RISE_M = 0.07;

const pad = (n) => String(n).padStart(3, '0');
const ground = (azimuth) => vector(Math.cos(azimuth), 0, Math.sin(azimuth));
const wrap = (angle) => ((angle % TAU) + TAU) % TAU;

/** One head's place in the dome and its timing. */
function planHeads(seed, profile, age, dome, peakCount) {
  const f = profile.flowering;
  const key = (...k) => ['head', age, ...k];
  const groups = [
    { name: 'main', count: peakCount - Math.round(peakCount * f.budsAtPeakShare), open: f.mainOpenDays, duration: f.mainOpenDurationDays, lead: 14 },
    // A few heads still in bud at the peak.
    { name: 'bud', count: Math.round(peakCount * f.budsAtPeakShare), open: [163, 169], duration: f.julyDurationDays, lead: 14 },
    { name: 'july', count: Math.round(peakCount * f.julyShare), open: f.julyOpenDays, duration: f.julyDurationDays, lead: 5 },
    { name: 'august', count: Math.round(peakCount * f.augustShare), open: f.augustOpenDays, duration: f.augustDurationDays, lead: 8 },
  ];
  const { heightM, headRadiusM, openCentre } = dome;
  const heads = [];
  const atPeak = groups[0].count + groups[1].count;
  let peakIndex = 0;
  for (const group of groups) {
    for (let i = 0; i < group.count; i += 1) {
      const index = heads.length;
      const r = (k) => keyedRandom(seed, ...key(index, k));
      const late = group.name === 'july' || group.name === 'august';
      // Peak heads fill the disc evenly; later ones fall anywhere under it.
      const share = late ? r('radius') : (peakIndex + 0.5) / atPeak;
      const radial = Math.sqrt(openCentre * openCentre + (1 - openCentre * openCentre) * share);
      const azimuth = late ? r('azimuth') * TAU : peakIndex * GOLDEN_ANGLE + (r('azimuth') - 0.5) * 0.4;
      const radius = headRadiusM * Math.min(1, radial * (0.93 + 0.14 * r('jitter')));
      // A loose mound: heights scatter widely, and some outer heads hang low
      // and face out.
      const low = radial > 0.55 && r('low') < 0.34;
      let y = late
        ? heightM * lerp(0.6, 0.86, r('y'))
        : low
          ? heightM * lerp(0.5, 0.68, r('y'))
          : heightM * (1 - 0.22 * radial * radial - 0.3 * Math.pow(r('y'), 1.4));
      if (!late) peakIndex += 1;
      y = Math.max(heightM * 0.5, y) - HEAD_RISE_M;
      const lean = 0.32 * radial + (low ? 0.6 : 0);
      // The first head stands at the full height of the plant.
      if (index === 0) y = heightM - HEAD_RISE_M;
      const openDay = lerp(group.open[0], group.open[1], Math.pow(r('open'), group.name === 'main' ? 0.8 : 1));
      heads.push({
        index,
        group: group.name,
        target: vector(Math.cos(azimuth) * radius, y, Math.sin(azimuth) * radius),
        azimuth: wrap(azimuth),
        openDay,
        budDay: openDay - group.lead,
        durationDays: lerp(group.duration[0], group.duration[1], r('duration')),
        sizeScale: lerp(0.9, 1.12, r('size')),
        spin: r('spin') * TAU,
        tiltX: Math.cos(azimuth) * lean + (r('tilt-x') - 0.5) * 0.3,
        tiltZ: Math.sin(azimuth) * lean + (r('tilt-z') - 0.5) * 0.3,
        winterKept: r('winter') < profile.management.winterStalkRetention,
        winterOrder: r('winter-order'),
      });
    }
  }
  return heads;
}

/** One flower stalk: a curving, slightly wandering line from a fork to a head. */
function planStalk(seed, profile, age, stem, head) {
  const r = (k) => keyedRandom(seed, 'stalk', age, head.index, k);
  let node = r('node') < 0.5 ? MAIN_POINTS - 2 : MAIN_POINTS - 1;
  // A low head forks further down its stem.
  while (node > 1 && stem.points[node].y > head.target.y - MIN_STALK_RISE_M) node -= 1;
  const from = stem.points[node];
  const span = subtract(head.target, from);
  // Some stalks rise first and arch out; others go out and turn up.
  const outward = lerp(0.2, 0.85, r('bow'));
  const control = add(from, vector(span.x * outward, span.y * lerp(0.45, 0.8, r('rise')), span.z * outward));
  const flat = Math.hypot(span.x, span.z) || 1;
  const across = vector(-span.z / flat, 0, span.x / flat);
  const sway = (r('sway') - 0.5) * 0.05;
  const wiggle = (r('wiggle') - 0.5) * 0.01;
  const points = [];
  for (let p = 0; p < STALK_POINTS; p += 1) {
    const t = p / (STALK_POINTS - 1);
    const curve = add(add(scale(from, (1 - t) * (1 - t)), scale(control, 2 * t * (1 - t))), scale(head.target, t * t));
    points.push(add(curve, scale(across, sway * Math.sin(Math.PI * t) + wiggle * Math.sin(TAU * t))));
  }
  const leaves = [];
  if (r('leafy') < profile.leaf.stalkPairShare) {
    const turn = r('turn') * TAU;
    for (let half = 0; half < 2; half += 1) {
      const leafId = `coreopsis:${age}:head:${pad(head.index)}:leaf:${half}`;
      const q = (k) => keyedRandom(seed, leafId, k);
      leaves.push({
        id: leafId,
        along: lerp(0.12, 0.34, r('at')),
        azimuth: turn + half * Math.PI + (q('azimuth') - 0.5) * 0.5,
        elevation: 0.85 + (q('elevation') - 0.5) * 0.4,
        lengthM: profile.leaf.stalkPairLengthM * lerp(0.7, 1.25, q('length')),
        lobed: false,
        renew: q('renew'),
        drop: q('drop'),
      });
    }
  }
  return {
    id: `coreopsis:${age}:head:${pad(head.index)}`,
    stalkId: `coreopsis:${age}:stalk:${pad(head.index)}`,
    stemId: stem.id,
    node,
    points,
    leaves,
    thickness: lerp(0.86, 1.14, r('thickness')),
  };
}

/** The whole clump of one age: stems, stalks, heads and stem leaves. */
function planCohort(seed, profile, age) {
  const arch = profile.architecture;
  const heightM = arch.heightByAgeM[age] * keyedRange(seed, ['height'], 0.97, 1.03);
  const base = arch.stemCountByAge[age];
  const stemCount = base <= 0 ? 0 : Math.max(1, base + (base >= 10 ? Math.round(keyedRange(seed, ['stems'], -1, 1)) : 0));
  const headCount = Math.round(arch.headCountByAge[age] * keyedRange(seed, ['heads'], 0.91, 1.09));
  const crownRadiusM = arch.crownRadiusByAgeM[age];
  const headRadiusM = arch.spreadByAgeM[age] / 2 - profile.head.diameterM / 2;

  const stems = [];
  for (let i = 0; i < stemCount; i += 1) {
    const r = (k) => keyedRandom(seed, 'stem', i, k);
    const radial = Math.sqrt((i + 0.5) / stemCount);
    const azimuth = wrap(i * GOLDEN_ANGLE + (r('azimuth') - 0.5) * 0.4);
    const out = ground(azimuth);
    const root = scale(out, crownRadiusM * radial);
    const branchY = heightM * lerp(...profile.stem.branchHeightShare, r('branch'));
    const tilt = ((lerp(arch.leanDegreesCentre, arch.leanDegreesEdge, radial) + (r('lean') - 0.5) * 14) * Math.PI) / 180;
    const side = ground(azimuth + Math.PI / 2);
    const sway = (r('sway') - 0.5) * 0.05;
    const points = [];
    for (let p = 0; p < MAIN_POINTS; p += 1) {
      const t = p / (MAIN_POINTS - 1);
      const reach = add(scale(out, Math.tan(tilt) * branchY * Math.pow(t, 1.5)), scale(side, sway * Math.sin(Math.PI * t)));
      points.push(add(add(root, reach), vector(0, branchY * t, 0)));
    }
    const id = `coreopsis:${age}:stem:${pad(i)}`;
    const leaves = [];
    profile.leaf.stemPairAt.forEach((at, pair) => {
      for (let half = 0; half < 2; half += 1) {
        const leafId = `${id}:leaf:${pair}:${half}`;
        const q = (k) => keyedRandom(seed, leafId, k);
        leaves.push({
          id: leafId,
          along: clamp01(at + (keyedRandom(seed, id, 'pair', pair) - 0.5) * 0.12),
          azimuth: azimuth + pair * (Math.PI / 2) + half * Math.PI + (q('azimuth') - 0.5) * 0.7,
          elevation: 0.42 + 0.13 * pair + (q('elevation') - 0.5) * 0.4,
          lengthM: profile.leaf.stemPairLengthM[pair] * lerp(0.82, 1.14, q('length')) * (age <= 1 ? 0.92 : 1),
          lobed: pair === 0 && q('lobe') < profile.leaf.lobedShare * 2,
          renew: q('renew'),
          drop: q('drop'),
        });
      }
    });
    stems.push({ id, azimuth, root, points, leaves });
  }

  const heads = stemCount === 0 ? [] : planHeads(seed, profile, age, { heightM, headRadiusM, openCentre: arch.openCentreByAge[age] }, headCount);
  // Heads near each other mostly share a stem, loosely, so that stalks cross.
  const angle = (head) => head.azimuth + (keyedRandom(seed, 'cross', age, head.index) - 0.5) * 1.6;
  const byAngle = [...heads].sort((a, b) => angle(a) - angle(b) || a.index - b.index);
  const stemsByAngle = [...stems].sort((a, b) => a.azimuth - b.azimuth);
  byAngle.forEach((head, k) => {
    const stem = stemsByAngle[Math.floor((k * stemCount) / byAngle.length)];
    Object.assign(head, planStalk(seed, profile, age, stem, head));
  });
  return { age, heightM, stems, heads };
}

/** Build the finite clumps of every age once. */
export function createCoreopsisModel({
  seed = 'coreopsis-demo',
  maxYears = LANCEOLATA_PROFILE.architecture.modelHorizonYears,
  profile = LANCEOLATA_PROFILE,
} = {}) {
  if (!['string', 'number'].includes(typeof seed)) throw new TypeError('seed must be a string or number');
  if (!Number.isInteger(maxYears) || maxYears < 1 || maxYears > 50) {
    throw new RangeError('maxYears must be an integer from 1 to 50');
  }
  const leaf = profile.leaf;
  const cohorts = [];
  for (let age = 0; age <= profile.architecture.matureAge; age += 1) cohorts.push(planCohort(seed, profile, age));

  const basalLeaves = [];
  const basalCount = Math.ceil(Math.max(...leaf.basalCountByAge) * 1.1);
  for (let index = 0; index < basalCount; index += 1) {
    const id = `coreopsis:basal:${pad(index)}`;
    const q = (k) => keyedRandom(seed, id, k);
    basalLeaves.push({
      id,
      index,
      azimuth: index * GOLDEN_ANGLE + (q('azimuth') - 0.5) * 0.4,
      elevation: lerp(0.3, 1.2, q('elevation')),
      lengthScale: lerp(0.75, 1.1, q('length')),
      root: Math.sqrt(q('root')),
      lobed: q('lobe') < leaf.lobedShare,
      renew: q('renew'),
      drop: q('drop'),
    });
  }
  const basalFactor = keyedRange(seed, ['basal'], 0.92, 1.08);
  return deepFreeze({
    schemaVersion: 1,
    kind: MODEL_KIND,
    species: profile.species,
    cultivar: profile.cultivar,
    profile,
    seed,
    maxYears,
    cohorts,
    basalLeaves,
    basalCounts: leaf.basalCountByAge.map((n) => Math.round(n * basalFactor)),
    winterCounts: leaf.winterCountByAge.map((n) => Math.round(n * basalFactor)),
  });
}

function leafFrame(azimuth, elevation) {
  const out = ground(azimuth);
  const c = Math.cos(elevation);
  const s = Math.sin(elevation);
  return {
    direction: vector(out.x * c, s, out.z * c),
    normal: vector(-out.x * s, c, -out.z * s),
  };
}

function leafRecord(leaf, { id = leaf.id, kind, position, azimuth, elevation, lengthM, widthToLength, colour = 'summer', amount = 0, litter = false }) {
  return {
    id,
    visible: true,
    kind,
    litter,
    position,
    ...leafFrame(azimuth, elevation),
    lengthM,
    widthM: lengthM * widthToLength,
    colour,
    amount,
  };
}

/** The point a share `t` of the way along an axis. */
function alongAxis(points, t) {
  const s = clamp01(t) * (points.length - 1);
  const i = Math.min(points.length - 2, Math.floor(s));
  return add(points[i], scale(subtract(points[i + 1], points[i]), s - i));
}

/** A leaf, plus the small side lobe some lower leaves carry. */
function pushLeaf(leaves, leaf, record) {
  leaves.push(record);
  if (!leaf.lobed || record.litter) return;
  const azimuth = Math.atan2(record.direction.z, record.direction.x) + 0.75;
  leaves.push({
    ...record,
    id: `${record.id}:lobe`,
    lobe: true,
    position: add(record.position, scale(record.direction, record.lengthM * 0.36)),
    ...leafFrame(azimuth, Math.asin(clamp01(record.direction.y))),
    lengthM: record.lengthM * 0.34,
    widthM: record.widthM * 0.6,
  });
}

function litterLeaf(seed, profile, leaf, id, lengthM, spreadRadius) {
  const q = (k) => keyedRandom(seed, id, 'litter', k);
  const radius = spreadRadius * 0.6 * Math.sqrt(q('radius'));
  const around = q('around') * TAU;
  const length = Math.min(lengthM * 0.8, Math.max(0.025, spreadRadius - radius));
  return leafRecord(leaf, {
    id,
    kind: 'litter',
    position: vector(Math.cos(around) * radius, 0.004 + 0.006 * q('lift'), Math.sin(around) * radius),
    azimuth: q('turn') * TAU,
    elevation: 0.03,
    lengthM: length,
    widthToLength: profile.leaf.widthToLength,
    colour: 'litter',
    amount: q('shade'),
    litter: true,
  });
}

/** Every stem and stalk that carries leaves, with the id of its axis. */
const leafOwners = (cohort) => [
  ...cohort.stems.map((stem) => [stem, stem.id]),
  ...cohort.heads.map((head) => [head, head.stalkId]),
];

/** Rosette, stem and litter leaves on one day. */
function evaluateLeaves(model, ageYears, phenology, stemGrowth, axisMap) {
  const { profile, seed, basalLeaves } = model;
  const spec = profile.leaf;
  const arch = profile.architecture;
  const mature = arch.matureAge;
  const age = Math.min(ageYears, mature);
  const previous = Math.max(0, age - (ageYears > mature ? 0 : 1));
  const c = phenology.calendar;
  const day = phenology.dayOfYear;
  const renewDay = (u) => c.emergenceStart + u * spec.renewalDays;
  const dropDay = (u) => c.leafFallStart + u * (c.leafFallEnd - c.leafFallStart);
  const leaves = [];
  const rootOf = (leaf, years) => {
    const out = ground(leaf.azimuth);
    return add(scale(out, arch.crownRadiusByAgeM[years] * leaf.root), vector(0, 0.008, 0));
  };
  const winterShape = (leaf, years) => ({
    kind: 'basal',
    position: rootOf(leaf, years),
    azimuth: leaf.azimuth,
    elevation: 0.08 + 0.32 * keyedRandom(seed, leaf.id, 'winter-elevation'),
    lengthM: spec.basalLengthByAgeM[years] * leaf.lengthScale * spec.winterLengthScale,
    widthToLength: spec.widthToLength * 1.15,
    colour: 'winter',
    amount: keyedRandom(seed, leaf.id, 'winter-shade'),
  });

  for (const leaf of basalLeaves) {
    if (day < renewDay(leaf.renew)) {
      // Last year's rosette waits until new leaves take its place.
      if (leaf.index < model.winterCounts[previous]) {
        pushLeaf(leaves, leaf, leafRecord(leaf, winterShape(leaf, previous)));
      }
      continue;
    }
    if (leaf.index >= model.basalCounts[age]) continue;
    const kept = leaf.index < model.winterCounts[age];
    if (!kept && day >= dropDay(leaf.drop)) continue;
    const grown = smoothstep01(progress(day, renewDay(leaf.renew), renewDay(leaf.renew) + 30));
    const full = {
      kind: 'basal',
      position: rootOf(leaf, age),
      azimuth: leaf.azimuth,
      // A first-year plug holds its young leaves up.
      elevation: age === 0 ? Math.min(1.4, leaf.elevation + 0.3) : leaf.elevation,
      lengthM: spec.basalLengthByAgeM[age] * leaf.lengthScale * lerp(0.35, 1, grown),
      widthToLength: spec.widthToLength,
      colour: grown < 1 ? 'spring' : 'summer',
      amount: grown < 1 ? 1 - grown : phenology.autumnProgress,
    };
    if (kept && day >= c.leafFallStart) {
      const t = progress(day, c.leafFallStart, c.leafFallEnd);
      const winter = winterShape(leaf, age);
      full.elevation = lerp(full.elevation, winter.elevation, t);
      full.lengthM = lerp(full.lengthM, winter.lengthM, t);
      full.colour = 'winter';
      full.amount = winter.amount;
    }
    pushLeaf(leaves, leaf, leafRecord(leaf, full));
  }

  // Leaves on the standing stems and flower stalks.
  for (const [owner, axisId] of leafOwners(model.cohorts[age])) {
    const axis = axisMap.get(axisId);
    if (!axis || axis.cohort !== 'current') continue;
    for (const leaf of owner.leaves) {
      if (day >= dropDay(leaf.drop)) continue;
      const open = smoothstep01(clamp01(stemGrowth * 1.6 - 0.2));
      if (open <= 0.01) continue;
      pushLeaf(leaves, leaf, leafRecord(leaf, {
        kind: 'stem',
        position: alongAxis(axis.points, leaf.along),
        azimuth: leaf.azimuth,
        elevation: leaf.elevation,
        lengthM: leaf.lengthM * lerp(0.3, 1, open),
        widthToLength: spec.widthToLength,
        colour: 'summer',
        amount: phenology.autumnProgress,
      }));
    }
  }

  // Fallen leaves lie until new growth emerges; nothing is cleared.
  if (spec.leafLitterDecomposition !== 'fast') {
    const fallen = (years, visible) => {
      const spread = arch.spreadByAgeM[years] / 2;
      for (const [owner] of leafOwners(model.cohorts[years])) {
        for (const leaf of owner.leaves) {
          if (visible(leaf)) leaves.push(litterLeaf(seed, profile, leaf, `${leaf.id}:fallen`, leaf.lengthM, spread));
        }
      }
      for (const leaf of basalLeaves) {
        if (leaf.index < model.winterCounts[years] || leaf.index >= model.basalCounts[years]) continue;
        const length = spec.basalLengthByAgeM[years] * leaf.lengthScale;
        if (visible(leaf)) leaves.push(litterLeaf(seed, profile, leaf, `${leaf.id}:fallen`, length, spread));
      }
    };
    if (day >= c.leafFallStart) fallen(age, (leaf) => day >= dropDay(leaf.drop));
    else if (ageYears >= 1) fallen(previous, (leaf) => day < renewDay(leaf.renew));
  }
  return leaves;
}

/** Where one head is in its life on a day of its own season. */
function headState(head, day, dry) {
  if (dry) return { stage: 'winter', rayVisibility: 0, openness: 0, maturity: 1 };
  const end = head.openDay + head.durationDays;
  if (day < head.budDay) return null;
  if (day < head.openDay - 2) return { stage: 'bud', rayVisibility: 0, openness: 0, maturity: progress(day, head.budDay, head.openDay) };
  if (day < head.openDay) {
    const t = progress(day, head.openDay - 2, head.openDay);
    return { stage: 'opening', rayVisibility: lerp(0.42, 0.85, t), openness: 0.5 * t, maturity: t };
  }
  if (day < end) return { stage: 'open', rayVisibility: 1, openness: 1, maturity: progress(day, head.openDay, end) };
  if (day < end + 6) {
    const t = progress(day, end, end + 6);
    return { stage: 'fading', rayVisibility: lerp(0.82, 0.45, t), openness: 0.4, maturity: t };
  }
  if (day < end + 24) return { stage: 'cup', rayVisibility: 0, openness: 0, maturity: progress(day, end + 6, end + 24) };
  return { stage: 'seed', rayVisibility: 0, openness: 0, maturity: progress(day, end + 24, end + 60) };
}

function dimensionsFor(axes, leaves, heads, diameterM) {
  let heightM = 0;
  let radiusM = 0;
  let baseRadiusM = 0;
  let leafTopM = 0;
  for (const axis of axes) {
    for (const p of axis.points) {
      heightM = Math.max(heightM, p.y);
      radiusM = Math.max(radiusM, Math.hypot(p.x, p.z));
    }
  }
  for (const leaf of leaves) {
    const tip = add(leaf.position, scale(leaf.direction, leaf.lengthM));
    heightM = Math.max(heightM, tip.y);
    leafTopM = Math.max(leafTopM, tip.y);
    radiusM = Math.max(radiusM, Math.hypot(tip.x, tip.z));
    baseRadiusM = Math.max(baseRadiusM, Math.hypot(tip.x, tip.z));
  }
  let headRadiusM = 0;
  let lowestHeadM = Infinity;
  for (const head of heads) {
    const half = (diameterM * head.headScale) / 2;
    heightM = Math.max(heightM, head.position.y + HEAD_RISE_M * head.headScale);
    const reach = Math.hypot(head.position.x, head.position.z) + half * Math.max(0.3, head.rayVisibility);
    radiusM = Math.max(radiusM, reach);
    headRadiusM = Math.max(headRadiusM, reach);
    lowestHeadM = Math.min(lowestHeadM, head.position.y);
  }
  return {
    heightM,
    radiusM,
    spreadM: radiusM * 2,
    baseSpreadM: baseRadiusM * 2,
    headWidthM: headRadiusM * 2,
    leafTopM,
    lowestHeadFraction: heads.length ? lowestHeadM / heightM : null,
  };
}

/** Evaluate the clump at one age and calendar day. */
export function evaluateCoreopsisModel(
  model,
  { ageYears = 0, dayOfYear, events = [], seasonProfile = 'typical', offsetDays = 0 } = {},
) {
  if (!model || model.kind !== MODEL_KIND) throw new TypeError('Expected a model returned by createCoreopsisModel');
  if (!Number.isInteger(ageYears) || ageYears < 0 || ageYears > model.maxYears) {
    throw new RangeError(`ageYears must be an integer between 0 and ${model.maxYears}`);
  }
  if (!Array.isArray(events)) throw new TypeError('events must be an array');
  if (events.length > 0) {
    throw new RangeError('This coreopsis exposes no care events; the winter stand and late-winter cut are part of its calendar.');
  }
  const { profile } = model;
  const phenology = getCoreopsisPhenology(dayOfYear ?? profile.flowering.peakDay, { seasonProfile, offsetDays, profile });
  const c = phenology.calendar;
  const day = phenology.dayOfYear;
  const mature = profile.architecture.matureAge;
  const age = Math.min(ageYears, mature);
  // Day of this head's own season: the season shift moves the whole calendar.
  const seasonDay = day - phenology.shiftDays;

  // Which stalks stand: last year's dry ones until the late-winter cut, then this year's.
  let cohort = null;
  let dry = false;
  if (day < c.cutbackEnd) {
    if (ageYears >= 1) {
      cohort = model.cohorts[ageYears > mature ? mature : age - 1];
      dry = true;
    }
  } else if (day >= c.stemElongationStart) {
    cohort = model.cohorts[age];
  }
  const stemGrowth = dry ? 1 : smoothstep01(phenology.stemGrowthProgress);

  const axes = [];
  const axisMap = new Map();
  const heads = [];
  if (cohort && stemGrowth > 0.02) {
    const autumnDry = progress(seasonDay, profile.calendar.autumnStart - 40, profile.calendar.leafFallStart);
    for (const stem of cohort.stems) {
      if (dry && keyedRandom(model.seed, stem.id, 'cut') < phenology.cutProgress) continue;
      const g = lerp(0.12, 1, stemGrowth);
      const main = {
        id: stem.id,
        kind: 'main',
        visible: true,
        cohort: dry ? 'dry' : 'current',
        root: stem.root,
        points: stem.points.map((p) => add(stem.root, scale(subtract(p, stem.root), g))),
        radiusM: profile.stem.stemRadiusM,
        browning: dry ? 1 : autumnDry,
      };
      axes.push(main);
      axisMap.set(main.id, main);
    }
    for (const head of cohort.heads) {
      const main = axisMap.get(head.stemId);
      if (!main) continue;
      const late = day >= c.leafFallStart;
      if ((dry || late) && !head.winterKept) {
        // Some stalks fall as winter comes on.
        if (dry || day >= c.leafFallStart + head.winterOrder * (c.stalkCollapseEnd - c.leafFallStart)) continue;
      }
      if (dry && head.winterOrder < phenology.cutProgress) continue;
      if (!dry && seasonDay < head.budDay - 12) continue;
      const rise = dry ? 1 : smoothstep01(progress(seasonDay, head.budDay - 12, head.openDay - 2));
      const k = lerp(0.3, 1, rise) * lerp(0.12, 1, stemGrowth);
      const from = head.points[0];
      const node = main.points[head.node];
      const state = headState(head, seasonDay, dry || late);
      const spent = dry || late ? 1 : progress(seasonDay, head.openDay + head.durationDays + 14, head.openDay + head.durationDays + 60);
      const points = head.points.map((p) => add(node, scale(subtract(p, from), k)));
      axes.push({
        id: head.stalkId,
        kind: 'stalk',
        visible: true,
        cohort: dry ? 'dry' : 'current',
        parentAxisId: main.id,
        parentPointIndex: head.node,
        points,
        radiusM: profile.stem.stalkRadiusM * head.thickness,
        browning: spent,
      });
      axisMap.set(head.stalkId, axes.at(-1));
      if (!state) continue;
      const tip = normalize(subtract(points.at(-1), points.at(-2)));
      heads.push({
        id: head.id,
        axisId: head.stalkId,
        group: head.group,
        visible: true,
        position: points.at(-1),
        direction: normalize(add(add(scale(tip, 0.35), scale(UP, 0.65)), vector(head.tiltX, 0, head.tiltZ))),
        spin: head.spin,
        headScale: head.sizeScale * (ageYears <= 1 ? 0.95 : 1),
        diameterM: profile.head.diameterM * head.sizeScale * (ageYears <= 1 ? 0.95 : 1),
        ...state,
      });
    }
  }

  const leaves = evaluateLeaves(model, ageYears, phenology, stemGrowth, axisMap);
  const count = (...stages) => heads.filter((h) => stages.includes(h.stage)).length;
  const stems = axes.filter((a) => a.kind === 'main').length;
  const stats = {
    visibleShoots: stems,
    visibleStems: stems,
    visibleFlowerStalks: axes.length - stems,
    visibleAxes: axes.length,
    visibleLeaves: leaves.length,
    visibleBasalLeaves: leaves.filter((l) => l.kind === 'basal').length,
    visibleStemLeaves: leaves.filter((l) => l.kind === 'stem').length,
    visibleLitterLeaves: leaves.filter((l) => l.litter).length,
    visibleHeads: heads.length,
    visibleFlowers: count('open', 'opening'),
    visibleFlowerBuds: count('bud'),
    visibleFadedHeads: count('fading'),
    visibleSeedHeads: count('cup', 'seed', 'winter'),
    flowersOnCurrentSeasonStems: true,
  };

  return {
    species: model.species,
    cultivar: model.cultivar,
    seed: model.seed,
    ageYears,
    dayOfYear: day,
    crown: { radiusM: profile.architecture.crownRadiusByAgeM[age], shootSites: model.cohorts[age].stems.length },
    dimensions: dimensionsFor(axes, leaves, heads, profile.head.diameterM),
    phenology,
    careHints: getCoreopsisCareHints(day, { seasonProfile, offsetDays, profile }),
    provenance: {
      observedDisplay: profile.flowering.observedDisplay,
      sources: LANCEOLATA_SOURCES,
      rendererAssumptions: LANCEOLATA_RENDER_ASSUMPTIONS,
    },
    axes,
    leaves,
    heads,
    stats,
    appliedEvents: [],
  };
}
