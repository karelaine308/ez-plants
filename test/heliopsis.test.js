import assert from 'node:assert/strict';
import test from 'node:test';

import * as publicApi from '../src/lib/index.js';
import { createFalseSunflowerHeadGeometry } from '../src/lib/plants/heliopsis/geometry.js';
import { HELIANTHOIDES_PROFILE, HELIANTHOIDES_SOURCES } from '../src/lib/plants/heliopsis/helianthoides.js';
import { Heliopsis } from '../src/lib/plants/heliopsis/heliopsis.js';
import { createHelianthoidesModel, evaluateHelianthoidesModel } from '../src/lib/plants/heliopsis/model.js';

const SEEDS = Array.from({ length: 16 }, (_, i) => `seed-${i}`);
const MODELS = new Map(SEEDS.map((seed) => [seed, createHelianthoidesModel({ seed })]));
const evaluate = (seed, ageYears, dayOfYear) =>
  evaluateHelianthoidesModel(MODELS.get(seed), { ageYears, dayOfYear });
const stats = (seed, age, day) => evaluate(seed, age, day).stats;
const dims = (seed, age, day) => evaluate(seed, age, day).dimensions;
const median = (values) => [...values].sort((a, b) => a - b)[values.length >> 1];
const PEAK = 208;

function instanceState(plant) {
  const out = [];
  plant.traverse((o) => {
    if (o.isInstancedMesh) {
      out.push([o.name, o.count, Array.from(o.instanceMatrix.array.slice(0, o.count * 16))]);
    }
  });
  return JSON.stringify(out.sort((a, b) => a[0].localeCompare(b[0])));
}

test('the profile is species-level, sourced, with separate leaf, ray and height values', () => {
  assert.equal(HELIANTHOIDES_PROFILE.species, 'Heliopsis helianthoides');
  assert.strictEqual(publicApi.Heliopsis, Heliopsis);
  assert.strictEqual(publicApi.HELIANTHOIDES_PROFILE, HELIANTHOIDES_PROFILE);
  assert.ok(HELIANTHOIDES_PROFILE.colour.leafTop);
  assert.ok(HELIANTHOIDES_PROFILE.colour.rayFresh);
  assert.equal(HELIANTHOIDES_PROFILE.architecture.matureHeightM, 1.22);
  for (const source of Object.values(HELIANTHOIDES_SOURCES)) assert.match(source.url, /^https:\/\//);
});

test('stems are 1, 3, 6, 10, 10 and heads, height and spread grow with age', () => {
  for (const [age, stems] of [[0, 1], [1, 3], [2, 6], [3, 10], [5, 10], [8, 10]]) {
    for (const seed of SEEDS) assert.equal(stats(seed, age, PEAK).visibleStems, stems);
  }
  const heads = median(SEEDS.map((seed) => stats(seed, 5, PEAK).visibleHeads));
  assert.ok(heads >= 72 && heads <= 88, `mature heads ${heads}`);
  const height = median(SEEDS.map((seed) => dims(seed, 5, PEAK).heightM));
  assert.ok(Math.abs(height - 1.22) < 0.05, `height ${height}`);
  const spread = median(SEEDS.map((seed) => dims(seed, 5, PEAK).spreadM));
  assert.ok(spread > 0.8 && spread < 1.0, `spread ${spread}`);
  const series = [0, 1, 2, 3].map((age) => median(SEEDS.map((seed) => dims(seed, age, 235).heightM)));
  for (let i = 1; i < series.length; i += 1) assert.ok(series[i] > series[i - 1], String(series));
});

test('a first-year plug reads as a tuft in spring and blooms only in August and September', () => {
  for (const seed of SEEDS) {
    const spring = evaluate(seed, 0, 115);
    assert.ok(spring.stats.visibleLeaves >= 14 && spring.stats.visibleLeaves <= 22);
    assert.equal(spring.stats.visibleHeads, 0);
    assert.ok(spring.dimensions.heightM < 0.2);
    assert.equal(stats(seed, 0, 208).visibleFlowers, 0);
    const late = stats(seed, 0, 243);
    assert.ok(late.visibleFlowers >= 2 && late.visibleHeads >= 3 && late.visibleHeads <= 6);
  }
});

test('at the peak at least nine heads in ten are fully open', () => {
  for (const age of [3, 5]) {
    for (const seed of SEEDS) {
      const { heads } = evaluate(seed, age, PEAK);
      const open = heads.filter((h) => h.stage === 'open').length;
      assert.ok(open / heads.length >= 0.9, `${seed} age ${age}: ${open}/${heads.length}`);
    }
  }
});

test('bloom runs mid June to the end of September with a few October stragglers', () => {
  const open = (day) => SEEDS.map((seed) => stats(seed, 5, day).visibleFlowers);
  assert.ok(Math.max(...open(150)) === 0);
  assert.ok(median(open(172)) >= 2);
  assert.ok(median(open(225)) >= 40);
  // The Ohio weekly counts hold a tenth of their peak through week 39.
  assert.ok(median(open(270)) >= 0.1 * median(open(PEAK)));
  assert.ok(open(280).some((n) => n > 0));
  assert.ok(Math.max(...open(295)) === 0);
});

test('heads pass through bud, opening, open, fading and seed', () => {
  const seen = new Map();
  for (let day = 150; day <= 300; day += 2) {
    for (const head of evaluate('seed-1', 5, day).heads) {
      const stages = seen.get(head.id) ?? [];
      if (stages.at(-1) !== head.stage) stages.push(head.stage);
      seen.set(head.id, stages);
    }
  }
  for (const [id, stages] of seen) {
    assert.deepEqual(stages, ['bud', 'opening', 'open', 'fading', 'seed'], id);
  }
});

test('every head sits on the tip of its axis at every age and day', () => {
  for (const age of [0, 1, 2, 3, 5]) {
    for (const day of [20, 90, 160, 175, 208, 245, 300, 340]) {
      const { heads, axes } = evaluate('seed-3', age, day);
      const byId = new Map(axes.map((a) => [a.id, a]));
      for (const head of heads) assert.deepEqual(head.position, byId.get(head.axisId).points.at(-1));
    }
  }
});

test('leaves are in opposite pairs reaching up the stems', () => {
  const snap = evaluate('seed-1', 5, PEAK);
  const pairs = new Map();
  for (const leaf of snap.leaves) {
    const key = leaf.id.replace(/:[01]$/, '');
    pairs.set(key, [...(pairs.get(key) ?? []), leaf]);
  }
  for (const [key, pair] of pairs) {
    assert.equal(pair.length, 2, key);
    assert.deepEqual(pair[0].position, pair[1].position);
    const dot = pair[0].direction.x * pair[1].direction.x + pair[0].direction.z * pair[1].direction.z;
    assert.ok(dot < 0, `${key} is opposite`);
  }
  assert.ok(Math.max(...snap.leaves.map((l) => l.position.y)) > 0.8 * snap.dimensions.heightM);
});

test('stems lean outward a little, each its own way', () => {
  const mains = evaluate('seed-1', 5, PEAK).axes.filter((a) => a.kind === 'main');
  for (const a of mains) {
    assert.ok(Math.hypot(a.points.at(-1).x, a.points.at(-1).z) >= Math.hypot(a.root.x, a.root.z) - 1e-6);
  }
  const { lean } = evaluate('seed-1', 5, PEAK);
  assert.ok(lean.maxTipDegrees > 8 && lean.maxTipDegrees < 20, `tip ${lean.maxTipDegrees}`);
});

test('winter keeps stalks, seed heads and low litter; spring growth removes the litter', () => {
  for (const seed of SEEDS.slice(0, 6)) {
    const winter = evaluate(seed, 5, 20);
    assert.ok(winter.stats.visibleSeedHeads >= 50);
    assert.ok(winter.stats.visibleStems === 10);
    assert.ok(winter.stats.visibleLitterLeaves > 100);
    for (const leaf of winter.leaves.filter((l) => !l.clinging)) {
      assert.ok(leaf.litter && leaf.position.y < 0.03, `${leaf.id} floats`);
    }
    assert.ok(stats(seed, 5, 85).visibleLitterLeaves > 100, 'cutting stalks leaves the litter');
    assert.ok(stats(seed, 5, 101).visibleLitterLeaves > 0, 'a day after emergence');
    assert.equal(stats(seed, 5, 135).visibleLitterLeaves, 0);
    assert.equal(stats(seed, 5, 135).visibleHeads, 0);
    assert.ok(stats(seed, 5, 340).visibleLitterLeaves > 100);
  }
  assert.equal(stats('seed-1', 0, 20).visibleLeaves, 0);
});

test('head is 2 to 3 inches across with flat rays and a low cone', () => {
  const geometry = createFalseSunflowerHeadGeometry();
  geometry.computeBoundingBox();
  const { max, min } = geometry.boundingBox;
  const width = Math.max(max.x - min.x, max.z - min.z);
  for (const scale of [0.92 * 0.94, 1.1]) {
    assert.ok(width * scale >= 0.0508 && width * scale <= 0.0762, `head width ${width * scale}`);
  }
  assert.ok(max.y < 0.02 && min.y > -0.01, 'nothing droops in the fresh head');
  assert.ok(geometry.getAttribute('magnusRay'));
  geometry.dispose();
});

test('same seed, same plant; setTime rewrites in place; three draws; dispose', () => {
  const a = new Heliopsis({ seed: 'x', ageYears: 5, dayOfYear: PEAK });
  const b = new Heliopsis({ seed: 'x', ageYears: 5, dayOfYear: PEAK });
  const c = new Heliopsis({ seed: 'y', ageYears: 5, dayOfYear: PEAK });
  const first = instanceState(a);
  assert.equal(first, instanceState(b));
  assert.notEqual(first, instanceState(c));
  assert.equal(a.stats().drawCalls, 3);
  a.setTime({ ageYears: 2, dayOfYear: 20 });
  assert.notEqual(instanceState(a), first);
  a.setTime({ ageYears: 5, dayOfYear: PEAK });
  assert.equal(instanceState(a), first);
  assert.equal(a.stats().visibleHeads, a._snapshot.heads.length);
  assert.ok(a.reviewFocus('head-top').distance > 0);
  for (const p of [a, b, c]) { p.dispose(); p.dispose(); }
});

test('every leaf is joined to a stem or lies on the ground, at every age and season', () => {
  const nearest = (p, a, b) => {
    const ab = [b.x - a.x, b.y - a.y, b.z - a.z];
    const ap = [p.x - a.x, p.y - a.y, p.z - a.z];
    const t = Math.max(0, Math.min(1, ab.reduce((s, v, i) => s + v * ap[i], 0) / (ab.reduce((s, v) => s + v * v, 0) || 1)));
    return Math.hypot(...ap.map((v, i) => v - ab[i] * t));
  };
  const model = createHelianthoidesModel('joined');
  for (const ageYears of [0, 1, 2, 3, 5]) {
    for (let dayOfYear = 5; dayOfYear <= 365; dayOfYear += 10) {
      const snapshot = evaluateHelianthoidesModel(model, { ageYears, dayOfYear });
      const axes = new Map(snapshot.axes.map((axis) => [axis.id, axis]));
      for (const leaf of snapshot.leaves) {
        const where = `${leaf.id} age ${ageYears} day ${dayOfYear}`;
        if (leaf.litter) {
          assert.ok(leaf.position.y <= 0.008, `litter off the ground: ${where}`);
          continue;
        }
        const axis = axes.get(leaf.axisId);
        assert.ok(axis, `leaf without its stem: ${where}`);
        const gap = Math.min(...axis.points.slice(1).map((b, i) => nearest(leaf.position, axis.points[i], b)));
        assert.ok(gap <= 0.004, `floating by ${gap} m: ${where}`);
      }
    }
  }
});
