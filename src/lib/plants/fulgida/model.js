/**
 * Pure model: age + day to plain data. One spot holds a clump: branched stems
 * flaring from a tight patch over a mound of stalked basal leaves. Each year's
 * clump is a function of the seed and the age alone.
 */
import { keyedRandom } from '../../keyed-random.js';
import { add, clamp01, deepFreeze, lerp, normalize, progress, scale, smoothstep01, subtract, vector } from '../../model-math.js';
import { getFulgidaCareHints, getFulgidaPhenology } from './phenology.js';

const MODEL_KIND = 'fulgida-clump-model';
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const UP = vector(0, 1, 0);
const radians = (degrees) => (degrees * Math.PI) / 180;
const flat = (angle) => vector(Math.cos(angle), 0, Math.sin(angle));
const range = (seed, keys, [low, high]) => low + (high - low) * keyedRandom(seed, ...keys);
const integer = (seed, keys, [low, high]) => Math.min(high, low + Math.floor(keyedRandom(seed, ...keys) * (high - low + 1)));
const rowFor = (profile, age) => profile.ages[Math.min(age, profile.ages.length - 1)];

/** Head stage codes; the renderer's shader reads the same numbers. */
export const HEAD_STAGE = Object.freeze({ bud: 0, young: 1, mid: 2, old: 3, fading: 4, seed: 5, winter: 6 });

function curve(from, bend, to, radius0, radius1, sections) {
  const points = [];
  const radii = [];
  for (let i = 0; i <= sections; i += 1) {
    const t = i / sections;
    const a = (1 - t) * (1 - t);
    const b = 2 * t * (1 - t);
    const c = t * t;
    points.push(vector(a * from.x + b * bend.x + c * to.x, a * from.y + b * bend.y + c * to.y, a * from.z + b * bend.z + c * to.z));
    radii.push(lerp(radius0, radius1, t));
  }
  return { points, radii };
}

/** Pull a point back inside a cylinder about the planting spot. */
function within(point, radius) {
  const r = Math.hypot(point.x, point.z);
  if (r <= radius) return point;
  return vector((point.x * radius) / r, point.y, (point.z * radius) / r);
}

/** When each head of one year opens: a few early, the main flush, and extra late side heads. */
function headSchedule(profile, seed, age, total) {
  const { flowering } = profile;
  const late = total ? Math.round(total * flowering.lateShare) : 0;
  return Array.from({ length: total + late }, (_, n) => {
    const cohort = n < total ? 'main' : 'late';
    // Heads are spaced evenly through their window, so bloom builds and tails off smoothly.
    const slot = (keyedRandom(seed, `${cohort}-slot`, age) + (cohort === 'main' ? n : n - total) * 0.618) % 1;
    const openDay = Math.round(lerp(...(cohort === 'main' ? flowering.mainOpen : flowering.lateOpen), slot));
    const [short, long] = flowering.openDays;
    // A main head that opens early in the flush stays open long enough to see the peak.
    const least = cohort === 'main' ? Math.max(short, profile.calendar.floweringPeak + 1 - openDay) : short;
    return { cohort, openDay, openDays: Math.round(range(seed, ['days', age, n], [least, Math.max(long, least + 1)])) };
  });
}

function makeClump(profile, seed, age) {
  const row = rowFor(profile, age);
  const { branching, stem: stemProfile } = profile;
  const stemCount = integer(seed, ['stems', age], row.stems);
  const headTotal = stemCount ? integer(seed, ['heads', age], row.heads) : 0;
  const schedule = headSchedule(profile, seed, age, headTotal);
  const height = age === 0 ? row.heightM : row.heightM * range(seed, ['height', age], profile.heightSpread);
  const turn = range(seed, ['turn', age], [0, Math.PI * 2]);
  // Heads stay inside the clump, with room for their own rays.
  const headRoom = Math.max(0.02, row.radiusM - profile.head.diameterM / 2);
  const stems = Array.from({ length: stemCount }, (_, s) => {
    const id = `fulgida:${age}:stem:${s}`;
    const out = Math.sqrt((s + 0.5) / stemCount);
    const angle = turn + s * GOLDEN_ANGLE + range(seed, [id, 'turn'], [-0.3, 0.3]);
    const root = scale(flat(angle), out * row.crownRadiusM);
    // One stem reaches the full height; the rest stand a little under it.
    const top = (s === 0 ? 1 : range(seed, [id, 'height'], [0.86, 0.98])) * height - profile.head.diskHeightM;
    const flare = radians(lerp(...branching.flareDeg, out) + range(seed, [id, 'flare'], [-2, 3]));
    const end = within(add(root, vector(Math.cos(angle) * Math.tan(flare) * top, top, Math.sin(angle) * Math.tan(flare) * top)), headRoom);
    // Leaves the base leaning, then turns upward.
    const bend = add(root, vector((end.x - root.x) * 0.7, top * 0.5, (end.z - root.z) * 0.7));
    const main = { id: `${id}:main`, kind: 'main', root, ...curve(root, bend, end, stemProfile.baseRadiusM, stemProfile.stalkRadiusM, 10) };
    return { id, angle, height: top, axes: [main], heads: [], leaves: [] };
  });

  const addHead = (stem, axis, plan) => {
    const headId = `${axis.id}:head`;
    const tilt = range(seed, [headId, 'tilt'], [0.04, 0.35]);
    const tiltAngle = stem.angle + range(seed, [headId, 'tilt-angle'], [-1.6, 1.6]);
    stem.heads.push({
      id: headId,
      axisId: axis.id,
      ...plan,
      tiltX: Math.cos(tiltAngle) * tilt,
      tiltZ: Math.sin(tiltAngle) * tilt,
      spin: range(seed, [headId, 'spin'], [0, Math.PI * 2]),
      size: range(seed, [headId, 'size'], [0.9, 1.06]),
      retention: keyedRandom(seed, headId, 'retention'),
    });
  };
  const branch = (stem, plan, n) => {
    const k = stem.axes.length - 1;
    const id = `${stem.id}:side:${k}`;
    const main = stem.axes[0];
    const [low, high] = branching.nodeFraction;
    const node = Math.round(lerp(low, high, (k * 0.618 + range(seed, [id, 'node'], [0, 0.3])) % 1) * (main.points.length - 1));
    const origin = main.points[node];
    const around = turn + k * 2.4 + range(seed, [id, 'around'], [-0.5, 0.5]) + stem.angle;
    const isLow = n % branching.lowEvery === branching.lowEvery - 1;
    const share = range(seed, [id, 'target'], isLow ? branching.lowHeadShare : branching.headHeightShare);
    const rise = Math.max(0.07, stem.height * share - origin.y);
    const spread = range(seed, [id, 'spread'], [0.035, 0.11]) * Math.min(1, row.radiusM / 0.26);
    const end = within(add(origin, add(scale(flat(around), spread), vector(0, rise, 0))), headRoom);
    end.y = Math.min(end.y, height - profile.head.diskHeightM - 0.004);
    const elbow = within(add(origin, add(scale(flat(around), spread * 0.85), vector(0, rise * 0.35, 0))), headRoom);
    const axis = {
      id,
      kind: 'lateral',
      late: plan.cohort === 'late',
      parentAxisId: main.id,
      parentPointIndex: node,
      root: origin,
      ...curve(origin, elbow, end, stemProfile.branchRadiusM, stemProfile.stalkRadiusM, 6),
    };
    axis.headId = `${id}:head`;
    stem.axes.push(axis);
    addHead(stem, axis, plan);
  };

  // Each stem's own tip opens first; the other heads are dealt round the stems.
  schedule.forEach((plan, n) => {
    const stem = stems[n % stemCount];
    if (n < stemCount && plan.cohort !== 'late') addHead(stem, stem.axes[0], plan);
    else branch(stem, plan, n);
  });

  const { leaf } = profile;
  for (const stem of stems) {
    const addLeaf = (leafId, axis, node, around, lengthM, share) => {
      stem.leaves.push({
        id: leafId,
        axisId: axis.id,
        pointIndex: node,
        azimuth: around,
        share,
        lengthM: lengthM * range(seed, [leafId, 'size'], [0.85, 1.15]),
        elevation: range(seed, [leafId, 'elevation'], [0.1, 0.7]),
        roll: range(seed, [leafId, 'roll'], [-0.5, 0.5]),
        order: keyedRandom(seed, leafId, 'drop'),
      });
    };
    const main = stem.axes[0];
    const size = Math.min(1, row.heightM / profile.architecture.matureHeightM);
    const count = integer(seed, [stem.id, 'leaves'], leaf.stemLeavesPerStem);
    for (let n = 0; n < count; n += 1) {
      const share = n / Math.max(1, count - 1);
      const node = Math.max(1, Math.round(lerp(0.08, leaf.stemReach, share) * (main.points.length - 1)));
      addLeaf(`${stem.id}:leaf:${n}`, main, node, stem.angle + n * 2.4, lerp(...leaf.stemLengthLowTopM, share) * lerp(0.75, 1, size), share);
    }
    stem.axes.slice(1).forEach((axis, k) => {
      addLeaf(`${axis.id}:leaf:0`, axis, 1, stem.angle + k * 2.4 + 1.2, leaf.stemLengthLowTopM[1] * 1.6, 0.7);
      addLeaf(`${axis.id}:leaf:1`, axis, 2, stem.angle + k * 2.4 - 1.5, leaf.stemLengthLowTopM[1] * 1.15, 0.85);
    });
  }

  const rosettes = Array.from({ length: row.basal }, (_, n) => {
    const id = `fulgida:${age}:basal:${n}`;
    const azimuth = n * GOLDEN_ANGLE + range(seed, [id, 'azimuth'], [-0.25, 0.25]);
    const inner = n / row.basal;
    const at = scale(flat(azimuth), age === 0 ? 0.004 : (row.crownRadiusM + 0.03) * Math.sqrt(keyedRandom(seed, id, 'out')));
    const elevation = lerp(0.15, 1.2, inner) + range(seed, [id, 'elevation'], [-0.08, 0.1]);
    const length = row.basalLengthM * range(seed, [id, 'size'], [0.75, 1.1]) * lerp(1.05, 0.72, inner);
    const vigour = range(seed, [id, 'vigour'], [1, 1.14]);
    // Keep every tip inside the clump.
    const room = Math.max(0.02, row.radiusM - Math.hypot(at.x, at.z)) / Math.cos(elevation);
    return { id, at, azimuth, elevation, vigour, lengthM: Math.min(length, room), roll: range(seed, [id, 'roll'], [-0.4, 0.4]), order: keyedRandom(seed, id, 'renew') };
  });
  return { age, stems, rosettes };
}

export function createFulgidaModel(profile, { seed = 'fulgida', maxYears = profile.architecture.modelHorizonYears } = {}) {
  if (!['string', 'number'].includes(typeof seed)) throw new TypeError('seed must be a string or number');
  if (!Number.isInteger(maxYears) || maxYears < 1 || maxYears > 50) throw new RangeError('maxYears must be an integer from 1 to 50');
  const clumps = Array.from({ length: maxYears + 1 }, (_, age) => makeClump(profile, String(seed), age));
  return deepFreeze({ kind: MODEL_KIND, profile, seed: String(seed), maxYears, clumps });
}

/** Stage, ray posture and size of one head on one day. Null before its bud forms. */
function headState(head, phenology, dryMode, flowering) {
  const day = phenology.dayOfYear;
  const { calendar } = phenology;
  if (dryMode) {
    const since = day >= calendar.dryFull ? day - calendar.dryFull : day + 365 - calendar.dryFull;
    const weathering = clamp01(since / 130);
    // A few heads are stripped or snapped off as winter goes on.
    if (head.cohort !== 'main' && head.retention < weathering * 0.2) return null;
    return { stage: 'winter', rayLength: 0, droopDeg: 0, visualScale: 0.95, weathering };
  }
  const open = head.openDay + phenology.offsetDays;
  const closes = open + head.openDays;
  // Late buds show only shortly before they open, so the peak is clean.
  const budDay = head.cohort === 'late' ? open - 10 : Math.min(open - 14, calendar.budStart);
  if (day < budDay) return null;
  if (day < open - 4) {
    const t = smoothstep01(progress(day, Math.max(budDay, open - 24), open - 4));
    return { stage: 'bud', rayLength: t > 0.7 ? 0.3 : 0, droopDeg: -78, visualScale: lerp(0.3, 0.62, t), weathering: 0 };
  }
  if (day < open) {
    const t = progress(day, open - 4, open);
    return { stage: 'opening', rayLength: lerp(0.45, 0.95, t), droopDeg: lerp(-60, -6, t), visualScale: lerp(0.68, 0.96, t), weathering: 0 };
  }
  if (day <= closes) {
    const t = progress(day, open, closes);
    const age = t < 0.3 ? 'young' : t < 0.72 ? 'mid' : 'old';
    return { stage: 'open', headAge: age, rayLength: 1, droopDeg: lerp(0, 28, t * t * t), visualScale: 1, weathering: 0 };
  }
  if (day <= closes + flowering.fadingDays) {
    const t = progress(day, closes, closes + flowering.fadingDays);
    return { stage: 'fading', rayLength: lerp(0.95, 0.7, t), droopDeg: lerp(38, 66, t), visualScale: 1, weathering: t };
  }
  return { stage: 'seed', rayLength: 0, droopDeg: 0, visualScale: 0.98, weathering: progress(day, closes, closes + 70) };
}

function leafRecord(id, kind, position, azimuth, elevation, lengthM, widthToLength, rest) {
  const out = flat(azimuth);
  return {
    id,
    kind,
    litter: false,
    position,
    direction: normalize(add(scale(out, Math.cos(elevation)), scale(UP, Math.sin(elevation)))),
    normal: normalize(add(scale(out, -Math.sin(elevation)), scale(UP, Math.cos(elevation)))),
    lengthM,
    widthM: lengthM * widthToLength,
    dry: 0,
    ...rest,
  };
}

/** Grow one stem's axes from its base; side branches follow, late ones just before they open. */
function growStem(stem, growth, visibleLate) {
  const axes = [];
  const byId = new Map();
  for (const source of stem.axes) {
    let points;
    if (source.kind === 'main') {
      points = source.points.map((p) => add(source.root, scale(subtract(p, source.root), growth)));
    } else {
      const parent = byId.get(source.parentAxisId);
      const late = source.late ? visibleLate(source.headId) : 1;
      const g = smoothstep01(progress(growth, 0.45, 1)) * late;
      if (g <= 0.02) continue;
      const origin = parent.points[source.parentPointIndex];
      points = source.points.map((p) => add(origin, scale(subtract(p, source.root), g)));
    }
    const axis = { ...source, root: points[0], points, radiusScale: lerp(0.55, 1, growth) };
    axes.push(axis);
    byId.set(axis.id, axis);
  }
  return { axes, byId };
}

/** Evaluate the clump at one age and calendar day. */
export function evaluateFulgidaModel(model, { ageYears = 0, dayOfYear = 222, seasonProfile = 'typical', offsetDays = 0 } = {}) {
  if (!model || model.kind !== MODEL_KIND) throw new TypeError('Expected a model returned by createFulgidaModel');
  if (!Number.isInteger(ageYears) || ageYears < 0 || ageYears > model.maxYears) {
    throw new RangeError(`ageYears must be an integer between 0 and ${model.maxYears}`);
  }
  const { profile, seed } = model;
  const { leaf: leafProfile, flowering } = profile;
  const phenology = getFulgidaPhenology(dayOfYear, profile.calendar, { seasonProfile, offsetDays });
  const { calendar } = phenology;
  const day = phenology.dayOfYear;

  // Which year's stems are up: last year's dry stand until the cutback, then this year's.
  const dryStand = day < calendar.cutbackEnd;
  const stemAge = dryStand ? ageYears - 1 : ageYears;
  const dryMode = dryStand || day >= calendar.dryFull;
  const growth = dryMode ? 1 : smoothstep01(progress(day, calendar.stemElongationStart, calendar.stemFullHeight));

  const axes = [];
  const heads = [];
  const leaves = [];

  if (stemAge >= 0 && (dryMode || growth > 0.02)) {
    for (const stem of model.clumps[stemAge].stems) {
      if (dryStand && keyedRandom(seed, stem.id, 'cutback') < phenology.cutProgress) continue;
      const headById = new Map(stem.heads.map((h) => [h.id, h]));
      const visibleLate = (headId) => {
        if (dryMode) return 1;
        const open = headById.get(headId).openDay + phenology.offsetDays;
        return smoothstep01(progress(day, open - 11, open - 7));
      };
      const grown = growStem(stem, growth, visibleLate);
      axes.push(...grown.axes.map((a) => Object.assign(a, { dry: dryMode })));
      for (const head of stem.heads) {
        const axis = grown.byId.get(head.axisId);
        if (!axis) continue;
        const state = headState(head, phenology, dryMode, flowering);
        if (!state) continue;
        const tip = normalize(subtract(axis.points.at(-1), axis.points.at(-2)));
        heads.push({
          id: head.id,
          axisId: head.axisId,
          cohort: head.cohort,
          position: axis.points.at(-1),
          direction: normalize(add(add(scale(tip, 0.45), UP), vector(head.tiltX, 0, head.tiltZ))),
          spin: head.spin,
          scale: head.size * state.visualScale,
          ...state,
        });
      }
      for (const source of stem.leaves) {
        const axis = grown.byId.get(source.axisId);
        if (!axis) continue;
        const expansion = smoothstep01(clamp01((growth * 1.3 - source.share * 0.5) / 0.45));
        if (expansion <= 0.02) continue;
        // Through November the leaves let go one by one and join the litter.
        const dropDay = lerp(calendar.autumnStart + 16, calendar.leafFallEnd, source.order);
        if (dryStand || day >= dropDay) continue;
        const dry = clamp01(progress(day, dropDay - 16, dropDay));
        const elevation = lerp(source.elevation, -0.5, dry * 0.7);
        const at = axis.points[source.pointIndex];
        const room = Math.max(0.02, rowFor(profile, stemAge).radiusM - Math.hypot(at.x, at.z)) / Math.max(0.2, Math.cos(elevation));
        const lengthM = Math.min(room, source.lengthM * lerp(0.2, 1, expansion));
        leaves.push(
          leafRecord(source.id, 'stem', at, source.azimuth, elevation, lengthM, leafProfile.widthToLength, { roll: source.roll, dry }),
        );
      }
    }
  }

  // Basal leaves. Old ones stay over winter and give way as new growth emerges.
  const coverDay = (order) => lerp(calendar.emergenceStart, calendar.emergenceEnd, order);
  const winterness = day < calendar.emergenceStart || day >= calendar.dryFull ? 1 : progress(day, calendar.autumnStart, calendar.dryFull);
  const basalRecord = (source, elevation, lengthM, wintry, young) =>
    leafRecord(source.id, 'basal', vector(source.at.x, 0.004 + 0.004 * clamp01(source.elevation), source.at.z), source.azimuth, elevation, lengthM, leafProfile.widthToLength, {
      roll: source.roll,
      winter: wintry,
      spotted: source.order > 0.55,
      young,
    });
  const basalLeaf = (source, size) => {
    const elevation = lerp(source.elevation, Math.min(source.elevation, 0.3), winterness);
    return basalRecord(source, elevation, source.lengthM * size * lerp(1, 0.6, winterness), winterness, false);
  };
  // The planting year's rosette: leaves come one by one, the oldest lying
  // outermost and flattest, the newest held up in the middle.
  const firstRosette = (growth0, wintry) => {
    const { leaves: counts, radiusM } = profile.firstSeason;
    const count = lerp(...counts, growth0);
    const reach = lerp(...radiusM, growth0);
    return model.clumps[0].rosettes.slice(0, Math.ceil(count - 1e-9)).map((source, i) => {
      const elevation = lerp(0.35, 1.15, i / count) * lerp(1, 0.9, wintry);
      const opening = lerp(0.35, 1, clamp01(count - i));
      return basalRecord(source, elevation, reach * source.vigour * opening * lerp(1, 0.95, wintry), wintry, true);
    });
  };
  if (ageYears === 0) {
    const { start, end } = profile.firstSeason;
    // Before spring the plug waits as planted.
    const growth0 = smoothstep01(progress(day, start, end));
    leaves.push(...firstRosette(growth0, day < start ? 0 : winterness));
  } else {
    if (day < calendar.emergenceEnd) {
      const previous = ageYears === 1 ? firstRosette(1, 1) : model.clumps[ageYears - 1].rosettes.map((source) => basalLeaf(source, 1));
      const sources = model.clumps[ageYears - 1].rosettes;
      leaves.push(...previous.filter((leaf, i) => day < coverDay(sources[i].order)));
    }
    for (const source of model.clumps[ageYears].rosettes) {
      if (day < coverDay(source.order)) continue;
      // The first spring's leaves start no wider than the rosette they replace.
      const within = (profile.firstSeason.radiusM[1] - Math.hypot(source.at.x, source.at.z)) / Math.cos(source.elevation);
      const least = ageYears === 1 ? Math.min(1, Math.max(0.3, within / source.lengthM)) : 0.3;
      leaves.push(basalLeaf(source, lerp(least, 1, smoothstep01(progress(day, coverDay(source.order), calendar.stemElongationStart + 30)))));
    }
  }

  // Litter: fallen stem leaves lie flat until new growth covers them. Never tidied.
  const litterAge = day < calendar.emergenceEnd ? ageYears - 1 : day > calendar.autumnStart + 16 ? ageYears : -1;
  if (litterAge >= 0 && leafProfile.leafLitterDecomposition !== 'fast') {
    const radius = rowFor(profile, litterAge).radiusM;
    for (const stem of model.clumps[litterAge].stems) {
      for (const source of stem.leaves) {
        if (day < calendar.emergenceEnd) {
          if (day >= coverDay(keyedRandom(seed, source.id, 'litter-cover'))) continue;
        } else if (day < lerp(calendar.autumnStart + 16, calendar.leafFallEnd, source.order)) {
          continue;
        }
        const around = keyedRandom(seed, source.id, 'litter-around') * Math.PI * 2;
        const out = radius * 0.65 * Math.sqrt(keyedRandom(seed, source.id, 'litter-out'));
        const azimuth = keyedRandom(seed, source.id, 'litter-azimuth') * Math.PI * 2;
        const at = vector(Math.cos(around) * out, 0.004 + 0.006 * source.order, Math.sin(around) * out);
        leaves.push(leafRecord(`${source.id}:litter`, 'litter', at, azimuth, 0.02, source.lengthM * 0.6, leafProfile.widthToLength, { litter: true, roll: source.roll, dry: 1 }));
      }
    }
  }

  let heightM = 0;
  let radiusM = 0;
  const see = (p, pad = 0) => {
    heightM = Math.max(heightM, p.y);
    radiusM = Math.max(radiusM, Math.hypot(p.x, p.z) + pad);
  };
  for (const axis of axes) for (const p of axis.points) see(p);
  for (const leaf of leaves) see(add(leaf.position, scale(leaf.direction, leaf.lengthM)));
  for (const head of heads) {
    const half = (profile.head.diameterM / 2) * head.scale;
    see(add(head.position, vector(0, profile.head.diskHeightM * head.scale, 0)), head.rayLength > 0.5 ? half : half * 0.3);
  }

  const mains = axes.filter((a) => a.kind === 'main').length;
  const count = (...stages) => heads.filter((h) => stages.includes(h.stage)).length;
  return {
    species: profile.species,
    axes,
    heads,
    leaves,
    phenology,
    careHints: getFulgidaCareHints(day, calendar, profile.sources),
    dimensions: { heightM, radiusM, spreadM: radiusM * 2 },
    stats: {
      visibleStems: mains,
      visibleShoots: mains,
      visibleAxes: axes.length,
      visibleHeads: heads.length,
      visibleFlowers: count('open'),
      visibleFlowerBuds: count('bud', 'opening'),
      visibleFadedHeads: count('fading'),
      visibleSeedHeads: count('seed', 'winter'),
      visibleBasalLeaves: leaves.filter((l) => l.kind === 'basal').length,
      visibleLitterLeaves: leaves.filter((l) => l.litter).length,
    },
  };
}
