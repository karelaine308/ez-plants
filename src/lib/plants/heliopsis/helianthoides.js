/**
 * Published evidence behind false sunflower, Heliopsis helianthoides, the
 * straight species. One scene unit is one metre.
 *
 * Every number below is either traceable to a source here or listed in
 * `HELIANTHOIDES_RENDER_ASSUMPTIONS` (library rule 3). Leaf colour, ray colour
 * and height are separate values so a dark-leaved variety can be added later.
 */
const source = (title, url, supports) => Object.freeze({ title, url, supports });

export const HELIANTHOIDES_SOURCES = Object.freeze({
  missouriBotanical: source(
    'Heliopsis helianthoides, Missouri Botanical Garden Plant Finder',
    'https://plantfinder.mobot.org/PlantFinderDetails.aspx?kempercode=g520',
    'Height 3-6 ft, spread 2-4 ft; upright clump; heads 2-3 in; short-lived; may need staking, more in shade.',
  ),
  ncStateExtension: source(
    'Heliopsis helianthoides, NC State Extension Plant Toolbox',
    'https://plants.ces.ncsu.edu/plants/heliopsis-helianthoides/',
    'Height 3-6 ft; heads 2-3 in; leaves to 4.5 by 3 in, medium to dark green; can self-sow.',
  ),
  missouriDc: source(
    'False sunflower, Missouri Department of Conservation',
    'https://mdc.mo.gov/discover-nature/field-guide/ox-eye-sunflower-heliopsis-false-sunflower',
    'Clump-forming; 8-15 rays fading to light yellow; cone-shaped disk; short-lived.',
  ),
  wildflowerCenter: source(
    'Heliopsis helianthoides, Lady Bird Johnson Wildflower Center',
    'https://www.wildflower.org/plants/result.php?id_plant=HEHE5',
    'Height 3-5 ft; blooms June to September; dry to medium soil.',
  ),
  usdaPlantGuide: source(
    'Plant guide, oxeye, USDA NRCS',
    'https://plants.sc.egov.usda.gov/DocumentLibrary/plantguide/pdf/pg_hehe5.pdf',
    'Fibrous crown with short rhizomes; stem branching at the top; achenes ripe mid August to September.',
  ),
  usdaFactSheet: source(
    'Fact sheet, oxeye, USDA NRCS',
    'https://plants.sc.egov.usda.gov/DocumentLibrary/factsheet/pdf/fs_hehe5.pdf',
    'Clumps 2-4 ft; opposite leaves to the top; first-year seed set; stems give winter cover.',
  ),
  minnesotaBwsr: source(
    'False sunflower, Minnesota Board of Water and Soil Resources',
    'https://bwsr.state.mn.us/sites/default/files/2019-03/POM-February-2019-False%20Sunflower.pdf',
    'Spring-sown seed flowers the same year; heads face up; bracts in rows, outer row bent back.',
  ),
  goBotany: source(
    'Heliopsis helianthoides, Go Botany (Native Plant Trust)',
    'https://gobotany.nativeplanttrust.org/species/heliopsis/helianthoides/',
    'Leaves 3-6 by 1.6-4.7 in; disk 0.4-1 in; rays 0.6-1.6 in; heads on stalks 3.5-10 in.',
  ),
  inatOhioBloom: source(
    'iNaturalist, Ohio, Heliopsis helianthoides, flowering weekly histogram',
    'https://api.inaturalist.org/v1/observations/histogram?taxon_id=130382&place_id=31&term_id=12&term_value_id=13&date_field=observed&interval=week_of_year',
    'Flowering observations: 10% week 26, median week 32, 90% week 37; weeks 24-39 at a tenth of peak or more.',
  ),
  inatWinterPhotographs: source(
    'iNaturalist winter photographs (observation 334848541, 15 January 2026)',
    'https://www.inaturalist.org/observations/334848541',
    'Stalks and dark seed heads standing in winter.',
  ),
});

/** Numbers the renderer needs that no source above states. */
export const HELIANTHOIDES_RENDER_ASSUMPTIONS = Object.freeze([
  'stems per clump 1, 3, 6, 10, 10 at ages 0, 1, 2, 3, 5 and about 80 heads on a mature clump are the owner\'s accepted proposals (26 December 2026), not measurements; the clump does not thin at 5',
  'heads at ages 0, 1, 2 and 3 (about 4, 15, 40, 70), heights at ages 0-2 (about 0.61, 0.91, 1.14 m) and spreads at ages 0-2 are assumed',
  'average mature height 1.22 m (4 ft) and spread 0.91 m (3 ft) are the owner\'s choices inside the sourced ranges; a garden-clump photograph reads wider; the mound surface (radius about 0.43 m) that branches end on is assumed from photographs',
  'each stem leans outward in its own direction, the tip about 2 degrees off vertical at the centre and 15 at the edge; crown radius 0.15 m',
  '10 opposite leaf pairs on each main stem, each pair at a right angle to the one below, plus five short leafy side shoots low and mid way and one or two pairs on each flowering branch; about 700 leaves on a mature clump; card with stalk 14 cm long and 9.2 cm wide lower down (blade about 5 in, the top of the 3 to 5 in range worked out for a 4 ft plant), 9 cm near the top; held about level with tips drooping; the side shoots are soft growth assumed not to stand through winter',
  'flowering branches rise from low to mid stem and end on the surface of the mound, over the top and down the outer face, with a short bare stalk above the last leaves; dead stalks draw in and stand more upright',
  'every head-stage duration is assumed: bud 14 days, opening 4, open 38-50 (24-32 for late heads), fading 8; the long open period keeps at least 9 in 10 heads open at the peak near 27 July',
  'about one head in six is an extra late head opening late August to mid September and holding 24-32 days, so a tenth or more of the peak is still open in late September and the last close in mid October, as the Ohio weekly counts show; young plants bloom about a week later, and a first-year plug only in August and September (owner)',
  'twelve rays about 2.5 cm long and 1.1 cm wide, narrow at the base, nearly parallel-sided, closing to a small tip and slightly cupped, disk 1.9 cm wide and 1 cm tall with a raised centre, open florets and dark anther pins, rising as the seed head forms; winter seed knobs are drawn larger than the fresh disk; ray counts 8-20 are published',
  'all colours are estimates by eye from described and photographed plants; heads are drawn without tone mapping so the gold does not wash out to cream, and the ray and disk base colours differ from those hex values to look right on screen',
  'calendar dates other than the June start, the season and winter-standing stalks are assumed: emergence 10 April, leaves yellow from 1 October and fall 17 October to 21 November, old stalks cut back 25 March to 8 April',
  'leaf litter is assumed to decompose slowly (leafLitterDecomposition: slow) and is never cleared; it is covered by new growth over the month after emergence; a few curled leaves cling to the standing stalks',
  'no winter basal foliage is assumed (none seen in the research, not verified either way)',
  'the leaf plate is generated in code',
  'owner approved the planner look (27 December 2026) with these limits: open flowers thin from about 55 in mid July to 12 in mid September and 2 in early October, none yet on 15 June, winter stems read thin and wiry and the litter is faint',
]);

/** Species profile for one maintained plant in a central-Ohio garden. */
export const HELIANTHOIDES_PROFILE = Object.freeze({
  species: 'Heliopsis helianthoides',
  cultivar: 'Species',
  commonName: 'false sunflower',
  locale: 'central Ohio (USDA zone 6b)',
  unit: 'metre',
  metresPerUnit: 1,
  colour: Object.freeze({
    leafTop: 0x4f7a36,
    leafUnder: 0x7d9a62,
    leafSpring: 0x739a46,
    leafAutumn: 0xb3a83c,
    leafBrown: 0x7a5a30,
    leafDry: 0x8c857a,
    rayFresh: 0xf5bd18,
    rayOpening: 0xf2d964,
    rayFaded: 0xecd266,
    rayDry: 0xb89a66,
    disk: 0xcf8a1c,
    diskOld: 0x7a4a1c,
    bud: 0x7d9a45,
    seedHead: 0x4a3524,
    stem: 0x8aa556,
    stemPurple: 0x76604e,
    stemDry: 0x7d6a55,
  }),
  architecture: Object.freeze({
    habit:
      'broad upright clump of leafy stems from a short-rhizomed crown, opposite toothed leaves to the top, forking above into many upward-facing yellow daisy heads',
    hasTrunk: false,
    woody: false,
    deciduous: true,
    crownOrigin: 'persistent fibrous crown with short rhizomes',
    matureHeightM: 1.22,
    matureRadiusM: 0.46,
    matureCrownRadiusM: 0.15,
    modelHorizonYears: 20,
    maximumPrimaryShoots: 10,
    leanTipDegreesCentre: 2,
    leanTipDegreesEdge: 15,
    leanJitterDeg: 2,
    shootCountAnchors: Object.freeze([[0, 1], [1, 3], [2, 6], [3, 10], [5, 10]].map(Object.freeze)),
    headCountAnchors: Object.freeze([[0, 4], [1, 15], [2, 40], [3, 70], [4, 75], [5, 80]].map(Object.freeze)),
    crownRadiusAnchorsM: Object.freeze([[0, 0], [1, 0.05], [2, 0.1], [3, 0.15]].map(Object.freeze)),
    stemHeightScaleAnchors: Object.freeze([[0, 0.5], [1, 0.75], [2, 0.94], [3, 1]].map(Object.freeze)),
    // Radius of the leafy mound's surface, and how much of it young clumps fill.
    moundRadiusM: 0.43,
    moundWidthScaleAnchors: Object.freeze([[0, 0.45], [1, 0.62], [2, 0.82], [3, 1]].map(Object.freeze)),
    spreadByAgeM: Object.freeze([[0, 0.25], [1, 0.46], [2, 0.69], [3, 0.91]].map(Object.freeze)),
  }),
  growth: Object.freeze({
    rate: 'medium; short-lived, self-sowing',
    topGrowthAnnual: true,
    firstYearFlowers: true,
  }),
  stem: Object.freeze({
    kind: 'annual herbaceous stem, stiff and smooth, forked in the upper third',
    stemMaxHeightM: 1.17,
    heightShare: Object.freeze([0.92, 1]),
    baseRadiusM: Object.freeze([0.0034, 0.0044]),
    branchRadiusM: 0.0022,
    mainAxisSections: 6,
    lateralAxisSections: 2,
    leafyShoots: 5,
    bareStalkM: 0.06,
    branchStartFraction: 0.6,
    leafPairs: 10,
    leafPairsFirstYear: 9,
    leafReachFraction: 0.9,
  }),
  leaf: Object.freeze({
    arrangement: 'simple, toothed, stalked, in opposite pairs to the top; no summer basal rosette',
    bladeLengthM: 0.115,
    cardLengthM: 0.14,
    topCardLengthM: 0.09,
    widthToLength: 0.66,
    persistentThroughWinter: false,
    persistentBasalRosette: false,
    leafLitterDecomposition: 'slow',
    litterScale: 0.6,
    litterCoverDays: 30,
  }),
  head: Object.freeze({
    kind: 'radiate head with a low orange-brown cone and flat orange-yellow rays',
    diameterM: 0.0635,
    diskRadiusM: 0.0095,
    coneHeightM: 0.01,
    raysPerHead: 12,
    rayLengthM: 0.025,
    rayWidthM: 0.011,
    progression:
      'green knob bud, short upright pale rays, flat orange-yellow rays, rays paling and hanging, brown bristly knob with a few tan rays',
  }),
  flowering: Object.freeze({
    observedDisplay: 'Ohio flowering observations mid June to late September, peak weeks 30-35',
    openDurationDays: Object.freeze([38, 50]),
    lateDurationDays: Object.freeze([24, 32]),
    budDays: 14,
    openingDays: 4,
    fadingDays: 8,
    stemsFlowerInCurrentSeason: true,
    flowersFirstYear: true,
  }),
  management: Object.freeze({
    maintained: true,
    standsThroughWinter: true,
    cutbackWindow: 'late winter before spring growth',
    cutbackHeightM: 0.1,
  }),
});
