import assert from 'node:assert/strict';
import test from 'node:test';

import * as publicApi from '../src/lib/index.js';
import { STRICTA_PROFILE, STRICTA_RENDER_ASSUMPTIONS, STRICTA_SOURCES } from '../src/lib/plants/verbena/stricta.js';
import {
  FLOWER_FRAME,
  FLOWER_LADDER,
  createVerbenaFlowerGeometry,
  createVerbenaFlowerTexture,
  createVerbenaLeafTexture,
} from '../src/lib/plants/verbena/geometry.js';
import { Verbena } from '../src/lib/plants/verbena/verbena.js';
import { createVerbenaModel, evaluateVerbenaModel } from '../src/lib/plants/verbena/model.js';
import { getVerbenaPhenology } from '../src/lib/plants/verbena/phenology.js';

const SEEDS = Array.from({ length: 24 }, (_, i) => `seed-${i}`);
const PEAK_DAY = 193;
const INCH = 0.0254;
const median = (values) => [...values].sort((a, b) => a - b)[values.length >> 1];
const models = new Map();
const evaluate = (seed, ageYears, dayOfYear) => {
  if (!models.has(seed)) models.set(seed, createVerbenaModel({ seed }));
  return evaluateVerbenaModel(models.get(seed), { ageYears, dayOfYear });
};

function instanceState(plant) {
  const out = [];
  plant.traverse((o) => {
    if (o.isInstancedMesh) {
      out.push([o.name, o.count, Array.from(o.instanceMatrix.array.slice(0, o.count * 16))]);
    }
  });
  return JSON.stringify(out.sort((a, b) => a[0].localeCompare(b[0])));
}

const distanceToPolyline = (point, points) => {
  let best = Infinity;
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    const ab = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
    const ap = { x: point.x - a.x, y: point.y - a.y, z: point.z - a.z };
    const len2 = ab.x * ab.x + ab.y * ab.y + ab.z * ab.z || 1e-12;
    const t = Math.max(0, Math.min(1, (ap.x * ab.x + ap.y * ab.y + ap.z * ab.z) / len2));
    best = Math.min(best, Math.hypot(ap.x - ab.x * t, ap.y - ab.y * t, ap.z - ab.z * t));
  }
  return best;
};

test('the profile is species-level, herbaceous, sourced and exported', () => {
  assert.equal(STRICTA_PROFILE.species, 'Verbena stricta');
  assert.equal(STRICTA_PROFILE.cultivar, 'Species');
  assert.equal(STRICTA_PROFILE.architecture.woody, false);
  assert.equal(STRICTA_PROFILE.leaf.leafLitterDecomposition, 'slow');
  assert.equal(STRICTA_PROFILE.growth.firstYearFlowers, false);
  assert.ok(Object.keys(STRICTA_SOURCES).length >= 10);
  assert.ok(STRICTA_RENDER_ASSUMPTIONS.length >= 10);
  for (const name of ['Verbena', 'STRICTA_PROFILE', 'STRICTA_SOURCES', 'createVerbenaModel', 'getVerbenaPhenology']) {
    assert.ok(publicApi[name], `${name} is exported`);
  }
});

test('age 0 is a plug: one leafy shoot, never a spike or a flower on any day', () => {
  for (const seed of SEEDS.slice(0, 6)) {
    for (let day = 1; day <= 365; day += 7) {
      const e = evaluate(seed, 0, day);
      assert.equal(e.heads.length, 0, `day ${day}`);
      assert.equal(e.stats.visibleFlowers, 0);
      assert.ok(e.stats.visibleStems <= 1);
      assert.ok(e.leaves.length > 0, `leaves on day ${day}`);
    }
  }
  const e = evaluate('seed-1', 0, 20);
  assert.ok(e.leaves.every((l) => l.position.y < 0.05), 'the January plug is a low tuft');
  assert.ok(e.dimensions.heightM < 0.1);
});

test('the plug is a dense leafy shoot of 14 to 20 broad leaves held up, small at planting', () => {
  for (const day of [170, 230, 270]) {
    const plug = evaluate('seed-3', 0, day).leaves.filter((l) => !l.litter);
    assert.ok(plug.length >= 14 && plug.length <= 20, `${plug.length} leaves on day ${day}`);
    assert.ok(plug.every((l) => l.direction.y > 0.1), 'young leaves angle upward');
    assert.ok(plug.every((l) => l.widthM / l.lengthM > 0.5), 'broad blades');
  }
  const planting = evaluate('seed-3', 0, 125);
  assert.ok(planting.dimensions.heightM < 0.15 && planting.leaves.length >= 4 && planting.leaves.length <= 8);
  const heights = [125, 170, 230, 280].map((d) => evaluate('seed-3', 0, d).dimensions.heightM);
  assert.ok(heights.every((h, i) => i === 0 || h > heights[i - 1]));
  assert.ok(heights.at(-1) < 0.5);
});

test('stems and spikes per plant follow the approved table; age 1 flowers; age 5 is never empty', () => {
  const range = (age, key) => {
    const [, lo, hi] = STRICTA_PROFILE.architecture[key][Math.min(age, 5)];
    return [lo, hi];
  };
  for (const age of [1, 2, 3, 5]) {
    const stems = [];
    const spikes = [];
    for (const seed of SEEDS) {
      const e = evaluate(seed, age, PEAK_DAY);
      stems.push(e.stats.visibleStems);
      spikes.push(e.stats.visibleHeads);
      assert.ok(e.stats.visibleStems >= 1, `age ${age} always has a stem`);
    }
    const [slo, shi] = range(age, 'stemCountRanges');
    const [plo, phi] = range(age, 'spikeCountRanges');
    assert.ok(Math.min(...stems) >= slo && Math.max(...stems) <= shi, `stems at age ${age}: ${stems}`);
    const lo = Math.max(plo, slo);
    assert.ok(Math.min(...spikes) >= lo && Math.max(...spikes) <= phi, `spikes at age ${age}: ${spikes}`);
    const m = median(spikes);
    assert.ok(m >= plo && m <= phi, `median ${m} spikes inside ${plo} to ${phi}`);
    const flowering = SEEDS.filter((seed) => evaluate(seed, age, PEAK_DAY).stats.visibleFlowers > 0).length;
    assert.equal(flowering, SEEDS.length, `every plant flowers at age ${age}`);
  }
  for (const seed of SEEDS) {
    for (let day = 1; day <= 365; day += 12) {
      const e = evaluate(seed, 5, day);
      if (day >= 113) assert.ok(e.stats.visibleStems >= 2, `age 5 day ${day} stems ${e.stats.visibleStems}`);
    }
  }
});

test('mature height is 2 to 4 ft with a median near 3 ft, and the upright clump is 1.5 to 2.2 ft wide', () => {
  for (const age of [3, 5]) {
    const heights = SEEDS.map((seed) => evaluate(seed, age, PEAK_DAY).dimensions.heightM);
    for (const h of heights) assert.ok(h >= 0.58 && h <= 1.27, `height ${(h / INCH / 12).toFixed(2)} ft`);
    const m = median(heights);
    assert.ok(m > 0.84 && m < 0.98, `median ${(m / INCH / 12).toFixed(2)} ft`);
  }
  const widths = SEEDS.map((seed) => evaluate(seed, 3, PEAK_DAY).dimensions.spreadM);
  const w = median(widths);
  assert.ok(w > 0.46 && w < 0.67, `median spread ${(w / INCH / 12).toFixed(2)} ft`);
  const ages = [0, 1, 2, 3].map((age) => median(SEEDS.map((seed) => evaluate(seed, age, PEAK_DAY).dimensions.heightM)));
  assert.ok(ages.every((h, i) => i === 0 || h >= ages[i - 1] - 0.01), `height rises with age: ${ages}`);
});

test('a spike is 1 to 8 in long, opens bottom to top, and tapers with a gray-green tip cluster over buds', () => {
  const lengths = [];
  for (const seed of SEEDS.slice(0, 12)) {
    const e = evaluate(seed, 3, 250);
    for (const head of e.heads) {
      const mine = e.flowers.filter((f) => f.headId === head.id && !f.ball);
      let longest = 0;
      for (const a of mine) for (const b of [mine[0], mine.at(-1)]) {
        longest = Math.max(longest, Math.hypot(a.position.x - b.position.x, a.position.y - b.position.y, a.position.z - b.position.z));
      }
      if (mine.length > 15) lengths.push(longest);
    }
  }
  const [lo, hi] = STRICTA_PROFILE.spike.testLengthM;
  assert.ok(lengths.length > 50);
  for (const length of lengths) assert.ok(length >= lo && length <= hi, `spike ${(length / INCH).toFixed(2)} in`);
  assert.ok(median(lengths) > 2 * INCH, 'side spikes are shorter, but most are over 2 in');
  const terminal = SEEDS.flatMap((seed) => {
    const e = evaluate(seed, 3, 250);
    return e.axes.filter((a) => a.kind === 'main').map((a) => {
      const last = a.points.length - 1;
      let length = 0;
      for (let i = 1; i <= last; i += 1) length += Math.hypot(a.points[i].x - a.points[i - 1].x, a.points[i].y - a.points[i - 1].y, a.points[i].z - a.points[i - 1].z);
      return length * (1 - a.spikeFrom);
    });
  });
  assert.ok(median(terminal) > 4 * INCH, `terminal spikes median ${(median(terminal) / INCH).toFixed(1)} in`);
  // Order: on one spike, the flowers that are further up the axis open later.
  const e = evaluate('seed-2', 3, 180);
  for (const head of e.heads) {
    const mine = e.flowers.filter((f) => f.headId === head.id && !f.ball && f.t !== undefined).sort((a, b) => a.index - b.index);
    for (let i = 1; i < mine.length; i += 1) assert.ok(mine[i].t >= mine[i - 1].t - 0.7, 'later flowers open later');
  }
  // The tip cluster: gray-green buds over the unopened flowers.
  const early = evaluate('seed-2', 3, 175);
  assert.ok(early.flowers.some((f) => f.ball), 'a tip cluster of buds');
  assert.ok(early.flowers.filter((f) => f.ball).length <= STRICTA_PROFILE.spike.ballBudsMax * early.heads.length);
});

test('peak is the day with the most open flowers: day 193, 15 to 35 percent of the unspent flowers of a spike open in a dense band of 14 to 26', () => {
  const peakDays = [];
  for (const seed of SEEDS) {
    let best = -1;
    let bestDay = 0;
    for (let day = 150; day <= 280; day += 1) {
      const open = evaluate(seed, 3, day).stats.visibleFlowers;
      if (open > best) {
        best = open;
        bestDay = day;
      }
    }
    peakDays.push(bestDay);
  }
  const m = median(peakDays);
  assert.ok(m >= 190 && m <= 196, `median peak day ${m} (${peakDays})`);
  const shares = [];
  const rings = [];
  for (const seed of SEEDS) {
    for (const age of [2, 3, 5]) {
      const e = evaluate(seed, age, PEAK_DAY);
      for (const head of e.heads) {
        if (head.late || head.openFlowers === 0) continue;
        shares.push(head.openFlowers / (head.openFlowers + head.unopenedBuds));
        rings.push(head.openFlowers);
      }
    }
  }
  const [lo, hi] = STRICTA_PROFILE.checks.openShareOfUnspent;
  assert.ok(median(shares) >= lo && median(shares) <= hi, `median open share ${median(shares).toFixed(3)}`);
  const [rlo, rhi] = STRICTA_PROFILE.checks.openRing;
  assert.ok(median(rings) >= rlo && median(rings) <= rhi, `median open band ${median(rings)}`);
  const inRing = rings.filter((r) => r >= 4 && r <= 26).length / rings.length;
  assert.ok(inRing > 0.8, `${inRing} of bands are 4 to 26 flowers`);
  // The stats report open flowers, unopened buds and capsules separately.
  const s = evaluate('seed-1', 3, PEAK_DAY).stats;
  assert.ok(s.visibleFlowers > 0 && s.visibleBuds > s.visibleFlowers && s.visibleCapsules > 0);
  assert.equal(s.visibleBuds, s.visibleFlowerBuds);
});

test('bloom runs June to September: first flowers in June, median week 28, a late tail to late September, none in October', () => {
  const first = [];
  const last = [];
  for (const seed of SEEDS) {
    for (const age of [3, 5]) {
      let a = null;
      let b = null;
      for (let day = 100; day <= 330; day += 1) {
        if (evaluate(seed, age, day).stats.visibleFlowers > 0) {
          a ??= day;
          b = day;
        }
      }
      first.push(a);
      last.push(b);
    }
  }
  assert.ok(Math.min(...first) >= 152 && Math.max(...first) <= 181, `first flowers ${Math.min(...first)} to ${Math.max(...first)}`);
  assert.ok(Math.max(...last) <= 273, `last open flower ${Math.max(...last)}`);
  assert.ok(median(last) >= 246, `median last open flower day ${median(last)} (weeks 36 to 39 start at 246)`);
  const week28 = SEEDS.map((seed) => evaluate(seed, 3, 193).stats.visibleFlowers);
  assert.ok(week28.every((n) => n > 0));
  assert.equal(getVerbenaPhenology(193).calendar.floweringPeak, 193);
});

test('each flower goes hidden, bud, opening, open, fading, capsule, never straight from open to capsule', () => {
  const e0 = evaluate('seed-4', 3, 138).flowers.filter((f) => !f.ball && !f.hiddenBud);
  assert.equal(e0.length, 0, 'before the buds are 14 days from opening only the tight cap of small buds is drawn');
  assert.equal(evaluate('seed-4', 3, 125).flowers.length, 0, 'nothing is drawn before the spikes show buds');
  const cap = evaluate('seed-4', 3, PEAK_DAY);
  const tiny = cap.flowers.filter((f) => f.hiddenBud);
  assert.ok(tiny.length > 50 && tiny.every((f) => f.stage === 'bud' && !f.plum), 'the unopened top of a spike is a tight cap of gray-green buds');
  const seen = new Map();
  for (let day = 150; day <= 290; day += 1) {
    const e = evaluate('seed-4', 3, day);
    for (const f of e.flowers) {
      if (f.ball) continue;
      const list = seen.get(f.id) ?? [];
      if (list.at(-1) !== f.stage) list.push(f.stage);
      seen.set(f.id, list);
    }
  }
  const order = ['bud', 'opening', 'open', 'faded', 'capsule'];
  let complete = 0;
  for (const list of seen.values()) {
    let at = -1;
    for (const stage of list) {
      const index = order.indexOf(stage);
      assert.ok(index >= at, `${list} goes backwards`);
      // Days are whole numbers, so a stage of under a day (opening) may fall between two samples;
      // open and fading last longer than a day and must always be seen, in order.
      if (at >= 0 && stage !== 'open') assert.ok(index - at <= 1 || (at === 0 && index === 2), `${list} skips a stage`);
      if (stage === 'capsule' && at >= 0) assert.ok(at === 3, `${list} goes from ${order[at]} straight to a capsule`);
      at = index;
    }
    if (list.includes('open') && list.includes('faded') && list.includes('capsule')) complete += 1;
  }
  assert.ok(complete > 100, `${complete} flowers went through every stage`);
});

test('every spike sits on the tip of its stem or branch and every flower on its axis, at every age and day', () => {
  for (const seed of SEEDS.slice(0, 5)) {
    for (const age of [1, 2, 3, 5]) {
      for (let day = 20; day <= 340; day += 20) {
        const e = evaluate(seed, age, day);
        const axes = new Map(e.axes.map((a) => [a.id, a]));
        for (const head of e.heads) {
          const axis = axes.get(head.axisId);
          assert.ok(axis, `${head.id} has its axis`);
          const tip = axis.points.at(-1);
          assert.ok(Math.hypot(head.position.x - tip.x, head.position.y - tip.y, head.position.z - tip.z) < 1e-9, `${head.id} at the axis tip`);
        }
        for (const f of e.flowers) {
          const axis = axes.get(f.axisId);
          assert.ok(axis, `${f.id} has its axis`);
          const gap = distanceToPolyline(f.position, axis.points);
          assert.ok(gap < (f.ball ? 0.02 : STRICTA_PROFILE.spike.radiusM + 0.0015), `${f.id} floats ${gap} m off its stem`);
        }
      }
    }
  }
});

test('the drawn open flower is 1/4 to 1/3 in across, measured on the geometry', () => {
  const g = createVerbenaFlowerGeometry(FLOWER_LADDER[0]);
  const position = g.getAttribute('position');
  const ray = g.getAttribute('magnusRay');
  const uv = g.getAttribute('uv');
  let minX = Infinity;
  let maxX = -Infinity;
  for (let i = 0; i < position.count; i += 1) {
    // The star card is the first cell of the plate; its lobe tips reach 0.97 of the half width.
    if (i < 6 && uv.getX(i) < 1 / 3) {
      minX = Math.min(minX, position.getX(i));
      maxX = Math.max(maxX, position.getX(i));
    }
  }
  g.dispose();
  const card = maxX - minX;
  // The cup is a pentagon fan with its corners between the lobes; the lobe tips sit at 0.78 of the half width.
  assert.ok(Math.abs(card - 2 * 0.97 * FLOWER_FRAME.starHalfM * Math.sin((72 * Math.PI) / 180)) < 1e-9);
  const tipToTip = 2 * 0.78 * FLOWER_FRAME.starHalfM * Math.sin((72 * Math.PI) / 180);
  assert.ok(Math.abs(tipToTip - FLOWER_FRAME.openWidthM) < 0.0004, `tip to tip ${tipToTip}`);
  const [lo, hi] = STRICTA_PROFILE.flower.testWidthM;
  const widths = [];
  for (const age of [1, 3, 5]) {
    for (const seed of SEEDS.slice(0, 6)) {
      for (const f of evaluate(seed, age, PEAK_DAY).flowers) {
        if (f.stage === 'open') widths.push(FLOWER_FRAME.openWidthM * f.sizeScale);
      }
    }
  }
  assert.ok(widths.length > 200);
  for (const w of widths) assert.ok(w >= lo && w <= hi, `open flower ${(w / INCH).toFixed(3)} in`);
});

test('flower geometry: a cupped card with an eye, cheaper rungs; the plates are the right way up', () => {
  const triangles = FLOWER_LADDER.map((rung) => {
    const g = createVerbenaFlowerGeometry(rung);
    const n = g.index.count / 3;
    g.dispose();
    return n;
  });
  assert.equal(triangles[0], 12);
  assert.ok(triangles[1] < triangles[0] && triangles[2] <= triangles[1]);
  const flower = createVerbenaFlowerTexture({ size: 96 });
  const { data, width } = flower.image;
  const alpha = (cell, u, v) => data[(Math.floor(v * 96) * width + Math.floor(cell * 96 + u * 96)) * 4 + 3];
  // The star: opaque at the centre, five notches between the lobes.
  assert.ok(alpha(0, 0.5, 0.5) > 250);
  assert.ok(alpha(1, 0.5 + 0.2, 0.5) > 250 && alpha(1, 0.5, 0.5) < 5 && alpha(1, 0.05, 0.05) < 5, 'the eye is a small ring with an open centre');
  const ring = Array.from({ length: 360 }, (_, k) => {
    const a = (k / 360) * Math.PI * 2;
    return alpha(0, 0.5 + 0.29 * Math.cos(a), 0.5 + 0.29 * Math.sin(a)) > 128 ? 1 : 0;
  });
  let edges = 0;
  for (let k = 0; k < 360; k += 1) if (ring[k] === 1 && ring[(k + 1) % 360] === 0) edges += 1;
  assert.equal(edges, 5, 'five lobes');
  flower.dispose();
  const leaf = createVerbenaLeafTexture({ width: 48, height: 96 });
  const row = (v) => {
    let count = 0;
    for (let x = 0; x < 48; x += 1) if (leaf.image.data[(Math.floor(v * 96) * 48 + x) * 4 + 3] > 128) count += 1;
    return count;
  };
  assert.ok(row(0.42) > row(0.05), 'a leaf is narrow at its base and wide at the middle');
  assert.ok(row(0.42) > row(0.95), 'and narrow again at the tip');
  leaf.dispose();
});

test('leaves are opposite pairs a quarter turn apart, up to 0.8 of the stem, smaller toward the top, stalkless ovals', () => {
  for (const seed of SEEDS.slice(0, 6)) {
    const e = evaluate(seed, 3, 195);
    // The main-stem pairs; the small leaves on side branches are checked below.
    const stemLeaves = e.leaves.filter((l) => l.kind === 'stem' && !l.litter && !l.id.includes(':axis:'));
    const branchLeaves = e.leaves.filter((l) => !l.litter && (l.id.includes(':axis:branch:') || l.id.includes(':axis:shoot:')));
    assert.ok(branchLeaves.length > 100 && branchLeaves.every((l) => l.lengthM < 0.08), `${branchLeaves.length} small branch leaves`);
    assert.ok(stemLeaves.length >= 24 * e.stats.visibleStems * 0.9, `${stemLeaves.length} leaves on ${e.stats.visibleStems} stems`);
    const byStem = new Map();
    for (const l of stemLeaves) {
      const key = l.id.split(':leaf:')[0];
      byStem.set(key, [...(byStem.get(key) ?? []), l]);
    }
    for (const list of byStem.values()) {
      const sorted = [...list].sort((a, b) => a.fraction - b.fraction);
      assert.ok(sorted[0].fraction < 0.1 && sorted.at(-1).fraction <= 0.81 && sorted.at(-1).fraction > 0.7);
      assert.ok(sorted[0].lengthM > sorted.at(-1).lengthM * 1.2, 'lower leaves are larger');
      assert.ok(sorted[0].lengthM > 0.1 && sorted[0].lengthM < 0.14);
      // Opposite: each leaf has a partner at the same height on the other side.
      const first = sorted.slice(0, 2);
      assert.ok(Math.abs(first[0].position.y - first[1].position.y) < 1e-6);
      assert.ok(first[0].direction.x * first[1].direction.x + first[0].direction.z * first[1].direction.z < 0, 'partners face opposite ways');
    }
  }
});

test('winter: stems stand with dark spikes and gray curled leaves clinging, litter lies low; no green rosette', () => {
  for (const age of [2, 3, 5]) {
    for (const seed of SEEDS.slice(0, 8)) {
      const e = evaluate(seed, age, 20);
      assert.equal(e.mode, 'previous-dry');
      assert.ok(e.stats.visibleStems >= 2, 'stems stand');
      assert.ok(e.stats.visibleSeedHeads >= 4, `${e.stats.visibleSeedHeads} seed spikes`);
      const clinging = e.leaves.filter((l) => !l.litter);
      assert.ok(clinging.length >= 6, `${clinging.length} clinging leaves`);
      assert.ok(clinging.every((l) => l.dead > 0.9), 'clinging leaves are dead and gray');
      assert.ok(clinging.some((l) => l.position.y > 0.15), 'they hang on the stems, not on the ground');
      const litter = e.leaves.filter((l) => l.litter);
      assert.ok(litter.length > 0 && litter.every((l) => l.position.y < 0.05), 'litter lies low');
      assert.ok(e.leaves.every((l) => l.kind === 'stem'), 'no basal rosette');
      assert.ok(e.dimensions.heightM > 0.5);
    }
  }
  const young = evaluate('seed-1', 1, 20);
  assert.equal(young.stats.visibleSeedHeads, 0, 'the age 0 cohort had no spike');
  assert.ok(young.stats.visibleStems >= 1);
});

test('spring: stems are cut by day 112, shoots appear day 112, and old leaves and litter are gone by the end of the window', () => {
  for (const age of [1, 3, 5]) {
    for (const seed of SEEDS.slice(0, 6)) {
      const before = evaluate(seed, age, 20);
      assert.ok(before.stats.visibleLitterLeaves > 0);
      const mid = evaluate(seed, age, 105);
      assert.ok(mid.stats.visibleStems <= before.stats.visibleStems, 'stems are cut over day 98 to 112, never added');
      const cut = evaluate(seed, age, 112);
      assert.ok(cut.axes.every((a) => a.cohort === 'current'), 'old stems are cut by the day the new shoots appear');
      const emerging = evaluate(seed, age, 122);
      assert.equal(emerging.mode, 'current');
      assert.ok(emerging.stats.visibleStems >= 1 && emerging.dimensions.heightM < 0.2, 'new shoots are short');
      assert.ok(emerging.leaves.some((l) => l.litter && l.id.endsWith(':previous')), 'old litter is still there while shoots come up');
      const after = evaluate(seed, age, 140);
      assert.equal(after.stats.visibleLitterLeaves, 0, 'litter gone');
      assert.equal(after.leaves.filter((l) => l.id.endsWith(':previous')).length, 0);
      assert.ok(after.leaves.length > 8 && after.leaves.every((l) => !l.litter && l.dead < 0.5), 'this year\'s leaves stand');
      assert.ok(after.stats.visibleStems >= 1);
    }
  }
});

test('autumn: spikes dry brown, the lowest pairs shed early as litter, no litter is ever tidied before emergence', () => {
  const dry = evaluate('seed-2', 3, 330);
  assert.equal(dry.mode, 'current-dry');
  assert.ok(dry.stats.visibleSeedHeads >= 4 && dry.stats.visibleFlowers === 0);
  assert.ok(dry.stats.visibleLitterLeaves > 10);
  const aug = evaluate('seed-2', 3, 245);
  assert.ok(aug.stats.visibleLitterLeaves >= 2, 'the lowest pairs have shed');
  for (let day = 300; day <= 365; day += 5) {
    const a = evaluate('seed-2', 3, day).stats.visibleLitterLeaves;
    const b = evaluate('seed-2', 3, Math.min(365, day + 5)).stats.visibleLitterLeaves;
    assert.ok(b >= a - 1, `litter does not disappear in autumn (${a} to ${b})`);
  }
});

test('the same seed gives the same plant and a different seed does not', () => {
  const a = new Verbena({ seed: 'x', ageYears: 5, dayOfYear: PEAK_DAY });
  const b = new Verbena({ seed: 'x', ageYears: 5, dayOfYear: PEAK_DAY });
  const c = new Verbena({ seed: 'y', ageYears: 5, dayOfYear: PEAK_DAY });
  assert.equal(instanceState(a), instanceState(b));
  assert.notEqual(instanceState(a), instanceState(c));
  for (const p of [a, b, c]) p.dispose();
});

test('setTime rewrites the pools in place and A-B-A reproduces', () => {
  const plant = new Verbena({ seed: 'x', ageYears: 5, dayOfYear: PEAK_DAY });
  const first = instanceState(plant);
  const meshesBefore = [];
  plant.traverse((o) => o.isInstancedMesh && meshesBefore.push(o));
  plant.setTime({ ageYears: 2, dayOfYear: 20 });
  assert.notEqual(instanceState(plant), first);
  plant.setTime({ ageYears: 5, dayOfYear: PEAK_DAY });
  assert.equal(instanceState(plant), first);
  const meshesAfter = [];
  plant.traverse((o) => o.isInstancedMesh && meshesAfter.push(o));
  assert.deepEqual(meshesAfter, meshesBefore);
  plant.dispose();
});

test('the pools never overflow while scrubbing through every age and the whole year', () => {
  for (const seed of ['seed-9', 'seed-17']) {
    const plant = new Verbena({ seed, ageYears: 5, dayOfYear: 100 });
    for (const age of [0, 1, 2, 3, 4, 5, 8]) {
      for (let day = 1; day <= 365; day += 4) plant.setTime({ ageYears: age, dayOfYear: day });
    }
    plant.dispose();
  }
});

test('dispose releases the geometries and materials it created, twice without error', () => {
  const plant = new Verbena({ seed: 'x', ageYears: 3, dayOfYear: PEAK_DAY });
  const meshes = [];
  plant.traverse((o) => o.isMesh && meshes.push(o));
  assert.ok(meshes.length > 0);
  plant.dispose();
  plant.dispose();
});

test('stats and snapshot expose heads, leaves with position and direction, and axes with points', () => {
  const plant = new Verbena({ seed: 'x', ageYears: 5, dayOfYear: PEAK_DAY });
  const snap = plant._snapshot;
  assert.ok(snap.heads.length >= 1);
  assert.ok(snap.leaves.every((l) => l.position && l.direction));
  assert.ok(snap.axes.every((a) => Array.isArray(a.points) && a.points.length > 1));
  const s = plant.stats();
  for (const key of [
    'visibleHeads',
    'visibleFlowers',
    'visibleFlowerBuds',
    'visibleBuds',
    'visibleCapsules',
    'visibleFadedFlowers',
    'visibleFadedHeads',
    'visibleStems',
    'visibleSeedHeads',
    'visibleLeaves',
    'visibleLitterLeaves',
    'drawCalls',
  ]) {
    assert.equal(typeof s[key], 'number', key);
  }
  assert.ok(s.dimensions.heightM > 0.55 && s.dimensions.heightM < 1.3);
  plant.dispose();
});

test('stems lean outward each in its own direction, never all one way', () => {
  for (const seed of SEEDS.slice(0, 6)) {
    const e = evaluate(seed, 3, PEAK_DAY);
    const mains = e.axes.filter((a) => a.kind === 'main');
    const directions = mains.map((a) => Math.atan2(a.points.at(-1).z - a.root.z, a.points.at(-1).x - a.root.x));
    const mean = {
      x: directions.reduce((t, d) => t + Math.cos(d), 0) / directions.length,
      z: directions.reduce((t, d) => t + Math.sin(d), 0) / directions.length,
    };
    assert.ok(Math.hypot(mean.x, mean.z) < 0.95, 'not one direction for the whole clump');
    assert.ok(e.lean.degrees > 0.3 && e.lean.degrees < 24, `lean ${e.lean.degrees}`);
  }
});

test('the bushy habit stays inside the triangle budget at every age, drawing only open and freshly wilted flowers', () => {
  for (const age of [1, 2, 3, 4, 5, 8]) {
    const plant = new Verbena({ seed: 'budget', ageYears: age, dayOfYear: PEAK_DAY });
    const s = plant.stats();
    const open = plant._snapshot.flowers.filter((f) => f.stage === 'open' || f.stage === 'opening').length;
    // The same cut as the renderer: every other spent flower until its capsule is barely ripe.
    const wilted = plant._snapshot.flowers.filter(
      (f) => (f.stage === 'faded' || (f.stage === 'capsule' && f.maturity < 0.08)) && f.index % 2 === 0,
    ).length;
    assert.ok(wilted > 0, `age ${age} shows wilting flowers`);
    assert.equal(s.flowerInstances, open + wilted, `age ${age}`);
    assert.ok(s.visibleBuds > s.visibleFlowers && s.visibleCapsules > 0, 'buds and capsules are still counted');
    plant.dispose();
  }
});

test('spikes stand upright: most within 20 degrees of vertical, none past 35, in summer and autumn', () => {
  const at = (points, u) => {
    const f = u * (points.length - 1);
    const i = Math.min(points.length - 2, Math.floor(f));
    const k = f - i;
    return { x: points[i].x * (1 - k) + points[i + 1].x * k, y: points[i].y * (1 - k) + points[i + 1].y * k, z: points[i].z * (1 - k) + points[i + 1].z * k };
  };
  for (const day of [PEAK_DAY, 260, 340]) {
    const tilts = [];
    for (const seed of SEEDS.slice(0, 10)) {
      for (const age of [1, 2, 3, 5, 8]) {
        for (const axis of evaluate(seed, age, day).axes) {
          if (axis.spikeFrom === undefined) continue;
          const a = at(axis.points, axis.spikeFrom);
          const b = axis.points.at(-1);
          tilts.push((Math.atan2(Math.hypot(b.x - a.x, b.z - a.z), b.y - a.y) * 180) / Math.PI);
        }
      }
    }
    assert.ok(median(tilts) <= 20, `day ${day} median tilt ${median(tilts).toFixed(1)}`);
    assert.ok(Math.max(...tilts) <= 35, `day ${day} max tilt ${Math.max(...tilts).toFixed(1)}`);
  }
});

test('draw-call count is three at band 0 and the model takes a profile option', () => {
  const plant = new Verbena({ seed: 'budget', ageYears: 5, dayOfYear: PEAK_DAY });
  assert.equal(plant.stats().drawCalls <= 3, true);
  plant.dispose();
  const custom = createVerbenaModel({ seed: 'x', profile: STRICTA_PROFILE });
  assert.equal(evaluateVerbenaModel(custom, { ageYears: 3, dayOfYear: PEAK_DAY }).species, 'Verbena stricta');
});

test('late side spikes carry a few flowers into late September; the plant has them from age 2', () => {
  const late = SEEDS.map((seed) => evaluate(seed, 3, 250).heads.filter((h) => h.late && h.openFlowers > 0).length);
  assert.ok(median(late) >= 1, `late spikes open on day 250: ${late}`);
  const earlySpikes = evaluate('seed-1', 3, PEAK_DAY).heads.filter((h) => h.late).length;
  assert.ok(earlySpikes >= 3 && earlySpikes <= 10, `${earlySpikes} late spikes, about an eighth of the plant`);
});

test('no spike body is drawn on the bare shoot tips of spring, and litter lies on the ground', () => {
  for (const age of [1, 3]) {
    const spring = evaluate('seed-0', age, 130);
    assert.equal(spring.axes.filter((a) => a.cohort !== 'dry' && a.spikeFrom !== undefined).length, 0);
    for (const leaf of spring.leaves.filter((l) => l.litter)) assert.ok(leaf.position.y < 0.008, `litter at ${leaf.position.y}`);
  }
});

test('the bloom moves up a spike, with spent flowers below the open band and buds above', () => {
  const [head] = evaluate('seed-0', 3, 185).heads.filter((h) => !h.lateral && h.openFlowers > 10);
  let last = -1;
  for (const day of [170, 180, 190, 200]) {
    const flowers = evaluate('seed-0', 3, day).flowers.filter((f) => f.headId === head.id && !f.ball);
    const at = (...stages) => flowers.filter((f) => stages.includes(f.stage)).map((f) => f.index);
    const open = at('open', 'opening');
    if (!open.length) continue;
    const mean = open.reduce((a, b) => a + b, 0) / open.length;
    assert.ok(mean > last, `open band did not move up on day ${day}`);
    last = mean;
    for (const i of at('faded', 'capsule')) assert.ok(i < Math.max(...open));
    for (const i of at('bud')) assert.ok(i > Math.min(...open));
  }
});

test('a finished spike ripens from the bottom up and loses its bud tip', () => {
  const [head] = evaluate('seed-0', 1, 195).heads.filter((h) => !h.lateral);
  const axisOn = (day) => evaluate('seed-0', 1, day).axes.find((a) => a.id === head.axisId);
  const mid = axisOn(205);
  assert.ok(mid.ripeness[0] > mid.ripeness.at(-1), 'the bottom ripens first');
  const done = axisOn(260);
  assert.equal(done.budding, false);
  assert.ok(done.ripeness.every((r) => r > 0.6), `ripeness ${done.ripeness}`);
});
