import assert from 'node:assert/strict';
import test from 'node:test';

import { createDrape, drapeSnapshot } from '../src/lib/plants/phlox/drape.js';
import { createPhloxModel, evaluatePhloxModel } from '../src/lib/plants/phlox/model.js';
import { SUBULATA_PROFILE } from '../src/lib/plants/phlox/subulata.js';

const snapshot = () => evaluatePhloxModel(createPhloxModel({ profile: SUBULATA_PROFILE, seed: 3 }), { ageYears: 5, dayOfYear: 112 });
// A wall face 4 in out on the +x side, 9 in high.
const wall = (x) => (x > 0.1 ? -0.23 : 0);

test('level ground leaves the mat alone', () => {
  const flat = snapshot();
  assert.equal(createDrape(() => 0, 0.45), null);
  assert.equal(drapeSnapshot(flat, null), flat);
});

test('what reaches past a wall hangs down its face', () => {
  const flat = snapshot();
  const draped = drapeSnapshot(flat, createDrape(wall, 0.7));
  assert.equal(draped.flowers.length, flat.flowers.length);
  assert.equal(draped.leaves.length, flat.leaves.length);
  const below = draped.flowers.filter((f) => f.position.y < 0);
  assert.ok(below.length > 20, `only ${below.length} flowers hang below the edge`);
  for (const f of below) assert.ok(f.position.x > 0.09 && f.position.y >= -0.23, 'hanging flower is outside the face and above the ground');
  // the far side only leans toward the edge; it keeps its height
  flat.flowers.forEach((f, i) => {
    if (f.position.x < 0) assert.equal(draped.flowers[i].position.y, f.position.y);
  });
  // upward faces turn to face out from the wall
  const out = below.reduce((sum, f) => sum + f.direction.x, 0) / below.length;
  assert.ok(out > 0.3, `hanging flowers face out (${out.toFixed(2)})`);
  // and none turns its face to the ground, which reads as black
  for (const organ of [...below, ...draped.leaves.filter((l) => l.tip.y < 0)]) assert.ok(organ.direction.y > 0, `turned to the ground: ${organ.direction.y}`);
});

test('a gentle slope is followed, not hung over', () => {
  const flat = snapshot();
  const draped = drapeSnapshot(flat, createDrape((x) => -0.25 * x, 0.45));
  flat.flowers.forEach((f, i) => {
    assert.ok(Math.abs(draped.flowers[i].position.x - f.position.x) < 1e-9);
    assert.ok(Math.abs(draped.flowers[i].position.y - (f.position.y + Math.min(-0.25 * f.position.x, 0.02))) < 0.01);
  });
});

test('the renderer drapes, keeps its counts and goes back to flat', async () => {
  const { Phlox } = await import('../src/lib/plants/phlox/phlox.js');
  const plant = new Phlox({ seed: 3, ageYears: 5, dayOfYear: 112 });
  const lowest = () => Math.min(...plant._snapshot.flowers.map((f) => f.position.y));
  const flowers = plant.stats().visibleFlowers;
  plant.setGround(wall);
  assert.ok(lowest() < -0.03, `lowest flower ${lowest()}`);
  assert.equal(plant.stats().visibleFlowers, flowers);
  plant.setTime({ ageYears: 5, dayOfYear: 110 });
  assert.ok(lowest() < -0.03, 'stays draped when the day changes');
  plant.setGround(null);
  assert.ok(lowest() > 0);
  plant.dispose();
});

test('a mat set a little back from a wall creeps to it and trails over', () => {
  const back = (x) => (x > 0.4 ? -0.23 : 0);
  const draped = drapeSnapshot(snapshot(), createDrape(back, 0.7));
  const low = draped.flowers.filter((f) => f.position.y < -0.03);
  assert.ok(low.length > 20, `${low.length} flowers trail`);
  // too far back: left alone
  const far = drapeSnapshot(snapshot(), createDrape((x) => (x > 0.6 ? -0.23 : 0), 0.7));
  assert.equal(far.flowers.filter((f) => f.position.y < 0).length, 0);
});
