import assert from 'node:assert/strict';
import test from 'node:test';

import * as publicApi from '../src/lib/index.js';
import { Fulgida } from '../src/lib/plants/fulgida/fulgida.js';
import { createFulgidaHeadGeometry } from '../src/lib/plants/fulgida/geometry.js';
import { createFulgidaModel, evaluateFulgidaModel } from '../src/lib/plants/fulgida/model.js';
import { FULGIDA_PROFILE, FULGIDA_SOURCES } from '../src/lib/plants/fulgida/orange.js';

const SEEDS = Array.from({ length: 24 }, (_, i) => `seed-${i}`);
const MODELS = new Map(SEEDS.map((seed) => [seed, createFulgidaModel(FULGIDA_PROFILE, { seed, maxYears: 8 })]));
const evaluate = (seed, ageYears, dayOfYear) => evaluateFulgidaModel(MODELS.get(seed), { ageYears, dayOfYear });
const calendar = FULGIDA_PROFILE.calendar;
const AGES = [0, 1, 2, 3, 5, 8];
const DAYS = [20, 85, 110, 130, 150, 170, 180, 200, 222, 240, 260, 285, 310, 340];
const INCH = 0.0254;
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
  assert.equal(FULGIDA_PROFILE.species, 'Rudbeckia fulgida');
  assert.equal(FULGIDA_PROFILE.cultivar, 'Species');
  assert.equal(FULGIDA_PROFILE.architecture.woody, false);
  assert.strictEqual(publicApi.Fulgida, Fulgida);
  assert.strictEqual(publicApi.FULGIDA_PROFILE, FULGIDA_PROFILE);
  for (const source of Object.values(FULGIDA_SOURCES)) {
    assert.match(source.url, /^https:\/\//);
    assert.ok(source.supports.length > 20);
  }
});

test('the drawn head is 2 to 2.5 inches across, with a low small dome', () => {
  const geometry = createFulgidaHeadGeometry({ ...FULGIDA_PROFILE.head });
  const position = geometry.getAttribute('position');
  const part = geometry.getAttribute('headPart');
  let reach = 0;
  let dome = 0;
  for (let i = 0; i < position.count; i += 1) {
    if (part.getX(i) === 0) reach = Math.max(reach, Math.hypot(position.getX(i), position.getZ(i)));
    if (part.getX(i) === 1) dome = Math.max(dome, position.getY(i));
  }
  // Seeds scale a head by 0.9 to 1.06.
  assert.ok(2 * reach * 0.9 >= 2 * INCH && 2 * reach * 1.06 <= 2.5 * INCH, `${(2 * reach) / INCH} in`);
  assert.ok(Math.abs((2 * FULGIDA_PROFILE.head.diskRadiusM) / INCH - 0.5) < 0.02);
  assert.ok(Math.abs(dome / INCH - 0.27) < 0.02, `dome ${dome / INCH} in`);
  geometry.dispose();
});

test('every head sits on the tip of its axis at every age and day', () => {
  for (const seed of SEEDS.slice(0, 6)) {
    for (const age of AGES) {
      for (const day of DAYS) {
        const { heads, axes } = evaluate(seed, age, day);
        const byId = new Map(axes.map((a) => [a.id, a]));
        for (const head of heads) {
          const axis = byId.get(head.axisId);
          assert.ok(axis, `${head.id} has no axis on day ${day}`);
          assert.ok(distance(head.position, axis.points.at(-1)) < 1e-9);
        }
        for (const axis of axes.filter((a) => a.kind === 'lateral')) {
          assert.ok(distance(axis.points[0], byId.get(axis.parentAxisId).points[axis.parentPointIndex]) < 1e-9);
        }
      }
    }
  }
});

test('age 0 grows from a 2 in seedling to an 8 in rosette, with no stems or heads', () => {
  const size = (seed, day) => evaluate(seed, 0, day).dimensions;
  const leaves = (seed, day) => evaluate(seed, 0, day).stats.visibleBasalLeaves;
  for (const seed of SEEDS) {
    for (const day of DAYS) {
      const { stats } = evaluate(seed, 0, day);
      assert.equal(stats.visibleStems, 0);
      assert.equal(stats.visibleHeads, 0);
    }
    for (const day of [15, 91]) {
      assert.ok(Math.abs(size(seed, day).spreadM / INCH - 2) < 0.5, `${size(seed, day).spreadM / INCH} in wide`);
      assert.ok(Math.abs(size(seed, day).heightM / INCH - 1) < 0.35, `${size(seed, day).heightM / INCH} in tall`);
      assert.ok(leaves(seed, day) >= 4 && leaves(seed, day) <= 6);
    }
    assert.ok(Math.abs(size(seed, 270).spreadM / INCH - 8) < 1, `${size(seed, 270).spreadM / INCH} in wide`);
    assert.ok(Math.abs(size(seed, 270).heightM / INCH - 4) < 0.8, `${size(seed, 270).heightM / INCH} in tall`);
    assert.ok(leaves(seed, 270) >= 10 && leaves(seed, 270) <= 20);
    let last = { spreadM: 0, heightM: 0, count: 0 };
    for (let day = 91; day <= 265; day += 3) {
      const now = { ...size(seed, day), count: leaves(seed, day) };
      assert.ok(now.spreadM >= last.spreadM - 0.003 && now.heightM >= last.heightM - 0.003 && now.count >= last.count, `day ${day}`);
      last = now;
    }
  }
});

test('the first winter carries into the second spring with no jump or shrink', () => {
  for (const seed of SEEDS) {
    const rosette = (age, day) => evaluate(seed, age, day).leaves.filter((l) => l.kind === 'basal');
    assert.deepEqual(rosette(1, 1), rosette(0, 365));
    const fall = evaluate(seed, 0, 365).dimensions.spreadM;
    let last = fall;
    for (let day = 1; day <= calendar.stemElongationStart; day += 2) {
      const spread = 2 * Math.max(...rosette(1, day).map((l) => Math.hypot(l.position.x + l.direction.x * l.lengthM, l.position.z + l.direction.z * l.lengthM)));
      assert.ok(spread >= fall * 0.9, `day ${day}: ${spread / INCH} in after ${fall / INCH} in`);
      assert.ok(spread - last <= 0.04, `day ${day} jumps ${(spread - last) / INCH} in`);
      last = spread;
    }
  }
});

test('stems and heads by age follow the approved table', () => {
  const rows = { 1: [2, 4, 10, 14], 2: [5, 8, 24, 32], 3: [7, 11, 36, 48], 5: [9, 14, 25, 75] };
  for (const [age, [fewStems, manyStems, fewHeads, manyHeads]] of Object.entries(rows)) {
    for (const seed of SEEDS) {
      const { stats } = evaluate(seed, Number(age), 222);
      assert.ok(stats.visibleStems >= fewStems && stats.visibleStems <= manyStems, `${seed} age ${age} stems ${stats.visibleStems}`);
      assert.ok(stats.visibleHeads >= fewHeads && stats.visibleHeads <= manyHeads, `${seed} age ${age} heads ${stats.visibleHeads}`);
    }
  }
  const heads = median(SEEDS.map((seed) => evaluate(seed, 5, 222).stats.visibleHeads));
  assert.ok(heads >= 38 && heads <= 62, `median heads ${heads}`);
});

test('mature height averages 2 ft 6 in (2 to 3 ft) and width stays 2 to 2 ft 6 in', () => {
  const plants = SEEDS.map((seed) => evaluate(seed, 5, 222).dimensions);
  const feet = plants.map((d) => d.heightM / 0.3048);
  assert.ok(median(feet) > 2.3 && median(feet) < 2.75, `median ${median(feet)}`);
  for (const height of feet) assert.ok(height >= 1.95 && height <= 3.02, `${height} ft`);
  for (const { spreadM } of plants) assert.ok(spreadM >= 24 * INCH && spreadM <= 30 * INCH, `${spreadM / INCH} in`);
});

test('at peak at least nine heads in ten are fully open', () => {
  for (const seed of SEEDS) {
    for (const age of [1, 2, 3, 5, 8]) {
      const { heads, stats } = evaluate(seed, age, calendar.floweringPeak);
      const open = heads.filter((h) => h.stage === 'open' && h.rayLength >= 0.99).length;
      assert.ok(open / heads.length >= 0.9, `${seed} age ${age}: ${open}/${heads.length}`);
      assert.equal(stats.visibleFlowers, open);
    }
  }
});

test('heads pass through bud, opening, open for 3 weeks or more, fading and seed', () => {
  const stages = new Map();
  for (let day = 150; day <= 300; day += 1) {
    for (const head of evaluate('seed-1', 5, day).heads) {
      const seen = stages.get(head.id) ?? [];
      if (seen.at(-1)?.stage !== head.stage) seen.push({ stage: head.stage, day });
      stages.set(head.id, seen);
    }
  }
  for (const seen of stages.values()) {
    const open = seen.findIndex((s) => s.stage === 'open');
    assert.deepEqual(seen.slice(open - 2, open + 3).map((s) => s.stage), ['bud', 'opening', 'open', 'fading', 'seed']);
    const days = seen[open + 1].day - seen[open].day;
    // Heads open before mid July last longer, up to about six weeks.
    const early = seen[open].day < 196;
    assert.ok(days >= 22 && days <= (early ? 47 : 29), `open ${days} days`);
  }
});

test('about a third of the heads are open by mid July, building from early July', () => {
  const share = (seed, age, day) => {
    const { heads, stats } = evaluate(seed, age, day);
    return stats.visibleFlowers / heads.length;
  };
  for (const seed of SEEDS) {
    for (const age of [1, 2, 3, 5, 8]) {
      assert.ok(share(seed, age, 182) <= 0.12, `${seed} age ${age} day 182: ${share(seed, age, 182)}`);
      assert.ok(share(seed, age, 196) >= 0.25 && share(seed, age, 196) <= 0.46, `${seed} age ${age} day 196: ${share(seed, age, 196)}`);
      let last = 0;
      for (const day of [182, 189, 196, 203, 210, 222]) {
        assert.ok(share(seed, age, day) >= last, `${seed} age ${age} day ${day}`);
        last = share(seed, age, day);
      }
    }
  }
});

test('bloom runs from late June to mid October', () => {
  for (const seed of SEEDS) {
    assert.equal(evaluate(seed, 5, 170).stats.visibleFlowers, 0);
    assert.ok(evaluate(seed, 5, 200).stats.visibleFlowers > 0);
    assert.ok(evaluate(seed, 5, 255).stats.visibleFlowers > 0);
    assert.ok(evaluate(seed, 5, 270).stats.visibleFlowers > 0);
    assert.equal(evaluate(seed, 5, 300).stats.visibleFlowers, 0);
  }
  // A few late heads carry the show into mid October.
  assert.ok(median(SEEDS.map((seed) => evaluate(seed, 5, 280).stats.visibleFlowers)) > 0);
});

test('black seed heads stand through winter and stems are cut back in late March', () => {
  for (const seed of SEEDS) {
    const winter = evaluate(seed, 5, 20).stats;
    // In January the stems standing are the ones grown at age 4.
    assert.ok(winter.visibleStems >= 8 && winter.visibleStems <= 12);
    assert.equal(winter.visibleSeedHeads, winter.visibleHeads);
    assert.ok(winter.visibleHeads > 0);
    assert.equal(evaluate(seed, 5, calendar.cutbackEnd + 2).stats.visibleStems, 0);
  }
});

test('every winter leaf is a low basal leaf or litter, at every age', () => {
  for (const seed of SEEDS) {
    for (const age of AGES) {
      for (const day of [1, 20, 60, 340, 365]) {
        for (const leaf of evaluate(seed, age, day).leaves) {
          assert.ok(leaf.kind !== 'stem', `${leaf.id} is still on a stem on day ${day}`);
          assert.ok(leaf.position.y <= 0.05 && tipOf(leaf) <= 0.1, `${leaf.id} reaches ${tipOf(leaf)}`);
        }
      }
    }
    const { stats } = evaluate(seed, 5, 20);
    assert.ok(stats.visibleBasalLeaves >= 40);
    assert.ok(stats.visibleLitterLeaves > 30);
  }
});

test('litter stays until new growth emerges, then goes', () => {
  assert.equal(FULGIDA_PROFILE.leaf.leafLitterDecomposition, 'slow');
  for (const seed of SEEDS) {
    assert.ok(evaluate(seed, 5, calendar.emergenceStart - 1).stats.visibleLitterLeaves > 30);
    assert.ok(evaluate(seed, 5, calendar.cutbackEnd + 1).stats.visibleBasalLeaves > 0);
    assert.equal(evaluate(seed, 5, calendar.emergenceEnd + 1).stats.visibleLitterLeaves, 0);
  }
});

test('the same seed gives the same plant, setTime reproduces it and dispose is repeatable', () => {
  const a = new Fulgida({ seed: 'x', ageYears: 5, dayOfYear: 222 });
  const b = new Fulgida({ seed: 'x', ageYears: 5, dayOfYear: 222 });
  const c = new Fulgida({ seed: 'y', ageYears: 5, dayOfYear: 222 });
  const first = instanceState(a);
  assert.equal(first, instanceState(b));
  assert.notEqual(first, instanceState(c));
  a.setTime({ ageYears: 2, dayOfYear: 20 });
  assert.notEqual(instanceState(a), first);
  a.setTime({ ageYears: 5, dayOfYear: 222 });
  assert.equal(instanceState(a), first);
  const stats = a.stats();
  assert.equal(stats.drawCalls, 3);
  assert.equal(stats.visibleHeads, stats.visibleFlowers + stats.visibleFlowerBuds + stats.visibleFadedHeads + stats.visibleSeedHeads);
  assert.ok(a.reviewFocus('head'));
  for (const plant of [a, b, c]) plant.dispose();
  a.dispose();
});
