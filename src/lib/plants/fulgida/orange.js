import { monthDayToDay } from '../../calendar.js';

/**
 * Orange coneflower, Rudbeckia fulgida, the straight species. One scene unit is
 * one metre. Species values only; the renderer, model and geometry hold none.
 * Every number is from a source below or listed in FULGIDA_RENDER_ASSUMPTIONS.
 */
export const FULGIDA_SOURCES = Object.freeze({
  missouriBotanical: Object.freeze({
    title: 'Rudbeckia fulgida, Missouri Botanical Garden Plant Finder',
    url: 'https://plantfinder.mobot.org/PlantFinderDetails.aspx?kempercode=g630',
    supports: 'Height 2 to 3 ft, spread 2 to 2.5 ft; spreads slowly; heads to 2.5 in; brown-purple centre; medium green leaves.',
  }),
  wildflowerCenter: Object.freeze({
    title: 'Rudbeckia fulgida, Lady Bird Johnson Wildflower Center',
    url: 'https://www.wildflower.org/plants/result.php?id_plant=RUFU2',
    supports: 'Heads 2 to 3 in; rays slightly curved and toothed at the tip.',
  }),
  floraNorthAmerica: Object.freeze({
    title: 'Rudbeckia fulgida, Flora of North America text (Urbatsch and Cox, 2006)',
    url: 'https://compositae.myspecies.info/taxonomy/term/1022/descriptions',
    supports: '10 to 15 rays, 15 to 25 mm; disk 10 to 18 mm, yellowish green below and brown-purple above; 1 to 7 heads per stem.',
  }),
  eloise: Object.freeze({
    title: 'Orange coneflower, Friends of the Eloise Butler Wildflower Garden',
    url: 'https://friendsofeloisebutler.org/pages/plants/orangeconeflower.html',
    supports: 'Stems and seed heads persist into winter.',
  }),
  epaSheet: Object.freeze({
    title: 'Rudbeckia fulgida, EPA Springfield Township sheet',
    url: 'https://archive.epa.gov/ecopage/web/pdf/rudbeckia_fulgida.pdf',
    supports: 'Seed heads attractive all winter.',
  }),
});

export const FULGIDA_RENDER_ASSUMPTIONS = Object.freeze([
  '13 rays per head (sources give 10 to 15), about 0.37 in wide, evenly spread, blunt tip with a small notch (owner decision on the look)',
  'head about 2.25 in across; dome 0.5 in wide and 0.27 in tall (owner decision, 30 Dec 2026)',
  'rays flat when fresh, about 30 degrees down when older, 45 to 75 fading',
  'a low, finely bumpy brown-purple dome, slightly lighter on top, with a darker band at its base (owner decision); pointed chaff shows only on the dried head',
  'all colours are estimates from described and photographed plants',
  'stems by age 0, 3, 6, 9, 11 and heads about 0, 12, 28, 42, 50 at ages 0, 1, 2, 3, 5 (owner approved, stems assumed)',
  'heights by age and widths 8 in, 1 ft 4 in, 1 ft 6 in, 1 ft 9 in, 2 ft 3 in (owner approved table); 2 to 3 ft height range at age 3 on',
  'each head stays open 3 to 4 weeks, longer than sources give (owner decision), then fades for 10 days',
  'first heads in late June, the main flush from mid July, late side heads from late August to mid October',
  'stems lean out 3 degrees in the middle to 25 at the edge; side branches leave at 35 to 75% of the stem',
  'spring and autumn dates are estimates; stems are cut back 16 to 31 March',
  'leaf litter decomposition is assumed slow; stem leaves all fall to the litter, none hang on the winter stems (no source shows it)',
  'no centre die-back and no seedlings are modelled',
  'July build-up: heads open evenly from 1 July, and those opening first stay open up to about 6 weeks (owner display choice, longer than sources)',
  'dried seed heads are drawn with a centre about 0.65 in wide and a lighter brown-black, to read in the planner',
  'observed in the planner (30 Dec 2026): dark seed heads and low winter leaves read faintly from above on a dark bed; the owner approved the look after the seed heads were enlarged',
  'first season: 2 in wide, 1 in tall with 5 leaves in spring to 8 in wide, 4 in tall with 16 leaves by early fall, held all winter (owner decision; no source gives first-year size)',
]);

export const FULGIDA_PROFILE = Object.freeze({
  species: 'Rudbeckia fulgida',
  cultivar: 'Species',
  sources: FULGIDA_SOURCES,
  commonName: 'orange coneflower',
  locale: 'central Ohio (USDA zone 6b)',
  unit: 'metre',
  metresPerUnit: 1,
  architecture: Object.freeze({
    habit: 'upright branched stems flaring from a tight base, a patch widening slowly by short rhizomes',
    hasTrunk: false,
    woody: false,
    deciduous: true,
    crownOrigin: 'short rhizomes and stolons',
    matureHeightM: 0.762,
    matureRadiusM: 0.34,
    modelHorizonYears: 20,
  }),
  // One row per age; the last row holds for every older age. Ranges are picked by
  // seed. Height is the top of the tallest stem; radius is half the width.
  ages: Object.freeze([
    Object.freeze({ heightM: 0.102, radiusM: 0.102, crownRadiusM: 0, stems: [0, 0], heads: [0, 0], basal: 16, basalLengthM: 0.109 }),
    Object.freeze({ heightM: 0.61, radiusM: 0.203, crownRadiusM: 0.045, stems: [2, 4], heads: [10, 14], basal: 25, basalLengthM: 0.13 }),
    Object.freeze({ heightM: 0.711, radiusM: 0.229, crownRadiusM: 0.08, stems: [5, 8], heads: [24, 32], basal: 45, basalLengthM: 0.16 }),
    Object.freeze({ heightM: 0.762, radiusM: 0.267, crownRadiusM: 0.11, stems: [7, 11], heads: [36, 48], basal: 65, basalLengthM: 0.17 }),
    Object.freeze({ heightM: 0.762, radiusM: 0.305, crownRadiusM: 0.135, stems: [8, 12], heads: [40, 58], basal: 72, basalLengthM: 0.175 }),
    Object.freeze({ heightM: 0.762, radiusM: 0.343, crownRadiusM: 0.15, stems: [9, 14], heads: [25, 75], basal: 80, basalLengthM: 0.18 }),
  ]),
  // The planting year: one rosette growing from a spring seedling (2 in wide,
  // 1 in tall) to early fall (8 in wide, 4 in tall). Owner's choice on an assumption.
  firstSeason: Object.freeze({
    start: monthDayToDay(4, 1),
    end: monthDayToDay(9, 22),
    leaves: Object.freeze([5, 16]),
    // Half the width, which is also the height.
    radiusM: Object.freeze([0.0254, 0.1016]),
  }),
  // Seed range on the height: 2 to 3 ft round the 2 ft 6 in average (owner).
  heightSpread: Object.freeze([0.81, 1.19]),
  branching: Object.freeze({
    flareDeg: Object.freeze([3, 25]),
    nodeFraction: Object.freeze([0.35, 0.75]),
    headHeightShare: Object.freeze([0.62, 0.96]),
    lowHeadShare: Object.freeze([0.4, 0.6]),
    lowEvery: 7,
  }),
  calendar: Object.freeze({
    cutbackStart: monthDayToDay(3, 16),
    cutbackEnd: monthDayToDay(3, 31),
    emergenceStart: monthDayToDay(3, 15),
    emergenceEnd: monthDayToDay(4, 20),
    stemElongationStart: monthDayToDay(4, 15),
    stemFullHeight: monthDayToDay(6, 20),
    budStart: monthDayToDay(6, 10),
    floweringStart: monthDayToDay(6, 27),
    floweringPeak: monthDayToDay(8, 10),
    floweringEnd: monthDayToDay(10, 18),
    autumnStart: monthDayToDay(10, 20),
    leafFallEnd: monthDayToDay(11, 30),
    dryFull: monthDayToDay(11, 6),
  }),
  flowering: Object.freeze({
    observedDisplay: 'Ohio July to mid-October, plateau in August',
    // Day of year each cohort of heads opens. The main flush builds evenly from
    // 1 July, about a third open by mid July, and is all still open on 10 August.
    mainOpen: Object.freeze([183, 219]),
    lateOpen: Object.freeze([233, 262]),
    // Extra late side heads, as a share of the other heads.
    lateShare: 0.3,
    // Heads that open early in the flush stay open longer, to last to the peak.
    openDays: Object.freeze([22, 28]),
    fadingDays: 10,
  }),
  leaf: Object.freeze({
    arrangement: 'simple leaves: a stalked basal mound and alternate stem leaves',
    widthToLength: 0.45,
    // Basal card length includes the stalk.
    stemLengthLowTopM: Object.freeze([0.13, 0.045]),
    stemReach: 0.7,
    stemLeavesPerStem: Object.freeze([8, 10]),
    persistentBasalRosette: true,
    leafLitterDecomposition: 'slow',
  }),
  head: Object.freeze({
    diameterM: 0.0585,
    rays: 13,
    rayWidthM: 0.0095,
    rayStartDropDeg: 0,
    rayEndDropDeg: 1,
    diskRadiusM: 0.00635,
    diskHeightM: 0.0069,
    fringeDots: 0,
    fringeDotM: 0,
    chaff: 12,
    chaffLengthM: 0.0022,
    bracts: 8,
    bractLengthM: Object.freeze([0.02, 0.025]),
    bractWidthM: 0.0062,
  }),
  stem: Object.freeze({
    kind: 'annual flowering stem',
    baseRadiusM: 0.0031,
    branchRadiusM: 0.0019,
    stalkRadiusM: 0.0012,
  }),
  colours: Object.freeze({
    // Painted deeper than the #f2b60f by eye, so the lit ray lands near it.
    ray: 0xd69100,
    rayInner: 0xc97c00,
    disk: 0x4a2622,
    diskBump: 0x6e3c32,
    diskTop: 0x562c36,
    diskTopBump: 0x7a464a,
    diskRing: 0x2a1413,
    chaff: 0x6a4a2c,
    pollen: 0x4a2226,
    bract: 0x64892f,
    stem: 0x66803a,
  }),
});
