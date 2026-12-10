import { growWoodyAxis } from '../../woody-axis.js';
import { keyedRandom, keyedRange as randomRange } from '../../keyed-random.js';
import {
  add,
  axisRng,
  clamp01,
  cross,
  deepFreeze,
  dot,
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
import { getCalicoCareHints, getCalicoPhenology } from './phenology.js';
import { CALICO_PROFILE, CALICO_RENDER_ASSUMPTIONS, CALICO_SOURCES } from './calico.js';

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const UP = vector(0, 1, 0);
const DEG = Math.PI / 180;
/** The dome the clump fills: an ellipse as wide as the plant (matureRadiusM) and a little taller than it. Sprays end on it. */
const DOME_HEIGHT_M = CALICO_PROFILE.architecture.matureHeightM + 0.03;
const domeRadiusAt = (y) => CALICO_PROFILE.architecture.matureRadiusM * Math.sqrt(Math.max(0, 1 - (y / DOME_HEIGHT_M) ** 2));
const SPRAY_LENGTH_M = [0.05, 0.4];
const MODEL_KIND = 'symphyotrichum-lateriflorum-growth-model';
const ARCH = CALICO_PROFILE.architecture;
const STEM = CALICO_PROFILE.stem;
const LEAF = CALICO_PROFILE.leaf;
const HEAD = CALICO_PROFILE.head;
const FLOWER = CALICO_PROFILE.flowering;
const MATURE_AGE = 5;
/** Sprays a stem can ever carry (the most the age anchors give, plus slack for the seed). */
const SPRAY_SLOTS = 18;
const LEAF_CARD_ASPECT = 1.05;
/**
 * Disc hue (0 yellow, about 0.4 pink, 0.7 magenta, 1 dark) by days since the head opened. ASSUMPTION
 * tuned to one photograph (Leaves for Wildlife, late September: about 60 to 70 percent of discs
 * pink or magenta, about 25 percent gold): on each plant's own peak day about 26 percent of heads
 * are yellow (hue under 0.2), 24 percent pink and 50 percent magenta (hue over 0.55).
 */
const DISC_HUE_ANCHORS = [[0, 0], [3, 0.04], [9, 0.2], [13, 0.55], [19, 0.7], [40, 0.76]];

const ageIndex = (age) => Math.min(age, MATURE_AGE);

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

/** A point a fraction `u` of the way along a polyline's points. */
function pointAlong(points, u) {
  const last = points.length - 1;
  const f = clamp01(u) * last;
  const i = Math.min(last - 1, Math.floor(f));
  const t = f - i;
  return add(scale(points[i], 1 - t), scale(points[i + 1], t));
}

function tangentAtU(points, u) {
  return normalize(subtract(pointAlong(points, Math.min(1, u + 0.03)), pointAlong(points, Math.max(0, u - 0.03))));
}

/** Per-age stem counts, varied by seed and never falling with age. */
function countsByAge(seed, maxYears) {
  const stemFactor = randomRange(seed, ['stem-factor'], 0.94, 1.08);
  const headFactor = randomRange(seed, ['head-factor'], 0.92, 1.08);
  const stems = [];
  for (let age = 0; age <= maxYears; age += 1) {
    const s = Math.round(sampleAnchors(ARCH.shootCountAnchors, ageIndex(age)) * stemFactor);
    stems.push(Math.min(ARCH.maximumPrimaryShoots, Math.max(stems.at(-1) ?? 0, s, 1)));
  }
  return { stems, headFactor };
}

/** Sprays on one stem at each age; never falls. */
function sprayCountsForStem(seed, stemId, maxYears) {
  const weight = randomRange(seed, [stemId, 'vigour'], 0.88, 1.12);
  const out = [];
  for (let age = 0; age <= maxYears; age += 1) {
    const target = Math.round(sampleAnchors(ARCH.spraysPerStemAnchors, ageIndex(age)) * weight);
    out.push(Math.min(SPRAY_SLOTS, Math.max(out.at(-1) ?? 0, target)));
  }
  return out;
}

const birthOfSlot = (counts, slot) => {
  const age = counts.findIndex((n) => n > slot);
  return age < 0 ? Infinity : age;
};

function frameFromDirection(direction) {
  const d = normalize(direction);
  let normal = subtract(UP, scale(d, dot(UP, d)));
  if (Math.hypot(normal.x, normal.y, normal.z) < 0.15) normal = vector(0, 0, 1);
  return { direction: d, normal: normalize(normal) };
}

function leafFrame(azimuth, elevation) {
  const outward = vector(Math.cos(azimuth), 0, Math.sin(azimuth));
  const direction = normalize(add(scale(outward, Math.cos(elevation)), scale(UP, Math.sin(elevation))));
  const sideways = vector(-outward.z, 0, outward.x);
  const normal = normalize(cross(sideways, direction));
  return { outward, direction, normal };
}

function makeLeaf(seed, spec) {
  const { id } = spec;
  return {
    kind: 'stem',
    roll: randomRange(seed, [id, 'roll'], -0.3, 0.3),
    dropOrder: keyedRandom(seed, id, 'drop-order'),
    dropJitter: randomRange(seed, [id, 'drop-jitter'], 0.85, 1.15),
    retained: keyedRandom(seed, id, 'retained') < LEAF.retainedShare,
    widthRatio: LEAF.widthToLength,
    bareShare: 0,
    branchLeaf: false,
    ...spec,
  };
}

/**
 * A peduncle: the short stalk (0 to 9 mm; FNA: heads usually sessile) from a
 * branch or twig to its head. It is the head's own axis, so every head sits on
 * the tip of an axis whatever its stalk length. The stalk is length 0 and not drawn, so the cup sits on the twig tip (the sampled length is ignored).
 */
function makePeduncle(seed, { id, parent, parentU, direction, lengthM, birthAgeYears, sprayId }) {
  const origin = pointAlong(parent.points, parentU);
  // FNA: heads usually sessile. No stalk is drawn or modelled, so a head's cup sits straight on its
  // twig tip and nothing floats at any band (a drawn stalk was dropped past band 0 and left a gap).
  const drawn = false;
  const stalkM = 0;
  const tip = add(origin, scale(normalize(direction), stalkM));
  return {
    id,
    shootId: parent.shootId,
    sprayId,
    kind: 'peduncle',
    drawn,
    birthAgeYears,
    parentAxisId: parent.id,
    parentU,
    points: [origin, tip],
    radii: [STEM.twigRadiusM, STEM.twigRadiusM * 0.8],
    tip,
  };
}

function makeHead(seed, { id, stemId, sprayId, peduncle, rank, birthAgeYears, facing }) {
  const z =
    (keyedRandom(seed, 'open-a', id) + keyedRandom(seed, 'open-b', id) + keyedRandom(seed, 'open-c', id) - 1.5) * 2;
  return {
    id,
    stemId,
    sprayId,
    axisId: peduncle.id,
    rank,
    birthAgeYears,
    openZ: z,
    durationDays: randomRange(seed, [id, 'duration'], ...FLOWER.openDurationDays),
    discSpeed: randomRange(seed, [id, 'disc-speed'], 0.85, 1.2),
    facing,
    spin: randomRange(seed, [id, 'spin'], 0, Math.PI * 2),
    sizeScale: randomRange(seed, [id, 'size'], ...HEAD.diameterM) / 0.0113,
    winterRetention: keyedRandom(seed, id, 'winter-retention'),
  };
}

/** One spray: a wiry arching branch, its twigs, its peduncles, its heads and its leaves. */
function makeSpray(seed, { stemId, main, slot, birthAgeYears, azimuth, t, top, headCount, plantRoot, fill = false }) {
  const id = `${stemId}:spray:${top ? 'top' : slot}`;
  const branchId = `${id}:axis:branch`;
  const axes = [];
  const leaves = [];
  const heads = [];
  const u = top ? 0.985 : lerp(STEM.branchZone[0], STEM.branchZone[1], t) + randomRange(seed, [id, 'u'], -0.04, 0.04);
  const origin = pointAlong(main.points, u);
  const az = azimuth + randomRange(seed, [id, 'azimuth'], -0.55, 0.55);
  const phi = top
    ? 18 * DEG
    : (lerp(STEM.branchAngleDeg[0], STEM.branchAngleDeg[1], t) + randomRange(seed, [id, 'phi'], -5, 5)) * DEG;
  const alpha0 = Math.PI / 2 - phi;
  const droop = (top ? 20 : STEM.branchDroopDeg) * DEG;
  const segments = top ? 3 : 5;
  const wobble = randomRange(seed, [id, 'wobble'], 0, Math.PI * 2);
  // The path of a unit-length branch; the branch is then scaled so its tip lands on the dome's outline.
  const steps = [];
  for (let k = 1; k <= segments; k += 1) {
    const s = (k - 0.5) / segments;
    const alpha = alpha0 - droop * Math.pow(s, 1.4);
    const a = az + Math.sin(s * 3 + wobble) * 0.1;
    steps.push(vector(Math.cos(alpha) * Math.cos(a), Math.sin(alpha), Math.cos(alpha) * Math.sin(a)));
  }
  const unit = steps.reduce((sum, step) => add(sum, scale(step, 1 / segments)), vector(0, 0, 0));
  // Full sprays end near the dome outline, in a spread of lengths; fill sprays are short and sit between them.
  const reachFraction = fill ? randomRange(seed, [id, 'reach'], 0.42, 0.68) : randomRange(seed, [id, 'reach'], 0.72, 1.04);
  const outsideBy = (len) => {
    const tip = add(origin, scale(unit, len));
    return Math.hypot(tip.x, tip.z) - domeRadiusAt(tip.y) * reachFraction;
  };
  let length = 0.1;
  if (!top) {
    let lo = SPRAY_LENGTH_M[0];
    let hi = SPRAY_LENGTH_M[1];
    if (outsideBy(lo) >= 0) hi = lo;
    else if (outsideBy(hi) <= 0) lo = hi;
    for (let i = 0; i < 24 && hi - lo > 1e-4; i += 1) {
      const mid = (lo + hi) / 2;
      if (outsideBy(mid) > 0) hi = mid;
      else lo = mid;
    }
    length = (lo + hi) / 2;
  }
  const points = [origin];
  let current = origin;
  for (const step of steps) {
    current = add(current, scale(step, length / segments));
    points.push(current);
  }
  const radiusBase = STEM.branchRadiusM * (top ? 1 : lerp(1.15, 0.85, t));
  const branch = {
    id: branchId,
    shootId: stemId,
    sprayId: id,
    kind: 'branch',
    drawn: true,
    birthAgeYears,
    parentAxisId: main.id,
    parentU: u,
    points,
    radii: points.map((_, k) => radiusBase * (1 - 0.6 * (k / segments))),
  };
  axes.push(branch);

  const sideOf = (p) => normalize(cross(tangentAtU(points, p), UP));
  let headIndex = 0;
  const addHead = (parent, parentU, direction, lengthM, rank, facingBias) => {
    const hid = `${id}:head:${headIndex}`;
    headIndex += 1;
    // A young plant carries fewer heads on each spray: about 70 percent from the spray's birth,
    // 20 percent a year later, the rest two years later (never past age 3 of the spray's life).
    const late = randomRange(seed, [hid, 'late'], 0, 1);
    const headBirth = Math.min(birthAgeYears + (late < 0.7 ? 0 : late < 0.9 ? 1 : 2), Math.max(birthAgeYears, 3));
    const peduncle = makePeduncle(seed, {
      id: `${hid}:axis`,
      parent,
      parentU,
      direction,
      lengthM,
      birthAgeYears: headBirth,
      sprayId: id,
    });
    axes.push(peduncle);
    const hz = randomRange(seed, [hid, 'face-az'], 0, Math.PI * 2);
    const hr = randomRange(seed, [hid, 'face-r'], 0, 0.28);
    const outward = normalize(vector(Math.cos(az), 0, Math.sin(az)));
    // Heads face up and a little outward, never down: they sit on the upper side.
    const facing = normalize(
      add(add(scale(UP, 0.86), scale(outward, facingBias)), vector(Math.cos(hz) * hr, 0, Math.sin(hz) * hr)),
    );
    heads.push(makeHead(seed, { id: hid, stemId, sprayId: id, peduncle, rank, birthAgeYears: headBirth, facing }));
  };

  // Twigs: short side shoots from the upper side of the branch, each carrying a few heads.
  const twigCount = top ? 2 : Math.round(randomRange(seed, [id, 'twigs'], STEM.twigsPerSpray[0], STEM.twigsPerSpray[1] + 0.99));
  const twigs = [];
  let used = 0;
  for (let j = 0; j < twigCount; j += 1) {
    const tid = `${id}:axis:twig:${j}`;
    const ut = top ? 0.5 + 0.4 * j : 0.34 + 0.6 * ((j + 0.5) / twigCount) + randomRange(seed, [tid, 'u'], -0.025, 0.025);
    const tb = tangentAtU(points, ut);
    const side = scale(sideOf(ut), j % 2 ? 1 : -1);
    const direction = normalize(add(add(scale(UP, 0.6), scale(side, 0.5)), scale(tb, 0.5)));
    const lengthM = randomRange(seed, [tid, 'length'], 0.022, 0.045) * (1 - 0.25 * ut);
    const base = pointAlong(points, ut);
    const twig = {
      id: tid,
      shootId: stemId,
      sprayId: id,
      kind: 'twig',
      drawn: true,
      birthAgeYears,
      parentAxisId: branchId,
      parentU: ut,
      points: [base, add(base, scale(direction, lengthM))],
      radii: [STEM.twigRadiusM, STEM.twigRadiusM * 0.7],
    };
    axes.push(twig);
    twigs.push({ twig, ut, side, tb });
  }
  const perTwig = Math.max(1, Math.floor((headCount * 0.72) / Math.max(1, twigCount)));
  for (const { twig, ut, side } of twigs) {
    const k = Math.min(perTwig, 4);
    for (let h = 0; h < k; h += 1) {
      const last = h === k - 1;
      const tu = last ? 1 : 0.25 + (0.7 * h) / Math.max(1, k - 1);
      const dir = normalize(add(add(scale(UP, 1), scale(side, randomRange(seed, [twig.id, h, 'side'], -0.5, 0.5))), scale(tangentAtU(twig.points, 1), 0.25)));
      addHead(twig, tu, dir, randomRange(seed, [twig.id, h, 'stalk'], 0.002, 0.009), clamp01(ut + 0.03 * h), 0.25);
      used += 1;
    }
  }
  // The branch tip, and the rest along the branch's upper arc.
  const remaining = Math.max(1, headCount - used);
  for (let m = 0; m < remaining; m += 1) {
    const isTip = m === remaining - 1;
    const pu = isTip ? 1 : 0.28 + 0.7 * ((m + 0.5) / remaining) + randomRange(seed, [id, m, 'pu'], -0.02, 0.02);
    const arc = randomRange(seed, [id, m, 'arc'], -STEM.sprayArcDeg, STEM.sprayArcDeg) * DEG;
    const s = sideOf(Math.min(0.97, pu));
    const dir = normalize(add(scale(UP, Math.cos(arc)), scale(s, Math.sin(arc))));
    addHead(branch, Math.min(1, pu), dir, randomRange(seed, [id, m, 'stalk'], 0.003, 0.009), clamp01(pu), 0.3);
  }

  // Leaves along the branch (small, narrow, scattered between the heads) and a couple on each twig.
  const leafCount = top ? 5 : LEAF.leavesPerSpray + Math.round(randomRange(seed, [id, 'leaves'], -2, 2) + 4 * (1 - t));
  for (let l = 0; l < leafCount; l += 1) {
    const lid = `${id}:leaf:${l}`;
    const lu = 0.06 + 0.88 * ((l + 0.5) / leafCount) ** 1.5;
    const tb = tangentAtU(points, lu);
    const side = scale(sideOf(lu), l % 2 ? 1 : -1);
    const { direction, normal } = frameFromDirection(add(add(scale(tb, 0.7), scale(side, 0.55)), scale(UP, 0.22)));
    leaves.push(
      makeLeaf(seed, {
        id: lid,
        axisId: branchId,
        parentU: lu,
        fraction: u,
        birthAgeYears,
        direction,
        normal,
        // Leaves shrink sharply along a flowering spray to small narrow bracts; only the first few near the stem are leaf-sized.
        lengthM: lerp(LEAF.sprayLeafLengthM[0], LEAF.sprayLeafLengthM[1], Math.min(1, lu * 1.7)) * (1 + 0.5 * (1 - t)) * randomRange(seed, [lid, 'size'], 0.85, 1.15),
        widthRatio: lerp(0.18, 0.1, lu),
        branchLeaf: true,
      }),
    );
  }
  for (const { twig, side } of twigs) {
    for (let l = 0; l < 1; l += 1) {
      const lid = `${twig.id}:leaf:${l}`;
      const { direction, normal } = frameFromDirection(add(add(scale(tangentAtU(twig.points, 0.5), 0.8), scale(side, 0.3 * (l ? 1 : -1))), scale(UP, 0.3)));
      leaves.push(
        makeLeaf(seed, {
          id: lid,
          axisId: twig.id,
          parentU: 0.25 + 0.4 * l,
          fraction: u,
          birthAgeYears,
          direction,
          normal,
          lengthM: randomRange(seed, [lid, 'size'], 0.011, 0.018),
          widthRatio: 0.18,
          branchLeaf: true,
        }),
      );
    }
  }
  return { id, axes, leaves, heads, branchId, birthAgeYears, t };
}

function makeStem(seed, sequence, birthAgeYears, ctx) {
  const id = `lateriflorum:stem:${String(sequence).padStart(2, '0')}`;
  const radialFraction = Math.sqrt((sequence + 0.35) / ARCH.maximumPrimaryShoots);
  const azimuth = sequence * GOLDEN_ANGLE + randomRange(seed, [id, 'azimuth'], -0.25, 0.25);
  const rootRadius = ARCH.matureCrownRadiusM * radialFraction;
  const root = vector(Math.cos(azimuth) * rootRadius, 0, Math.sin(azimuth) * rootRadius);
  // Each stem leans outward in its own direction, edge stems most; never one direction for the clump.
  const leanAzimuth = azimuth + randomRange(seed, [id, 'lean-azimuth'], -0.5, 0.5);
  const outward = vector(Math.cos(leanAzimuth), 0, Math.sin(leanAzimuth));
  const randomTilt = randomRange(seed, [id, 'random-lean'], 0, ARCH.randomLeanMaxDeg);
  const randomAzimuth = randomRange(seed, [id, 'random-lean-azimuth'], 0, Math.PI * 2);
  const randomDir = vector(Math.cos(randomAzimuth), 0, Math.sin(randomAzimuth));
  // Stems flare from the crown and arch outward, each tip on the dome: centre stems end tall and close to the
  // axis, edge stems end lower and far out, so no bare stem stands above the sprays around it.
  const edge = clamp01((radialFraction - 0.22) / 0.57);
  const tipRadius = ARCH.matureRadiusM * lerp(ARCH.stemTipReach[0], ARCH.stemTipReach[1], edge) * randomRange(seed, [id, 'tip-reach'], 0.92, 1.08);
  const height =
    DOME_HEIGHT_M *
    Math.sqrt(Math.max(0.05, 1 - (tipRadius / ARCH.matureRadiusM) ** 2)) *
    ARCH.stemTipHeightShare *
    randomRange(seed, [id, 'height'], ...STEM.heightShare);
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
    gnarliness: 0.00008,
  });
  const meanSlope = Math.max(0.05, (tipRadius - rootRadius) / height);
  const baseSlope = meanSlope * 0.4;
  const topSlope = meanSlope * 1.6;
  const tipTilt = (Math.atan(meanSlope) * 180) / Math.PI;
  const a = baseSlope * height;
  const b = ((baseSlope - topSlope) / 2) * height;
  const kr = Math.tan(randomTilt * DEG) * height;
  const last = grown.points.length - 1;
  const main = {
    id: mainId,
    shootId: id,
    shootRoot: root,
    kind: 'main',
    drawn: true,
    birthAgeYears,
    parentAxisId: null,
    parentU: null,
    tipTiltDegrees: tipTilt,
    points: grown.points.map((p, i) =>
      add(p, add(scale(outward, a * (i / last) - b * (i / last) ** 2), scale(randomDir, kr * (i / last) ** 1.5))),
    ),
    radii: grown.radii,
  };
  const axes = [main];
  const leaves = [];
  const heads = [];
  const sprays = [];
  const sprayCounts = sprayCountsForStem(seed, id, ctx.maxYears);

  // Sprays: a spray's place on the stem is fixed by its slot (low-discrepancy), so a young stem
  // carries a few sprays spread along it and an old one fills in between them.
  for (let slot = 0; slot < SPRAY_SLOTS; slot += 1) {
    const birth = Math.max(birthAgeYears, birthOfSlot(sprayCounts, slot));
    if (!Number.isFinite(birth)) continue;
    const t = Math.pow(((slot + 0.5) * 0.6180339887) % 1, 1.35); // more sprays low, where the skirt hides the soil
    const fill = slot % 3 === 2; // every third spray is a short one between the long ones
    const spray = makeSpray(seed, {
      stemId: id,
      main,
      slot,
      birthAgeYears: birth,
      azimuth: azimuth + ((((slot + 0.5) * 0.7548776662) % 1) - 0.5) * 5.6, // sprays go round nearly the full circle
      t,
      top: false,
      fill,
      headCount: Math.round(randomRange(seed, [id, slot, 'heads'], ...STEM.headsPerSpray) * (fill ? 0.6 : 1) * ctx.headFactor),
    });
    axes.push(...spray.axes);
    leaves.push(...spray.leaves);
    heads.push(...spray.heads);
    sprays.push({ id: spray.id, branchId: spray.branchId, birthAgeYears: birth, t });
  }
  // The stem's own tip: a short upright spray, from age 1.
  const topBirth = Math.max(birthAgeYears, 1);
  const top = makeSpray(seed, {
    stemId: id,
    main,
    slot: 0,
    birthAgeYears: topBirth,
    azimuth,
    t: 1,
    top: true,
    headCount: Math.round(randomRange(seed, [id, 'top-heads'], 9, 13) * ctx.headFactor),
  });
  axes.push(...top.axes);
  leaves.push(...top.leaves);
  heads.push(...top.heads);
  sprays.push({ id: top.id, branchId: top.branchId, birthAgeYears: topBirth, t: 1 });

  // Stem leaves: alternate, sessile, each kept by its rank so a young plant has fewer.
  const nodes = LEAF.nodesPerStem;
  for (let node = 0; node < nodes; node += 1) {
    const f = 0.02 + 0.93 * ((node + 0.5) / nodes) ** 1.25;
    const leafId = `${id}:leaf:${node}`;
    const bare = sampleAnchors(STEM.bareShareAnchors, ARCH.modelHorizonYears);
    leaves.push(
      makeLeaf(seed, {
        id: leafId,
        axisId: mainId,
        parentU: f,
        fraction: f,
        birthAgeYears,
        ...leafFrame(
          azimuth + node * GOLDEN_ANGLE + randomRange(seed, [leafId, 'azimuth'], -0.25, 0.25),
          lerp(0.75, 0.5, f) + randomRange(seed, [leafId, 'elevation'], -0.12, 0.12),
        ),
        lengthM: lerp(LEAF.lowerLengthM, LEAF.upperLengthM, Math.pow(f, 0.9)) * randomRange(seed, [leafId, 'size'], 0.85, 1.1),
        branchLeaf: false,
        bareShare: bare,
      }),
    );
  }
  return { id, sequence, birthAgeYears, root, axes, leaves, heads, sprays };
}

export function createLateriflorumModel({
  seed = 'lateriflorum-demo',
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
  return deepFreeze({
    schemaVersion: 1,
    kind: MODEL_KIND,
    species: CALICO_PROFILE.species,
    cultivar: CALICO_PROFILE.cultivar,
    seed: String(seed),
    maxYears,
    metresPerUnit: 1,
    counts,
    // Whole-plant shift of the bloom, +/-5 days (owner decision, proposal B).
    bloomShiftDays: randomRange(seed, ['bloom-shift'], -FLOWER.plantShiftDays, FLOWER.plantShiftDays),
    shoots,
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

function transformLateralAxis(axis, parent, lateralScale) {
  const root = pointAlong(parent.points, axis.parentU);
  const sourceRoot = axis.points[0];
  const points = axis.points.map((p) => add(root, scale(subtract(p, sourceRoot), lateralScale)));
  return { ...axis, root, points };
}

/** The head's own calendar: bud, opening, open, fading, seed (or winter, once dried). */
function localHeadState(head, phenology, plantShift, dryMode, standing = false) {
  // From the first hard frost heads dry in place: one that has already gone to seed is a dried
  // winter head, but a head still open or fading carries on through its own stages first, so
  // none jumps straight from open to dried. (Standing stems from last year are all dried.)
  if (dryMode && !standing) {
    const normal = localHeadState(head, phenology, plantShift, false);
    if (normal.visible && !(normal.stage === 'seed' && normal.fadeEndDay + 3 <= phenology.calendar.dryFull)) return normal;
  }
  if (dryMode) {
    const weathering = overwinterWeathering(phenology);
    return {
      visible: head.winterRetention > 0.45 * weathering,
      stage: 'winter',
      budProgress: 1,
      openProgress: 1,
      rayVisibility: 0,
      discHue: 1,
      visualScale: lerp(0.95, 0.85, weathering),
      weathering,
    };
  }
  const day = phenology.dayOfYear;
  const baseOpen = clampRange(
    FLOWER.openMeanDay + FLOWER.openSpreadDays * head.openZ + FLOWER.sprayStaggerDays * head.rank,
    FLOWER.openMinDay,
    FLOWER.openMaxDay,
  );
  const open = baseOpen + plantShift + phenology.shiftDays;
  const budStart = Math.min(open - 16, phenology.calendar.budStart);
  if (day < budStart) return { visible: false };
  const closes = open + head.durationDays;
  const fadeEnd = closes + FLOWER.fadingDays;
  const seedRaysGone = fadeEnd + 7;
  const budProgress = progress(day, budStart, open);
  const openProgress = progress(day, open, open + FLOWER.openingDays);
  let stage;
  let rayVisibility;
  let discHue;
  if (day < open) {
    stage = 'bud';
    rayVisibility = 0;
    discHue = 0;
  } else if (day < open + FLOWER.openingDays) {
    stage = 'opening';
    rayVisibility = openProgress;
    discHue = 0;
  } else if (day < closes) {
    stage = 'open';
    rayVisibility = 1;
    discHue = sampleAnchors(DISC_HUE_ANCHORS, (day - open) * head.discSpeed);
  } else if (day < fadeEnd) {
    stage = 'fading';
    rayVisibility = lerp(1, 0.55, smoothstep01(progress(day, closes, fadeEnd)));
    discHue = lerp(0.76, 0.92, progress(day, closes, fadeEnd));
  } else {
    stage = 'seed';
    rayVisibility = 0.55 * (1 - progress(day, fadeEnd, seedRaysGone));
    discHue = 1;
  }
  return {
    visible: true,
    stage,
    budProgress,
    openProgress,
    rayVisibility,
    discHue,
    visualScale: day < open ? lerp(0.7, 0.95, smoothstep01(budProgress)) : 1,
    weathering: phenology.dryProgress * 0.5,
    openDay: open,
    fadeEndDay: fadeEnd,
  };
}

const clampRange = (value, min, max) => Math.max(min, Math.min(max, value));

const crownScaleAt = (age) => sampleAnchors(ARCH.crownRadiusAnchorsM, ageIndex(age)) / ARCH.matureCrownRadiusM;

/** Day (in the cohort's own year, past 365 for the winter after) a leaf lets go. */
function leafDropDay(leaf, calendar, calendarFallDays, bareShare) {
  if (!leaf.branchLeaf && leaf.fraction < bareShare) {
    return calendar.lowerLeafDropStart + (leaf.fraction / Math.max(0.001, bareShare)) * 50 * leaf.dropJitter;
  }
  if (leaf.retained) return Infinity;
  return calendar.leafFallStart + leaf.dropOrder * calendarFallDays;
}

/**
 * A fallen leaf lying flat inside the clump's spread, keeping its lance shape and nearly its
 * full size. A fast decomposer would leave none.
 */
function evaluateLitterLeaf(leaf, { cohort, seed }) {
  if (LEAF.leafLitterDecomposition === 'fast') return null;
  const spreadRadius = sampleAnchors(ARCH.spreadByAgeM, ageIndex(cohort.age)) / 2;
  const radius = Math.max(0.02, spreadRadius - 0.04) * Math.sqrt(keyedRandom(seed, leaf.id, 'litter-radius'));
  const around = keyedRandom(seed, leaf.id, 'litter-around') * Math.PI * 2;
  const azimuth = keyedRandom(seed, leaf.id, 'litter-azimuth') * Math.PI * 2;
  const lengthM = leaf.lengthM * lerp(0.8, 1, cohort.ageScale) * 0.95;
  const { direction, normal } = leafFrame(azimuth, 0.03);
  return {
    id: leaf.id,
    visible: true,
    kind: 'stem',
    litter: true,
    position: vector(Math.cos(around) * radius, 0.008, Math.sin(around) * radius),
    direction,
    normal,
    roll: leaf.roll,
    fraction: 0,
    lengthM,
    widthM: (lengthM * leaf.widthRatio * LEAF_CARD_ASPECT) / 0.95,
    newness: 0,
    autumnProgress: 1,
    senescence: 1,
    wilt: 1,
    seed,
  };
}

/** A leaf on a standing stem, or null if it has fallen or not yet grown. */
function evaluateStandingLeaf(leaf, ctx) {
  const { mode, axisMap, phenology, ageScale, stemGrowth, leafExpansion, dropDay, sd, seed, bareShare } = ctx;
  const axis = axisMap.get(leaf.axisId);
  if (!axis || sd >= dropDay) return null;
  const position = pointAlong(axis.points, leaf.parentU);
  const dead = mode === 'previous-dry' || mode === 'current-dry';
  // Leaves unfold up the whole stem as it grows (a node is always at the same share of the height), the upper ones a little behind.
  const local = dead ? 1 : clamp01(0.7 + (stemGrowth - 0.5 * leaf.fraction) / 0.6);
  const expansion = dead ? 1 : smoothstep01(Math.min(leafExpansion, local));
  if (expansion <= 0.01) return null;
  const outward = normalize(vector(leaf.direction.x, 0.0001, leaf.direction.z));
  const wilt = mode === 'previous-dry' ? 1 : smoothstep01(phenology.wiltProgress);
  const hanging = normalize(add(scale(outward, 0.35), vector(0, -0.9, 0)));
  const length =
    leaf.lengthM * lerp(0.8, 1, ageScale) * lerp(0.15, 1, expansion) * (1 - 0.15 * wilt);
  const lowerDrop = !leaf.branchLeaf && leaf.fraction < bareShare;
  const day = phenology.dayOfYear;
  return {
    id: leaf.id,
    visible: true,
    kind: 'stem',
    litter: false,
    position,
    direction: normalize(add(scale(leaf.direction, 1 - wilt), scale(hanging, wilt))),
    normal: normalize(add(scale(leaf.normal, 1 - wilt), scale(outward, wilt))),
    roll: leaf.roll,
    fraction: leaf.fraction,
    lengthM: length,
    widthM: (length * leaf.widthRatio * LEAF_CARD_ASPECT) / 0.95,
    // New leaves are bronze and fade quickly to green (CBG); autumn runs bronze-brown to dead brown.
    newness: dead ? 0 : clamp01(1 - (day - (phenology.calendar.stemElongationStart + 20 * leaf.fraction + 4)) / 12),
    autumnProgress: mode === 'previous-dry' ? 1 : lowerDrop ? 0 : phenology.autumnProgress,
    // Lower leaves yellow from late August as they age, most at the base of the stem.
    senescence: lowerDrop
      ? Math.max(progress(sd, dropDay - 20, dropDay), 0.85 * progress(sd, 235, 292) * (1 - leaf.fraction / Math.max(0.05, bareShare * 1.6)))
      : 0,
    wilt,
    seed,
  };
}

/** Star radius of a head at unit scale (metres), the ray plate's height above the peduncle tip, and the clearance asked of a leaf. */
const HEAD_REACH_M = 0.0057;
const HEAD_PLATE_M = 0.004;
const LEAF_CLEARANCE_M = 0.0008;

function framedBasis(direction, preferred, roll) {
  const y = normalize(direction);
  let z = subtract(preferred, scale(y, dot(preferred, y)));
  if (dot(z, z) < 1e-5) z = vector(0, 0, 1);
  z = normalize(z);
  const x = normalize(cross(y, z));
  z = normalize(cross(x, y));
  const c = Math.cos(roll);
  const s = Math.sin(roll);
  return { x: add(scale(x, c), scale(z, -s)), y, z: add(scale(x, s), scale(z, c)) };
}

/** Points over a head's ray plate and disc, in world space: where a leaf must not cut through. */
export function headSamplePoints(head) {
  const basis = framedBasis(head.direction, UP, head.spin);
  const reach = HEAD_REACH_M * head.headScale * (head.visualScale ?? 1);
  const centre = add(head.position, scale(basis.y, HEAD_PLATE_M * head.headScale * (head.visualScale ?? 1)));
  const points = [centre];
  for (const ring of [0.35, 0.95]) {
    for (let k = 0; k < 8; k += 1) {
      const a = (k / 8) * Math.PI * 2;
      points.push(add(centre, add(scale(basis.x, Math.cos(a) * ring * reach), scale(basis.z, Math.sin(a) * ring * reach))));
    }
  }
  return points;
}

/**
 * True if the leaf card (a flat rectangle, base at its position, running along its direction)
 * cuts through, or lies within a millimetre of, the head's plate: some of the plate's points are
 * over the card and the card's plane passes between them or touches them.
 */
export function leafCutsHead(leaf, points, lengthM = leaf.lengthM, widthM = leaf.widthM) {
  const basis = framedBasis(leaf.direction, leaf.normal, leaf.roll ?? 0);
  let above = false;
  let below = false;
  for (const p of points) {
    const rel = subtract(p, leaf.position);
    const along = dot(rel, basis.y);
    const across = dot(rel, basis.x);
    if (along < -0.0004 || along > lengthM + 0.0004 || Math.abs(across) > widthM / 2 + 0.0004) continue;
    const d = dot(rel, basis.z);
    if (Math.abs(d) < LEAF_CLEARANCE_M) return true;
    if (d > 0) above = true;
    else below = true;
  }
  return above && below;
}

/** Bloom cards per flowering spray: soft strips along the upper side of the spray, behind its heads. */
export const BLOOM_CARDS_PER_SPRAY = 4;
/** Each segment carries two cards, tilted a little either way like a roof, so the band reads from the side as well as from above. */
export const BLOOM_CARD_FAN = 2;
const BLOOM_CARD_TILT = 40 * (Math.PI / 180);
const BLOOM_CARD_START = 0.24;
const BLOOM_CARD_WIDTH_M = 0.024;
const BLOOM_CARD_LIFT_M = 0.004;

/**
 * One flat strip per segment of each flowering spray, attached to the spray's own curve and sitting just
 * above it where its heads are. Its strength follows the heads of that segment: the share in bloom (opening
 * in, fading out), the mix of disc colour they show, and how much has gone to seed (brown). A segment with
 * no bloom has no card, so none at age 0 or in winter.
 */
function buildBloomCards(sprays, axisMap, heads) {
  const bySpray = new Map();
  for (const head of heads) {
    if (!bySpray.has(head.sprayId)) bySpray.set(head.sprayId, []);
    bySpray.get(head.sprayId).push(head);
  }
  const cards = [];
  for (const spray of sprays) {
    const branch = axisMap.get(spray.branchId);
    const sprayHeads = bySpray.get(spray.id);
    if (!branch || !sprayHeads) continue;
    const segmentOf = (head) =>
      Math.min(
        BLOOM_CARDS_PER_SPRAY - 1,
        Math.floor(clamp01((head.rank - BLOOM_CARD_START) / (1 - BLOOM_CARD_START)) * BLOOM_CARDS_PER_SPRAY),
      );
    for (let j = 0; j < BLOOM_CARDS_PER_SPRAY; j += 1) {
      const u0 = BLOOM_CARD_START + ((1 - BLOOM_CARD_START) * j) / BLOOM_CARDS_PER_SPRAY;
      const u1 = BLOOM_CARD_START + ((1 - BLOOM_CARD_START) * (j + 1)) / BLOOM_CARDS_PER_SPRAY;
      const inSegment = sprayHeads.filter((head) => segmentOf(head) === j);
      if (inSegment.length === 0) continue;
      let fade = 0;
      let hueSum = 0;
      let hueCount = 0;
      let brown = 0;
      let shown = 0;
      for (const head of inSegment) {
        const visible = head.stage === 'winter' ? 0 : head.rayVisibility ?? 0;
        fade += visible;
        if (visible > 0.05) {
          shown += 1;
          if (head.stage === 'fading') brown += 0.5;
          else if (head.stage === 'seed') brown += 1;
        }
        if (visible > 0.5) {
          hueSum += head.discHue ?? 0;
          hueCount += 1;
        }
      }
      fade /= inSegment.length;
      if (fade < 0.04) continue;
      const start = pointAlong(branch.points, u0);
      const end = pointAlong(branch.points, u1);
      const chord = subtract(end, start);
      const lengthM = Math.hypot(chord.x, chord.y, chord.z);
      if (lengthM < 0.012) continue;
      const { direction, normal } = frameFromDirection(chord);
      const side = normalize(cross(direction, normal));
      for (let k = 0; k < BLOOM_CARD_FAN; k += 1) {
        const tilt = (k === 0 ? 1 : -1) * BLOOM_CARD_TILT;
        cards.push({
          id: `${spray.id}:bloom:${j}:${k}`,
          sprayId: spray.id,
          position: add(start, scale(normal, BLOOM_CARD_LIFT_M)),
          direction,
          normal: normalize(add(scale(normal, Math.cos(tilt)), scale(side, Math.sin(tilt)))),
          roll: 0,
          lengthM: lengthM * 1.04,
          widthM: BLOOM_CARD_WIDTH_M,
          fade: Math.min(1, fade * 1.15),
          hue: hueCount ? hueSum / hueCount : 0,
          brown: shown ? brown / shown : 0,
        });
      }
    }
  }
  return cards;
}

/** A leaf that would cut through a head is shortened until it clears it, or left out. */
function clearLeavesOfHeads(leaves, heads) {
  const reach = HEAD_REACH_M * 1.3;
  const CELL = 0.1;
  const grid = new Map();
  const key = (i, j, k) => `${i},${j},${k}`;
  for (const head of heads) {
    const k = key(Math.floor(head.position.x / CELL), Math.floor(head.position.y / CELL), Math.floor(head.position.z / CELL));
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(head);
  }
  const pointsOf = new Map();
  const cleared = [];
  for (const leaf of leaves) {
    const r = leaf.lengthM + reach + 0.002;
    const span = Math.ceil(r / CELL);
    const ci = Math.floor(leaf.position.x / CELL);
    const cj = Math.floor(leaf.position.y / CELL);
    const ck = Math.floor(leaf.position.z / CELL);
    const near = [];
    for (let i = ci - span; i <= ci + span; i += 1) {
      for (let j = cj - span; j <= cj + span; j += 1) {
        for (let k = ck - span; k <= ck + span; k += 1) {
          for (const head of grid.get(key(i, j, k)) ?? []) {
            const dx = head.position.x - leaf.position.x;
            const dy = head.position.y - leaf.position.y;
            const dz = head.position.z - leaf.position.z;
            if (dx * dx + dy * dy + dz * dz >= r * r) continue;
            if (!pointsOf.has(head)) pointsOf.set(head, headSamplePoints(head));
            near.push(pointsOf.get(head));
          }
        }
      }
    }
    let factor = 1;
    for (const f of [1, 0.8, 0.6, 0.45, 0.3]) {
      factor = f;
      if (!near.some((points) => leafCutsHead(leaf, points, leaf.lengthM * f, leaf.widthM * f))) break;
      factor = 0;
    }
    if (factor === 0) continue;
    cleared.push(factor === 1 ? leaf : { ...leaf, lengthM: leaf.lengthM * factor, widthM: leaf.widthM * factor });
  }
  return cleared;
}

function dimensionsFor(axes, leaves, heads) {
  let heightM = 0;
  let radiusM = 0;
  const reachOf = (p) => Math.hypot(p.x, p.z);
  for (const axis of axes) {
    for (const p of axis.points) {
      heightM = Math.max(heightM, p.y);
      radiusM = Math.max(radiusM, reachOf(p));
    }
  }
  let headRadiusM = 0;
  let lowestHeadM = Infinity;
  let highestHeadM = 0;
  for (const head of heads) {
    heightM = Math.max(heightM, head.position.y + 0.006);
    const reach = reachOf(head.position) + 0.006;
    radiusM = Math.max(radiusM, reach);
    headRadiusM = Math.max(headRadiusM, reach);
    lowestHeadM = Math.min(lowestHeadM, head.position.y);
    highestHeadM = Math.max(highestHeadM, head.position.y);
  }
  return {
    heightM,
    radiusM,
    spreadM: radiusM * 2,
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
export function evaluateLateriflorumModel(
  model,
  { ageYears = 0, dayOfYear = 270, events = [], seasonProfile = 'typical', offsetDays = 0 } = {},
) {
  if (!model || model.kind !== MODEL_KIND) {
    throw new TypeError('Expected a model returned by createLateriflorumModel');
  }
  if (!Number.isInteger(ageYears) || ageYears < 0 || ageYears > model.maxYears) {
    throw new RangeError(`ageYears must be an integer between 0 and ${model.maxYears}`);
  }
  if (!Array.isArray(events)) throw new TypeError('events must be an array');
  if (events.length > 0) {
    throw new RangeError('Calico aster exposes no care events; the winter stand and spring breakdown are part of its calendar.');
  }
  const phenology = getCalicoPhenology(dayOfYear, { seasonProfile, offsetDays });
  const { calendar } = phenology;
  const day = phenology.dayOfYear;
  const mode = plantMode(phenology, ageYears);
  const cohortAge = mode === 'previous-dry' ? Math.max(0, ageYears - 1) : ageYears;
  const dryMode = mode === 'previous-dry' || mode === 'current-dry';
  const ageScale = sampleAnchors(ARCH.heightByAgeM, ageIndex(cohortAge)) / ARCH.matureHeightM;
  const spreadScale = sampleAnchors(ARCH.sprayLengthByAge, ageIndex(cohortAge));
  const crownScale = crownScaleAt(cohortAge);
  const emergence = mode === 'current' ? smoothstep01(phenology.emergenceProgress * 4) : 1;
  // A plug (age 0) comes already leafy and 6 to 8 inches tall (owner), so it never starts from bare ground.
  const plugFloor = ageYears === 0 && mode === 'current' ? 0.85 * emergence : 0;
  // Stems shoot up early (a fast first half), so the clump is bushy by July.
  const stemGrowth = dryMode ? 1 : mode === 'current' ? Math.max(smoothstep01(Math.pow(phenology.stemGrowthProgress, 0.7)), plugFloor) : 0;
  const primaryGrowth = dryMode ? 1 : Math.max(stemGrowth, 0.1 * emergence);
  const lateralGrowth = dryMode ? 1 : smoothstep01(progress(stemGrowth, 0.1, 0.7));
  const bareShare = sampleAnchors(STEM.bareShareAnchors, ageIndex(cohortAge));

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
        const branch = transformLateralAxis(lateral, parent, lateral.kind === 'peduncle' ? 1 : spreadScale * lateralGrowth);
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

  // Leaves stay on the stem until they drop. A fallen leaf lies flat on the ground inside the
  // clump and is never cleaned up: it stays through winter, and is covered by new growth over
  // the two weeks after the spring emergence (slow decomposer). A leaf still hanging on a stem
  // that has broken lands as litter too.
  const leaves = [];
  const leafExpansion = Math.max(phenology.leafProgress, phenology.emergenceProgress * 0.8);
  const fallDays = 100;
  const cohort = (age) => ({
    age,
    ageScale: sampleAnchors(ARCH.heightByAgeM, ageIndex(age)) / ARCH.matureHeightM,
    bareShare: sampleAnchors(STEM.bareShareAnchors, ageIndex(age)),
  });
  const thisYear = cohort(ageYears);
  const previousAge = ageYears - 1;
  const lastYear = previousAge >= 0 ? cohort(previousAge) : null;
  const previousLitterAllowed = previousAge >= 0 && day < calendar.emergenceStart + 14;
  for (const shoot of model.shoots) {
    for (const leaf of shoot.leaves) {
      if (mode !== 'previous-dry' && mode !== 'dormant' && shoot.birthAgeYears <= ageYears && leaf.birthAgeYears <= ageYears) {
        const dropDay = leafDropDay(leaf, calendar, fallDays, thisYear.bareShare);
        const standing = evaluateStandingLeaf(leaf, {
          mode,
          axisMap,
          phenology,
          ageScale: thisYear.ageScale,
          stemGrowth: Math.max(stemGrowth, 0.12 * emergence),
          leafExpansion,
          seed: model.seed,
          dropDay,
          sd: day,
          bareShare: thisYear.bareShare,
        });
        if (standing) leaves.push(standing);
        else if (day >= dropDay && day >= calendar.lowerLeafDropStart) {
          const fallen = evaluateLitterLeaf(leaf, { cohort: thisYear, seed: model.seed });
          if (fallen) leaves.push(fallen);
        }
      }
      if (
        previousLitterAllowed &&
        shoot.birthAgeYears <= previousAge &&
        leaf.birthAgeYears <= previousAge &&
        (day < calendar.emergenceStart ||
          keyedRandom(model.seed, leaf.id, 'litter-cover') * 14 + calendar.emergenceStart > day)
      ) {
        if (mode === 'previous-dry') {
          const standing = evaluateStandingLeaf(leaf, {
            mode,
            axisMap,
            phenology,
            ageScale: lastYear.ageScale,
            stemGrowth: 1,
            leafExpansion: 1,
            seed: model.seed,
            dropDay: leafDropDay(leaf, calendar, fallDays, lastYear.bareShare),
            sd: day + 365,
            bareShare: lastYear.bareShare,
          });
          if (standing) {
            leaves.push(standing);
            continue;
          }
        }
        const fallen = evaluateLitterLeaf(leaf, { cohort: lastYear, seed: model.seed });
        if (fallen) leaves.push(fallen);
      }
    }
  }

  const heads = [];
  const headScale = lerp(0.9, 1, ageScale);
  for (const shoot of active) {
    for (const head of shoot.heads) {
      if (head.birthAgeYears > cohortAge) continue;
      const axis = axisMap.get(head.axisId);
      if (!axis) continue;
      const state = localHeadState(head, phenology, model.bloomShiftDays, dryMode, mode === 'previous-dry');
      if (!state.visible) continue;
      heads.push({
        id: head.id,
        stemId: head.stemId,
        sprayId: head.sprayId,
        axisId: head.axisId,
        rank: head.rank,
        visible: true,
        // The head sits exactly on the tip of its own axis.
        position: axis.points.at(-1),
        direction: head.facing,
        spin: head.spin,
        headScale: headScale * head.sizeScale,
        ...state,
      });
    }
  }

  leaves.splice(0, leaves.length, ...clearLeavesOfHeads(leaves.filter((l) => !l.litter), heads), ...leaves.filter((l) => l.litter));

  const visibleStems = axes.filter((a) => a.kind === 'main').length;
  const count = (stage) => heads.filter((h) => h.stage === stage).length;
  const stats = {
    visibleShoots: visibleStems,
    visibleStems,
    visibleAxes: axes.length,
    visibleLeaves: leaves.length,
    visibleBasalLeaves: 0,
    visibleLitterLeaves: leaves.filter((l) => l.litter).length,
    visibleHeads: heads.length,
    visibleFlowers: count('open') + count('opening'),
    visibleFlowerBuds: count('bud'),
    visibleFadedHeads: count('fading'),
    visibleSeedHeads: count('seed') + count('winter'),
    bloomShiftDays: model.bloomShiftDays,
    flowersOnCurrentSeasonStems: true,
  };

  const sprays = [];
  for (const shoot of active) {
    for (const spray of shoot.sprays) {
      if (spray.birthAgeYears > cohortAge) continue;
      const axis = axisMap.get(spray.branchId);
      if (axis) sprays.push({ id: spray.id, stemId: shoot.id, branchId: spray.branchId, t: spray.t });
    }
  }

  const cards = buildBloomCards(sprays, axisMap, heads);
  stats.visibleBloomCards = cards.length;

  return {
    species: model.species,
    cultivar: model.cultivar,
    seed: model.seed,
    ageYears,
    dayOfYear: day,
    mode,
    lean: leanStats(axes),
    crown: { radiusM: ARCH.matureCrownRadiusM * crownScale, shootSites: active.length },
    dimensions: dimensionsFor(axes, leaves, heads),
    phenology,
    careHints: getCalicoCareHints(day, { seasonProfile, offsetDays }),
    provenance: {
      observedDisplay: CALICO_PROFILE.flowering.observedDisplay,
      sources: CALICO_SOURCES,
      rendererAssumptions: CALICO_RENDER_ASSUMPTIONS,
    },
    shoots: active.map((s) => ({ id: s.id, sequence: s.sequence, birthAgeYears: s.birthAgeYears })),
    sprays,
    axes,
    leaves,
    cards,
    heads,
    stats,
    appliedEvents: [],
  };
}
