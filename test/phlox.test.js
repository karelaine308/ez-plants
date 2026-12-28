import assert from 'node:assert/strict';
import test from 'node:test';

import * as publicApi from '../src/lib/index.js';
import { Phlox } from '../src/lib/plants/phlox/phlox.js';
import { CARD_CELL_COUNT, createCardGeometry, createShootGeometry } from '../src/lib/plants/phlox/geometry.js';
import { createPhloxModel, evaluatePhloxModel } from '../src/lib/plants/phlox/model.js';
import { SUBULATA_PROFILE } from '../src/lib/plants/phlox/subulata.js';

const IN = 0.0254;
const PEAK = SUBULATA_PROFILE.calendar.floweringPeak;
const AGES = [0, 1, 2, 3, 5, 8];
const SEEDS = Array.from({ length: 8 }, (_, i) => `seed-${i}`);
const median = (values) => [...values].sort((a, b) => a - b)[values.length >> 1];
const models = new Map();
const evaluate = (seed, ageYears, dayOfYear) => {
  if (!models.has(seed)) models.set(seed, createPhloxModel({ seed, profile: SUBULATA_PROFILE }));
  return evaluatePhloxModel(models.get(seed), { ageYears, dayOfYear });
};
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

test('the profile is exported and keeps colours and peak day', () => {
  assert.equal(SUBULATA_PROFILE.species, 'Phlox subulata');
  assert.equal(SUBULATA_PROFILE.leaf.leafLitterDecomposition, 'slow');
  assert.equal(PEAK, 112);
  assert.ok(SUBULATA_PROFILE.colours.petal && SUBULATA_PROFILE.colours.eye && SUBULATA_PROFILE.colours.leafSummer);
  assert.strictEqual(publicApi.Phlox, Phlox);
  assert.strictEqual(publicApi.SUBULATA_PROFILE, SUBULATA_PROFILE);
});

test('size by age follows the approved plan', () => {
  const plan = { 0: [3, 2], 1: [8, 3], 2: [12, 4], 3: [16, 4], 5: [20, 4.5], 8: [24, 4.5] };
  for (const age of AGES) {
    const all = SEEDS.map((seed) => evaluate(seed, age, PEAK).dimensions);
    assert.ok(Math.abs(median(all.map((d) => d.spreadM)) / IN - plan[age][0]) < 0.01, `width at ${age}`);
    assert.ok(Math.abs(median(all.map((d) => d.heightM)) / IN - plan[age][1]) < 0.35, `height at ${age}: ${median(all.map((d) => d.heightM)) / IN}`);
  }
});

test('the plug has no flowers on any day, and nothing blooms in summer, autumn or winter', () => {
  for (let day = 1; day <= 365; day += 4) assert.equal(evaluate('seed-0', 0, day).flowers.length, 0);
  for (const age of [1, 3, 5, 8]) {
    for (let day = 1; day <= 365; day += 1) {
      if (day >= 83 && day <= 150) continue;
      assert.equal(evaluate('seed-1', age, day).stats.visibleFlowers, 0, `age ${age} day ${day}`);
    }
  }
});

test('at peak at least 9 in 10 flowers are open', () => {
  for (const seed of SEEDS) {
    for (const age of [1, 2, 3, 5, 8]) {
      const s = evaluate(seed, age, PEAK);
      const open = s.flowers.filter((f) => f.stage === 'open').length;
      const buds = s.flowers.filter((f) => f.stage === 'bud').length;
      assert.ok(open / (open + buds) >= 0.9, `${seed} age ${age}: ${open}/${open + buds}`);
    }
  }
});

test('the season runs from late March into late May', () => {
  const open = (day) => evaluate('seed-2', 5, day).stats.visibleFlowers;
  assert.ok(open(88) > 0);
  assert.ok(open(141) > 0.05 * open(PEAK));
  assert.equal(open(150), 0);
});

test('flowers go bud, opening, open, faded in order', () => {
  const order = ['bud', 'opening', 'open', 'faded'];
  const last = new Map();
  for (let day = 60; day <= 165; day += 1) {
    for (const f of evaluate('seed-3', 5, day).flowers) {
      const index = order.indexOf(f.stage);
      const before = last.get(f.id) ?? index;
      assert.ok(index === before || index === before + 1, `${f.id} ${order[before]} -> ${f.stage}`);
      last.set(f.id, index);
    }
  }
});

test('clusters sit on their stalk tips and flowers stay near their cluster', () => {
  for (const age of [1, 3, 5, 8]) {
    for (let day = 70; day <= 160; day += 6) {
      const s = evaluate('seed-4', age, day);
      const axes = new Map(s.axes.map((a) => [a.id, a]));
      const heads = new Map(s.heads.map((h) => [h.id, h]));
      for (const h of s.heads) assert.ok(dist(axes.get(h.axisId).points.at(-1), h.position) < 1e-9);
      for (const f of s.flowers) assert.ok(dist(heads.get(f.headId).position, f.position) < 0.022);
    }
  }
});

test('flower width is 1/2 to 3/4 in', () => {
  for (const f of evaluate('seed-0', 5, PEAK).flowers) assert.ok(f.diameterM >= 0.5 * IN && f.diameterM <= 0.76 * IN);
});

test('the mat stands clear of a bed surface half an inch up at every age and season', () => {
  for (const age of AGES) {
    for (let day = 10; day <= 365; day += 25) {
      const s = evaluate('seed-5', age, day);
      const tops = s.leaves.map((l) => l.tip.y).sort((a, b) => a - b);
      assert.ok(tops[Math.floor(tops.length * 0.05)] > 0.5 * IN, `age ${age} day ${day}`);
      for (const l of s.leaves) assert.ok(l.position.y > 0.004);
      assert.ok(s.dimensions.heightM > 1.4 * IN);
    }
  }
});

test('the mat is evergreen; winter straw is litter that spring growth hides', () => {
  for (const age of [1, 3, 5, 8]) {
    const winter = evaluate('seed-6', age, 20);
    assert.ok(winter.stats.visibleShoots > 0 && winter.stats.visibleLitterLeaves > 0);
    for (const day of [135, 200, 280]) assert.equal(evaluate('seed-6', age, day).stats.visibleLitterLeaves, 0, `${age} ${day}`);
  }
});

test('fallen leaves only catch on mats 8 years and older', () => {
  assert.equal(evaluate('seed-0', 5, 20).fallen.length, 0);
  assert.ok(evaluate('seed-0', 8, 20).fallen.length > 0);
  assert.ok(evaluate('seed-0', 12, 340).fallen.length > 0);
  assert.equal(evaluate('seed-0', 8, 200).fallen.length, 0);
});

test('cards face up and the shoot fills a unit height', () => {
  const card = createCardGeometry();
  const n = card.getAttribute('normal');
  for (let i = 0; i < n.count; i += 1) assert.ok(n.getY(i) > 0.9);
  const uv = card.getAttribute('uv');
  for (let i = 0; i < uv.count; i += 1) assert.ok(uv.getX(i) >= 0 && uv.getX(i) <= 1 / CARD_CELL_COUNT + 1e-6);
  const shoot = createShootGeometry();
  shoot.computeBoundingBox();
  assert.ok(Math.abs(shoot.boundingBox.max.y - 1) < 1e-6);
  assert.equal(shoot.getAttribute('position').count / 3, 20); // 19 needles by default, and the stem
});

test('same seed, same plant; setTime returns to it; levels and dispose work', () => {
  const a = new Phlox({ seed: 'x', ageYears: 5, dayOfYear: PEAK });
  const b = new Phlox({ seed: 'x', ageYears: 5, dayOfYear: PEAK });
  const first = JSON.stringify(a._snapshot);
  assert.equal(first, JSON.stringify(b._snapshot));
  for (const age of [0, 1, 8, 20]) {
    for (let day = 1; day <= 365; day += 9) a.setTime({ ageYears: age, dayOfYear: day });
  }
  a.setTime({ ageYears: 5, dayOfYear: PEAK });
  assert.equal(JSON.stringify(a._snapshot), first);
  assert.equal(a.stats().drawCalls, 2);
  for (const level of [1, 2, 0]) a.setLevel(level);
  assert.ok(a.stats().visibleFlowers > 0);
  a.dispose();
  a.dispose();
  b.dispose();
});
