import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

import { createPlantPrototype } from '../src/lib/field/plant-prototype.js';

/**
 * Library rule 9: every LOD band has a triangle budget and a draw budget.
 *
 * The numbers come from EZ-Tree, measured rather than invented. Its
 * `generateLODs()` defaults state a contract in `src/lib/tree.js` — *"LOD1 is
 * roughly 40% of the full triangle count, LOD2 roughly 20%"* — and across all
 * fifteen presets they hit it: 40% and 20% on the mean, with the heaviest tree
 * in the set (Oak Large) at 22,566 / 9,240 / 5,364 triangles and exactly two
 * draws at every level, forever.
 *
 * That is the bar. A cultivated shrub is not a more complex object than an oak.
 *
 * ---------------------------------------------------------------------------
 * Why this is a ratchet and not a plain assertion
 * ---------------------------------------------------------------------------
 * The library did not start inside this budget, so a test that simply asserted
 * the target would fail the whole suite on the day it landed and be skipped by
 * the end of the week. Instead:
 *
 *   - A plant already in RECORDED may not get worse. Progress is locked in as
 *     it is made, and the numbers only ever move down.
 *   - A plant NOT in RECORDED is held to the full target immediately. A plant
 *     added tomorrow is inside the budget on the day it lands or it fails the
 *     build — the same stance `draw-call-budget.test.js` takes.
 *
 * When a plant improves, lower its RECORDED entry in the same commit. The
 * failure message tells you the new numbers to paste.
 */

const REPO = new URL('..', import.meta.url).pathname;
const PLANTS = readdirSync(join(REPO, 'src/lib/plants'), {
  withFileTypes: true,
})
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

/**
 * A second species can live in a genus folder: `[folder, file, class]` for each plant whose entry file
 * is not `<folder>/<folder>.js`. Great blue lobelia is a copy of cardinal flower's spike class with its
 * own files, so it is measured by name here and the folder scan above sees only cardinal flower.
 */
const EXTRA_PLANTS = Object.freeze({
  'lobelia-siphilitica': ['lobelia', 'lobelia-siphilitica', 'LobeliaSiphilitica'],
});
PLANTS.push(...Object.keys(EXTRA_PLANTS));

/**
 * A second species that lives in a plant's folder is measured as `folder:species`
 * (the renderer takes a `species` option, default the folder's first species).
 */
const SPECIES_ENTRIES = Object.freeze(['symphyotrichum:laeve']);
PLANTS.push(...SPECIES_ENTRIES);
PLANTS.sort();

/**
 * Triangles per plant, per band. Rounded up from the heaviest EZ-Tree preset,
 * whose ladder is 22,566 / 9,240 / 5,364.
 */
export const TARGET_TRIANGLES = Object.freeze([25_000, 10_000, 5_000]);

/**
 * Parts per plant, per band. A part is one draw.
 *
 * Three at band 0, two after that, and **which** parts they are is the plant's
 * business. A part is an organ kind that has instances, or the merged woody
 * mesh if the plant has one: a shrub usually spends its two coarse parts on
 * wood and foliage, while echinacea is herbaceous, has no woody mesh at all,
 * and spends them on foliage and its flowers. Nothing is reserved for wood.
 *
 * Band 0 gets a third part for whatever the plant is actually about: a panicle,
 * a raceme, a truss of fruit. It is dropped after that, exactly as EZ-Tree
 * drops a leaf to a single billboard at LOD2 -- and dropped means dropped,
 * because rehousing it in a surviving kind's pool stops a coarse band being a
 * subset of the fine one, which costs a field more than the draw it saves.
 *
 * This is a design constraint, not a performance fix: at field scale the draws
 * are pooled per kind across every plant of a species, and 32 of them is
 * nowhere near a bottleneck. The budget matters because the geometry that
 * leaves with a dropped kind is what actually costs.
 */
export const TARGET_DRAWS = Object.freeze([3, 2, 2]);

/** Uniform, so the roster stays derivable and a new plant needs no entry. */
const AGE_YEARS = 5;
/** Peak season: the most leaf, flower and fruit a plant ever carries at once. */
const DAY_OF_YEAR = 230;

/**
 * Measured 2026-08-29. Nearly all of this is debt, not achievement — see the
 * target above. Lower them as plants improve; never raise them.
 */
const RECORDED = Object.freeze({
  // Inside the budget as of the petiole drop — kept here so it cannot regress.
  blackcurrant: { triangles: [16242, 5096, 3592], draws: [3, 2, 2] },
  // Inside the whole budget, triangles and draws, at every band -- and not
  // only on the peak-season day this file measures: the worst day of its year
  // is 24,774 / 8,752 / 4,804 at the flowering peak, when the plant is close
  // to eleven thousand corollas on bare wood.
  //
  // What got it there, in order of size: the corolla became a two-triangle
  // alpha card where it had been a 66-triangle mesh, the petiole moved into
  // the leaf plate, the pedicel was dropped, the leaf and flower buds merged
  // into one one-triangle kind, and `woodOrderLimit` stopped meshing the 309
  // short shoots at bands 1 and 2 while keeping everything growing on them.
  forsythia: { triangles: [22680, 8030, 4415], draws: [3, 2, 2] },
  // Inside the whole budget, triangles and draws, at every band -- and not
  // only on the peak-season day this file measures, which for this plant
  // falls a fortnight *after* the shears and so catches it at its cheapest.
  // Swept across every age and every day of the year, the worst case is
  // 23,243 / 7,612 / 3,138 in 3 / 2 / 2 draws, at spike emergence in the
  // fourth year of a replacement cycle. That case is no longer prose: it is
  // enforced in `geometry-budget-peak.test.js`, which exists because this
  // file's one date leaves it -- and three other plants' worse ones -- unheld.
  //
  // What kept it there: the flower stems are wood rather than a third organ
  // pool, so band 0's third draw goes to the spikes; a spike is eight
  // triangles of alpha card where the whorls it stands for are several
  // hundred parts; and `landmarkStride` drops every interior ring from the
  // green shoots, which a plant with sessile leaves on a 2 mm stem has no use
  // for. Past band 0 the spikes ride in the leaf pool as cards and
  // `woodOrderLimit` meshes only the framework, which is the one piece of
  // wood a lavender ever really shows.
  //
  // The realism pass on the flowering stand -- cylindrical spike normals, the
  // violet re-authored as an albedo, and outer flower stems held inside the
  // mound -- moved none of these numbers. Normals and tints are free, and
  // leaning a stem costs what standing it up did.
  lavender: { triangles: [12578, 4184, 1798], draws: [2, 2, 2] },
  // Inside the *triangle* budget at every band as of the card panicle: the
  // head went from five meshes and 6,468 triangles to one mesh and 100, 40 or
  // 14. What is left is a draw debt, and only that. Band 0 spends its third
  // draw on the head and needs a fourth for the plant's green stems; bands 1
  // and 2 have dropped the stems and still need the head, which rule 9 says
  // should by then be carried by the leaf card. Doing that needs foliage-atlas
  // UVs per instance so heads and leaves can share one mesh — the geometry it
  // would save is 40 and 14 triangles a head, so this is now a structural debt
  // rather than a cost one.
  //
  // Band 1 came down from 9,498 with the twig framework at 3 / 0.6 / 7 and the
  // head's middle rung at 22 cards. That was not tuning for its own sake:
  // this entry is a five-year plant, and past age six the same band ran over
  // its 10,000 budget outright -- 11,576 at age nine -- in a gap neither this
  // file nor the peak file was looking at, because one builds age 5 and the
  // other builds day 325, when the leaves are down. Swept over seven seeds,
  // ages 1-12 and the whole year, band 1 now peaks at 9,037.
  hydrangea: { triangles: [23841, 6933, 4145], draws: [4, 3, 3] },
  // Inside the triangle budget at every band as of the raceme cards, and
  // inside the draw budget at band 0. The head went from three meshes and
  // 3,620 triangles to one mesh and 136, 72 or 28; the three blade kinds
  // became one, because posture is a rotation rather than a mesh.
  //
  // Three parts at every band, not two, and recorded rather than hidden.
  //
  // Echinacea used to stay inside two by dropping its stems past band 0 and
  // re-rooting each flower head at its stem base, stretched to the stem's
  // length, so the head drew the stalk it stood on. That kept the part count
  // and cost the plant the field's composed path: a coarse band was a
  // different set of organs rather than the fine set with some culled, so its
  // heads had to be allocated once per band.
  //
  // The part budget is a proxy for triangles -- "the geometry that leaves with
  // a dropped kind is what actually costs" -- and this plant is at 33/43/44%
  // of its triangles. Keeping the stems costs 216 triangles at a coarse band,
  // from an allowance it is using two fifths of. It buys back the composed
  // path for every organ kind it has.
  echinacea: { triangles: [8172, 4340, 2206], draws: [3, 3, 3] },

  // Orange coneflower: smooth stem tubes (cards past band 0), leaf cards and
  // one head instance for every stage. Three parts at every band because a
  // herbaceous plant has no wood.
  fulgida: { triangles: [12646, 4026, 1746], draws: [3, 3, 3] },

  // Nodding onion: herbaceous, no wood, so its stalks are an instanced kind and
  // the umbels would float without them. A flower is one instance (stalk, bell
  // and stamens): 33 triangles at band 0, then about 8 and 3, every flower kept
  // at every band; leaves are a 16-triangle blade, then 6 and 4.
  allium: { triangles: [18143, 4819, 2506], draws: [3, 3, 3] },

  // Three parts at every band for the reason Echinacea gives above: a
  // herbaceous plant has no wood, so its stems are an instanced kind, and
  // dropping them past band 0 leaves the arrays floating 1.8 m up in the air
  // over a clump of leaves. Inside the triangle budget at every band.
  eutrochium: { triangles: [21124, 7564, 4384], draws: [3, 3, 3] },

  // False sunflower: herbaceous, so three parts at every band (stems, leaves,
  // heads) as for Echinacea. About 80 heads, 620 opposite leaves and ten stems
  // with their side branches; the hanging rays of fading heads are drawn as stem
  // segments. Its heaviest day is late August, held by the peak file.
  heliopsis: { triangles: [19606, 8160, 4009], draws: [3, 3, 3] },

  // Three parts at every band for the reason Echinacea gives above: a
  // herbaceous plant has no wood, so its stems are an instanced kind, and
  // dropping them past band 0 leaves the heads floating over a clump of
  // leaves. Far inside the triangle budget at every band: about a tenth of it.
  ratibida: { triangles: [15038, 7626, 3426], draws: [3, 3, 3] },

  // Three kinds: hairy stem tubes (cards past band 0), leaf cards, and one
  // head instance for every stage from bud to winter dome.
  rudbeckia: { triangles: [20274, 7622, 2232], draws: [3, 3, 3] },

  // Three parts at every band for the reason Echinacea gives above: a
  // herbaceous plant has no wood, so its stalks are an instanced kind, and
  // dropping them past band 0 leaves the heads floating over a clump of
  // leaves. Inside the triangle budget at every band.
  coreopsis: { triangles: [14803, 4364, 2700], draws: [3, 3, 3] },

  // Three parts at every band for the reason Echinacea gives above: a
  // herbaceous plant has no wood, so its stems are an instanced kind, and
  // dropping them past band 0 leaves the heads floating over a clump of
  // leaves. Up to about 1,080 heads on 33 to 38 stems: each is an 11-triangle dish at band 0 (star,
  // disc and an upright puff card for the spent head), 5 at band 1 and 2 at band 2, with
  // the 55 rays and the puff's hairs a texture, no twig stems, and half the branches
  // dropped at band 2. Every band is within about 300 to 800 of its ceiling.
  // Celandine poppy: herbaceous, no wood, so three instanced kinds. This file's day 230 falls after its
  // flower stems are gone, so only leaves and leaf stalks are measured here; the peak file holds the April worst case.
  stylophorum: { triangles: [660, 276, 140], draws: [3, 2, 2] },

  symphyotrichum: { triangles: [22223, 8837, 4470], draws: [3, 3, 3] },

  // Cardinal flower: three parts at every band for the reason Echinacea gives
  // above (herbaceous, no wood, so its stems are an instanced kind and the
  // flowers would float over the rosette without them). A spike is a column of
  // flower instances, each one geometry carrying the corolla, capsule and bud:
  // 56 triangles at band 0, 22 at band 1 and 14 at band 2, with the lobes,
  // ribs and calyx teeth a texture and half or a quarter of the flowers drawn,
  // larger, at the coarse bands. Inside the whole budget at every band, about
  // 54% / 33% / 24% of it on the ratchet's seed; the worst of 40 seeds swept
  // is about 22,808 / 4,688 / 1,808, still inside.
  lobelia: { triangles: [13572, 3256, 1184], draws: [3, 3, 3] },
  // Hoary vervain: three parts at every band for the reason Echinacea gives above
  // (herbaceous, no wood, so its stems are an instanced kind and the spikes would
  // float over the leaves without them). A spike is rings of flower instances, each
  // one geometry carrying the corolla, capsule and bud: 22 triangles at band 0 and
  // 14 at bands 1 and 2, with the five lobes and the eye a texture and half or a
  // quarter of the flowers drawn, larger, at the coarse bands. Inside the whole
  // budget at every band; on this day (age 5, day 230) the plant is lighter than
  // at its worst, which `geometry-budget-peak.test.js` holds.
  verbena: { triangles: [9236, 2974, 1570], draws: [3, 3, 3] },
  // Calico aster, Phase 2a build: about 1,400 heads on five stems at age 5, each a
  // 9-triangle head (cup, a ray-plate quad with 14, 17 or 20 rays as a texture, a two-triangle flat disc
  // cone, one puff card), then 3 and 3 (a stable four in five and three in five of the heads drawn, wider). Three draws at every band for the reason
  // the sibling herbaceous plants give. Recorded from the head build; the clump,
  // litter and winter work that follows may move it.
  lateriflorum: { triangles: [18680, 5502, 3609], draws: [3, 3, 3] },
  'symphyotrichum:laeve': { triangles: [23492, 9508, 4814], draws: [3, 3, 3] },

  // American alumroot: herbaceous, so 3 / 3 / 3 (stalks, leaves, flowers). About
  // The ten-triangle bells on 22 stalks are most of it. Age 5, day 230.
  heuchera: { triangles: [23654, 2970, 940], draws: [3, 3, 3] },

  // Great blue lobelia: herbaceous, so the 3 / 3 / 3 draw target (stems, leaves, flowers) like echinacea.
  // Measured at age 5, day 230 on the ratchet's seed.
  'lobelia-siphilitica': { triangles: [2734, 828, 398], draws: [3, 3, 3] },

  // Slender mountain mint: three parts at every band for the reason Echinacea
  // gives above (herbaceous, no wood, so its stems are an instanced kind and the
  // clusters would float over a clump of leaves without them). Up to about 60
  // stems with about 110 clusters in all: a 70-triangle cluster at band 0 (flat
  // dome, three crossed ball cards, four bracts, eight real ball tufts of three
  // crossed cards; most balls, forks and flowers a texture), then 34 (four
  // tufts) and 4; stems are 3-sided tubes, then cards; leaves are one-triangle
  // fans of five needles, one in three and one in four drawn, larger, at the coarse bands.
  pycnanthemum: { triangles: [19182, 7560, 3706], draws: [3, 3, 3] },

  // A light plant, about a third of the allowance at band 0: a clump of up to
  // 20 square stems with opposite leaf pairs, and about 62 heads at 146
  // triangles each (a calyx, 22 crossed tube cards, a 64-triangle seed ball with
  // three bristle cards, and five green and five dry bracts), then 48 and 20. Herbaceous, so no wood; the third draw is the heads, kept at every band
  // for the reason the sibling plants give (a head is the plant's signature
  // and is not dropped).
  monarda: { triangles: [11988, 3816, 1854], draws: [3, 3, 3] },

  // Gray goldenrod: up to five arching stems, each carrying about 32 instanced
  // cluster cards of eight painted heads, so the heads are a texture and the whole
  // plant is about a tenth of the allowance. Three draws at every band for the
  // reason the sibling herbaceous plants give.
  solidago: { triangles: [2774, 1234, 1020], draws: [3, 3, 3] },

  // Bands 1 and 2 came down when the culms stopped thinning: their segments
  // now stay put at every band and drop from a six-triangle tube to a
  // two-triangle card, so a coarse band is the fine band with nothing moved.
  // The third draw at bands 1 and 2 is culms, and it is deliberate. Dropping
  // them fits the budget and looks wrong: the heads are carried on those
  // stems, and without them a clump at six metres has its plumes floating in
  // a gap above its own foliage. Merging culms into either of the other two
  // kinds would mean drawing a stem tube as a leaf ribbon. The triangles are
  // already gone — a band-2 clump spends 976 on them — so what is left here is
  // one draw call, and correctness is worth more than it.
  miscanthus: { triangles: [23526, 8468, 3760], draws: [3, 3, 3] },

  // Three parts at every band, as the other grasses and the herbaceous
  // plants above record: a grass has no wood, so its culms are an instanced
  // kind, and dropping culms or racemes past band 0 leaves silvery heads
  // floating over a bare mound. Far inside the triangle budget at every band
  // (about half of band 0, a quarter of band 1, half of band 2 used).
  schizachyrium: { triangles: [13086, 4890, 2316], draws: [3, 3, 3] },
});

function triangleCount(geometry) {
  const attribute = geometry?.index ?? geometry?.attributes?.position;
  return attribute ? attribute.count / 3 : 0;
}

async function createPlant(entry) {
  const [name, species] = entry.split(':');
  const [folder, file, className] = EXTRA_PLANTS[name] ?? [
    name,
    name,
    name[0].toUpperCase() + name.slice(1),
  ];
  const module = await import(
    new URL(`../src/lib/plants/${folder}/${file}.js`, import.meta.url).href
  );
  const Plant = module[className];
  return new Plant({
    seed: 'budget',
    ageYears: AGE_YEARS,
    dayOfYear: DAY_OF_YEAR,
    ...(species ? { species } : {}),
  });
}

/**
 * What one plant costs at each of its own LOD bands, counted the way the field
 * draws it: one part per organ kind that has instances, and one more if the
 * plant meshes wood. This is how a part is counted, not what a part must be.
 */
function measure(plant) {
  const prototype = createPlantPrototype(plant);
  try {
    return prototype.bands.map((band) => {
      const drawn = band.baked.organs.filter((organ) => organ.count > 0);
      const wood = band.baked.wood ? 1 : 0;
      const triangles =
        drawn.reduce(
          (total, organ) => total + triangleCount(organ.geometry) * organ.count,
          0,
        ) + (band.baked.wood ? triangleCount(band.baked.wood.geometry) : 0);
      return { triangles: Math.round(triangles), draws: drawn.length + wood };
    });
  } finally {
    prototype.dispose();
  }
}

const targetTriangles = (band) =>
  TARGET_TRIANGLES[Math.min(band, TARGET_TRIANGLES.length - 1)];
const targetDraws = (band) =>
  TARGET_DRAWS[Math.min(band, TARGET_DRAWS.length - 1)];

/**
 * The ceiling a plant is held to: **the budget, or its recorded debt if that
 * is still worse.**
 *
 * This used to return the recorded numbers outright, which quietly replaced
 * rule 9 with a different and much worse rule. The budget says a plant may
 * spend 25,000 triangles at band 0. Returning the record said a plant may
 * never grow, whatever its allowance -- so echinacea, sitting at 8,172 of its
 * 25,000, could not gain a single triangle, and neither could the five other
 * recorded plants, every one of which was inside the budget on triangles.
 * Adding florets to a head that is using a third of its budget failed the
 * build, and nothing about that failure was a rule anybody had written down.
 *
 * Taking the larger of the two keeps both halves honest:
 *
 *   - A plant **inside** its budget is held to the budget, and is free to
 *     spend the headroom rule 9 gives it.
 *   - A plant **over** its budget is held to its record, which may only come
 *     down. That is what the ratchet is for, and it still bites exactly where
 *     there is debt -- three plants on draws, and blackcurrant and hydrangea
 *     on band-0 triangles at their peak.
 *   - A plant with no record is held to the budget, as before.
 */
function ceilingFor(name, bandCount) {
  const recorded = RECORDED[name];
  return {
    triangles: Array.from({ length: bandCount }, (_, band) =>
      Math.max(recorded?.triangles[band] ?? 0, targetTriangles(band)),
    ),
    draws: Array.from({ length: bandCount }, (_, band) =>
      Math.max(recorded?.draws[band] ?? 0, targetDraws(band)),
    ),
  };
}

test('no plant grows past the geometry it is already recorded at', async () => {
  for (const name of PLANTS) {
    const bands = measure(await createPlant(name));
    const ceiling = ceilingFor(name, bands.length);
    const known = Boolean(RECORDED[name]);

    bands.forEach((band, index) => {
      const triangleLimit = ceiling.triangles[index];
      const drawLimit = ceiling.draws[index];
      // Only say "recorded" when the record is what is actually holding it.
      const heldByRecord = known && triangleLimit > targetTriangles(index);
      const drawsHeldByRecord = known && drawLimit > targetDraws(index);

      assert.ok(
        band.triangles <= triangleLimit,
        `${name} band ${index}: ${band.triangles.toLocaleString('en-US')} triangles, ` +
          `over its ${heldByRecord ? 'recorded' : 'target'} ceiling of ${triangleLimit.toLocaleString('en-US')}. ` +
          (heldByRecord
            ? 'Geometry may only shrink — see library rule 9.'
            : 'A new plant meets the budget on the day it lands.'),
      );

      assert.ok(
        band.draws <= drawLimit,
        `${name} band ${index}: ${band.draws} draws, over its ` +
          `${drawsHeldByRecord ? 'recorded' : 'target'} ceiling of ${drawLimit}. ` +
          (drawsHeldByRecord
            ? 'Merge organ kinds rather than adding one — see library rule 9.'
            : 'Band 0 is wood + leaves + one feature organ; later bands are wood + leaves.'),
      );
    });
  }
});

/**
 * A record only has to track a plant while the plant is still in debt.
 *
 * Once a band is inside its budget the record stops holding it -- `ceilingFor`
 * hands back the target instead -- so demanding that the record keep chasing
 * the plant downwards would re-impose the freeze from the other direction: get
 * cheaper, and you must write the smaller number down, and now you may never
 * grow back into headroom you were always entitled to.
 */
test('a plant that has improved has had its record lowered with it', async () => {
  const stale = [];
  for (const name of PLANTS) {
    const recorded = RECORDED[name];
    if (!recorded) continue;
    const bands = measure(await createPlant(name));
    bands.forEach((band, index) => {
      const inDebt = recorded.triangles[index] > targetTriangles(index);
      const drawsInDebt = recorded.draws[index] > targetDraws(index);
      // A little slack: geometry generators drift by a triangle or two across
      // three.js versions, and a test that demanded exactness would fail on an
      // upgrade rather than on a real change.
      if (inDebt && band.triangles < recorded.triangles[index] - 64) {
        stale.push(
          `  ${name} band ${index}: now ${band.triangles.toLocaleString('en-US')}, ` +
            `recorded ${recorded.triangles[index].toLocaleString('en-US')}`,
        );
      }
      if (drawsInDebt && band.draws < recorded.draws[index]) {
        stale.push(
          `  ${name} band ${index}: now ${band.draws} draws, recorded ${recorded.draws[index]}`,
        );
      }
    });
  }

  assert.equal(
    stale.length,
    0,
    'These plants got cheaper without RECORDED being lowered to match, so the ' +
      'ratchet has gone slack and the win can be silently given back:\n' +
      stale.join('\n'),
  );
});

test('the target ladder keeps EZ-Tree’s 40% / 20% shape', () => {
  const [full, mid, far] = TARGET_TRIANGLES;
  assert.ok(
    Math.abs(mid / full - 0.4) < 0.05,
    `band 1 is ${((mid / full) * 100).toFixed(0)}% of band 0; EZ-Tree's ladder is 40%`,
  );
  assert.ok(
    Math.abs(far / full - 0.2) < 0.05,
    `band 2 is ${((far / full) * 100).toFixed(0)}% of band 0; EZ-Tree's ladder is 20%`,
  );
});
