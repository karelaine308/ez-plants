import assert from 'node:assert/strict';
import test from 'node:test';

import * as publicApi from '../src/lib/index.js';
import {
  ATLAS_HEIGHT,
  ATLAS_WIDTH,
  BALL_RADIUS,
  BALL_RADIUS_MIN,
  BALL_RIM,
  CELL_BRACT,
  CELL_SIDE,
  CLUSTER_RUNGS,
  createClusterBallTexture,
  createClusterFlowerTexture,
  createClusterGeometry,
} from '../src/lib/plants/pycnanthemum/geometry.js';
import { createTenuifoliumModel, evaluateTenuifoliumModel } from '../src/lib/plants/pycnanthemum/model.js';
import { Pycnanthemum } from '../src/lib/plants/pycnanthemum/pycnanthemum.js';
import { getTenuifoliumPhenology } from '../src/lib/plants/pycnanthemum/phenology.js';
import { TENUIFOLIUM_PROFILE } from '../src/lib/plants/pycnanthemum/tenuifolium.js';

const SEEDS = Array.from({ length: 12 }, (_, i) => `mint-${i}`);
const IN = 0.0254;
const evaluate = (model, ageYears, dayOfYear) => evaluateTenuifoliumModel(model, { ageYears, dayOfYear });
const models = Object.fromEntries(SEEDS.map((seed) => [seed, createTenuifoliumModel({ seed })]));
const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const mainStems = (snap) => snap.axes.filter((a) => a.kind === 'main');

test('the public API exposes the plant, its profile and its model', () => {
  assert.equal(typeof publicApi.Pycnanthemum, 'function');
  assert.equal(publicApi.TENUIFOLIUM_PROFILE, TENUIFOLIUM_PROFILE);
  assert.equal(typeof publicApi.createTenuifoliumModel, 'function');
  assert.equal(TENUIFOLIUM_PROFILE.leaf.leafLitterDecomposition, 'slow');
});

test('stems by age: 3, 12, 25, 40, 60 (owner decision); the median over seeds sits on them and age 5 is never zero', () => {
  const expected = { 0: 3, 1: 12, 2: 25, 3: 40, 5: 60 };
  for (const [age, count] of Object.entries(expected)) {
    const counts = SEEDS.map((seed) => evaluate(models[seed], Number(age), 200).stats.visibleStems);
    assert.ok(Math.abs(median(counts) - count) <= Math.max(1, count * 0.1), `age ${age}: median ${median(counts)} of ${counts}`);
    for (const c of counts) assert.ok(c >= count * 0.85 && c <= count * 1.15, `age ${age}: ${c} stems`);
  }
  for (const seed of SEEDS) {
    for (const day of [20, 40, 125, 200, 300, 340]) assert.ok(evaluate(models[seed], 5, day).stats.visibleStems > 0, `${seed} day ${day}`);
  }
});

test('heights: about 12 in at age 0, 2 ft at age 1, 2.5 ft from age 2 (tallest point with its cluster)', () => {
  const height = (age) => median(SEEDS.map((seed) => evaluate(models[seed], age, 200).dimensions.heightM)) / IN;
  assert.ok(height(0) > 10 && height(0) < 14, `age 0: ${height(0)} in`);
  assert.ok(height(1) > 21 && height(1) < 27, `age 1: ${height(1)} in`);
  for (const age of [2, 3, 5]) assert.ok(height(age) > 28 && height(age) < 33, `age ${age}: ${height(age)} in`);
  // Garden range 2 to 3 ft.
  for (const seed of SEEDS) {
    const h = evaluate(models[seed], 5, 200).dimensions.heightM / IN;
    assert.ok(h >= 24 && h <= 36, `${seed}: ${h} in`);
  }
});

test('clusters per plant: none at age 0, about 25, 55, 80 and 110 at ages 1, 2, 3 and 5; 0 to 3 a stem', () => {
  for (const seed of SEEDS) assert.equal(evaluate(models[seed], 0, 200).stats.visibleHeads, 0);
  const total = (age) => median(SEEDS.map((seed) => evaluate(models[seed], age, 200).stats.visibleHeads));
  for (const [age, expected] of Object.entries({ 1: 25, 2: 55, 3: 80, 5: 110 })) {
    assert.ok(Math.abs(total(Number(age)) - expected) <= expected * 0.15, `age ${age}: ${total(Number(age))}`);
  }
  for (const seed of SEEDS) {
    const count = evaluate(models[seed], 5, 200).stats.visibleHeads;
    assert.ok(count >= 85 && count <= 145, `${seed}: ${count} clusters at age 5`);
    const snap = evaluate(models[seed], 5, 200);
    const perStem = new Map();
    for (const head of snap.heads) {
      const stem = head.axisId.split(':axis')[0];
      perStem.set(stem, (perStem.get(stem) ?? 0) + 1);
    }
    for (const n of perStem.values()) assert.ok(n >= 1 && n <= 3, `${n} clusters on one stem`);
    // Clusters sit on the top 55 percent of the height, spread across it and not in a thin top sliver.
    const height = snap.dimensions.heightM;
    const ys = snap.heads.map((h) => h.position.y / height);
    assert.ok(Math.min(...ys) > 0.4, `lowest cluster at ${Math.min(...ys)} of the height`);
    assert.ok(median(ys) < 0.97 && Math.max(...ys) <= 1, `median cluster height ${median(ys)}`);
    assert.ok(ys.filter((y) => y < 0.9).length > snap.heads.length * 0.25, 'clusters are spread through the top half');
  }
});

test('shape: about as wide as tall at head height, a narrower base, stems flaring out into a vase', () => {
  for (const seed of SEEDS) {
    const snap = evaluate(models[seed], 5, 200);
    const ratio = snap.dimensions.spreadM / snap.dimensions.heightM;
    assert.ok(ratio > 0.85 && ratio < 1.3, `${seed}: width over height ${ratio}`);
    const bases = mainStems(snap).map((axis) => Math.hypot(axis.root.x, axis.root.z));
    assert.ok((2 * Math.max(...bases)) / snap.dimensions.spreadM < 0.7, 'base narrower than the top');
  }
});

test('bloom: first clusters open about day 166, at least 9 in 10 open on the peak day 200, a thin tail to about day 263', () => {
  const peakShares = [];
  for (const seed of SEEDS) {
    const model = models[seed];
    assert.equal(evaluate(model, 5, 150).stats.visibleFlowers, 0, 'no open cluster before mid-June');
    assert.ok(evaluate(model, 5, 150).stats.visibleFlowerBuds > 0, 'buds first');
    assert.ok(evaluate(model, 5, 175).stats.visibleFlowers > 0, 'open by late June');
    const peak = evaluate(model, 5, 200);
    peakShares.push(peak.stats.visibleFlowers / peak.stats.visibleHeads);
    // Every cluster not open at peak is a late one still in bud, never a half-open fading one.
    assert.equal(peak.stats.visibleFadedHeads, 0, `${seed}: no cluster fading at the peak`);
    const tail = evaluate(model, 5, 245).stats.visibleFlowers;
    assert.ok(tail > 0 && tail < peak.stats.visibleFlowers * 0.45, `${seed}: tail ${tail}`);
    assert.equal(evaluate(model, 5, 272).stats.visibleFlowers, 0, 'bloom over by late September');
  }
  for (const share of peakShares) assert.ok(share >= 0.9, `peak share ${share}`);
});

test('bloom months from the model: June to September, none in other months', () => {
  const model = models['mint-0'];
  const monthOf = (day) => Math.floor((day - 1) / 30.4);
  const months = new Set();
  for (let day = 1; day <= 365; day += 3) if (evaluate(model, 5, day).stats.visibleFlowers > 0) months.add(monthOf(day) + 1);
  assert.deepEqual([...months].sort((a, b) => a - b), [6, 7, 8, 9]);
});

test('stages change gradually: bud, opening, open, fading, pale, then seed; never open straight to seed', () => {
  const order = ['bud', 'opening', 'open', 'fading', 'pale', 'seed', 'winter'];
  for (const seed of SEEDS.slice(0, 4)) {
    const model = models[seed];
    const last = new Map();
    for (let day = 140; day <= 365; day += 1) {
      for (const head of evaluate(model, 5, day).heads) {
        const index = order.indexOf(head.stage);
        assert.ok(index >= 0, head.stage);
        const before = last.get(head.id);
        if (before !== undefined) {
          assert.ok(index >= before, `${head.id} went back from ${order[before]} to ${head.stage} on day ${day}`);
          assert.ok(index - before <= 1, `${head.id} jumped from ${order[before]} to ${head.stage} on day ${day}`);
        }
        last.set(head.id, index);
      }
    }
  }
});

test('every cluster sits on the tip of its stem or branch at every age and day', () => {
  for (const seed of SEEDS.slice(0, 3)) {
    for (const age of [1, 3, 5]) {
      for (const day of [20, 150, 175, 200, 245, 290, 340]) {
        const snap = evaluate(models[seed], age, day);
        const tips = new Map(snap.axes.map((axis) => [axis.id, axis.points.at(-1)]));
        for (const head of snap.heads) {
          const tip = tips.get(head.axisId);
          assert.ok(tip, `${head.id}: its axis is drawn (age ${age}, day ${day})`);
          assert.deepEqual(head.position, tip, `${head.id} off its tip (age ${age}, day ${day})`);
        }
      }
    }
  }
});

test('head size: a cluster is about 12 percent of the plant height (3 to 4 in, owner) and a ball is 3 to 8 mm wide (NYBG)', () => {
  const spikes = BALL_RIM; // the ball's bristly rim, a plate constant
  for (const seed of SEEDS) {
    const snap = evaluate(models[seed], 5, 200);
    for (const head of snap.heads.filter((h) => h.openness > 0.9)) {
      assert.ok(head.diameterM >= 2.7 * IN && head.diameterM <= 3.7 * IN, `${head.diameterM / IN} in`);
      assert.ok(head.diameterM / snap.dimensions.heightM > 0.09 && head.diameterM / snap.dimensions.heightM < 0.15, 'about 12 percent of the height');
      // Smallest ball: its smallest radius with a bare rim; largest: the biggest radius with the tallest bristles.
      const smallest = 2 * BALL_RADIUS_MIN * 1 * head.diameterM * 1000;
      const largest = 2 * BALL_RADIUS * spikes * head.diameterM * 1000;
      assert.ok(smallest >= 3 && largest <= 8, `ball ${smallest} to ${largest} mm`);
    }
  }
});

test('stems lean a little outward, each in its own direction', () => {
  const tilts = [];
  const headings = [];
  for (const seed of SEEDS) {
    for (const axis of mainStems(evaluate(models[seed], 5, 200))) {
      const tip = axis.points.at(-1);
      tilts.push((Math.atan2(Math.hypot(tip.x - axis.root.x, tip.z - axis.root.z), tip.y - axis.root.y) * 180) / Math.PI);
      headings.push(Math.atan2(tip.z - axis.root.z, tip.x - axis.root.x));
    }
  }
  assert.ok(Math.max(...tilts) < 20 && Math.max(...tilts) > 9, `largest lean ${Math.max(...tilts)}`);
  assert.ok(Math.max(...tilts) - Math.min(...tilts) > 4, 'leans differ from stem to stem');
  // Directions cover the compass, never one direction for the whole clump.
  const sectors = new Set(headings.map((h) => Math.floor(((h + Math.PI) / (2 * Math.PI)) * 8)));
  assert.ok(sectors.size >= 7, `only ${sectors.size} of 8 lean sectors used`);
});

test('leaf blades are 0.8 to 2 in long and 0.08 to 0.25 in wide, up the stem', () => {
  const snap = evaluate(models['mint-0'], 5, 200);
  const stemLeaves = snap.leaves.filter((l) => l.kind === 'stem');
  assert.ok(stemLeaves.length > 1500);
  const heights = stemLeaves.map((l) => l.position.y);
  assert.ok(Math.max(...heights) > 0.55, 'leaves reach most of the stem');
  for (const leaf of stemLeaves) {
    assert.ok(leaf.lengthM <= 2.05 * IN && leaf.widthM <= 0.25 * IN + 1e-6, `${leaf.lengthM / IN} by ${leaf.widthM / IN} in`);
  }
  assert.ok(median(stemLeaves.map((l) => l.lengthM)) / IN > 0.8);
});

test('litter: slow; leaves lie on the ground through winter, are still there after the cutback, and go at emergence', () => {
  const calendar = getTenuifoliumPhenology(200).calendar;
  for (const seed of SEEDS.slice(0, 5)) {
    const model = models[seed];
    const winter = evaluate(model, 5, 20);
    assert.ok(winter.stats.visibleLitterLeaves > 100, `litter at day 20: ${winter.stats.visibleLitterLeaves}`);
    // Every leaf at day 20 is low: litter and the low green shoots.
    for (const leaf of winter.leaves) assert.ok(leaf.position.y < 0.05, `${leaf.id} at ${leaf.position.y}`);
    // No tidying: the cutback does not clear the ground.
    assert.ok(evaluate(model, 5, calendar.cutbackEnd + 1).stats.visibleLitterLeaves >= winter.stats.visibleLitterLeaves * 0.9);
    assert.ok(evaluate(model, 5, calendar.emergenceStart - 1).stats.visibleLitterLeaves > 100, 'litter lasts until emergence');
    // Cleared over the emergence window, gone a day after it, and the new leaves are growing.
    const mid = evaluate(model, 5, Math.round((calendar.emergenceStart + calendar.litterClearEnd) / 2)).stats.visibleLitterLeaves;
    assert.ok(mid > 0 && mid < winter.stats.visibleLitterLeaves * 0.8, `mid-window litter ${mid}`);
    const after = evaluate(model, 5, calendar.litterClearEnd + 1);
    assert.equal(after.stats.visibleLitterLeaves, 0);
    assert.ok(after.stats.visibleLeaves > 1000);
  }
  // No litter before the first season.
  assert.equal(evaluate(models['mint-0'], 0, 20).stats.visibleLitterLeaves, 0);
});

test('winter: dark stems and seed balls stand until the late-winter cutback; stems then go; low green shoots stay', () => {
  for (const seed of SEEDS.slice(0, 5)) {
    const january = evaluate(models[seed], 5, 20);
    assert.ok(january.stats.visibleStems >= 40, `${january.stats.visibleStems} stems`);
    assert.ok(january.stats.visibleSeedHeads >= january.stats.visibleHeads * 0.99);
    assert.ok(january.stats.visibleSeedHeads > 60);
    assert.ok(january.leaves.some((l) => l.kind === 'basal'), 'low green shoots');
    const cut = evaluate(models[seed], 5, 80);
    assert.equal(cut.stats.visibleStems, 0);
    assert.equal(cut.stats.visibleHeads, 0);
    assert.ok(cut.leaves.some((l) => l.kind === 'basal'));
    // The same year's seed balls stand from fall.
    assert.ok(evaluate(models[seed], 5, 300).stats.visibleSeedHeads > 60);
  }
});

test('age 0 is a first-year seedling: no cluster, no litter in its first winter, small oval leaves low then a thin stem', () => {
  const model = models['mint-1'];
  assert.equal(evaluate(model, 0, 20).stats.visibleStems, 0);
  const spring = evaluate(model, 0, 115);
  assert.ok(spring.leaves.some((l) => l.kind === 'basal' && l.seedling));
  assert.ok(spring.dimensions.heightM < 0.1);
  const summer = evaluate(model, 0, 200);
  assert.equal(summer.stats.visibleStems, 3);
  assert.equal(summer.stats.visibleHeads, 0);
});

test('same seed, same plant; a different seed differs', () => {
  const a = evaluate(createTenuifoliumModel({ seed: 'x' }), 5, 200);
  const b = evaluate(createTenuifoliumModel({ seed: 'x' }), 5, 200);
  const c = evaluate(createTenuifoliumModel({ seed: 'y' }), 5, 200);
  assert.deepEqual(a.stats, b.stats);
  assert.deepEqual(a.heads.map((h) => h.position), b.heads.map((h) => h.position));
  assert.notDeepEqual(a.heads.map((h) => h.position), c.heads.map((h) => h.position));
});

test('the cluster plate: balls sit on forks that run to the bottom of the side cell, bract tapers upward', () => {
  const ball = createClusterBallTexture();
  const flowers = createClusterFlowerTexture();
  const data = ball.image.data;
  const alpha = (x, y) => data[(y * ATLAS_WIDTH + x) * 4 + 3];
  const cellRow = (cell, f) => cell[1] + Math.round(f * (cell[3] - cell[1]));
  const coverage = (cell, f) => {
    let sum = 0;
    for (let x = cell[0]; x < cell[2]; x += 1) sum += alpha(x, Math.min(ATLAS_HEIGHT - 1, cellRow(cell, f))) > 128 ? 1 : 0;
    return sum / (cell[2] - cell[0]);
  };
  // Side cell: nearly empty at the base (stalks), a broad row of balls up in the cell (right way up).
  assert.ok(coverage(CELL_SIDE, 0.02) < 0.1, 'base');
  const rows = [0.5, 0.6, 0.68, 0.76, 0.84].map((f) => coverage(CELL_SIDE, f));
  assert.ok(Math.max(...rows) > 0.3, `balls row ${rows}`);
  // Bract cell: narrow at the base, widest toward the middle, closing at the tip.
  assert.ok(coverage(CELL_BRACT, 0.02) < coverage(CELL_BRACT, 0.5));
  assert.ok(coverage(CELL_BRACT, 0.99) < coverage(CELL_BRACT, 0.5));
  assert.equal(flowers.image.data.length, ball.image.data.length);
  // Flower plate: white petals and purple dots exist, with ranks across 0 to 1.
  const f = flowers.image.data;
  let purple = 0;
  const ranks = new Set();
  for (let i = 0; i < f.length; i += 4) {
    if (f[i + 3] > 250) {
      ranks.add(Math.floor(f[i] / 32));
      if (f[i + 1] > 200) purple += 1;
    }
  }
  assert.ok(purple > 50 && ranks.size >= 6);
  ball.dispose();
  flowers.dispose();
});

test('cluster rungs: 70, 34 and 4 triangles (card dome plus eight, four and no real 3D balls of six)', () => {
  const triangles = CLUSTER_RUNGS.map((rung) => createClusterGeometry(rung).index.count / 3);
  assert.deepEqual(triangles, [70, 34, 4]);
});

test('the plant builds, is deterministic for a seed, reports its stats and disposes', () => {
  const a = new Pycnanthemum({ seed: 5, ageYears: 5, dayOfYear: 200 });
  const b = new Pycnanthemum({ seed: 5, ageYears: 5, dayOfYear: 200 });
  const s = a.stats();
  assert.equal(s.visibleHeads, b.stats().visibleHeads);
  assert.equal(s.dimensions.heightM, b.stats().dimensions.heightM);
  for (const key of ['visibleStems', 'visibleLeaves', 'visibleHeads', 'visibleFlowers', 'visibleFlowerBuds', 'visibleFadedHeads', 'visibleSeedHeads', 'visibleLitterLeaves']) {
    assert.ok(key in s, key);
  }
  assert.ok(s.visibleFlowers / s.visibleHeads >= 0.9);
  assert.equal(s.drawCalls, 3);
  assert.ok(a._snapshot.heads.length > 0 && a._snapshot.axes.length > 0 && a._snapshot.leaves.every((l) => l.position && l.direction));
  a.setTime({ ageYears: 5, dayOfYear: 20 });
  assert.ok(a.stats().visibleSeedHeads > 0);
  a.setTime({ ageYears: 0, dayOfYear: 200 });
  assert.equal(a.stats().visibleHeads, 0);
  a.setTime({ ageYears: 5, dayOfYear: 200 });
  assert.equal(a.stats().visibleHeads, s.visibleHeads);
  a.dispose();
  b.dispose();
});
