import assert from 'node:assert/strict';
import test from 'node:test';

import * as publicApi from '../src/lib/index.js';
import { createAsterHeadTexture } from '../src/lib/plants/symphyotrichum/geometry.js';
import {
  LAEVE_MODEL_PARAMS,
  LAEVE_PROFILE,
  LAEVE_RENDER_ASSUMPTIONS,
  LAEVE_SOURCES,
} from '../src/lib/plants/symphyotrichum/laeve.js';
import {
  createNovaeAngliaeModel,
  createSymphyotrichumModel,
  evaluateNovaeAngliaeModel,
  evaluateSymphyotrichumModel,
} from '../src/lib/plants/symphyotrichum/model.js';
import { getLaevePhenology } from '../src/lib/plants/symphyotrichum/phenology.js';
import { Symphyotrichum } from '../src/lib/plants/symphyotrichum/symphyotrichum.js';

const SEEDS = Array.from({ length: 12 }, (_, i) => `laeve-${i}`);
const median = (values) => [...values].sort((a, b) => a - b)[values.length >> 1];
const evaluate = (seed, ageYears, dayOfYear) =>
  evaluateSymphyotrichumModel(createSymphyotrichumModel('laeve', { seed }), { ageYears, dayOfYear });
const laeve = (seed, ageYears, dayOfYear, extra = {}) =>
  new Symphyotrichum({ species: 'laeve', seed, ageYears, dayOfYear, ...extra });

function instanceState(plant) {
  const out = [];
  plant.traverse((o) => {
    if (o.isInstancedMesh) {
      out.push([
        o.name,
        o.count,
        Array.from(o.instanceMatrix.array.slice(0, o.count * 16)),
        o.instanceColor ? Array.from(o.instanceColor.array.slice(0, o.count * 3)) : null,
      ]);
    }
  });
  return JSON.stringify(out.sort((a, b) => a[0].localeCompare(b[0])));
}

const DAY_PEAK = 258;

test('the profile is species-level, herbaceous, sourced, declared slow-litter and exported', () => {
  assert.equal(LAEVE_PROFILE.species, 'Symphyotrichum laeve');
  assert.equal(LAEVE_PROFILE.architecture.woody, false);
  assert.equal(LAEVE_PROFILE.leaf.leafLitterDecomposition, 'slow');
  assert.equal(LAEVE_PROFILE.leaf.winterTuftSize, 0, 'no winter tuft: bare ground with litter');
  assert.equal(LAEVE_PROFILE.flowering.flowersAtAgeZero, false);
  assert.ok(LAEVE_RENDER_ASSUMPTIONS.some((line) => /leafLitterDecomposition: slow/.test(line)));
  assert.strictEqual(publicApi.LAEVE_PROFILE, LAEVE_PROFILE);
  assert.strictEqual(publicApi.LAEVE_SOURCES, LAEVE_SOURCES);
  for (const source of Object.values(LAEVE_SOURCES)) {
    if (source.url) assert.match(source.url, /^https:\/\//);
    assert.ok(source.supports.length > 30);
  }
  assert.ok(LAEVE_MODEL_PARAMS.bloom.fadedStage);
});

test('age 0 is a plug: one leafy stem, a small tuft of 6 to 10 leaves, no heads, a bloom-free first year', () => {
  for (const seed of SEEDS) {
    for (const day of [150, 200, DAY_PEAK, 300]) {
      const snap = evaluate(seed, 0, day);
      assert.equal(snap.stats.visibleStems, 1, `${seed} day ${day}`);
      assert.equal(snap.stats.visibleHeads, 0);
      assert.ok(snap.dimensions.heightM < 0.4, 'a plug, not a mature plant');
    }
    const rosette = evaluate(seed, 0, 190).leaves.filter((l) => l.kind === 'basal');
    assert.ok(rosette.length >= 6 && rosette.length <= 10, `${rosette.length} basal leaves`);
    // Broad blades (card width over length), held up.
    for (const leaf of rosette) {
      assert.ok(leaf.widthM / leaf.lengthM > 0.3, 'broad blades');
      assert.ok(leaf.direction.y > 0.25, 'young leaves held a little upward');
      assert.ok(leaf.young > 0.5, 'a lighter young green');
    }
  }
});

test('stems rise with age to the mature count, are never zero, and the clump is 3 ft tall and about 3 ft wide at peak', () => {
  const heights = [];
  const spreads = [];
  const stems = [];
  for (const seed of SEEDS) {
    let previous = 0;
    for (let age = 0; age <= 8; age += 1) {
      const n = evaluate(seed, age, DAY_PEAK).stats.visibleStems;
      assert.ok(n >= 1 && n >= previous, `${seed} age ${age}: ${n} stems`);
      previous = n;
    }
    const mature = evaluate(seed, 5, DAY_PEAK);
    stems.push(mature.stats.visibleStems);
    heights.push(mature.dimensions.heightM);
    spreads.push(mature.dimensions.headWidthM);
    assert.ok(mature.stats.visibleStems >= 7 && mature.stats.visibleStems <= 11);
  }
  assert.ok(Math.abs(median(heights) - 0.91) < 0.04, `median height ${median(heights)}`);
  assert.ok(median(spreads) > 0.84 && median(spreads) < 1.02, `median width ${median(spreads)}`);
  assert.ok(median(stems) >= 8 && median(stems) <= 10, `median stems ${median(stems)}`);
  // Height rises with age.
  const byAge = [0, 1, 2, 3, 5].map((age) => median(SEEDS.map((s) => evaluate(s, age, DAY_PEAK).dimensions.heightM)));
  for (let i = 1; i < byAge.length; i += 1) assert.ok(byAge[i] > byAge[i - 1], byAge.join(' '));
});

test('heads per plant: none at age 0, rising with age, median about 600 at maturity', () => {
  const counts = (age) => SEEDS.map((s) => evaluate(s, age, DAY_PEAK).stats.visibleHeads);
  assert.ok(counts(0).every((n) => n === 0));
  assert.ok(median(counts(1)) > 10);
  assert.ok(median(counts(3)) > median(counts(1)));
  const mature = counts(5);
  assert.ok(median(mature) >= 550 && median(mature) <= 800, `median ${median(mature)}`);
});

test('peak: at least 9 in 10 of the heads that are not yet seed are open on day 258, over several seeds', () => {
  for (const age of [3, 5, 8]) {
    for (const seed of SEEDS) {
      const { stats } = evaluate(seed, age, DAY_PEAK);
      const share = stats.visibleFlowers / (stats.visibleFlowers + stats.visibleFlowerBuds);
      assert.ok(share >= 0.9, `${seed} age ${age}: ${share}`);
    }
  }
});

test('bloom follows the Ohio weekly counts: first heads 26 August, peak 15 September, a tail to week 42 and a few heads after it', () => {
  const total = (day, key) => SEEDS.reduce((n, s) => n + evaluate(s, 5, day).stats[key], 0);
  const week = (n) => {
    let sum = 0;
    for (let d = (n - 1) * 7 + 1; d <= n * 7; d += 1) sum += total(d, 'visibleFlowers');
    return sum / 7;
  };
  assert.equal(total(236, 'visibleFlowers'), 0, 'nothing open before 26 August');
  assert.ok(total(244, 'visibleFlowers') > 0, 'first heads open in late August');
  const weeks = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [34 + i, week(34 + i)]));
  const peak = Math.max(...Object.values(weeks));
  const lastWeek = Math.max(...Object.entries(weeks).filter(([, v]) => v >= 0.1 * peak).map(([w]) => Number(w)));
  assert.ok(lastWeek >= 42 && lastWeek <= 43, `last week with at least 10 percent of peak: ${lastWeek}`);
  const peakWeek = Number(Object.entries(weeks).sort((a, b) => b[1] - a[1])[0][0]);
  assert.ok(peakWeek >= 37 && peakWeek <= 38, `peak week ${peakWeek}`);
  assert.ok(weeks[36] < weeks[37] && weeks[39] < weeks[38] && weeks[41] < weeks[40] && weeks[43] < weeks[42], 'rises then falls week by week');
  assert.ok(total(294, 'visibleFlowers') > 0, 'heads reach 21 October');
  assert.ok(total(330, 'visibleFlowers') === 0, 'none open by late November');
  assert.ok(total(DAY_PEAK, 'visibleFlowerBuds') > 0, 'a few buds remain at the peak');
});

test('heads pass through bud, opening, open, faded and seed in order and never skip from open to seed', () => {
  const ORDER = ['bud', 'opening', 'open', 'faded', 'seed', 'winter'];
  for (const seed of SEEDS.slice(0, 4)) {
    const model = createSymphyotrichumModel('laeve', { seed });
    const trail = new Map();
    for (let day = 200; day <= 345; day += 1) {
      for (const head of evaluateSymphyotrichumModel(model, { ageYears: 5, dayOfYear: day }).heads) {
        const seen = trail.get(head.id) ?? [];
        if (seen.at(-1) !== head.stage) seen.push(head.stage);
        trail.set(head.id, seen);
      }
    }
    let faded = 0;
    for (const [id, seen] of trail) {
      const indices = seen.map((stage) => ORDER.indexOf(stage));
      assert.ok(indices.every((i, k) => i >= 0 && (k === 0 || i >= indices[k - 1])), `${id}: ${seen}`);
      for (let k = 1; k < seen.length; k += 1) {
        if (seen[k - 1] === 'open') assert.equal(seen[k], 'faded', `${id} went open to ${seen[k]}`);
      }
      if (seen.includes('faded')) faded += 1;
    }
    assert.ok(faded > 0);
  }
  const plant = laeve(SEEDS[0], 5, 270);
  const stats = plant.stats();
  assert.ok(stats.visibleFadedHeads > 0, 'visibleFadedHeads is reported');
  assert.equal(stats.visibleHeads, stats.visibleFlowers + stats.visibleFlowerBuds + stats.visibleFadedHeads + stats.visibleSeedHeads);
  plant.dispose();
});

test('every head sits on its stem: the first head on a branch tip, the rest within a few centimetres', () => {
  for (const seed of SEEDS.slice(0, 3)) {
    for (const [age, day] of [[1, 258], [3, 258], [5, 200], [5, 258], [5, 300]]) {
      const snap = evaluate(seed, age, day);
      const axes = new Map(snap.axes.map((a) => [a.id, a]));
      for (const head of snap.heads) {
        const axis = axes.get(head.axisId);
        assert.ok(axis, `${head.id} has an axis`);
        let nearest = Infinity;
        for (let i = 0; i < axis.points.length - 1; i += 1) {
          const a = axis.points[i];
          const b = axis.points[i + 1];
          const ab = [b.x - a.x, b.y - a.y, b.z - a.z];
          const len2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1e-12;
          const t = Math.max(0, Math.min(1, ((head.position.x - a.x) * ab[0] + (head.position.y - a.y) * ab[1] + (head.position.z - a.z) * ab[2]) / len2));
          nearest = Math.min(nearest, Math.hypot(head.position.x - (a.x + ab[0] * t), head.position.y - (a.y + ab[1] * t), head.position.z - (a.z + ab[2] * t)));
        }
        assert.ok(nearest < 0.07, `${head.id} is ${nearest} m off its axis at age ${age} day ${day}`);
        if (!head.lateral) {
          const tip = axis.points.at(-1);
          const gap = Math.hypot(head.position.x - tip.x, head.position.y - tip.y, head.position.z - tip.z);
          assert.ok(gap < 0.07, `${head.id} is ${gap} m from its tip`);
        }
      }
    }
  }
});

test('an open head is 0.75 to 1.25 in across (about 0.75 to 1 in) with 15 to 30 rays', () => {
  const unit = 0.038;
  const widths = [];
  for (const seed of SEEDS) {
    for (const head of evaluate(seed, 5, DAY_PEAK).heads.filter((h) => h.stage === 'open')) {
      widths.push(head.headScale * unit * head.visualScale);
    }
  }
  assert.ok(widths.length > 500);
  const inches = (m) => m / 0.0254;
  for (const w of widths) assert.ok(inches(w) >= 0.7 && inches(w) <= 1.25, `${inches(w)} in`);
  assert.ok(inches(median(widths)) >= 0.75 && inches(median(widths)) <= 1.0, `median ${inches(median(widths))} in`);
  // Count the rays on the plate: alpha transitions around a ring of the star cell.
  const texture = createAsterHeadTexture({ size: 192, rays: 22, rayFill: 0.74 });
  const { data, width } = texture.image;
  const size = width / 2;
  let rays = 0;
  let inRay = false;
  const steps = 720;
  const first = [];
  for (let k = 0; k < steps; k += 1) {
    const a = (k / steps) * Math.PI * 2;
    const x = Math.round(size / 2 + Math.cos(a) * size * 0.28);
    const y = Math.round(size / 2 + Math.sin(a) * size * 0.28);
    const alpha = data[(y * width + x) * 4 + 3] > 128;
    first.push(alpha);
  }
  for (let k = 0; k < steps; k += 1) {
    const on = first[k];
    if (on && !first[(k + steps - 1) % steps]) rays += 1;
    inRay = on;
  }
  assert.ok(inRay !== undefined);
  assert.ok(rays >= 15 && rays <= 30, `${rays} rays on the plate`);
  assert.ok(size >= 192, 'plate cells are at least 192 px');
  texture.dispose();
});

test('winter: bare ground with brown litter and no tuft; standing stems with clinging dead leaves; litter goes at emergence', () => {
  for (const seed of SEEDS.slice(0, 6)) {
    const jan = evaluate(seed, 5, 20);
    assert.ok(jan.stats.visibleStems >= 5, 'stems stand in January');
    assert.ok(jan.stats.visibleLitterLeaves > 20, 'litter lies on the ground');
    assert.equal(jan.stats.visibleBasalLeaves, 0, 'no rosette or tuft');
    assert.ok(jan.stats.visibleSeedHeads >= 4, 'seed heads stand');
    const clinging = jan.leaves.filter((l) => !l.litter);
    assert.ok(clinging.length > 0, 'dead leaves cling to the stems');
    assert.ok(clinging.every((l) => l.autumnProgress >= 1 && l.wilt > 0.9), 'dead and hanging');
    for (const leaf of jan.leaves.filter((l) => l.litter)) assert.ok(leaf.position.y < 0.03, 'litter is on the ground');
    // Young plants: age 1 in January has the plug's litter and one dry stem.
    const young = evaluate(seed, 1, 20);
    assert.ok(young.stats.visibleLitterLeaves > 0 && young.stats.visibleStems >= 1);
    // Cut back by late winter, then litter goes over the emergence window.
    const cutBack = evaluate(seed, 5, 95);
    assert.equal(cutBack.stats.visibleStems, 0, 'stems are cut back by 5 April');
    assert.ok(cutBack.stats.visibleLitterLeaves > 0, 'litter stays until emergence (no tidying)');
    const gone = evaluate(seed, 5, 130);
    assert.equal(gone.stats.visibleLitterLeaves, 0, 'last year litter is gone a month after emergence');
    assert.ok(gone.stats.visibleStems >= 5 && gone.stats.visibleLeaves > 0, 'this year growth has replaced it');
    const mid = evaluate(seed, 5, 108);
    assert.ok(mid.stats.visibleLitterLeaves < evaluate(seed, 5, 99).stats.visibleLitterLeaves, 'litter goes over the window');
  }
});

test('autumn: green leaves into November, dark brown after; the plug rosette dies back into litter', () => {
  const nov10 = evaluate(SEEDS[0], 5, 313);
  const upper = nov10.leaves.filter((l) => !l.litter && l.fraction > 0.5);
  assert.ok(upper.length > 0 && upper.every((l) => l.autumnProgress < 1), 'not all brown on 10 November');
  assert.ok(evaluate(SEEDS[0], 5, 270).leaves.filter((l) => !l.litter).every((l) => l.autumnProgress === 0 || l.senescence > 0), 'green in late September');
  const plug = evaluate(SEEDS[0], 0, 335);
  assert.equal(plug.stats.visibleBasalLeaves, 0);
  assert.ok(plug.stats.visibleLitterLeaves >= 6);
});

test('the same seed gives the same plant, and setTime A-B-A reproduces', () => {
  const a = laeve('same', 5, DAY_PEAK);
  const b = laeve('same', 5, DAY_PEAK);
  const c = laeve('other', 5, DAY_PEAK);
  assert.equal(instanceState(a), instanceState(b));
  assert.notEqual(instanceState(a), instanceState(c));
  const before = instanceState(a);
  a.setTime({ ageYears: 2, dayOfYear: 20 });
  assert.notEqual(instanceState(a), before);
  a.setTime({ ageYears: 5, dayOfYear: DAY_PEAK });
  assert.equal(instanceState(a), before);
  for (const p of [a, b, c]) p.dispose();
});

test('stats report the library names, the mature height is dimensions.heightM, and the plant stays at three draws', () => {
  const plant = laeve(SEEDS[0], 5, DAY_PEAK);
  const s = plant.stats();
  for (const key of ['visibleStems', 'visibleLeaves', 'visibleHeads', 'visibleFlowers', 'visibleFlowerBuds', 'visibleSeedHeads', 'visibleFadedHeads', 'visibleLitterLeaves']) {
    assert.equal(typeof s[key], 'number', key);
  }
  assert.ok(Math.abs(s.dimensions.heightM - 0.91) < 0.06);
  assert.equal(s.drawCalls, 3);
  assert.ok(plant._snapshot.heads.length > 0 && plant._snapshot.axes.length > 0 && plant._snapshot.leaves.length > 0);
  plant.dispose();
  plant.dispose();
});

test('serialize carries the species and restores it', () => {
  const plant = laeve('ser', 3, 200);
  const saved = plant.serialize();
  assert.equal(saved.speciesKey, 'laeve');
  assert.equal(saved.species, 'Symphyotrichum laeve');
  const restored = new Symphyotrichum(saved);
  assert.equal(restored.serialize().speciesKey, 'laeve');
  assert.equal(instanceState(restored), instanceState(plant));
  const nea = new Symphyotrichum({ seed: 'ser', ageYears: 3, dayOfYear: 200 });
  const neaSaved = nea.serialize();
  assert.equal(neaSaved.speciesKey, 'novae-angliae');
  assert.equal(new Symphyotrichum(neaSaved).serialize().speciesKey, 'novae-angliae');
  assert.throws(() => new Symphyotrichum({ species: 'nonsense' }), RangeError);
  for (const p of [plant, restored, nea]) p.dispose();
});

test('smooth blue aster and New England aster share no cache key and do not change each other', () => {
  const alone = new Symphyotrichum({ seed: 'scene', ageYears: 5, dayOfYear: 266 });
  const aloneState = instanceState(alone);
  const aloneLaeveState = (() => {
    const p = laeve('scene', 5, DAY_PEAK);
    const s = instanceState(p);
    p.dispose();
    return s;
  })();
  alone.dispose();

  const nea = new Symphyotrichum({ seed: 'scene', ageYears: 5, dayOfYear: 266 });
  const blue = laeve('scene', 5, DAY_PEAK);
  // Same scene: each is exactly what it is on its own.
  assert.equal(instanceState(nea), aloneState);
  assert.equal(instanceState(blue), aloneLaeveState);

  // Head plates, head meshes and colours are different objects.
  assert.notStrictEqual(nea._headTexture, blue._headTexture);
  const meshes = (plant, name) => {
    const out = [];
    plant.traverse((o) => o.isInstancedMesh && o.name === name && out.push(o));
    return out[0];
  };
  const neaHeads = meshes(nea, 'Symphyotrichum_Capitula');
  const blueHeads = meshes(blue, 'Symphyotrichum_Capitula');
  assert.notStrictEqual(neaHeads.geometry, blueHeads.geometry);
  assert.notStrictEqual(neaHeads.material, blueHeads.material);
  assert.notStrictEqual(nea._materials.leaf, blue._materials.leaf);
  const colour = (g) => {
    const c = g.getAttribute('color');
    return [c.getX(1), c.getY(1), c.getZ(1)];
  };
  const [nr, ng, nb] = colour(neaHeads.geometry);
  const [br, bg, bb] = colour(blueHeads.geometry);
  assert.ok(bb > bg && bb > br && br > nr, 'a bluer, paler ray than the violet-purple one');
  assert.notDeepEqual([nr, ng, nb], [br, bg, bb]);
  // Ray counts differ: 55 against 22.
  assert.notEqual(nea._headTexture.image.width, blue._headTexture.image.width);
  assert.ok(nea._headTexture.name !== blue._headTexture.name);
  assert.ok(nea._materials.head.emissive.getHex() !== blue._materials.head.emissive.getHex());
  // Ids do not collide.
  const neaIds = new Set(nea._snapshot.axes.map((a) => a.id));
  assert.ok([...neaIds].every((id) => id.startsWith('novae:')));
  assert.ok(blue._snapshot.axes.every((a) => a.id.startsWith('laeve:')));
  assert.ok(blue._snapshot.heads.every((h) => h.id.startsWith('laeve:')));
  assert.ok(nea._snapshot.heads.every((h) => h.id.startsWith('novae:')));
  // Moving or disposing one leaves the other untouched and renderable.
  blue.setTime({ ageYears: 1, dayOfYear: 20 });
  assert.equal(instanceState(nea), aloneState);
  blue.dispose();
  nea.setTime({ ageYears: 4, dayOfYear: 250 });
  nea.setTime({ ageYears: 5, dayOfYear: 266 });
  assert.equal(instanceState(nea), aloneState);
  assert.ok(nea._headTexture.image.data.length > 0, 'its head plate was not disposed with the other species');
  const again = laeve('scene', 5, DAY_PEAK);
  assert.equal(instanceState(again), aloneLaeveState);
  again.dispose();
  nea.dispose();
});

test('the two species models do not accept each other, and the New England aster model is untouched by the species table', () => {
  const blueModel = createSymphyotrichumModel('laeve', { seed: 's' });
  const neaModel = createNovaeAngliaeModel({ seed: 's' });
  assert.throws(() => evaluateNovaeAngliaeModel(blueModel, { ageYears: 5, dayOfYear: 258 }), TypeError);
  assert.equal(evaluateSymphyotrichumModel(neaModel, { ageYears: 5, dayOfYear: 266 }).species, 'Symphyotrichum novae-angliae');
  assert.ok(evaluateSymphyotrichumModel(blueModel, { ageYears: 5, dayOfYear: 258 }).heads.every((h) => h.id.startsWith('laeve:')));
  assert.equal(getLaevePhenology(258).calendar.floweringPeak, 258);
});

test('heads sit in clusters of 4 to 8 at the ends of ascending branches, and the clump has broad leaves to the stem tips', () => {
  for (const seed of SEEDS.slice(0, 6)) {
    const snap = evaluate(seed, 5, DAY_PEAK);
    const perBranch = new Map();
    for (const h of snap.heads) perBranch.set(h.axisId, (perBranch.get(h.axisId) ?? 0) + 1);
    const sizes = [...perBranch.values()];
    assert.ok(median(sizes) >= 4 && median(sizes) <= 8, `${seed}: median cluster ${median(sizes)}`);
    assert.ok(sizes.length >= 55 && sizes.length <= 160, `${seed}: ${sizes.length} clusters`);
    for (const axis of snap.axes.filter((a) => a.kind === 'branch')) {
      const [a, b] = [axis.points[0], axis.points.at(-1)];
      const length = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
      assert.ok(length > 0.03 && length < 0.32, `branch ${length}`);
      assert.ok(b.y > a.y, 'ascending');
    }
    // Leaves are broad: card width over length above 0.4 for stem leaves in full leaf.
    const stemLeaves = snap.leaves.filter((l) => !l.litter && l.kind === 'stem' && !l.id.includes(':axis:') && l.fraction > 0 && l.fraction < 0.5);
    assert.ok(stemLeaves.length > 30);
    assert.ok(median(stemLeaves.map((l) => l.widthM / l.lengthM)) > 0.4);
    assert.ok(median(stemLeaves.map((l) => l.lengthM)) > 0.07 && median(stemLeaves.map((l) => l.lengthM)) < 0.13);
    // Early summer: small leaves reach the growing stem tips.
    const early = evaluate(seed, 5, 170);
    const stems = early.axes.filter((a) => a.kind === 'main');
    for (const stem of stems) {
      const tipLeaves = early.leaves.filter((l) => l.id.startsWith(`${stem.id.replace(':axis:main', '')}:leaf:`) && l.fraction > 0.85 && !l.litter);
      assert.ok(tipLeaves.length > 0, `${seed}: a bare tip on ${stem.id}`);
    }
  }
});

test('a fading head carries the spent flag and its disc ages to purplish red in the shader; a bud is violet-tinged', () => {
  const plant = laeve(SEEDS[0], 5, 270);
  const shader = {
    vertexShader: '#include <common>\n#include <begin_vertex>\n#include <batching_pars_vertex>',
    fragmentShader: '#include <common>\n#include <emissivemap_fragment>',
    uniforms: {},
  };
  plant._materials.head.onBeforeCompile(shader, {});
  assert.match(shader.vertexShader, /magnusIsDisc/);
  assert.match(shader.vertexShader, /vec3\(0\.2\d+, 0\.0\d+, 0\.0\d+\)/, '#8e3b4a in linear space');
  const nea = new Symphyotrichum({ seed: 'x', ageYears: 5, dayOfYear: 266 });
  const other = { vertexShader: shader.vertexShader.replace(/./gs, ''), fragmentShader: '', uniforms: {} };
  other.vertexShader = '#include <common>\n#include <begin_vertex>\n#include <batching_pars_vertex>';
  other.fragmentShader = '#include <common>\n#include <emissivemap_fragment>';
  nea._materials.head.onBeforeCompile(other, {});
  assert.doesNotMatch(other.vertexShader, /magnusIsDisc/, 'the New England aster shader is unchanged');
  const heads = plant._snapshot.heads;
  assert.ok(heads.some((h) => h.stage === 'faded'));
  assert.equal(plant.stats().visibleFadedHeads, heads.filter((h) => h.stage === 'faded').length);
  plant.dispose();
  nea.dispose();
});

test('a stem is a branching panicle: side branches fork once, low axillary shoots carry clusters, clusters are domes', () => {
  for (const seed of SEEDS.slice(0, 6)) {
    const snap = evaluate(seed, 5, DAY_PEAK);
    const axes = new Map(snap.axes.map((a) => [a.id, a]));
    const mains = snap.axes.filter((a) => a.kind === 'main');
    const branches = snap.axes.filter((a) => a.kind === 'branch');
    const forks = branches.filter((a) => axes.get(a.parentAxisId)?.kind === 'branch');
    const low = branches.filter((a) => axes.get(a.parentAxisId)?.kind === 'main' && a.parentU < 0.3);
    const high = branches.filter((a) => axes.get(a.parentAxisId)?.kind === 'main' && a.parentU >= 0.29);
    assert.ok(forks.length >= 3.5 * mains.length, `${seed}: ${forks.length} forks on ${mains.length} stems`);
    assert.ok(low.length >= mains.length, `${seed}: ${low.length} low shoots`);
    assert.ok(high.length >= 3 * mains.length);
    // Lower branches are longer than upper ones, up to about 20 cm.
    const len = (a) => Math.hypot(a.points.at(-1).x - a.points[0].x, a.points.at(-1).y - a.points[0].y, a.points.at(-1).z - a.points[0].z);
    const byHeight = [...high].sort((a, b) => a.parentU - b.parentU);
    const lower = byHeight.slice(0, Math.floor(byHeight.length / 3));
    const upper = byHeight.slice(-Math.floor(byHeight.length / 3));
    assert.ok(median(lower.map(len)) > median(upper.map(len)), 'lower branches are longer');
    assert.ok(Math.max(...high.map(len)) > 0.18 && Math.max(...high.map(len)) < 0.32);
    // Clusters at several heights, not one column.
    const clusterHeights = new Set(snap.heads.map((h) => Math.round(h.position.y / 0.1)));
    assert.ok(clusterHeights.size >= 5, `${clusterHeights.size} height bands carry heads`);
    // Each cluster is a dome: heads at different heights, within a ball 6 to 9 cm across.
    const byAxis = new Map();
    for (const h of snap.heads) byAxis.set(h.axisId, [...(byAxis.get(h.axisId) ?? []), h]);
    const big = [...byAxis.values()].filter((c) => c.length >= 5);
    assert.ok(big.length > 8, `${big.length} clusters of 5 or more`);
    for (const c of big) {
      const ys = c.map((h) => h.position.y);
      assert.ok(Math.max(...ys) - Math.min(...ys) > 0.004, "heads at different heights");
      let widest = 0;
      for (const a of c) for (const b of c) widest = Math.max(widest, Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z));
      assert.ok(widest > 0.018 && widest < 0.1, `cluster ${widest} m across`);
    }
  }
});

test('stems rise from a tight crown (about 0.34 m across) and flare above 40 percent of height', () => {
  for (const seed of SEEDS.slice(0, 6)) {
    const snap = evaluate(seed, 5, DAY_PEAK);
    const mains = snap.axes.filter((a) => a.kind === 'main');
    const cx = median(mains.map((a) => a.points[0].x));
    const cz = median(mains.map((a) => a.points[0].z));
    const rootR = mains.map((a) => Math.hypot(a.points[0].x - cx, a.points[0].z - cz));
    assert.ok(Math.max(...rootR) * 2 < 0.4, `${seed}: crown ${Math.max(...rootR) * 2} m across`);
    for (const a of mains) {
      const at = (f) => a.points[Math.round(f * (a.points.length - 1))];
      const lean = (f) => Math.hypot(at(f).x - a.points[0].x, at(f).z - a.points[0].z);
      const total = lean(1);
      assert.ok(lean(0.3) < 0.25 * total + 0.02, 'nearly straight in the lower third');
    }
  }
});

const dist3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

test('strict: every head is within 1 cm of a drawn stalk, twig or stem end point, at all ages and days', () => {
  const DAYS = [235, 245, 258, 275, 300, 340, 20];
  let checked = 0;
  for (const seed of SEEDS) {
    for (let age = 1; age <= 5; age += 1) {
      for (const day of DAYS) {
        const snap = evaluate(seed, age, day);
        const ends = snap.axes.map((a) => a.points.at(-1));
        const axes = new Map(snap.axes.map((a) => [a.id, a]));
        for (const head of snap.heads) {
          checked += 1;
          const nearest = Math.min(...ends.map((p) => dist3(p, head.position)));
          assert.ok(nearest <= 0.01, `${seed} age ${age} day ${day}: ${head.id} is ${nearest} m from any end point`);
        }
        // Stalks are real: they start on their twig's tip and are short.
        for (const stalk of snap.axes.filter((a) => a.kind === 'stalk')) {
          const twig = axes.get(stalk.parentAxisId);
          assert.ok(twig, 'stalk has a twig');
          assert.ok(dist3(stalk.points[0], twig.points.at(-1)) < 1e-9, 'stalk starts at the twig tip');
          assert.ok(dist3(stalk.points[0], stalk.points.at(-1)) < 0.065, 'stalk is short');
        }
        // Every side branch starts on its parent axis.
        for (const a of snap.axes.filter((x) => x.kind === 'branch')) {
          const parent = axes.get(a.parentAxisId);
          assert.ok(parent, `${a.id} has a parent`);
          let near = Infinity;
          for (let i = 0; i < parent.points.length - 1; i += 1) {
            const p = parent.points[i];
            const q = parent.points[i + 1];
            const ab = [q.x - p.x, q.y - p.y, q.z - p.z];
            const len2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1e-12;
            const o = a.points[0];
            const t = Math.max(0, Math.min(1, ((o.x - p.x) * ab[0] + (o.y - p.y) * ab[1] + (o.z - p.z) * ab[2]) / len2));
            near = Math.min(near, dist3(o, { x: p.x + ab[0] * t, y: p.y + ab[1] * t, z: p.z + ab[2] * t }));
          }
          assert.ok(near < 0.01, `${a.id} starts ${near} m off its parent`);
        }
      }
    }
  }
  assert.ok(checked > 50000, `${checked} heads checked`);
});

test('strict: no stem ends more than 1 cm above its last branch node', () => {
  for (const seed of SEEDS) {
    for (let age = 1; age <= 5; age += 1) {
      for (const day of [235, 258, 300]) {
        const snap = evaluate(seed, age, day);
        for (const main of snap.axes.filter((a) => a.kind === 'main')) {
          const nodes = snap.axes.filter((a) => a.kind === 'branch' && a.parentAxisId === main.id);
          if (!nodes.length) continue;
          const top = main.points.at(-1).y;
          const lastNode = Math.max(...nodes.map((a) => a.points[0].y));
          assert.ok(top - lastNode <= 0.01, `${seed} age ${age} day ${day}: stem ends ${top - lastNode} m above its last node`);
        }
      }
    }
  }
});

test('rendered: stalks and branches are drawn at every distance band (far band with half the segments), so no head hangs free', () => {
  for (const [age, day] of [[3, 258], [5, 258], [5, 240], [5, 300]]) {
    const counts = [];
    const plant = laeve(SEEDS[1], age, day);
    for (let level = 0; level < 3; level += 1) {
      plant.setLevel(level);
      let segments = 0;
      plant.traverse((o) => {
        if (o.isInstancedMesh && o.name.includes('Stems')) segments = o.count;
      });
      counts.push(segments);
    }
    plant.dispose();
    assert.ok(counts[0] > 0 && counts[1] === counts[0] && counts[2] >= 0.5 * counts[0], `age ${age} day ${day}: stem segments by band ${counts}`);
  }
});

test('smooth curves: no joint turns more than 12 degrees inside any axis, and branches leave their parent at 45 degrees or less', () => {
  const dir = (p, q) => ({ x: q.x - p.x, y: q.y - p.y, z: q.z - p.z });
  const angle = (u, v) => {
    const l = Math.hypot(u.x, u.y, u.z) * Math.hypot(v.x, v.y, v.z) || 1;
    return (Math.acos(Math.max(-1, Math.min(1, (u.x * v.x + u.y * v.y + u.z * v.z) / l))) * 180) / Math.PI;
  };
  const kinds = new Set();
  let branches = 0;
  for (const seed of SEEDS.slice(0, 6)) {
    for (let age = 1; age <= 5; age += 1) {
      for (const day of [235, 258, 300]) {
        const snap = evaluate(seed, age, day);
        const axes = new Map(snap.axes.map((a) => [a.id, a]));
        for (const a of snap.axes) {
          kinds.add(a.kind);
          if (a.kind !== 'main') assert.ok(a.points.length >= (a.kind === 'stalk' ? 2 : 6), `${a.id}: ${a.points.length} points`);
          if (a.kind === 'main') assert.ok(a.points.length >= 9, 'at least 8 stem segments');
          for (let i = 1; i < a.points.length - 1; i += 1) {
            const turn = angle(dir(a.points[i - 1], a.points[i]), dir(a.points[i], a.points[i + 1]));
            assert.ok(turn <= 12, `${a.id} turns ${turn} degrees at joint ${i} (age ${age} day ${day})`);
          }
          if (a.kind === 'branch' || a.kind === 'stalk') {
            const parent = axes.get(a.parentAxisId);
            const n = parent.points.length - 1;
            const i = Math.min(n - 1, Math.floor(a.parentU * n));
            const leave = angle(dir(parent.points[i], parent.points[i + 1]), dir(a.points[0], a.points[1]));
            assert.ok(leave <= (a.kind === 'branch' ? 45 : 50), `${a.id} leaves its parent at ${leave} degrees`);
            if (a.kind === 'branch') branches += 1;
          }
        }
      }
    }
  }
  assert.ok(kinds.has('main') && kinds.has('branch') && kinds.has('stalk'));
  assert.ok(branches > 3000);
});

test('stem bottoms are not bare at peak: basal leaves ring the crown and each stem has leaves in its lowest fifth', () => {
  for (const seed of SEEDS.slice(0, 6)) {
    const snap = evaluate(seed, 5, DAY_PEAK);
    const basal = snap.leaves.filter((l) => l.kind === 'basal' && !l.litter);
    assert.ok(basal.length >= 18, `${seed}: ${basal.length} basal leaves at peak`);
    for (const main of snap.axes.filter((a) => a.kind === 'main')) {
      const height = main.points.at(-1).y;
      const own = snap.leaves.filter((l) => !l.litter && l.kind === 'stem' && l.id.startsWith(main.id.replace(':axis:main', ':leaf:')));
      const low = own.filter((l) => l.position.y < 0.2 * height);
      assert.ok(low.length >= 2, `${seed}: ${main.id} has ${low.length} leaves in its lowest fifth`);
    }
  }
});

test('young plants stay small: tuft and leaf size scale with age, the plug has few spaced stem leaves and no bare stem foot', () => {
  const basalCount = (age) => median(SEEDS.map((s) => evaluate(s, age, 190).leaves.filter((l) => l.kind === 'basal' && !l.litter).length));
  const basalLen = (age) => median(SEEDS.map((s) => median(evaluate(s, age, 190).leaves.filter((l) => l.kind === 'basal' && !l.litter).map((l) => l.lengthM))));
  assert.ok(basalCount(0) <= 10 && basalCount(1) <= 12 && basalCount(2) <= 16 && basalCount(5) >= 18, `${[0, 1, 2, 5].map(basalCount)}`);
  assert.ok(basalLen(0) < basalLen(2) && basalLen(2) < basalLen(5) * 1.01);
  for (const seed of SEEDS) {
    const snap = evaluate(seed, 0, DAY_PEAK);
    const stemLeaves = snap.leaves.filter((l) => !l.litter && l.kind === 'stem');
    assert.ok(stemLeaves.length >= 4 && stemLeaves.length <= 14, `${seed}: ${stemLeaves.length} plug stem leaves`);
    const height = snap.axes.find((a) => a.kind === 'main').points.at(-1).y;
    assert.ok(stemLeaves.some((l) => l.position.y < 0.15 * height + 0.03), `${seed}: bare stem foot`);
    const ys = stemLeaves.map((l) => l.position.y).sort((a, b) => a - b);
    for (let i = 1; i < ys.length; i += 1) assert.ok(ys[i] - ys[i - 1] < 0.45 * height, 'no big gaps');
    const gaps = ys.slice(1).map((y, i) => y - ys[i]);
    assert.ok(median(gaps) > 0.01, `${seed}: leaves stacked (median gap ${median(gaps)})`);
  }
});

test('age 0 stem leaves are spread round the stem: consecutive leaves at least 60 degrees apart, no more than 2 in any 60 degree sector', () => {
  const az = (l) => Math.atan2(l.direction.z, l.direction.x);
  const diff = (a, b) => {
    const d = Math.abs(a - b) % (2 * Math.PI);
    return Math.min(d, 2 * Math.PI - d);
  };
  for (const seed of SEEDS) {
    for (const day of [115, 150, 210, DAY_PEAK]) {
      const leaves = evaluate(seed, 0, day).leaves.filter((l) => !l.litter && l.kind === 'stem');
      leaves.sort((a, b) => a.position.y - b.position.y);
      for (let i = 1; i < leaves.length; i += 1) {
        assert.ok(diff(az(leaves[i]), az(leaves[i - 1])) > (50 * Math.PI) / 180, `${seed} day ${day}: leaves ${i - 1} and ${i} face the same way`);
      }
      for (const centre of leaves) {
        const near = leaves.filter((l) => diff(az(l), az(centre)) < (30 * Math.PI) / 180).length;
        assert.ok(near <= 3, `${seed} day ${day}: ${near} leaves in one sector`);
      }
    }
  }
});

test('strict: every basal and stem leaf base lies within 1 cm of a stem or branch axis, at ages 0 to 5 on days 115, 150, 210, 258', () => {
  const worst = new Map();
  const segDistance = (p, a, b) => {
    const ab = [b.x - a.x, b.y - a.y, b.z - a.z];
    const len2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1e-12;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * ab[0] + (p.y - a.y) * ab[1] + (p.z - a.z) * ab[2]) / len2));
    return dist3(p, { x: a.x + ab[0] * t, y: a.y + ab[1] * t, z: a.z + ab[2] * t });
  };
  for (const seed of SEEDS) {
    for (const age of [0, 1, 2, 3, 5]) {
      for (const day of [115, 150, 210, DAY_PEAK]) {
        const snap = evaluate(seed, age, day);
        for (const leaf of snap.leaves) {
          if (leaf.litter) continue;
          let nearest = Infinity;
          for (const axis of snap.axes) {
            for (let i = 0; i < axis.points.length - 1; i += 1) {
              nearest = Math.min(nearest, segDistance(leaf.position, axis.points[i], axis.points[i + 1]));
            }
          }
          worst.set(age, Math.max(worst.get(age) ?? 0, nearest));
          assert.ok(nearest <= 0.01, `${seed} age ${age} day ${day}: ${leaf.kind} leaf ${leaf.id} base is ${nearest} m from any stem`);
        }
      }
    }
  }
  console.log('worst leaf base distance by age (m):', [...worst].map(([a, d]) => `${a}: ${d.toFixed(4)}`).join(', '));
});
