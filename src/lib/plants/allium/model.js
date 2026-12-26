import { keyedInteger, keyedRandom, keyedRange as range } from '../../keyed-random.js';
import { add, clamp01, deepFreeze, lerp, normalize, progress, scale, smoothstep01, vector } from '../../model-math.js';
import { CERNUUM_PROFILE, CERNUUM_RENDER_ASSUMPTIONS, CERNUUM_SOURCES } from './cernuum.js';
import { getCernuumCareHints, getCernuumPhenology } from './phenology.js';

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const UP = vector(0, 1, 0);
const DEG = Math.PI / 180;
const MODEL_KIND = 'allium-cernuum-growth-model';
const ARCH = CERNUUM_PROFILE.architecture;
const SCAPE = CERNUUM_PROFILE.scape;
const LEAF = CERNUUM_PROFILE.leaf;
const HEAD = CERNUUM_PROFILE.head;

/** Days a flower takes from first to last bell opening in one umbel. */
const OPENING_DAYS = 6;
/** Days before opening that the papery spathe splits and the bells show as buds. */
const BUD_SHOW_DAYS = 9;
const FADED_DAYS = 12;
const TURN_DAYS = 10;

const ageIndex = (age) => Math.min(age, ARCH.holdAgeYears);
const at = (table, age) => table[ageIndex(age)];
const ease = (day, start, end) => smoothstep01(progress(day, start, end));
const flat = (azimuth) => vector(Math.cos(azimuth), 0, Math.sin(azimuth));

/** Where the flower stalk starts (the umbel centre), in the bell's frame: +Y the bell axis, +Z the side it arches toward. */
export const PEDICEL_ARC = (() => {
  const length = HEAD.pedicelM;
  const bend = HEAD.pedicelBendRadians;
  // Two chords, turning more the nearer the bell.
  const first = { angle: bend * 0.82, length: length * 0.56 };
  const second = { angle: bend * 0.28, length: length * 0.44 };
  const middle = { y: length - second.length * Math.cos(second.angle), z: second.length * Math.sin(second.angle) };
  const start = { y: middle.y - first.length * Math.cos(first.angle), z: middle.z + first.length * Math.sin(first.angle) };
  return Object.freeze({ start: Object.freeze(start), middle: Object.freeze(middle), end: Object.freeze({ y: length, z: 0 }) });
})();

/** Share of the crook's turn done by a share u of its length: gradual at first, sharpest just before the head. */
const BEND_STEPS = 48;
const BEND_TABLE = (() => {
  const table = [0];
  for (let i = 0; i < BEND_STEPS; i += 1) {
    const u = (i + 0.5) / BEND_STEPS;
    table.push(table[i] + u ** 2 * (1 - 0.65 * u ** 4));
  }
  return table.map((v) => v / table[BEND_STEPS]);
})();
const bendShare = (u) => {
  const x = clamp01(u) * BEND_STEPS;
  const i = Math.min(BEND_STEPS - 1, Math.floor(x));
  return lerp(BEND_TABLE[i], BEND_TABLE[i + 1], x - i);
};
const bendAt = (share) => {
  const i = BEND_TABLE.findIndex((v) => v >= share);
  if (i <= 0) return share <= 0 ? 0 : 1;
  return (i - 1 + (share - BEND_TABLE[i - 1]) / (BEND_TABLE[i] - BEND_TABLE[i - 1])) / BEND_STEPS;
};

/** Unit-length blade path: points (out, up) along a blade that starts `base` radians from vertical. */
function bladePath(base, steps = 8) {
  const out = [{ x: 0, y: 0 }];
  let x = 0;
  let y = 0;
  for (let i = 0; i < steps; i += 1) {
    const angle = base + LEAF.archRadians * ((i + 0.5) / steps) ** LEAF.archPower;
    x += Math.sin(angle) / steps;
    y += Math.cos(angle) / steps;
    out.push({ x, y });
  }
  return out;
}

/** Scape counts for every age, varied by seed and never falling with age. */
function countsByAge(seed, maxYears) {
  const u = keyedRandom(seed, 'scape-count', 'a') + keyedRandom(seed, 'scape-count', 'b') - 1;
  const counts = [];
  for (let age = 0; age <= maxYears; age += 1) {
    const n = Math.round(at(ARCH.scapesByAge, age) + u * at(ARCH.scapeSpreadByAge, age));
    counts.push(Math.max(counts.at(-1) ?? 0, n));
  }
  return counts;
}

function makeScape(seed, sequence, total, birthAgeYears) {
  const id = `allium:scape:${String(sequence).padStart(2, '0')}`;
  const low = sequence % 9 === 4;
  // One stalk in a full clump reaches far out, nearly sideways, before hooking.
  const reaching = sequence === 7;
  const azimuth = sequence * GOLDEN_ANGLE + range(seed, [id, 'azimuth'], -0.35, 0.35);
  const radial = Math.sqrt((sequence + 0.5) / (total + 0.5));
  const flowers = keyedInteger(seed, [id, 'flowers'], ...HEAD.flowersPerUmbel);
  const florets = [];
  for (let k = 0; k < flowers; k += 1) {
    const fid = `${id}:flower:${k}`;
    // Stalks leave the centre from a little below level to well above it, then arch over.
    const rise = -0.56 + 1.38 * ((k + 0.5) / flowers) + range(seed, [fid, 'y'], -0.08, 0.08);
    const az = k * GOLDEN_ANGLE + range(seed, [fid, 'az'], -0.3, 0.3);
    florets.push({
      id: fid,
      elevation: Math.asin(Math.max(-0.62, Math.min(0.86, rise))),
      azimuth: az,
      offset: keyedRandom(seed, fid, 'open') * OPENING_DAYS,
      size: range(seed, [fid, 'size'], 0.88, 1.12),
      upElevation: range(seed, [fid, 'up'], -0.12, 0.38),
    });
  }
  // The first stalk is the tallest, so the clump's height is the profile's.
  const heightShare = sequence === 0 ? 1 : reaching ? range(seed, [id, 'height'], 0.64, 0.74) : low ? range(seed, [id, 'height'], 0.46, 0.62) : range(seed, [id, 'height'], 0.66, 0.97);
  // Several of the tall stalks straighten as their heads open; the rest stay hooked.
  const loose = !reaching && (sequence === 0 || (heightShare > 0.78 && keyedRandom(seed, id, 'loose') < 0.55));
  const snaking = keyedRandom(seed, id, 's-roll') < 0.35;
  return {
    id,
    sequence,
    birthAgeYears,
    reaching,
    loose,
    azimuth,
    radial,
    tilt: Math.max(0, lerp(SCAPE.tiltDegrees[0], SCAPE.tiltDegrees[1], radial) + range(seed, [id, 'tilt'], -3, 3)) * DEG,
    heightShare,
    hookAzimuth: azimuth + (keyedRandom(seed, id, 'hook-side') < 0.5 ? -1 : 1) * (reaching ? range(seed, [id, 'hook-azimuth'], 0, 0.4) : range(seed, [id, 'hook-azimuth'], 1.4, 3.1)),
    // The wide, gradual curve on the way up, and then the crook itself.
    lean: reaching ? range(seed, [id, 'lean-up'], 0.95, 1.15) : range(seed, [id, 'lean-up'], 0.14, 0.42),
    turn: reaching ? range(seed, [id, 'turn'], 2.5, 2.9) : range(seed, [id, 'turn'], ...(loose ? SCAPE.looseRadians : SCAPE.hookedRadians)),
    youngTurn: range(seed, [id, 'young-turn'], ...SCAPE.youngRadians),
    bendM: range(seed, [id, 'bend'], ...SCAPE.bendM),
    sBend: snaking ? (keyedRandom(seed, id, 's-side') < 0.5 ? -1 : 1) * range(seed, [id, 's'], 0.008, 0.014) : range(seed, [id, 's'], -0.003, 0.003),
    winterLean: keyedRandom(seed, id, 'lean-roll') < 0.25 ? range(seed, [id, 'lean'], 0.12, 0.3) : range(seed, [id, 'lean'], 0, 0.05),
    bloomU: keyedRandom(seed, id, 'bloom'),
    durationU: keyedRandom(seed, id, 'duration'),
    cutU: keyedRandom(seed, id, 'cut'),
    florets,
  };
}

function makeSlot(seed, i) {
  const id = `allium:leaf:${String(i).padStart(3, '0')}`;
  return {
    id,
    i,
    azimuthJitter: range(seed, [id, 'azimuth'], -1.5, 1.5),
    angleU: keyedRandom(seed, id, 'angle'),
    sizeFactor: range(seed, [id, 'size'], 0.72, 1.22),
    fate: keyedRandom(seed, id, 'fate'),
    growU: keyedRandom(seed, id, 'grow'),
    dieU: keyedRandom(seed, id, 'die'),
    removeU: keyedRandom(seed, id, 'remove'),
    litterU: keyedRandom(seed, id, 'litter'),
    roll: range(seed, [id, 'roll'], -0.5, 0.5),
    offsetAzimuth: range(seed, [id, 'offset'], 0, Math.PI * 2),
  };
}

/** Build the finite all-ages clump once. */
export function createCernuumModel({ seed = 'cernuum-demo', maxYears = ARCH.modelHorizonYears } = {}) {
  if (!['string', 'number'].includes(typeof seed)) throw new TypeError('seed must be a string or number');
  if (!Number.isInteger(maxYears) || maxYears < 1 || maxYears > 50) {
    throw new RangeError('maxYears must be an integer from 1 to 50');
  }
  const counts = countsByAge(seed, maxYears);
  const total = counts.at(-1);
  const scapes = [];
  for (let i = 0; i < total; i += 1) scapes.push(makeScape(seed, i, total, counts.findIndex((n) => n > i)));
  const slots = [];
  const leafTotal = Math.max(...LEAF.countByAge);
  for (let i = 0; i < leafTotal; i += 1) slots.push(makeSlot(seed, i));
  const bulbs = Array.from({ length: Math.ceil(leafTotal / 5) }, (_, b) => ({
    azimuth: b * GOLDEN_ANGLE + range(seed, ['bulb', b], -0.3, 0.3),
  }));
  return deepFreeze({
    schemaVersion: 1,
    kind: MODEL_KIND,
    species: CERNUUM_PROFILE.species,
    cultivar: CERNUUM_PROFILE.cultivar,
    seed: String(seed),
    maxYears,
    metresPerUnit: 1,
    counts,
    scapes,
    slots,
    bulbs,
  });
}

/** When one umbel opens and closes, given how many umbels the clump has that year. */
function bloomFor(scape, count, age, cal) {
  if (age <= 1) {
    const open = cal.bulkOpenStart + 9 + 4 * scape.bloomU;
    return { open, close: open + 30 + 4 * scape.durationU };
  }
  // One umbel is early and one late in a clump of a few or more; the rest share the main window.
  if (count >= 6 && scape.sequence === 2) {
    const open = age >= 4 ? cal.firstOpen : cal.firstOpen + 10;
    return { open, close: open + (age >= 4 ? 52 : 44) };
  }
  if (count >= 11 && scape.sequence === 5) {
    const open = lerp(cal.lateOpenStart, cal.lateOpenEnd, scape.bloomU);
    return { open, close: cal.floweringEnd - 3 };
  }
  const open = lerp(age === 2 ? cal.bulkOpenStart : cal.bulkOpenStart + 1, cal.bulkOpenEnd, scape.bloomU);
  return { open, close: open + 31 + 8 * scape.durationU };
}

/**
 * The stalk from the crown to the umbel: one smooth curve that leans into a
 * wide bend on the way up and turns down more sharply just below the head. Its
 * highest point is the clump's height at any `openness` (0 a tightly hooked
 * bud, 1 the stalk's own mature shape).
 */
function scapePoints(scape, age, growth, lean, openness) {
  const loose = scape.loose ? openness : 0;
  // Bells of an upright head stand a little above the stalk's tip.
  const top = at(ARCH.heightByAgeM, age) * scape.heightShare * growth - 0.006 * loose;
  const target = Math.max(0.006, top - SCAPE.radiusM);
  const crown = at(ARCH.crownRadiusByAgeM, age) * scape.radial;
  const root = vector(Math.cos(scape.azimuth) * crown, 0, Math.sin(scape.azimuth) * crown);
  const out = flat(scape.azimuth);
  const h = flat(scape.hookAzimuth);
  const side = vector(-h.z, 0, h.x);
  const turn = lerp(scape.youngTurn, scape.turn, openness);
  const bendM = lerp(SCAPE.youngBendM, scape.bendM, openness);
  const sweep = scape.lean * lerp(0.75, 1, openness) * Math.min(1, 0.25 + 0.2 * age);
  const exponent = scape.reaching ? 2.6 : 1.7;
  const tilt = Math.tan(scape.tilt);
  const fine = 160;
  const trace = (length) => {
    const bend = Math.min(bendM, length * 0.62);
    const path = [{ s: 0, p: root }];
    let p = root;
    let high = 0;
    for (let i = 0; i < fine; i += 1) {
      const s = ((i + 0.5) / fine) * length;
      const theta = sweep * (s / length) ** exponent + (turn - sweep) * bendShare((s - (length - bend)) / bend);
      const d = normalize(add(add(scale(UP, Math.cos(theta)), scale(h, Math.sin(theta))), scale(out, tilt * Math.max(0, Math.cos(theta)))));
      p = add(p, scale(d, length / fine));
      high = Math.max(high, p.y);
      path.push({ s: ((i + 1) / fine) * length, p });
    }
    return { path, bend, high };
  };
  let length = target;
  let traced = trace(length);
  for (let i = 0; i < 3; i += 1) {
    length = Math.max(0.006, length + (target - traced.high));
    traced = trace(length);
  }
  const { path, bend } = traced;
  const along = (s) => {
    const x = clamp01(s / length) * fine;
    const i = Math.min(fine - 1, Math.floor(x));
    const p = add(scale(path[i].p, 1 - (x - i)), scale(path[i + 1].p, x - i));
    // A gentle S in the stalks that snake. It fades in above the ground, so
    // every stalk leaves the crown straight.
    const t = s / length;
    const r = clamp01(t / 0.55);
    return add(p, scale(side, scape.sBend * Math.sin(Math.PI * 2 * t) * r * r * (3 - 2 * r) * growth));
  };
  const points = [];
  const n = SCAPE.shaftSections;
  for (let i = 0; i <= n; i += 1) points.push(along(((length - bend) * i) / n));
  const m = SCAPE.hookSections;
  for (let i = 1; i <= m; i += 1) points.push(along(length - bend + bend * (0.25 * (i / m) + 0.75 * bendAt(i / m))));
  let bent = points;
  if (lean > 0) {
    // The whole dry stalk tips over about its base, in its own direction.
    const c = Math.cos(lean);
    const sn = Math.sin(lean);
    bent = points.map((q) => {
      const rx = q.x - root.x;
      const rz = q.z - root.z;
      const forward = rx * out.x + rz * out.z;
      const next = forward * c + q.y * sn;
      return vector(q.x + out.x * (next - forward), -forward * sn + q.y * c, q.z + out.z * (next - forward));
    });
  }
  // The normal of the plane the crook turns in, for the renderer's facets.
  return { points: bent, root, planeNormal: vector(-h.z, 0, h.x) };
}

/** One flower's look on a day: stage, how open (tips), whether stamens show, and how far it has turned up. */
function floretState(floret, bloom, day, cal, dead) {
  if (dead) return { stage: 'empty', ray: 0.25, stamens: false, turn: 1, maturity: 1 };
  const open = bloom.open + floret.offset;
  if (day < open) return { stage: 'bud', ray: 0, stamens: false, turn: 0, maturity: 0 };
  const close = bloom.close + floret.offset * 0.5;
  if (day < close) {
    const ray = ease(day, open, open + 1.5);
    return { stage: 'open', ray: Math.max(0.35, ray), stamens: true, turn: 0, maturity: 0 };
  }
  if (day < close + FADED_DAYS) {
    const f = progress(day, close, close + FADED_DAYS);
    return { stage: 'faded', ray: lerp(0.95, 0.65, f), stamens: false, turn: 0.3 * f, maturity: f };
  }
  const turn = lerp(0.3, 1, ease(day, close + FADED_DAYS, close + FADED_DAYS + TURN_DAYS));
  const dryAt = Math.max(cal.dryCapsuleStart + floret.offset * 3, close + FADED_DAYS + 18);
  if (day < dryAt) return { stage: 'capsule', ray: 0.45, stamens: false, turn, maturity: progress(day, dryAt - 12, dryAt) };
  if (day < cal.winterPaleStart) return { stage: 'dry', ray: 0.25, stamens: false, turn, maturity: 1 };
  return { stage: 'empty', ray: 0.25, stamens: false, turn, maturity: 1 };
}

/** The umbel, its flowers and its papery bracts at the end of one stalk. */
function umbel(scape, axis, bloom, day, cal, dead, growth, out) {
  const tip = axis.points.at(-1);
  const centre = vector(tip.x, tip.y, tip.z);
  const heading = normalize(add(tip, scale(axis.points.at(-2), -1)));
  const stage = dead
    ? 'seed'
    : day < bloom.open - BUD_SHOW_DAYS
      ? 'spathe'
      : day < bloom.open
        ? 'bud'
        : day < bloom.open + OPENING_DAYS
          ? 'opening'
          : day < bloom.close
            ? 'open'
            : day < bloom.close + FADED_DAYS
              ? 'faded'
              : 'seed';
  const head = {
    id: `${scape.id}:head`,
    axisId: axis.id,
    stalkId: scape.id,
    visible: true,
    position: centre,
    direction: heading,
    stage,
    openDay: bloom.open,
    closeDay: bloom.close,
    flowers: scape.florets.length,
    openFlowers: 0,
    budFlowers: 0,
    capsules: 0,
  };
  if (stage === 'spathe') {
    // A closed pointed teardrop, about 1 in long, made of three bract blades.
    const size = lerp(0.45, 1, ease(day, bloom.open - 30, bloom.open - BUD_SHOW_DAYS)) * Math.min(1, 0.4 + growth);
    for (let k = 0; k < 3; k += 1) {
      // Three blades around the stalk's own heading, pointing on the way it goes.
      const reference = normalize(add(flat(scape.hookAzimuth + Math.PI / 2), scale(heading, -(heading.x * flat(scape.hookAzimuth + Math.PI / 2).x + heading.z * flat(scape.hookAzimuth + Math.PI / 2).z))));
      const other = vector(
        heading.y * reference.z - heading.z * reference.y,
        heading.z * reference.x - heading.x * reference.z,
        heading.x * reference.y - heading.y * reference.x,
      );
      const around = (k * Math.PI * 2) / 3;
      const h = add(scale(reference, Math.cos(around)), scale(other, Math.sin(around)));
      const a = 0.5;
      out.bracts.push({
        id: `${scape.id}:spathe:${k}`,
        kind: 'spathe',
        position: centre,
        direction: add(scale(heading, Math.cos(a)), scale(h, Math.sin(a))),
        normal: add(scale(h, -Math.cos(a)), scale(heading, Math.sin(a))),
        roll: 0,
        lengthM: 0.025 * size,
        widthM: 0.0095 * size,
        depthM: 0.025 * size,
        tone: 'spathe',
      });
    }
  } else {
    const budGrow = lerp(0.55, 0.82, ease(day, bloom.open - BUD_SHOW_DAYS, bloom.open));
    for (const floret of scape.florets) {
      const state = floretState(floret, bloom, day, cal, dead);
      // Buds hang close together and spread as they open; in fruit the stalks turn up.
      const out_ = flat(floret.azimuth);
      const flowering = stage === 'bud' ? -0.55 + 0.3 * floret.elevation : floret.elevation;
      const elevation = lerp(flowering, floret.upElevation, state.turn);
      const leaving = add(scale(out_, Math.cos(elevation)), scale(UP, Math.sin(elevation)));
      // The side the stalk arches toward: down while in flower, swinging round to up.
      const below = normalize(add(scale(UP, -1), scale(leaving, leaving.y)));
      const sideways = vector(-out_.z, 0, out_.x);
      const swing = Math.PI * state.turn;
      const toward = add(scale(below, Math.cos(swing)), scale(sideways, Math.sin(swing)));
      const bend = HEAD.pedicelBendRadians;
      const direction = add(scale(leaving, Math.cos(bend)), scale(toward, Math.sin(bend)));
      const normal = add(scale(leaving, -Math.sin(bend)), scale(toward, Math.cos(bend)));
      const swollen = state.stage === 'capsule' || state.stage === 'dry' || state.stage === 'empty';
      const size = floret.size * (state.stage === 'bud' ? (day >= bloom.open ? 0.82 : budGrow) : swollen ? 1.12 : 1);
      if (state.stage === 'open') head.openFlowers += 1;
      else if (state.stage === 'bud') head.budFlowers += 1;
      else if (state.stage === 'capsule' || state.stage === 'dry' || state.stage === 'empty') head.capsules += 1;
      // Where the tepal tips end up, from the umbel centre the stalk starts at.
      const reach = add(
        scale(direction, (HEAD.pedicelM + HEAD.bellM - PEDICEL_ARC.start.y) * size),
        scale(normal, -PEDICEL_ARC.start.z * size),
      );
      out.florets.push({ id: floret.id, headId: head.id, position: centre, direction, normal, tip: add(centre, reach), size, ...state });
    }
    // What is left of the spathe: two small papery bracts above the flowers.
    if (!dead && day < bloom.close) {
      for (let k = 0; k < 2; k += 1) {
        const h = flat(scape.hookAzimuth + 1.6 + k * Math.PI);
        out.bracts.push({
          id: `${scape.id}:bract:${k}`,
          kind: 'bract',
          position: centre,
          direction: normalize(add(h, scale(UP, -0.1))),
          normal: scale(UP, -1),
          roll: 0,
          lengthM: 0.012,
          widthM: 0.005,
          depthM: 0.005,
          tone: 'papery',
        });
      }
    }
  }
  out.heads.push(head);
}

/** Crown position of a leaf's bulb at an age. */
function leafRoot(model, slot, age) {
  const bulbCount = Math.max(1, Math.round(at(LEAF.countByAge, age) / 5.5));
  const b = slot.i % bulbCount;
  const radius = at(ARCH.crownRadiusByAgeM, age) * Math.sqrt((b + 0.5) / bulbCount);
  const bulbAz = model.bulbs[b].azimuth;
  return {
    x: Math.cos(bulbAz) * radius + Math.cos(slot.offsetAzimuth) * 0.0025,
    z: Math.sin(bulbAz) * radius + Math.sin(slot.offsetAzimuth) * 0.0025,
    azimuth: bulbAz + slot.azimuthJitter,
  };
}

/** A standing blade: how it is oriented and sized for a cohort age. */
function blade(model, slot, age, { growth = 1, lax = 0, suffix, tone }) {
  const root = leafRoot(model, slot, age);
  const [lo, hi] = LEAF.baseAngleByAge[ageIndex(age)];
  const angle = lerp(lerp(lo, hi, slot.angleU), 0.75 + 0.5 * slot.angleU, lax);
  const path = bladePath(angle);
  const top = Math.max(...path.map((p) => p.y));
  const reach = at(LEAF.reachShareByAge, age) * at(ARCH.heightByAgeM, age);
  let lengthM = at(LEAF.lengthByAgeM, age) * slot.sizeFactor;
  lengthM = Math.min(lengthM, (reach * (0.82 + 0.18 * slot.angleU)) / Math.max(0.2, top));
  // Nor does it stick out past the clump's width.
  const sideways = Math.max(...path.map((p) => Math.abs(p.x)));
  const room = at(ARCH.clumpWidthByAgeM, age) / 2 - Math.hypot(root.x, root.z);
  lengthM = Math.min(lengthM, (Math.max(0.006, room) * (0.85 + 0.25 * slot.angleU)) / Math.max(0.15, sideways));
  lengthM *= growth * lerp(1, 0.75, lax);
  const out = flat(root.azimuth);
  const direction = add(scale(UP, Math.cos(angle)), scale(out, Math.sin(angle)));
  const normal = add(scale(out, Math.cos(angle)), scale(UP, -Math.sin(angle)));
  const widthM = at(LEAF.widthByAgeM, age) * (0.85 + 0.3 * slot.dieU) * (0.45 + 0.55 * growth);
  return {
    id: `${slot.id}:${suffix}`,
    visible: true,
    kind: 'basal',
    litter: false,
    position: vector(root.x, 0.001, root.z),
    direction,
    normal,
    roll: slot.roll,
    lengthM,
    widthM,
    depthM: lengthM,
    tone,
    reachM: Math.max(...path.map((p) => p.x)) * lengthM,
    topM: top * lengthM,
  };
}

/** A fallen blade lying flat on the soil. */
function litter(model, slot, age, suffix, ageing) {
  const root = leafRoot(model, slot, age);
  // Fallen blades lie every which way, not as a star.
  const out = flat(root.azimuth + (slot.litterU - 0.5) * 2.6);
  const lengthM = at(LEAF.lengthByAgeM, age) * slot.sizeFactor * 0.85;
  const inward = at(ARCH.crownRadiusByAgeM, age) * 0.4;
  return {
    id: `${slot.id}:${suffix}`,
    visible: true,
    kind: 'basal',
    litter: true,
    position: vector(root.x + out.x * inward, 0.002 + 0.0025 * slot.litterU, root.z + out.z * inward),
    direction: normalize(add(out, scale(UP, 0.012))),
    normal: scale(UP, -1),
    roll: slot.roll * 0.2,
    lengthM: lengthM * 0.7,
    widthM: at(LEAF.widthByAgeM, age) * 0.9,
    // The bend is squashed flat.
    depthM: lengthM * 0.01,
    tone: { newness: 0, yellow: 0, litter: 1, winter: 0, ageing },
    reachM: lengthM * 0.6,
    topM: 0.005,
  };
}

/** Basal leaves of this year's cohort, and what is left of last year's. */
function leavesFor(model, age, day, cal) {
  const out = [];
  const plug = age === 0;
  for (const slot of model.slots) {
    if (slot.i < at(LEAF.countByAge, age)) {
      const persist = slot.fate >= 1 - LEAF.persistShare;
      const summer = slot.fate < LEAF.summerShare;
      const growStart = lerp(cal.leafEmergenceStart, cal.leafEmergenceEnd - 35, slot.growU);
      const dieDay = summer
        ? lerp(cal.summerYellowStart, cal.summerYellowEnd, slot.dieU)
        : lerp(cal.autumnFallStart, cal.autumnFallEnd, slot.dieU);
      if (!persist && day >= dieDay) {
        out.push(litter(model, slot, age, 'cur', progress(day, dieDay, dieDay + 60)));
      } else if (day >= growStart || plug) {
        const grown = ease(day, growStart, growStart + 45);
        const growth = lerp(plug ? 0.72 : 0.15, 1, grown);
        const winter = persist ? ease(day, cal.autumnFallStart, cal.autumnFallEnd) : 0;
        const before = plug && day < growStart ? 1 : 0;
        const yellow = persist ? 0 : ease(day, dieDay - 25, dieDay);
        out.push(
          blade(model, slot, age, {
            suffix: 'cur',
            growth,
            lax: Math.max(winter * 0.7, yellow * 0.5),
            tone: { newness: 1 - ease(day, growStart + 15, growStart + 75), yellow, litter: 0, winter: Math.max(winter, before * 0.5), ageing: 0 },
          }),
        );
      }
    }
    if (age >= 1 && slot.i < at(LEAF.countByAge, age - 1)) {
      const persist = slot.fate >= 1 - LEAF.persistShare;
      const gone = lerp(cal.oldLeafRemovalStart, cal.oldLeafRemovalEnd, slot.removeU);
      if (day < gone) {
        out.push(
          persist
            ? blade(model, slot, age - 1, { suffix: 'old', lax: 0.7, growth: 1, tone: { newness: 0, yellow: 0, litter: 0, winter: 1, ageing: 0 } })
            : litter(model, slot, age - 1, 'old', 1),
        );
      }
    }
  }
  return out;
}

function dimensionsFor(axes, leaves, heads, florets) {
  let heightM = 0;
  let radiusM = 0;
  let headRadiusM = 0;
  let lowest = Infinity;
  for (const axis of axes) {
    for (const p of axis.points) {
      heightM = Math.max(heightM, p.y + SCAPE.radiusM);
      radiusM = Math.max(radiusM, Math.hypot(p.x, p.z));
    }
  }
  for (const f of florets) {
    heightM = Math.max(heightM, f.tip.y);
    radiusM = Math.max(radiusM, Math.hypot(f.tip.x, f.tip.z));
  }
  let leafRadiusM = 0;
  for (const leaf of leaves) {
    if (leaf.litter) continue;
    heightM = Math.max(heightM, leaf.topM);
    leafRadiusM = Math.max(leafRadiusM, Math.hypot(leaf.position.x, leaf.position.z) + leaf.reachM);
  }
  for (const head of heads) {
    headRadiusM = Math.max(headRadiusM, Math.hypot(head.position.x, head.position.z));
    lowest = Math.min(lowest, head.position.y);
  }
  radiusM = Math.max(radiusM, leafRadiusM);
  return {
    heightM,
    radiusM,
    spreadM: radiusM * 2,
    baseSpreadM: leafRadiusM * 2,
    headWidthM: headRadiusM * 2,
    lowestHeadFraction: heads.length ? lowest / heightM : null,
  };
}

/** Evaluate the immutable clump at one age and calendar day. */
export function evaluateCernuumModel(
  model,
  { ageYears = 0, dayOfYear = 213, events = [], seasonProfile = 'typical', offsetDays = 0 } = {},
) {
  if (!model || model.kind !== MODEL_KIND) throw new TypeError('Expected a model returned by createCernuumModel');
  if (!Number.isInteger(ageYears) || ageYears < 0 || ageYears > model.maxYears) {
    throw new RangeError(`ageYears must be an integer between 0 and ${model.maxYears}`);
  }
  if (!Array.isArray(events)) throw new TypeError('events must be an array');
  if (events.length > 0) throw new RangeError('Nodding onion exposes no care events; cutting back is part of its calendar.');
  const phenology = getCernuumPhenology(dayOfYear, { seasonProfile, offsetDays });
  const cal = phenology.calendar;
  const day = phenology.dayOfYear;

  const axes = [];
  const out = { heads: [], florets: [], bracts: [] };
  const addScape = (scape, age, bloom, growth, lean, dead) => {
    const openness = dead ? 1 : ease(day, bloom.open - 6, bloom.open + 14);
    const { points, root, planeNormal } = scapePoints(scape, age, growth, lean, openness);
    const axis = {
      id: `${scape.id}:axis${dead ? ':dry' : ''}`,
      stalkId: scape.id,
      kind: 'main',
      cohort: dead ? 'dry' : 'current',
      visible: true,
      standing: true,
      root,
      points,
      planeNormal,
      radiusM: SCAPE.radiusM,
      dry: dead ? 1 : ease(day, Math.max(cal.dryCapsuleStart - 15, bloom.close + 20), Math.max(cal.dryCapsuleStart, bloom.close + 20) + 30),
      weathering: dead ? 1 : ease(day, cal.winterPaleStart, 365),
    };
    axes.push(axis);
    umbel(scape, axis, bloom, day, cal, dead, growth, out);
  };

  const count = model.counts[ageYears];
  for (const scape of model.scapes) {
    if (scape.sequence >= count) continue;
    const bloom = bloomFor(scape, count, ageYears, cal);
    const growth = ease(day, bloom.open - 40, bloom.open - 8);
    if (growth < 0.06) continue;
    addScape(scape, ageYears, bloom, growth, scape.winterLean * ease(day, cal.winterPaleStart, 365), false);
  }
  // Last year's dry stalks and seed heads stand until they are cut back in March.
  if (ageYears >= 1) {
    const before = model.counts[ageYears - 1];
    for (const scape of model.scapes) {
      if (scape.sequence >= before) continue;
      if (day >= lerp(cal.stalkCutStart, cal.stalkCutEnd, scape.cutU)) continue;
      addScape(scape, ageYears - 1, bloomFor(scape, before, ageYears - 1, cal), 1, scape.winterLean, true);
    }
  }

  const leaves = leavesFor(model, ageYears, day, cal);
  const { heads, florets, bracts } = out;
  const countHeads = (test) => heads.filter(test).length;
  const sum = (key) => heads.reduce((total, head) => total + head[key], 0);
  const stats = {
    visibleStems: axes.length,
    visibleShoots: axes.length,
    visibleAxes: axes.length,
    visibleLeaves: leaves.length,
    visibleLitterLeaves: leaves.filter((l) => l.litter).length,
    visibleHeads: heads.length,
    // Individual bells.
    visibleFlowers: sum('openFlowers'),
    visibleFlowerBuds: sum('budFlowers'),
    visibleCapsules: sum('capsules'),
    // Umbels by stage.
    visibleOpenHeads: countHeads((h) => h.openFlowers > 0),
    visibleBudHeads: countHeads((h) => h.stage === 'spathe' || h.stage === 'bud'),
    visibleBuds: countHeads((h) => h.stage === 'spathe' || h.stage === 'bud'),
    visibleFadedHeads: countHeads((h) => h.stage === 'faded'),
    visibleSeedHeads: countHeads((h) => h.stage === 'seed'),
    flowersOnCurrentSeasonStems: true,
  };

  return {
    species: model.species,
    cultivar: model.cultivar,
    seed: model.seed,
    ageYears,
    dayOfYear: day,
    mode: axes.length > 0 ? 'scapes' : 'tuft',
    crown: { radiusM: at(ARCH.clumpWidthByAgeM, ageYears) / 2, shootSites: Math.max(1, Math.round(at(LEAF.countByAge, ageYears) / 5.5)) },
    dimensions: dimensionsFor(axes, leaves, heads, florets),
    phenology,
    careHints: getCernuumCareHints(day, { seasonProfile, offsetDays }),
    provenance: {
      observedDisplay: CERNUUM_PROFILE.flowering.observedDisplay,
      sources: CERNUUM_SOURCES,
      rendererAssumptions: CERNUUM_RENDER_ASSUMPTIONS,
    },
    axes,
    leaves,
    heads,
    florets,
    bracts,
    stats,
    appliedEvents: [],
  };
}
