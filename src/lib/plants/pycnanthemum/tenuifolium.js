/**
 * Published evidence behind slender mountain mint, Pycnanthemum tenuifolium.
 * One scene unit is one metre.
 *
 * This is the straight species as grown in a central-Ohio garden. Every number
 * below is either traceable to a source here, an owner decision, or listed in
 * `TENUIFOLIUM_RENDER_ASSUMPTIONS` (library rule 3). Source addresses are the
 * ones in the research report; none was added from memory.
 */
export const TENUIFOLIUM_SOURCES = Object.freeze({
  nybgFlora: Object.freeze({
    title: 'Pycnanthemum tenuifolium, flora text (Gleason and Cronquist), NYBG',
    url: 'https://sweetgum.nybg.org/science/vh/taxon-details/?irn=130414',
    supports:
      'Stems 5-8 dm, very leafy with many short axillary branches, hairless; leaves 2-5 cm by 2-4 mm; heads very numerous and dense, hemispheric, 3-8 mm wide on stalks 3-15 mm; inner bracts with a stiff spine-like tip; calyx lobes 1-1.5 mm, finely hairy; corolla 5-8 mm.',
  }),
  ncbg: Object.freeze({
    title: 'Narrow-leaf mountain mint, North Carolina Botanical Garden',
    url: 'https://ncbg.unc.edu/2019/05/30/2019-wildflower-of-the-year-narrow-leaf-mountain-mint/',
    supports:
      'Seed heads persist long after the leaves drop; dark gray seed heads over fading yellow foliage in late fall and winter; compact mounding form.',
  }),
  ncState: Object.freeze({
    title: 'Pycnanthemum tenuifolium, NC State Extension Plant Toolbox',
    url: 'https://plants.ces.ncsu.edu/plants/pycnanthemum-tenuifolium/',
    supports:
      'Height 2-4 ft, width 2-3 ft; clumping and erect; black capsule September to October; blooms about when the plant is a foot wide.',
  }),
  usdaNrcs: Object.freeze({
    title: 'Slender mountain mint plant guide, USDA NRCS (2012)',
    supports:
      'Height 2-3 ft; spreads by rhizomes; short leafy branches in the axils; clusters stagger their bloom; seeds mature in late September.',
  }),
  pennState: Object.freeze({
    title: 'Mountain mints, Penn State Extension (25 Feb 2025)',
    supports: 'Upright clump 2-3 ft; seed heads left for winter interest.',
  }),
  missouriPlants: Object.freeze({
    title: 'Pycnanthemum tenuifolium, Missouri Plants',
    url: 'https://missouriplants.com/Pycnanthemum_tenuifolium_page.html',
    supports:
      'Bracts "not whitened, but grayish green, densely pubescent"; flat-topped inflorescence; stems strongly ascending to erect; about 8 balls in one close-up cluster.',
  }),
  illinoisWildflowers: Object.freeze({
    title: 'Slender mountain mint, Illinois Wildflowers',
    url: 'https://m.illinoiswildflowers.info/prairie/plantx/slm_mintx.htm',
    supports:
      'Flowers about 1/4 in, white with scattered purple dots, purple anthers; a plant blooms 1 to 1.5 months; colonies of closely bunched plants.',
  }),
  seedlingGuide: Object.freeze({
    title: 'Seedling ID Guide for native prairie plants, USDA NRCS (pages 74-75)',
    supports:
      'Seedling: two to three small oval gray-green leaves close to the soil; at 8 weeks one thin dark-reddish unbranched stem 4 to 5 in tall with about five pairs of narrow opposite leaves.',
  }),
  inaturalist: Object.freeze({
    title: 'iNaturalist, narrowleaf mountainmint, Ohio, Flowers annotation (to 10 Dec 2026)',
    url: 'https://www.inaturalist.org/observations?taxon_id=126891&place_id=31',
    supports:
      '45 flowering records: first week 25, median week 29 (about 15-21 July), last week 38 (about 17-23 September).',
  }),
  ownerScreenshots: Object.freeze({
    title: 'Owner iNaturalist screenshots (pasted 10 Dec 2026)',
    supports:
      'Stage colours: gray-green balls with white flowers; pale green to yellow-green after flowers; dark gray to blue-gray seed balls, then gray-brown; dark brown thin winter stems; olive to golden fall leaves; one frame with fresh green low shoots among litter in November.',
  }),
});

/** Numbers the renderer needs that no source above states. */
export const TENUIFOLIUM_RENDER_ASSUMPTIONS = Object.freeze([
  'OWNER DECISION, no source: stems per clump by age (3, 12, 25, 40, 60 at ages 0, 1, 2, 3, 5); seed varies the count by about 12 percent either way',
  'OWNER DECISION, no source (revision 10 Dec 2026, from one photograph): clusters (one cluster = one head) per plant about 25 at age 1, 55 at age 2, 80 at age 3 and 110 at age 5 (range 90 to 140; seed varies the count), so a stem carries 0 to 3; they sit on the top 55 percent of the height (stem tips and side branches); age 0 does not bloom',
  'OWNER DECISION, no source (same photograph, counted by eye, no scale): clump about as wide as tall at head height, base about 0.6 of that; stems flare outward into a vase, 15 to 20 degrees at the tips, each in its own direction; dense fine needle leaves from near the ground up',
  'OWNER DECISION: heights about 12 in (age 0), 2 ft (age 1), about 2.5 ft from age 2 (garden range 2-3 ft; each stem 2.0-2.5 ft, so the tallest point with its cluster is about 2.5 ft)',
  'OWNER DECISION: peak bloom on day 200 with at least 9 in 10 clusters open; first clusters open about day 166; thin tail to about day 263',
  'OWNER DECISION: cluster width about 12 percent of the plant height (3 to 4 in, 0.076-0.092 m), replacing the 1-2 in assumption; 60-110 tiny balls per cluster is an ASSUMPTION; only the ball width (3-8 mm, NYBG) is read',
  'RENDER CHOICE: about eight balls per cluster are small real shapes (three crossed painted cards each) at the finest band, a few at the middle band and none at the coarsest; the rest are painted on the cluster cards',
  'open flowers per ball (2 to 4) and the time each cluster stays open (36-44 days; 76-86 days for about 18 percent, to carry the tail to week 38; about 5 percent open late) are assumptions; research says a plant blooms 1-1.5 months',
  'durations of bud, opening, fading, after-flowers and seed stages are assumptions (no source); stage colours are eyeballed from thumbnails',
  'clump base against top width: stems lean 4-13 degrees outward at the base section (about 15-20 degrees by the tip), each in its own direction, and base footprints widen with age (the 1.0 and 0.6 width ratios are owner decisions from the photograph)',
  'spread at ages 0-3 (4 in, 10 in, 1 ft 6 in, 2 ft) is an assumption; age 5 is 2.5 ft (research, spread overlap 2-3 ft)',
  'leaves up 85 percent of the stem, 24 node pairs plus short leafy side branches (short axillary branches are read, NYBG; the counts are assumptions); blade size 0.8-2 in by 0.08-0.25 in is read (NYBG, Missouri DC)',
  'RENDER CHOICE (age 0 look, 24 Dec 2026): the first-year plug is drawn as a denser tuft so it reads in the planner: 10 basal leaf fans a stem held a little upward, leaf fans on the stems at twice the adult scale, lighter and thicker stems, a fresher green than the adult leaf (the sourced seedling gray-green #8e9f84 at the start of the season); each needle stays within 2 in by 0.25 in',
  'RENDER CHOICE (look round 24 Dec 2026): each leaf instance is a fan of five needles in one triangle (needle length and width unchanged), 24 node pairs of fans on the stem plus 18 leafy side branches of 6 fans from 17 percent of the height up, drawn as leaves only; edge stems stand up to 20 percent shorter (dome) and lean up to about 20 degrees at the tip',
  'clusters sit on the top 55 percent of the height (owner decision, one photograph); the side-branch lengths of 5 to 16 cm are assumptions',
  'leaf litter is assumed slow (leafLitterDecomposition: slow); fallen leaves stay until emergence, about day 105-135 (no source for the date)',
  'a few low green shoots persist through autumn and winter (one photograph, assumption) and grow into spring leaves; no rosette is sourced',
  'cutback in late winter, days 60-75 (default window); emergence from day 105',
  'OWNER LOOK ROUNDS (26 Dec 2026): heads drawn as gray-green buttons with pointed calyx tips; one or two flowers on about half of them (45 percent none, 30 percent one, 25 percent two, an assumption from the Illinois Wildflowers photographs); pinkish-purple spots drawn larger and stronger than life so they read; each leaf card is a sprig of narrow leaves in pairs, drawn about 1.4 times the model leaf length, so outer leaves can reach up to about 0.8 in past the reported size. Heads still read paler and looser than the photographs close up; the owner accepted this',
  'PLANNER OBSERVATION (Sproutline, 24 Dec 2026, one screenshot each, not compared with photographs): age 3 in July and age 5 in July and October read as a full clump with frothy clusters and then pale seed balls; January shows dark seed heads over brown litter; April shows litter with low new shoots; the owner said the fixed age 0 plug reads as a plant. Leaves read darker olive than in the demo; the clump base looks nearly as wide as the top',
]);

/** Species profile for one maintained plant in a central-Ohio garden. */
export const TENUIFOLIUM_PROFILE = Object.freeze({
  species: 'Pycnanthemum tenuifolium',
  cultivar: 'Species',
  commonName: 'slender mountain mint',
  locale: 'central Ohio (USDA zone 6b)',
  unit: 'metre',
  metresPerUnit: 1,
  architecture: Object.freeze({
    habit:
      'stiff upright clump of many thin, leafy, much-branched stems from a rhizomatous crown, each ending in a flat-topped compound cluster of small hairy balls',
    hasTrunk: false,
    woody: false,
    deciduous: true,
    crownOrigin: 'persistent rhizomatous crown that widens into a patch',
    // 2.5 ft: owner decision inside the sourced garden overlap of 2 to 3 ft.
    matureHeightM: 0.76,
    matureRadiusM: 0.38,
    matureCrownRadiusM: 0.19,
    modelHorizonYears: 20,
    maximumPrimaryShoots: 72,
    shootCountAnchors: Object.freeze([
      Object.freeze([0, 3]),
      Object.freeze([1, 12]),
      Object.freeze([2, 25]),
      Object.freeze([3, 40]),
      Object.freeze([5, 60]),
    ]),
    // Radius that holds about 90 percent of the stem bases.
    footprintRadiusAnchorsM: Object.freeze([
      Object.freeze([0, 0.015]),
      Object.freeze([1, 0.05]),
      Object.freeze([2, 0.09]),
      Object.freeze([3, 0.13]),
      Object.freeze([5, 0.2]),
    ]),
    crownRadiusAnchorsM: Object.freeze([
      Object.freeze([0, 0.02]),
      Object.freeze([1, 0.06]),
      Object.freeze([3, 0.14]),
      Object.freeze([5, 0.19]),
    ]),
  }),
  growth: Object.freeze({
    rate: 'moderate',
    // Share of the mature stem height reached in a season, by age.
    plantAgeScaleAnchors: Object.freeze([
      Object.freeze([0, 0.39]),
      Object.freeze([1, 0.8]),
      Object.freeze([2, 1]),
    ]),
    topGrowthAnnual: true,
    firstBloomAgeYears: 1,
  }),
  stem: Object.freeze({
    kind: 'annual herbaceous square stem, hairless, much branched in the axils',
    targetHeightM: Object.freeze([0.6, 0.73]),
    baseRadiusM: Object.freeze([0.0011, 0.0016]),
    mainAxisSections: 6,
    lateralAxisSections: 1,
    outwardLeanDegrees: Object.freeze([1, 15]),
    surface: 'green, dark reddish when young, dark brown in winter',
  }),
  leaf: Object.freeze({
    arrangement: 'opposite pairs, each pair at right angles to the one below',
    nodePairs: 24,
    shape: 'linear to needle-like, pale midrib, gray-green',
    lengthM: Object.freeze([0.02, 0.05]),
    widthM: Object.freeze([0.0035, 0.0062]),
    leafyShare: 0.85,
    axillaryNodes: 0,
    // Leafy side branches drawn as leaf sprays: from 17 percent of the height up, longer toward the middle and top.
    sideBranches: Object.freeze({ count: 18, leaves: 6, lengthM: Object.freeze([0.03, 0.11]) }),
    basalLeaves: 4,
    // A first-year seedling carries a fuller tuft of basal leaf fans close to the soil (look round 24 Dec 2026).
    seedlingBasalLeaves: 10,
    autumnColours: Object.freeze(['olive', 'golden yellow']),
    persistentThroughWinter: false,
    // ASSUMPTION: fallen leaves decompose slowly, so litter lies on the ground
    // until the plant emerges in spring.
    leafLitterDecomposition: 'slow',
  }),
  inflorescence: Object.freeze({
    kind: 'flat-topped compound cluster of small gray-green hairy balls (one cluster = one head)',
    diameterM: Object.freeze([0.076, 0.092]),
    lateralScale: Object.freeze([0.93, 1]),
    // Clusters per plant by age (owner decision); seed scales them within about 0.82 to 1.27.
    clustersPerPlantAnchors: Object.freeze([
      Object.freeze([1, 25]),
      Object.freeze([2, 55]),
      Object.freeze([3, 80]),
      Object.freeze([5, 110]),
    ]),
    clusterCountScale: Object.freeze([1, 1.15]),
    maxClustersPerStem: 3,
    ballsPerCluster: Object.freeze([60, 110]),
    ballWidthM: Object.freeze([0.003, 0.008]),
    openFlowersPerBall: Object.freeze([2, 4]),
    colour: 'gray-green hairy balls; white flowers with purple dots; no silver bracts',
    progression:
      'pale gray-green bud ball, white flowers on gray-green ball, pale to yellow-green ball, dark gray to blue-gray seed ball, then gray-brown',
  }),
  flowering: Object.freeze({
    observedDisplay: 'mid-June to about 20 September, peak mid-July',
    bloomDaysPerCluster: Object.freeze([36, 44]),
    stemsFlowerInCurrentSeason: true,
  }),
  management: Object.freeze({
    maintained: true,
    standsThroughWinter: true,
    cutbackWindow: 'late winter, before new growth',
    cutbackHeightM: 0,
  }),
});
