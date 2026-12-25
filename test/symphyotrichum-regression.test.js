import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';

import { createNovaeAngliaeModel, evaluateNovaeAngliaeModel } from '../src/lib/plants/symphyotrichum/model.js';
import { Symphyotrichum } from '../src/lib/plants/symphyotrichum/symphyotrichum.js';

/**
 * Separation guard (owner condition, 9 Dec 2026): the New England aster, built with
 * default options, must stay exactly what it was before a second species was added
 * to this folder. The digests below were recorded from the code BEFORE that change.
 */
const CASES = [
  ['reg-a', 0, 20],
  ['reg-a', 0, 266],
  ['reg-a', 1, 266],
  ['reg-a', 3, 125],
  ['reg-a', 5, 20],
  ['reg-a', 5, 110],
  ['reg-a', 5, 190],
  ['reg-a', 5, 266],
  ['reg-a', 5, 320],
  ['reg-b', 5, 266],
  ['reg-b', 8, 330],
];

const round = (value) =>
  typeof value === 'number'
    ? Math.round(value * 1e6) / 1e6
    : Array.isArray(value)
      ? value.map(round)
      : value && typeof value === 'object'
        ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, round(v)]))
        : value;

const digest = (value) => createHash('sha1').update(JSON.stringify(round(value))).digest('hex');

function modelDigest(seed, age, day) {
  const snap = evaluateNovaeAngliaeModel(createNovaeAngliaeModel({ seed }), { ageYears: age, dayOfYear: day });
  return digest({
    stats: snap.stats,
    dimensions: snap.dimensions,
    lean: snap.lean,
    axes: snap.axes.map((a) => [a.id, a.points, a.radiusScale, a.cohort]),
    leaves: snap.leaves.map((l) => [l.id, l.position, l.direction, l.lengthM, l.widthM, l.litter, l.kind, l.tuft, l.autumnProgress]),
    heads: snap.heads.map((h) => [h.id, h.position, h.direction, h.stage, h.rayVisibility, h.headScale]),
  });
}

function instanceDigest(seed, age, day) {
  const plant = new Symphyotrichum({ seed, ageYears: age, dayOfYear: day });
  const out = [];
  plant.traverse((o) => {
    if (o.isInstancedMesh) {
      out.push([o.name, o.count, Array.from(o.instanceMatrix.array.slice(0, o.count * 16)), o.instanceColor ? Array.from(o.instanceColor.array.slice(0, o.count * 3)) : null]);
    }
  });
  const stats = plant.stats();
  plant.dispose();
  return digest({ out: out.sort((a, b) => a[0].localeCompare(b[0])), stats: { v: stats.visibleHeads, f: stats.visibleFlowers, b: stats.visibleFlowerBuds, s: stats.visibleSeedHeads, l: stats.visibleLeaves, t: stats.visibleLitterLeaves } });
}

const RECORDED = globalThis.process.env.RECORD_REGRESSION ? null : {};

test('New England aster model snapshots are unchanged', () => {
  const got = Object.fromEntries(CASES.map(([s, a, d]) => [`${s}/${a}/${d}`, modelDigest(s, a, d)]));
  if (RECORDED === null) console.log('MODEL', JSON.stringify(got, null, 2));
  else for (const [k, v] of Object.entries(got)) assert.equal(v, EXPECTED_MODEL[k], k);
});

test('New England aster instanced meshes are unchanged', () => {
  const got = Object.fromEntries(CASES.map(([s, a, d]) => [`${s}/${a}/${d}`, instanceDigest(s, a, d)]));
  if (RECORDED === null) console.log('INSTANCES', JSON.stringify(got, null, 2));
  else for (const [k, v] of Object.entries(got)) assert.equal(v, EXPECTED_INSTANCES[k], k);
});

const EXPECTED_MODEL = {
  "reg-a/0/20": "ab0eff3870406e19491292a7ec9ba5df46a25164",
  "reg-a/0/266": "4442c6b2ec450af42134fe4d88769a121b3f56ba",
  "reg-a/1/266": "132a1f9ca42b31c4e864a2506d3ed05e7e7ab40e",
  "reg-a/3/125": "a197da9082e799f4db15d8368e376e5a5aeee60d",
  "reg-a/5/20": "4033b34f7dc99afc61e50f4b1a622cba3ad72c61",
  "reg-a/5/110": "12befffaa4802811e746805668b6ae53ca6691df",
  "reg-a/5/190": "52e52edb9dea7790dad266f54d199412b3ba149f",
  "reg-a/5/266": "da5fea95edf31f9a7d95d30288ce7f282568df25",
  "reg-a/5/320": "8dfeed57f122cae5e9df8a67ba9e09e8c1f8834b",
  "reg-b/5/266": "e930ebba6cc174e6aa0b1a3dd6c12e7d8f1cf1c2",
  "reg-b/8/330": "ad44a041f9d88db7eb3b80825075c72734ae9292"
};
const EXPECTED_INSTANCES = {
  "reg-a/0/20": "3d68bd19c199bd60ab24c80575a888762c34a79c",
  "reg-a/0/266": "1ba59effc3c5a05d0ece1972821a4a9db7daa917",
  "reg-a/1/266": "eb9cda65ae0a4fb1dad809cd94e066903517ef53",
  "reg-a/3/125": "843f328280442f9ac1baff85b6cda72402d426a9",
  "reg-a/5/20": "a06e9eabc445e2cef12fbab164b1556da29c411f",
  "reg-a/5/110": "f0aa3127258fa34ce56e7abe1c39f9f0fc78bfbd",
  "reg-a/5/190": "db04d8c2baeb37f0f4ba544886ec372fa83ccc0b",
  "reg-a/5/266": "0980a406515222b9351d8c1f16b7a45fb1c4ce1f",
  "reg-a/5/320": "b90b08b4d99e39760a6ebd286423a2a32b8c1682",
  "reg-b/5/266": "ad0583da7abaac214e605fe2a3092f3b9bc61728",
  "reg-b/8/330": "e45f5f48c319c7b5fd3649422f9b95b523d5f2df"
};
