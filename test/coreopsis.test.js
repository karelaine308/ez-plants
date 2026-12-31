import assert from 'node:assert/strict';
import test from 'node:test';

import * as publicApi from '../src/lib/index.js';
import { Coreopsis } from '../src/lib/plants/coreopsis/coreopsis.js';
import { createCoreopsisHeadGeometry, createCoreopsisHeadTexture } from '../src/lib/plants/coreopsis/geometry.js';
import { LANCEOLATA_PROFILE, LANCEOLATA_SOURCES } from '../src/lib/plants/coreopsis/lanceolata.js';

const SEEDS = Array.from({ length: 24 }, (_, i) => `seed-${i}`);
const PEAK = LANCEOLATA_PROFILE.flowering.peakDay;

function read(seed, ageYears, dayOfYear, pick = (p) => p.stats()) {
  const plant = new Coreopsis({ seed, ageYears, dayOfYear });
  const result = pick(plant);
  plant.dispose();
  return result;
}
const stats = (seed, age, day) => read(seed, age, day);
const snapshot = (seed, age, day) => read(seed, age, day, (p) => p._snapshot);
const median = (values) => [...values].sort((a, b) => a - b)[values.length >> 1];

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
  assert.equal(LANCEOLATA_PROFILE.species, 'Coreopsis lanceolata');
  assert.equal(LANCEOLATA_PROFILE.architecture.woody, false);
  assert.equal(PEAK, 160);
  assert.strictEqual(publicApi.Coreopsis, Coreopsis);
  for (const source of Object.values(LANCEOLATA_SOURCES)) {
    assert.match(source.url, /^https:\/\//);
    assert.ok(source.supports.length > 30);
  }
});

test('age 0 is a plug: a tuft of leaves with no stems and no heads all year', () => {
  for (const seed of SEEDS.slice(0, 4)) {
    for (const day of [20, 120, PEAK, 240, 340]) {
      const s = stats(seed, 0, day);
      assert.equal(s.visibleStems + s.visibleHeads, 0);
      assert.ok(s.visibleBasalLeaves >= 12);
    }
    const s = stats(seed, 0, PEAK);
    assert.ok(s.dimensions.heightM > 0.07 && s.dimensions.heightM < 0.13);
  }
});

test('heads per clump at the peak follow the owner figures', () => {
  for (const [age, expected] of [[1, 15], [2, 80], [3, 90], [5, 60]]) {
    const counts = SEEDS.map((seed) => stats(seed, age, PEAK).visibleHeads);
    assert.ok(Math.abs(median(counts) - expected) <= expected * 0.07, `age ${age}: ${median(counts)}`);
  }
});

test('at the peak at least 9 in 10 heads are fully open', () => {
  for (const age of [1, 2, 3, 5]) {
    for (const seed of SEEDS) {
      const snap = snapshot(seed, age, PEAK);
      const open = snap.heads.filter((h) => h.stage === 'open').length;
      assert.ok(open / snap.heads.length >= 0.9, `${seed} age ${age}: ${open}/${snap.heads.length}`);
    }
  }
});

test('the mature clump is about 1 ft 6 in by 1 ft 6 in with most leaves in the lower half', () => {
  for (const age of [3, 5]) {
    const all = SEEDS.map((seed) => snapshot(seed, age, PEAK));
    assert.ok(Math.abs(median(all.map((s) => s.dimensions.heightM)) - 0.46) < 0.015);
    assert.ok(Math.abs(median(all.map((s) => s.dimensions.spreadM)) - 0.46) < 0.02);
    for (const { dimensions: d, leaves, heads } of all) {
      // Upper leaf tips reach about three quarters of the way up.
      assert.ok(d.leafTopM / d.heightM <= 0.82, String(d.leafTopM / d.heightM));
      assert.ok(leaves.filter((l) => l.position.y < d.heightM / 2).length >= 0.8 * leaves.length);
      // A loose mound, not one flat crown.
      const y = heads.map((h) => h.position.y / d.heightM).sort((a, b) => a - b);
      assert.ok(y[y.length >> 3] < 0.62 && y[(y.length * 7) >> 3] > 0.78);
    }
  }
});

test('bloom builds in May, stays full to late June, thins in July, strays in August', () => {
  const open = (day) => median(SEEDS.map((seed) => stats(seed, 3, day).visibleFlowers));
  assert.equal(open(125), 0);
  assert.ok(open(147) >= 55, `late May ${open(147)}`);
  assert.ok(open(175) >= 45, `late June ${open(175)}`);
  assert.ok(open(196) >= 10 && open(196) <= 45, `mid July ${open(196)}`);
  assert.ok(open(222) >= 1 && open(222) <= 8, `August ${open(222)}`);
  assert.equal(open(250), 0);
});

test('every head stands on the tip of its own stalk at every age and day', () => {
  for (const age of [1, 3, 5]) {
    for (let day = 5; day <= 365; day += 9) {
      const snap = snapshot('seed-1', age, day);
      const axes = new Map(snap.axes.map((a) => [a.id, a]));
      for (const head of snap.heads) {
        assert.deepEqual(head.position, axes.get(head.axisId).points.at(-1), `${age}/${day} ${head.id}`);
      }
      // And every stalk starts on its own stem.
      for (const axis of snap.axes.filter((a) => a.kind === 'stalk')) {
        const parent = axes.get(axis.parentAxisId).points[axis.parentPointIndex];
        const base = axis.points[0];
        assert.ok(Math.hypot(base.x - parent.x, base.y - parent.y, base.z - parent.z) < 1e-9);
      }
    }
  }
});

test('brown cups stand through winter over a low rosette and litter; new growth replaces them', () => {
  for (const seed of SEEDS.slice(0, 6)) {
    const winter = stats(seed, 3, 20);
    assert.ok(winter.visibleSeedHeads >= 25 && winter.visibleSeedHeads <= 80, String(winter.visibleSeedHeads));
    assert.ok(winter.visibleBasalLeaves >= 20 && winter.visibleLitterLeaves > 20);
    assert.ok(snapshot(seed, 3, 20).leaves.every((l) => l.position.y < 0.03));
    const emerging = stats(seed, 3, 75);
    assert.equal(emerging.visibleStems, 0, 'old stalks are cut back');
    assert.ok(emerging.visibleLitterLeaves > 0 && emerging.visibleLeaves > 20);
    const spring = stats(seed, 3, 105);
    assert.equal(spring.visibleLitterLeaves, 0);
    assert.ok(spring.visibleBasalLeaves > 40);
  }
});

test('nothing is deadheaded: every head of the season stays as a seed cup', () => {
  const s = stats('seed-2', 3, 280);
  assert.equal(s.visibleSeedHeads, s.visibleHeads);
  assert.ok(s.visibleHeads > 110);
});

test('the head is 1.5 to 2 in across and its rays differ from one another', () => {
  const colours = LANCEOLATA_PROFILE.head.colours;
  const geometry = createCoreopsisHeadGeometry({ colours });
  for (const seed of SEEDS.slice(0, 4)) {
    for (const head of snapshot(seed, 3, PEAK).heads) {
      const drawn = geometry.userData.drawnDiameterM * head.headScale;
      assert.ok(drawn >= 0.037 && drawn <= 0.052, String(drawn));
    }
  }
  // Tip of each ray: the midpoint of its two outermost card corners.
  const { position, magnusRay } = geometry.attributes;
  const radius = (i) => Math.hypot(position.getX(i), position.getZ(i));
  const rays = [];
  for (let i = 0; i < position.count; i += 1) if (magnusRay.getX(i) > 0) rays.push(i);
  const widths = [];
  for (let ray = 0; ray < 8; ray += 1) {
    const [a, b] = rays.slice(ray * 6 + 4, ray * 6 + 6);
    widths.push(Math.hypot(position.getX(a) - position.getX(b), position.getZ(a) - position.getZ(b)));
    assert.ok(radius(a) > 0.017);
  }
  assert.ok(Math.max(...widths) / Math.min(...widths) > 1.2, 'broad and narrower rays');
  geometry.dispose();
});

test('the head plate has soft edges and both ends of the alpha range', () => {
  const texture = createCoreopsisHeadTexture();
  const { data, width, height } = texture.image;
  assert.ok(width / 4 >= 192 && height >= 192);
  let clear = 0;
  let soft = 0;
  let solid = 0;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] === 0) clear += 1;
    else if (data[i] === 255) solid += 1;
    else soft += 1;
  }
  assert.ok(clear > 0 && solid > 0 && soft > 500);
  texture.dispose();
});

test('the same seed gives the same plant, setTime is reversible and dispose works', () => {
  const a = new Coreopsis({ seed: 'x', ageYears: 3, dayOfYear: PEAK });
  const b = new Coreopsis({ seed: 'x', ageYears: 3, dayOfYear: PEAK });
  const c = new Coreopsis({ seed: 'y', ageYears: 3, dayOfYear: PEAK });
  const first = instanceState(a);
  assert.equal(first, instanceState(b));
  assert.notEqual(first, instanceState(c));
  a.setTime({ ageYears: 1, dayOfYear: 20 });
  assert.notEqual(instanceState(a), first);
  a.setTime({ ageYears: 3, dayOfYear: PEAK });
  assert.equal(instanceState(a), first);
  for (const p of [a, b, c]) p.dispose();
});

test('the pools hold everything every age and day asks for', () => {
  const plant = new Coreopsis({ seed: 'pool', ageYears: 0, dayOfYear: 1 });
  for (let age = 0; age <= 6; age += 1) {
    for (let day = 1; day <= 365; day += 7) {
      plant.setTime({ ageYears: age, dayOfYear: day });
      assert.equal(plant.stats().visibleLeaves, plant._snapshot.leaves.length, `${age}/${day}`);
      assert.equal(plant.stats().visibleHeads, plant._snapshot.heads.length, `${age}/${day}`);
    }
  }
  plant.dispose();
});

test('close views exist for the head', () => {
  const plant = new Coreopsis({ seed: 'x', ageYears: 3, dayOfYear: PEAK });
  for (const view of ['head', 'head-top', 'head-side']) {
    assert.equal(plant.reviewFocus(view).target.length, 3);
  }
  plant.dispose();
});
