import { keyedRandom, keyedRange as randomRange } from '../../keyed-random.js';
import { add, clamp01, deepFreeze, lerp, normalize, progress, sampleAnchors, scale, smoothstep01, vector } from '../../model-math.js';
import { AMERICANA_PROFILE, AMERICANA_RENDER_ASSUMPTIONS, AMERICANA_SOURCES } from './americana.js';
import { getAmericanaCareHints, getAmericanaPhenology } from './phenology.js';
import { FLOWER_UNIT_LENGTH_M } from './geometry.js';

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
// Not the golden ratio: that one is the golden angle again, and would tie a leaf's rank to its direction.
const SPREAD = 0.7548776662466927;
const UP = vector(0, 1, 0);
const DEG = Math.PI / 180;
const MODEL_KIND = 'heuchera-americana-growth-model';
const ARCH = AMERICANA_PROFILE.architecture;
const STEM = AMERICANA_PROFILE.stem;
const LEAF = AMERICANA_PROFILE.leaf;
const HEAD = AMERICANA_PROFILE.head;
const SEGMENTS = STEM.mainAxisSections;
const BRANCHES = STEM.branchesPerSpray;
/** The most flowers any stalk carries (mature 64, seed range to 1.18 times). */
export const MAX_FLOWERS_PER_STALK = 90;
const FLOWERS_PER_STALK_ANCHORS = [[0, 0], [1, 60], [2, 75], [3, 84], [5, 84]];
/** Share of flowers that open late and carry the tail into late June. */
const LATE_SHARE = 0.04;
const PLUG_GROWTH = [91, 260];
const WINTER_FLAT_Z = 0.5;

const ageIndex = (age) => Math.min(age, ARCH.holdAgeYears);
const frac = (v) => v - Math.floor(v);
const smooth = (value, start, end) => smoothstep01(progress(value, start, end));
const mix3 = (a, b, t) => vector(lerp(a.x, b.x, t), lerp(a.y, b.y, t), lerp(a.z, b.z, t));

const leafCountAt = (age) => Math.round(sampleAnchors(ARCH.leafCountAnchors, ageIndex(age)));
const moundHeightAt = (age) => sampleAnchors(ARCH.moundHeightAnchorsM, ageIndex(age));
const moundWidthAt = (age) => sampleAnchors(ARCH.moundWidthAnchorsM, ageIndex(age));
const bladeWidthAt = (age) => sampleAnchors(LEAF.bladeWidthAnchorsM, ageIndex(age));

/** Stalks at each age from one seed draw, never falling. */
function stalkCounts(seed, maxYears) {
  const u = keyedRandom(seed, 'stalk-count');
  const out = [];
  for (let age = 0; age <= maxYears; age += 1) {
    const [lo, hi] = ARCH.stalkCountRanges[Math.min(age, ARCH.stalkCountRanges.length - 1)];
    const n = lo + Math.min(hi - lo, Math.floor(u * (hi - lo + 1)));
    out.push(Math.max(out.at(-1) ?? 0, n));
  }
  return out;
}

function makeFlower(seed, stalkId, i, early) {
  const id = `${stalkId}:flower:${String(i).padStart(2, '0')}`;
  const branch = i % BRANCHES;
  const late = keyedRandom(seed, id, 'late') < LATE_SHARE;
  return {
    id,
    branch,
    slot: Math.floor(i / BRANCHES),
    late,
    openU: keyedRandom(seed, id, 'open'),
    early,
    days: lerp(11, 13, keyedRandom(seed, id, 'days')),
    brownJitter: randomRange(seed, [id, 'brown'], -6, 8),
    lengthM: randomRange(seed, [id, 'size'], ...HEAD.flowerLengthM),
    tiltAzimuth: randomRange(seed, [id, 'tilt-azimuth'], 0, Math.PI * 2),
    // Some nod, some stick out sideways or up, so a knot reads round.
    tilt: randomRange(seed, [id, 'tilt'], 0.2, 2),
    spin: randomRange(seed, [id, 'spin'], 0, Math.PI * 2),
    tJitter: randomRange(seed, [id, 't'], -0.06, 0.06),
  };
}

function makeStalk(seed, sequence, birthAgeYears) {
  const id = `heuchera:stalk:${String(sequence).padStart(2, '0')}`;
  const radial = Math.sqrt(frac(sequence * SPREAD + 0.07));
  const azimuth = sequence * GOLDEN_ANGLE + randomRange(seed, [id, 'azimuth'], -0.25, 0.25);
  const early = sequence % 20 === 10;
  return {
    id,
    sequence,
    birthAgeYears,
    radial,
    azimuth,
    // Each stalk leans outward in its own direction, never one way for the whole clump.
    leanAzimuth: azimuth + randomRange(seed, [id, 'lean-azimuth'], -0.5, 0.5),
    tiltDegrees: Math.max(0.5, lerp(ARCH.leanTipDegreesCentre, ARCH.leanTipDegreesEdge, radial) + randomRange(seed, [id, 'lean-jitter'], -ARCH.leanJitterDeg, ARCH.leanJitterDeg)),
    heightShare: sequence === 0 ? 1 : randomRange(seed, [id, 'height'], ...STEM.heightShare),
    baseRadiusM: randomRange(seed, [id, 'radius'], ...STEM.baseRadiusM),
    bowM: randomRange(seed, [id, 'bow'], -0.01, 0.01),
    bowAzimuth: randomRange(seed, [id, 'bow-azimuth'], 0, Math.PI * 2),
    riseJitter: randomRange(seed, [id, 'rise'], -4, 5) - (early ? 12 : 0),
    openShift: randomRange(seed, [id, 'open-shift'], -2, 2) - (early ? 12 : 0),
    cutU: keyedRandom(seed, id, 'cut'),
    sprayJitter: randomRange(seed, [id, 'spray'], 0.85, 1.2),
    vigour: randomRange(seed, [id, 'vigour'], 0.85, 1.15),
    // Knots are spaced farther apart low down and crowd toward the tip; the last is at the tip.
    branches: Array.from({ length: BRANCHES }, (_, k) => ({
      azimuth: azimuth + k * 2.4 + randomRange(seed, [id, 'branch-azimuth', k], -0.3, 0.3),
      lengthM: Math.min(
        STEM.branchLengthM[1],
        Math.max(STEM.branchLengthM[0], lerp(STEM.branchLengthM[1] * 0.85, STEM.branchLengthM[0], k / (BRANCHES - 1)) * randomRange(seed, [id, 'branch-length', k], 0.8, 1.2)),
      ),
      elevation: k === BRANCHES - 1 ? 1.35 : randomRange(seed, [id, 'branch-elevation', k], 0.45, 0.85),
      along: k === BRANCHES - 1 ? 1 : (k / (BRANCHES - 1)) ** 0.78 + randomRange(seed, [id, 'branch-along', k], -0.015, 0.015),
    })),
    flowers: Array.from({ length: MAX_FLOWERS_PER_STALK }, (_, i) => makeFlower(seed, id, i, early)),
  };
}

/** One leaf slot; its rank (0 inner and young, 1 outer and old) is spread so any prefix covers the whole mound. */
function makeLeafSlot(seed, i) {
  const id = `heuchera:leaf:${String(i).padStart(3, '0')}`;
  return {
    id,
    index: i,
    rank: frac(i * SPREAD + 0.11),
    azimuth: i * GOLDEN_ANGLE + randomRange(seed, [id, 'azimuth'], -0.42, 0.42),
    reachJitter: randomRange(seed, [id, 'reach'], 0.68, 1.08),
    heightJitter: randomRange(seed, [id, 'height'], -0.05, 0.025),
    sizeFactor: randomRange(seed, [id, 'size'], 0.66, 1.18),
    turn: randomRange(seed, [id, 'turn'], -0.8, 0.8),
    elevation: randomRange(seed, [id, 'elevation'], -0.2, 0.2),
    roll: randomRange(seed, [id, 'roll'], -0.42, 0.42),
    tint: randomRange(seed, [id, 'tint'], 0.82, 1.18),
    hueU: keyedRandom(seed, id, 'hue'),
    autumnIndex: Math.floor(keyedRandom(seed, id, 'autumn-colour') * 5),
    // Mostly olive and green, some yellow-green, a little bronze and pink.
    winterIndex: [0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 3, 4][Math.floor(keyedRandom(seed, id, 'winter-colour') * 14)],
    // Spread evenly, so every plant and age keeps about the same share.
    persist: frac(i * 0.5698402909980532 + keyedRandom(seed, 'persist')) < LEAF.winterKeptShare,
    flush: keyedRandom(seed, id, 'flush') < 0.1,
    growU: keyedRandom(seed, id, 'grow'),
    autumnU: keyedRandom(seed, id, 'autumn'),
    deadU: keyedRandom(seed, id, 'dead'),
    removalU: keyedRandom(seed, id, 'removal'),
  };
}

/** Build the finite all-ages clump once. */
export function createAmericanaModel({ seed = 'americana-demo', maxYears = ARCH.modelHorizonYears } = {}) {
  if (!['string', 'number'].includes(typeof seed)) throw new TypeError('seed must be a string or number');
  if (!Number.isInteger(maxYears) || maxYears < 1 || maxYears > 50) {
    throw new RangeError('maxYears must be an integer from 1 to 50');
  }
  const counts = stalkCounts(seed, maxYears);
  const stalks = [];
  for (let sequence = 0; sequence < counts.at(-1); sequence += 1) {
    stalks.push(makeStalk(seed, sequence, counts.findIndex((n) => n > sequence)));
  }
  const leafSlots = Array.from({ length: leafCountAt(ARCH.holdAgeYears) }, (_, i) => makeLeafSlot(seed, i));
  return deepFreeze({
    schemaVersion: 1,
    kind: MODEL_KIND,
    species: AMERICANA_PROFILE.species,
    cultivar: AMERICANA_PROFILE.cultivar,
    seed: String(seed),
    maxYears,
    metresPerUnit: AMERICANA_PROFILE.metresPerUnit,
    counts,
    stalks,
    leafSlots,
  });
}

function directionAt(azimuth, elevation) {
  return vector(Math.cos(azimuth) * Math.cos(elevation), Math.sin(elevation), Math.sin(azimuth) * Math.cos(elevation));
}

/**
 * One leaf of a cohort: blade placement and its petiole. `flat` (0 to 1) is the
 * winter flattening; `litter` puts a dead blade on the soil.
 */
function leafEntry(slot, age, { suffix, size, flat, litter, tone, grow = 1 }) {
  const plug = age === 0;
  // A plug starts 3 in tall and 3 in wide and grows to about 5 by 6 in.
  const heightM = moundHeightAt(age) * (plug ? lerp(0.75, 1, grow) : 1);
  const widthM = moundWidthAt(age) * (plug ? lerp(0.55, 1, grow) : 1);
  const blade = bladeWidthAt(age) * slot.sizeFactor * size;
  const rank = slot.rank;
  const reach = Math.max(0, widthM / 2 - 0.72 * bladeWidthAt(age)) * (0.18 + 0.82 * rank ** 0.6) * slot.reachJitter;
  const top = Math.max(0.03, heightM - 0.34 * bladeWidthAt(age));
  // A dome: the inner leaves stand highest and the outer ones fall away to the ground.
  let h = Math.min(top, Math.max(0.012, lerp(top, 0.25 * bladeWidthAt(age), rank ** 1.05) + slot.heightJitter));
  // Young leaves (early in their growth) stand on short stalks.
  h *= lerp(0.6, 1, clamp01((size - 0.2) / 0.8));
  // A plug is a low spreading rosette: leaves at varied heights and angles.
  let spread = reach;
  if (plug) {
    spread = 0.009 + Math.max(0, widthM / 2 - 0.58 * blade) * rank ** 0.45 * slot.reachJitter;
    h = Math.max(0.01, lerp(heightM * 0.6, 0.01, rank ** 0.7) + slot.heightJitter * 0.7);
  }
  h = lerp(h, 0.012 + 0.045 * (1 - rank), flat);
  const az = slot.azimuth;
  if (litter) {
    const r = reach + 0.01;
    return {
      id: `${slot.id}:${suffix}`,
      visible: true,
      kind: 'basal',
      litter: true,
      position: vector(Math.cos(az) * r, 0.0025 + 0.0018 * rank, Math.sin(az) * r),
      direction: directionAt(az + slot.turn, 0),
      normal: UP,
      roll: 0,
      widthM: blade * 0.8,
      lengthM: blade * 0.8,
      depthM: blade * 0.04,
      tone,
      petiole: null,
    };
  }
  const attach = vector(Math.cos(az) * spread, h, Math.sin(az) * spread);
  const crown = (0.006 + 0.022 * rank) * Math.min(1, widthM / 0.406);
  const base = vector(Math.cos(az) * crown, 0.004, Math.sin(az) * crown);
  // A low outer blade never droops its tip into the soil.
  const lowest = -Math.asin(clamp01((h - 0.014) / Math.max(0.01, 0.76 * blade)));
  const elevation = lerp(Math.max(lowest, (plug ? lerp(0.75, 0, rank) + slot.elevation * 1.6 : lerp(0.3, -0.5, rank) + slot.elevation)), -0.02, flat);
  const outward = vector(Math.cos(az), 0, Math.sin(az));
  // Outer blades turn their faces well outward, so the dome is clothed down to the ground.
  const tiltOut = lerp(plug ? lerp(-0.2, 0.55, rank) : lerp(0.1, 1.25, rank), 0.08, flat);
  const normal = normalize(add(UP, scale(outward, tiltOut)));
  // One smooth arc: up out of the crown, then over to the blade.
  const control = vector(lerp(base.x, attach.x, plug ? 0.55 : 0.32), Math.max(0.006, h * (plug ? 0.75 : 0.92)), lerp(base.z, attach.z, plug ? 0.55 : 0.32));
  const arc = (t) => mix3(mix3(base, control, t), mix3(control, attach, t), t);
  return {
    id: `${slot.id}:${suffix}`,
    visible: true,
    kind: 'basal',
    litter: false,
    position: attach,
    direction: directionAt(az + slot.turn, elevation),
    normal,
    roll: slot.roll * lerp(1, 0.4, flat),
    widthM: blade,
    lengthM: blade,
    depthM: blade * lerp(1, WINTER_FLAT_Z, flat),
    tone,
    plug,
    petiole: [base, arc(1 / 3), arc(2 / 3), attach],
  };
}

const toneFor = (slot, fields) => ({
  newness: 0,
  autumn: 0,
  winter: 0,
  dead: 0,
  autumnIndex: slot.autumnIndex,
  winterIndex: slot.winterIndex,
  tint: slot.tint,
  hue: slot.hueU,
  ...fields,
});

/** This year's leaf from one slot on day `day` of its cohort age. */
function currentLeaf(slot, age, day, cal) {
  if (slot.index >= leafCountAt(age)) return null;
  const plug = age === 0;
  const grow = plug ? smooth(day, PLUG_GROWTH[0], PLUG_GROWTH[1]) : 1;
  let growStart = lerp(cal.leafEmergenceStart, cal.leafEmergenceEnd - 12, slot.growU);
  if (slot.flush && !plug) growStart = lerp(cal.flushStart, cal.flushEnd, slot.growU);
  if (!plug && day < growStart) return null;
  const opening = plug ? 1 : smooth(day, growStart, growStart + 24);
  const size = plug ? lerp(0.72, 1, grow) : lerp(0.22, 1, opening);
  // New leaves open purplish brown (MBG) and green up within about three weeks.
  const newness = plug ? 0.3 * (1 - smooth(day, 100, 200)) : 0.6 * (1 - smooth(day, growStart + 4, growStart + 24));
  const autumnAt = lerp(cal.autumnStart, cal.autumnEnd, slot.autumnU);
  const autumn = smooth(day, autumnAt - 10, autumnAt + 14);
  // Winter: before spring growth (a plug only) or from November.
  const early = plug && day < cal.leafEmergenceStart;
  const winter = early ? 1 : smooth(day, cal.winterStart, cal.winterEnd);
  const deadDay = lerp(cal.winterStart, cal.winterEnd, slot.deadU);
  if (!slot.persist && (day >= deadDay || early)) {
    return leafEntry(slot, age, { suffix: 'litter', size: 1, flat: 1, litter: true, grow, tone: toneFor(slot, { dead: 1 }) });
  }
  return leafEntry(slot, age, {
    suffix: 'cur',
    size: size * lerp(1, 0.86, winter),
    flat: winter,
    litter: false,
    grow,
    tone: toneFor(slot, { newness, autumn: autumn * (1 - winter), winter }),
  });
}

/** What is left of last year's leaf, until spring growth replaces it. */
function oldLeaf(slot, age, day, cal) {
  if (slot.index >= leafCountAt(age)) return null;
  const removal = lerp(cal.removalStart, cal.removalEnd, slot.removalU);
  if (day >= cal.litterEnd) return null;
  const gone = progress(day, removal - 8, removal);
  if (!slot.persist || day >= removal) {
    return leafEntry(slot, age, { suffix: 'old-litter', size: 1 - 0.3 * gone, flat: 1, litter: true, tone: toneFor(slot, { dead: 1 }) });
  }
  return leafEntry(slot, age, {
    suffix: 'old',
    size: 0.86 * (1 - 0.3 * gone),
    flat: 1,
    litter: false,
    tone: toneFor(slot, { winter: 1, dead: 0.6 * gone }),
  });
}

/** The stalk polyline at cohort age `age`, `rise` of the way to full height. */
function stalkPoints(stalk, age, rise) {
  const height = sampleAnchors(ARCH.tallestStalkAnchorsM, ageIndex(age)) * stalk.heightShare * rise;
  const rootR = 0.05 * stalk.radial * (moundWidthAt(age) / 0.406);
  const root = vector(Math.cos(stalk.azimuth) * rootR, 0.002, Math.sin(stalk.azimuth) * rootR);
  const out = vector(Math.cos(stalk.leanAzimuth), 0, Math.sin(stalk.leanAzimuth));
  const perp = vector(-Math.sin(stalk.bowAzimuth), 0, Math.cos(stalk.bowAzimuth));
  const tilt = stalk.tiltDegrees * DEG;
  const points = [root];
  for (let i = 1; i <= SEGMENTS; i += 1) {
    const t = i / SEGMENTS;
    const along = height * t;
    const bow = stalk.bowM * Math.sin(Math.PI * t) * clamp01(height / 0.4);
    points.push(add(add(add(root, scale(out, along * Math.sin(tilt))), scale(UP, along * Math.cos(tilt))), scale(perp, bow)));
  }
  return { points, root, height };
}

function pointAlong(points, u) {
  const last = points.length - 1;
  const f = clamp01(u) * last;
  const i = Math.min(last - 1, Math.floor(f));
  return mix3(points[i], points[i + 1], f - i);
}

/** Day a flower opens: the bulk spread puts about two thirds open on the peak day. */
function openDay(stalk, flower, cal) {
  if (flower.late) return lerp(cal.openEnd + 2, cal.openEnd + 12, flower.openU);
  return Math.max(cal.firstOpen, lerp(cal.openStart, cal.openEnd, flower.openU) + stalk.openShift);
}

function flowerStage(stalk, flower, day, cal, previous) {
  const open = openDay(stalk, flower, cal);
  const brownDay = Math.max(cal.capsuleBrownStart + flower.brownJitter, open + flower.days + 6);
  if (previous || day >= brownDay) return 'capsule-brown';
  if (day < open) return 'bud';
  if (day < open + flower.days) return 'open';
  return 'capsule-green';
}

const STAGE_SCALE = Object.freeze({ bud: 0.65, open: 1, 'capsule-green': 0.85, 'capsule-brown': 0.8 });

/** One stalk, its side branches and its flowers. `previous` marks last year's standing stalk. */
function emitStalk(out, stalk, age, rise, day, cal, previous) {
  const { points, root, height } = stalkPoints(stalk, age, rise);
  const mainId = `${stalk.id}:axis:main`;
  const dry = previous ? 1 : smooth(day, cal.capsuleBrownStart - 5, cal.capsuleBrownStart + 40);
  out.axes.push({
    id: mainId,
    stalkId: stalk.id,
    kind: 'main',
    cohort: previous ? 'previous' : 'current',
    visible: true,
    standing: true,
    root,
    points,
    radii: points.map((_, i) => stalk.baseRadiusM * lerp(1, 0.5, i / SEGMENTS)),
    dry,
    tipTiltDegrees: stalk.tiltDegrees,
  });
  const tip = points.at(-1);
  const count = Math.round(
    Math.min(
      MAX_FLOWERS_PER_STALK,
      Math.max(age >= 3 ? 74 : 1, sampleAnchors(FLOWERS_PER_STALK_ANCHORS, ageIndex(age)) * stalk.vigour),
    ),
  );
  const grown = previous ? 1 : smooth(rise, 0.35, 0.95);
  const fullHeight = sampleAnchors(ARCH.tallestStalkAnchorsM, ageIndex(age)) * stalk.heightShare;
  const spray = Math.min(HEAD.sprayLengthM[1], Math.max(HEAD.sprayLengthM[0], sampleAnchors(STEM.sprayLengthAnchorsM, ageIndex(age)) * stalk.sprayJitter));
  // The spray sits in the top of the stalk; while it rises the knots are packed tight.
  const sprayNow = spray * lerp(0.35, 1, grown) * clamp01(height / fullHeight + 0.2);
  const branches = stalk.branches.map((b, k) => {
    const origin = pointAlong(points, 1 - (sprayNow * (1 - b.along)) / Math.max(0.05, height));
    const length = b.lengthM * lerp(0.2, 1, grown);
    const end = add(origin, scale(directionAt(b.azimuth, b.elevation), length));
    const axis = {
      id: `${stalk.id}:axis:branch:${k}`,
      stalkId: stalk.id,
      kind: 'branch',
      cohort: previous ? 'previous' : 'current',
      visible: true,
      root: origin,
      points: [origin, end],
      radii: [0.00055, 0.00045],
      dry,
    };
    out.axes.push(axis);
    return axis;
  });
  let open = 0;
  let buds = 0;
  let green = 0;
  let brown = 0;
  for (let i = 0; i < count; i += 1) {
    const flower = stalk.flowers[i];
    const stage = flowerStage(stalk, flower, day, cal, previous);
    if (stage === 'open') open += 1;
    else if (stage === 'bud') buds += 1;
    else if (stage === 'capsule-green') green += 1;
    else brown += 1;
    const branch = branches[flower.branch];
    const t = Math.min(1, Math.max(0.45, 1 - flower.slot * 0.07 + flower.tJitter));
    const position = pointAlong(branch.points, t);
    const tilt = flower.tilt;
    const direction = vector(Math.sin(tilt) * Math.cos(flower.tiltAzimuth), -Math.cos(tilt), Math.sin(tilt) * Math.sin(flower.tiltAzimuth));
    out.flowers.push({
      id: flower.id,
      stalkId: stalk.id,
      axisId: branch.id,
      stage,
      position,
      direction,
      spin: flower.spin,
      lengthM: flower.lengthM * STAGE_SCALE[stage],
      scale: (flower.lengthM * STAGE_SCALE[stage]) / FLOWER_UNIT_LENGTH_M,
      rayVisibility: stage === 'open' ? 1 : 0,
    });
  }
  const headStage = open > 0 ? 'open' : brown === count ? 'seed' : buds > count / 2 ? 'bud' : 'faded';
  out.heads.push({
    id: `${stalk.id}:head`,
    stalkId: stalk.id,
    axisId: mainId,
    stage: headStage,
    position: tip,
    direction: normalize(add(tip, scale(points.at(-2), -1))),
    lengthM: sprayNow,
    openFlowers: open,
    buds,
    greenCapsules: green,
    brownCapsules: brown,
    flowers: count,
  });
}

function dimensionsFor(axes, leaves, flowers) {
  let heightM = 0;
  let radiusM = 0;
  let baseRadiusM = 0;
  for (const axis of axes) {
    for (const p of axis.points) {
      heightM = Math.max(heightM, p.y);
      radiusM = Math.max(radiusM, Math.hypot(p.x, p.z));
    }
  }
  for (const leaf of leaves) {
    const tip = add(leaf.position, scale(leaf.direction, leaf.lengthM * 0.76));
    heightM = Math.max(heightM, tip.y, leaf.position.y);
    const r = Math.hypot(tip.x, tip.z);
    radiusM = Math.max(radiusM, r);
    baseRadiusM = Math.max(baseRadiusM, r);
  }
  for (const f of flowers) radiusM = Math.max(radiusM, Math.hypot(f.position.x, f.position.z));
  return { heightM, radiusM, spreadM: radiusM * 2, baseSpreadM: baseRadiusM * 2 };
}

function leanStats(axes) {
  const mains = axes.filter((a) => a.kind === 'main');
  if (mains.length === 0) return { degrees: 0, tipDegrees: 0, maxTipDegrees: 0 };
  const tilts = mains.map((a) => {
    const t = a.points.at(-1);
    return (Math.atan2(Math.hypot(t.x - a.root.x, t.z - a.root.z), t.y - a.root.y) * 180) / Math.PI;
  });
  const mean = tilts.reduce((x, y) => x + y, 0) / tilts.length;
  return { degrees: mean, tipDegrees: mean, maxTipDegrees: Math.max(...tilts) };
}

/** Evaluate the immutable clump at one age and calendar day. */
export function evaluateAmericanaModel(model, { ageYears = 0, dayOfYear = 152, events = [], seasonProfile = 'typical', offsetDays = 0 } = {}) {
  if (!model || model.kind !== MODEL_KIND) throw new TypeError('Expected a model returned by createAmericanaModel');
  if (!Number.isInteger(ageYears) || ageYears < 0 || ageYears > model.maxYears) {
    throw new RangeError(`ageYears must be an integer between 0 and ${model.maxYears}`);
  }
  if (!Array.isArray(events)) throw new TypeError('events must be an array');
  if (events.length > 0) throw new RangeError('American alumroot exposes no care events; the late-winter stalk cutback is part of its calendar.');
  const phenology = getAmericanaPhenology(dayOfYear, { seasonProfile, offsetDays });
  const cal = phenology.calendar;
  const day = phenology.dayOfYear;
  const out = { axes: [], flowers: [], heads: [] };
  const leaves = [];

  for (const stalk of model.stalks) {
    // This season's stalks.
    if (stalk.birthAgeYears <= ageYears) {
      const rise = smooth(day, cal.stalkEmergenceStart + stalk.riseJitter, cal.stalkFullHeight + stalk.riseJitter);
      if (rise > 0.04) emitStalk(out, stalk, ageYears, rise, day, cal, false);
    }
    // Last year's stalks stand with their capsules until the late-winter cutback.
    if (ageYears >= 1 && stalk.birthAgeYears <= ageYears - 1 && day < lerp(cal.cutbackStart, cal.cutbackEnd, stalk.cutU)) {
      emitStalk(out, stalk, ageYears - 1, 1, day, cal, true);
    }
  }

  for (const slot of model.leafSlots) {
    const now = currentLeaf(slot, ageYears, day, cal);
    if (now) leaves.push(now);
    if (ageYears >= 1) {
      const old = oldLeaf(slot, ageYears - 1, day, cal);
      if (old) leaves.push(old);
    }
  }
  for (const leaf of leaves) {
    if (!leaf.petiole) continue;
    out.axes.push({
      id: `${leaf.id}:petiole`,
      leafId: leaf.id,
      kind: 'petiole',
      cohort: 'current',
      visible: true,
      root: leaf.petiole[0],
      points: leaf.petiole,
      // A plug's leaf stalks are finer.
      radii: leaf.plug ? [0.0008, 0.0007, 0.0006] : [0.0012, 0.001, 0.00085],
      dry: leaf.tone.dead,
      tone: leaf.tone,
    });
  }

  const { axes, flowers, heads } = out;
  const mains = axes.filter((a) => a.kind === 'main');
  const count = (stage) => flowers.filter((f) => f.stage === stage).length;
  const stats = {
    visibleStems: mains.length,
    visibleShoots: mains.length,
    visibleAxes: axes.length,
    visibleLeaves: leaves.length,
    visibleBasalLeaves: leaves.filter((l) => !l.litter).length,
    visibleLitterLeaves: leaves.filter((l) => l.litter).length,
    visibleHeads: heads.length,
    visibleFlowers: count('open'),
    visibleFlowerBuds: count('bud'),
    visibleBuds: count('bud'),
    visibleGreenCapsules: count('capsule-green'),
    visibleCapsules: count('capsule-green') + count('capsule-brown'),
    visibleFadedHeads: heads.filter((h) => h.stage === 'faded').length,
    visibleSeedHeads: heads.filter((h) => h.stage === 'seed').length,
    floweringStalks: heads.filter((h) => h.openFlowers > 0).length,
    flowersOnCurrentSeasonStems: true,
  };
  return {
    species: model.species,
    cultivar: model.cultivar,
    seed: model.seed,
    ageYears,
    dayOfYear: day,
    mode: mains.length > 0 ? 'flowering-stalks' : 'rosette',
    lean: leanStats(axes),
    crown: { radiusM: moundWidthAt(ageYears) / 2, shootSites: 1 },
    dimensions: dimensionsFor(axes, leaves, flowers),
    phenology,
    careHints: getAmericanaCareHints(day, { seasonProfile, offsetDays }),
    provenance: {
      observedDisplay: AMERICANA_PROFILE.flowering.observedDisplay,
      sources: AMERICANA_SOURCES,
      rendererAssumptions: AMERICANA_RENDER_ASSUMPTIONS,
    },
    shoots: model.stalks.filter((s) => s.birthAgeYears <= ageYears).map((s) => ({ id: s.id, sequence: s.sequence, birthAgeYears: s.birthAgeYears })),
    axes,
    leaves,
    heads,
    flowers,
    stats,
    appliedEvents: [],
  };
}
