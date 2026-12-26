import assert from 'node:assert/strict';
import test from 'node:test';

import * as THREE from 'three';

import * as publicApi from '../src/lib/index.js';
import { Antennaria } from '../src/lib/plants/antennaria/antennaria.js';
import { HEAD_DRAWN_DIAMETER_M, createPussytoesHeadGeometry } from '../src/lib/plants/antennaria/geometry.js';
import { createNeglectaModel, evaluateNeglectaModel } from '../src/lib/plants/antennaria/model.js';
import { NEGLECTA_PROFILE } from '../src/lib/plants/antennaria/neglecta.js';

const IN = 0.0254;
const PEAK_DAY = 110;
const SEEDS = Array.from({ length: 12 }, (_, i) => `seed-${i}`);
const median = (values) => [...values].sort((a, b) => a - b)[values.length >> 1];
const models = new Map();
const evaluate = (seed, ageYears, dayOfYear) => {
  if (!models.has(seed)) models.set(seed, createNeglectaModel({ seed }));
  return evaluateNeglectaModel(models.get(seed), { ageYears, dayOfYear });
};
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

test('the profile is a herbaceous female plant and is exported', () => {
  assert.equal(NEGLECTA_PROFILE.species, 'Antennaria neglecta');
  assert.equal(NEGLECTA_PROFILE.sex, 'female');
  assert.equal(NEGLECTA_PROFILE.leaf.leafLitterDecomposition, 'slow');
  assert.strictEqual(publicApi.Antennaria, Antennaria);
  assert.strictEqual(publicApi.NEGLECTA_PROFILE, NEGLECTA_PROFILE);
});

test('age 0 is a 1 in plug with no stalks, flowers or seed heads on any day', () => {
  for (const seed of SEEDS.slice(0, 3)) {
    for (let day = 1; day <= 365; day += 5) {
      const s = evaluate(seed, 0, day);
      assert.equal(s.stats.visibleHeads + s.stats.visibleStems, 0);
      assert.equal(s.stats.visibleBasalLeaves + s.stats.visibleLitterLeaves, 18);
      assert.ok(s.dimensions.heightM < 1.3 * IN);
    }
  }
});

test('counts, width and height follow the approved plan by age', () => {
  const plan = [[1, 2, 8, 5, 5], [2, 5, 20, 6, 7], [3, 10, 50, 7, 9], [5, 18, 90, 7, 12]];
  for (const [age, stalks, heads, heightIn, widthIn] of plan) {
    const all = SEEDS.map((seed) => evaluate(seed, age, PEAK_DAY));
    const mid = (f) => median(all.map(f));
    assert.ok(Math.abs(mid((e) => e.stats.visibleStems) - stalks) <= Math.max(1, stalks * 0.15), `stalks at ${age}`);
    assert.ok(Math.abs(mid((e) => e.stats.visibleHeads) - heads) <= heads * 0.2, `heads at ${age}`);
    assert.ok(Math.abs(mid((e) => e.dimensions.heightM) / IN - heightIn) < 0.6, `height at ${age}`);
    assert.ok(Math.abs(mid((e) => e.dimensions.spreadM) / IN - widthIn) < 1.3, `width at ${age}`);
  }
});

test('seed stalks are taller than bloom stalks and gone by mid-July', () => {
  const bloom = evaluate('seed-0', 5, PEAK_DAY).dimensions.heightM;
  const seeding = evaluate('seed-0', 5, 148).dimensions.heightM;
  assert.ok(seeding > bloom + 2 * IN && seeding < 11 * IN);
  for (const age of [1, 3, 5, 8]) {
    for (let day = 196; day <= 365; day += 7) {
      const s = evaluate('seed-0', age, day).stats;
      assert.equal(s.visibleStems + s.visibleHeads, 0, `age ${age} day ${day}`);
    }
  }
});

test('every head sits on the tip of its own side branch, at every age and day', () => {
  for (const seed of SEEDS.slice(0, 2)) {
    for (const age of [1, 2, 3, 5, 8]) {
      for (let day = 80; day <= 200; day += 6) {
        const s = evaluate(seed, age, day);
        const axes = new Map(s.axes.map((a) => [a.id, a]));
        for (const head of s.heads) assert.ok(dist(axes.get(head.axisId).points.at(-1), head.position) < 1e-9);
        for (const a of s.axes.filter((x) => x.kind === 'pedicel')) {
          assert.ok(dist(a.points[0], axes.get(`${a.stalkId}:axis:main`).points.at(-1)) < 1e-9);
        }
      }
    }
  }
});

test('at peak at least 9 in 10 heads are fully open', () => {
  for (const seed of SEEDS) {
    for (const age of [1, 2, 3, 5, 8]) {
      const e = evaluate(seed, age, PEAK_DAY);
      const open = e.heads.filter((h) => h.stage === 'open').length;
      assert.ok(open >= 0.9 * e.heads.length, `${seed} age ${age}: ${open}/${e.heads.length}`);
    }
  }
});

test('flowers only in April and May; heads pass through every stage in order', () => {
  const order = ['bud', 'opening', 'open', 'faded', 'seed', 'spent'];
  const last = new Map();
  for (let day = 1; day <= 365; day += 1) {
    const e = evaluate('seed-1', 5, day);
    if (e.stats.visibleFlowers > 0) assert.ok(day >= 91 && day <= 151, `flowers on day ${day}`);
    for (const h of e.heads) {
      const index = order.indexOf(h.stage);
      const before = last.get(h.id) ?? index;
      assert.ok(index === before || index === before + 1, `${h.id} ${order[before]} -> ${h.stage}`);
      last.set(h.id, index);
    }
  }
  assert.ok(evaluate('seed-1', 5, 135).stats.visibleFlowers > 0, 'a few late heads');
});

test('the season tail reaches iNaturalist week 21 and ends there, with a full peak', () => {
  for (const seed of SEEDS) {
    for (const age of [1, 2, 3, 5, 8]) {
      const open = (day) => evaluate(seed, age, day).stats.visibleFlowers;
      const peak = open(PEAK_DAY);
      // Week 21 is days 141 to 147: at least a tenth of the peak is still open.
      assert.ok(open(141) >= 0.1 * peak && open(144) >= 0.1 * peak, `${seed} age ${age}: ${open(144)}/${peak}`);
      assert.equal(open(148), 0, `${seed} age ${age}: flowers past the tail`);
    }
  }
});

test('rosettes, runners and stalks rest on the soil at every age and season', () => {
  for (const age of [0, 1, 3, 5, 8]) {
    for (let day = 5; day <= 365; day += 10) {
      const s = evaluate('seed-3', age, day);
      for (const leaf of s.leaves.filter((l) => l.kind === 'basal')) {
        assert.ok(leaf.position.y >= 0 && leaf.position.y <= 0.0011, `${leaf.id} at ${leaf.position.y}`);
        assert.ok(leaf.direction.y >= 0);
      }
      for (const a of s.axes) {
        if (a.kind === 'stolon') assert.ok(a.points.every((p) => p.y <= 0.0007));
        if (a.kind === 'main') assert.equal(a.root.y, 0);
      }
    }
  }
});

test('no part of a leaf card is drawn under the soil', () => {
  for (const age of [0, 5]) {
    for (const day of [20, 110, 210]) {
      const plant = new Antennaria({ seed: 'x', ageYears: age, dayOfYear: day });
      let mesh;
      plant.traverse((object) => {
        if (object.isInstancedMesh && /Leaves/.test(object.name)) mesh = object;
      });
      const position = mesh.geometry.attributes.position;
      const matrix = new THREE.Matrix4();
      const vertex = new THREE.Vector3();
      for (let i = 0; i < mesh.count; i += 1) {
        mesh.getMatrixAt(i, matrix);
        for (let k = 0; k < position.count; k += 1) {
          assert.ok(vertex.fromBufferAttribute(position, k).applyMatrix4(matrix).y > -0.0005, `age ${age} day ${day} leaf ${i}`);
        }
      }
      plant.dispose();
    }
  }
});

test('open heads are oval, about 1/4 in wide by 3/8 in long', () => {
  for (const h of evaluate('seed-2', 5, PEAK_DAY).heads.filter((x) => x.stage === 'open')) {
    assert.ok(h.diameterM >= 0.21 * IN && h.diameterM <= 0.29 * IN, String(h.diameterM / IN));
  }
  const geometry = createPussytoesHeadGeometry();
  geometry.computeBoundingBox();
  // The open head is the cup and brush; the puff is the seed stage's own shape.
  const position = geometry.getAttribute('position');
  const puff = geometry.getAttribute('magnusHead');
  let width = 0;
  let length = 0;
  for (let i = 0; i < position.count; i += 1) {
    if (puff.getX(i) > 0) continue;
    width = Math.max(width, 2 * Math.hypot(position.getX(i), position.getZ(i)));
    length = Math.max(length, position.getY(i));
  }
  assert.ok(Math.abs(width - HEAD_DRAWN_DIAMETER_M) < 0.0002, String(width));
  assert.ok(length / width > 1.4 && length / width < 1.7, String(length / width));
});

test('winter keeps a low mat with litter; old leaves and litter go at emergence', () => {
  for (const age of [1, 3, 5]) {
    const winter = evaluate('seed-0', age, 20);
    assert.ok(winter.stats.visibleBasalLeaves > 0 && winter.stats.visibleLitterLeaves > 0);
    for (const leaf of winter.leaves) assert.ok(leaf.position.y < 0.02);
    assert.ok(winter.dimensions.heightM < 1.5 * IN);
    for (const day of [101, 107, 130]) {
      const after = evaluate('seed-0', age, day);
      if (day >= 107) {
        assert.equal(after.stats.visibleLitterLeaves, 0);
        assert.ok(after.leaves.every((l) => !l.id.endsWith(':old')));
      }
      assert.ok(after.stats.visibleBasalLeaves > 0);
    }
  }
});

test('stalks lean outward in their own directions', () => {
  const mains = evaluate('seed-0', 5, PEAK_DAY).axes.filter((a) => a.kind === 'main');
  const azimuths = mains.map((a) => Math.atan2(a.points.at(-1).z - a.root.z, a.points.at(-1).x - a.root.x));
  const resultant = Math.hypot(
    azimuths.reduce((s, a) => s + Math.cos(a), 0),
    azimuths.reduce((s, a) => s + Math.sin(a), 0),
  ) / azimuths.length;
  assert.ok(resultant < 0.5, String(resultant));
});

test('same seed, same plant; setTime returns to it; dispose is repeatable', () => {
  const a = new Antennaria({ seed: 'x', ageYears: 5, dayOfYear: PEAK_DAY });
  const b = new Antennaria({ seed: 'x', ageYears: 5, dayOfYear: PEAK_DAY });
  const first = JSON.stringify(a._snapshot);
  assert.equal(first, JSON.stringify(b._snapshot));
  for (const age of [0, 1, 8, 20]) {
    for (let day = 1; day <= 365; day += 9) a.setTime({ ageYears: age, dayOfYear: day });
  }
  a.setTime({ ageYears: 5, dayOfYear: PEAK_DAY });
  assert.equal(JSON.stringify(a._snapshot), first);
  assert.ok(a.stats().visibleFlowers > 0);
  a.dispose();
  a.dispose();
  b.dispose();
});
