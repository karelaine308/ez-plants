/**
 * Pure model: age + day to plain data. A planting spot holds a small patch:
 * one or a few short-lived crowns with branched stems, plus seedling rosettes.
 * Each year's patch is a function of the seed and the age alone.
 */
import { keyedRandom } from '../../keyed-random.js';
import { add, clamp01, deepFreeze, lerp, normalize, progress, scale, smoothstep01, subtract, vector } from '../../model-math.js';
import { getRudbeckiaCareHints, getRudbeckiaPhenology } from './phenology.js';

const MODEL_KIND = 'rudbeckia-patch-model';
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const UP = vector(0, 1, 0);
const radians = (degrees) => (degrees * Math.PI) / 180;
const flat = (angle) => vector(Math.cos(angle), 0, Math.sin(angle));

/** Head stage codes; the renderer's shader reads the same numbers. */
export const HEAD_STAGE = Object.freeze({ bud: 0, young: 1, mid: 2, old: 3, fading: 4, seed: 5, winter: 6 });

const range = (seed, keys, [low, high]) => low + (high - low) * keyedRandom(seed, ...keys);
const integer = (seed, keys, [low, high]) => Math.min(high, low + Math.floor(keyedRandom(seed, ...keys) * (high - low + 1)));

const rowFor = (profile, age) => profile.ages[Math.min(age, profile.ages.length - 1)];

/** A quadratic curve from `from` to `to` by way of `bend`, with tapering radii. */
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

/** Where the crowns of one year's patch stand. */
function crownsFor(profile, seed, age) {
  const row = rowFor(profile, age);
  const { shiftM, crownSpacingM } = profile.patch;
  // Once the parent is gone the patch drifts a little each year.
  const drift = row.parent ? vector(0, 0, 0) : scale(flat(range(seed, ['drift', age], [0, Math.PI * 2])), shiftM);
  const turn = range(seed, ['crown-turn', age], [0, Math.PI * 2]);
  return Array.from({ length: row.crowns }, (_, i) => {
    if (row.parent && i === 0) return { at: vector(0, 0, 0), parent: true };
    const angle = turn + (i * Math.PI * 2) / Math.max(2, row.crowns) + range(seed, ['crown-angle', age, i], [-0.4, 0.4]);
    return { at: add(drift, scale(flat(angle), crownSpacingM * range(seed, ['crown-out', age, i], [0.75, 1.15]))), parent: false };
  });
}

/** One branched flowering stem with its heads and leaves. */
function makeStem({ profile, seed, age, index, count, crown, headCount }) {
  const row = rowFor(profile, age);
  const { branching, stem: stemProfile, leaf, flowering, patch } = profile;
  const id = `rudbeckia:${age}:stem:${index}`;
  const key = (...rest) => [id, ...rest];
  const headRoom = row.radiusM - profile.head.diameterM / 2;
  const azimuth = index * GOLDEN_ANGLE + range(seed, key('azimuth'), [-0.35, 0.35]);
  const outward = flat(azimuth);
  const root = add(crown.at, scale(outward, patch.stemRootRadiusM * range(seed, key('root'), [0.3, 1])));
  // One stem of the patch is the tallest; the rest stand a little lower.
  const height = row.heightM * (index === 0 ? 0.98 : range(seed, key('height'), [0.84, 0.95]));
  const lean = radians(range(seed, key('lean'), branching.leanDeg));
  const away = add(outward, scale(vector(crown.at.x, 0, crown.at.z), 6));
  const leanOut = normalize(away);
  const reach = Math.tan(lean) * height;
  const tip = within(add(add(root, scale(leanOut, reach)), vector(0, height, 0)), headRoom);
  const sway = scale(flat(azimuth + Math.PI / 2), range(seed, key('sway'), [-0.016, 0.016]));
  const bend = add(add(root, vector(0, height * 0.55, 0)), add(scale(leanOut, reach * 0.22), sway));
  const axes = [];
  const heads = [];
  const leaves = [];

  const main = { id: `${id}:main`, stemId: id, kind: 'main', order: 0, parentAxisId: null, parentPointIndex: null, root, ...curve(root, bend, tip, stemProfile.baseRadiusM, stemProfile.stalkRadiusM, 10) };
  axes.push(main);

  const addHead = (axis, order, terminal) => {
    const headId = `${axis.id}:head`;
    const globalIndex = order;
    // A first-year plug has no late heads.
    const late = age > 0 && !terminal && globalIndex % flowering.lateEvery === flowering.lateEvery - 1;
    // Late heads are spread evenly and weighted toward September.
    const lateSlot = (keyedRandom(seed, 'late-open', age) + Math.floor(globalIndex / flowering.lateEvery) * 0.618) % 1;
    const openDay = late
      ? lerp(...flowering.lateOpen, Math.sqrt(lateSlot))
      : range(seed, [headId, 'open'], terminal ? flowering.terminalOpen : flowering.sideOpen);
    const tilt = range(seed, [headId, 'tilt'], [0.04, 0.3]);
    const tiltAngle = azimuth + range(seed, [headId, 'tilt-angle'], [-1.6, 1.6]);
    heads.push({
      id: headId,
      axisId: axis.id,
      terminal,
      late,
      openDay: Math.round(openDay),
      openDays: Math.round(range(seed, [headId, 'days'], late ? flowering.lateOpenDays : terminal ? flowering.openDays : flowering.sideOpenDays)),
      tiltX: Math.cos(tiltAngle) * tilt,
      tiltZ: Math.sin(tiltAngle) * tilt,
      spin: range(seed, [headId, 'spin'], [0, Math.PI * 2]),
      size: terminal ? range(seed, [headId, 'size'], [1.02, 1.12]) : range(seed, [headId, 'size'], [0.84, 1.02]),
      retention: keyedRandom(seed, headId, 'retention'),
    });
    axis.late = late;
    axis.headId = headId;
  };

  const sides = headCount.total - 1;
  const secondaries = Math.round(sides * branching.secondaryShare);
  const primaries = Math.max(0, sides - secondaries);
  let order = headCount.first;
  addHead(main, order, true);
  order += 1;

  const [low, high] = branching.nodeFraction;
  const turn = range(seed, key('turn'), [0, Math.PI * 2]);
  const branch = ({ branchId, parent, node, angleOut, targetY, order: branchOrder, sections }) => {
    const origin = parent.points[node];
    const next = parent.points[Math.min(node + 1, parent.points.length - 1)];
    const previous = parent.points[Math.max(node - 1, 0)];
    const along = normalize(subtract(next, previous));
    const angle = radians(range(seed, [branchId, 'angle'], branching.angleDeg));
    const side = flat(angleOut);
    const initial = normalize(add(scale(along, Math.cos(angle)), scale(side, Math.sin(angle))));
    const rise = Math.max(0.06, targetY - origin.y);
    const length = rise / Math.max(0.5, initial.y);
    const spread = Math.sin(angle) * length * 0.72;
    const end = within(add(origin, add(scale(side, spread), vector(0, rise, 0))), headRoom);
    const elbow = within(add(origin, scale(initial, length * 0.55)), headRoom);
    const axis = {
      id: branchId,
      stemId: id,
      kind: 'lateral',
      order: branchOrder,
      parentAxisId: parent.id,
      parentPointIndex: node,
      root: origin,
      ...curve(origin, elbow, end, branchOrder > 1 ? stemProfile.stalkRadiusM : stemProfile.branchRadiusM, stemProfile.stalkRadiusM, sections),
    };
    axes.push(axis);
    return axis;
  };

  const primaryAxes = [];
  for (let k = 0; k < primaries; k += 1) {
    const share = (k + 0.5) / primaries;
    const fraction = clamp01(lerp(low, high, share) + range(seed, key('node', k), [-0.05, 0.05]));
    const node = Math.max(2, Math.min(main.points.length - 3, Math.round(fraction * (main.points.length - 1))));
    const [bottom, top] = branching.headHeightShare;
    const targetY = height * lerp(bottom, top, clamp01(share * 0.55 + keyedRandom(seed, id, 'target', k) * 0.6));
    const axis = branch({
      branchId: `${id}:side:${k}`,
      parent: main,
      node,
      // One at a time, turning round the stem.
      angleOut: turn + k * 2.4 + range(seed, key('around', k), [-0.4, 0.4]),
      targetY: Math.min(height * 0.96, targetY),
      order: 1,
      sections: 6,
    });
    primaryAxes.push(axis);
    addHead(axis, order, false);
    order += 1;
  }
  // Twigs sit on branches of the main flush, never on a late one that is not up yet.
  const early = primaryAxes.filter((a) => !a.late);
  const parents = early.length ? early : primaryAxes;
  for (let k = 0; k < secondaries && parents.length; k += 1) {
    const parent = parents[k % parents.length];
    const node = 2 + (k % 2);
    const axis = branch({
      branchId: `${id}:twig:${k}`,
      parent,
      node,
      angleOut: turn + k * 2.4 + 1.9,
      targetY: Math.min(height * 0.93, parent.points.at(-1).y - range(seed, key('twig-drop', k), [-0.02, 0.07])),
      order: 2,
      sections: 4,
    });
    addHead(axis, order, false);
    order += 1;
  }

  // Alternate leaves up the lower two thirds, then one or two on each side branch.
  const leafCount = integer(seed, key('leaves'), leaf.stemLeavesPerStem);
  const addLeaf = (leafId, axis, node, around, lengthM, share) => {
    leaves.push({
      id: leafId,
      axisId: axis.id,
      pointIndex: node,
      azimuth: around,
      share,
      lengthM: lengthM * range(seed, [leafId, 'size'], [0.82, 1.15]),
      elevation: range(seed, [leafId, 'elevation'], [0.15, 0.75]),
      roll: range(seed, [leafId, 'roll'], [-0.5, 0.5]),
      order: keyedRandom(seed, leafId, 'drop'),
      hangs: keyedRandom(seed, leafId, 'hang') < leaf.hangingShare,
    });
  };
  const size = row.heightM / profile.architecture.matureHeightM;
  for (let n = 0; n < leafCount; n += 1) {
    const share = n / Math.max(1, leafCount - 1);
    const node = Math.max(1, Math.round(lerp(0.08, leaf.stemReach, share) * (main.points.length - 1)));
    const lengthM = lerp(...leaf.stemLengthLowTopM, share) * lerp(0.75, 1, size);
    addLeaf(`${id}:leaf:${n}`, main, node, turn + n * 2.4, lengthM, share);
  }
  // Two or three leaves low on each side branch; the stalk above them is bare.
  for (const [k, axis] of primaryAxes.entries()) {
    addLeaf(`${axis.id}:leaf:0`, axis, 1, turn + k * 2.4 + 1.2, leaf.stemLengthLowTopM[1] * 1.5, 0.6);
    addLeaf(`${axis.id}:leaf:1`, axis, 2, turn + k * 2.4 - 1.4, leaf.stemLengthLowTopM[1] * 1.25, 0.75);
    if (keyedRandom(seed, axis.id, 'third-leaf') < 0.5) {
      addLeaf(`${axis.id}:leaf:2`, axis, 3, turn + k * 2.4 + 3.3, leaf.stemLengthLowTopM[1], 0.9);
    }
  }
  return { id, index, count, root, height, axes, heads, leaves };
}

/** Basal rosettes of the flowering crowns and of the seedlings round them. */
function makeRosettes(profile, seed, age, crowns) {
  const row = rowFor(profile, age);
  const leaves = [];
  const rosette = ({ id, at, count, lengthM, seedling }) => {
    for (let n = 0; n < count; n += 1) {
      const leafId = `${id}:leaf:${n}`;
      const azimuth = n * GOLDEN_ANGLE + range(seed, [leafId, 'azimuth'], [-0.25, 0.25]);
      const inner = n / count;
      const length = lengthM * range(seed, [leafId, 'size'], [0.75, 1.15]) * lerp(1.05, 0.7, inner);
      const elevation = lerp(0.12, 0.95, inner) + range(seed, [leafId, 'elevation'], [-0.08, 0.12]);
      // Keep every tip inside the patch.
      const room = row.radiusM - Math.hypot(at.x, at.z);
      const lengthFit = Math.min(length, Math.max(lengthM * 0.45, (room - 0.006) / Math.cos(elevation)));
      leaves.push({
        id: leafId,
        seedling,
        at,
        azimuth,
        elevation,
        lengthM: lengthFit,
        roll: range(seed, [leafId, 'roll'], [-0.4, 0.4]),
        order: keyedRandom(seed, leafId, 'renew'),
      });
    }
  };
  crowns.forEach((crown, i) => {
    rosette({ id: `rudbeckia:${age}:crown:${i}`, at: crown.at, count: row.basalPerCrown, lengthM: row.basalLengthM, seedling: false });
  });
  const seedlings = integer(seed, ['rosettes', age], row.rosettes);
  const turn = range(seed, ['rosette-turn', age], [0, Math.PI * 2]);
  for (let i = 0; i < seedlings; i += 1) {
    const angle = turn + i * GOLDEN_ANGLE;
    const out = row.radiusM * range(seed, ['rosette-out', age, i], [0.45, 0.78]);
    rosette({ id: `rudbeckia:${age}:seedling:${i}`, at: scale(flat(angle), out), count: 6, lengthM: Math.min(0.052, row.basalLengthM * 0.9), seedling: true });
  }
  return leaves;
}

function makePatch(profile, seed, age) {
  const row = rowFor(profile, age);
  const crowns = crownsFor(profile, seed, age);
  const stemCount = integer(seed, ['stems', age], row.stems);
  const headTotal = integer(seed, ['heads', age], row.heads);
  const stems = [];
  let first = 0;
  // Late heads are extra to the heads of the main flush.
  const extra = age === 0 ? 0 : Math.round(headTotal / (profile.flowering.lateEvery - 1));
  const all = headTotal + extra;
  for (let index = 0; index < stemCount; index += 1) {
    const total = Math.floor(all / stemCount) + (index < all % stemCount ? 1 : 0);
    stems.push(makeStem({ profile, seed, age, index, count: stemCount, crown: crowns[index % crowns.length], headCount: { total, first } }));
    first += total;
  }
  return { age, crowns, stems, rosettes: makeRosettes(profile, seed, age, crowns) };
}

/** Build every year's patch once. Years past the last row differ only by seed draw. */
export function createRudbeckiaModel(profile, { seed = 'rudbeckia', maxYears = profile.architecture.modelHorizonYears } = {}) {
  if (!['string', 'number'].includes(typeof seed)) throw new TypeError('seed must be a string or number');
  if (!Number.isInteger(maxYears) || maxYears < 1 || maxYears > 50) throw new RangeError('maxYears must be an integer from 1 to 50');
  const patches = Array.from({ length: maxYears + 1 }, (_, age) => makePatch(profile, String(seed), age));
  return deepFreeze({ kind: MODEL_KIND, profile, seed: String(seed), maxYears, patches });
}

/** Stage, ray posture and size of one head on one day. Null before its bud forms. */
function headState(head, phenology, delay, dryMode, flowering) {
  if (dryMode) {
    const day = phenology.dayOfYear;
    const since = day >= phenology.calendar.dryFull ? day - phenology.calendar.dryFull : day + 365 - phenology.calendar.dryFull;
    const weathering = clamp01(since / 130);
    // A few heads are stripped or snapped off as winter goes on.
    if (!head.terminal && head.retention < weathering * 0.14) return null;
    return { stage: 'winter', rayLength: 0, droopDeg: 0, visualScale: 0.95, weathering };
  }
  const day = phenology.dayOfYear;
  const open = head.openDay + delay + phenology.offsetDays;
  const budStart = head.late ? open - 14 : phenology.calendar.budStart + delay;
  if (day < budStart - (head.late ? 0 : 20)) return null;
  const closes = open + head.openDays;
  if (day < open - 4) {
    const t = smoothstep01(progress(day, open - 22, open - 4));
    return { stage: 'bud', rayLength: t > 0.7 ? 0.3 : 0, droopDeg: -78, visualScale: lerp(0.28, 0.62, t), weathering: 0 };
  }
  if (day < open) {
    const t = progress(day, open - 4, open);
    return { stage: 'opening', rayLength: lerp(0.45, 0.95, t), droopDeg: lerp(-58, -8, t), visualScale: lerp(0.68, 0.96, t), weathering: 0 };
  }
  if (day <= closes) {
    const t = progress(day, open, closes);
    const age = t < 0.3 ? 'young' : t < 0.72 ? 'mid' : 'old';
    return { stage: 'open', headAge: age, rayLength: 1, droopDeg: lerp(-4, 30, t * t), visualScale: 1, weathering: 0 };
  }
  if (day <= closes + flowering.fadingDays) {
    const t = progress(day, closes, closes + flowering.fadingDays);
    return { stage: 'fading', rayLength: lerp(0.95, 0.7, t), droopDeg: lerp(40, 75, t), visualScale: 1, weathering: t };
  }
  return { stage: 'seed', rayLength: 0, droopDeg: 0, visualScale: 0.98, weathering: progress(day, closes, closes + 70) };
}

function leafFrame(azimuth, elevation) {
  const outward = flat(azimuth);
  const direction = normalize(add(scale(outward, Math.cos(elevation)), scale(UP, Math.sin(elevation))));
  const normal = normalize(add(scale(outward, -Math.sin(elevation)), scale(UP, Math.cos(elevation))));
  return { direction, normal };
}

function leafRecord(id, kind, position, azimuth, elevation, lengthM, widthToLength, rest) {
  return { id, kind, litter: false, position, ...leafFrame(azimuth, elevation), lengthM, widthM: lengthM * widthToLength, dry: 0, ...rest };
}

/** Grow one stem's axes from its base, side branches after the main stem is well up. */
function growStem(stemData, growth, visibleLate) {
  const axes = [];
  const byId = new Map();
  for (const source of stemData.axes) {
    let points;
    if (source.kind === 'main') {
      points = source.points.map((p) => add(source.root, scale(subtract(p, source.root), growth)));
    } else {
      const parent = byId.get(source.parentAxisId);
      if (!parent) continue;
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

function dimensionsFor(profile, axes, leaves, heads) {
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
  return { heightM, radiusM, spreadM: radiusM * 2 };
}

/** Evaluate the patch at one age and calendar day. */
export function evaluateRudbeckiaModel(model, { ageYears = 0, dayOfYear = 183, seasonProfile = 'typical', offsetDays = 0 } = {}) {
  if (!model || model.kind !== MODEL_KIND) throw new TypeError('Expected a model returned by createRudbeckiaModel');
  if (!Number.isInteger(ageYears) || ageYears < 0 || ageYears > model.maxYears) {
    throw new RangeError(`ageYears must be an integer between 0 and ${model.maxYears}`);
  }
  const { profile, seed } = model;
  const { leaf: leafProfile, flowering } = profile;
  const phenology = getRudbeckiaPhenology(dayOfYear, profile.calendar, { seasonProfile, offsetDays });
  const { calendar } = phenology;
  const day = phenology.dayOfYear;

  // Which year's stems are up: last year's dry stand until the cutback, then this year's.
  const dryStand = day < calendar.cutbackEnd;
  const stemAge = dryStand ? ageYears - 1 : ageYears;
  const dryMode = dryStand || day >= calendar.dryFull;
  const delayFor = (age) => (age === 0 ? flowering.firstYearDelayDays : 0);
  // The plug raises its stems later, to match its later bloom.
  const delay = stemAge >= 0 ? delayFor(stemAge) : 0;
  const growth = dryMode ? 1 : smoothstep01(progress(day, calendar.stemElongationStart + delay, calendar.stemFullHeight + delay));

  const axes = [];
  const heads = [];
  const leaves = [];

  if (stemAge >= 0 && (dryMode || growth > 0.02)) {
    for (const stemData of model.patches[stemAge].stems) {
      if (dryStand && keyedRandom(seed, stemData.id, 'cutback') < phenology.cutProgress) continue;
      const headById = new Map(stemData.heads.map((h) => [h.id, h]));
      const visibleLate = (headId) => {
        if (dryMode) return 1;
        const head = headById.get(headId);
        const open = head.openDay + delay + phenology.offsetDays;
        return smoothstep01(progress(day, open - 16, open - 6));
      };
      const grown = growStem(stemData, growth, visibleLate);
      axes.push(...grown.axes.map((a) => Object.assign(a, { dry: dryMode })));
      for (const head of stemData.heads) {
        const axis = grown.byId.get(head.axisId);
        if (!axis) continue;
        const state = headState(head, phenology, delay, dryMode, flowering);
        if (!state) continue;
        const tip = normalize(subtract(axis.points.at(-1), axis.points.at(-2)));
        heads.push({
          id: head.id,
          axisId: head.axisId,
          terminal: head.terminal,
          late: head.late,
          position: axis.points.at(-1),
          direction: normalize(add(add(scale(tip, 0.45), UP), vector(head.tiltX, 0, head.tiltZ))),
          spin: head.spin,
          scale: head.size * state.visualScale,
          ...state,
        });
      }
      for (const source of stemData.leaves) {
        const axis = grown.byId.get(source.axisId);
        if (!axis) continue;
        const expansion = smoothstep01(clamp01((growth * 1.3 - source.share * 0.5) / 0.45));
        if (expansion <= 0.02) continue;
        // Through November the leaves let go one by one; some hang on, shrivelled.
        const dropDay = lerp(calendar.autumnStart + 20, calendar.leafFallEnd, source.order);
        const fallen = dryStand || day >= dropDay;
        if (fallen && !source.hangs) continue;
        const dry = dryStand ? 1 : clamp01(progress(day, dropDay - 30, dropDay));
        const elevation = fallen ? -1.15 : lerp(source.elevation, -0.5, dry * 0.7);
        const at = axis.points[source.pointIndex];
        // Outer leaves are cut to fit, so the patch keeps its width.
        const room = Math.max(0.02, rowFor(profile, stemAge).radiusM - Math.hypot(at.x, at.z)) / Math.max(0.2, Math.cos(elevation));
        const lengthM = Math.min(room, source.lengthM * lerp(0.2, 1, expansion) * (fallen ? 0.6 : 1));
        leaves.push(
          leafRecord(source.id, 'stem', at, source.azimuth, elevation, lengthM, leafProfile.widthToLength * (fallen ? 0.6 : 1), {
            roll: source.roll,
            dry,
            hanging: fallen,
          }),
        );
      }
    }
  }

  // Basal rosettes. Old ones stay over winter and give way as new growth emerges.
  const coverDay = (order) => lerp(calendar.emergenceStart, calendar.emergenceEnd, order);
  const winterness = day < calendar.emergenceStart ? 1 : day >= calendar.dryFull ? 1 : progress(day, calendar.autumnStart, calendar.dryFull);
  const rosetteLeaf = (source, age, size) => {
    const elevation = lerp(source.elevation, Math.min(source.elevation, 0.22), winterness);
    const lengthM = source.lengthM * size * lerp(1, 0.72, winterness);
    return leafRecord(source.id, 'basal', vector(source.at.x, 0.006 + 0.012 * clamp01(source.elevation), source.at.z), source.azimuth, elevation, lengthM, leafProfile.widthToLength * 1.08, {
      roll: source.roll,
      seedling: source.seedling,
      winter: winterness,
      spotted: source.order > 0.6,
      young: age === 0 && day < 196,
    });
  };
  if (day < calendar.emergenceEnd) {
    const previousAge = ageYears - 1;
    if (previousAge >= 0) {
      for (const source of model.patches[previousAge].rosettes) {
        if (day < coverDay(source.order)) leaves.push(rosetteLeaf(source, previousAge, 1));
      }
    }
  }
  for (const source of model.patches[ageYears].rosettes) {
    let size;
    if (ageYears === 0) {
      // A plug: already a tuft of leaves on the day it is planted.
      if (source.seedling && day < 285) continue;
      size = lerp(0.72, 1, smoothstep01(progress(day, calendar.emergenceStart, calendar.stemFullHeight)));
    } else {
      if (day < coverDay(source.order)) continue;
      size = lerp(0.25, 1, smoothstep01(progress(day, coverDay(source.order), calendar.stemFullHeight)));
    }
    leaves.push(rosetteLeaf(source, ageYears, size));
  }

  // Litter: fallen stem leaves lie flat until new growth covers them. Never tidied.
  const litterAge = day < calendar.emergenceEnd ? ageYears - 1 : day > calendar.autumnStart + 20 ? ageYears : -1;
  if (litterAge >= 0 && leafProfile.leafLitterDecomposition !== 'fast') {
    const patch = model.patches[litterAge];
    const radius = rowFor(profile, litterAge).radiusM;
    for (const stemData of patch.stems) {
      for (const source of stemData.leaves) {
        if (source.hangs) continue;
        if (day < calendar.emergenceEnd) {
          if (day >= coverDay(keyedRandom(seed, source.id, 'litter-cover'))) continue;
        } else if (day < lerp(calendar.autumnStart + 20, calendar.leafFallEnd, source.order)) {
          continue;
        }
        const around = keyedRandom(seed, source.id, 'litter-around') * Math.PI * 2;
        const out = radius * 0.6 * Math.sqrt(keyedRandom(seed, source.id, 'litter-out'));
        const lengthM = source.lengthM * 0.6;
        const azimuth = keyedRandom(seed, source.id, 'litter-azimuth') * Math.PI * 2;
        const at = vector(Math.cos(around) * out, 0.004 + 0.006 * source.order, Math.sin(around) * out);
        leaves.push(leafRecord(`${source.id}:litter`, 'litter', at, azimuth, 0.02, lengthM, leafProfile.widthToLength, { litter: true, roll: source.roll, dry: 1 }));
      }
    }
  }

  const mains = axes.filter((a) => a.kind === 'main').length;
  const count = (test) => heads.filter(test).length;
  const stats = {
    visibleStems: mains,
    visibleShoots: mains,
    visibleAxes: axes.length,
    visibleLeaves: leaves.length,
    visibleBasalLeaves: leaves.filter((l) => l.kind === 'basal').length,
    visibleLitterLeaves: leaves.filter((l) => l.litter).length,
    visibleHeads: heads.length,
    visibleFlowers: count((h) => h.stage === 'open' || h.stage === 'opening'),
    visibleFlowerBuds: count((h) => h.stage === 'bud'),
    visibleFadedHeads: count((h) => h.stage === 'fading'),
    visibleSeedHeads: count((h) => h.stage === 'seed' || h.stage === 'winter'),
    visibleRosettes: new Set(leaves.filter((l) => l.kind === 'basal').map((l) => l.id.replace(/:leaf:\d+$/, ''))).size,
  };

  return {
    species: profile.species,
    seed,
    ageYears,
    dayOfYear: day,
    phenology,
    dimensions: dimensionsFor(profile, axes, leaves, heads),
    careHints: getRudbeckiaCareHints(day, calendar, profile.sources),
    axes,
    heads,
    leaves,
    stats,
  };
}
