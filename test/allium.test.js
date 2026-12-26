import assert from 'node:assert/strict';
import test from 'node:test';

import * as publicApi from '../src/lib/index.js';
import { CERNUUM_PROFILE, CERNUUM_RENDER_ASSUMPTIONS, CERNUUM_SOURCES } from '../src/lib/plants/allium/cernuum.js';
import { createOnionFlowerGeometry } from '../src/lib/plants/allium/geometry.js';
import { createCernuumModel, evaluateCernuumModel } from '../src/lib/plants/allium/model.js';
import { Allium } from '../src/lib/plants/allium/allium.js';

const SEEDS = Array.from({ length: 24 }, (_, i) => `seed-${i}`);
const PEAK_DAY = 213;
const INCH = 0.0254;
const median = (values) => [...values].sort((a, b) => a - b)[values.length >> 1];
const models = new Map();
const evaluate = (seed, ageYears, dayOfYear) => {
  if (!models.has(seed)) models.set(seed, createCernuumModel({ seed }));
  return evaluateCernuumModel(models.get(seed), { ageYears, dayOfYear });
};

function instanceState(plant) {
  const out = [];
  plant.traverse((o) => {
    if (o.isInstancedMesh) out.push([o.name, o.count, Array.from(o.instanceMatrix.array.slice(0, o.count * 16))]);
  });
  return JSON.stringify(out.sort((a, b) => a[0].localeCompare(b[0])));
}

test('the profile is species-level, herbaceous, sourced and exported', () => {
  assert.equal(CERNUUM_PROFILE.species, 'Allium cernuum');
  assert.equal(CERNUUM_PROFILE.architecture.woody, false);
  assert.equal(CERNUUM_PROFILE.leaf.leafLitterDecomposition, 'slow');
  assert.ok(CERNUUM_RENDER_ASSUMPTIONS.some((line) => /leafLitterDecomposition: slow/.test(line)));
  assert.ok(Object.keys(CERNUUM_SOURCES).length >= 5);
  assert.strictEqual(publicApi.Allium, Allium);
  assert.strictEqual(publicApi.CERNUUM_PROFILE, CERNUUM_PROFILE);
});

test('stalk counts follow the owner by age and never thin', () => {
  const expected = { 0: [0, 0], 1: [1, 1], 2: [2, 4], 3: [6, 10], 5: [15, 23] };
  for (const [age, [low, high]] of Object.entries(expected)) {
    const counts = SEEDS.map((seed) => evaluate(seed, Number(age), PEAK_DAY).stats.visibleHeads);
    for (const count of counts) assert.ok(count >= low && count <= high, `age ${age}: ${count}`);
  }
  assert.equal(median(SEEDS.map((s) => evaluate(s, 5, PEAK_DAY).stats.visibleHeads)), 19);
  for (const seed of SEEDS.slice(0, 6)) {
    assert.equal(evaluate(seed, 12, PEAK_DAY).stats.visibleHeads, evaluate(seed, 5, PEAK_DAY).stats.visibleHeads);
  }
});

test('height grows to 15 in at age 5, and the clump stays near its width', () => {
  const heights = [4, 11, 13, 14, 14.5, 15];
  for (const seed of SEEDS.slice(0, 8)) {
    heights.forEach((inches, age) => {
      const { dimensions } = evaluate(seed, age, PEAK_DAY);
      assert.ok(Math.abs(dimensions.heightM / INCH - inches) < 0.5, `age ${age}: ${dimensions.heightM / INCH} in`);
    });
    const mature = evaluate(seed, 5, PEAK_DAY).dimensions;
    assert.ok(mature.spreadM / INCH > 8 && mature.spreadM / INCH < 14, `${mature.spreadM / INCH}`);
  }
});

test('at the peak at least 9 in 10 umbels have open flowers, from age 1', () => {
  for (const seed of SEEDS) {
    for (const age of [1, 2, 3, 5]) {
      const { stats } = evaluate(seed, age, PEAK_DAY);
      assert.ok(stats.visibleOpenHeads / stats.visibleHeads >= 0.9, `${seed} age ${age}: ${stats.visibleOpenHeads}/${stats.visibleHeads}`);
    }
  }
});

test('bloom runs mid June to early September, and age 0 never flowers', () => {
  for (const seed of SEEDS.slice(0, 8)) {
    const flowering = [];
    for (let day = 1; day <= 365; day += 1) {
      assert.equal(evaluate(seed, 0, day).stats.visibleHeads, 0);
      if (evaluate(seed, 5, day).stats.visibleFlowers > 0) flowering.push(day);
    }
    assert.ok(flowering[0] >= 164 && flowering[0] <= 170, `first ${flowering[0]}`);
    assert.ok(flowering.at(-1) >= 246 && flowering.at(-1) <= 258, `last ${flowering.at(-1)}`);
  }
});

test('an umbel passes bud, opening, open, fading and seed, with capsules turned up', () => {
  const stages = [];
  for (let day = 150; day <= 300; day += 1) {
    const head = evaluate('seed-1', 5, day).heads.find((h) => h.id.endsWith('scape:00:head'));
    if (head && stages.at(-1) !== head.stage) stages.push(head.stage);
  }
  assert.deepEqual(stages, ['spathe', 'bud', 'opening', 'open', 'faded', 'seed']);
  const down = evaluate('seed-1', 5, PEAK_DAY).florets;
  const up = evaluate('seed-1', 5, 290).florets;
  assert.ok(down.reduce((t, f) => t + f.direction.y, 0) < 0);
  assert.ok(up.every((f) => f.direction.y > 0.5));
});

test('every umbel hangs at the tip of its own hooked stalk at every age and day', () => {
  for (const age of [1, 2, 3, 5]) {
    for (let day = 1; day <= 365; day += 5) {
      const snapshot = evaluate('seed-3', age, day);
      const axes = new Map(snapshot.axes.map((a) => [a.id, a]));
      for (const head of snapshot.heads) {
        const points = axes.get(head.axisId).points;
        const tip = points.at(-1);
        assert.ok(Math.hypot(head.position.x - tip.x, head.position.y - tip.y, head.position.z - tip.z) < 0.002);
        // A bud hangs from a tight crook.
        if (head.stage === 'spathe') assert.ok(head.direction.y < -0.8, `${head.direction.y}`);
        for (const floret of snapshot.florets) {
          if (floret.headId === head.id) assert.deepEqual(floret.position, head.position);
        }
      }
    }
  }
});

test('stalks bend smoothly, more sharply near the head, and open heads differ', () => {
  const headings = [];
  for (const seed of SEEDS.slice(0, 8)) {
    for (const day of [172, PEAK_DAY, 20]) {
      for (const axis of evaluate(seed, 5, day).axes) {
        const turns = [];
        const along = (i) => {
          const [a, b] = [axis.points[i], axis.points[i + 1]];
          const length = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
          return [(b.x - a.x) / length, (b.y - a.y) / length, (b.z - a.z) / length];
        };
        for (let i = 1; i < axis.points.length - 1; i += 1) {
          const [a, b] = [along(i - 1), along(i)];
          turns.push(Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));
        }
        assert.ok(Math.max(...turns) < 0.6, `kink of ${Math.max(...turns)}`);
        if (day === PEAK_DAY) headings.push(along(axis.points.length - 2)[1]);
      }
    }
  }
  assert.ok(headings.some((y) => y > 0), 'some open heads stand only loosely bent');
  assert.ok(headings.filter((y) => y < -0.5).length > headings.length / 4, 'many stay hooked');
});

test('stalks fan out in their own directions, with no whole-clump lean', () => {
  const { axes } = evaluate('seed-0', 5, PEAK_DAY);
  let x = 0;
  let z = 0;
  for (const axis of axes) {
    const top = axis.points[3];
    const dx = top.x - axis.root.x;
    const dz = top.z - axis.root.z;
    assert.ok(Math.atan2(Math.hypot(dx, dz), top.y) < (20 * Math.PI) / 180);
    const length = Math.hypot(dx, dz) || 1;
    x += dx / length;
    z += dz / length;
  }
  assert.ok(Math.hypot(x, z) / axes.length < 0.45);
});

test('winter keeps dry seed heads, a partly green tuft and litter until spring', () => {
  for (const seed of SEEDS.slice(0, 6)) {
    const winter = evaluate(seed, 5, 20);
    assert.ok(winter.stats.visibleSeedHeads > 8);
    assert.ok(winter.leaves.some((l) => !l.litter));
    assert.ok(winter.stats.visibleLitterLeaves > 40);
    for (const leaf of winter.leaves) assert.ok(leaf.position.y + leaf.direction.y * leaf.lengthM < 0.11);
    assert.equal(evaluate(seed, 5, 100).stats.visibleStems, 0, 'cut back by April');
    assert.ok(evaluate(seed, 5, 70).stats.visibleStems > 0 || evaluate(seed, 5, 60).stats.visibleStems > 0);
    assert.equal(evaluate(seed, 5, 135).stats.visibleLitterLeaves, 0, 'old litter gone after emergence');
    assert.ok(evaluate(seed, 0, 20).stats.visibleLeaves > 0);
  }
});

test('the plug is 14 leaves and a mature clump 110', () => {
  assert.equal(evaluate('seed-0', 0, 170).stats.visibleLeaves, 14);
  const mature = evaluate('seed-0', 5, 170);
  assert.equal(mature.leaves.filter((l) => !l.litter).length, 110);
});

test('the flower mesh carries the morph attributes and an umbel is 1.5 to 2 in wide', () => {
  const geometry = createOnionFlowerGeometry();
  for (const name of ['position', 'normal', 'color', 'magnusRay', 'magnusHead', 'onionPart']) {
    assert.ok(geometry.getAttribute(name), name);
  }
  geometry.dispose();
  const snapshot = evaluate('seed-0', 5, PEAK_DAY);
  const widths = snapshot.heads.filter((h) => h.openFlowers > 0).map((head) => {
    const tips = snapshot.florets.filter((f) => f.headId === head.id)
      .map((f) => Math.hypot(f.tip.x - head.position.x, f.tip.z - head.position.z));
    return (2 * Math.max(...tips)) / INCH;
  });
  assert.ok(median(widths) >= 1.5 && median(widths) <= 2, `${median(widths)}`);
});

test('the same seed gives the same plant, day changes move it, and dispose works', () => {
  const a = new Allium({ seed: 'same', ageYears: 5, dayOfYear: PEAK_DAY });
  const b = new Allium({ seed: 'same', ageYears: 5, dayOfYear: PEAK_DAY });
  assert.equal(instanceState(a), instanceState(b));
  assert.equal(a.stats().drawCalls, 3);
  const peak = instanceState(a);
  for (let age = 0; age <= 8; age += 1) {
    for (let day = 1; day <= 365; day += 14) a.setTime({ ageYears: age, dayOfYear: day });
  }
  a.setTime({ ageYears: 5, dayOfYear: PEAK_DAY });
  assert.equal(instanceState(a), peak);
  a.setLevel(2);
  assert.ok(a.stats().visibleHeads > 0);
  assert.ok(a.reviewFocus('head'));
  a.dispose();
  b.dispose();
});
