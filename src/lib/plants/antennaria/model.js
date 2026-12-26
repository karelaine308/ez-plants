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
  vector,
} from '../../model-math.js';
import { NEGLECTA_PROFILE, NEGLECTA_RENDER_ASSUMPTIONS, NEGLECTA_SOURCES } from './neglecta.js';
import { getNeglectaCareHints, getNeglectaPhenology } from './phenology.js';
import { HEAD_DRAWN_DIAMETER_M, HEAD_DRAWN_LENGTH_M } from './geometry.js';

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const UP = vector(0, 1, 0);
const DEG = Math.PI / 180;
const MODEL_KIND = 'antennaria-neglecta-growth-model';
const ARCH = NEGLECTA_PROFILE.architecture;
const STEM = NEGLECTA_PROFILE.stem;
const LEAF = NEGLECTA_PROFILE.leaf;
const HEAD = NEGLECTA_PROFILE.head;
const SEGMENTS = STEM.sections;
const OPENING_DAYS = 3;
const FADED_DAYS = 8;
const SEED_DAYS = 20;
/** Share of a plant's heads that open late and carry the tail of the season. */
/** Soil level is y = 0: leaf bases, runners and stalk roots rest on it (heights in metres). */
const SOIL_M = 0.0003;
const RUNNER_Y_M = 0.0006;
const LATE_SHARE = 0.05;
/**
 * Share of heads that open with the rest but stay open until late May, so the
 * season ends where the iNaturalist tail does (week 21) without holding more
 * buds at peak.
 */
const LONG_SHARE = 0.12;
/** Stalks rise from the inner share of the rosettes, so the heads stay inside the mat's edge. */
const STALK_ZONE = 0.4;

const ageIndex = (age) => Math.min(age, ARCH.holdAgeYears);
const at = (anchors, age) => sampleAnchors(anchors, ageIndex(age));
const rosetteCountAt = (age) => Math.round(at(ARCH.rosetteCountAnchors, age));
const stalkCountAt = (age) => Math.round(at(ARCH.stalkCountAnchors, age));
const matWidthAt = (age) => at(ARCH.matWidthAnchorsM, age);
const bladeAt = (age) => at(LEAF.bladeLengthAnchorsM, age);
const smoothProgress = (day, start, end) => smoothstep01(progress(day, start, end));
const radiusAt = (age) => matWidthAt(age) / 2;
/** Radius of the disc the rosette centres are spread over (the leaves reach past it). */
const discAt = (age) => Math.max(0.012, radiusAt(age) - 1.1 * bladeAt(age) - 0.003);

function pointAlong(points, u) {
  const last = points.length - 1;
  const f = clamp01(u) * last;
  const i = Math.min(last - 1, Math.floor(f));
  const t = f - i;
  return add(scale(points[i], 1 - t), scale(points[i + 1], t));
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
  return { direction, normal };
}

/** Where rosette k sits in a patch of a given age; null if it is not there yet. */
function rosettePlace(model, k, age) {
  const count = rosetteCountAt(age);
  if (k >= count) return null;
  const radius = discAt(age) * Math.sqrt((k + 0.5) / count);
  const az = model.rosettes[k].azimuth;
  return { x: Math.cos(az) * radius, z: Math.sin(az) * radius };
}

function makeSlot(seed, rosette, j) {
  const id = `antennaria:rosette:${String(rosette).padStart(2, '0')}:leaf:${j}`;
  const rank = (j + keyedRandom(seed, id, 'rank')) / LEAF_SLOTS;
  return {
    id,
    rosette,
    j,
    rank,
    azimuth: j * GOLDEN_ANGLE + rosette * 1.7 + randomRange(seed, [id, 'azimuth'], -0.3, 0.3),
    // Only outer leaves die back to litter.
    dies: rank > 0.55 && keyedRandom(seed, id, 'dies') < LEAF.deadShare / 0.45,
    dark: keyedRandom(seed, id, 'dark') < 0.18,
    sizeFactor: randomRange(seed, [id, 'size'], 0.82, 1.12),
    roll: randomRange(seed, [id, 'roll'], -0.25, 0.25),
    growU: keyedRandom(seed, id, 'grow'),
    oldRemovalU: keyedRandom(seed, id, 'old-removal'),
    litterRemovalU: keyedRandom(seed, id, 'litter-removal'),
    deathU: keyedRandom(seed, id, 'death'),
  };
}
const LEAF_SLOTS = ARCH.leavesPerRosette;
const BLOOM_REACH = 0.72;
const BLOOM_RISE = 0.85;

function makeStalk(seed, sequence, birthAgeYears, maxHeads) {
  const id = `antennaria:stalk:${String(sequence).padStart(2, '0')}`;
  const heads = [];
  for (let slot = 0; slot < maxHeads; slot += 1) {
    const headId = `${id}:head:${slot}`;
    heads.push({
      id: headId,
      slot,
      axisId: `${id}:axis:pedicel:${slot}`,
      azimuth: slot * GOLDEN_ANGLE + randomRange(seed, [headId, 'azimuth'], -0.3, 0.3),
      reach: slot === 0 ? 0.0006 : randomRange(seed, [headId, 'reach'], 0.0045, 0.0085),
      rise: slot === 0 ? 0.0065 : randomRange(seed, [headId, 'rise'], 0.0015, 0.0055),
      openU: keyedRandom(seed, headId, 'open'),
      lateRank: keyedRandom(seed, headId, 'late'),
      durationU: keyedRandom(seed, headId, 'duration'),
      spin: randomRange(seed, [headId, 'spin'], 0, Math.PI * 2),
      sizeScale: randomRange(seed, [headId, 'size'], HEAD.diameterM[0] / HEAD_DRAWN_DIAMETER_M, HEAD.diameterM[1] / HEAD_DRAWN_DIAMETER_M),
    });
  }
  const stemLeaves = [];
  for (let l = 0; l < STEM.stemLeaves; l += 1) {
    const leafId = `${id}:stem-leaf:${l}`;
    stemLeaves.push({
      id: leafId,
      u: 0.14 + (0.72 * (l + 0.5)) / STEM.stemLeaves + randomRange(seed, [leafId, 'u'], -0.03, 0.03),
      azimuth: l * 2.4 + randomRange(seed, [leafId, 'azimuth'], -0.3, 0.3),
      lengthM: lerp(LEAF.stemLeafLengthM[1], LEAF.stemLeafLengthM[0], l / (STEM.stemLeaves - 1)),
      elevation: randomRange(seed, [leafId, 'elevation'], 0.7, 1.2),
      roll: randomRange(seed, [leafId, 'roll'], -0.4, 0.4),
    });
  }
  return {
    id,
    sequence,
    birthAgeYears,
    // The first two stalks carry the full height, so a clump always reaches it.
    heightShare: sequence < 2 ? randomRange(seed, [id, 'height'], 0.95, 1) : randomRange(seed, [id, 'height'], ...STEM.heightShare),
    rosetteShare: (sequence * 0.618034 + keyedRandom(seed, id, 'rosette') * 0.2) % 1,
    baseRadiusM: randomRange(seed, [id, 'radius'], ...STEM.baseRadiusM),
    leanJitter: randomRange(seed, [id, 'lean'], -2.5, 2.5),
    leanTurn: randomRange(seed, [id, 'turn'], -0.6, 0.6),
    headJitter: keyedRandom(seed, id, 'heads'),
    bowM: randomRange(seed, [id, 'bow'], -0.006, 0.006),
    bowAzimuth: randomRange(seed, [id, 'bow-azimuth'], 0, Math.PI * 2),
    leanU: keyedRandom(seed, id, 'collapse'),
    goneU: keyedRandom(seed, id, 'gone'),
    reddish: keyedRandom(seed, id, 'reddish'),
    heads,
    stemLeaves,
  };
}

/** Build the finite all-ages patch once. */
export function createNeglectaModel({ seed = 'neglecta-demo', maxYears = ARCH.modelHorizonYears } = {}) {
  if (!['string', 'number'].includes(typeof seed)) throw new TypeError('seed must be a string or number');
  if (!Number.isInteger(maxYears) || maxYears < 1 || maxYears > 50) {
    throw new RangeError('maxYears must be an integer from 1 to 50');
  }
  const top = ageIndex(maxYears);
  const rosettes = Array.from({ length: rosetteCountAt(top) }, (_, k) => ({
    azimuth: k * GOLDEN_ANGLE + randomRange(seed, ['rosette', k, 'azimuth'], -0.25, 0.25),
    runnerM: randomRange(seed, ['rosette', k, 'runner'], ...LEAF.stolonLengthM),
    hasRunner: keyedRandom(seed, 'rosette', k, 'has-runner') < 0.6,
    babyU: keyedRandom(seed, 'rosette', k, 'baby'),
  }));
  const slots = [];
  for (let k = 0; k < rosettes.length; k += 1) {
    for (let j = 0; j < LEAF_SLOTS; j += 1) slots.push(makeSlot(seed, k, j));
  }
  const factor = randomRange(seed, ['stalk-factor'], 0.88, 1.12);
  const stalks = [];
  const total = Math.round(stalkCountAt(top) * factor);
  for (let age = 1; age <= top; age += 1) {
    const n = Math.min(total, Math.round(stalkCountAt(age) * factor));
    while (stalks.length < n) stalks.push(makeStalk(seed, stalks.length, age, 8));
  }
  return deepFreeze({
    schemaVersion: 1,
    kind: MODEL_KIND,
    species: NEGLECTA_PROFILE.species,
    cultivar: NEGLECTA_PROFILE.cultivar,
    seed: String(seed),
    maxYears,
    metresPerUnit: NEGLECTA_PROFILE.metresPerUnit,
    rosettes,
    slots,
    stalks,
  });
}

/** Heads on one stalk at one age: around the age's average, 2 to 8. */
function headsOnStalk(stalk, age) {
  const mean = at(ARCH.headsPerStalkAnchors, age);
  return Math.max(2, Math.min(8, Math.floor(mean + (stalk.headJitter - 0.5) * 3 + 0.5)));
}

/** A basal leaf entry for a slot at its rosette of a cohort age. */
function basalLeaf(model, slot, age, { suffix, size, elevation, litter = false, tone }) {
  const place = rosettePlace(model, slot.rosette, age);
  const lengthM = bladeAt(age) * slot.sizeFactor * size * (litter ? 0.85 : 1);
  const { direction, normal } = leafFrame(slot.azimuth, litter ? 0.02 : elevation);
  const offset = 0.0015 * slot.rank;
  return {
    id: `${slot.id}:${suffix}`,
    visible: true,
    kind: 'basal',
    stemLeaf: false,
    litter,
    position: vector(
      place.x + Math.cos(slot.azimuth) * offset,
      litter ? 0.0001 + 0.0002 * slot.rank : SOIL_M + 0.0007 * (1 - slot.rank),
      place.z + Math.sin(slot.azimuth) * offset,
    ),
    direction,
    normal,
    // Less roll than the card's cup, so neither edge dips into the soil.
    roll: litter ? slot.roll * 0.2 : slot.roll * 0.6,
    lengthM,
    widthM: lengthM * (age === 0 ? LEAF.plugCardWidthToLength : LEAF.cardWidthToLength),
    cohortAgeYears: age,
    tone,
  };
}

/** Outer leaves lie on the soil, inner ones tip up about 30 degrees; a plug holds its young ones higher. */
const restElevation = (slot, age) => (age === 0 ? lerp(0.8, 0.02, slot.rank) : lerp(0.55, 0.02, slot.rank));

/**
 * The leaves of one slot on one day. `old` is last year's cohort, standing
 * from New Year until the new leaves replace it.
 */
function basalEntries(model, slot, age, day, cal, { old = false } = {}) {
  if (!rosettePlace(model, slot.rosette, age)) return [];
  const plug = age === 0;
  const elevation = restElevation(slot, age);
  const growStart = lerp(cal.leafEmergenceStart, cal.leafEmergenceEnd - 10, slot.growU);
  const winterTone = { newness: 0, winter: 1, brown: 0, dark: slot.dark };
  const litterTone = { newness: 0, winter: 1, brown: 1, dark: false };
  if (old) {
    if (slot.dies) {
      return day < lerp(cal.litterRemovalStart, cal.litterRemovalEnd, slot.litterRemovalU)
        ? [basalLeaf(model, slot, age, { suffix: 'litter', size: 1, elevation: 0, litter: true, tone: litterTone })]
        : [];
    }
    const removal = lerp(cal.oldLeafRemovalStart, cal.oldLeafRemovalEnd, slot.oldRemovalU);
    if (day >= removal) return [];
    const gone = progress(day, removal - 8, removal);
    return [basalLeaf(model, slot, age, { suffix: 'old', size: 1 - 0.4 * gone, elevation: elevation * 0.45, tone: winterTone })];
  }
  if (!plug && day < growStart) return [];
  const deathDay = lerp(cal.litterStart, cal.winterFull - 5, slot.deathU);
  if (slot.dies && day >= deathDay) {
    return [basalLeaf(model, slot, age, { suffix: 'litter', size: 1, elevation: 0, litter: true, tone: litterTone })];
  }
  const grow = smoothProgress(day, growStart, growStart + 24);
  let size = lerp(plug ? 0.72 : 0.3, 1, grow);
  const winter = Math.max(smoothProgress(day, cal.winterStart, cal.winterFull), plug && day < growStart ? 1 : 0);
  const newness = (day < growStart ? 0 : 1 - smoothProgress(day, growStart + 14, growStart + 70)) * (plug ? 0.6 : 1);
  if (plug) size = day < growStart ? 0.8 : size;
  return [
    basalLeaf(model, slot, age, {
      suffix: 'cur',
      size,
      elevation: elevation * lerp(1, 0.45, winter),
      tone: { newness, winter, brown: 0, dark: slot.dark && winter > 0.5 },
    }),
  ];
}

/** The stalk polyline of one stalk: rising `rise`, stretched by `stretch`, leaned over by `lean`. */
function stalkPoints(model, stalk, age, rise, stretch, lean) {
  const count = rosetteCountAt(age);
  const k = Math.min(count - 1, Math.floor(stalk.rosetteShare * Math.max(1, count * STALK_ZONE)));
  const place = rosettePlace(model, k, age);
  const root = vector(place.x, 0, place.z);
  const bloom = at(ARCH.bloomHeightAnchorsM, age);
  const seed = at(ARCH.seedHeightAnchorsM, age);
  // Height is measured to the top head, which stands about 12 mm above the stalk tip.
  const length = (lerp(bloom, seed, stretch) - 0.012 - root.y) * stalk.heightShare * rise;
  const radial = clamp01(Math.hypot(root.x, root.z) / Math.max(0.01, discAt(age) * Math.sqrt(STALK_ZONE)));
  const tiltDegrees = Math.max(1, lerp(ARCH.leanDegreesCentre, ARCH.leanDegreesEdge, radial) + stalk.leanJitter);
  const outAz = Math.atan2(root.z, root.x) + stalk.leanTurn;
  const out = vector(Math.cos(outAz), 0, Math.sin(outAz));
  const perp = vector(-Math.sin(stalk.bowAzimuth), 0, Math.cos(stalk.bowAzimuth));
  const points = [root];
  let p = root;
  for (let i = 0; i < SEGMENTS; i += 1) {
    const t = (i + 1) / SEGMENTS;
    // A leaning spent stalk also crumples, so it stays near the mat.
    const step = (length * lerp(1, 0.6, lean)) / SEGMENTS;
    // Standing: a slight curve outward. Spent: it arches right over, tip down toward the mat.
    const bend = lerp(tiltDegrees * lerp(0.75, 1.15, t), lerp(20, 115, t), lean) * DEG;
    p = add(p, add(scale(out, step * Math.sin(bend)), scale(UP, step * Math.cos(bend))));
    points.push(add(p, scale(perp, stalk.bowM * Math.sin(Math.PI * t) * rise)));
  }
  return { points, root, length, tiltDegrees };
}

/** Stage, brush size and scale of one head on one day. */
function headState(head, late, long, day, cal) {
  const open = late
    ? lerp(cal.lateOpenStart, cal.lateOpenEnd, head.openU)
    : lerp(cal.firstOpen, cal.bulkOpenEnd, head.openU ** 0.8);
  const duration = late ? lerp(11, 16, head.durationU) : lerp(...NEGLECTA_PROFILE.flowering.openDurationDays, head.durationU);
  const closes = long ? lerp(cal.longCloseStart, cal.longCloseEnd, head.durationU) : open + duration;
  const seedStart = closes + FADED_DAYS;
  const spentStart = seedStart + SEED_DAYS;
  let stage;
  let brush = 1;
  let fade = 0;
  let visualScale = 1;
  if (day < open) {
    stage = 'bud';
    brush = 0;
    visualScale = lerp(0.65, 0.95, smoothProgress(day, cal.stalkEmergenceStart, open));
  } else if (day < open + OPENING_DAYS) {
    stage = 'opening';
    brush = smoothProgress(day, open, open + OPENING_DAYS);
  } else if (day < closes) {
    stage = 'open';
  } else if (day < seedStart) {
    stage = 'faded';
    fade = progress(day, closes, seedStart);
  } else if (day < spentStart) {
    stage = 'seed';
    brush = lerp(0.75, 1, smoothProgress(day, seedStart, seedStart + 5));
    fade = progress(day, seedStart + 6, spentStart);
  } else {
    stage = 'spent';
    brush = 0.55;
    fade = 1;
  }
  return { stage, brush, fade, visualScale, openDay: open, closeDay: closes };
}

function dimensionsFor(axes, leaves, heads) {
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
    const tip = add(leaf.position, scale(leaf.direction, leaf.lengthM));
    heightM = Math.max(heightM, tip.y);
    radiusM = Math.max(radiusM, Math.hypot(tip.x, tip.z));
    if (leaf.kind === 'basal') baseRadiusM = Math.max(baseRadiusM, Math.hypot(tip.x, tip.z));
  }
  let lowest = Infinity;
  let highest = 0;
  for (const head of heads) {
    const top = head.position.y + HEAD_DRAWN_LENGTH_M * head.headScale * head.visualScale;
    heightM = Math.max(heightM, top);
    radiusM = Math.max(radiusM, Math.hypot(head.position.x, head.position.z) + 0.005);
    lowest = Math.min(lowest, head.position.y);
    highest = Math.max(highest, top);
  }
  return {
    heightM,
    radiusM,
    spreadM: radiusM * 2,
    baseSpreadM: baseRadiusM * 2,
    lowestHeadFraction: heads.length ? lowest / heightM : null,
    headZoneFraction: heads.length ? (highest - lowest) / heightM : null,
  };
}

/** Mean tilt of the standing stalks from vertical, root to tip, in degrees. */
function leanStats(mains) {
  if (mains.length === 0) return { degrees: 0, maxDegrees: 0 };
  const tilts = mains.map((a) => {
    const t = a.points.at(-1);
    return (Math.atan2(Math.hypot(t.x - a.root.x, t.z - a.root.z), t.y - a.root.y) * 180) / Math.PI;
  });
  return { degrees: tilts.reduce((x, y) => x + y, 0) / tilts.length, maxDegrees: Math.max(...tilts) };
}

/** Evaluate the immutable patch at one age and calendar day. */
export function evaluateNeglectaModel(
  model,
  { ageYears = 0, dayOfYear = 110, events = [], seasonProfile = 'typical', offsetDays = 0 } = {},
) {
  if (!model || model.kind !== MODEL_KIND) {
    throw new TypeError('Expected a model returned by createNeglectaModel');
  }
  if (!Number.isInteger(ageYears) || ageYears < 0 || ageYears > model.maxYears) {
    throw new RangeError(`ageYears must be an integer between 0 and ${model.maxYears}`);
  }
  if (!Array.isArray(events)) throw new TypeError('events must be an array');
  if (events.length > 0) {
    throw new RangeError('Field pussytoes exposes no care events; its stalks and old leaves go as part of its calendar.');
  }
  const phenology = getNeglectaPhenology(dayOfYear, { seasonProfile, offsetDays });
  const cal = phenology.calendar;
  const day = phenology.dayOfYear;
  const axes = [];
  const heads = [];
  const leaves = [];

  // Flowering stalks of this spring, gone by mid-July.
  const rise = phenology.stalkProgress;
  const stretch = phenology.elongationProgress;
  const standing = model.stalks
    .filter((s) => s.birthAgeYears <= ageYears)
    .map((stalk) => ({ stalk, count: headsOnStalk(stalk, ageYears) }));
  // Exactly the late share of this plant's heads are late, so the peak is always a full one.
  const allHeads = standing.flatMap(({ stalk, count }) => stalk.heads.slice(0, count));
  const lateCount = Math.floor(allHeads.length * LATE_SHARE);
  const lateIds = new Set(
    [...allHeads].sort((a, b) => a.lateRank - b.lateRank).slice(0, lateCount).map((h) => h.id),
  );
  // The long-open heads: the next in the same ranking, taken from the other end.
  const longIds = new Set(
    [...allHeads]
      .filter((h) => !lateIds.has(h.id))
      .sort((a, b) => b.lateRank - a.lateRank)
      .slice(0, Math.ceil(allHeads.length * LONG_SHARE))
      .map((h) => h.id),
  );
  if (rise >= 0.12) {
    for (const { stalk, count } of standing) {
      if (day >= lerp(cal.stalkGoneStart, cal.stalkGoneEnd, stalk.goneU)) continue;
      const leanStart = lerp(cal.stalkLeanStart, cal.stalkGoneStart - 8, stalk.leanU);
      const lean = smoothProgress(day, leanStart, leanStart + 18);
      const { points, root, tiltDegrees } = stalkPoints(model, stalk, ageYears, rise, stretch, lean);
      const dry = smoothProgress(day, cal.stalkDryStart, cal.stalkDryStart + 20);
      const mainId = `${stalk.id}:axis:main`;
      axes.push({
        id: mainId,
        stalkId: stalk.id,
        kind: 'main',
        visible: true,
        root,
        points,
        radii: points.map((_, i) => stalk.baseRadiusM * lerp(1, 0.7, i / SEGMENTS)),
        tiltDegrees,
        standing: lean < 0.5,
        dry,
        reddish: stalk.reddish,
      });
      const tip = points.at(-1);
      const before = points.at(-2);
      const along = normalize(vector(tip.x - before.x, tip.y - before.y, tip.z - before.z));
      const spread = smoothProgress(rise, 0.45, 1);
      for (const head of stalk.heads.slice(0, count)) {
        const dx = Math.cos(head.azimuth);
        const dz = Math.sin(head.azimuth);
        const state = headState(head, lateIds.has(head.id), longIds.has(head.id), day, cal);
        // Clusters are tight in bloom and loosen as they go to seed.
        const loose = state.stage === 'seed' || state.stage === 'spent';
        const reach = head.reach * (loose ? 1 : BLOOM_REACH) * lerp(0.5, 1, spread);
        const lift = head.rise * (loose ? 1 : BLOOM_RISE) * lerp(0.5, 1, spread);
        const end = add(add(tip, scale(along, lift)), vector(dx * reach, 0, dz * reach));
        axes.push({
          id: head.axisId,
          stalkId: stalk.id,
          kind: 'pedicel',
          visible: true,
          root: tip,
          points: [tip, end],
          radii: [STEM.pedicelRadiusM, STEM.pedicelRadiusM * 0.85],
          standing: lean < 0.5,
          dry,
          reddish: stalk.reddish,
        });
        heads.push({
          id: head.id,
          axisId: head.axisId,
          stalkId: stalk.id,
          visible: true,
          position: end,
          direction: normalize(add(along, vector(dx * reach * 40, 0, dz * reach * 40))),
          spin: head.spin,
          headScale: head.sizeScale,
          diameterM: HEAD_DRAWN_DIAMETER_M * head.sizeScale * state.visualScale,
          ...state,
        });
      }
      for (const leaf of stalk.stemLeaves) {
        const grown = smoothProgress(rise, leaf.u * 0.4, leaf.u * 0.4 + 0.3);
        if (grown < 0.05) continue;
        const { direction, normal } = leafFrame(leaf.azimuth, leaf.elevation);
        const lengthM = leaf.lengthM * grown * lerp(1, 0.8, dry);
        leaves.push({
          id: leaf.id,
          visible: true,
          kind: 'stem',
          stemLeaf: true,
          litter: false,
          position: pointAlong(points, leaf.u),
          direction,
          normal,
          roll: leaf.roll,
          lengthM,
          widthM: lengthM * LEAF.cardWidthToLength,
          cohortAgeYears: ageYears,
          tone: { newness: 0.3, winter: 0, brown: dry, dark: false },
        });
      }
    }
  }

  // Basal leaves: this year's, and last year's until the new ones replace them.
  for (const slot of model.slots) {
    leaves.push(...basalEntries(model, slot, ageYears, day, cal));
    if (ageYears >= 1 && day < cal.litterRemovalEnd) {
      leaves.push(...basalEntries(model, slot, ageYears - 1, day, cal, { old: true }));
    }
  }

  // Runners join the rosettes. New ones with baby rosettes reach out at the edge in summer.
  const runnerGrow = smoothProgress(day, cal.runnerStart, cal.runnerEnd);
  const winter = smoothProgress(day, cal.winterStart, cal.winterFull);
  const lastYear = ageYears >= 1 && day < cal.leafEmergenceEnd;
  const runnerAge = lastYear ? ageYears - 1 : ageYears;
  const count = rosetteCountAt(runnerAge);
  let stolons = 0;
  let babies = 0;
  for (let k = 0; k < count; k += 1) {
    const rosette = model.rosettes[k];
    const place = rosettePlace(model, k, runnerAge);
    const radius = Math.hypot(place.x, place.z);
    if (rosette.hasRunner && k > 0) {
      // Back toward the middle, to an earlier rosette.
      const back = Math.min(rosette.runnerM, radius);
      const from = vector(place.x * (1 - back / radius), RUNNER_Y_M, place.z * (1 - back / radius));
      const to = vector(place.x, RUNNER_Y_M, place.z);
      axes.push({ id: `antennaria:runner:${k}`, kind: 'stolon', visible: true, root: from, points: [from, to], radii: [0.0007, 0.0007], standing: false, dry: winter, reddish: 0.7 });
      stolons += 1;
    }
    const isEdge = k >= count * 0.6;
    if (isEdge && rosette.babyU < 0.35 && runnerAge >= 1 && (lastYear || runnerGrow > 0.05)) {
      const grow = lastYear ? 1 : runnerGrow;
      const az = model.rosettes[k].azimuth + (rosette.babyU - 0.17) * 3;
      // Babies sit inside the mat's edge, so the patch keeps its width.
      const reach = Math.min(rosette.runnerM, Math.max(0, radiusAt(runnerAge) - radius - 0.014)) * grow;
      const from = vector(place.x, RUNNER_Y_M, place.z);
      const to = vector(place.x + Math.cos(az) * reach, RUNNER_Y_M, place.z + Math.sin(az) * reach);
      axes.push({ id: `antennaria:baby-runner:${k}`, kind: 'stolon', visible: true, root: from, points: [from, to], radii: [0.0006, 0.0006], standing: false, dry: winter, reddish: 0.8 });
      stolons += 1;
      babies += 1;
      for (let j = 0; j < 3; j += 1) {
        const { direction, normal } = leafFrame(az + j * 2.1, 0.5 * (1 - 0.6 * winter));
        const lengthM = bladeAt(runnerAge) * 0.5 * lerp(0.4, 1, grow);
        leaves.push({
          id: `antennaria:baby:${k}:${j}`,
          visible: true,
          kind: 'basal',
          stemLeaf: false,
          litter: false,
          position: vector(to.x, SOIL_M, to.z),
          direction,
          normal,
          roll: 0,
          lengthM,
          widthM: lengthM * LEAF.plugCardWidthToLength,
          cohortAgeYears: runnerAge,
          tone: { newness: lastYear ? 0 : 1, winter: lastYear ? 1 : winter, brown: 0, dark: false },
        });
      }
    }
  }

  const mains = axes.filter((a) => a.kind === 'main');
  const upright = mains.filter((a) => a.standing);
  const stage = (name) => heads.filter((h) => h.stage === name).length;
  const stats = {
    visibleStems: upright.length,
    visibleShoots: upright.length,
    visibleAxes: axes.length,
    visibleStolons: stolons,
    visibleRosettes: count + babies,
    visibleLeaves: leaves.length,
    visibleBasalLeaves: leaves.filter((l) => l.kind === 'basal' && !l.litter).length,
    visibleStemLeaves: leaves.filter((l) => l.kind === 'stem').length,
    visibleLitterLeaves: leaves.filter((l) => l.litter).length,
    visibleHeads: heads.length,
    visibleFlowers: stage('open') + stage('opening'),
    visibleFlowerBuds: stage('bud'),
    visibleBuds: stage('bud'),
    visibleFadedHeads: stage('faded'),
    visibleSeedHeads: stage('seed') + stage('spent'),
    visibleSpentHeads: stage('spent'),
    flowersOnCurrentSeasonStems: true,
  };

  return {
    species: model.species,
    cultivar: model.cultivar,
    seed: model.seed,
    ageYears,
    dayOfYear: day,
    mode: upright.length > 0 ? 'flowering-stalks' : 'mat',
    lean: leanStats(upright),
    crown: { radiusM: radiusAt(ageYears), shootSites: count },
    dimensions: dimensionsFor(axes, leaves, heads),
    phenology,
    careHints: getNeglectaCareHints(day, { seasonProfile, offsetDays }),
    provenance: {
      observedDisplay: NEGLECTA_PROFILE.flowering.observedDisplay,
      sources: NEGLECTA_SOURCES,
      rendererAssumptions: NEGLECTA_RENDER_ASSUMPTIONS,
    },
    shoots: model.stalks.filter((s) => s.birthAgeYears <= ageYears).map((s) => ({ id: s.id, sequence: s.sequence, birthAgeYears: s.birthAgeYears })),
    axes,
    leaves,
    heads,
    stats,
    appliedEvents: [],
  };
}
