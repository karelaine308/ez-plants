import assert from 'node:assert/strict';
import test from 'node:test';

import * as publicApi from '../src/lib/index.js';
import { createRudbeckiaHeadGeometry } from '../src/lib/plants/rudbeckia/geometry.js';
import { HIRTA_PROFILE, HIRTA_SOURCES } from '../src/lib/plants/rudbeckia/hirta.js';
import { createRudbeckiaModel, evaluateRudbeckiaModel } from '../src/lib/plants/rudbeckia/model.js';
import { getRudbeckiaPhenology } from '../src/lib/plants/rudbeckia/phenology.js';
import { Rudbeckia } from '../src/lib/plants/rudbeckia/rudbeckia.js';

const SEEDS = Array.from({ length: 12 }, (_, i) => `seed-${i}`);
const MODELS = new Map(SEEDS.map((seed) => [seed, createRudbeckiaModel(HIRTA_PROFILE, { seed, maxYears: 8 })]));
const evaluate = (seed, ageYears, dayOfYear, options) =>
  evaluateRudbeckiaModel(MODELS.get(seed), { ageYears, dayOfYear, ...options });
const calendar = HIRTA_PROFILE.calendar;
const AGES = [0, 1, 2, 3, 5, 8];
const DAYS = [20, 110, 130, 140, 150, 160, 170, 183, 200, 230, 250, 290, 310, 340];
const median = (values) => [...values].sort((a, b) => a - b)[values.length >> 1];
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const tipOf = (leaf) => leaf.position.y + leaf.direction.y * leaf.lengthM;

function instanceState(plant) {
  const out = [];
  plant.traverse((o) => {
    if (o.isInstancedMesh) {
      out.push([o.name, o.count, Array.from(o.instanceMatrix.array.slice(0, o.count * 16)), Array.from(o.instanceColor?.array.slice(0, o.count * 3) ?? [])]);
    }
  });
  return JSON.stringify(out.sort((a, b) => a[0].localeCompare(b[0])));
}

test('the profile is species-level, herbaceous and sourced', () => {
  assert.equal(HIRTA_PROFILE.species, 'Rudbeckia hirta');
  assert.equal(HIRTA_PROFILE.cultivar, 'Species');
  assert.equal(HIRTA_PROFILE.architecture.woody, false);
  assert.strictEqual(publicApi.Rudbeckia, Rudbeckia);
  assert.strictEqual(publicApi.HIRTA_PROFILE, HIRTA_PROFILE);
  for (const source of Object.values(HIRTA_SOURCES)) {
    assert.match(source.url, /^https:\/\//);
    assert.ok(source.supports.length > 30);
  }
});

test('the head is 2 to 3 inches across', () => {
  const geometry = createRudbeckiaHeadGeometry({ ...HIRTA_PROFILE.head });
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  for (const width of [max.x - min.x, max.z - min.z]) {
    assert.ok(width >= 0.0508 && width <= 0.0762, `head ${width} m`);
  }
  assert.ok(geometry.getAttribute('headPart'));
  geometry.dispose();
});

test('every head sits on the tip of its axis at every age and day', () => {
  for (const seed of SEEDS.slice(0, 5)) {
    for (const age of AGES) {
      for (const day of DAYS) {
        const { heads, axes } = evaluate(seed, age, day);
        const byId = new Map(axes.map((a) => [a.id, a]));
        for (const head of heads) {
          const axis = byId.get(head.axisId);
          assert.ok(axis, `${head.id} has no axis on day ${day}`);
          assert.ok(distance(head.position, axis.points.at(-1)) < 1e-9);
        }
      }
    }
  }
});

test('side branches start on their parent, one at a time and at different heights', () => {
  for (const seed of SEEDS) {
    const { axes } = evaluate(seed, 5, 183);
    const byId = new Map(axes.map((a) => [a.id, a]));
    const laterals = axes.filter((a) => a.kind === 'lateral');
    assert.ok(laterals.length > 0);
    for (const axis of laterals) {
      const parent = byId.get(axis.parentAxisId);
      assert.ok(distance(axis.points[0], parent.points[axis.parentPointIndex]) < 1e-9);
    }
    for (const main of axes.filter((a) => a.kind === 'main')) {
      const nodes = laterals.filter((a) => a.parentAxisId === main.id).map((a) => a.parentPointIndex);
      const most = Math.max(0, ...nodes.map((n) => nodes.filter((m) => m === n).length));
      assert.ok(most <= 2, `${most} branches fan from one node`);
      if (nodes.length >= 3) assert.ok(new Set(nodes).size >= 3, String(nodes));
    }
  }
});

test('age 0 is a plug: a leafy rosette that reads, and it flowers lightly later', () => {
  for (const seed of SEEDS) {
    const planted = evaluate(seed, 0, 130);
    assert.equal(planted.stats.visibleStems, 0);
    assert.ok(planted.stats.visibleBasalLeaves >= 14 && planted.stats.visibleBasalLeaves <= 20);
    assert.ok(planted.dimensions.spreadM > 0.08);
    const summer = evaluate(seed, 0, 230);
    assert.equal(summer.stats.visibleStems, 2);
    assert.ok(summer.stats.visibleHeads >= 4 && summer.stats.visibleHeads <= 7);
  }
});

test('the patch grows to about 2 ft tall and stays within 1.5 ft wide', () => {
  const at = (age) => SEEDS.map((seed) => evaluate(seed, age, 183));
  const heights = [0, 1, 2, 3].map((age) => median(SEEDS.map((seed) => evaluate(seed, age, 230).dimensions.heightM)));
  for (let i = 1; i < heights.length; i += 1) assert.ok(heights[i] > heights[i - 1], String(heights));
  for (const age of [3, 5, 8]) {
    for (const plant of at(age)) {
      assert.ok(plant.dimensions.heightM > 0.54 && plant.dimensions.heightM < 0.72, `height ${plant.dimensions.heightM}`);
      assert.ok(plant.dimensions.spreadM <= 0.4575, `spread ${plant.dimensions.spreadM}`);
    }
  }
});

test('stems never drop to zero at age 5 while the plant is above ground in bloom or winter', () => {
  for (const seed of SEEDS) {
    for (const day of [1, 20, 60, 150, 183, 250, 300, 340, 365]) {
      const { stats } = evaluate(seed, 5, day);
      assert.ok(stats.visibleStems >= 6, `${seed} day ${day}`);
      assert.ok(stats.visibleHeads > 0);
    }
  }
});

test('at peak at least nine heads in ten are fully open', () => {
  for (const seed of SEEDS) {
    for (const age of [1, 2, 3, 5, 8]) {
      const { heads, stats } = evaluate(seed, age, 183);
      const open = heads.filter((h) => h.stage === 'open' && h.rayLength >= 0.99).length;
      assert.ok(open / heads.length >= 0.9, `${seed} age ${age}: ${open}/${heads.length}`);
      assert.equal(stats.visibleFlowers, open);
    }
  }
});

test('heads pass through bud, opening, open, fading and seed; late heads reach October', () => {
  const stages = new Set();
  for (let day = 140; day <= 300; day += 3) for (const head of evaluate('seed-1', 5, day).heads) stages.add(head.stage);
  for (const stage of ['bud', 'opening', 'open', 'fading', 'seed']) assert.ok(stages.has(stage), stage);
  assert.ok(SEEDS.some((seed) => evaluate(seed, 5, 280).stats.visibleFlowers > 0));
  for (const seed of SEEDS) {
    assert.equal(evaluate(seed, 5, 310).stats.visibleFlowers, 0);
    assert.equal(evaluate(seed, 5, 20).stats.visibleSeedHeads, evaluate(seed, 5, 20).stats.visibleHeads);
  }
});

test('weekly open heads follow the Ohio bloom season: median week 28 to 32, tail to week 39 to 43', () => {
  for (const seed of SEEDS) {
    for (const age of [1, 3, 5, 8]) {
      const weekly = Array.from({ length: 52 }, (_, i) => evaluate(seed, age, i * 7 + 4).stats.visibleFlowers);
      const most = Math.max(...weekly);
      const total = weekly.reduce((sum, n) => sum + n, 0);
      let seen = 0;
      const medianWeek = weekly.findIndex((n) => (seen += n) >= total / 2) + 1;
      const lastWeek = weekly.findLastIndex((n) => n >= most * 0.1) + 1;
      assert.ok(medianWeek >= 28 && medianWeek <= 32, `${seed} age ${age}: median week ${medianWeek}`);
      assert.ok(lastWeek >= 39 && lastWeek <= 43, `${seed} age ${age}: last week ${lastWeek}`);
    }
  }
});

test('stems are cut back in late March', () => {
  for (const seed of SEEDS) assert.equal(evaluate(seed, 5, calendar.cutbackEnd + 2).stats.visibleStems, 0);
});

test('winter leaves and litter lie low, apart from a few shrivelled leaves on the stems', () => {
  for (const seed of SEEDS) {
    const { leaves, stats } = evaluate(seed, 5, 20);
    assert.ok(stats.visibleBasalLeaves >= 10);
    assert.ok(stats.visibleLitterLeaves > 20);
    for (const leaf of leaves.filter((l) => l.kind !== 'stem')) {
      assert.ok(leaf.position.y <= 0.1 && tipOf(leaf) <= 0.15, `${leaf.id} reaches ${tipOf(leaf)}`);
    }
    assert.ok(leaves.filter((l) => l.kind === 'stem').every((l) => l.hanging && l.direction.y < 0));
  }
});

test('litter stays through the cutback and is gone once new growth has emerged', () => {
  assert.equal(HIRTA_PROFILE.leaf.leafLitterDecomposition, 'slow');
  for (const seed of SEEDS) {
    assert.ok(evaluate(seed, 5, calendar.emergenceStart - 1).stats.visibleLitterLeaves > 20);
    assert.equal(evaluate(seed, 5, calendar.emergenceEnd + 1).stats.visibleLitterLeaves, 0);
    assert.ok(evaluate(seed, 5, calendar.emergenceStart).stats.visibleBasalLeaves > 0);
  }
  assert.equal(evaluate('seed-1', 0, 20).stats.visibleLitterLeaves, 0);
});

test('season profiles move the bloom and unknown ones are refused', () => {
  const open = (seasonProfile) => evaluate('seed-1', 5, 162, { seasonProfile }).stats.visibleFlowers;
  assert.ok(open('early') > open('typical'));
  assert.ok(open('typical') > open('late'));
  assert.throws(() => getRudbeckiaPhenology(183, calendar, { seasonProfile: 'nope' }), RangeError);
});

test('the same seed gives the same plant, setTime reproduces it and dispose is repeatable', () => {
  const a = new Rudbeckia({ seed: 'x', ageYears: 5, dayOfYear: 183 });
  const b = new Rudbeckia({ seed: 'x', ageYears: 5, dayOfYear: 183 });
  const c = new Rudbeckia({ seed: 'y', ageYears: 5, dayOfYear: 183 });
  const first = instanceState(a);
  assert.equal(first, instanceState(b));
  assert.notEqual(first, instanceState(c));
  a.setTime({ ageYears: 2, dayOfYear: 20 });
  assert.notEqual(instanceState(a), first);
  a.setTime({ ageYears: 5, dayOfYear: 183 });
  assert.equal(instanceState(a), first);
  const stats = a.stats();
  assert.equal(stats.drawCalls, 3);
  assert.equal(stats.visibleHeads, stats.visibleFlowers + stats.visibleFlowerBuds + stats.visibleFadedHeads + stats.visibleSeedHeads);
  assert.ok(a.reviewFocus('head'));
  for (const plant of [a, b, c]) plant.dispose();
  a.dispose();
});
