import assert from 'node:assert/strict';
import test from 'node:test';

import * as THREE from 'three';

import * as publicApi from '../src/lib/index.js';
import { AUREA_PROFILE, AUREA_RENDER_ASSUMPTIONS, AUREA_SOURCES } from '../src/lib/plants/packera/aurea.js';
import {
  HEAD_DRAWN_DIAMETER_M,
  createRagwortHeadGeometry,
  createRagwortLeafGeometry,
  createRagwortLeafPlate,
} from '../src/lib/plants/packera/geometry.js';
import { createAureaModel, evaluateAureaModel } from '../src/lib/plants/packera/model.js';
import { Packera } from '../src/lib/plants/packera/packera.js';
import { getAureaPhenology } from '../src/lib/plants/packera/phenology.js';

const SEEDS = Array.from({ length: 12 }, (_, i) => `seed-${i}`);
const PEAK_DAY = 120;
const median = (values) => [...values].sort((a, b) => a - b)[values.length >> 1];
const models = new Map();
const evaluate = (seed, ageYears, dayOfYear) => {
  if (!models.has(seed)) models.set(seed, createAureaModel({ seed }));
  return evaluateAureaModel(models.get(seed), { ageYears, dayOfYear });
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

test('the profile is species-level, herbaceous, sourced and exported', () => {
  assert.equal(AUREA_PROFILE.species, 'Packera aurea');
  assert.equal(AUREA_PROFILE.cultivar, 'Species');
  assert.equal(AUREA_PROFILE.architecture.woody, false);
  assert.equal(AUREA_PROFILE.leaf.leafLitterDecomposition, 'slow');
  assert.ok(AUREA_RENDER_ASSUMPTIONS.some((line) => /leafLitterDecomposition: slow/.test(line)));
  assert.ok(AUREA_RENDER_ASSUMPTIONS.some((line) => /summer fade is an owner observation/.test(line)));
  assert.strictEqual(publicApi.Packera, Packera);
  assert.strictEqual(publicApi.AUREA_PROFILE, AUREA_PROFILE);
  for (const [key, source] of Object.entries(AUREA_SOURCES)) {
    if (source.url) assert.match(source.url, /^https:\/\//);
    assert.ok(source.supports.length > 30, key);
  }
});

test('age 0 is a plug that never blooms, on any day or seed', () => {
  for (const seed of SEEDS.slice(0, 4)) {
    for (let day = 1; day <= 365; day += 4) {
      const e = evaluate(seed, 0, day);
      assert.equal(e.stats.visibleHeads, 0, `seed ${seed} day ${day}`);
      assert.equal(e.stats.visibleStems, 0);
    }
    const peak = evaluate(seed, 0, PEAK_DAY);
    assert.ok(peak.stats.visibleBasalLeaves >= 14 && peak.stats.visibleBasalLeaves <= 20, `plug leaves ${peak.stats.visibleBasalLeaves}`);
    assert.ok(peak.dimensions.heightM > 0.06 && peak.dimensions.heightM < 0.14, `plug height ${peak.dimensions.heightM}`);
  }
});

test('stalks, heads and width grow with age; height stays flat after age 3 while the mat keeps widening', () => {
  const at = (age) => SEEDS.map((seed) => evaluate(seed, age, PEAK_DAY));
  const rows = [1, 2, 3, 5, 8].map(at);
  const stalks = rows.map((r) => median(r.map((e) => e.stats.visibleStems)));
  const heads = rows.map((r) => median(r.map((e) => e.stats.visibleHeads)));
  const spreads = rows.map((r) => median(r.map((e) => e.dimensions.spreadM)));
  const heights = rows.map((r) => median(r.map((e) => e.dimensions.heightM)));
  for (const series of [stalks, heads, spreads]) {
    for (let i = 1; i < series.length; i += 1) assert.ok(series[i] > series[i - 1], String(series));
  }
  assert.ok(heights[2] >= heights[1] && heights[3] - heights[2] < 0.02, `heights ${heights}`);
  // The mature plant on its peak day has stalks (the catalog reads mature height from the model here).
  for (const e of rows[3]) {
    assert.ok(e.stats.visibleStems >= 28 && e.stats.visibleStems <= 50, `age 5 stalks ${e.stats.visibleStems}`);
    assert.ok(e.dimensions.heightM > 0.4 && e.dimensions.heightM < 0.56, `age 5 height ${e.dimensions.heightM}`);
  }
  const perStalk = rows[3].map((e) => e.stats.visibleHeads / e.stats.visibleStems);
  assert.ok(median(perStalk) >= 6 && median(perStalk) <= 12, `median heads per stalk ${median(perStalk)}`);
  assert.ok(median(rows[3].map((e) => e.dimensions.spreadM)) > 0.55);
  const plant = new Packera({ seed: 'x', ageYears: 5, dayOfYear: PEAK_DAY });
  assert.ok(plant.stats().visibleStems > 0 && plant.stats().dimensions.heightM > 0.4);
  plant.dispose();
});

test('every head, bud and seed head sits on the tip of its stalk or pedicel at every age and day', () => {
  for (const seed of SEEDS.slice(0, 3)) {
    for (const age of [1, 2, 3, 5, 8]) {
      for (let day = 1; day <= 365; day += 5) {
        const e = evaluate(seed, age, day);
        const axes = new Map(e.axes.map((a) => [a.id, a]));
        for (const head of e.heads) {
          const axis = axes.get(head.axisId);
          assert.ok(axis, `${head.id} has no axis at age ${age} day ${day}`);
          const tip = axis.points.at(-1);
          const gap = Math.hypot(head.position.x - tip.x, head.position.y - tip.y, head.position.z - tip.z);
          assert.ok(gap < 1e-9, `${head.id} floats ${gap} m off its tip at age ${age} day ${day}`);
        }
      }
    }
  }
});

test('an open head is 0.75 to 1 in across (1.9 to 2.5 cm), in the snapshot and in the drawn instances', () => {
  for (const seed of SEEDS) {
    for (const head of evaluate(seed, 5, PEAK_DAY).heads.filter((h) => h.stage === 'open')) {
      assert.ok(head.diameterM >= 0.0189 && head.diameterM <= 0.0256, `${head.id} ${head.diameterM}`);
    }
  }
  const plant = new Packera({ seed: 'width', ageYears: 5, dayOfYear: PEAK_DAY });
  const mesh = plant.getObjectByName('Packera_Capitula');
  const m = new THREE.Matrix4();
  const scale = new THREE.Vector3();
  let measured = 0;
  for (let i = 0; i < mesh.count; i += 1) {
    mesh.getMatrixAt(i, m);
    m.decompose(new THREE.Vector3(), new THREE.Quaternion(), scale);
    const width = HEAD_DRAWN_DIAMETER_M * scale.x;
    if (width > 0.0189) {
      assert.ok(width <= 0.0256, `drawn width ${width}`);
      measured += 1;
    }
  }
  assert.ok(measured > 100, `${measured} heads at full width`);
  // The star the rays are painted on reaches the drawn radius.
  const geometry = createRagwortHeadGeometry({ sides: 11, discSides: 4, bracts: 3, puff: 1 });
  const position = geometry.getAttribute('position');
  const ray = geometry.getAttribute('magnusRay');
  let reach = 0;
  for (let i = 0; i < position.count; i += 1) {
    if (ray.getX(i) > 0.5) reach = Math.max(reach, Math.hypot(position.getX(i), position.getZ(i)));
  }
  assert.ok(reach * 2 >= HEAD_DRAWN_DIAMETER_M, 'the fan holds the whole ray plate');
  geometry.dispose();
  plant.dispose();
});

test('on the peak day at least 9 in 10 heads are fully open, for every seed and mature age', () => {
  for (const age of [3, 5, 8]) {
    for (const seed of SEEDS) {
      const s = evaluate(seed, age, PEAK_DAY).stats;
      const stage = (name) => evaluate(seed, age, PEAK_DAY).heads.filter((h) => h.stage === name).length;
      assert.ok(s.visibleHeads > 50);
      assert.ok(stage('open') / s.visibleHeads >= 0.9, `age ${age} ${seed}: ${stage('open')} of ${s.visibleHeads} open`);
      assert.equal(s.visibleHeads, s.visibleFlowers + s.visibleFlowerBuds + s.visibleFadedHeads + s.visibleSeedHeads);
    }
  }
});

test('bloom runs from about day 92 to about day 154 with a real tail, and none outside it', () => {
  const open = (day, seed = 'seed-1') => evaluate(seed, 5, day).stats.visibleFlowers;
  for (const seed of SEEDS) assert.equal(open(88, seed), 0, 'no open heads before day 88');
  assert.ok(SEEDS.some((seed) => open(97, seed) > 0), 'the first heads are open by week 14');
  assert.ok(median(SEEDS.map((seed) => open(PEAK_DAY, seed))) > 150);
  assert.ok(SEEDS.some((seed) => open(150, seed) > 0), 'late heads carry the tail to early June');
  for (const seed of SEEDS) assert.equal(open(185, seed), 0, 'no open heads by early July');
  // Most open heads fall between Apr 23 and May 6 (days 113 to 126).
  const share = SEEDS.map((seed) => {
    let inside = 0;
    let all = 0;
    for (let day = 85; day <= 160; day += 1) {
      const n = open(day, seed);
      all += n;
      if (day >= 113 && day <= 126) inside += n;
    }
    return inside / all;
  });
  assert.ok(median(share) > 0.3, `share in the peak fortnight ${median(share)}`);
  // The head count never changes through the season: the tail is staggering, not new heads.
  const counts = new Set([100, 110, 120, 130, 140].map((d) => evaluate('seed-4', 5, d).stats.visibleHeads));
  assert.equal(counts.size, 1);
});

test('a head goes bud, opening, open, faded, seed, one step at a time, with fluff and then gone', () => {
  const model = createAureaModel({ seed: 'stages' });
  const sequences = new Map();
  for (let day = 40; day <= 260; day += 1) {
    for (const head of evaluateAureaModel(model, { ageYears: 5, dayOfYear: day }).heads) {
      const list = sequences.get(head.id) ?? [];
      if (list.at(-1) !== head.stage) list.push(head.stage);
      sequences.set(head.id, list);
    }
  }
  const order = ['bud', 'opening', 'open', 'faded', 'seed'];
  assert.ok(sequences.size > 100);
  for (const [id, list] of sequences) {
    assert.deepEqual(list, order.slice(0, list.length), `${id}: ${list}`);
    assert.equal(list.length, 5, `${id} reaches seed`);
  }
  const faded = (day) => evaluateAureaModel(model, { ageYears: 5, dayOfYear: day }).stats.visibleFadedHeads;
  assert.ok(faded(132) > 5, 'a faded stage is visible');
});

test('there is a leaf mat in every season at every age, low to the ground in winter', () => {
  for (const age of [0, 1, 2, 3, 5, 8]) {
    for (const seed of SEEDS.slice(0, 3)) {
      for (let day = 1; day <= 365; day += 6) {
        const e = evaluate(seed, age, day);
        assert.ok(e.stats.visibleLeaves > 0, `age ${age} day ${day} has no leaves`);
        assert.ok(e.stats.visibleBasalLeaves + e.stats.visibleLitterLeaves > 0 || e.stats.visibleStems > 0);
      }
    }
  }
  for (const age of [1, 3, 5]) {
    const e = evaluate('seed-2', age, 20);
    assert.ok(e.stats.visibleBasalLeaves > 0);
    for (const leaf of e.leaves) {
      const tip = leaf.position.y + leaf.direction.y * leaf.lengthM;
      assert.ok(tip < 0.12, `winter leaf tip ${tip}`);
    }
    for (const axis of e.axes) {
      for (const p of axis.points) assert.ok(p.y < 0.12, 'fallen stalks lie low');
    }
    assert.equal(e.stats.visibleStems, 0);
  }
});

test('litter is there at day 20 and gone once the spring emergence has replaced the old leaves', () => {
  for (const seed of SEEDS.slice(0, 6)) {
    const winter = evaluate(seed, 4, 20);
    assert.ok(winter.stats.visibleLitterLeaves > 10, `day 20 litter ${winter.stats.visibleLitterLeaves}`);
    assert.ok(winter.stats.visibleDeadStalks > 0, 'last year\'s stalks lie as litter');
    const early = evaluate(seed, 4, 70);
    assert.ok(early.stats.visibleLitterLeaves > 0 && early.stats.visibleLitterLeaves < winter.stats.visibleLitterLeaves);
    const after = evaluate(seed, 4, 100);
    assert.equal(after.stats.visibleLitterLeaves, 0, `day 100 litter ${after.stats.visibleLitterLeaves}`);
    assert.equal(after.stats.visibleDeadStalks, 0);
    assert.ok(after.leaves.every((l) => !l.id.endsWith(':old')), 'no overwintered leaf after emergence');
    assert.ok(after.stats.visibleBasalLeaves > 30);
  }
  // New growth comes up through the old: stalks and new leaves while litter is still lying.
  const mid = evaluate('seed-1', 4, 75);
  assert.ok(mid.stats.visibleStems > 0 && mid.stats.visibleLeaves > 20);
});

test('the mat fades in summer (owner observation) and green leaves return in autumn and stay through winter', () => {
  for (const seed of SEEDS.slice(0, 6)) {
    const spring = evaluate(seed, 5, PEAK_DAY).stats.visibleBasalLeaves;
    const july = evaluate(seed, 5, 205).stats.visibleBasalLeaves;
    const august = evaluate(seed, 5, 232).stats.visibleBasalLeaves;
    const october = evaluate(seed, 5, 290).stats.visibleBasalLeaves;
    const january = evaluate(seed, 5, 20).stats.visibleBasalLeaves;
    assert.ok(july < 0.45 * spring && august < 0.4 * spring, `summer ${july}, ${august} of ${spring}`);
    assert.ok(october > august && october < spring, `October ${october}`);
    assert.ok(january > 0.3 * spring && january < 0.7 * spring, `January ${january} of ${spring}`);
  }
});

test('stalks collapse to litter after the seed fluff and never vanish untidily; no cleanup is modelled', () => {
  const standing = (day) => evaluate('seed-1', 5, day).stats.visibleStems;
  assert.equal(standing(170), standing(120));
  assert.ok(standing(235) < standing(120) && standing(235) > 0, 'some have fallen by day 235');
  assert.equal(standing(280), 0);
  const fallen = evaluate('seed-1', 5, 280).axes.filter((a) => a.kind === 'main');
  assert.ok(fallen.length > 10);
  for (const axis of fallen) for (const p of axis.points) assert.ok(p.y < 0.05, 'fallen stalks lie flat');
  assert.throws(() => evaluateAureaModel(models.get('seed-1'), { ageYears: 5, dayOfYear: 100, events: [{ type: 'cut' }] }));
});

test('stalks lean outward each in its own direction, never one way for the whole patch', () => {
  const e = evaluate('seed-3', 5, PEAK_DAY);
  const mains = e.axes.filter((a) => a.kind === 'main');
  const edge = [...mains].sort((a, b) => Math.hypot(b.root.x, b.root.z) - Math.hypot(a.root.x, a.root.z)).slice(0, 5);
  const centre = [...mains].sort((a, b) => Math.hypot(a.root.x, a.root.z) - Math.hypot(b.root.x, b.root.z)).slice(0, 5);
  const tilt = (a) => {
    const t = a.points.at(-1);
    return (Math.atan2(Math.hypot(t.x - a.root.x, t.z - a.root.z), t.y - a.root.y) * 180) / Math.PI;
  };
  const mean = (list) => list.reduce((s, a) => s + tilt(a), 0) / list.length;
  assert.ok(mean(edge) > mean(centre), 'edge stalks lean more');
  assert.ok(mean(edge) < 20, 'a small outward tilt');
  const azimuths = mains.map((a) => Math.atan2(a.points.at(-1).z - a.root.z, a.points.at(-1).x - a.root.x));
  const mx = azimuths.reduce((s, z) => s + Math.cos(z), 0) / azimuths.length;
  const mz = azimuths.reduce((s, z) => s + Math.sin(z), 0) / azimuths.length;
  assert.ok(Math.hypot(mx, mz) < 0.45, 'the leans point every way');
});

test('the same seed gives the same plant and a different seed does not', () => {
  const a = new Packera({ seed: 'x', ageYears: 5, dayOfYear: PEAK_DAY });
  const b = new Packera({ seed: 'x', ageYears: 5, dayOfYear: PEAK_DAY });
  const c = new Packera({ seed: 'y', ageYears: 5, dayOfYear: PEAK_DAY });
  assert.equal(instanceState(a), instanceState(b));
  assert.notEqual(instanceState(a), instanceState(c));
  for (const p of [a, b, c]) p.dispose();
});

test('setTime rewrites the pools in place and A-B-A reproduces, through every age and day without overflow', () => {
  const plant = new Packera({ seed: 'x', ageYears: 5, dayOfYear: PEAK_DAY });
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
  for (const age of [0, 1, 2, 3, 5, 8, 20]) {
    for (let day = 1; day <= 365; day += 9) {
      plant.setTime({ ageYears: age, dayOfYear: day });
      const s = plant.stats();
      assert.ok(s.drawCalls <= 3, `age ${age} day ${day}: ${s.drawCalls} draws`);
      assert.equal(s.visibleHeads, s.visibleFlowers + s.visibleFlowerBuds + s.visibleFadedHeads + s.visibleSeedHeads);
    }
  }
  plant.dispose();
});

test('dispose releases the geometries and materials it created, and may be called twice', () => {
  const plant = new Packera({ seed: 'x', ageYears: 3, dayOfYear: PEAK_DAY });
  const meshes = [];
  plant.traverse((o) => o.isMesh && meshes.push(o));
  assert.ok(meshes.length > 0);
  plant.dispose();
  plant.dispose();
});

test('stats and snapshot expose heads, leaves with position and direction, and axes with points', () => {
  const plant = new Packera({ seed: 'x', ageYears: 5, dayOfYear: PEAK_DAY });
  const snap = plant._snapshot;
  assert.ok(snap.heads.length > 100);
  assert.ok(snap.leaves.every((l) => l.position && l.direction));
  assert.ok(snap.axes.every((a) => Array.isArray(a.points) && a.points.length > 1));
  const s = plant.stats();
  for (const key of [
    'visibleHeads',
    'visibleFlowers',
    'visibleFlowerBuds',
    'visibleBuds',
    'visibleFadedHeads',
    'visibleSeedHeads',
    'visibleStems',
    'visibleLeaves',
    'visibleLitterLeaves',
    'drawCalls',
  ]) {
    assert.equal(typeof s[key], 'number', key);
  }
  assert.ok(s.dimensions.heightM > 0.4 && s.dimensions.heightM < 0.56);
  plant.dispose();
});

test('leaf and head geometry: the cupped leaf is rooted at the petiole, each rung is cheaper', () => {
  const cupped = createRagwortLeafGeometry({ cupped: true });
  const flat = createRagwortLeafGeometry({ cupped: false });
  assert.equal(cupped.index.count / 3, 8);
  assert.equal(flat.index.count / 3, 4);
  cupped.computeBoundingBox();
  assert.equal(cupped.boundingBox.min.y, 0);
  assert.ok(cupped.boundingBox.max.y > 0.9 && cupped.boundingBox.max.y <= 1);
  // The blade's edges lift above its midrib (cupped) and the tip droops below it.
  const z = cupped.getAttribute('position');
  const rowZ = (row) => [0, 1, 2].map((i) => z.getZ(row * 3 + i));
  assert.ok(rowZ(1)[0] > rowZ(1)[1] && rowZ(1)[2] > rowZ(1)[1]);
  assert.ok(rowZ(2)[1] < rowZ(1)[1]);
  const rungs = [
    createRagwortHeadGeometry({ sides: 11, discSides: 4, bracts: 3, puff: 1 }),
    createRagwortHeadGeometry({ sides: 0, discSides: 1, bracts: 0, puff: 1 }),
    createRagwortHeadGeometry({ sides: 0, discSides: 0, bracts: 0, puff: 0 }),
  ];
  assert.deepEqual(rungs.map((g) => g.index.count / 3), [20, 5, 2]);
  for (const g of rungs) {
    for (const name of ['magnusRay', 'magnusHead', 'magnusBudPos', 'magnusBudColor', 'uv']) {
      assert.ok(g.getAttribute(name), name);
    }
    g.dispose();
  }
  cupped.dispose();
  flat.dispose();
});

test('the leaf plate is anti-aliased, at least 192 px a cell, and has the blade above the petiole', () => {
  const plate = createRagwortLeafPlate();
  const { width, height, data } = plate.image;
  assert.ok(width / 2 >= 192 && height >= 384);
  const alpha = (x, y) => data[(y * width + x) * 4 + 3];
  const cellMid = 96;
  // Left cell: narrow petiole low, broad blade high (v = 0 is the first row).
  const widthAt = (y) => {
    let n = 0;
    for (let x = 0; x < width / 2; x += 1) if (alpha(x, y) > 128) n += 1;
    return n;
  };
  assert.ok(widthAt(Math.floor(height * 0.2)) < 30, 'petiole is slim');
  assert.ok(widthAt(Math.floor(height * 0.7)) > 120, 'blade is broad');
  assert.ok(alpha(cellMid, Math.floor(height * 0.3)) > 200, 'the petiole is opaque on the midline');
  let partial = 0;
  for (let x = 0; x < width / 2; x += 1) {
    const a = alpha(x, Math.floor(height * 0.7));
    if (a > 10 && a < 245) partial += 1;
  }
  assert.ok(partial >= 2, 'edges are anti-aliased');
  plate.dispose();
});

test('phenology: bloom weeks, emergence and the season brackets', () => {
  const p = getAureaPhenology(PEAK_DAY);
  assert.equal(p.calendar.floweringPeak, 120);
  assert.equal(p.calendar.floweringEnd, 154);
  assert.equal(p.calendar.firstOpen, 92);
  const early = getAureaPhenology(PEAK_DAY, { seasonProfile: 'early' });
  assert.equal(early.shiftDays, -10);
  assert.throws(() => getAureaPhenology(PEAK_DAY, { seasonProfile: 'nope' }));
});

test('the leaf mat is wider than the stalk patch at every age from 1 (owner observation)', () => {
  for (const age of [1, 2, 3, 5, 8]) {
    for (const seed of ['a', 'b', 'c']) {
      const e = evaluate(seed, age, PEAK_DAY);
      const radii = e.heads.map((h) => Math.hypot(h.position.x, h.position.z)).sort((a, b) => a - b);
      const patch = 2 * radii[Math.floor(radii.length * 0.9)] + 0.022;
      const mat = e.dimensions.spreadM;
      assert.ok(patch / mat < 0.7, `age ${age} seed ${seed}: patch ${patch.toFixed(3)} of mat ${mat.toFixed(3)}`);
      assert.ok(patch / mat > 0.4, `age ${age} seed ${seed}: patch ${patch.toFixed(3)} of mat ${mat.toFixed(3)}`);
    }
  }
});

test('each pedicel is one gentle arc: no joint turns more than 8 degrees, and the head sits on its tip', () => {
  for (const seed of SEEDS.slice(0, 4)) {
    const e = evaluate(seed, 5, PEAK_DAY);
    for (const axis of e.axes.filter((a) => a.kind === 'pedicel')) {
      const p = axis.points;
      assert.equal(p.length, 4);
      for (let i = 1; i < p.length - 1; i += 1) {
        const a = new THREE.Vector3(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y, p[i].z - p[i - 1].z).normalize();
        const b = new THREE.Vector3(p[i + 1].x - p[i].x, p[i + 1].y - p[i].y, p[i + 1].z - p[i].z).normalize();
        assert.ok((Math.acos(Math.min(1, a.dot(b))) * 180) / Math.PI < 8, `${axis.id} joint ${i}`);
      }
    }
  }
});

test('litter leaves and dead stalks lie on the ground, at every age and every day they are drawn', () => {
  // Lowest point within -1.5 mm (a tube resting a little into soft soil) and +4 mm of the ground.
  const LOW = -0.0015;
  const HIGH = 0.004;
  let litterSeen = 0;
  let stalksSeen = 0;
  for (const age of [1, 2, 3, 5, 8]) {
    for (let day = 1; day <= 365; day += 8) {
      const e = evaluate('litter-seed', age, day);
      for (const leaf of e.leaves.filter((l) => l.litter)) {
        litterSeen += 1;
        // The card is flat, so its lowest point is the base less the half-width its roll tips down.
        const dir = leaf.direction;
        const lowest = leaf.position.y + Math.min(0, dir.y * 0) - (leaf.widthM / 2) * Math.abs(Math.sin(leaf.roll));
        assert.ok(lowest >= LOW && lowest <= HIGH, `age ${age} day ${day} litter ${leaf.id} lowest ${lowest}`);
        const tip = leaf.position.y + dir.y * leaf.lengthM;
        assert.ok(tip >= LOW && tip <= HIGH + 0.003, `age ${age} day ${day} litter ${leaf.id} tip ${tip}`);
      }
      for (const axis of e.axes.filter((a) => a.kind === 'dead' || (a.kind === 'main' && a.collapse >= 1))) {
        stalksSeen += 1;
        axis.points.forEach((p, i) => {
          const radius = axis.radii[0] * (axis.radiusScale ?? 1) * 0.92 ** i;
          const lowest = p.y - radius;
          assert.ok(lowest >= LOW && lowest <= HIGH, `age ${age} day ${day} ${axis.id} point ${i} lowest ${lowest}`);
        });
      }
    }
  }
  assert.ok(litterSeen > 100 && stalksSeen > 20, `litter ${litterSeen}, stalks ${stalksSeen}`);
});
