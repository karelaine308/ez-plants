import { keyedRandom, keyedRange } from '../../keyed-random.js';
import { add, clamp01, deepFreeze, lerp, progress, sampleAnchors, scale, smoothstep01, vector } from '../../model-math.js';
import { DIPHYLLUM_PROFILE, DIPHYLLUM_RENDER_ASSUMPTIONS, DIPHYLLUM_SOURCES } from './diphyllum.js';
import { FLOWER_DRAWN_DIAMETER_M, LEAF_VARIANTS, leafPath, leafVertices } from './geometry.js';
import { getDiphyllumCareHints, getDiphyllumPhenology } from './phenology.js';

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const DEG = Math.PI / 180;
const UP = vector(0, 1, 0);
const MODEL_KIND = 'stylophorum-diphyllum-growth-model';
const ARCH = DIPHYLLUM_PROFILE.architecture;
const LEAF = DIPHYLLUM_PROFILE.leaf;
const FLOWER = DIPHYLLUM_PROFILE.flower;
const HOLD = ARCH.holdAgeYears;
// The basal mound (age 1 on): each leaf is an arching stalk and a short-stalked blade.
const SHORT_STALK_BLADE = 0.86;
const BLADE_CARD_SHARE = 0.52;
const LOW_CARD_SHARE = 0.62;
/**
 * The leaves form a dome. A leaf's level runs from 0 (outer, by the ground) to
 * 1 (inner, on top); the two groups' levels overlap, so there are no tiers.
 */
const DOME_TOP = 0.68;
const DOME_FOOT = 0.09;
/** Share of the card's full arch that a mound blade keeps: held fairly flat. */
const MOUND_ARCH = 0.7;
// Smaller blades down a leaf's stalk, filling the middle of the mound.
const LOBE_CARDS = [
  // On the petiole, under the main blade, covering the inside of the dome.
  { along: 0.7, up: 0.85, side: 1, length: 0.6, lift: 12 },
  { along: 0.5, up: 0.55, side: -0.8, length: 0.7, lift: 8 },
];
/**
 * The small leaves under the flowers: turn about the stem, lift in degrees,
 * size, and how many stem segments below the top each one sits.
 */
const CLUSTER = [
  { turn: 0, lift: -28, size: 1, below: 0.2 },
  { turn: 2.6, lift: 6, size: 0.8, below: 0 },
  { turn: 1.5, lift: -36, size: 1.15, below: 1.3 },
  { turn: -1.7, lift: -30, size: 1.1, below: 2.3 },
];

// Flower timing (days).
const PEAK = 110;
const OPEN_DAYS = FLOWER.openDays;
const FADE_DAYS = 1.6;
const EARLY_SHARE = 0.34;
/** The latest day a flower opens; it has dropped its petals by the end of May. */
const LAST_OPEN = 140;
const BUD_DAYS = 14;
const PEDICEL_SEGMENTS = 8;
const STEM_SEGMENTS = 6;
const SPLIT_DAYS = 10;
const POD_SHARE = 0.6;
/** How far from upright a flower stem leaves the crown, centre to clump edge. */
const STEM_FOOT_DEGREES = Object.freeze({ centre: 14, edge: 48 });
/** Open flowers and buds stand on a little more stalk than pods, so each bloom reads on its own. */
const OPEN_SPREAD = 1.22;

const smooth = (day, start, end) => smoothstep01(progress(day, start, end));
const dirFrom = (azimuth, elevation) =>
  vector(Math.cos(azimuth) * Math.cos(elevation), Math.sin(elevation), Math.sin(azimuth) * Math.cos(elevation));
/** Upper-side normal for a leaf leaving at `elevation`. */
const normalFrom = (azimuth, elevation) =>
  vector(-Math.cos(azimuth) * Math.sin(elevation), Math.cos(elevation), -Math.sin(azimuth) * Math.sin(elevation));

const PATH = Array.from({ length: 9 }, (_, i) => leafPath(i / 8));
/** Furthest horizontal reach and greatest rise of a unit leaf leaving at `elevation`. */
function leafExtent(elevation, arch = 1) {
  let reach = 0;
  let rise = 0;
  for (const p of PATH) {
    reach = Math.max(reach, p.y * Math.cos(elevation) - arch * p.z * Math.sin(elevation));
    rise = Math.max(rise, p.y * Math.sin(elevation) + arch * p.z * Math.cos(elevation));
  }
  return { reach, rise };
}

/** Stem heights as shares of the plant's, so the flower clusters sit a few inches apart. */
const STEM_HEIGHTS = [1.02, 0.88, 0.96, 0.8, 1.0, 0.84, 0.93, 0.78, 0.98, 0.86];

function makeStem(seed, sequence) {
  const id = `stylophorum:stem:${String(sequence).padStart(2, '0')}`;
  const base = [3, 4, 4, 5][Math.floor(keyedRandom(seed, id, 'flowers') * 4)];
  const vigorous = sequence === 0 && keyedRandom(seed, id, 'vigorous') < 0.5;
  const azimuth = sequence * GOLDEN_ANGLE + keyedRange(seed, [id, 'azimuth'], -0.3, 0.3);
  return {
    id,
    azimuth,
    radial: keyedRange(seed, [id, 'radial'], 0.15, 1),
    jitter: keyedRange(seed, [id, 'lean'], -2, 2),
    heightShare: STEM_HEIGHTS[sequence % STEM_HEIGHTS.length] + keyedRange(seed, [id, 'height'], -0.015, 0.015),
    leafAzimuth: azimuth + Math.PI / 2 + keyedRange(seed, [id, 'leaf-azimuth'], -0.4, 0.4),
    leanTo: keyedRange(seed, [id, 'lean-to'], -0.5, 0.5),
    goneU: keyedRandom(seed, id, 'gone'),
    flowerCount: base,
    extra: vigorous ? 3 : 0,
  };
}

function makeFlower(seed, stem, index) {
  const id = `${stem.id}:flower:${index}`;
  return {
    id,
    stemId: stem.id,
    index,
    azimuth: stem.azimuth + index * 2.3 + keyedRange(seed, [id, 'azimuth'], -0.4, 0.4),
    lengthM: keyedRange(seed, [id, 'length'], 0.028, 0.068),
    rise: keyedRange(seed, [id, 'rise'], 55, 85) * DEG,
    face: keyedRange(seed, [id, 'face'], 45, 72) * DEG,
    budTip: keyedRange(seed, [id, 'bud-tip'], -35, 40) * DEG,
    spin: keyedRange(seed, [id, 'spin'], 0, Math.PI * 2),
    sizeScale: keyedRange(seed, [id, 'size'], ...FLOWER.diameterM) / FLOWER_DRAWN_DIAMETER_M,
    order: index + 0.8 * keyedRandom(seed, id, 'order'),
    setsPod: keyedRandom(seed, id, 'pod') < POD_SHARE,
    podDays: keyedRange(seed, [id, 'pod-days'], 28, 35),
    timeU: keyedRandom(seed, id, 'time'),
  };
}

/** Which stems and flowers a plant of one whole age carries, and when each flower opens. */
function agePlan(age, stems, stemFactor) {
  if (age === 0) return { stemCount: 0, openTarget: 0, flowers: [] };
  const nominal = sampleAnchors(ARCH.stemCountAnchors, age);
  const stemCount = Math.max(1, Math.round(nominal * stemFactor));
  const mine = stems.slice(0, stemCount);
  const flowers = mine
    .flatMap((s) => s.flowers.slice(0, s.flowerCount + (age >= 3 ? s.extra : 0)))
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  let target = Math.round((sampleAnchors(ARCH.openAtPeakAnchors, age) * stemCount) / nominal);
  if (age >= HOLD) target = Math.max(11, Math.min(17, target));
  target = Math.max(1, Math.min(target, Math.floor(flowers.length * 0.7)));
  // Three groups: a few early ones, `target` flowers that are open together on the
  // peak day, and a May tail that opens more and more thinly.
  const early = Math.floor((flowers.length - target) * EARLY_SHARE);
  const late = flowers.length - target - early;
  const spacing = (OPEN_DAYS - 0.5) / (target - 0.5);
  const dated = flowers.map((flower, i) => {
    let open;
    if (i < early) {
      // The first one in late March, the rest crowding into early April.
      open = i === 0 ? 84.5 + 2 * flower.timeU : 87 + 13.8 * Math.pow((i + flower.timeU * 0.8) / Math.max(1, early), 0.45);
    } else if (i < early + target) {
      open = PEAK - 0.3 - (early + target - 1 - i) * spacing;
    } else {
      const q = (i - early - target + 0.3 + flower.timeU * 0.6) / late;
      open = PEAK + 1 + (LAST_OPEN - PEAK - 1) * q ** 1.35;
    }
    return { flower, open, duration: OPEN_DAYS };
  });
  return { stemCount, openTarget: target, flowers: dated };
}

export function createDiphyllumModel({ seed = 'diphyllum-demo', maxYears = ARCH.modelHorizonYears } = {}) {
  if (!['string', 'number'].includes(typeof seed)) throw new TypeError('seed must be a string or number');
  if (!Number.isInteger(maxYears) || maxYears < 1 || maxYears > 50) {
    throw new RangeError('maxYears must be an integer from 1 to 50');
  }
  const stemFactor = keyedRange(seed, ['stem-factor'], 0.8, 1.2);
  const maxStems = Math.round(sampleAnchors(ARCH.stemCountAnchors, HOLD) * 1.2);
  const stems = Array.from({ length: maxStems }, (_, i) => {
    const stem = makeStem(seed, i);
    stem.flowers = Array.from({ length: stem.flowerCount + stem.extra }, (_, j) => makeFlower(seed, stem, j));
    return stem;
  });
  const plans = Array.from({ length: HOLD + 1 }, (_, age) => agePlan(age, stems, stemFactor));
  const slot = (kind, j) => {
    // Two leaves in five are middle leaves. Each group is numbered on its own,
    // so both spread evenly round the crown.
    const middle = kind === 'leaf' && (j % 5 === 1 || j % 5 === 3);
    const before = Math.floor(j / 5) * 2 + [0, 0, 1, 1, 2][j % 5];
    const order = kind !== 'leaf' ? j : middle ? before : j - before;
    const id = `stylophorum:${kind}:${String(j).padStart(2, '0')}`;
    return {
      id,
      azimuth: order * GOLDEN_ANGLE + (middle ? 1 : 0) + keyedRange(seed, [id, 'azimuth'], -0.25, 0.25),
      rank: (j * 0.754877 + 0.13) % 1,
      size: keyedRange(seed, [id, 'size'], 0.86, 1.04),
      reach: keyedRange(seed, [id, 'reach'], 0.66, 0.82),
      roll: keyedRange(seed, [id, 'roll'], -1.0, 1.0),
      growU: keyedRandom(seed, id, 'grow'),
      removalU: keyedRandom(seed, id, 'removal'),
      yellowU: keyedRandom(seed, id, 'yellow'),
      spot: keyedRandom(seed, id, 'spot'),
      // Two leaves in five stand on long stalks and fill the middle of the clump.
      middle,
      // Where a low leaf sits between the top of its band and the ground, evenly filled.
      level: (order * 0.754877 + 0.13) % 1,
      middleU: (j * 0.618034) % 1,
      // Outlines cycle in order, so leaves that neighbour round the crown differ.
      outline: order % (LEAF_VARIANTS - 1),
      radius: Math.sqrt(keyedRandom(seed, id, 'radius')),
    };
  };
  return deepFreeze({
    schemaVersion: 1,
    kind: MODEL_KIND,
    species: DIPHYLLUM_PROFILE.species,
    cultivar: DIPHYLLUM_PROFILE.cultivar,
    seed: String(seed),
    maxYears,
    metresPerUnit: DIPHYLLUM_PROFILE.metresPerUnit,
    stems,
    plans,
    basal: Array.from({ length: sampleAnchors(ARCH.basalLeafCountAnchors, HOLD) }, (_, j) => slot('leaf', j)),
    winter: Array.from({ length: sampleAnchors(ARCH.winterLeafCountAnchors, HOLD) }, (_, j) => slot('winter', j)),
  });
}

const TONE = Object.freeze({ newness: 0, yellow: 0, brown: 0, winter: 0 });

function leafRecord(id, position, azimuth, elevation, lengthM, extra) {
  return {
    id,
    // Which of the blade outlines this card is drawn with.
    variant: [...id].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 9973, 7) % LEAF_VARIANTS,
    visible: true,
    kind: 'basal',
    stemLeaf: false,
    litter: false,
    position,
    azimuth,
    elevation,
    direction: dirFrom(azimuth, elevation),
    normal: normalFrom(azimuth, elevation),
    roll: 0,
    lengthM,
    tone: TONE,
    ...extra,
    // A short-stalked blade (the upper layer and the stem leaves) fills most of its card.
    widthM: lengthM * (extra.stemLeaf ? SHORT_STALK_BLADE : LEAF.bladeShare) * LEAF.widthToBlade * (extra.broad ?? 1),
  };
}

/**
 * A fallen leaf as two crumpled scraps, each turned its own way, lying flat on
 * the ground within the plant's footprint.
 */
function litterRecords(id, slot, width, lengthM) {
  return [0, 1].map((k) => {
    const length = Math.max(0.028, Math.min(0.055, lengthM * 0.42)) * (0.8 + 0.4 * slot.yellowU) * (k ? 0.85 : 1);
    const centre = (width / 2) * 0.7 * (k ? (slot.radius * 7.3) % 1 : slot.radius) ** 0.9;
    const around = slot.azimuth * 1.7 + k * 2.6;
    const heading = slot.azimuth * 2.9 + slot.spot * 6 + k * 1.9;
    const x = Math.cos(around) * centre - Math.cos(heading) * length * 0.4;
    const z = Math.sin(around) * centre - Math.sin(heading) * length * 0.4;
    const record = leafRecord(k ? `${id}:scrap` : id, vector(x, 0, z), heading, 0, length, {
      litter: true,
      stemLeaf: true,
      // Only a slight curl.
      arch: lerp(0.1, 0.22, (slot.removalU + k * 0.37) % 1),
      broad: lerp(0.75, 1.25, (slot.spot + k * 0.41) % 1),
      tan: (slot.removalU + k * 0.55) % 1,
      roll: slot.roll * (k ? -0.07 : 0.07),
      tone: { newness: 0, yellow: 0, brown: 1, winter: 0 },
    });
    // Seat the drawn card: its lowest point rests on the ground, a little higher for scraps on top.
    const low = Math.min(...leafVertices(record).map((v) => v.y));
    record.position = vector(x, -low + 0.0025 * ((slot.rank + k * 0.5) % 1), z);
    return record;
  });
}

/**
 * Size and placement of one mature basal leaf, held inside the plant's width.
 * A low rank is a high, inner leaf; a high rank is an outer leaf near the ground.
 */
function basalShape(slot, age) {
  const held = Math.min(age, HOLD);
  const width = sampleAnchors(ARCH.widthAnchorsM, held);
  const card = sampleAnchors(ARCH.basalCardLengthAnchorsM, held) * slot.size;
  const plug = age < 1;
  const middle = slot.middle && !plug;
  const rank = plug ? slot.rank ** 0.8 : 0;
  const u = middle ? 0.45 + 0.55 * slot.middleU : 0.64 * slot.level;
  // A blade lies along the dome: nearly level on top, sloping down on the flank, facing outward.
  const elevation = (plug ? lerp(80, 30, rank) : -(4 + 22 * Math.sin(Math.PI * u) + 7 * slot.roll)) * DEG;
  const height = sampleAnchors(ARCH.heightAnchorsM, held);
  const out = (width / 2) * (plug ? lerp(0, 0.04, rank) : lerp(0.34, 0.06, u) * lerp(0.8, 1.2, slot.spot));
  const rise = height * (plug ? lerp(0.06, 0.02, rank) : lerp(DOME_FOOT, DOME_TOP, u) + 0.08 * (slot.radius - 0.5));
  // The mound is widest low down.
  const arch = plug ? 0.95 : MOUND_ARCH;
  const limit = (width / 2) * ((plug ? 1.02 : lerp(0.98, 0.6, u)) + 0.5 * (slot.reach - 0.74)) - out - (0.004 + 0.014 * slot.rank);
  const lengthM = Math.min(card * (plug ? 0.86 : lerp(LOW_CARD_SHARE, BLADE_CARD_SHARE * 0.86, u)), limit / leafExtent(elevation, arch).reach);
  // The same blade laid nearly flat in autumn reaches further, so it is held shorter.
  const flatLengthM = Math.min(lengthM, limit / leafExtent(0.03, 0.1).reach);
  return { width, elevation, lengthM, flatLengthM, out, rise, arch };
}

/** As much of the arch as a blade can keep without its tip going into the ground. */
function groundedArch(baseY, elevation, lengthM, most = MOUND_ARCH) {
  const tip = PATH.at(-1);
  const room = baseY - 0.006 + lengthM * tip.y * Math.sin(elevation);
  return Math.max(0.1, Math.min(most, room / (lengthM * -tip.z * Math.cos(elevation))));
}

/** A downward blade is held up far enough that its tip clears the ground. */
function clearOfGround(baseY, elevation, lengthM) {
  return Math.max(elevation, -Math.asin(clamp01((baseY - 0.012) / Math.max(1e-6, lengthM))));
}

function basalLeaves(model, age, whole, day, cal, axes) {
  const out = [];
  const count = Math.round(sampleAnchors(ARCH.basalLeafCountAnchors, whole));
  const width = sampleAnchors(ARCH.widthAnchorsM, Math.min(age, HOLD));
  const plug = whole === 0;

  // Last year's litter lies until the spring emergence clears it.
  const oldCount = whole === 0 ? 2 : Math.round(sampleAnchors(ARCH.basalLeafCountAnchors, whole - 1));
  for (const slot of model.basal.slice(0, oldCount)) {
    if (day < lerp(cal.removalStart, cal.removalEnd, slot.removalU)) {
      out.push(...litterRecords(`${slot.id}:old-litter`, slot, width, basalShape(slot, Math.max(0, age - 1)).lengthM));
    }
  }

  // The small leaves that stay through winter: before emergence, and again from October.
  const winterCount = Math.round(sampleAnchors(ARCH.winterLeafCountAnchors, whole));
  for (const slot of model.winter.slice(0, winterCount)) {
    const removal = lerp(cal.removalStart, cal.removalEnd, slot.removalU);
    const autumn = lerp(cal.autumnLeavesStart, cal.autumnLeavesEnd, slot.growU);
    let size = 0;
    if (day < removal) size = 1;
    else if (day >= autumn) size = lerp(0.3, 1, smooth(day, autumn, autumn + 20));
    if (size === 0) continue;
    const lengthM = lerp(0.04, plug ? 0.05 : 0.07, (slot.size - 0.86) / 0.18) * size;
    const r = 0.003 + 0.006 * slot.rank;
    out.push(
      leafRecord(
        `${slot.id}:${day < removal ? 'spring' : 'autumn'}`,
        vector(Math.cos(slot.azimuth) * r, 0.004, Math.sin(slot.azimuth) * r),
        slot.azimuth,
        lerp(14, 32, slot.rank) * DEG,
        lengthM,
        { winter: true, stemLeaf: true, arch: 0.4, roll: slot.roll * 0.35, tone: { newness: 0, yellow: 0, brown: 0, winter: 1 } },
      ),
    );
  }

  for (const slot of model.basal.slice(0, count)) {
    const growStart = lerp(cal.emergenceStart, cal.emergenceEnd - 24, slot.growU);
    if (day < growStart) continue;
    const { elevation, lengthM, flatLengthM, out: reachOut, rise, arch: bladeArch } = basalShape(slot, age);
    const yellowDay = lerp(cal.yellowStart, cal.yellowEnd, slot.yellowU);
    if (day >= yellowDay + 10) {
      // Gone over: it lies down as litter and stays until spring.
      out.push(...litterRecords(`${slot.id}:litter`, slot, width, lengthM));
      continue;
    }
    const grow = smooth(day, growStart, growStart + 24);
    const size = lerp(plug ? 0.6 : 0.32, 1, grow);
    const mottle = slot.spot < 0.14 ? 0.55 * smooth(day, cal.mottleStart, cal.mottleStart + 20) : 0;
    const yellow = Math.max(mottle, smooth(day, yellowDay - 18, yellowDay));
    const brown = smooth(day, yellowDay, yellowDay + 10);
    const lie = smooth(day, yellowDay - 8, yellowDay + 10);
    const r = 0.004 + 0.014 * slot.rank;
    let base = vector(Math.cos(slot.azimuth) * r, 0.004, Math.sin(slot.azimuth) * r);
    // New leaves come up small and folded; in autumn the mound sinks toward the ground.
    const sink = smooth(day, 228, 292);
    const settle = 1 - (slot.middle ? 0.32 : 0.14) * smooth(day, cal.stemStart + 80, cal.stemLeanEnd) - 0.6 * sink;
    const unfold = smooth(day, growStart + 4, growStart + 30);
    const flatten = Math.max(lie, 0.9 * sink);
    const blade = lerp(lengthM, flatLengthM, flatten) * size;
    const broad = lerp(0.5, plug ? 1.5 : age < 3 ? 1.4 : 1.28, unfold) * (0.92 + 0.16 * slot.spot);
    const tone = { newness: plug ? 0.75 : 1 - smooth(day, growStart + 15, growStart + 70), yellow, brown, winter: 0 };
    const high = Math.max(0.004, lerp(rise * size * settle, 0.008 + 0.012 * slot.rank, sink) * (1 - 0.97 * lie));
    const el = clearOfGround(high, lerp(72 * DEG, lerp(elevation, 0.03, flatten), unfold), blade);
    const far = r + reachOut * size;
    const at = (radius, y) => vector(Math.cos(slot.azimuth) * radius, y, Math.sin(slot.azimuth) * radius);
    const top = at(far, high);
    axes.push({
      id: `${slot.id}:petiole`,
      kind: 'petiole',
      visible: true,
      standing: true,
      points: [0, 1, 2, 3, 4].map((i) => {
        // A quadratic curve: up out of the crown, then arching outward.
        const t = i / 4;
        if (plug) return at(lerp(r, far, t), lerp(0.004, high, t));
        return at(lerp(lerp(r, r + (far - r) * 0.55, t), lerp(r + (far - r) * 0.55, far, t), t), lerp(lerp(0.004, high * 0.9, t), lerp(high * 0.9, high, t), t));
      }),
      radii: plug ? [0.0014, 0.0011] : [0.0017, 0.0012],
      tone: { yellow },
    });
    base = top;
    // The lower lobes of the same leaf, down its stalk, each turned to another plane.
    // They hang outward, filling the middle of the mound and covering the stalks.
    for (const [k, { along, up, side, length, lift }] of (plug ? [] : LOBE_CARDS).entries()) {
      const azimuth = slot.azimuth + side * (0.9 + slot.spot);
      const radius = lerp(r, far, along);
      const reach = Math.min(lengthM * length, Math.max(0.03, (width / 2) * 0.96 - radius)) * size;
      const angle = clearOfGround(high * up, lerp(72, (-lerp(12, 34, slot.spot) + lift) * (1 - flatten), unfold) * DEG, reach);
      out.push(
        leafRecord(
          `${slot.id}:lobes-${k}`,
          vector(Math.cos(slot.azimuth) * radius, Math.max(0.004, high * up), Math.sin(slot.azimuth) * radius),
          azimuth,
          angle,
          reach,
          { kind: 'lobes', stemLeaf: true, roll: -slot.roll * side * 0.35, arch: groundedArch(high * up, angle, reach), broad: broad * 1.05, tone },
        ),
      );
    }
    out.push(
      leafRecord(`${slot.id}:current`, base, slot.azimuth, el, blade, {
        stemLeaf: true,
        variant: slot.outline,
        roll: slot.roll * 0.5,
        arch: plug ? 0.95 : groundedArch(high, el, blade, bladeArch),
        broad,
        tone,
      }),
    );
  }
  return out;
}

const unit = (from, to) => {
  const length = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) || 1;
  return vector((to.x - from.x) / length, (to.y - from.y) / length, (to.z - from.z) / length);
};

const stemHeightAt = (age) => {
  const height = sampleAnchors(ARCH.heightAnchorsM, Math.min(age, HOLD));
  return { height, share: height / ARCH.matureHeightM };
};

/** The stem's polyline from the crown to its leaf pair. */
function stemPoints(stem, age, growth, lean) {
  const { height, share } = stemHeightAt(age);
  // A withering stem crumples shorter and curves over onto the mound, staying inside the clump.
  const node = (height - 0.079 * share) * stem.heightShare * growth * (1 - 0.55 * Math.sqrt(lean));
  // Each stem leaves the crown at a wide angle and turns upward, following the dome.
  const foot = (lerp(STEM_FOOT_DEGREES.centre, STEM_FOOT_DEGREES.edge, stem.radial) + stem.jitter) * DEG;
  const crest = (lerp(1, ARCH.leanTipDegreesEdge * 0.25, stem.radial)) * DEG;
  const bend = (t) => lerp(foot, crest, t);
  // Longer by what the curve takes off, so the node keeps its height.
  let upright = 0;
  for (let i = 0; i < STEM_SEGMENTS; i += 1) upright += Math.cos(bend(i / (STEM_SEGMENTS - 1))) / STEM_SEGMENTS;
  const length = node / upright;
  const rootR = 0.022 * stem.radial * share;
  const root = vector(Math.cos(stem.azimuth) * rootR, 0, Math.sin(stem.azimuth) * rootR);
  const az = stem.azimuth + stem.leanTo * lean;
  const points = [root];
  let p = root;
  for (let i = 0; i < STEM_SEGMENTS; i += 1) {
    const t = i / (STEM_SEGMENTS - 1);
    // Withering bends the tip down.
    const phi = bend(t) * (1 - 0.6 * lean) + lean * (10 + 135 * t) * DEG;
    p = add(p, scale(dirFrom(az, Math.PI / 2 - phi), length / STEM_SEGMENTS));
    points.push(vector(p.x, Math.max(0.004, p.y), p.z));
  }
  return { points, share };
}

/** State of one flower on a day: its stage, or null if nothing is there. */
function flowerState({ flower, open, duration }, day) {
  const faded = open + duration;
  const pod = faded + FADE_DAYS;
  const split = pod + flower.podDays;
  if (day < open - BUD_DAYS) return null;
  if (day < open) return { stage: 'bud', grow: progress(day, open - BUD_DAYS, open - 2) };
  if (day < faded) return { stage: 'open', openness: 1 };
  if (day < pod) return { stage: 'faded', openness: 1 - 0.55 * progress(day, faded, pod), fade: progress(day, faded, pod) };
  if (!flower.setsPod) return null;
  if (day < split) return { stage: 'pod', grow: progress(day, pod, pod + 8), ripe: progress(day, split - 9, split) };
  if (day < split + SPLIT_DAYS) return { stage: 'split' };
  return null;
}

export function evaluateDiphyllumModel(
  model,
  { ageYears = 5, dayOfYear = PEAK, seasonProfile = 'typical', offsetDays = 0 } = {},
) {
  if (model?.kind !== MODEL_KIND) throw new TypeError('a Stylophorum model is required');
  if (!Number.isFinite(ageYears) || ageYears < 0) throw new RangeError('ageYears must be a non-negative number');
  const phenology = getDiphyllumPhenology(dayOfYear, { seasonProfile, offsetDays });
  const cal = phenology.calendar;
  const day = phenology.dayOfYear;
  const flowerDay = day - phenology.shiftDays;
  const age = Math.min(ageYears, model.maxYears);
  const whole = Math.min(HOLD, Math.floor(age));
  const plan = model.plans[whole];

  const axes = [];
  const heads = [];
  const leaves = basalLeaves(model, age, whole, day, cal, axes);

  const growth = day < cal.stemStart ? 0 : lerp(0.08, 1, smooth(day, cal.stemStart, cal.stemFull));
  const girth = lerp(0.3, 1, growth);
  const lean = smooth(day, cal.stemLeanStart, cal.stemLeanEnd);
  const byStem = new Map();
  for (const stem of model.stems.slice(0, plan.stemCount)) {
    const goneDay = lerp(cal.stemLeanEnd, cal.stemGoneEnd, stem.goneU);
    if (growth === 0 || day >= goneDay) continue;
    const { points, share } = stemPoints(stem, age, growth, lean);
    const node = points.at(-1);
    const along = (below) => {
      const i = Math.max(0, Math.floor(points.length - 1 - below));
      const t = points.length - 1 - below - i;
      const q = points[Math.min(points.length - 1, i + 1)];
      return vector(lerp(points[i].x, q.x, t), lerp(points[i].y, q.y, t), lerp(points[i].z, q.z, t));
    };
    byStem.set(stem.id, { node, share, heading: unit(points.at(-2), node) });
    // As a stem's last pods go, its leaves gather at the tip and the tip thins, so no blunt end sticks out.
    const lastDay = Math.max(0, ...plan.flowers.filter(({ flower }) => flower.stemId === stem.id).map(
      ({ flower, open, duration }) => open + duration + FADE_DAYS + (flower.setsPod ? flower.podDays + SPLIT_DAYS : 0)));
    const spent = smooth(flowerDay, lastDay - 14, lastDay);
    axes.push({
      id: `${stem.id}:axis`,
      kind: 'main',
      visible: true,
      standing: true,
      points,
      radii: [0.0038 * share * girth, 0.0029 * share * girth * (1 - 0.85 * spent)],
      tone: { yellow: lean },
    });
    for (const [k, { turn, lift, size, below }] of CLUSTER.entries()) {
      const az = stem.leafAzimuth + turn;
      const elevation = lerp(72, lerp(lerp(-6, 8, stem.radial) + lift, -55, lean), growth) * DEG;
      const card = sampleAnchors(ARCH.basalCardLengthAnchorsM, Math.min(age, HOLD)) * 0.25 * size;
      leaves.push(
        leafRecord(`${stem.id}:leaf:${k}`, along(below * (1 - spent)), az, elevation, card * Math.max(0.2, growth ** 1.5) * (1 - 0.65 * Math.sqrt(lean)), {
          broad: lerp(0.7, 1.6, growth),
          arch: 0.3,
          // The last outline is the small whole leaf: broad, with shallow lobes.
          variant: LEAF_VARIANTS - 1,
          kind: 'stem',
          stemLeaf: true,
          roll: (k % 2 ? -0.3 : 0.3) * (1 + 0.2 * stem.jitter),
          stemId: stem.id,
          tone: { newness: 1 - smooth(day, cal.stemFull, cal.stemFull + 40), yellow: smooth(day, cal.stemLeanStart, cal.stemLeanEnd - 6), brown: 0.5 * lean, winter: 0 },
        }),
      );
    }
  }

  for (const entry of plan.flowers) {
    const { flower } = entry;
    const stem = byStem.get(flower.stemId);
    if (!stem) continue;
    const state = flowerState(entry, flowerDay);
    if (!state) continue;
    const { stage } = state;
    const hanging = stage === 'pod' || stage === 'split';
    const az = flower.azimuth;
    // One smooth arc from the leaf pair: the elevation turns evenly along the stalk.
    // A pod's stalk lengthens, rises and arches over so the pod nods above the leaves.
    const length = flower.lengthM * stem.share * (hanging ? 1.3 : OPEN_SPREAD * Math.max(0.25, growth));
    const from = hanging ? 55 * DEG : Math.max(flower.rise, 60 * DEG);
    const to = hanging ? -60 * DEG : stage === 'bud' ? flower.budTip : flower.face - (state.fade ?? 0) * 35 * DEG;
    const points = [stem.node];
    for (let i = 0; i < PEDICEL_SEGMENTS; i += 1) {
      const elevation = lerp(from, to, (i + 0.5) / PEDICEL_SEGMENTS);
      // The stalk leaves along the stem and turns gradually toward its own heading.
      const own = dirFrom(az, elevation);
      const turn = smoothstep01(clamp01((i + 0.5) / (PEDICEL_SEGMENTS * 0.6)));
      const mix = vector(lerp(stem.heading.x, own.x, turn), lerp(stem.heading.y, own.y, turn), lerp(stem.heading.z, own.z, turn));
      points.push(add(points.at(-1), scale(mix, length / PEDICEL_SEGMENTS / Math.max(1e-6, Math.hypot(mix.x, mix.y, mix.z)))));
    }
    // Hold flowers and pods inside the mound: draw a long stalk's reach in, keeping its curve.
    const most = sampleAnchors(ARCH.widthAnchorsM, Math.min(age, HOLD)) / 2 - 0.026;
    const far = Math.hypot(points.at(-1).x, points.at(-1).z);
    const near = Math.hypot(stem.node.x, stem.node.z);
    if (far > most && far > near) {
      const keep = clamp01((most - near) / (far - near));
      for (let i = 1; i < points.length; i += 1) {
        points[i] = vector(stem.node.x + (points[i].x - stem.node.x) * keep, points[i].y, stem.node.z + (points[i].z - stem.node.z) * keep);
      }
    }
    const tip = points.at(-1);
    const second = dirFrom(az, to);
    axes.push({
      id: `${flower.id}:axis`,
      kind: 'pedicel',
      visible: true,
      standing: true,
      points,
      radii: [0.0019 * stem.share * girth, 0.0012 * stem.share * girth],
      tone: { yellow: lean },
    });
    let size = flower.sizeScale;
    if (stage === 'bud') size = lerp(0.6, 1, state.grow);
    if (stage === 'pod') size = lerp(0.7, 1.35, state.grow);
    if (stage === 'split') size = 1.3;
    heads.push({
      id: flower.id,
      stemId: flower.stemId,
      axisId: `${flower.id}:axis`,
      stage,
      position: tip,
      // A pod and a hanging bud point the way their stalk tip does.
      direction: second,
      spin: flower.spin,
      openness: state.openness ?? 0,
      fade: state.fade ?? 0,
      ripe: state.ripe ?? 0,
      scale: size,
      flowerDiameterM: FLOWER_DRAWN_DIAMETER_M * flower.sizeScale,
    });
  }

  let top = 0;
  let reach = 0;
  for (const leaf of leaves) {
    const { position: at, direction: d, normal: n, lengthM: l } = leaf;
    for (const p of PATH) {
      const z = p.z * (leaf.arch ?? 1);
      top = Math.max(top, at.y + l * (p.y * d.y + z * n.y));
      reach = Math.max(reach, Math.hypot(at.x + l * (p.y * d.x + z * n.x), at.z + l * (p.y * d.z + z * n.z)));
    }
  }
  for (const head of heads) {
    top = Math.max(top, head.position.y + 0.016 * head.scale * Math.max(0, head.direction.y));
    reach = Math.max(reach, Math.hypot(head.position.x, head.position.z) + 0.01);
  }

  const count = (stage) => heads.filter((h) => h.stage === stage).length;
  const visibleStems = axes.filter((a) => a.kind === 'main').length;
  const pods = count('pod') + count('split');
  return {
    species: model.species,
    cultivar: model.cultivar,
    ageYears: age,
    dayOfYear: day,
    axes,
    heads,
    leaves,
    stats: {
      visibleStems,
      visibleHeads: heads.length,
      visibleFlowers: count('open'),
      visibleBuds: count('bud'),
      visibleFlowerBuds: count('bud'),
      visibleFadedHeads: count('faded'),
      visibleCapsules: pods,
      visibleSeedHeads: pods,
      visibleLeaves: leaves.length,
      visibleBasalLeaves: leaves.filter((l) => l.kind === 'basal' && !l.litter).length,
      visibleLitterLeaves: leaves.filter((l) => l.litter).length,
    },
    dimensions: { heightM: top, radiusM: reach, spreadM: reach * 2 },
    lean: { centreDegrees: STEM_FOOT_DEGREES.centre, edgeDegrees: STEM_FOOT_DEGREES.edge },
    crown: { radiusM: 0.022 },
    openTarget: plan.openTarget,
    up: UP,
    phenology,
    careHints: getDiphyllumCareHints(day, { seasonProfile, offsetDays }),
    sources: DIPHYLLUM_SOURCES,
    assumptions: DIPHYLLUM_RENDER_ASSUMPTIONS,
  };
}
