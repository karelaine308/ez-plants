import assert from 'node:assert/strict';
import test from 'node:test';

import * as THREE from 'three';

import * as publicApi from '../src/lib/index.js';
import { DIPHYLLUM_PROFILE, DIPHYLLUM_RENDER_ASSUMPTIONS, DIPHYLLUM_SOURCES } from '../src/lib/plants/stylophorum/diphyllum.js';
import { createPoppyHeadGeometry, FLOWER_DRAWN_DIAMETER_M, leafVertices } from '../src/lib/plants/stylophorum/geometry.js';
import { createDiphyllumModel, evaluateDiphyllumModel } from '../src/lib/plants/stylophorum/model.js';
import { Stylophorum } from '../src/lib/plants/stylophorum/stylophorum.js';

const IN = 0.0254;
const sampleWidth = (age) => {
  const anchors = DIPHYLLUM_PROFILE.architecture.widthAnchorsM;
  return [...anchors].reverse().find(([at]) => at <= age)[1];
};
const SEEDS = Array.from({ length: 40 }, (_, i) => `seed-${i}`);
const PEAK = 110;
const median = (values) => [...values].sort((a, b) => a - b)[values.length >> 1];
const models = new Map();
const evaluate = (seed, ageYears, dayOfYear) => {
  if (!models.has(seed)) models.set(seed, createDiphyllumModel({ seed }));
  return evaluateDiphyllumModel(models.get(seed), { ageYears, dayOfYear });
};

function instanceState(plant) {
  const out = [];
  plant.traverse((o) => {
    if (o.isInstancedMesh) out.push([o.name, o.count, Array.from(o.instanceMatrix.array.slice(0, o.count * 16))]);
  });
  return JSON.stringify(out.sort((a, b) => a[0].localeCompare(b[0])));
}

test('the profile is species-level, herbaceous, sourced and exported', () => {
  assert.equal(DIPHYLLUM_PROFILE.species, 'Stylophorum diphyllum');
  assert.equal(DIPHYLLUM_PROFILE.architecture.woody, false);
  assert.equal(DIPHYLLUM_PROFILE.leaf.leafLitterDecomposition, 'slow');
  assert.ok(DIPHYLLUM_RENDER_ASSUMPTIONS.some((l) => /leafLitterDecomposition: slow/.test(l)));
  assert.strictEqual(publicApi.Stylophorum, Stylophorum);
  assert.strictEqual(publicApi.DIPHYLLUM_PROFILE, DIPHYLLUM_PROFILE);
  for (const [key, source] of Object.entries(DIPHYLLUM_SOURCES)) {
    if (source.url) assert.match(source.url, /^https:\/\//);
    assert.ok(source.supports.length > 30, key);
  }
});

test('age 0 is a 5 leaf plug that never blooms', () => {
  for (const seed of SEEDS.slice(0, 4)) {
    for (let day = 1; day <= 365; day += 5) {
      const e = evaluate(seed, 0, day);
      assert.equal(e.stats.visibleHeads, 0);
      assert.equal(e.stats.visibleStems, 0);
    }
    const e = evaluate(seed, 0, PEAK);
    assert.equal(e.stats.visibleBasalLeaves, 5);
    assert.ok(e.dimensions.heightM > 3 * IN && e.dimensions.heightM < 4.6 * IN, `${e.dimensions.heightM / IN}`);
    assert.ok(e.dimensions.spreadM > 5 * IN && e.dimensions.spreadM < 7 * IN);
  }
});

test('stems, open flowers, height and width follow the age table', () => {
  const table = { 1: [2, 3, 9, 9.5], 2: [4, 7, 10.5, 12], 3: [6, 10, 11.5, 13.5], 5: [8, 14, 12, 14] };
  for (const [age, [stems, open, height, width]] of Object.entries(table)) {
    const all = SEEDS.map((seed) => evaluate(seed, Number(age), PEAK));
    assert.ok(Math.abs(median(all.map((e) => e.stats.visibleStems)) - stems) <= 1, `stems at ${age}`);
    assert.ok(Math.abs(median(all.map((e) => e.stats.visibleFlowers)) - open) <= 1, `open at ${age}`);
    assert.ok(Math.abs(median(all.map((e) => e.dimensions.heightM)) / IN - height) < 1, `height at ${age}`);
    assert.ok(Math.abs(median(all.map((e) => e.dimensions.spreadM)) / IN - width) < 1, `width at ${age}`);
  }
  for (const seed of SEEDS) {
    const n = evaluate(seed, 5, PEAK).stats.visibleFlowers;
    assert.ok(n >= 11 && n <= 17, `${seed} ${n}`);
  }
});

test('the peak day holds at least 9 in 10 of the highest daily open count', () => {
  for (const seed of SEEDS) {
    for (const age of [1, 2, 3, 5, 8]) {
      let most = 0;
      for (let day = 1; day <= 365; day += 1) most = Math.max(most, evaluate(seed, age, day).stats.visibleFlowers);
      assert.ok(evaluate(seed, age, PEAK).stats.visibleFlowers >= 0.9 * most, `${seed} age ${age}`);
    }
  }
});

test('flowers from late March to the end of May only, with buds and pods beside them', () => {
  for (const seed of SEEDS) {
    const days = [];
    for (let day = 1; day <= 365; day += 1) if (evaluate(seed, 5, day).stats.visibleFlowers > 0) days.push(day);
    assert.ok(days[0] >= 82 && days[0] <= 90, `first ${days[0]}`);
    assert.ok(days.at(-1) <= 151, `last ${days.at(-1)}`);
    const peak = evaluate(seed, 5, PEAK).stats;
    assert.ok(peak.visibleBuds > 0 && peak.visibleCapsules > 0);
    assert.ok(evaluate(seed, 5, 140).stats.visibleCapsules > peak.visibleCapsules);
  }
});

test('open flowers week by week: build up in April, peak near day 110, a May tail, none from June', () => {
  const week = (first) => {
    let sum = 0;
    for (const seed of SEEDS) for (let d = first; d < first + 7; d += 1) sum += evaluate(seed, 5, d).stats.visibleFlowers;
    return sum / (7 * SEEDS.length);
  };
  const peak = week(106);
  assert.ok(week(99) > 0.35 * peak, 'early April');
  assert.ok(week(120) > 0.3 * peak, 'first week of May');
  assert.ok(week(134) > 0.18 * peak, 'mid May');
  assert.ok(week(120) < 0.7 * peak && week(148) < 0.1 * peak && week(155) === 0);
});

test('nothing reaches far past the mature radius on any day of the year', () => {
  const limit = 1.25 * DIPHYLLUM_PROFILE.architecture.matureRadiusM;
  for (const seed of SEEDS.slice(0, 4)) {
    const model = createDiphyllumModel({ seed });
    for (const age of [0, 1, 2, 3, 5, 8]) {
      for (let day = 1; day <= 365; day += 3) {
        const plant = evaluateDiphyllumModel(model, { ageYears: age, dayOfYear: day });
        const out = (p) => Math.hypot(p.x, p.z);
        for (const axis of plant.axes) for (const p of axis.points) assert.ok(out(p) <= limit, `${axis.id} age ${age} day ${day}`);
        for (const head of plant.heads) assert.ok(out(head.position) <= limit, `${head.id} age ${age} day ${day}`);
        assert.ok(plant.dimensions.radiusM <= limit, `leaf reach ${plant.dimensions.radiusM} age ${age} day ${day}`);
      }
    }
  }
});

test('fallen leaves stay within the footprint, on short stalks', () => {
  for (const seed of SEEDS.slice(0, 6)) {
    for (const age of [0, 1, 2, 5, 8]) {
      for (const day of [1, 20, 60, 320, 340, 365]) {
        const plant = evaluate(seed, age, day);
        const radius = sampleWidth(age) / 2;
        const litter = plant.leaves.filter((l) => l.litter);
        for (const leaf of litter) {
          const tipX = leaf.position.x + leaf.direction.x * leaf.lengthM;
          const tipZ = leaf.position.z + leaf.direction.z * leaf.lengthM;
          assert.ok(Math.hypot(tipX, tipZ) <= radius * 1.1 && Math.hypot(leaf.position.x, leaf.position.z) <= radius * 1.1, `${leaf.id} age ${age} day ${day}`);
          assert.ok(leaf.lengthM <= 0.1 && leaf.stemLeaf && leaf.position.y < 0.05);
        }
      }
    }
  }
});

test('fallen leaves lie on the ground: the drawn vertices, not just the origins', () => {
  for (const seed of SEEDS.slice(0, 6)) {
    for (const age of [0, 1, 2, 3, 4, 5]) {
      for (const day of [1, 20, 65, 290, 340, 365]) {
        for (const leaf of evaluate(seed, age, day).leaves) {
          const ys = leafVertices(leaf).map((v) => v.y);
          const low = Math.min(...ys);
          if (leaf.litter) {
            assert.ok(low > -0.001 && low < 0.003 && Math.max(...ys) < 0.02, `${leaf.id} age ${age} day ${day}: ${low} to ${Math.max(...ys)}`);
          } else if (leaf.winter) {
            // Rooted at the crown, at ground level.
            assert.ok(leaf.position.y <= 0.005 && Math.hypot(leaf.position.x, leaf.position.z) <= 0.01 && low <= 0.005, `${leaf.id} age ${age} day ${day}`);
          }
        }
      }
    }
  }
});

test('flower stems stand in June, lean in July and are gone by August', () => {
  const tilt = (e) => {
    const points = e.axes.find((a) => a.kind === 'main').points;
    const a = points.at(-2);
    const b = points.at(-1);
    return Math.atan2(Math.hypot(b.x - a.x, b.z - a.z), b.y - a.y);
  };
  const june = evaluate('s', 5, 175);
  assert.ok(june.stats.visibleStems >= 6 && tilt(june) < 0.6);
  assert.ok(tilt(evaluate('s', 5, 200)) > tilt(june) + 0.5);
  assert.equal(evaluate('s', 5, 214).stats.visibleStems, 0);
});

test('every flower, bud and pod sits on the tip of its stalk', () => {
  for (const seed of SEEDS.slice(0, 3)) {
    for (const age of [1, 3, 5]) {
      for (let day = 70; day <= 200; day += 5) {
        const e = evaluate(seed, age, day);
        const axes = new Map(e.axes.map((a) => [a.id, a]));
        for (const head of e.heads) assert.deepEqual(head.position, axes.get(head.axisId).points.at(-1));
      }
    }
  }
});

test('winter keeps low leaves and litter; old ones are gone after emergence', () => {
  for (const age of [0, 1, 5]) {
    const winter = evaluate('w', age, 20);
    assert.ok(winter.stats.visibleBasalLeaves >= 2 && winter.stats.visibleLitterLeaves >= 2);
    assert.equal(winter.stats.visibleStems, 0);
    assert.ok(winter.dimensions.heightM < 3 * IN, `${winter.dimensions.heightM / IN}`);
    const spring = evaluate('w', age, 91);
    assert.equal(spring.stats.visibleLitterLeaves, 0);
    assert.ok(!spring.leaves.some((l) => l.winter));
  }
  assert.ok(evaluate('w', 5, 190).stats.visibleBasalLeaves >= 24);
  assert.ok(evaluate('w', 5, 340).stats.visibleLitterLeaves > 10);
});

test('flower width is 1.6 to 1.9 in and the drawn geometry matches', () => {
  for (const head of evaluate('h', 5, PEAK).heads) {
    assert.ok(head.flowerDiameterM >= 1.6 * IN - 1e-6 && head.flowerDiameterM <= 1.9 * IN + 1e-6);
  }
  const geometry = createPoppyHeadGeometry();
  const position = geometry.attributes.position;
  const part = geometry.attributes.poppyPart;
  let reach = 0;
  for (let i = 0; i < position.count; i += 1) {
    if (part.getX(i) === 0) reach = Math.max(reach, Math.hypot(position.getX(i), position.getZ(i)));
  }
  assert.ok(Math.abs(reach * 2 - FLOWER_DRAWN_DIAMETER_M) < 0.004, `${reach * 2}`);
  geometry.dispose();
});

test('the same seed gives the same plant, and dispose works', () => {
  const a = new Stylophorum({ seed: 7, ageYears: 5, dayOfYear: PEAK });
  const b = new Stylophorum({ seed: 7, ageYears: 5, dayOfYear: PEAK });
  assert.equal(instanceState(a), instanceState(b));
  a.setTime({ ageYears: 2, dayOfYear: 300 });
  a.setTime({ ageYears: 5, dayOfYear: PEAK });
  assert.equal(instanceState(a), instanceState(b));
  assert.equal(a.stats().drawCalls, 3);
  assert.ok(a.stats().visibleFlowers > 0 && a.stats().dimensions.heightM > 0.27);
  assert.ok(a instanceof THREE.Group);
  a.dispose();
  b.dispose();
});
