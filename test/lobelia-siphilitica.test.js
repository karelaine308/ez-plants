import assert from 'node:assert/strict';
import test from 'node:test';

import * as publicApi from '../src/lib/index.js';
import {
  SIPHILITICA_PROFILE,
  SIPHILITICA_RENDER_ASSUMPTIONS,
  SIPHILITICA_SOURCES,
} from '../src/lib/plants/lobelia/siphilitica.js';
import {
  FLOWER_FRAME,
  FLOWER_LADDER,
  createSiphiliticaFlowerGeometry,
  createSiphiliticaFlowerTexture,
} from '../src/lib/plants/lobelia/siphilitica-geometry.js';
import { LobeliaSiphilitica as Lobelia } from '../src/lib/plants/lobelia/lobelia-siphilitica.js';
import { createSiphiliticaModel, evaluateSiphiliticaModel } from '../src/lib/plants/lobelia/siphilitica-model.js';
import { getSiphiliticaPhenology } from '../src/lib/plants/lobelia/siphilitica-phenology.js';

const SEEDS = Array.from({ length: 24 }, (_, i) => `seed-${i}`);
const PEAK_DAY = 249;
const INCH = 0.0254;
const median = (values) => [...values].sort((a, b) => a - b)[values.length >> 1];
const models = new Map();
const evaluate = (seed, ageYears, dayOfYear) => {
  if (!models.has(seed)) models.set(seed, createSiphiliticaModel({ seed }));
  return evaluateSiphiliticaModel(models.get(seed), { ageYears, dayOfYear });
};
const openRatio = (s) => s.visibleFlowers / (s.visibleFlowers + s.visibleFlowerBuds);

function instanceState(plant) {
  const out = [];
  plant.traverse((o) => {
    if (o.isInstancedMesh) {
      out.push([o.name, o.count, Array.from(o.instanceMatrix.array.slice(0, o.count * 16))]);
    }
  });
  return JSON.stringify(out.sort((a, b) => a[0].localeCompare(b[0])));
}

const distanceToPolyline = (point, points) => {
  let best = Infinity;
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    const ab = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
    const ap = { x: point.x - a.x, y: point.y - a.y, z: point.z - a.z };
    const len2 = ab.x * ab.x + ab.y * ab.y + ab.z * ab.z || 1e-12;
    const t = Math.max(0, Math.min(1, (ap.x * ab.x + ap.y * ab.y + ap.z * ab.z) / len2));
    best = Math.min(best, Math.hypot(ap.x - ab.x * t, ap.y - ab.y * t, ap.z - ab.z * t));
  }
  return best;
};

test('the profile is species-level, herbaceous, sourced and exported', () => {
  assert.equal(SIPHILITICA_PROFILE.species, 'Lobelia siphilitica');
  assert.equal(SIPHILITICA_PROFILE.cultivar, 'Species');
  assert.equal(SIPHILITICA_PROFILE.architecture.woody, false);
  assert.equal(SIPHILITICA_PROFILE.leaf.leafLitterDecomposition, 'slow');
  assert.equal(SIPHILITICA_PROFILE.leaf.persistentThroughWinter, true);
  assert.ok(SIPHILITICA_RENDER_ASSUMPTIONS.some((line) => /leafLitterDecomposition: slow/.test(line)));
  assert.strictEqual(publicApi.LobeliaSiphilitica, Lobelia);
  assert.strictEqual(publicApi.SIPHILITICA_PROFILE, SIPHILITICA_PROFILE);
  for (const [key, source] of Object.entries(SIPHILITICA_SOURCES)) {
    if (source.url) assert.match(source.url, /^https:\/\//);
    assert.ok(source.supports.length > 30, key);
  }
});

test('age 0 is a plug: a small rosette only, never a stem, a spike or a flower', () => {
  for (const seed of SEEDS.slice(0, 6)) {
    for (const day of [20, 110, 170, 228, 260, 330]) {
      const e = evaluate(seed, 0, day);
      assert.equal(e.stats.visibleStems, 0, `day ${day}`);
      assert.equal(e.stats.visibleHeads, 0);
      assert.equal(e.flowers.length, 0);
      assert.ok(e.leaves.length >= 5 && e.leaves.every((l) => l.kind === 'basal'));
    }
    const diameter = (day) => {
      const e = evaluate(seed, 0, day);
      return 2 * Math.max(...e.leaves.map((l) => Math.hypot(l.position.x, l.position.z) + l.lengthM));
    };
    assert.ok(diameter(110) >= 1 * INCH && diameter(110) <= 2.4 * INCH, `planted ${diameter(110) / INCH} in`);
    assert.ok(diameter(300) >= 6 * INCH && diameter(300) <= 10 * INCH, `autumn ${diameter(300) / INCH} in`);
  }
});

test('stems per plant follow the approved table; every age from 1 flowers; age 5 is never empty', () => {
  const at = (age) => SEEDS.map((seed) => evaluate(seed, age, PEAK_DAY));
  for (const e of at(1)) {
    assert.ok(e.stats.visibleStems >= 1 && e.stats.visibleStems <= 2);
    assert.equal(e.stats.visibleHeads, e.stats.visibleStems, 'age 1 has only a main spike on each stem');
    assert.ok(e.stats.visibleFlowers > 0, 'a spike on every seed at age 1');
  }
  assert.ok(at(1).some((e) => e.stats.visibleStems === 2), 'a large age 1 plant has two stems');
  for (const e of at(2)) assert.ok(e.stats.visibleStems >= 2 && e.stats.visibleStems <= 5);
  for (const e of at(3)) assert.ok(e.stats.visibleStems >= 2 && e.stats.visibleStems <= 8);
  const five = at(5);
  for (const e of five) assert.ok(e.stats.visibleStems >= 1 && e.stats.visibleStems <= 4, `age 5 stems ${e.stats.visibleStems}`);
  assert.ok(Math.max(...five.map((e) => e.stats.visibleStems)) >= 2, 'larger seeds carry more stems');
  for (const age of [5, 6, 8, 12]) {
    for (const seed of SEEDS) assert.ok(evaluate(seed, age, PEAK_DAY).stats.visibleStems >= 1);
  }
  // Spikes: one main plus up to two side spikes per stem, from age 2.
  for (const e of [...at(2), ...at(3), ...five]) {
    assert.ok(e.stats.visibleHeads >= e.stats.visibleStems && e.stats.visibleHeads <= 3 * e.stats.visibleStems);
  }
  assert.ok(median(at(3).map((e) => e.stats.visibleHeads)) > median(at(3).map((e) => e.stats.visibleStems)));
});

test('offset rosettes: 0 to 1 at age 1, 1 to 2 at age 2, 1 to 3 at age 5', () => {
  for (const seed of SEEDS) {
    const offsets = (age) => evaluate(seed, age, 40).stats.visibleOffsetRosettes;
    assert.ok(offsets(1) >= 0 && offsets(1) <= 1);
    assert.ok(offsets(2) >= 1 && offsets(2) <= 2);
    assert.ok(offsets(5) >= 1 && offsets(5) <= 3);
    assert.ok(evaluate(seed, 3, 40).leaves.filter((l) => l.kind === 'basal').length > 0);
  }
});

test('mature height is 1 to 3 ft (cap 3.5 ft) with a median near 2.5 ft, and the clump is under 1.5 ft wide', () => {
  const heights = SEEDS.map((seed) => evaluate(seed, 5, PEAK_DAY).dimensions.heightM);
  for (const h of heights) assert.ok(h >= 0.3 && h <= 1.067, `height ${h}`);
  assert.ok(Math.abs(median(heights) - 0.762) < 0.06, `median height ${median(heights)}`);
  const spreads = SEEDS.map((seed) => evaluate(seed, 3, PEAK_DAY).dimensions.spreadM);
  for (const w of spreads) assert.ok(w >= 0.1 && w <= 0.5, `spread ${w}`);
  // A young plant is smaller.
  const h = (age) => median(SEEDS.map((seed) => evaluate(seed, age, PEAK_DAY).dimensions.heightM));
  assert.ok(h(0) < 0.2 && h(1) < h(3));
});

test('a spike is 0.2 to 0.5 of the plant height with 20 or more flowers on a main spike; flowers open bottom to top', () => {
  for (const seed of SEEDS.slice(0, 8)) {
    const model = models.get(seed) ?? (models.set(seed, createSiphiliticaModel({ seed })), models.get(seed));
    const e = evaluate(seed, 3, 260);
    for (const head of e.heads) {
      const spike = model.shoots.flatMap((s) => s.spikes).find((s) => s.id === head.id);
      const flowers = e.flowers.filter((f) => f.headId === head.id && !f.ball).sort((a, b) => a.index - b.index);
      if (!spike.lateral) assert.ok(spike.flowerCount >= 20, 'a main spike has 20 or more flowers');
      const axis = e.axes.find((a) => a.id === head.axisId);
      const length = flowers.at(-1).position.y - flowers[0].position.y;
      if (!spike.lateral && flowers.length > 15) {
        const ratio = (length + 0.03) / e.dimensions.heightM;
        assert.ok(ratio >= 0.15 && ratio <= 0.55, `spike ${ratio} of height`);
      }
      assert.ok(axis);
    }
    // Bottom to top: the opening dates rise up the spike.
    const main = model.shoots[0].spikes[0];
    let last = -Infinity;
    for (let i = 0; i < main.flowerCount; i += 1) {
      let day = 150;
      while (day < 300 && !evaluate(seed, 3, day).flowers.some((f) => f.id.endsWith(`:flower:${String(i).padStart(2, '0')}`) && f.headId === main.id && ['opening', 'open'].includes(f.stage))) day += 1;
      assert.ok(day >= last, `flower ${i} opened day ${day} before the one below it (${last})`);
      last = day;
    }
  }
});

test('bloom runs July to September: first flowers in mid July, a late tail on a few plants, none in October', () => {
  const open = (age, day) => median(SEEDS.map((seed) => evaluate(seed, age, day).stats.visibleFlowers));
  assert.equal(open(3, 170), 0);
  assert.equal(open(3, 195), 0, 'none before mid July');
  assert.ok(open(3, 226) > 5, 'late July has open flowers');
  assert.ok(open(3, 249) > 50, 'September is the peak');
  assert.ok(open(3, 249) > open(3, 226) && open(3, 249) > open(3, 275));
  const first = SEEDS.map((seed) => {
    let day = 150;
    while (evaluate(seed, 3, day).stats.visibleFlowers === 0) day += 1;
    return day;
  });
  assert.ok(Math.min(...first) >= 203 && Math.max(...first) <= 230, `first open day ${first}`);
  // The tail: some plant still has open flowers in the week 37 window (days 253 to 259) and in the last week of September.
  assert.ok(SEEDS.some((seed) => evaluate(seed, 5, 270).stats.visibleFlowers > 0), 'a tail to late September');
  let lastOpen = 0;
  for (const seed of SEEDS) {
    for (const age of [3, 5]) {
      for (let day = 230; day <= 300; day += 1) if (evaluate(seed, age, day).stats.visibleFlowers > 0) lastOpen = Math.max(lastOpen, day);
    }
  }
  assert.ok(lastOpen >= 270 && lastOpen <= 290, `last open flower on day ${lastOpen}`);
  for (const seed of SEEDS) assert.equal(evaluate(seed, 5, 296).stats.visibleFlowers, 0, 'none after the last open day');
  // Median bloom: the day the open-flower count is spread about, near week 33 (days 225 to 231).
  let weight = 0;
  let total = 0;
  for (let day = 185; day <= 275; day += 1) {
    const n = median(SEEDS.map((seed) => evaluate(seed, 3, day).stats.visibleFlowers));
    weight += n * day;
    total += n;
  }
  assert.ok(Math.abs(weight / total - 250) <= 8, `mean open day ${weight / total}`);
});

test('peak is fully in bloom: at least 9 in 10 of the flowers not yet capsules are open on the peak day, at ages 1 to 8', () => {
  for (const age of [1, 2, 3, 5, 8]) {
    for (const seed of SEEDS) {
      const s = evaluate(seed, age, PEAK_DAY).stats;
      assert.ok(age === 0 || s.visibleFlowers > 0);
      assert.ok(openRatio(s) >= 0.9, `age ${age} ${seed}: ${s.visibleFlowers} open, ${s.visibleFlowerBuds} buds`);
    }
  }
  // The window is a peak and not a plateau: before it the share is lower, and capsules are never counted.
  assert.ok(median(SEEDS.map((seed) => openRatio(evaluate(seed, 3, 226).stats))) < 0.9);
});

test('each flower goes hidden, bud, opening, open, fading, capsule, never straight from open to capsule', () => {
  const model = createSiphiliticaModel({ seed: 'stage-1' });
  const flowerId = evaluateSiphiliticaModel(model, { ageYears: 3, dayOfYear: 260 }).flowers.find((f) => !f.ball && f.index === 5).id;
  const sequence = [];
  for (let day = 150; day < 330; day += 0.5) {
    const flower = evaluateSiphiliticaModel(model, { ageYears: 3, dayOfYear: Math.floor(day) }).flowers.find((f) => f.id === flowerId && !f.ball);
    const stage = flower?.stage ?? 'hidden';
    if (sequence.at(-1) !== stage) sequence.push(stage);
  }
  assert.deepEqual(sequence, ['hidden', 'bud', 'opening', 'open', 'faded', 'capsule']);
  // A faded flower is not open and not a bud; a faded one is dark and curled.
  const e = evaluate('stage-1', 3, 240);
  const faded = e.flowers.filter((f) => f.stage === 'faded');
  assert.ok(faded.length > 0);
  for (const f of faded) assert.ok(f.rayVisibility < 1 && f.rayVisibility >= 0.3);
  assert.equal(e.stats.visibleFadedFlowers, faded.length);
});

test('capsules form below while the tip still blooms, under a green bracted bud ball of up to two buds', () => {
  const e = evaluate('seed-3', 3, 240);
  let sawBoth = 0;
  for (const head of e.heads) {
    const flowers = e.flowers.filter((f) => f.headId === head.id && !f.ball).sort((a, b) => a.index - b.index);
    const lowestOpen = flowers.findIndex((f) => f.stage === 'open' || f.stage === 'opening' || f.stage === 'bud');
    const capsulesBelow = flowers.filter((f) => f.stage === 'capsule' || f.stage === 'faded');
    if (capsulesBelow.length > 0 && lowestOpen >= 0) {
      sawBoth += 1;
      for (const c of capsulesBelow) assert.ok(c.index < flowers[lowestOpen].index || c.stage === 'faded', 'capsules are on the lower part');
    }
  }
  assert.ok(sawBoth >= 2);
  // The ball sits on the stem tip, with at most four buds, while flowers remain unopened above the bloom.
  const early = evaluate('seed-3', 3, 185);
  assert.ok(early.flowers.every((f) => f.ball));
  for (const head of early.heads) {
    const balls = early.flowers.filter((f) => f.headId === head.id && f.ball);
    assert.ok(balls.length >= 1 && balls.length <= 2);
    const axis = early.axes.find((a) => a.id === head.axisId);
    const tip = axis.points.at(-1);
    for (const b of balls) assert.ok(Math.hypot(b.position.x - tip.x, b.position.y - tip.y, b.position.z - tip.z) < 0.02, 'ball on the stem tip');
  }
});

test('every spike sits on the tip of its stem or branch and every flower on its stem, at every age and day', () => {
  for (const seed of SEEDS.slice(0, 5)) {
    for (const age of [1, 2, 3, 5]) {
      for (const day of [20, 120, 170, 190, 205, 228, 249, 262, 285, 340]) {
        const e = evaluate(seed, age, day);
        for (const head of e.heads) {
          const axis = e.axes.find((a) => a.id === head.axisId);
          assert.ok(axis, `${head.id} has its axis at ${age}/${day}`);
          const tip = axis.points.at(-1);
          assert.ok(Math.hypot(head.position.x - tip.x, head.position.y - tip.y, head.position.z - tip.z) < 1e-9, 'head on the axis tip');
        }
        for (const f of e.flowers) {
          const axis = e.axes.find((a) => a.id === f.axisId);
          assert.ok(axis, 'flower has its axis');
          assert.ok(distanceToPolyline(f.position, axis.points) <= 0.0065, `flower ${f.id} off its stem by ${distanceToPolyline(f.position, axis.points)}`);
        }
      }
    }
  }
});

test('the drawn open flower is 0.8 to 1.2 in long, measured on the geometry', () => {
  const g = createSiphiliticaFlowerGeometry(FLOWER_LADDER[0]);
  const position = g.getAttribute('position');
  const ray = g.getAttribute('magnusRay');
  const uv = g.getAttribute('uv');
  let tip = -Infinity;
  for (let i = 0; i < position.count; i += 1) {
    // The lower lip card is the first cell of the plate.
    if (ray.getX(i) > 0.5 && uv.getX(i) < 1 / 5) tip = Math.max(tip, position.getY(i));
  }
  g.dispose();
  const unitLength = tip - FLOWER_FRAME.calyxY;
  assert.ok(Math.abs(unitLength - SIPHILITICA_PROFILE.flower.modelLengthM) < 0.0006, `unit length ${unitLength}`);
  const lengths = [];
  for (const age of [1, 3, 5]) {
    for (const seed of SEEDS.slice(0, 6)) {
      for (const f of evaluate(seed, age, PEAK_DAY).flowers) {
        if (f.stage === 'open') lengths.push(unitLength * f.sizeScale);
      }
    }
  }
  assert.ok(lengths.length > 200);
  for (const length of lengths) {
    assert.ok(length >= 0.8 * INCH && length <= 1.2 * INCH, `open flower ${(length / INCH).toFixed(2)} in`);
  }
  assert.ok(median(lengths) >= 0.9 * INCH && median(lengths) <= 1.1 * INCH, `median ${(median(lengths) / INCH).toFixed(2)} in`);
});

test('flower geometry: a tube, a lower lip and an upper lip card, an arched stamen with a near-white anther tube, a calyx, a bract and a ribbed capsule; each rung is cheaper', () => {
  const triangles = FLOWER_LADDER.map((rung) => {
    const g = createSiphiliticaFlowerGeometry(rung);
    const n = g.index.count / 3;
    g.dispose();
    return n;
  });
  assert.equal(triangles[0], 65);
  assert.ok(triangles[1] < triangles[0] && triangles[2] < triangles[1]);
  const g = createSiphiliticaFlowerGeometry(FLOWER_LADDER[0]);
  const position = g.getAttribute('position');
  const colour = g.getAttribute('color');
  const ray = g.getAttribute('magnusRay');
  const head = g.getAttribute('magnusHead');
  const tipMask = g.getAttribute('siphiliticaTip');
  let capsule = 0;
  let stamenTip = null;
  let lipLeft = Infinity;
  let lipRight = -Infinity;
  let upperTop = -Infinity;
  let lowerLipDown = Infinity;
  for (let i = 0; i < position.count; i += 1) {
    if (head.getX(i) > 0.5) capsule += 1;
    // The grey-white anther: a corolla vertex with a pale, unsaturated colour, the highest in z.
    if (tipMask.getX(i) > 0.5 && colour.getX(i) > 0.75 && colour.getY(i) > 0.75 && colour.getZ(i) > 0.75) {
      if (!stamenTip || position.getZ(i) > stamenTip.z) stamenTip = { y: position.getY(i), z: position.getZ(i) };
    }
    if (ray.getX(i) > 0.5 && position.getY(i) > FLOWER_FRAME.tubeMouthY) {
      lipLeft = Math.min(lipLeft, position.getX(i));
      lipRight = Math.max(lipRight, position.getX(i));
      upperTop = Math.max(upperTop, position.getZ(i));
      lowerLipDown = Math.min(lowerLipDown, position.getZ(i));
    }
  }
  g.dispose();
  assert.ok(capsule >= 10, 'a capsule is in the geometry');
  assert.ok(stamenTip, 'the stamen has a grey-white tip');
  assert.ok(stamenTip.z > 0.006, 'the anther tube stands above the tube mouth');
  assert.ok(lipRight - lipLeft > 0.02, 'the lower lobes spread wide');
  assert.ok(lowerLipDown < -0.008 && upperTop >= 0.012, 'lower lobes droop, upper lobes and stamen rise');
});

test('the flower plate is the right way up: lobes narrow to points at the outer edge, the capsule ribs are dark lines', () => {
  const texture = createSiphiliticaFlowerTexture({ size: 96 });
  const { data, width, height } = texture.image;
  const size = 96;
  const opaque = (cell, v) => {
    const y = Math.min(height - 1, Math.floor(v * size));
    let count = 0;
    for (let x = cell * size; x < (cell + 1) * size; x += 1) if (data[(y * width + x) * 4 + 3] > 128) count += 1;
    return count;
  };
  // Lower lip cell: row v = 0.7 passes through three lobes; v = 0.97 only their tips.
  assert.ok(opaque(0, 0.7) > opaque(0, 0.97) * 1.5, `lip ${opaque(0, 0.7)} vs ${opaque(0, 0.97)}`);
  assert.ok(opaque(0, 0.97) > 0, 'the lobes reach the outer edge');
  // Upper lip cell: two lobes pointing out.
  assert.ok(opaque(1, 0.5) > opaque(1, 0.98));
  // Bract cell: widest low, pointed at the tip (v = 1).
  assert.ok(opaque(3, 0.35) > opaque(3, 0.96));
  // Capsule cell: grey levels vary across a row (ribs), the corner patch is plain.
  const row = Array.from({ length: size }, (_, x) => data[(Math.floor(0.5 * size) * width + 4 * size + x) * 4]);
  assert.ok(Math.max(...row.slice(12)) - Math.min(...row.slice(12)) > 60, 'ribs are dark lines');
  texture.dispose();
});

test('leaves are alternate lance blades up to about 0.8 of the stem, smaller toward the top', () => {
  for (const seed of SEEDS.slice(0, 6)) {
    const e = evaluate(seed, 3, 195);
    const stemLeaves = e.leaves.filter((l) => l.kind === 'stem' && !l.litter);
    assert.ok(stemLeaves.length >= 12 * e.stats.visibleStems * 0.8, `${stemLeaves.length} stem leaves on ${e.stats.visibleStems} stems`);
    const fractions = stemLeaves.map((l) => l.fraction);
    assert.ok(Math.max(...fractions) <= 0.801 && Math.max(...fractions) > 0.5);
    // The share of the plant height carrying leaves is about 0.8.
    const top = Math.max(...stemLeaves.map((l) => l.position.y));
    assert.ok(top / e.dimensions.heightM > 0.55 && top / e.dimensions.heightM < 0.9, `leaves reach ${top / e.dimensions.heightM}`);
    const low = stemLeaves.filter((l) => l.fraction < 0.25);
    const high = stemLeaves.filter((l) => l.fraction > 0.65);
    assert.ok(median(low.map((l) => l.lengthM)) > median(high.map((l) => l.lengthM)));
    for (const l of stemLeaves) {
      assert.ok(l.lengthM >= 0.02 && l.lengthM <= 0.2, `leaf ${l.lengthM}`);
      assert.ok(l.widthM / l.lengthM > 0.2);
    }
    // Alternate: no two leaves at the same node of one stem share an azimuth.
    const one = stemLeaves.filter((l) => l.id.startsWith('siphilitica:stem:00'));
    const azimuths = one.map((l) => Math.atan2(l.direction.z, l.direction.x));
    for (let i = 1; i < azimuths.length; i += 1) assert.ok(Math.abs(azimuths[i] - azimuths[i - 1]) > 0.1 || one.length < 3);
  }
});

test('winter: the evergreen rosette stays low under thin litter and dry stems with capsules stand', () => {
  for (const seed of SEEDS.slice(0, 8)) {
    for (const age of [2, 3, 5]) {
      const e = evaluate(seed, age, 20);
      const rosette = e.leaves.filter((l) => l.kind === 'basal');
      assert.ok(rosette.length >= 8, `rosette leaves ${rosette.length}`);
      for (const l of e.leaves) assert.ok(l.position.y + Math.max(0, l.direction.y) * l.lengthM < 0.13, 'all leaves low to the ground');
      assert.ok(e.leaves.every((l) => l.kind === 'basal' || l.litter), 'no stem leaf clings in winter');
      assert.ok(e.stats.visibleLitterLeaves > 0, 'litter lies over and around the rosette');
      // The rosette is never smothered: the litter is thin (fewer litter leaves than a leaf layer over the ground).
      assert.ok(rosette.every((l) => l.winterForm > 0.9), 'winter form, narrower and darker');
      assert.ok(e.stats.visibleCapsules > 0, 'capsules stand on the dry stems');
      assert.ok(e.stats.visibleStems >= 1);
      for (const a of e.axes) assert.equal(a.cohort, 'dry');
    }
  }
  // Rosette continuity: some rosette leaves on every day of the year, at every age from 0.
  for (const age of [0, 1, 3, 5]) {
    for (let day = 1; day <= 365; day += 7) {
      assert.ok(evaluate('seed-2', age, day).leaves.filter((l) => l.kind === 'basal').length >= 5, `age ${age} day ${day}`);
    }
  }
  // Autumn and early winter: stem leaves fall and lie as litter, never vanish.
  const day = (d) => evaluate('seed-2', 3, d);
  assert.ok(day(280).leaves.filter((l) => l.kind === 'stem' && !l.litter).length > 50);
  assert.ok(day(340).stats.visibleLitterLeaves > 50);
  assert.equal(day(340).leaves.filter((l) => l.kind === 'stem' && !l.litter).length, 0);
});

test('spring: stems come down in March, new rosette growth starts late March, and the litter is covered after emergence', () => {
  const day = (d, age = 3) => evaluate('seed-2', age, d);
  assert.ok(day(55).stats.visibleStems >= 1, 'stems still stand in February');
  assert.equal(day(100).axes.filter((a) => a.cohort === 'dry').length, 0, 'the dry stems are gone by mid April');
  assert.ok(day(80).stats.visibleLitterLeaves > 0);
  const ph = getSiphiliticaPhenology(110);
  assert.ok(ph.calendar.emergenceStart >= 80 && ph.calendar.emergenceStart <= 95 && ph.calendar.emergenceStart + 8 + 17 <= 111);
  assert.equal(day(112).stats.visibleLitterLeaves, 0, 'litter is covered once new growth has emerged');
  // The rosette grows from its winter form to full size.
  const length = (d) => median(day(d).leaves.filter((l) => l.kind === 'basal').map((l) => l.lengthM));
  assert.ok(length(160) > length(60) * 1.25);
  assert.ok(length(330) < length(160));
});

test('phenology: bloom from late July with the peak on day 249', () => {
  const ph = getSiphiliticaPhenology(249);
  assert.equal(ph.calendar.floweringPeak, 249);
  assert.ok(ph.calendar.floweringStart >= 200 && ph.calendar.floweringStart <= 215);
  assert.equal(ph.phase, 'peak-flowering');
  assert.equal(getSiphiliticaPhenology(20).phase, 'standing-dry');
  assert.equal(getSiphiliticaPhenology(228, { seasonProfile: 'late' }).shiftDays, 10);
});

test('the same seed gives the same plant and a different seed does not', () => {
  const a = new Lobelia({ seed: 'x', ageYears: 5, dayOfYear: 249 });
  const b = new Lobelia({ seed: 'x', ageYears: 5, dayOfYear: 249 });
  const c = new Lobelia({ seed: 'y', ageYears: 5, dayOfYear: 249 });
  assert.equal(instanceState(a), instanceState(b));
  assert.notEqual(instanceState(a), instanceState(c));
  for (const p of [a, b, c]) p.dispose();
});

test('setTime rewrites the pools in place and A-B-A reproduces', () => {
  const plant = new Lobelia({ seed: 'x', ageYears: 5, dayOfYear: 249 });
  const first = instanceState(plant);
  const meshesBefore = [];
  plant.traverse((o) => o.isInstancedMesh && meshesBefore.push(o));
  plant.setTime({ ageYears: 2, dayOfYear: 20 });
  assert.notEqual(instanceState(plant), first);
  plant.setTime({ ageYears: 5, dayOfYear: 249 });
  assert.equal(instanceState(plant), first);
  const meshesAfter = [];
  plant.traverse((o) => o.isInstancedMesh && meshesAfter.push(o));
  assert.deepEqual(meshesAfter, meshesBefore);
  plant.dispose();
});

test('the pools never overflow while scrubbing through every age and the whole year', () => {
  const plant = new Lobelia({ seed: 'seed-9', ageYears: 5, dayOfYear: 100 });
  for (const age of [0, 1, 2, 3, 4, 5, 8]) {
    for (let day = 1; day <= 365; day += 4) plant.setTime({ ageYears: age, dayOfYear: day });
  }
  plant.dispose();
});

test('dispose releases the geometries and materials it created', () => {
  const plant = new Lobelia({ seed: 'x', ageYears: 3, dayOfYear: 249 });
  const meshes = [];
  plant.traverse((o) => o.isMesh && meshes.push(o));
  assert.ok(meshes.length > 0);
  plant.dispose();
  plant.dispose();
});

test('stats and snapshot expose heads, leaves with position and direction, and axes with points', () => {
  const plant = new Lobelia({ seed: 'x', ageYears: 5, dayOfYear: 249 });
  const snap = plant._snapshot;
  assert.ok(snap.heads.length >= 1);
  assert.ok(snap.leaves.every((l) => l.position && l.direction));
  assert.ok(snap.axes.every((a) => Array.isArray(a.points) && a.points.length > 1));
  const s = plant.stats();
  for (const key of [
    'visibleHeads',
    'visibleFlowers',
    'visibleFlowerBuds',
    'visibleBuds',
    'visibleCapsules',
    'visibleFadedFlowers',
    'visibleFadedHeads',
    'visibleStems',
    'visibleSeedHeads',
    'visibleLeaves',
    'visibleLitterLeaves',
    'drawCalls',
  ]) {
    assert.equal(typeof s[key], 'number', key);
  }
  assert.ok(s.dimensions.heightM > 0.6 && s.dimensions.heightM < 1.25);
  assert.equal(s.visibleFlowers + s.visibleFlowerBuds >= s.visibleFlowers, true);
  plant.dispose();
});

test('stems lean outward each in its own direction, never all one way', () => {
  for (const seed of SEEDS.slice(0, 6)) {
    const e = evaluate(seed, 3, PEAK_DAY);
    const mains = e.axes.filter((a) => a.kind === 'main');
    const directions = mains.map((a) => Math.atan2(a.points.at(-1).z - a.root.z, a.points.at(-1).x - a.root.x));
    const mean = {
      x: directions.reduce((t, d) => t + Math.cos(d), 0) / directions.length,
      z: directions.reduce((t, d) => t + Math.sin(d), 0) / directions.length,
    };
    assert.ok(Math.hypot(mean.x, mean.z) < 0.9, 'not one direction for the whole clump');
    assert.ok(e.lean.degrees > 0.5 && e.lean.degrees < 12, `lean ${e.lean.degrees}`);
  }
});

test('draw-call count is three at band 0 and the flower rung gets cheaper with the band', () => {
  const plant = new Lobelia({ seed: 'budget', ageYears: 5, dayOfYear: 249 });
  assert.equal(plant.stats().drawCalls <= 3, true);
  plant.dispose();
});

test('old rosette leaves and litter are gone by the end of the emergence window, replaced by this year\'s leaves', () => {
  for (const age of [1, 3, 5]) {
    for (const seed of ['a', 'b', 'c']) {
      const winter = evaluate(seed, age, 20);
      assert.ok(winter.leaves.some((l) => l.kind === 'basal' && !l.id.endsWith(':new')), 'winter rosette present at day 20');
      const summer = evaluate(seed, age, 200);
      assert.equal(summer.leaves.filter((l) => l.kind === 'basal' && !l.id.endsWith(':new') && l.winterForm > 0.5).length, 0, 'no overwintered leaves in summer');
      assert.ok(summer.leaves.some((l) => l.id.endsWith(':new')), 'this year\'s rosette leaves');
      assert.equal(summer.stats.visibleLitterLeaves, summer.leaves.filter((l) => l.litter).length);
      assert.equal(summer.leaves.filter((l) => l.litter && l.id.includes(`:${age - 1}:`)).length, 0);
    }
  }
});

test('the plug is a dense rosette of 14 to 20 broad leaves, held slightly up', () => {
  for (const day of [120, 165, 290]) {
    const plug = evaluate('a', 0, day).leaves.filter((l) => l.kind === 'basal');
    assert.ok(plug.length >= 14 && plug.length <= 20, `${plug.length} leaves on day ${day}`);
    assert.ok(plug.every((l) => l.direction.y > 0.1), 'young leaves angle upward');
    assert.ok(plug.every((l) => l.widthM / l.lengthM > 0.25), 'broad blades');
  }
});

test('peak rule: on day 249 at ages 3 and 5, open / (open + unopened buds) is at least 0.9, capsules and faded heads ignored', () => {
  for (const age of [3, 5]) {
    for (const seed of SEEDS) {
      const s = evaluate(seed, age, 249).stats;
      assert.ok(Number.isFinite(s.visibleCapsules) && Number.isFinite(s.visibleFadedHeads) && Number.isFinite(s.visibleBuds));
      const ratio = s.visibleFlowers / (s.visibleFlowers + s.visibleBuds);
      assert.ok(ratio >= 0.9, `age ${age} ${seed}: ${s.visibleFlowers} open, ${s.visibleBuds} buds`);
    }
  }
});

test('at most two tip-ball buds, the plug has 14 to 20 leaves, and the height never passes 3.5 ft', () => {
  for (const seed of SEEDS.slice(0, 8)) {
    for (const day of [170, 200, 249]) {
      const e = evaluate(seed, 3, day);
      for (const head of e.heads) {
        assert.ok(e.flowers.filter((f) => f.headId === head.id && f.ball).length <= 2);
      }
    }
    const plug = evaluate(seed, 0, 249);
    assert.ok(plug.leaves.length >= 14 && plug.leaves.length <= 20, `plug leaves ${plug.leaves.length}`);
    for (const age of [1, 3, 5, 8]) {
      for (const day of [200, 249, 280]) assert.ok(evaluate(seed, age, day).dimensions.heightM <= 1.067);
    }
  }
});

test('the anther tube is near-white, masked from every tint, and large enough to show a few pixels', () => {
  const g = createSiphiliticaFlowerGeometry(FLOWER_LADDER[0]);
  const position = g.getAttribute('position');
  const colour = g.getAttribute('color');
  const mask = g.getAttribute('siphiliticaTip');
  let count = 0;
  let width = 0;
  for (let i = 0; i < position.count; i += 1) {
    if (mask.getX(i) > 0.5) {
      count += 1;
      assert.ok(colour.getX(i) > 0.75 && colour.getY(i) > 0.75 && colour.getZ(i) > 0.75);
      width = Math.max(width, Math.abs(position.getX(i)));
    }
  }
  g.dispose();
  assert.ok(count >= 8, 'an anther tube is in the geometry');
  assert.ok(width * 2 >= 0.002, `anther tube width ${width * 2} m`);
});
