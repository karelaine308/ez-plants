import assert from 'node:assert/strict';
import test from 'node:test';

import * as publicApi from '../src/lib/index.js';
import { createBergamotHeadGeometry } from '../src/lib/plants/monarda/geometry.js';
import {
  FISTULOSA_PROFILE,
  FISTULOSA_RENDER_ASSUMPTIONS,
  FISTULOSA_SOURCES,
} from '../src/lib/plants/monarda/fistulosa.js';
import { createFistulosaModel, evaluateFistulosaModel } from '../src/lib/plants/monarda/model.js';
import { Monarda } from '../src/lib/plants/monarda/monarda.js';
import { getFistulosaPhenology } from '../src/lib/plants/monarda/phenology.js';

const SEEDS = Array.from({ length: 16 }, (_, i) => `seed-${i}`);
const median = (values) => [...values].sort((a, b) => a - b)[values.length >> 1];
const models = new Map();
const evaluate = (seed, ageYears, dayOfYear) => {
  if (!models.has(seed)) models.set(seed, createFistulosaModel({ seed }));
  return evaluateFistulosaModel(models.get(seed), { ageYears, dayOfYear });
};
const tipOf = (leaf) => leaf.position.y + leaf.direction.y * leaf.lengthM;

function instanceState(plant) {
  const out = [];
  plant.traverse((o) => {
    if (o.isInstancedMesh) {
      out.push([o.name, o.count, Array.from(o.instanceMatrix.array.slice(0, o.count * 16))]);
    }
  });
  return JSON.stringify(out.sort((a, b) => a[0].localeCompare(b[0])));
}

test('the profile is species-level, herbaceous, sourced and exported', () => {
  assert.equal(FISTULOSA_PROFILE.species, 'Monarda fistulosa');
  assert.equal(FISTULOSA_PROFILE.cultivar, 'Species');
  assert.equal(FISTULOSA_PROFILE.architecture.woody, false);
  assert.equal(FISTULOSA_PROFILE.leaf.leafLitterDecomposition, 'slow');
  assert.ok(FISTULOSA_RENDER_ASSUMPTIONS.some((line) => /leafLitterDecomposition: slow/.test(line)));
  assert.ok(FISTULOSA_RENDER_ASSUMPTIONS.some((line) => /mildew/.test(line)));
  assert.strictEqual(publicApi.Monarda, Monarda);
  assert.strictEqual(publicApi.FISTULOSA_PROFILE, FISTULOSA_PROFILE);
  for (const [key, source] of Object.entries(FISTULOSA_SOURCES)) {
    if (source.url) assert.match(source.url, /^https:\/\//);
    assert.ok(source.supports.length > 30, key);
  }
});

test('age 0 is a plug: one unbranched stem with a few leaf pairs, no heads', () => {
  for (const seed of SEEDS.slice(0, 6)) {
    const e = evaluate(seed, 0, 195);
    assert.equal(e.stats.visibleStems, 1);
    assert.equal(e.stats.visibleHeads, 0);
    assert.equal(e.stats.visibleFlowers, 0);
    assert.equal(e.axes.filter((a) => a.kind !== 'main').length, 0);
    const leaves = e.leaves.filter((l) => l.kind === 'stem' && !l.litter);
    assert.equal(leaves.length, 6, 'three opposite pairs');
    assert.ok(e.dimensions.heightM > 0.2 && e.dimensions.heightM < 0.4, `plug height ${e.dimensions.heightM}`);
  }
});

test('stems, heads, height and spread grow with age to the owner figures', () => {
  const at = (age) => SEEDS.map((seed) => evaluate(seed, age, 195));
  const ages = [1, 2, 3, 5];
  const rows = ages.map(at);
  const stems = rows.map((r) => median(r.map((e) => e.stats.visibleStems)));
  const heads = rows.map((r) => median(r.map((e) => e.stats.visibleHeads)));
  const heights = rows.map((r) => median(r.map((e) => e.dimensions.heightM)));
  const spreads = rows.map((r) => median(r.map((e) => e.dimensions.spreadM)));
  for (const series of [stems, heads, heights, spreads]) {
    for (let i = 1; i < series.length; i += 1) assert.ok(series[i] > series[i - 1], String(series));
  }
  for (const e of rows[0]) assert.ok(e.stats.visibleStems >= 6 && e.stats.visibleStems <= 10);
  for (const e of rows[1]) assert.ok(e.stats.visibleStems >= 10 && e.stats.visibleStems <= 15);
  for (const e of rows[2]) assert.ok(e.stats.visibleStems >= 12 && e.stats.visibleStems <= 18);
  for (const e of rows[3]) assert.ok(e.stats.visibleStems >= 15 && e.stats.visibleStems <= 20);
  // Stems hold from age 4 on.
  for (const seed of SEEDS.slice(0, 6)) {
    assert.equal(evaluate(seed, 4, 195).stats.visibleStems, evaluate(seed, 9, 195).stats.visibleStems);
  }
  // Every stem flowers from age 1 and carries 3 to 4 heads: a terminal plus 2 to 3 side heads.
  for (const r of rows) {
    for (const e of r) {
      const perStem = e.stats.visibleHeads / e.stats.visibleStems;
      assert.ok(perStem >= 3 && perStem <= 4, `heads per stem ${perStem}`);
    }
  }
  assert.ok(heads[0] >= 18 && heads[0] <= 32, `age 1 heads ${heads[0]}`);
  assert.ok(heads[2] >= 36 && heads[2] <= 72, `age 3 heads ${heads[2]}`);
  assert.ok(heads[3] >= 45 && heads[3] <= 80, `mature heads ${heads[3]}`);
  assert.ok(Math.abs(heads[3] / stems[3] - 3.5) < 0.35, `heads per stem ${heads[3] / stems[3]}`);
  assert.ok(Math.abs(heights[3] - 1.07) < 0.05, `median mature height ${heights[3]}`);
  assert.ok(Math.abs(spreads[3] - 0.76) < 0.08, `median mature spread ${spreads[3]}`);
});

test('bloom runs early July into September: a peak near mid July and a real tail of open heads', () => {
  const at = (age, day, key) => median(SEEDS.map((seed) => evaluate(seed, age, day).stats[key]));
  const open = (day) => at(5, day, 'visibleFlowers');
  assert.equal(open(170), 0);
  assert.equal(open(180), 0, 'no flowers in June or on 30 June');
  assert.ok(open(190) > 0, 'July has open heads');
  const peakDay = [185, 190, 195, 200, 205, 210, 215, 220].sort((a, b) => open(b) - open(a))[0];
  assert.ok(peakDay >= 190 && peakDay <= 208, `open heads peak on day ${peakDay}`);
  assert.ok(open(195) > 0.55 * at(5, 195, 'visibleHeads'), 'most heads are open at the owner peak');
  // The tail: clearly some fresh open heads on 1 and 15 August, a few on 1 September, the last in mid September.
  assert.ok(open(213) >= 12, `1 August ${open(213)}`);
  assert.ok(open(227) >= 3, `15 August ${open(227)}`);
  assert.ok(open(244) >= 1, `1 September ${open(244)}`);
  assert.ok(open(227) < open(213) && open(244) <= open(213), 'the open count tapers slowly, never stops');
  assert.ok(SEEDS.some((seed) => evaluate(seed, 5, 258).stats.visibleFlowers > 0), 'a last few open in mid September');
  assert.equal(open(268), 0, 'none after about 20 September');
  for (const seed of SEEDS) assert.equal(evaluate(seed, 5, 266).stats.visibleFlowers, 0, `seed ${seed}`);
  for (const seed of SEEDS.slice(0, 8)) {
    const s = evaluate(seed, 5, 195).stats;
    assert.equal(s.visibleHeads, s.visibleFlowers + s.visibleFlowerBuds + s.visibleFadedHeads + s.visibleSeedHeads);
    assert.ok(s.visibleFlowers / s.visibleHeads > 0.5, `open share ${s.visibleFlowers / s.visibleHeads}`);
  }
  assert.ok(evaluate('seed-1', 5, 176).stats.visibleFlowerBuds > 0, 'buds from late June');
  assert.equal(evaluate('seed-1', 5, 150).stats.visibleHeads, 0, 'no heads before the buds');
  // The tail comes from staggering, not from more heads: the head count never changes through the season.
  for (const age of [1, 3, 5]) {
    const counts = new Set([185, 195, 213, 227, 244, 270].map((d) => evaluate('seed-4', age, d).stats.visibleHeads));
    assert.equal(counts.size, 1, `age ${age} head count steady: ${[...counts]}`);
  }
  assert.equal(evaluate('seed-1', 0, 213).stats.visibleHeads, 0, 'the plug never blooms');
});

test('a spent head fades pale for about two weeks before it turns brown; faded heads are not open flowers', () => {
  const e15 = (seed) => evaluate(seed, 3, 227).stats;
  const med15 = (key) => median(SEEDS.map((seed) => e15(seed)[key]));
  assert.ok(med15('visibleFadedHeads') >= 10, `faded on 15 August ${med15('visibleFadedHeads')}`);
  assert.ok(med15('visibleFadedHeads') > med15('visibleFlowers'), 'more faded than fresh');
  assert.ok(med15('visibleSeedHeads') >= 5, 'some brown balls');
  const mid = (key) => median(SEEDS.map((seed) => evaluate(seed, 3, 258).stats[key]));
  assert.ok(mid('visibleSeedHeads') > 0.7 * mid('visibleHeads'), 'mostly brown by mid September');
  // Each head: open, then faded for 12 to 16 days, then seed; never open and faded at once.
  const model = createFistulosaModel({ seed: 'fade-1' });
  const stageOf = (id, day) => evaluateFistulosaModel(model, { ageYears: 3, dayOfYear: day }).heads.find((h) => h.id === id)?.stage;
  const first = evaluateFistulosaModel(model, { ageYears: 3, dayOfYear: 195 }).heads[0].id;
  const sequence = [];
  for (let day = 175; day < 300; day += 1) {
    const stage = stageOf(first, day);
    if (stage && sequence.at(-1)?.stage !== stage) sequence.push({ stage, day });
  }
  assert.deepEqual(sequence.map((x) => x.stage).filter((x) => x !== 'opening'), ['bud', 'open', 'faded', 'seed']);
  const faded = sequence.find((x) => x.stage === 'faded').day;
  const seed = sequence.find((x) => x.stage === 'seed').day;
  assert.ok(seed - faded >= 12 && seed - faded <= 16, `fade lasts ${seed - faded} days`);
  // Faded heads are pale and thinned; the renderer reads this through `fade` and `rayVisibility`.
  const day = faded + 8;
  const head = evaluateFistulosaModel(model, { ageYears: 3, dayOfYear: day }).heads.find((h) => h.id === first);
  assert.equal(head.stage, 'faded');
  assert.ok(head.fade > 0.9 && head.rayVisibility < 1 && head.rayVisibility > 0.5);
});

test('stems are straight at ages 0 and 1 and lean outward, each in its own direction, from age 2', () => {
  const tilt = (a) => {
    const t = a.points.at(-1);
    return (Math.atan2(Math.hypot(t.x - a.root.x, t.z - a.root.z), t.y - a.root.y) * 180) / Math.PI;
  };
  for (const age of [0, 1]) {
    const mains = evaluate('lean', age, 195).axes.filter((a) => a.kind === 'main');
    assert.ok(Math.max(...mains.map(tilt)) < 3, `age ${age} straight`);
  }
  const mains = evaluate('lean', 5, 195).axes.filter((a) => a.kind === 'main');
  const tilts = mains.map(tilt);
  assert.ok(Math.max(...tilts) > 8 && Math.max(...tilts) < 22, `edge tilt ${Math.max(...tilts)}`);
  const azimuths = mains.map((a) => Math.round(Math.atan2(a.points.at(-1).z - a.root.z, a.points.at(-1).x - a.root.x) * 2));
  assert.ok(new Set(azimuths).size >= 6, 'stems lean in many directions');
  assert.ok(evaluate('lean', 5, 195).lean.degrees < 15, 'a slight lean');
});

test('clump shape: heads in the upper half, base narrower than the head zone', () => {
  const e = evaluate('shape', 5, 195);
  const { heightM, lowestHeadFraction, headZoneFraction, baseSpreadM, headWidthM } = e.dimensions;
  assert.ok(lowestHeadFraction > 0.4 && lowestHeadFraction < 0.7, `lowest head ${lowestHeadFraction}`);
  assert.ok(headZoneFraction > 0.3 && headZoneFraction < 0.55, `head zone ${headZoneFraction}`);
  assert.ok(headWidthM / heightM > 0.55 && headWidthM / heightM < 0.85, `width share ${headWidthM / heightM}`);
  assert.ok(baseSpreadM < headWidthM, 'base narrower than the head layer');
  const branches = e.axes.filter((a) => a.kind === 'branch');
  const mains = e.axes.filter((a) => a.kind === 'main');
  assert.ok(branches.length >= mains.length && branches.length <= 3 * mains.length);
  // Side branches leave the upper half of their stem.
  for (const b of branches) {
    const parent = mains.find((m) => m.id === b.parentAxisId);
    assert.ok(b.points[0].y > 0.4 * parent.points.at(-1).y, 'branches start in the upper half');
  }
});

test('leaves are opposite pairs, each pair turned a quarter turn from the one below', () => {
  const e = evaluate('opp', 5, 195);
  const stem = e.shoots[0].id;
  const pair = (node) => e.leaves.filter((l) => l.id.startsWith(`${stem}:leaf:${node}:`));
  const azimuth = (leaf) => Math.atan2(leaf.direction.z, leaf.direction.x);
  const wrap = (a) => ((a % Math.PI) + Math.PI) % Math.PI;
  for (let node = 0; node < 10; node += 1) {
    const [a, b] = pair(node);
    const [c] = pair(node + 1);
    assert.ok(a && b && c, `pair ${node} is present`);
    assert.ok(Math.abs(wrap(azimuth(a) - azimuth(b))) < 0.5 || Math.abs(wrap(azimuth(a) - azimuth(b)) - Math.PI) < 0.5, 'a pair faces opposite ways');
    const turn = wrap(azimuth(c) - azimuth(a));
    assert.ok(Math.abs(turn - Math.PI / 2) < 0.6, `pair ${node + 1} turns about 90 degrees: ${turn}`);
    assert.ok(Math.abs(a.position.y - b.position.y) < 1e-9, 'both leaves leave at one node');
  }
  const stemLeaves = e.leaves.filter((l) => l.kind === 'stem' && !l.litter && !l.id.includes('branch'));
  const longest = Math.max(...stemLeaves.map((l) => l.lengthM));
  assert.ok(longest > 0.08 && longest <= 0.115, `longest leaf ${longest}`);
});

test('mildew: grey cast from late July, lower leaves yellow and drop, September sparse', () => {
  const leavesAt = (seed, day) => evaluate(seed, 5, day).leaves.filter((l) => l.kind === 'stem' && !l.litter && !l.id.includes('branch'));
  const model = (day) => median(SEEDS.slice(0, 8).map((s) => leavesAt(s, day).length));
  assert.ok(model(190) > 300);
  assert.ok(model(215) < model(190) && model(215) > 0.6 * model(190), 'August is patchy');
  assert.ok(model(245) < 0.75 * model(190), 'late August has lost its lower leaves');
  assert.ok(model(270) < 0.55 * model(190), 'September is sparse');
  const e = evaluate('seed-1', 5, 235);
  const standing = e.leaves.filter((l) => l.kind === 'stem' && !l.litter);
  assert.ok(standing.some((l) => l.mildew > 0.5), 'a grey-white cast');
  assert.ok(evaluate('seed-1', 5, 190).leaves.every((l) => (l.mildew ?? 0) < 0.05), 'none before late July');
  // The bare lower stem shows: no leaves under 0.25 of the height by 30 September for most stems.
  const low = leavesAt('seed-1', 273).filter((l) => l.position.y < 0.25 * 1.07);
  assert.ok(low.length < 0.3 * leavesAt('seed-1', 190).filter((l) => l.position.y < 0.25 * 1.07).length);
  // Spacing does not change it: the model takes no spacing, and mildew shows every year.
  for (const age of [1, 3, 5]) {
    assert.ok(evaluate('seed-2', age, 235).leaves.some((l) => l.mildew > 0.5));
  }
});

test('stems and round brown seed heads stand through winter over green-free litter', () => {
  for (const seed of SEEDS.slice(0, 8)) {
    for (const age of [1, 3, 5]) {
      const winter = evaluate(seed, age, 20);
      assert.equal(winter.mode, 'previous-dry');
      assert.ok(winter.stats.visibleStems >= 1);
      assert.equal(winter.stats.visibleFlowers, 0);
      assert.ok(winter.stats.visibleLeaves > 0, 'litter lies on the ground');
      assert.equal(winter.stats.visibleLeaves, winter.stats.visibleLitterLeaves, 'all leaves are litter, none cling');
      for (const leaf of winter.leaves) assert.ok(tipOf(leaf) < 0.1 && leaf.position.y < 0.03, 'litter lies flat');
    }
    const mature = evaluate(seed, 5, 20);
    assert.ok(mature.stats.visibleSeedHeads >= 25, `winter heads ${mature.stats.visibleSeedHeads}`);
    assert.ok(mature.stats.visibleStems >= 15);
  }
  assert.equal(evaluate('seed-1', 1, 20).stats.visibleHeads, 0, 'the plug never flowered');
});

test('low green leaves last to late November, then none', () => {
  const low = (day) => evaluate('seed-1', 5, day).leaves.filter((l) => l.kind === 'basal');
  assert.equal(low(200).length, 0);
  assert.ok(low(300).length >= 6, 'low green leaves in autumn');
  assert.ok(low(318).length >= 6, 'still there in mid November');
  assert.equal(low(335).length, 0, 'gone by December');
  for (const leaf of low(300)) assert.ok(tipOf(leaf) < 0.15, 'low');
  assert.equal(evaluate('seed-1', 5, 20).leaves.filter((l) => l.kind === 'basal').length, 0);
});

test('stems break down and shoots come up through the litter in spring; litter then goes', () => {
  const calendar = getFistulosaPhenology(195).calendar;
  const stemsAt = (day) => evaluate('seed-1', 5, day).stats.visibleStems;
  assert.ok(stemsAt(60) > 10);
  assert.ok(stemsAt(80) < stemsAt(60), 'stems go in a seeded order');
  assert.equal(evaluate('seed-1', 5, calendar.stemBreakEnd + 0).stats.visibleStems, 0);
  const shoots = evaluate('seed-1', 5, calendar.emergenceStart + 14);
  assert.ok(shoots.stats.visibleStems >= 15);
  assert.ok(shoots.dimensions.heightM < 0.3, 'shoots are short at first');
  for (const seed of SEEDS.slice(0, 4)) {
    const litterAt = (day) => evaluate(seed, 5, day).stats.visibleLitterLeaves;
    assert.ok(litterAt(20) > 200);
    assert.ok(litterAt(calendar.emergenceStart - 1) >= litterAt(20), 'nothing is cleared');
    assert.equal(litterAt(calendar.emergenceStart + 20), 0, 'covered by new growth');
  }
  assert.equal(evaluate('seed-1', 0, 20).stats.visibleLitterLeaves, 0);
});

test('phenology: July to August bloom with the peak on 14 July', () => {
  const p = getFistulosaPhenology(195);
  assert.equal(p.phase, 'peak-flowering');
  assert.equal(p.calendar.floweringPeak, 195);
  assert.equal(getFistulosaPhenology(20).winterSeedHeadsRetained, true);
  assert.throws(() => getFistulosaPhenology(195, { seasonProfile: 'nope' }), RangeError);
  assert.throws(() => evaluateFistulosaModel(createFistulosaModel({ seed: 1 }), { events: [{}] }), RangeError);
});

test('the same seed gives the same plant and a different seed does not', () => {
  const a = new Monarda({ seed: 'x', ageYears: 5, dayOfYear: 195 });
  const b = new Monarda({ seed: 'x', ageYears: 5, dayOfYear: 195 });
  const c = new Monarda({ seed: 'y', ageYears: 5, dayOfYear: 195 });
  assert.equal(instanceState(a), instanceState(b));
  assert.notEqual(instanceState(a), instanceState(c));
  for (const p of [a, b, c]) p.dispose();
});

test('setTime rewrites the pools in place and A-B-A reproduces', () => {
  const plant = new Monarda({ seed: 'x', ageYears: 5, dayOfYear: 195 });
  const first = instanceState(plant);
  const meshesBefore = [];
  plant.traverse((o) => o.isInstancedMesh && meshesBefore.push(o));
  plant.setTime({ ageYears: 2, dayOfYear: 20 });
  assert.notEqual(instanceState(plant), first);
  plant.setTime({ ageYears: 5, dayOfYear: 195 });
  assert.equal(instanceState(plant), first);
  const meshesAfter = [];
  plant.traverse((o) => o.isInstancedMesh && meshesAfter.push(o));
  assert.deepEqual(meshesAfter, meshesBefore);
  plant.dispose();
});

test('dispose releases the geometries and materials it created', () => {
  const plant = new Monarda({ seed: 'x', ageYears: 3, dayOfYear: 195 });
  const meshes = [];
  plant.traverse((o) => o.isMesh && meshes.push(o));
  assert.ok(meshes.length > 0);
  plant.dispose();
  plant.dispose();
});

test('stats and snapshot expose heads, leaves with position and direction, and axes with points', () => {
  const plant = new Monarda({ seed: 'x', ageYears: 5, dayOfYear: 195 });
  const snap = plant._snapshot;
  assert.ok(snap.heads.length > 40);
  assert.ok(snap.leaves.every((l) => l.position && l.direction));
  assert.ok(snap.axes.every((a) => Array.isArray(a.points) && a.points.length > 1));
  const s = plant.stats();
  for (const key of [
    'visibleHeads',
    'visibleFlowers',
    'visibleFlowerBuds',
    'visibleStems',
    'visibleSeedHeads',
    'visibleLeaves',
    'visibleLitterLeaves',
    'drawCalls',
  ]) {
    assert.equal(typeof s[key], 'number', key);
  }
  assert.ok(s.dimensions.heightM > 1.0 && s.dimensions.heightM < 1.15);
  plant.dispose();
});

test('head geometry is a calyx, crossed tube cards, a seed ball and bracts; each rung is cheaper', () => {
  const rungs = [
    { tiers: [[8, 55, 0.042, 0], [8, 30, 0.036, 0.5], [6, 66, 0.03, 0.25]], calyxSides: 6, seedSides: 8, seedLat: [35, 70, 110, 145], fuzz: 3, bracts: 5 },
    { tiers: [[6, 48, 0.036, 0], [6, 26, 0.034, 0.5]], calyxSides: 0, seedSides: 6, seedLat: [60, 120], fuzz: 0, bracts: 0 },
    { tiers: [[5, 40, 0.036, 0]], calyxSides: 0, seedSides: 5, seedLat: [90], fuzz: 0, bracts: 0 },
  ].map((options) => createBergamotHeadGeometry(options));
  const triangles = rungs.map((g) => g.index.count / 3);
  assert.deepEqual(triangles, [146, 48, 20]);
  for (const g of rungs) {
    for (const name of ['magnusRay', 'magnusHead', 'magnusBudPos', 'magnusBudColor', 'uv']) {
      assert.ok(g.getAttribute(name), name);
    }
    g.computeBoundingBox();
    assert.ok(g.boundingBox.max.x < 0.05 && g.boundingBox.max.y < 0.06);
  }
  // The crown is widest at the top: the tube cards splay out above the calyx.
  const full = rungs[0];
  const position = full.getAttribute('position');
  const ray = full.getAttribute('magnusRay');
  let widestY = 0;
  let widest = 0;
  for (let i = 0; i < position.count; i += 1) {
    if (ray.getX(i) < 0.5) continue;
    const r = Math.hypot(position.getX(i), position.getZ(i));
    if (r > widest) {
      widest = r;
      widestY = position.getY(i);
    }
  }
  assert.ok(widest > 0.03 && widestY > 0.03, `crown widest ${widest} at ${widestY}`);
  for (const g of rungs) g.dispose();
  assert.throws(() => createBergamotHeadGeometry({ tiers: [] }), RangeError);
});

test('every head sits on the end of its stem or branch, at every age and day, in leaf, in seed and in winter', () => {
  const days = [60, 100, 130, 160, 176, 185, 195, 205, 215, 235, 255, 290, 330, 360];
  for (const seed of SEEDS.slice(0, 4)) {
    for (const age of [0, 1, 2, 3, 5]) {
      for (const day of days) {
        const e = evaluate(seed, age, day);
        const axes = new Map(e.axes.map((a) => [a.id, a]));
        for (const h of e.heads) {
          const axis = axes.get(h.axisId);
          assert.ok(axis, `${h.id} has its axis (age ${age}, day ${day})`);
          const tip = axis.points.at(-1);
          const gap = Math.hypot(h.position.x - tip.x, h.position.y - tip.y, h.position.z - tip.z);
          assert.ok(gap < 0.005, `${h.id} age ${age} day ${day}: ${gap.toFixed(3)} m from its stem tip`);
        }
      }
    }
  }
});

test('no head is at seed stage at peak bloom, and seed heads only come after the open and faded stages', () => {
  for (const seed of SEEDS) {
    for (const age of [1, 2, 3, 5]) {
      const e = evaluate(seed, age, 195);
      assert.equal(e.stats.visibleSeedHeads, 0, `seed ${seed} age ${age}`);
      assert.ok(e.heads.every((h) => ['bud', 'opening', 'open'].includes(h.stage)));
    }
  }
  assert.equal(evaluate('seed-1', 5, 190).stats.visibleSeedHeads, 0);
  assert.equal(evaluate('seed-1', 5, 200).stats.visibleFadedHeads, 0, 'nothing is faded by the peak either');
  assert.ok(evaluate('seed-1', 5, 258).stats.visibleSeedHeads > 30);
});

test('stems rise from points scattered over an uneven patch that differs per seed', () => {
  const outline = (seed) => {
    const e = evaluate(seed, 5, 195);
    const roots = e.axes.filter((a) => a.kind === 'main').map((a) => a.root);
    const cx = roots.reduce((t, r) => t + r.x, 0) / roots.length;
    const cz = roots.reduce((t, r) => t + r.z, 0) / roots.length;
    return roots.map((r) => Math.hypot(r.x - cx, r.z - cz));
  };
  const spreads = SEEDS.map((seed) => {
    const radii = outline(seed);
    assert.ok(median(radii) > 0.05, 'stems are scattered across the patch, not in one crown');
    return radii;
  });
  // Not a circle: the roots' farthest points are not all the same distance out.
  for (const radii of spreads) assert.ok(Math.max(...radii) / median(radii) > 1.15, 'lobed, not a neat ring');
  const patchOf = (seed) => JSON.stringify(createFistulosaModel({ seed }).patch);
  assert.notEqual(patchOf('seed-1'), patchOf('seed-2'));
  // The patch is tight at ages 0 and 1 and widens from age 2.
  const rootSpan = (age) => {
    const roots = evaluate('seed-3', age, 195).axes.filter((a) => a.kind === 'main').map((a) => a.root);
    return Math.max(...roots.map((r) => Math.hypot(r.x, r.z)));
  };
  assert.ok(rootSpan(1) < 0.14, `age 1 patch ${rootSpan(1)}`);
  assert.ok(rootSpan(1) > 0.04, 'age 1 stems are spaced out a little, still a cluster');
  assert.ok(rootSpan(2) > rootSpan(1) && rootSpan(5) > rootSpan(2));
  assert.ok(rootSpan(5) > 0.18);
});

test('the clump is about 0.7 as wide as tall at maturity and the base is about as wide as the leafy body', () => {
  for (const seed of SEEDS.slice(0, 6)) {
    const { heightM, spreadM, baseSpreadM } = evaluate(seed, 5, 195).dimensions;
    assert.ok(spreadM / heightM > 0.55 && spreadM / heightM < 0.9, `width share ${spreadM / heightM}`);
    assert.ok(baseSpreadM / spreadM > 0.45, `base ${baseSpreadM} of ${spreadM}`);
  }
});

test('leaf pairs run up each stem to just below its head, smaller near the top; no long bare stalks', () => {
  for (const seed of SEEDS.slice(0, 6)) {
    const e = evaluate(seed, 5, 190);
    const leaves = e.leaves.filter((l) => l.kind === 'stem' && !l.litter);
    const stemLeaves = leaves.filter((l) => !l.id.includes('branch'));
    for (const axis of e.axes.filter((a) => a.kind === 'main')) {
      const tip = axis.points.at(-1);
      const mine = stemLeaves.filter((l) => l.id.startsWith(axis.shootId));
      const top = Math.max(...mine.map((l) => l.position.y));
      assert.ok(tip.y - top < 0.12, `${axis.shootId}: bare stalk of ${(tip.y - top).toFixed(2)} m under the head`);
      const byHeight = [...mine].sort((a, b) => a.position.y - b.position.y);
      assert.ok(byHeight.at(-1).lengthM < 0.8 * byHeight[0].lengthM, 'leaves are smaller near the top');
    }
    // Side branches carry leaves right up to their heads too.
    for (const axis of e.axes.filter((a) => a.kind === 'branch')) {
      const tip = axis.points.at(-1);
      const mine = leaves.filter((l) => l.id.startsWith(`${axis.id}:leaf`));
      assert.ok(mine.length >= 4, 'two leaf pairs on every branch');
      const nearest = Math.min(...mine.map((l) => Math.hypot(l.position.x - tip.x, l.position.y - tip.y, l.position.z - tip.z)));
      assert.ok(nearest < 0.09, `branch leaves reach to ${nearest.toFixed(2)} m of the head`);
    }
    // A bud sits nested in its top leaves: a leaf within a hand's width of every bud.
    const early = evaluate(seed, 5, 176);
    for (const h of early.heads.filter((x) => x.stage === 'bud')) {
      const near = Math.min(...early.leaves.filter((l) => l.kind === 'stem' && !l.litter).map((l) => Math.hypot(l.position.x - h.position.x, l.position.y - h.position.y, l.position.z - h.position.z)));
      assert.ok(near < 0.13, `bud ${h.id} is ${near.toFixed(2)} m from the nearest leaf`);
    }
    const height = e.dimensions.heightM;
    const share = (lo, hi) => stemLeaves.filter((l) => l.position.y >= lo * height && l.position.y < hi * height).length / stemLeaves.length;
    assert.ok(share(0, 0.6) > 0.5, 'dense in the lower and middle body');
    assert.ok(share(0.6, 1.1) > 0.15, 'leaves continue through the upper zone');
  }
});

test('peak is fully in bloom: at least 9 in 10 heads fully open on 15 July at ages 1 to 5', () => {
  for (const age of [1, 2, 3, 4, 5]) {
    const shares = SEEDS.map((seed) => {
      const e = evaluate(seed, age, 196);
      return e.heads.filter((h) => h.stage === 'open').length / e.heads.length;
    });
    assert.ok(Math.min(...shares) >= 0.9, `age ${age} worst fully-open share ${Math.min(...shares)}`);
    const budsOrHalf = SEEDS.map((seed) => evaluate(seed, age, 196).heads.filter((h) => h.stage === 'bud' || h.stage === 'opening').length);
    assert.ok(Math.max(...budsOrHalf) <= 0.1 * 72);
  }
});

test('an open head at peak is 2 to 2.5 in (5.08 to 6.35 cm) across, measured on the drawn tube crown', () => {
  // The unit geometry's tube crown width, from its own vertices.
  const g = createBergamotHeadGeometry();
  const position = g.getAttribute('position');
  const ray = g.getAttribute('magnusRay');
  let radial = 0;
  for (let i = 0; i < position.count; i += 1) {
    if (ray.getX(i) > 0.5) radial = Math.max(radial, Math.hypot(position.getX(i), position.getZ(i)));
  }
  g.dispose();
  assert.ok(Math.abs(radial * 2 - FISTULOSA_PROFILE.head.crownUnitDiameterM) < 0.0015, `unit crown ${radial * 2}`);
  for (const age of [1, 3, 5]) {
    for (const seed of SEEDS.slice(0, 6)) {
      const e = evaluate(seed, age, 196);
      for (const h of e.heads.filter((x) => x.stage === 'open')) {
        const width = FISTULOSA_PROFILE.head.crownUnitDiameterM * h.headScale * h.visualScale;
        assert.ok(width >= 0.0505 && width <= 0.0640, `open head ${(width * 100).toFixed(1)} cm across`);
      }
    }
  }
  // Seed balls stay about 1 to 1.5 in: 3.4 cm at unit size, scaled for the seed stage.
  const seedWidth = (day) => {
    const h = evaluate('seed-1', 5, day).heads.find((x) => x.stage === 'seed');
    return 0.034 * h.headScale * h.visualScale;
  };
  assert.ok(seedWidth(260) >= 0.024 && seedWidth(260) <= 0.04, `seed ball ${seedWidth(260)}`);
});

test('no stem or side branch pokes out as a stray stick', () => {
  for (const seed of SEEDS) {
    const e = evaluate(seed, 5, 195);
    const mains = e.axes.filter((a) => a.kind === 'main');
    for (const a of mains) assert.ok(a.points.length > 1);
    const chord = (a) => {
      const t = a.points.at(-1);
      return (Math.atan2(Math.hypot(t.x - a.root.x, t.z - a.root.z), t.y - a.root.y) * 180) / Math.PI;
    };
    assert.ok(Math.max(...mains.map(chord)) < 24, `steepest stem ${Math.max(...mains.map(chord))}`);
    for (const b of e.axes.filter((a) => a.kind === 'branch')) {
      const [p0, p1] = b.points;
      const run = Math.hypot(p1.x - p0.x, p1.z - p0.z);
      assert.ok(run < 0.18, `branch reaches ${run.toFixed(2)} m sideways`);
    }
    // Every head stays inside the leafy mound: none far from the clump's own spread.
    const radial = e.heads.map((h) => Math.hypot(h.position.x, h.position.z));
    assert.ok(Math.max(...radial) < 0.6, `outermost head ${Math.max(...radial)}`);
  }
});
