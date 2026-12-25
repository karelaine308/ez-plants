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
import { AUREA_PROFILE, AUREA_RENDER_ASSUMPTIONS, AUREA_SOURCES } from './aurea.js';
import { getAureaCareHints, getAureaPhenology } from './phenology.js';
import { HEAD_DRAWN_DIAMETER_M, HEAD_UNIT_DIAMETER_M } from './geometry.js';

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const UP = vector(0, 1, 0);
const DEG = Math.PI / 180;
const MODEL_KIND = 'packera-aurea-growth-model';
const ARCH = AUREA_PROFILE.architecture;
const STEM = AUREA_PROFILE.stem;
const LEAF = AUREA_PROFILE.leaf;
const HEAD = AUREA_PROFILE.head;
const SEGMENTS = STEM.mainAxisSections;
/** The cheap, never-falling leaf-card reach: how far a leaf card reaches sideways, as a share of its length. */
const REACH_SHARE = 0.9;
/** Days a head's open date moves with the age of the plant (assumed). */
const BLOOM_SHIFT_ANCHORS = [[0, 6], [1, 4], [2, 2], [3, 0], [50, 0]];
/** Opening takes this many days from bud to fully open rays. */
const OPENING_DAYS = 3;
const FADED_DAYS = 7;
const SEED_DAYS = 28;
const RAYS_GONE_DAYS = 3;
/** Heads share: early, late (the rest open in the bulk window). */
const EARLY_SHARE = 0.01;
const LATE_SHARE = 0.06;
/** Share of bulk heads that stay open much longer than the 3-week norm (they carry the tail). */
const LONG_SHARE = 0.25;

const ageIndex = (age) => Math.min(age, ARCH.holdAgeYears);
const smoothProgress = (day, start, end) => smoothstep01(progress(day, start, end));

/** A point a fraction `u` of the way along a polyline's points. */
function pointAlong(points, u) {
  const last = points.length - 1;
  const f = clamp01(u) * last;
  const i = Math.min(last - 1, Math.floor(f));
  const t = f - i;
  return add(scale(points[i], 1 - t), scale(points[i + 1], t));
}

/** Leaf blade length (m) at a cohort age. */
const bladeLengthAt = (age) => sampleAnchors(LEAF.bladeLengthAnchorsM, ageIndex(age));
/** Whole leaf card (petiole and blade) at full size, in metres. */
const cardLengthAt = (age) => bladeLengthAt(age) * (1 + LEAF.petioleToBlade);
const matWidthAt = (age) => sampleAnchors(ARCH.matWidthAnchorsM, ageIndex(age));
/** Radius of the disc the rosette centres are spread over. */
const reachScaleAt = (age) => Math.min(1, Math.max(0.95, (matWidthAt(age) * 0.3) / 0.198));
const rosetteDiscAt = (age) => Math.max(0, matWidthAt(age) / 2 - REACH_SHARE * cardLengthAt(age));
const rosetteCountAt = (age) => Math.round(sampleAnchors(ARCH.rosetteCountAnchors, ageIndex(age)));
const leavesPerRosetteAt = (age) => Math.round(sampleAnchors(ARCH.leavesPerRosetteAnchors, ageIndex(age)));

/** Per-age stalk counts, varied by seed and never falling with age. */
function countsByAge(seed, maxYears) {
  const stalkFactor = randomRange(seed, ['stalk-factor'], 0.85, 1.15);
  const headFactor =
    0.8 + 0.4 * ((keyedRandom(seed, 'head-factor', 1) + keyedRandom(seed, 'head-factor', 2)) / 2);
  const stalks = [];
  for (let age = 0; age <= maxYears; age += 1) {
    const s = Math.round(sampleAnchors(ARCH.stalkCountAnchors, ageIndex(age)) * stalkFactor);
    stalks.push(Math.min(ARCH.maximumStalks, Math.max(stalks.at(-1) ?? 0, s)));
  }
  return { stalks, headFactor };
}

/** Heads on one stalk at each age, never falling; age 0 has none. */
function headCountsForStalk(seed, stalkId, birthAgeYears, weight, headFactor, maxYears) {
  const out = [];
  for (let age = 0; age <= maxYears; age += 1) {
    let count = 0;
    if (age >= Math.max(1, birthAgeYears)) {
      const target = sampleAnchors(ARCH.headsPerStalkAnchors, ageIndex(age)) * weight * headFactor;
      count = Math.min(STEM.maxHeadsPerStalk, Math.max(1, Math.round(target)));
    }
    out.push(Math.max(out.at(-1) ?? 0, count));
  }
  return out;
}

const birthOfSlot = (counts, slot) => {
  const age = counts.findIndex((n) => n > slot);
  return age < 0 ? Infinity : age;
};

const triangular = (seed, ...keys) => (keyedRandom(seed, ...keys, 'a') + keyedRandom(seed, ...keys, 'b')) - 1;

function makeStalk(seed, sequence, total, birthAgeYears, ctx) {
  const id = `packera:stalk:${String(sequence).padStart(2, '0')}`;
  const radial = Math.sqrt((sequence + 0.4) / (total + 0.8));
  const azimuth = sequence * GOLDEN_ANGLE + randomRange(seed, [id, 'azimuth'], -0.25, 0.25);
  // Each stalk leans outward in its own direction (not one direction for the whole clump).
  const leanAzimuth = azimuth + randomRange(seed, [id, 'lean-azimuth'], -0.6, 0.6);
  const tiltDegrees = Math.max(
    0.8,
    lerp(ARCH.leanTipDegreesCentre, ARCH.leanTipDegreesEdge, radial) +
      randomRange(seed, [id, 'lean-jitter'], -ARCH.leanJitterDeg, ARCH.leanJitterDeg),
  );
  const weight = randomRange(seed, [id, 'vigour'], 0.75, 1.25);
  const counts = headCountsForStalk(seed, id, birthAgeYears, weight, ctx.headFactor, ctx.maxYears);
  const slots = counts.at(-1);

  const heads = [];
  for (let slot = 0; slot < slots; slot += 1) {
    const headId = `${id}:head:${slot}`;
    // Slot 0 is the terminal head; the others fan out on pedicels, inner first.
    const reachFraction = slot === 0 ? 0 : Math.sqrt((slot - 0.5) / Math.max(1, slots - 1));
    const stalkZ = triangular(seed, id, 'stalk-open');
    const headZ = triangular(seed, headId, 'open');
    const classRoll = keyedRandom(seed, headId, 'class');
    const category = classRoll < EARLY_SHARE ? 'early' : classRoll < EARLY_SHARE + LATE_SHARE ? 'late' : 'bulk';
    heads.push({
      id: headId,
      stalkId: id,
      axisId: slot === 0 ? `${id}:axis:main` : `${id}:axis:pedicel:${slot}`,
      slot,
      birthAgeYears: birthOfSlot(counts, slot),
      reachFraction,
      azimuth: azimuth + slot * GOLDEN_ANGLE + randomRange(seed, [headId, 'azimuth'], -0.3, 0.3),
      reachJitter: randomRange(seed, [headId, 'reach'], 0.85, 1.15),
      tipDropJitter: randomRange(seed, [headId, 'drop'], 0, 0.006),
      category,
      openTime: category === 'bulk' ? clamp01(0.5 + 0.3 * stalkZ + 0.22 * headZ + (slot === 0 ? -0.08 : 0)) : keyedRandom(seed, headId, 'open-time'),
      durationRoll: keyedRandom(seed, headId, 'duration'),
      tiltAzimuth: randomRange(seed, [headId, 'tilt-azimuth'], 0, Math.PI * 2),
      tilt: randomRange(seed, [headId, 'tilt'], 0.05, 0.6),
      spin: randomRange(seed, [headId, 'spin'], 0, Math.PI * 2),
      sizeScale: randomRange(seed, [headId, 'size'], ...HEAD.diameterM) / HEAD_DRAWN_DIAMETER_M,
    });
  }

  // 2 or 3 small stalkless lobed stem leaves on the lower half, alternate.
  const leafCount = keyedRandom(seed, id, 'stem-leaf-count') < 0.5 ? STEM.stemLeavesPerStalk[0] : STEM.stemLeavesPerStalk[1];
  const stemLeaves = [];
  for (let l = 0; l < leafCount; l += 1) {
    const leafId = `${id}:stem-leaf:${l}`;
    const u = lerp(STEM.stemLeafZone[0], STEM.stemLeafZone[1], (l + 0.5) / leafCount) + randomRange(seed, [leafId, 'u'], -0.04, 0.04);
    stemLeaves.push({
      id: leafId,
      stalkId: id,
      u,
      azimuth: azimuth + l * 2.4 + randomRange(seed, [leafId, 'azimuth'], -0.3, 0.3),
      lengthM: lerp(LEAF.stemLeafLengthM[1], LEAF.stemLeafLengthM[0], l / Math.max(1, leafCount - 1)) * randomRange(seed, [leafId, 'size'], 0.85, 1.1),
      elevation: randomRange(seed, [leafId, 'elevation'], -0.25, 0.3),
      roll: randomRange(seed, [leafId, 'roll'], -0.3, 0.3),
      birthAgeYears: Math.max(1, birthAgeYears),
    });
  }

  return {
    id,
    sequence,
    birthAgeYears,
    radial,
    azimuth,
    leanAzimuth,
    layAzimuth: leanAzimuth + randomRange(seed, [id, 'lay'], 2.0, 4.3),
    tiltDegrees,
    heightShare: randomRange(seed, [id, 'height'], ...STEM.heightShare),
    baseRadiusM: randomRange(seed, [id, 'radius'], ...STEM.baseRadiusM),
    bowM: randomRange(seed, [id, 'bow'], -0.012, 0.012),
    bowAzimuth: randomRange(seed, [id, 'bow-azimuth'], 0, Math.PI * 2),
    witherJitter: randomRange(seed, [id, 'wither'], -5, 15),
    collapseU: keyedRandom(seed, id, 'collapse'),
    removalU: keyedRandom(seed, id, 'removal'),
    heads,
    stemLeaves,
  };
}

/** One basal leaf slot of a rosette (the leaf at index j of rosette k). */
function makeSlot(seed, rosette, j) {
  const id = `packera:rosette:${String(rosette).padStart(2, '0')}:leaf:${String(j).padStart(2, '0')}`;
  const persist = keyedRandom(seed, id, 'persist') < LEAF.persistentShare;
  const rank = keyedRandom(seed, id, 'rank');
  return {
    id,
    rosette,
    j,
    azimuth: j * GOLDEN_ANGLE + randomRange(seed, [id, 'azimuth'], -0.25, 0.25),
    rank,
    persist,
    hasAutumnLeaf: !persist && keyedRandom(seed, id, 'autumn-leaf') < LEAF.autumnReplacementShare,
    sizeFactor: randomRange(seed, [id, 'size'], 0.85, 1.1),
    roll: randomRange(seed, [id, 'roll'], -0.3, 0.3),
    growU: keyedRandom(seed, id, 'grow'),
    oldRemovalU: keyedRandom(seed, id, 'old-removal'),
    litterRemovalU: keyedRandom(seed, id, 'litter-removal'),
    fadeU: keyedRandom(seed, id, 'fade'),
    autumnU: keyedRandom(seed, id, 'autumn'),
  };
}

/** Build the finite all-ages patch once. */
export function createAureaModel({ seed = 'aurea-demo', maxYears = ARCH.modelHorizonYears } = {}) {
  if (!['string', 'number'].includes(typeof seed)) throw new TypeError('seed must be a string or number');
  if (!Number.isInteger(maxYears) || maxYears < 1 || maxYears > 50) {
    throw new RangeError('maxYears must be an integer from 1 to 50');
  }
  const counts = countsByAge(seed, maxYears);
  const ctx = { headFactor: counts.headFactor, maxYears };
  const total = counts.stalks.at(-1);
  const stalks = [];
  for (let sequence = 0; sequence < total; sequence += 1) {
    const birth = counts.stalks.findIndex((n) => n > sequence);
    stalks.push(makeStalk(seed, sequence, total, birth, ctx));
  }
  // The most leaves any rosette ever carries, over all ages.
  const rosettes = Math.max(...Array.from({ length: ARCH.holdAgeYears + 1 }, (_, a) => rosetteCountAt(a)));
  const slots = [];
  for (let k = 0; k < rosettes; k += 1) {
    let most = 0;
    for (let age = 0; age <= ARCH.holdAgeYears; age += 1) {
      if (k < rosetteCountAt(age)) most = Math.max(most, leavesPerRosetteAt(age));
    }
    for (let j = 0; j < most; j += 1) slots.push(makeSlot(seed, k, j));
  }
  const rosetteAzimuths = Array.from({ length: rosettes }, (_, k) => k * GOLDEN_ANGLE + randomRange(seed, ['rosette', k, 'azimuth'], -0.3, 0.3));
  return deepFreeze({
    schemaVersion: 1,
    kind: MODEL_KIND,
    species: AUREA_PROFILE.species,
    cultivar: AUREA_PROFILE.cultivar,
    seed: String(seed),
    maxYears,
    metresPerUnit: AUREA_PROFILE.metresPerUnit,
    counts,
    stalks,
    slots,
    rosetteAzimuths,
  });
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

/** Where a slot's leaf base sits, and its azimuth, for a cohort age; null if it does not exist at that age. */
function slotPlacement(model, slot, age) {
  const count = rosetteCountAt(age);
  if (slot.rosette >= count || slot.j >= leavesPerRosetteAt(age)) return null;
  const fraction = Math.sqrt((slot.rosette + 0.5) / count);
  const radius = rosetteDiscAt(age) * fraction;
  const az = model.rosetteAzimuths[slot.rosette];
  const offset = 0.01 * slot.rank;
  return {
    x: Math.cos(az) * radius + Math.cos(slot.azimuth) * offset,
    z: Math.sin(az) * radius + Math.sin(slot.azimuth) * offset,
  };
}

const basalLeaf = (model, slot, age, fields) => {
  const placement = slotPlacement(model, slot, age);
  const { size, elevation, litter = false, suffix, tone } = fields;
  const lengthM = cardLengthAt(age) * slot.sizeFactor * size * (litter ? LEAF.litterScale : 1);
  // A fallen leaf follows the ground: only a whisker of tilt, and almost no roll.
  const { direction, normal } = leafFrame(slot.azimuth, litter ? 0.01 + 0.02 * slot.rank : elevation);
  return {
    id: `${slot.id}:${suffix}`,
    visible: true,
    kind: 'basal',
    stemLeaf: false,
    litter,
    // Litter lies on the soil: a couple of millimetres up (a hair more for each layer, so overlapping leaves do not z-fight).
    position: vector(placement.x, litter ? 0.0025 + 0.0015 * slot.rank : 0.006 + 0.014 * slot.rank, placement.z),
    direction,
    normal,
    roll: litter ? slot.roll * 0.15 : slot.roll,
    lengthM,
    widthM: lengthM * LEAF.cardWidthToLength,
    cohortAgeYears: age,
    tone,
  };
};

// A low carpet: outer leaves lie almost flat, inner ones a little raised.
const matureElevation = (slot) => lerp(0.3, 0.05, slot.rank);

/**
 * Basal leaves of one cohort (the leaves of the rosette at cohort age `age`),
 * on cohort day `day`: the current leaf, the autumn replacement and the
 * summer litter, or, for last year's cohort (`old`), what is left of them
 * before the spring emergence clears them.
 */
function basalEntries(model, slot, age, day, cal, { old = false } = {}) {
  if (!slotPlacement(model, slot, age)) return [];
  const out = [];
  const plug = age === 0;
  const growStart = lerp(cal.leafEmergenceStart, cal.leafEmergenceEnd - 25, slot.growU);
  const oldRemoval = lerp(cal.oldLeafRemovalStart, cal.oldLeafRemovalEnd, slot.oldRemovalU);
  const litterRemoval = lerp(cal.litterRemovalStart, cal.litterRemovalEnd, slot.litterRemovalU);
  const fadeDay = lerp(cal.summerFadeStart, cal.summerFadeEnd - 14, slot.fadeU);
  const autumnDay = lerp(cal.autumnLeavesStart, cal.autumnLeavesEnd - 20, slot.autumnU);
  const winterSize = LEAF.winterSize;
  const winterElevation = 0.3 + 0.1 * slot.rank;

  if (old) {
    // Last year's leaves, as they stood over winter, until the emergence window removes them.
    const gone = progress(day, oldRemoval - 6, oldRemoval);
    if (day < oldRemoval && (slot.persist || slot.hasAutumnLeaf)) {
      out.push(
        basalLeaf(model, slot, age, {
          suffix: 'old',
          size: winterSize * (slot.persist ? 1.05 : 1) * (1 - 0.35 * gone),
          elevation: winterElevation,
          tone: { newness: 0, fade: 0, winter: 1 - gone, brown: gone },
        }),
      );
    }
    // The summer litter of a leaf that died stays until its own clearing day.
    if (!slot.persist && day < litterRemoval) {
      out.push(
        basalLeaf(model, slot, age, { suffix: 'litter', size: 1, elevation: 0.04, litter: true, tone: { newness: 0, fade: 1, winter: 0, brown: 1 } }),
      );
    }
    return out;
  }

  const grow = smoothProgress(day, growStart, growStart + 25);
  const matureEl = plug ? Math.min(1.0, matureElevation(slot) + 0.45) : matureElevation(slot);
  const fadeProgress = smoothProgress(day, fadeDay, fadeDay + (slot.persist ? 25 : 14));
  const autumn = smoothProgress(day, autumnDay, autumnDay + 20);
  const newness = 1 - smoothProgress(day, growStart + 8, growStart + 55);

  if (slot.persist) {
    // Shrinks and pales in summer, regrows green in autumn; a plug is there from the first day.
    let size;
    if (day < growStart && !plug) return out;
    const spring = plug ? lerp(0.5, 1, grow) : lerp(0.15, 1, grow);
    size = spring * lerp(1, 0.5, fadeProgress);
    size = lerp(size, winterSize * 1.05, autumn);
    const elevation = lerp(lerp(matureEl, matureEl * 0.55, fadeProgress), winterElevation, Math.max(autumn, day < growStart ? 1 : 0));
    out.push(
      basalLeaf(model, slot, age, {
        suffix: 'cur',
        size,
        elevation,
        tone: { newness: plug ? 0.5 * newness : newness, fade: fadeProgress * (1 - autumn), winter: Math.max(autumn, day < growStart ? 1 : 0), brown: 0 },
      }),
    );
    return out;
  }

  if (day >= growStart || plug) {
    const spring = plug ? lerp(0.5, 1, grow) : lerp(0.15, 1, grow);
    const size = spring * (1 - fadeProgress);
    if (size > 0.02) {
      out.push(
        basalLeaf(model, slot, age, {
          suffix: 'cur',
          size,
          elevation: lerp(matureEl, matureEl * 0.6, fadeProgress),
          tone: { newness: plug ? 0.5 * newness : newness, fade: fadeProgress, winter: day < growStart ? 1 : 0, brown: 0 },
        }),
      );
    }
  }
  if (day >= fadeDay + 7) {
    out.push(
      basalLeaf(model, slot, age, { suffix: 'litter', size: 1, elevation: 0.04, litter: true, tone: { newness: 0, fade: 1, winter: 0, brown: 1 } }),
    );
  }
  if (slot.hasAutumnLeaf && day >= autumnDay) {
    out.push(
      basalLeaf(model, slot, age, {
        suffix: 'aut',
        size: winterSize * Math.max(0.12, autumn),
        elevation: winterElevation,
        tone: { newness: 0, fade: 0, winter: 1, brown: 0 },
      }),
    );
  }
  return out;
}

/** The stalk polyline for one stalk at cohort age `age`, with its rise `growth` and fall `collapse`. */
function stalkPoints(stalk, age, growth, collapse) {
  const tallest = sampleAnchors(ARCH.tallestStalkAnchorsM, ageIndex(age));
  const height = tallest * stalk.heightShare * growth;
  const lie = (90 * DEG);
  // Young plants have few stalks, so the patch fills a little more of the mat (to 0.85 at age 1).
  const zoneShare = ARCH.stalkZone.headZoneShare + 0.21 * (1 - Math.min(1, Math.max(0, (age - 1) / 2)));
  const zoneR = zoneShare * matWidthAt(age) / 2;
  const rootR = ARCH.stalkZone.rootShare * zoneR * stalk.radial;
  // Lean fits the head patch: the full lean offset stays inside leanShare of it.
  const leanScale = Math.min(1, Math.asin(Math.min(1, (ARCH.stalkZone.leanShare * zoneR) / Math.max(0.05, tallest))) / (ARCH.leanTipDegreesEdge * DEG * 0.6));
  const tilt0 = stalk.tiltDegrees * DEG * leanScale;
  const root = vector(Math.cos(stalk.azimuth) * rootR, 0, Math.sin(stalk.azimuth) * rootR);
  const length = height * lerp(1, 0.55, collapse);
  const outLean = vector(Math.cos(stalk.leanAzimuth), 0, Math.sin(stalk.leanAzimuth));
  const outLay = vector(Math.cos(stalk.layAzimuth), 0, Math.sin(stalk.layAzimuth));
  const dirH = normalize(add(scale(outLean, 1 - collapse), scale(outLay, collapse)));
  const perp = vector(-Math.sin(stalk.bowAzimuth), 0, Math.cos(stalk.bowAzimuth));
  const phiEnd = lerp(tilt0, lie, collapse);
  const points = [collapse > 0.5 ? vector(root.x, stalk.baseRadiusM + 0.0004, root.z) : root];
  let p = root;
  for (let i = 0; i < SEGMENTS; i += 1) {
    // A falling stalk bends over along its whole length, the base last to go.
    const phi = tilt0 + (phiEnd - tilt0) * (collapse > 0 ? lerp(0.93 + 0.07 * (i / SEGMENTS), 1, collapse ** 4) : 0);
    const step = length / SEGMENTS;
    p = add(p, add(scale(dirH, step * Math.sin(phi)), scale(UP, step * Math.cos(phi))));
    const t = (i + 1) / SEGMENTS;
    const bow = scale(perp, stalk.bowM * Math.sin(Math.PI * t) * Math.min(1, height / 0.4) * (1 - collapse));
    const q = add(p, bow);
    // A fallen stalk lies on the soil, resting on its own radius (the tube is drawn 0.92 times thinner each segment).
    const rest = stalk.baseRadiusM * Math.pow(0.92, i + 1) + 0.0004;
    points.push(vector(q.x, collapse > 0.5 ? Math.max(q.y, rest) : q.y, q.z));
  }
  return { points, root, height };
}

const radiiFor = (stalk) =>
  Array.from({ length: SEGMENTS + 1 }, (_, i) => stalk.baseRadiusM * lerp(1, 0.55, i / SEGMENTS));

/** State of one head on cohort day `day`: stage, ray visibility, size and fluff. */
function headState(head, day, cal, cohortAge, stalkGrowth) {
  if (stalkGrowth < 0.1) return { visible: false };
  const shift = sampleAnchors(BLOOM_SHIFT_ANCHORS, cohortAge);
  let open;
  let duration;
  if (head.category === 'early') {
    open = lerp(cal.firstOpen, cal.bulkOpenStart, head.openTime);
    duration = lerp(24, 34, head.durationRoll);
  } else if (head.category === 'late') {
    open = lerp(cal.lateOpenStart, cal.lateOpenEnd, head.openTime);
    duration = lerp(30, 42, head.durationRoll);
  } else {
    open = lerp(cal.bulkOpenStart + shift, cal.bulkOpenEnd, head.openTime);
    duration = head.durationRoll > 1 - LONG_SHARE
      ? lerp(38, 52, (head.durationRoll - (1 - LONG_SHARE)) / LONG_SHARE)
      : lerp(...HEAD_OPEN_DAYS, head.durationRoll / (1 - LONG_SHARE));
  }
  const closes = open + duration;
  const fadedEnd = closes + FADED_DAYS;
  const seedEnd = fadedEnd + SEED_DAYS;
  if (day >= seedEnd) return { visible: false };
  let stage;
  let rayVisibility;
  let visualScale = 1;
  let fade = 0;
  if (day < open) {
    stage = 'bud';
    rayVisibility = 0;
    const bud = smoothProgress(day, cal.stalkEmergenceStart, open);
    visualScale = lerp(0.6, 1, bud);
  } else if (day < open + OPENING_DAYS) {
    stage = 'opening';
    rayVisibility = smoothProgress(day, open, open + OPENING_DAYS);
  } else if (day < closes) {
    stage = 'open';
    rayVisibility = 1;
  } else if (day < fadedEnd) {
    stage = 'faded';
    fade = progress(day, closes, fadedEnd);
    rayVisibility = lerp(1, 0.75, fade);
  } else {
    stage = 'seed';
    rayVisibility = 0.75 * (1 - smoothProgress(day, fadedEnd, fadedEnd + RAYS_GONE_DAYS));
    visualScale = lerp(1, 0.6, smoothProgress(day, seedEnd - 8, seedEnd));
    fade = 1;
  }
  return { visible: true, stage, rayVisibility, visualScale, fade, openDay: open, closeDay: closes };
}

const HEAD_OPEN_DAYS = AUREA_PROFILE.flowering.openDurationDays;

function dimensionsFor(axes, leaves, heads) {
  let heightM = 0;
  let radiusM = 0;
  let baseRadiusM = 0;
  const BASE_ZONE_M = 0.2;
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
    if (leaf.kind === 'basal' && tip.y <= BASE_ZONE_M) baseRadiusM = Math.max(baseRadiusM, Math.hypot(tip.x, tip.z));
  }
  let headRadiusM = 0;
  let lowestHeadM = Infinity;
  let highestHeadM = 0;
  for (const head of heads) {
    heightM = Math.max(heightM, head.position.y + 0.012);
    const reach = Math.hypot(head.position.x, head.position.z) + 0.011;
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

/** Mean chord tilt and tip-tangent tilt of the standing stalks, in degrees. */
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

/** Evaluate the immutable patch at one age and calendar day. */
export function evaluateAureaModel(
  model,
  { ageYears = 0, dayOfYear = 120, events = [], seasonProfile = 'typical', offsetDays = 0 } = {},
) {
  if (!model || model.kind !== MODEL_KIND) {
    throw new TypeError('Expected a model returned by createAureaModel');
  }
  if (!Number.isInteger(ageYears) || ageYears < 0 || ageYears > model.maxYears) {
    throw new RangeError(`ageYears must be an integer between 0 and ${model.maxYears}`);
  }
  if (!Array.isArray(events)) throw new TypeError('events must be an array');
  if (events.length > 0) {
    throw new RangeError('Golden ragwort exposes no care events; the stalks collapse to litter and the old leaves are replaced in spring as part of its calendar.');
  }
  const phenology = getAureaPhenology(dayOfYear, { seasonProfile, offsetDays });
  const cal = phenology.calendar;
  const day = phenology.dayOfYear;

  const axes = [];
  const heads = [];
  const leaves = [];

  // Stalks of this season (cohort = the current age).
  // Half linear, half eased: stalks are 1.5 to 2 times the mat height at first sight and reach full height by day 92.
  // Slow out of the mat in March (about twice its height), then quick to full height by about day 108.
  const stalkRise = phenology.stalkProgress ** 1.5;
  for (const stalk of model.stalks) {
    if (stalk.birthAgeYears > ageYears) continue;
    const slots = stalk.heads.filter((h) => h.birthAgeYears <= ageYears);
    if (slots.length === 0) continue;
    const collapseStart = lerp(cal.stalkCollapseStart, cal.stalkCollapseEnd - 20, stalk.collapseU);
    const collapse = smoothProgress(day, collapseStart, collapseStart + 20);
    if (stalkRise < 0.04) continue;
    const { points, root, height } = stalkPoints(stalk, ageYears, stalkRise, collapse);
    const witherStart = cal.stalkWitherStart + stalk.witherJitter;
    const dry = smoothProgress(day, witherStart, witherStart + 25);
    const mainId = `${stalk.id}:axis:main`;
    const main = {
      id: mainId,
      stalkId: stalk.id,
      kind: 'main',
      visible: true,
      cohort: 'current',
      root,
      points,
      radii: radiiFor(stalk),
      radiusScale: lerp(0.45, 1, stalkRise),
      tipTiltDegrees: stalk.tiltDegrees,
      standing: collapse < 0.5,
      purple: 1 - phenology.stalkGreenProgress,
      dry,
      collapse,
    };
    axes.push(main);
    const tip = points.at(-1);
    const corymb = clamp01(height / 0.4);
    const pedicelGrowth = smoothProgress(stalkRise, 0.08, 0.8);
    for (const head of slots) {
      let headAxis = main;
      let position = tip;
      let out = UP;
      if (head.slot > 0 && collapse < 0.35) {
        const reach = lerp(STEM.pedicelReachM[0], STEM.pedicelReachM[1], head.reachFraction) * head.reachJitter * corymb * pedicelGrowth * reachScaleAt(ageYears);
        const dx = Math.cos(head.azimuth);
        const dz = Math.sin(head.azimuth);
        const tipDrop = 0.018 * head.reachFraction ** 2 + head.tipDropJitter;
        const dropM = (tipDrop + lerp(0.012, 0.04, head.reachFraction)) * corymb * pedicelGrowth;
        const u = 1 - dropM / Math.max(0.05, height);
        const origin = pointAlong(points, u);
        const pedicelTip = vector(tip.x + dx * reach, tip.y - tipDrop * pedicelGrowth, tip.z + dz * reach);
        // A gentle arc, one smooth curve: the midpoint bulges outward and down
        // off the chord by about 6 percent of its length, so the pedicel leaves
        // the stalk steeper and flattens toward the head.
        const chord = vector(pedicelTip.x - origin.x, pedicelTip.y - origin.y, pedicelTip.z - origin.z);
        const chordLength = Math.hypot(chord.x, chord.y, chord.z) || 1;
        const along = scale(chord, 1 / chordLength);
        const lift = along.y;
        const side = normalize(vector(-along.x * lift, 1 - lift * along.y, -along.z * lift));
        const arcPoint = (t) =>
          add(add(origin, scale(chord, t)), scale(side, -0.04 * chordLength * 4 * t * (1 - t)));
        headAxis = {
          id: head.axisId,
          stalkId: stalk.id,
          kind: 'pedicel',
          visible: true,
          cohort: 'current',
          root: origin,
          points: [origin, arcPoint(1 / 3), arcPoint(2 / 3), pedicelTip],
          radii: [STEM.pedicelRadiusM, STEM.pedicelRadiusM * 0.92, STEM.pedicelRadiusM * 0.85, STEM.pedicelRadiusM * 0.78],
          radiusScale: 1,
          purple: main.purple,
          dry,
          collapse,
        };
        axes.push(headAxis);
        position = pedicelTip;
        out = vector(dx * 0.5, 0.9, dz * 0.5);
      }
      const state = headState(head, day, cal, ageYears, stalkRise);
      if (!state.visible || collapse >= 0.35) continue;
      const tilt = vector(Math.cos(head.tiltAzimuth) * head.tilt, 0, Math.sin(head.tiltAzimuth) * head.tilt);
      heads.push({
        id: head.id,
        axisId: headAxis.id,
        stalkId: stalk.id,
        lateral: head.slot > 0,
        visible: true,
        position,
        direction: normalize(add(out, tilt)),
        spin: head.spin,
        headScale: head.sizeScale,
        diameterM: HEAD_DRAWN_DIAMETER_M * head.sizeScale * (state.visualScale ?? 1),
        unitDiameterM: HEAD_UNIT_DIAMETER_M,
        ...state,
      });
    }
    // The stalk's small lobed leaves ride the stalk and die with it.
    for (const leaf of stalk.stemLeaves) {
      if (leaf.birthAgeYears > ageYears) continue;
      const grown = smoothProgress(stalkRise, leaf.u * 0.3, leaf.u * 0.3 + 0.25);
      const alive = 1 - smoothProgress(day, witherStart - 10, witherStart + 15);
      const size = grown * alive;
      if (size < 0.05 || collapse > 0.2) continue;
      const { direction, normal } = leafFrame(leaf.azimuth, leaf.elevation);
      const base = pointAlong(points, leaf.u);
      leaves.push({
        id: leaf.id,
        visible: true,
        kind: 'stem',
        stemLeaf: true,
        litter: false,
        position: base,
        direction,
        normal,
        roll: leaf.roll,
        lengthM: leaf.lengthM * size * lerp(0.6, 1, stalkRise),
        widthM: leaf.lengthM * size * lerp(0.6, 1, stalkRise) * LEAF.cardWidthToLength,
        cohortAgeYears: ageYears,
        tone: { newness: 1 - phenology.stalkGreenProgress, fade: dry, winter: 0, brown: 1 - alive },
      });
    }
  }

  // Last year's stalks lie as litter until the spring clearing (the owner never cuts them).
  if (ageYears >= 1 && day < cal.litterRemovalEnd) {
    const previousAge = ageYears - 1;
    for (const stalk of model.stalks) {
      if (stalk.birthAgeYears > previousAge) continue;
      if (!stalk.heads.some((h) => h.birthAgeYears <= previousAge)) continue;
      const removal = lerp(cal.litterRemovalStart, cal.litterRemovalEnd, stalk.removalU);
      if (day >= removal) continue;
      const { points, root } = stalkPoints(stalk, previousAge, 1, 1);
      axes.push({
        id: `${stalk.id}:axis:old`,
        stalkId: stalk.id,
        kind: 'dead',
        visible: true,
        cohort: 'dead',
        root,
        points,
        radii: radiiFor(stalk),
        radiusScale: 0.8,
        standing: false,
        purple: 0,
        dry: 1,
        collapse: 1,
      });
    }
  }

  // Basal leaves: this year's cohort, and last year's until the emergence clears it.
  for (const slot of model.slots) {
    leaves.push(...basalEntries(model, slot, ageYears, day, cal));
    if (ageYears >= 1 && day < cal.litterRemovalEnd) {
      leaves.push(...basalEntries(model, slot, ageYears - 1, day, cal, { old: true }));
    }
  }

  const standing = axes.filter((a) => a.kind === 'main' && a.standing);
  const stats = {
    visibleStems: standing.length,
    visibleShoots: standing.length,
    visibleAxes: axes.length,
    visibleDeadStalks: axes.filter((a) => a.kind === 'dead' || (a.kind === 'main' && !a.standing)).length,
    visibleLeaves: leaves.length,
    visibleBasalLeaves: leaves.filter((l) => l.kind === 'basal' && !l.litter).length,
    visibleStemLeaves: leaves.filter((l) => l.kind === 'stem').length,
    visibleLitterLeaves: leaves.filter((l) => l.litter).length,
    visibleHeads: heads.length,
    visibleFlowers: heads.filter((h) => h.stage === 'open' || h.stage === 'opening').length,
    visibleFlowerBuds: heads.filter((h) => h.stage === 'bud').length,
    visibleBuds: heads.filter((h) => h.stage === 'bud').length,
    visibleFadedHeads: heads.filter((h) => h.stage === 'faded').length,
    visibleSeedHeads: heads.filter((h) => h.stage === 'seed').length,
    flowersOnCurrentSeasonStems: true,
  };

  const matWidth = matWidthAt(ageYears);
  return {
    species: model.species,
    cultivar: model.cultivar,
    seed: model.seed,
    ageYears,
    dayOfYear: day,
    mode: standing.length > 0 ? 'flowering-stalks' : 'rosette',
    lean: leanStats(standing),
    crown: { radiusM: matWidth / 2, shootSites: rosetteCountAt(ageYears) },
    dimensions: dimensionsFor(
      axes.filter((a) => a.kind !== 'dead'),
      leaves,
      heads,
    ),
    phenology,
    careHints: getAureaCareHints(day, { seasonProfile, offsetDays }),
    provenance: {
      observedDisplay: AUREA_PROFILE.flowering.observedDisplay,
      sources: AUREA_SOURCES,
      rendererAssumptions: AUREA_RENDER_ASSUMPTIONS,
    },
    shoots: model.stalks.filter((s) => s.birthAgeYears <= ageYears).map((s) => ({ id: s.id, sequence: s.sequence, birthAgeYears: s.birthAgeYears })),
    axes,
    leaves,
    heads,
    stats,
    appliedEvents: [],
  };
}
