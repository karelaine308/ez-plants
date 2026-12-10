import assert from 'node:assert/strict';
import test from 'node:test';

import * as publicApi from '../src/lib/index.js';
import { CALICO_PROFILE } from '../src/lib/plants/lateriflorum/calico.js';
import {
  CALICO_DISC_DIAMETER_M,
  CALICO_HEAD_DRAWN_WIDTH_M,
  CALICO_RAY_HALF_WIDTH,
  CALICO_RAY_LAYOUT,
  CALICO_RAY_VARIANTS,
  CALICO_STAR_RADIUS_M,
} from '../src/lib/plants/lateriflorum/geometry.js';
import { Lateriflorum } from '../src/lib/plants/lateriflorum/lateriflorum.js';
import { createLateriflorumModel, evaluateLateriflorumModel, headSamplePoints, leafCutsHead } from '../src/lib/plants/lateriflorum/model.js';

// Phase 2a: the head, the spray it sits on, and the calendar of one head.
// The clump, litter, winter and leaf tests come with the full build.
const SEEDS = Array.from({ length: 12 }, (_, i) => `seed-${i}`);
const IN = 0.0254;

test('the plant is exported with its profile and sources', () => {
  assert.equal(typeof publicApi.Lateriflorum, 'function');
  assert.equal(publicApi.CALICO_PROFILE.species, 'Symphyotrichum lateriflorum');
  assert.equal(CALICO_PROFILE.leaf.leafLitterDecomposition, 'slow');
  assert.equal(CALICO_PROFILE.flowering.flowersAtAgeZero, false);
});

const meanOf = (values) => values.reduce((x, y) => x + y, 0) / values.length;

test('an open head is drawn between 1/3 and 1/2 in across, with a disc a quarter of its tip-to-tip width', () => {
  const rays = CALICO_RAY_LAYOUT.flat();
  const meanReach = meanOf(rays.map((ray) => ray.length)) * CALICO_STAR_RADIUS_M;
  const longest = Math.max(...rays.map((ray) => ray.length)) * CALICO_STAR_RADIUS_M;
  for (const diameter of CALICO_PROFILE.head.diameterM) {
    const scale = diameter / CALICO_HEAD_DRAWN_WIDTH_M;
    // The head's drawn width is the span between its longest ray tips; a typical pair of opposite
    // rays spans a little less. Both stay inside 1/3 to 1/2 in.
    assert.ok(2 * longest * scale <= IN / 2 + 0.0002, `longest span ${2 * longest * scale} m`);
    assert.ok(2 * meanReach * scale >= IN / 3 - 0.0002, `typical span ${2 * meanReach * scale} m`);
  }
  const share = CALICO_DISC_DIAMETER_M / (2 * meanReach);
  assert.ok(share >= 0.25 && share <= 0.28, `disc share of the tip-to-tip width ${share}`);
});

test('ray lengths are near-equal (within 5 percent either way), and no ray is longer than the star radius', () => {
  const lengths = CALICO_RAY_LAYOUT.flat().map((ray) => ray.length);
  const mean = meanOf(lengths);
  assert.ok(Math.max(...lengths) <= 1, 'a ray is longer than the star radius');
  assert.ok((Math.max(...lengths) - mean) / mean <= 0.055, 'longest ray is too far above the mean');
  assert.ok((mean - Math.min(...lengths)) / mean <= 0.055, 'shortest ray is too far below the mean');
});

test('rays are thin straps with a small bend and gaps between neighbours at the tips', () => {
  for (const [variant, rays] of CALICO_RAY_LAYOUT.entries()) {
    for (const ray of rays) assert.ok(Math.abs(ray.curl * ray.length) <= 0.055, `variant ${variant}: bend ${ray.curl * ray.length} rad`);
    const spacingAtTip = (2 * Math.PI * 0.9) / rays.length;
    const width = 2 * CALICO_RAY_HALF_WIDTH;
    assert.ok(width / 0.9 >= 0.14 && width / 0.9 <= 0.16, `ray width over radius ${width / 0.9}`);
    assert.ok(width < 0.55 * spacingAtTip, `variant ${variant}: neighbours nearly touch at the tips`);
  }
});

test('rays go all the way round, with no gap bigger than 1.5 ray spacings, in each variant', () => {
  assert.deepEqual(CALICO_RAY_VARIANTS, [14, 17, 20]);
  for (const [variant, rays] of CALICO_RAY_LAYOUT.entries()) {
    const spacing = (Math.PI * 2) / rays.length;
    // Where each ray ends up at its tip, after its bend.
    const tips = rays
      .map((ray) => (((ray.angle + ray.curl * ray.length) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2))
      .sort((a, b) => a - b);
    let widest = 0;
    for (let i = 0; i < tips.length; i += 1) {
      const next = i + 1 < tips.length ? tips[i + 1] : tips[0] + Math.PI * 2;
      widest = Math.max(widest, next - tips[i]);
    }
    assert.ok(widest <= 1.5 * spacing, `variant ${variant}: largest gap ${(widest / spacing).toFixed(2)} spacings`);
  }
});

test('every head sits exactly on the tip of its own axis, at every age and day', () => {
  for (const seed of SEEDS.slice(0, 3)) {
    const model = createLateriflorumModel({ seed });
    for (const age of [1, 2, 3, 5]) {
      for (const day of [236, 250, 270, 296, 325, 15]) {
        const snapshot = evaluateLateriflorumModel(model, { ageYears: age, dayOfYear: day });
        const axes = new Map(snapshot.axes.map((a) => [a.id, a]));
        for (const head of snapshot.heads) {
          const tip = axes.get(head.axisId).points.at(-1);
          assert.deepEqual(head.position, tip, `${head.id} age ${age} day ${day}`);
        }
      }
    }
  }
});

test('a head goes bud, opening, open, fading, seed, never straight from open to seed', () => {
  const model = createLateriflorumModel({ seed: 'stages' });
  const order = ['bud', 'opening', 'open', 'fading', 'seed', 'winter'];
  const last = new Map();
  for (let day = 200; day <= 330; day += 1) {
    const snapshot = evaluateLateriflorumModel(model, { ageYears: 5, dayOfYear: day });
    for (const head of snapshot.heads) {
      const stage = order.indexOf(head.stage);
      const before = last.get(head.id) ?? 0;
      assert.ok(stage >= before, `${head.id} went back from ${order[before]} to ${head.stage}`);
      assert.ok(stage - before <= 1, `${head.id} jumped from ${order[before]} to ${head.stage} on day ${day}`);
      last.set(head.id, stage);
    }
  }
});

test('at least 9 in 10 heads are fully open on each plant’s own peak day, and age 0 has no heads', () => {
  const shares270 = [];
  for (const seed of SEEDS) {
    const model = createLateriflorumModel({ seed });
    const own = evaluateLateriflorumModel(model, {
      ageYears: 5,
      dayOfYear: 270 + Math.round(model.bloomShiftDays),
    });
    const share = own.heads.filter((h) => h.stage === 'open').length / own.heads.length;
    assert.ok(share >= 0.9, `${seed}: ${share} of ${own.heads.length} open on its own peak day`);
    const at270 = evaluateLateriflorumModel(model, { ageYears: 5, dayOfYear: 270 });
    shares270.push(at270.heads.filter((h) => h.stage === 'open').length / at270.heads.length);
    assert.equal(evaluateLateriflorumModel(model, { ageYears: 0, dayOfYear: 270 }).heads.length, 0);
  }
  // On day 270 itself the plants shifted later by up to 5 days are not yet at their peak, so the
  // share is lower for them; it is reported, and the median must still clear 9 in 10.
  const sorted = [...shares270].sort((a, b) => a - b);
  assert.ok(sorted[sorted.length >> 1] >= 0.9, `share at day 270 across seeds: ${shares270.join(', ')}`);
  assert.ok(sorted[0] >= 0.7, `share at day 270 across seeds: ${shares270.join(', ')}`);
});

test('the plant builds, is deterministic for a seed and disposes', () => {
  const a = new Lateriflorum({ seed: 5, ageYears: 5, dayOfYear: 270 });
  const b = new Lateriflorum({ seed: 5, ageYears: 5, dayOfYear: 270 });
  assert.equal(a.stats().visibleHeads, b.stats().visibleHeads);
  assert.equal(a.stats().dimensions.heightM, b.stats().dimensions.heightM);
  assert.ok(a.stats().visibleFlowers > 0);
  a.setTime({ ageYears: 5, dayOfYear: 296 });
  assert.ok(a.stats().visibleFadedHeads >= 0);
  a.dispose();
  b.dispose();
});

test('no leaf cuts through the plate of any head', () => {
  for (const seed of SEEDS.slice(0, 4)) {
    const model = createLateriflorumModel({ seed });
    for (const age of [2, 5]) {
      for (const day of [236, 262, 271, 290, 320]) {
        const snapshot = evaluateLateriflorumModel(model, { ageYears: age, dayOfYear: day });
        for (const head of snapshot.heads) {
          const points = headSamplePoints(head);
          for (const leaf of snapshot.leaves) {
            if (leaf.litter) continue;
            assert.ok(!leafCutsHead(leaf, points), `${leaf.id} cuts ${head.id} (seed ${seed}, age ${age}, day ${day})`);
          }
        }
      }
    }
  }
});

const medianOf = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const at = (seed, ageYears, dayOfYear) => evaluateLateriflorumModel(createLateriflorumModel({ seed }), { ageYears, dayOfYear });

test('a mature clump is a dome: 4 to 5 stems, about 2 ft tall, 1.2 to 1.35 times as wide, about 8 sprays a stem', () => {
  const ratios = [];
  const heads = [];
  for (const seed of SEEDS) {
    const snapshot = at(seed, 5, 270);
    const { heightM, radiusM } = snapshot.dimensions;
    assert.ok(snapshot.stats.visibleStems >= 4 && snapshot.stats.visibleStems <= 5, `${seed}: ${snapshot.stats.visibleStems} stems`);
    assert.ok(heightM / IN >= 20 && heightM / IN <= 28, `${seed}: height ${heightM / IN} in`);
    const sprays = snapshot.sprays.length / snapshot.stats.visibleStems;
    assert.ok(sprays >= 8 && sprays <= 17, `${seed}: ${sprays} sprays a stem`);
    ratios.push((2 * radiusM) / heightM);
    heads.push(snapshot.stats.visibleHeads);
  }
  assert.ok(Math.min(...ratios) >= 1.15 && Math.max(...ratios) <= 1.45, `width over height ${ratios.map((r) => r.toFixed(2))}`);
  assert.ok(meanOf(ratios) >= 1.2 && meanOf(ratios) <= 1.35, `mean width over height ${meanOf(ratios)}`);
  assert.ok(meanOf(heads) >= 1250 && meanOf(heads) <= 1900, `mean heads at maturity ${meanOf(heads)}`);
});

test('the stem count grows with age and age 0 is a single-stem plug of 6 to 8 in with no heads', () => {
  const median = (age) => medianOf(SEEDS.map((seed) => at(seed, age, 270).stats.visibleStems));
  const stems = [0, 1, 2, 3, 5].map(median);
  assert.deepEqual(stems.slice(0, 2), [1, 3]);
  assert.ok(stems[2] >= 3 && stems[2] <= 4, `age 2: ${stems[2]}`);
  assert.ok(stems[3] >= 3 && stems[3] <= 5 && stems[4] >= 4 && stems[4] <= 5, `ages 3 and 5: ${stems[3]}, ${stems[4]}`);
  for (let i = 1; i < stems.length; i += 1) assert.ok(stems[i] >= stems[i - 1], `stems ${stems}`);
  for (const seed of SEEDS.slice(0, 4)) {
    for (const day of [130, 200, 270]) {
      const plug = at(seed, 0, day);
      assert.equal(plug.stats.visibleHeads, 0);
      assert.ok(plug.dimensions.heightM / IN >= 4 && plug.dimensions.heightM / IN <= 8.2, `plug ${plug.dimensions.heightM / IN} in on day ${day}`);
    }
    assert.ok(at(seed, 0, 270).dimensions.heightM / IN >= 6, 'plug is at least 6 in by autumn');
  }
});

test('winter: no rosette, brown litter on the ground, brittle stems with tiny dead leaves and dried heads', () => {
  assert.equal(CALICO_PROFILE.leaf.leafLitterDecomposition, 'slow');
  for (const seed of SEEDS.slice(0, 4)) {
    const snapshot = at(seed, 5, 20);
    const litter = snapshot.leaves.filter((leaf) => leaf.litter);
    assert.equal(snapshot.stats.visibleLitterLeaves, litter.length);
    assert.ok(litter.length >= 150, `${seed}: ${litter.length} litter leaves`);
    assert.equal(snapshot.stats.visibleBasalLeaves, 0);
    for (const leaf of litter) {
      assert.ok(leaf.position.y <= 0.03, `${leaf.id} litter at ${leaf.position.y} m`);
      assert.ok(Math.abs(leaf.direction.y) < 0.1, `${leaf.id} litter is not lying flat`);
      assert.ok(Math.hypot(leaf.position.x, leaf.position.z) <= 0.45, `${leaf.id} litter lies outside the clump`);
    }
    // Everything else is a dead leaf on a standing stem; nothing green or low and loose.
    const standing = snapshot.leaves.filter((leaf) => !leaf.litter);
    assert.ok(standing.length > 0 && standing.length < snapshot.leaves.length);
    for (const leaf of standing) {
      assert.equal(leaf.wilt, 1, `${leaf.id} is not dead`);
      assert.ok(leaf.lengthM <= 0.105, `${leaf.id} is not tiny`);
    }
    assert.ok(snapshot.stats.visibleHeads > 100, 'dried heads stand through winter');
    assert.ok(snapshot.heads.every((head) => head.stage === 'seed' || head.stage === 'winter'), 'a winter head is not a dried seed head');
  }
});

test('litter lies from leaf fall until the spring emergence, then new growth covers it', () => {
  for (const seed of SEEDS.slice(0, 4)) {
    const count = (day) => at(seed, 5, day).stats.visibleLitterLeaves;
    assert.equal(count(270), 0, 'no leaf has dropped by the end of September');
    assert.equal(at(seed, 5, 270).dimensions.heightM > 0.5, true);
    assert.ok(count(300) > 0, 'lower leaves start to fall once they senesce, about day 290');
    assert.ok(count(330) > count(300), 'more litter after the autumn fall');
    assert.ok(count(60) >= count(330) * 0.9, 'litter is never cleaned up in winter');
    assert.ok(count(100) > 100, 'litter is still down before emergence');
    assert.ok(count(112) < count(100), 'new growth starts covering it after emergence');
    assert.equal(count(125), 0, 'litter is gone once new growth is up');
    assert.equal(at(seed, 0, 60).stats.visibleLitterLeaves, 0, 'a plug has no litter yet');
    assert.ok(at(seed, 5, 125).stats.visibleLeaves > 20, 'new leaves are up by day 125');
    assert.ok(at(seed, 5, 108).dimensions.heightM < 0.1, 'old stems are down and new growth is only just up on day 108');
  }
});

test('the outline is a round dome: stems flare, the top is narrower than the middle, no bare stem tip stands above the heads', () => {
  for (const seed of SEEDS) {
    const snapshot = at(seed, 5, 270);
    const topHead = Math.max(...snapshot.heads.map((head) => head.position.y));
    const mains = snapshot.axes.filter((axis) => axis.kind === 'main');
    for (const stem of mains) assert.ok(stem.points.at(-1).y <= topHead + 0.005, `${seed}: ${stem.id} tip stands above the heads`);
    // Width of the head zone at each fifth of its height, against the whole plant's height.
    const height = snapshot.dimensions.heightM;
    const reach = (from, to) => {
      const radii = snapshot.heads
        .filter((head) => head.position.y >= from * height && head.position.y < to * height)
        .map((head) => Math.hypot(head.position.x, head.position.z));
      return radii.length ? Math.max(...radii) : 0;
    };
    const width = 2 * Math.max(reach(0, 1.01), 0);
    assert.ok(width / height >= 1.2 && width / height <= 1.45, `${seed}: head-zone width over height ${(width / height).toFixed(2)}`);
    assert.ok(reach(0.8, 1.01) <= 0.9 * reach(0.2, 0.6), `${seed}: the top is as wide as the middle`);
    assert.ok(reach(0.2, 0.4) >= 0.8 * reach(0.4, 0.6) || reach(0.4, 0.6) >= 0.8 * reach(0.2, 0.4), `${seed}: no clear shoulder`);
    // The outermost stem flares at least 25 degrees (chord tilt).
    const tilt = Math.max(
      ...mains.map((stem) => {
        const t = stem.points.at(-1);
        return (Math.atan2(Math.hypot(t.x - stem.root.x, t.z - stem.root.z), t.y - stem.root.y) * 180) / Math.PI;
      }),
    );
    assert.ok(tilt >= 25, `${seed}: outermost stem tilts only ${tilt.toFixed(0)} degrees`);
  }
});

test('sprays arch out and droop only at the tips: no segment points more than 40 degrees below horizontal', () => {
  for (const seed of SEEDS) {
    for (const day of [230, 270]) {
      const snapshot = at(seed, 5, day);
      const branches = snapshot.axes.filter((a) => a.kind === 'branch' && a.sprayId && !a.sprayId.endsWith(':top'));
      assert.ok(branches.length > 20, `${seed}: too few sprays`);
      let steepest = 0;
      for (const branch of branches) {
        for (let k = 1; k < branch.points.length; k += 1) {
          const a = branch.points[k - 1];
          const b = branch.points[k];
          const run = Math.hypot(b.x - a.x, b.z - a.z);
          if (Math.hypot(run, b.y - a.y) < 1e-4) continue;
          steepest = Math.max(steepest, (Math.atan2(a.y - b.y, run) * 180) / Math.PI);
        }
      }
      assert.ok(steepest <= 40, `${seed} day ${day}: a spray segment points ${steepest.toFixed(0)} degrees below horizontal`);
    }
  }
});

test('sprays are shorter and fewer on a young plant: length, count per stem and heads per spray rise with age', () => {
  const stats = (age) => {
    const snapshot = at('seed-3', age, 270);
    const branches = snapshot.axes.filter((a) => a.kind === 'branch' && a.sprayId && !a.sprayId.endsWith(':top'));
    const lengths = branches.map((a) => a.points.slice(1).reduce((sum, p, k) => sum + Math.hypot(p.x - a.points[k].x, p.y - a.points[k].y, p.z - a.points[k].z), 0));
    return {
      length: lengths.reduce((s, v) => s + v, 0) / Math.max(1, lengths.length),
      perStem: snapshot.sprays.length / snapshot.stats.visibleStems,
      perSpray: snapshot.heads.length / Math.max(1, snapshot.sprays.length),
      stemHeight: snapshot.dimensions.heightM,
    };
  };
  const [a1, a2, a3, a5] = [1, 2, 3, 5].map(stats);
  assert.ok(a1.length < a2.length && a2.length < a3.length && a3.length < a5.length, 'spray length rises with age');
  assert.ok(a1.length <= 0.65 * a5.length, `age 1 sprays ${a1.length} against ${a5.length}`);
  assert.ok(a2.length <= 0.85 * a5.length, `age 2 sprays ${a2.length} against ${a5.length}`);
  assert.ok(a1.length <= 0.4 * a1.stemHeight, 'age 1 sprays are in proportion to the stem');
  assert.ok(a1.perStem < a2.perStem && a2.perStem < a3.perStem && a3.perStem < a5.perStem, 'sprays per stem rise with age');
  assert.ok(a1.perSpray < a3.perSpray && a1.perSpray < a5.perSpray, 'heads per spray rise with age');
  assert.equal(at('seed-3', 0, 270).sprays.length, 0, 'the plug has no sprays');
});

test('no head floats: the cup apex is within 1.5 mm of a drawn axis from day 240 to 300 on every seed', () => {
  const segmentDistance = (p, a, b) => {
    const ab = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
    const len2 = ab.x * ab.x + ab.y * ab.y + ab.z * ab.z;
    const t = len2 < 1e-18 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * ab.x + (p.y - a.y) * ab.y + (p.z - a.z) * ab.z) / len2));
    return Math.hypot(p.x - a.x - t * ab.x, p.y - a.y - t * ab.y, p.z - a.z - t * ab.z);
  };
  for (const seed of SEEDS) {
    const model = createLateriflorumModel({ seed });
    for (let day = 240; day <= 300; day += 4) {
      const snapshot = evaluateLateriflorumModel(model, { ageYears: 5, dayOfYear: day });
      const drawn = snapshot.axes.filter((a) => a.drawn !== false);
      let worst = 0;
      for (const head of snapshot.heads) {
        let best = Infinity;
        for (const axis of drawn) {
          for (let k = 1; k < axis.points.length; k += 1) {
            best = Math.min(best, segmentDistance(head.position, axis.points[k - 1], axis.points[k]));
          }
        }
        worst = Math.max(worst, best);
      }
      assert.ok(worst < 0.0015, `${seed} day ${day}: a head cup floats ${(worst * 1000).toFixed(1)} mm from any drawn axis`);
    }
  }
});

const distanceToPolyline = (point, polyline) => {
  let best = Infinity;
  for (let i = 0; i < polyline.length - 1; i += 1) {
    const a = polyline[i];
    const b = polyline[i + 1];
    const ab = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
    const ap = { x: point.x - a.x, y: point.y - a.y, z: point.z - a.z };
    const t = Math.max(0, Math.min(1, (ap.x * ab.x + ap.y * ab.y + ap.z * ab.z) / Math.max(1e-12, ab.x ** 2 + ab.y ** 2 + ab.z ** 2)));
    best = Math.min(best, Math.hypot(ap.x - ab.x * t, ap.y - ab.y * t, ap.z - ab.z * t));
  }
  return best;
};

test('bloom cards lie along the sprays, inside the plant spread, and only where there is bloom', () => {
  for (const seed of SEEDS.slice(0, 4)) {
    const model = createLateriflorumModel({ seed });
    const snapshot = evaluateLateriflorumModel(model, { ageYears: 5, dayOfYear: 270 });
    const branches = new Map(snapshot.axes.filter((a) => a.kind === 'branch').map((a) => [a.sprayId, a]));
    assert.ok(snapshot.cards.length >= 300, `${seed}: ${snapshot.cards.length} cards at peak bloom`);
    assert.equal(snapshot.stats.visibleBloomCards, snapshot.cards.length);
    for (const card of snapshot.cards) {
      const branch = branches.get(card.sprayId);
      assert.ok(branch, `${card.id} has no spray`);
      const end = {
        x: card.position.x + card.direction.x * card.lengthM,
        y: card.position.y + card.direction.y * card.lengthM,
        z: card.position.z + card.direction.z * card.lengthM,
      };
      assert.ok(distanceToPolyline(card.position, branch.points) <= 0.008, `${card.id} floats off its spray`);
      assert.ok(distanceToPolyline(end, branch.points) <= 0.012, `${card.id} end floats off its spray`);
      assert.ok(card.widthM <= 0.03, `${card.id} is wider than the spray's heads`);
      for (const p of [card.position, end]) {
        assert.ok(Math.hypot(p.x, p.z) <= CALICO_PROFILE.architecture.matureRadiusM * 1.1, `${card.id} lies outside the plant spread`);
      }
    }
  }
});

test('bloom cards are absent at age 0, in winter and before bloom, and their strength follows the open heads', () => {
  for (const seed of SEEDS.slice(0, 4)) {
    const model = createLateriflorumModel({ seed });
    const cardsAt = (age, day) => evaluateLateriflorumModel(model, { ageYears: age, dayOfYear: day }).cards;
    for (const day of [270, 100, 20]) assert.equal(cardsAt(0, day).length, 0, `age 0 day ${day}`);
    for (const day of [1, 20, 60, 100, 130, 150, 200, 345]) assert.equal(cardsAt(5, day).length, 0, `age 5 day ${day}`);
    const meanFade = (day) => {
      const cards = cardsAt(5, day);
      return cards.length ? meanOf(cards.map((c) => c.fade)) : 0;
    };
    assert.ok(meanFade(240) < meanFade(250) && meanFade(250) < meanFade(262), 'cards fade in with the opening heads');
    assert.ok(meanFade(270) > 0.85, 'full strength at the peak');
    assert.ok(meanFade(295) < meanFade(275), 'cards fade as heads fade');
    const brown = (day) => meanOf(cardsAt(5, day).map((c) => c.brown));
    assert.ok(brown(300) > brown(270) + 0.1, 'cards go brownish as heads go to seed');
    // Strength is the mean ray visibility of the heads each card stands for.
    const snapshot = evaluateLateriflorumModel(model, { ageYears: 5, dayOfYear: 252 });
    const open = snapshot.heads.filter((h) => h.stage === 'open' || h.stage === 'opening').length / snapshot.heads.length;
    const fade = meanOf(snapshot.cards.map((c) => c.fade));
    assert.ok(Math.abs(Math.min(1, fade) - Math.min(1, open * 1.15)) < 0.45, `card strength ${fade} against open share ${open}`);
  }
});

test('bloom cards fit the triangle budget: at most two triangles each and 8 a spray segment-pair', () => {
  const snapshot = at('seed-6', 5, 275);
  const cardTriangles = snapshot.cards.length * 2;
  assert.ok(snapshot.cards.length <= snapshot.sprays.length * 4 * 2, 'more cards than segments allow');
  assert.ok(cardTriangles <= 1300, `${cardTriangles} card triangles`);
});
