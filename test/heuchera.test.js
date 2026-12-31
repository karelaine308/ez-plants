import assert from 'node:assert/strict';
import test from 'node:test';

import * as publicApi from '../src/lib/index.js';
import { AMERICANA_PROFILE, AMERICANA_SOURCES } from '../src/lib/plants/heuchera/americana.js';
import { createAlumrootFlowerGeometry, createAlumrootLeafPlate, FLOWER_UNIT_LENGTH_M } from '../src/lib/plants/heuchera/geometry.js';
import { createAmericanaModel, evaluateAmericanaModel } from '../src/lib/plants/heuchera/model.js';
import { Heuchera } from '../src/lib/plants/heuchera/heuchera.js';

const SEEDS = Array.from({ length: 12 }, (_, i) => `seed-${i}`);
const PEAK_DAY = 152;
const models = new Map();
const evaluate = (seed, ageYears, dayOfYear) => {
  if (!models.has(seed)) models.set(seed, createAmericanaModel({ seed }));
  return evaluateAmericanaModel(models.get(seed), { ageYears, dayOfYear });
};
const median = (v) => [...v].sort((a, b) => a - b)[v.length >> 1];

function instanceState(plant) {
  const out = [];
  plant.traverse((o) => {
    if (o.isInstancedMesh) out.push([o.name, o.count, Array.from(o.instanceMatrix.array.slice(0, o.count * 16))]);
  });
  return JSON.stringify(out.sort((a, b) => a[0].localeCompare(b[0])));
}

test('the profile is species-level, sourced and exported', () => {
  assert.equal(AMERICANA_PROFILE.species, 'Heuchera americana');
  assert.equal(AMERICANA_PROFILE.cultivar, 'Species');
  assert.equal(AMERICANA_PROFILE.leaf.leafLitterDecomposition, 'slow');
  assert.strictEqual(publicApi.Heuchera, Heuchera);
  for (const source of Object.values(AMERICANA_SOURCES)) assert.match(source.url, /^https:\/\//);
});

test('age 0 is a plug of 14 to 20 leaves about 3 to 6 in, and never blooms', () => {
  for (const seed of SEEDS.slice(0, 4)) {
    for (let day = 1; day <= 365; day += 5) {
      const e = evaluate(seed, 0, day);
      assert.equal(e.stats.visibleStems, 0);
      assert.equal(e.flowers.length, 0);
      assert.ok(e.stats.visibleLeaves >= 14 && e.stats.visibleLeaves <= 20, `day ${day}: ${e.stats.visibleLeaves}`);
      // In leaf it stands a few inches; flattened in winter it is lower.
      const floor = day > 100 && day < 300 ? 0.06 : 0.02;
      assert.ok(e.dimensions.heightM > floor && e.dimensions.heightM < 0.15, `day ${day} height ${e.dimensions.heightM}`);
    }
  }
});

test('stalks by age are the owner\'s ranges and mature height is about 2 ft', () => {
  const ranges = { 1: [3, 6], 2: [8, 15], 3: [15, 20], 5: [18, 22], 8: [18, 22] };
  for (const seed of SEEDS) {
    let previous = 0;
    for (const [age, [lo, hi]] of Object.entries(ranges)) {
      const e = evaluate(seed, Number(age), PEAK_DAY);
      assert.ok(e.stats.visibleStems >= lo && e.stats.visibleStems <= hi, `age ${age} ${seed}: ${e.stats.visibleStems}`);
      assert.ok(e.stats.visibleStems >= previous);
      previous = e.stats.visibleStems;
    }
    const mature = evaluate(seed, 5, PEAK_DAY).dimensions;
    assert.ok(mature.heightM > 0.57 && mature.heightM < 0.66, `height ${mature.heightM}`);
    assert.ok(mature.spreadM > 0.34 && mature.spreadM < 0.48, `spread ${mature.spreadM}`);
  }
});

test('at peak 9 in 10 stalks flower, each with about two thirds of its flowers open', () => {
  for (const age of [2, 3, 5]) {
    for (const seed of SEEDS) {
      const e = evaluate(seed, age, PEAK_DAY);
      assert.ok(e.stats.floweringStalks >= 0.9 * e.stats.visibleStems, `${seed} age ${age}`);
      const share = e.stats.visibleFlowers / e.flowers.length;
      assert.ok(share > 0.56 && share < 0.74, `${seed} age ${age}: open share ${share}`);
      assert.ok(e.stats.visibleFlowerBuds > 0 && e.stats.visibleGreenCapsules > 0);
    }
  }
});

test('bloom is May and June only', () => {
  const open = (seed, day) => evaluate(seed, 5, day).stats.visibleFlowers;
  for (const seed of SEEDS) {
    for (let day = 1; day < 121; day += 3) assert.equal(open(seed, day), 0, `day ${day}`);
    for (let day = 182; day <= 365; day += 3) assert.equal(open(seed, day), 0, `day ${day}`);
  }
  assert.ok(median(SEEDS.map((s) => open(s, 135))) > 0);
  assert.ok(SEEDS.some((s) => open(s, 176) > 0), 'a tail into late June');
});

test('each flower goes bud, open, green capsule, brown capsule, and is 4.0 to 4.5 mm', () => {
  const model = createAmericanaModel({ seed: 'stages' });
  const seen = new Map();
  for (let day = 110; day <= 230; day += 1) {
    for (const f of evaluateAmericanaModel(model, { ageYears: 5, dayOfYear: day }).flowers) {
      const list = seen.get(f.id) ?? [];
      if (list.at(-1) !== f.stage) list.push(f.stage);
      seen.set(f.id, list);
      if (f.stage === 'open') assert.ok(f.lengthM >= 0.004 && f.lengthM <= 0.0045, `${f.lengthM}`);
      assert.ok(f.lengthM <= 0.0045);
    }
  }
  const order = ['bud', 'open', 'capsule-green', 'capsule-brown'];
  for (const [id, list] of seen) assert.deepEqual(list, order.slice(0, list.length), id);
  const geometry = createAlumrootFlowerGeometry();
  assert.ok(Math.abs(FLOWER_UNIT_LENGTH_M - 0.0043) < 1e-9);
  geometry.dispose();
});

test('every flower sits on its branch and every spray head on its stalk tip', () => {
  for (const seed of SEEDS.slice(0, 3)) {
    for (const age of [1, 3, 5]) {
      for (let day = 1; day <= 365; day += 7) {
        const e = evaluate(seed, age, day);
        const axes = new Map(e.axes.map((a) => [a.id, a]));
        for (const head of e.heads) {
          const tip = axes.get(head.axisId).points.at(-1);
          assert.ok(Math.hypot(head.position.x - tip.x, head.position.y - tip.y, head.position.z - tip.z) < 1e-9);
        }
        for (const f of e.flowers) {
          const p = axes.get(f.axisId).points;
          const gaps = p.slice(1).map((b, k) => {
          const a = p[k];
          const ab = new Array(3).fill(0).map((_, i) => b[['x', 'y', 'z'][i]] - a[['x', 'y', 'z'][i]]);
          const ap = [f.position.x - a.x, f.position.y - a.y, f.position.z - a.z];
          const t = Math.max(0, Math.min(1, (ab[0] * ap[0] + ab[1] * ap[1] + ab[2] * ap[2]) / (ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2)));
          return Math.hypot(ap[0] - ab[0] * t, ap[1] - ab[1] * t, ap[2] - ab[2] * t);
          });
          assert.ok(Math.min(...gaps) < 1e-9, f.id);
        }
      }
    }
  }
});

test('there are leaves in every season at every age; winter is low, litter goes after emergence', () => {
  for (const age of [0, 1, 2, 3, 5, 8]) {
    for (let day = 1; day <= 365; day += 4) assert.ok(evaluate('seed-1', age, day).stats.visibleLeaves > 0, `age ${age} day ${day}`);
  }
  for (const age of [1, 3, 5]) {
    const e = evaluate('seed-2', age, 20);
    assert.ok(e.stats.visibleBasalLeaves > 0 && e.stats.visibleLitterLeaves > 0);
    for (const leaf of e.leaves) {
      assert.ok(leaf.position.y < 0.08, `winter leaf at ${leaf.position.y}`);
      if (leaf.litter) assert.ok(leaf.position.y < 0.006 && Math.abs(leaf.direction.y) < 1e-9);
    }
    const kept = e.stats.visibleBasalLeaves / e.stats.visibleLeaves;
    assert.ok(kept > 0.45 && kept < 0.72, `winter share kept ${kept}`);
  }
  for (const seed of SEEDS.slice(0, 6)) {
    for (const day of [136, 150]) {
      const e = evaluate(seed, 4, day);
      assert.equal(e.stats.visibleLitterLeaves, 0);
      assert.ok(e.leaves.every((l) => !l.id.includes(':old')));
    }
  }
});

test('old stalks stand through winter and are cut in March; new stalks rise from late April', () => {
  assert.ok(evaluate('seed-1', 5, 20).stats.visibleStems > 10);
  assert.equal(evaluate('seed-1', 5, 80).stats.visibleStems, 0);
  assert.equal(evaluate('seed-1', 5, 90).stats.visibleStems, 0);
  assert.ok(evaluate('seed-1', 5, 128).stats.visibleStems > 10);
  assert.equal(evaluate('seed-1', 1, 20).stats.visibleStems, 0, 'age 0 had no stalks to stand');
  assert.ok(evaluate('seed-1', 5, 20).flowers.every((f) => f.stage === 'capsule-brown'));
});

test('stalks fan outward each its own way, gently', () => {
  const e = evaluate('seed-3', 5, PEAK_DAY);
  assert.ok(e.lean.maxTipDegrees < 18);
  const az = e.axes.filter((a) => a.kind === 'main').map((a) => Math.atan2(a.points.at(-1).z - a.root.z, a.points.at(-1).x - a.root.x));
  assert.ok(Math.hypot(az.reduce((s, z) => s + Math.cos(z), 0), az.reduce((s, z) => s + Math.sin(z), 0)) / az.length < 0.45);
});

test('the same seed gives the same plant; setTime reproduces A-B-A without overflow; dispose twice', () => {
  const a = new Heuchera({ seed: 'x', ageYears: 5, dayOfYear: PEAK_DAY });
  const b = new Heuchera({ seed: 'x', ageYears: 5, dayOfYear: PEAK_DAY });
  const c = new Heuchera({ seed: 'y', ageYears: 5, dayOfYear: PEAK_DAY });
  const first = instanceState(a);
  assert.equal(first, instanceState(b));
  assert.notEqual(first, instanceState(c));
  for (const age of [0, 1, 2, 3, 5, 8, 20]) {
    for (let day = 1; day <= 365; day += 9) {
      a.setTime({ ageYears: age, dayOfYear: day });
      assert.ok(a.stats().drawCalls <= 3);
    }
  }
  a.setTime({ ageYears: 5, dayOfYear: PEAK_DAY });
  assert.equal(instanceState(a), first);
  const stats = a.stats();
  for (const key of ['visibleHeads', 'visibleFlowers', 'visibleBuds', 'visibleCapsules', 'visibleStems', 'visibleLeaves', 'visibleSeedHeads', 'visibleLitterLeaves']) {
    assert.equal(typeof stats[key], 'number', key);
  }
  assert.ok(a._snapshot.leaves.every((l) => l.position && l.direction));
  for (const kind of ['leaf', 'stalk', 'flower']) assert.ok(a.reviewFocus(kind), kind);
  for (const p of [a, b, c]) p.dispose();
  a.dispose();
});

test('the leaf plate has a lobed, notched, anti-aliased outline with silver patches', () => {
  const plate = createAlumrootLeafPlate();
  const { width, height, data } = plate.image;
  assert.ok(width >= 192 && height >= 192);
  const alpha = (x, y) => data[(y * width + x) * 4 + 3];
  // Below the attachment point the sinus separates two basal lobes.
  const row = Math.floor(height * 0.12);
  assert.ok(alpha(Math.floor(width / 2), row) < 128, 'notch at the stalk');
  assert.ok(alpha(Math.floor(width * 0.36), row) > 128 && alpha(Math.floor(width * 0.64), row) > 128, 'basal lobes');
  let partial = 0;
  for (let x = 0; x < width; x += 1) {
    const a = alpha(x, Math.floor(height / 2));
    if (a > 10 && a < 245) partial += 1;
  }
  assert.ok(partial >= 2);
  plate.dispose();
});
