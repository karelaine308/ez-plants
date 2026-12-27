import { monthDayToDay } from '../../calendar.js';

/**
 * Black-eyed Susan, Rudbeckia hirta, the straight species. One scene unit is one
 * metre. Species values only; the renderer, model and geometry hold none.
 * Every number is from a source below or listed in HIRTA_RENDER_ASSUMPTIONS.
 */
export const HIRTA_SOURCES = Object.freeze({
  wildflowerCenter: Object.freeze({
    title: 'Rudbeckia hirta, Lady Bird Johnson Wildflower Center',
    url: 'https://www.wildflower.org/plants/result.php?id_plant=RUHI2',
    supports: 'Open heads 2 to 3 in; golden-yellow rays; one head per stem tip.',
  }),
  minnesotaWildflowers: Object.freeze({
    title: 'Black-eyed Susan, Minnesota Wildflowers',
    url: 'https://www.minnesotawildflowers.info/flower/black-eyed-susan',
    supports:
      'Dark domed disk with florets opening from the base up; narrow, very hairy bracts spreading under the head; long white spreading stem hairs.',
  }),
  illinoisWildflowers: Object.freeze({
    title: 'Black-eyed Susan, Illinois Wildflowers',
    url: 'https://www.illinoiswildflowers.info/prairie/plantx/be_susanx.htm',
    supports: '8 to 20 rays; maroon at the ray base is rare; hairy stems; taproot, spreads only by seed; leaves mostly low on the stem.',
  }),
  usdaPlantGuide: Object.freeze({
    title: 'Plant guide, black-eyed Susan, USDA NRCS (2019)',
    url: 'https://plants.sc.egov.usda.gov/DocumentLibrary/plantguide/pdf/pg_ruhi2.pdf',
    supports: 'Height 1 to 3 ft; many stiff upright stems; one head per stem tip; fall seedlings overwinter as rosettes.',
  }),
  missouriBotanical: Object.freeze({
    title: 'Rudbeckia hirta, Missouri Botanical Garden Plant Finder',
    url: 'https://plantfinder.mobot.org/PlantFinderDetails.aspx?taxonid=277225',
    supports: 'Annual, biennial or short-lived perennial; spread 1 to 2 ft; can flower the first year; self-seeds freely.',
  }),
  ncStateExtension: Object.freeze({
    title: 'Rudbeckia hirta, NC State Extension Plant Toolbox',
    url: 'https://plants.ces.ncsu.edu/plants/rudbeckia-hirta/',
    supports: 'Spread 1 to 2 ft; overwintered rosette leaves; flowers the first year from early-sown seed.',
  }),
  inatOhioBloom: Object.freeze({
    title: 'iNaturalist, Ohio, Rudbeckia hirta flowering histogram (read 27 Dec 2026)',
    url: 'https://www.inaturalist.org/observations?place_id=31&taxon_name=Rudbeckia%20hirta&term_id=12&term_value_id=13',
    supports: 'Flowering from early June to mid-October, own peak about 2 July.',
  }),
  inatWinterStand: Object.freeze({
    title: 'iNaturalist, Toledo OH, 2 February 2024 (identification unconfirmed)',
    url: 'https://www.inaturalist.org/observations/198214999',
    supports: 'Upright, repeatedly branched bare stalks with dark heads standing in February.',
  }),
});

export const HIRTA_RENDER_ASSUMPTIONS = Object.freeze([
  '13 rays per head (sources give 8 to 20), each about 0.28 in wide with gaps between, rounded tips, a few slightly nicked',
  'rays held nearly flat on a young open head, tips about 20 degrees down',
  'disk about 0.65 in wide and 0.37 in tall (read from photographs)',
  'pollen grains show low round the dome on mid-age open heads only (owner decision); young and old heads have a plain dome',
  '13 bracts, 0.75 to 1 in long',
  'all colours are estimates from described and photographed plants',
  'bud, opening, open (26 to 32 days), fading (8 days), seed and winter stage lengths are assumed; no source gives them',
  'first buds about 20 May, first open heads about 7 June; a single head stays open 4 to 9 weeks and about one in five opens late (18 July to 21 September), so that the median bloom week is near 28 and bloom runs to about week 41, against 30 and 42 in the iNaturalist counts',
  'stems, heads, crowns and seedling rosettes by age are the owner decision or assumed (see the silhouette plan); only about 6 stems comes from photographs',
  'ages 3 and up are a patch renewed by seedlings (owner decision), at most 1.5 ft wide; crown positions change each year',
  'branching: side branches alternate from leaf axils at about 30 to 70% of the stem, leaving at 20 to 45 degrees and turning up (judged by eye from four photographs)',
  'height by age 1.25 ft, 1.75 ft, then about 2 ft',
  'leaves: blade sizes within the sourced 2 to 7 in; counts and arch are assumed',
  'leaf litter decomposition is assumed slow; some shrivelled stem leaves stay attached through winter',
  'old stems are cut back between 16 and 31 March, and old leaves and litter go as new growth emerges from 25 March to 24 April (assumed)',
  'the age 0 plug flowers lightly from mid-July (owner decision; dates assumed)',
  'owner accepted the planner look on 27 December 2026: in the planner the flowers sit in one upper layer (not compared with a photograph), only a flower or two is open on 15 October, and winter stems and seed heads are faint against a dark bed; all kept as they are',
]);

export const HIRTA_PROFILE = Object.freeze({
  species: 'Rudbeckia hirta',
  cultivar: 'Species',
  sources: HIRTA_SOURCES,
  commonName: 'black-eyed Susan',
  locale: 'central Ohio (USDA zone 6b)',
  unit: 'metre',
  metresPerUnit: 1,
  architecture: Object.freeze({
    habit:
      'stiff, nearly upright hairy stems from a narrow base, branching alternately from leaf axils, each branch ending in one head; a patch renewed by seedlings',
    hasTrunk: false,
    woody: false,
    deciduous: true,
    crownOrigin: 'short-lived taproot crowns, renewed by self-seeding',
    matureHeightM: 0.61,
    matureRadiusM: 0.228,
    modelHorizonYears: 20,
  }),
  // One row per age; the last row holds for every older age. Ranges are picked by seed.
  ages: Object.freeze([
    Object.freeze({ heightM: 0.38, radiusM: 0.09, stems: [2, 2], heads: [5, 6], crowns: 1, parent: true, rosettes: [2, 3], basalPerCrown: 16, basalLengthM: 0.058 }),
    Object.freeze({ heightM: 0.53, radiusM: 0.145, stems: [6, 6], heads: [23, 25], crowns: 1, parent: true, rosettes: [4, 6], basalPerCrown: 12, basalLengthM: 0.115 }),
    Object.freeze({ heightM: 0.59, radiusM: 0.19, stems: [6, 8], heads: [28, 30], crowns: 2, parent: true, rosettes: [5, 8], basalPerCrown: 10, basalLengthM: 0.12 }),
    Object.freeze({ heightM: 0.61, radiusM: 0.221, stems: [6, 8], heads: [28, 30], crowns: 3, parent: false, rosettes: [5, 8], basalPerCrown: 10, basalLengthM: 0.12 }),
  ]),
  patch: Object.freeze({
    // How far the whole patch moves from year to year once the parent is gone.
    shiftM: 0.03,
    crownSpacingM: 0.055,
    stemRootRadiusM: 0.016,
  }),
  branching: Object.freeze({
    nodeFraction: [0.3, 0.7],
    angleDeg: [20, 45],
    headHeightShare: [0.66, 0.95],
    secondaryShare: 0.28,
    leanDeg: [2, 13],
  }),
  calendar: Object.freeze({
    cutbackStart: monthDayToDay(3, 16),
    cutbackEnd: monthDayToDay(3, 31),
    emergenceStart: monthDayToDay(3, 25),
    emergenceEnd: monthDayToDay(4, 24),
    stemElongationStart: monthDayToDay(5, 1),
    stemFullHeight: monthDayToDay(6, 3),
    budStart: monthDayToDay(5, 20),
    floweringStart: monthDayToDay(6, 6),
    floweringPeak: monthDayToDay(7, 2),
    floweringEnd: monthDayToDay(10, 17),
    autumnStart: monthDayToDay(9, 20),
    leafFallEnd: monthDayToDay(11, 15),
    dryFull: monthDayToDay(11, 6),
  }),
  flowering: Object.freeze({
    observedDisplay: 'Ohio June to mid-October, peaking about 2 July',
    // Day of year each cohort of heads opens: the terminal head, side heads, late heads.
    terminalOpen: Object.freeze([158, 166]),
    sideOpen: Object.freeze([168, 182]),
    // The terminal head, then the side heads, some of which stay open much longer.
    openDays: Object.freeze([28, 36]),
    sideOpenDays: Object.freeze([30, 60]),
    lateOpen: Object.freeze([199, 264]),
    lateOpenDays: Object.freeze([32, 42]),
    lateEvery: 5,
    fadingDays: 8,
    // A first-year plug flowers this much later.
    firstYearDelayDays: 36,
  }),
  leaf: Object.freeze({
    arrangement: 'simple leaves, basal rosettes and alternate stem leaves',
    widthToLength: 0.42,
    stemLengthLowTopM: Object.freeze([0.128, 0.052]),
    stemReach: 0.66,
    stemLeavesPerStem: Object.freeze([11, 14]),
    persistentBasalRosette: true,
    // Share of stem leaves that stay attached, shrivelled, through winter.
    hangingShare: 0.35,
    leafLitterDecomposition: 'slow',
  }),
  head: Object.freeze({
    diameterM: 0.0635,
    rays: 13,
    rayWidthM: 0.0072,
    rayStartDropDeg: -4,
    rayEndDropDeg: 22,
    diskRadiusM: 0.0083,
    diskHeightM: 0.0094,
    pollenDots: 30,
    pollenDotM: 0.0011,
    bracts: 13,
    bractLengthM: Object.freeze([0.019, 0.026]),
    bractWidthM: 0.0036,
  }),
  stem: Object.freeze({
    kind: 'annual hairy flowering stem',
    baseRadiusM: 0.0031,
    branchRadiusM: 0.0019,
    stalkRadiusM: 0.0012,
  }),
  colours: Object.freeze({
    // Painted deeper than the sampled #e7c516 so the lit, tone-mapped ray lands near it.
    ray: 0xca9d00,
    rayInner: 0xbd8900,
    disk: 0x2f1e1a,
    diskBump: 0x4a2f22,
    diskTop: 0x39212a,
    diskTopBump: 0x56333d,
    pollen: 0xf5c81e,
    bract: 0x647f32,
    stem: 0x6f8a3a,
    hair: 0xc2caac,
  }),
});
