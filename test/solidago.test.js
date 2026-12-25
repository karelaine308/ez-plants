import assert from 'node:assert/strict';
import test from 'node:test';

import * as publicApi from '../src/lib/index.js';
import {
  createGoldenrodClusterTexture,
  createGoldenrodLeafTexture,
  measureClusterHeadWidthM,
} from '../src/lib/plants/solidago/geometry.js';
import {
  createNemoralisModel,
  evaluateNemoralisModel,
  stemCountAtAge,
} from '../src/lib/plants/solidago/model.js';
import {
  NEMORALIS_PROFILE,
  NEMORALIS_RENDER_ASSUMPTIONS,
  NEMORALIS_SOURCES,
} from '../src/lib/plants/solidago/nemoralis.js';
import { Solidago } from '../src/lib/plants/solidago/solidago.js';

const SEEDS = Array.from({ length: 10 }, (_, i) => `seed-${i}`);
const INCH = 0.0254;
const evaluate = (seed, ageYears, dayOfYear) =>
  evaluateNemoralisModel(createNemoralisModel({ seed }), { ageYears, dayOfYear });

function instanceState(plant) {
  const out = [];
  plant.traverse((o) => {
    if (o.isInstancedMesh) {
      out.push([o.name, o.count, Array.from(o.instanceMatrix.array.slice(0, o.count * 16))]);
    }
  });
  return JSON.stringify(out.sort((a, b) => a[0].localeCompare(b[0])));
}

test('the profile is species-level, sourced, exported and says litter decays slowly', () => {
  assert.equal(NEMORALIS_PROFILE.species, 'Solidago nemoralis');
  assert.equal(NEMORALIS_PROFILE.leaf.leafLitterDecomposition, 'slow');
  assert.ok(NEMORALIS_RENDER_ASSUMPTIONS.some((l) => /leafLitterDecomposition: slow/.test(l)));
  assert.strictEqual(publicApi.Solidago, Solidago);
  assert.strictEqual(publicApi.NEMORALIS_PROFILE, NEMORALIS_PROFILE);
  assert.ok(Object.keys(NEMORALIS_SOURCES).length > 3);
});

test('stem counts by age follow the approved steps and the assumed thinning', () => {
  const expected = { 0: 1, 1: 2, 2: 3, 3: 4, 4: 4, 5: 5, 6: 5, 7: 4, 8: 4, 9: 4, 10: 3, 11: 3, 12: 2, 13: 2, 14: 2, 15: 2, 20: 2 };
  for (const [age, n] of Object.entries(expected)) {
    assert.equal(stemCountAtAge(Number(age)), n, `age ${age}`);
  }
  for (const [age, n] of [[1, 2], [3, 4], [5, 5], [8, 4], [12, 2], [20, 2]]) {
    for (const seed of SEEDS.slice(0, 4)) {
      assert.equal(evaluate(seed, age, 255).stats.visibleStems, n, `age ${age}`);
    }
  }
});

test('thinning keeps the outer stems, not the centre', () => {
  const radial = (age) => {
    const e = evaluate('r', age, 255);
    return e.axes
      .filter((a) => a.kind === 'main')
      .map((a) => Math.hypot(a.points[0].x, a.points[0].z));
  };
  const fiveCount = radial(5);
  const twoCount = radial(12);
  assert.equal(twoCount.length, 2);
  assert.ok(Math.min(...twoCount) >= Math.min(...fiveCount) - 1e-9);
  const young = evaluate('r', 5, 255).axes.filter((a) => a.kind === 'main');
  assert.equal(young.length, 5);
});

test('there are never zero stems at the age 5 peak, and none after cutting, then shoots', () => {
  for (const seed of SEEDS) assert.ok(evaluate(seed, 5, 255).stats.visibleStems >= 1);
  assert.equal(evaluate('c', 6, 80).stats.visibleStems, 0);
  assert.ok(evaluate('c', 6, 125).stats.visibleStems >= 1);
});

test('height and spread match the approved plan', () => {
  const heights = SEEDS.map((s) => evaluate(s, 5, 255).dimensions.heightM);
  const mean = heights.reduce((a, b) => a + b, 0) / heights.length;
  assert.ok(mean > 0.49 && mean < 0.57, `mean ${mean}`);
  for (const s of SEEDS) {
    const spread = evaluate(s, 5, 255).dimensions.spreadM;
    assert.ok(spread > 0.3 && spread < 0.61, `spread ${spread}`);
  }
  const h = (age) => evaluate('g', age, 255).dimensions.heightM;
  assert.ok(h(0) < h(1) && h(1) < h(2) && h(2) < h(3) && h(3) < h(5));
});

test('age 0 is a plug that blooms one small panicle later in the season', () => {
  const s = evaluate('z', 0, 263);
  assert.equal(s.stats.visibleStems, 1);
  assert.ok(s.stats.visibleFlowers > 10 && s.stats.visibleFlowers < 80);
  assert.ok(evaluate('z', 0, 120).stats.visibleBasalLeaves >= 14);
  assert.ok(evaluate('z', 0, 20).stats.visibleStems === 0);
});

test('same seed, same plant; a different seed differs', () => {
  const a = new Solidago({ seed: 'x', ageYears: 5, dayOfYear: 255 });
  const b = new Solidago({ seed: 'x', ageYears: 5, dayOfYear: 255 });
  const c = new Solidago({ seed: 'y', ageYears: 5, dayOfYear: 255 });
  assert.equal(instanceState(a), instanceState(b));
  assert.notEqual(instanceState(a), instanceState(c));
  for (const p of [a, b, c]) p.dispose();
});

test('setTime rewrites the pools in place and A-B-A reproduces', () => {
  const plant = new Solidago({ seed: 'x', ageYears: 5, dayOfYear: 255 });
  const first = instanceState(plant);
  const before = [];
  plant.traverse((o) => o.isInstancedMesh && before.push(o));
  plant.setTime({ ageYears: 2, dayOfYear: 20 });
  assert.notEqual(instanceState(plant), first);
  plant.setTime({ ageYears: 5, dayOfYear: 255 });
  assert.equal(instanceState(plant), first);
  const after = [];
  plant.traverse((o) => o.isInstancedMesh && after.push(o));
  assert.deepEqual(after, before);
  plant.dispose();
});

test('snapshot exposes heads, leaves with position and direction, and axes with points', () => {
  const plant = new Solidago({ seed: 'x', ageYears: 5, dayOfYear: 255 });
  const snap = plant._snapshot;
  assert.ok(snap.heads.length > 100);
  assert.ok(snap.leaves.every((l) => l.position && l.direction));
  assert.ok(snap.axes.every((a) => Array.isArray(a.points) && a.points.length > 1));
  const s = plant.stats();
  for (const key of ['visibleHeads', 'visibleFlowers', 'visibleFlowerBuds', 'visibleStems',
    'visibleFadedHeads', 'visibleSeedHeads', 'visibleLeaves', 'visibleLitterLeaves']) {
    assert.equal(typeof s[key], 'number', key);
  }
  plant.dispose();
});

test('every visible head cluster sits at the tip of its axis', () => {
  for (const [age, day] of [[5, 255], [3, 230], [8, 280], [5, 20]]) {
    const e = evaluate('tip', age, day);
    const axes = new Map(e.axes.map((a) => [a.id, a]));
    const heads = e.heads.filter((h) => h.visible);
    assert.ok(heads.length > 0);
    for (const h of heads) {
      const axis = axes.get(h.axisId);
      assert.ok(axis, `axis ${h.axisId}`);
      const tip = axis.points[axis.points.length - 1];
      const d = Math.hypot(h.position.x - tip.x, h.position.y - tip.y, h.position.z - tip.z);
      assert.ok(d < 0.012, `head ${h.id} is ${d} m from its axis tip`);
    }
  }
});

test('the drawn head is 0.2 to 0.3 in across', () => {
  const width = measureClusterHeadWidthM(createGoldenrodClusterTexture());
  assert.ok(width / INCH >= 0.2 && width / INCH <= 0.3, `${(width / INCH).toFixed(3)} in`);
});

test('the leaf plate is the right way up: narrow stalk at the base, tip at the top', () => {
  const tex = createGoldenrodLeafTexture();
  const { data, width, height } = tex.image;
  const span = (y) => {
    let n = 0;
    for (let x = 0; x < width; x += 1) if (data[(y * width + x) * 4 + 3] > 127) n += 1;
    return n;
  };
  // v = 0 is the base. Texture rows may be stored either way up; find which row is v 0.
  const low = span(Math.round(height * 0.05));
  const mid = span(Math.round(height * 0.5));
  const high = span(Math.round(height * 0.95));
  const rowsStartAtBase = !tex.flipY;
  const base = rowsStartAtBase ? low : high;
  const tip = rowsStartAtBase ? high : low;
  assert.ok(base < mid * 0.5, `base ${base} vs middle ${mid}`);
  assert.ok(tip < mid * 0.6, `tip ${tip} vs middle ${mid}`);
});

test('at peak at least nine in ten heads are open, over seeds and ages 2 to 8', () => {
  for (const age of [2, 3, 5, 8]) {
    for (const seed of SEEDS) {
      const s = evaluate(seed, age, 255).stats;
      const share = s.visibleFlowers / (s.visibleFlowers + s.visibleFlowerBuds + s.visibleFadedHeads);
      assert.ok(share >= 0.9, `${seed} age ${age}: ${share.toFixed(3)}`);
    }
  }
  for (const seed of SEEDS) {
    const s = evaluate(seed, 0, 263).stats;
    assert.ok(s.visibleFlowers / (s.visibleFlowers + s.visibleFlowerBuds + s.visibleFadedHeads) >= 0.9);
  }
});

test('heads go bud, opening, open, fading, seed and never open straight to seed', () => {
  const model = createNemoralisModel({ seed: 'stage' });
  const order = ['bud', 'opening', 'open', 'fading', 'seed'];
  const last = new Map();
  const seen = new Set();
  for (let day = 150; day <= 345; day += 1) {
    for (const h of evaluateNemoralisModel(model, { ageYears: 5, dayOfYear: day }).heads) {
      if (!h.visible) continue;
      seen.add(h.stage);
      const rank = order.indexOf(h.stage);
      if (rank < 0) continue;
      const prev = last.get(h.id);
      if (prev !== undefined) {
        assert.ok(rank >= prev, `${h.id} went ${order[prev]} to ${h.stage} on day ${day}`);
        assert.ok(!(prev === 2 && rank === 4), `${h.id} went open straight to seed on day ${day}`);
      }
      last.set(h.id, rank);
    }
  }
  for (const stage of order) assert.ok(seen.has(stage), `never saw ${stage}`);
});

test('bloom begins in mid August and the last heads go by about 10 November', () => {
  const model = createNemoralisModel({ seed: 'span' });
  const open = (day) => evaluateNemoralisModel(model, { ageYears: 5, dayOfYear: day }).stats.visibleFlowers;
  assert.equal(open(215), 0);
  assert.ok(open(240) > 100);
  // The tail is a small share of late heads with long open periods: at least a
  // tenth of the peak is still open in the week ending 10 November (day 314).
  const peak = Math.max(...Array.from({ length: 40 }, (_, i) => open(235 + i)));
  const lastWeek = Array.from({ length: 7 }, (_, i) => open(308 + i)).reduce((a, b) => a + b, 0) / 7;
  assert.ok(lastWeek >= 0.1 * peak, `last week ${lastWeek} of peak ${peak}`);
  assert.ok(open(290) > 0.1 * peak);
  assert.equal(open(335), 0);
});

test('day 20 is a standing winter stand over low brown litter', () => {
  const e = evaluate('w', 5, 20);
  assert.ok(e.stats.visibleStems >= 1);
  assert.ok(e.stats.visibleSeedHeads > 0);
  assert.equal(e.stats.visibleFlowers, 0);
  const litter = e.leaves.filter((l) => l.visible && l.litter);
  assert.ok(litter.length > 50);
  for (const l of litter) assert.ok(l.position.y < 0.08, `litter at ${l.position.y}`);
  const green = e.leaves.filter((l) => l.visible && !l.litter && l.wilt < 1);
  assert.equal(green.length, 0, 'no green leaf in winter; any leaf left on a stem is dead and brown');
  assert.equal(e.leaves.filter((l) => l.visible && l.kind === 'basal' && !l.litter).length, 0);
});

test('the fluff thins through winter', () => {
  const seed = (day) => evaluate('f', 5, day).stats.visibleSeedHeads;
  assert.ok(seed(60) < seed(5));
});

test('litter and stubs are gone after emergence, on day 20 and a day after', () => {
  assert.ok(evaluate('l', 5, 20).stats.visibleLitterLeaves > 0);
  assert.ok(evaluate('l', 5, 100).stats.visibleLitterLeaves > 0);
  for (const day of [126, 140, 200]) {
    const e = evaluate('l', 5, day);
    assert.equal(e.stats.visibleLitterLeaves, 0, `day ${day}`);
    assert.equal(e.axes.filter((a) => a.kind === 'stub' && a.visible).length, 0, `day ${day} stubs`);
  }
});

test('no cleanup is modelled: litter is never removed before the cut window ends', () => {
  const a = evaluate('n', 5, 330).stats.visibleLitterLeaves;
  const b = evaluate('n', 5, 20).stats.visibleLitterLeaves;
  assert.ok(a >= 0 && b > 0);
  assert.ok(evaluate('n', 5, 60).stats.visibleLitterLeaves >= b);
});

test('geometry stays inside the draw budget, and dispose is safe twice', () => {
  const plant = new Solidago({ seed: 'x', ageYears: 5, dayOfYear: 255 });
  assert.equal(plant.stats().drawCalls, 3);
  plant.dispose();
  plant.dispose();
});

test('no pool overflows across ages and days', () => {
  for (const age of [0, 1, 3, 5, 8, 12]) {
    const plant = new Solidago({ seed: 'o', ageYears: age, dayOfYear: 255 });
    for (const day of [20, 85, 100, 125, 190, 230, 255, 280, 320, 360]) {
      plant.setTime({ ageYears: age, dayOfYear: day });
      assert.ok(plant.stats().drawCalls <= 3);
    }
    plant.dispose();
  }
});

test('young, shorter stems are less bent than the mature stem, and no panicle sweeps out flat', () => {
  const angleFromVertical = (a, b) => (Math.atan2(Math.hypot(b.x - a.x, b.z - a.z), b.y - a.y) * 180) / Math.PI;
  const tipAngle = (age) => {
    const values = [];
    for (const seed of SEEDS) {
      const e = evaluate(seed, age, 255);
      for (const axis of e.axes.filter((a) => a.kind === 'main')) {
        if (e.axes.some((a) => a.kind === 'spray' && a.shootId === axis.shootId)) continue;
        const p = axis.points;
        values.push(angleFromVertical(p[p.length - 2], p[p.length - 1]));
      }
    }
    return { mean: values.reduce((a, b) => a + b, 0) / values.length, max: Math.max(...values) };
  };
  const [one, two, three, five] = [1, 2, 3, 5].map(tipAngle);
  assert.ok(one.mean < two.mean && two.mean < three.mean && three.mean < five.mean, JSON.stringify([one, two, three, five]));
  assert.ok(one.max < 50, `age 1 tip ${one.max}`);
  assert.ok(two.max < 65 && three.max < 90, `ages 2 and 3 tips ${two.max}, ${three.max}`);
  assert.ok(five.mean > 80, 'the mature stem keeps the full hook');
});

test('branching panicles: exactly two stalks at age 5, none below age 5, only on surviving stalks after', () => {
  const sprayStalks = (e) => new Set(e.axes.filter((a) => a.kind === 'spray').map((a) => a.shootId));
  for (const seed of SEEDS) {
    for (const age of [0, 1, 2, 3, 4]) {
      assert.equal(sprayStalks(evaluate(seed, age, 255)).size, 0, `${seed} age ${age}`);
    }
    const five = evaluate(seed, 5, 255);
    const stalks = sprayStalks(five);
    assert.equal(stalks.size, 2, `${seed} age 5`);
    const limbs = five.axes.filter((a) => a.kind === 'spray');
    for (const stalk of stalks) {
      const n = limbs.filter((a) => a.shootId === stalk).length;
      assert.ok(n >= 2 && n <= 4, `limbs ${n}`);
    }
    // Same stalks every time for a seed; later ages keep them only while they stand.
    assert.deepEqual([...sprayStalks(evaluate(seed, 5, 255))].sort(), [...stalks].sort());
    const standing = new Set(evaluate(seed, 12, 255).axes.filter((a) => a.kind === 'main').map((a) => a.shootId));
    for (const stalk of sprayStalks(evaluate(seed, 12, 255))) assert.ok(standing.has(stalk));
    assert.ok(sprayStalks(evaluate(seed, 12, 255)).size <= 2);
  }
});

test('a branching stalk keeps its heads within the plan and every cluster is on an axis', () => {
  for (const seed of SEEDS) {
    const e = evaluate(seed, 5, 255);
    const stalks = new Set(e.axes.filter((a) => a.kind === 'spray').map((a) => a.shootId));
    const perStem = new Map();
    for (const h of e.heads.filter((x) => x.visible)) perStem.set(h.stemId, (perStem.get(h.stemId) ?? 0) + h.headCount);
    for (const [stem, heads] of perStem) {
      assert.ok(heads > 120 && heads < 330, `${stem} ${heads}`);
    }
    const sprayed = [...stalks].map((s) => perStem.get(s));
    const single = [...perStem].filter(([s]) => !stalks.has(s)).map(([, v]) => v);
    const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
    assert.ok(mean(sprayed) > 0.8 * mean(single) && mean(sprayed) < 1.25 * mean(single));
  }
});

test('the winter stand of a branching stalk follows the same split', () => {
  const e = evaluate('w', 6, 20);
  assert.equal(new Set(e.axes.filter((a) => a.kind === 'spray').map((a) => a.shootId)).size, 2);
  assert.ok(e.stats.visibleSeedHeads > 100);
});

test('litter leaves lie flat on the ground, tip and base, on every day litter is shown', () => {
  for (const age of [1, 3, 5, 8]) {
    for (const day of [20, 60, 80, 95, 110, 120, 300, 320, 340, 360]) {
      const e = evaluate('flat', age, day);
      const spread = e.dimensions.spreadM / 2 + 0.05;
      for (const leaf of e.leaves.filter((l) => l.visible && l.litter)) {
        const tip = {
          x: leaf.position.x + leaf.direction.x * leaf.lengthM,
          y: leaf.position.y + leaf.direction.y * leaf.lengthM,
          z: leaf.position.z + leaf.direction.z * leaf.lengthM,
        };
        const where = `${leaf.id} age ${age} day ${day}`;
        assert.ok(leaf.position.y >= 0 && leaf.position.y <= 0.005, `${where} base ${leaf.position.y}`);
        assert.ok(tip.y >= 0 && tip.y <= 0.008, `${where} tip ${tip.y}`);
        assert.ok(leaf.normal.y > 0.95, `${where} normal ${leaf.normal.y}`);
        // Lift of the leaf's own edge from a slight roll stays under a few millimetres.
        assert.ok((leaf.widthM / 2) * Math.abs(Math.sin(leaf.roll)) < 0.003, `${where} edge`);
        assert.ok(Math.hypot(tip.x, tip.z) <= spread + 0.05, `${where} outside the clump`);
      }
    }
  }
});
