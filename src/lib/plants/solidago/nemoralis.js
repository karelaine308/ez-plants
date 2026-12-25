/**
 * Published evidence behind gray goldenrod, Solidago nemoralis. One scene unit
 * is one metre.
 *
 * This is the straight species as grown in a central-Ohio garden. No cultivar
 * is modelled (USDA NRCS lists none). Every number below is either traceable to
 * a source here, an owner decision (Karen, 10 Dec 2026) or listed in
 * `NEMORALIS_RENDER_ASSUMPTIONS` (library rule 3). The owner's own photographs
 * are used for shape only and are not cited as sources.
 */
export const NEMORALIS_SOURCES = Object.freeze({
  ncState: Object.freeze({
    title: 'Solidago nemoralis, NC State Extension Plant Toolbox',
    url: 'https://plants.ces.ncsu.edu/plants/all/solidago-nemoralis',
    supports:
      'Garden plant 6 in to 2 ft tall and 6 in to 2 ft wide; clump of 1 to 6 unbranched gray-green stems; slender one-sided plumes; deciduous; bloom August to November; rhizomatous and spreading.',
  }),
  nativePlantTrust: Object.freeze({
    title: 'Solidago nemoralis, Native Plant Trust Plant Finder',
    url: 'https://plantfinder.nativeplanttrust.org/plant/Solidago-nemoralis',
    supports: 'Height 1 ft to 1 ft 6 in, spread 8 to 12 in, full sun to part shade, dry to average soil, zones 3 to 9.',
  }),
  goBotany: Object.freeze({
    title: 'Solidago nemoralis, Go Botany (Native Plant Trust)',
    url: 'https://gobotany.nativeplanttrust.org/species/solidago/nemoralis/',
    supports:
      'Simple alternate leaves, blade 16 to 95 mm; one of the smaller goldenrods and flowers later than most; heads arching or nodding near the apex, mainly on the upper sides of branches, in a dense rank two rows to a branch.',
  }),
  purdue: Object.freeze({
    title: 'Solidago nemoralis, Purdue Arboretum Explorer',
    url: 'https://www.arboretum.purdue.edu/explorer/plants/22346',
    supports: 'Height 1 to 3 ft, spread 1 to 2 ft, bloom August to October, dry to medium soil, full sun to part shade.',
  }),
  georgiaNps: Object.freeze({
    title: 'Gray goldenrod, Georgia Native Plant Society',
    url: 'https://gnps.org/plant/gray-goldenrod-solidago-nemoralis/',
    supports:
      'Usual size 1 ft 6 in wide by 2 ft tall; flowers on the upper side of hairy stalks that arch out and downward into a vase-shaped cluster.',
  }),
  utGardens: Object.freeze({
    title: 'Solidago nemoralis, UT Gardens, University of Tennessee',
    url: 'https://tnyards.utk.edu/solidago-nemoralis',
    supports: 'Height 6 to 24 in; re-seeds freely and spreads by rhizomes in a tendency to form colonies; full to part sun, moderately dry to dry.',
  }),
  usdaFactSheet: Object.freeze({
    title: 'Plant fact sheet, gray goldenrod, USDA NRCS (edited 2009)',
    url: 'https://plants.sc.egov.usda.gov/DocumentLibrary/factsheet/pdf/fs_sone.pdf',
    supports:
      'Height from 6 in, seldom over 2.5 ft; stem reddish or gray-green with short white hairs; leaves up to 4 in by 3/4 in and smaller up the stem; heads about 1/4 in across; branching caudex and rhizomes; can be short-lived if the site is too rich.',
  }),
  eloiseButler: Object.freeze({
    title: 'Gray goldenrod, Friends of the Wildflower Garden, Eloise Butler Wildflower Garden',
    url: 'https://www.friendsofeloisebutler.org/pages/plants/graygoldenrod.html',
    supports:
      'Head 1/4 in across with 5 to 11 rays and 3 to 10 disc florets; short lateral branches of heads along one side of the panicle branch; disc anthers turn dark brown; pappus whitish; small leaf clusters in the axils; dead lower leaves at flowering.',
  }),
  kansasWildflowers: Object.freeze({
    title: 'Solidago nemoralis, Kansas Wildflowers and Grasses',
    url: 'https://kswildflower.org/plants/solidago-nemoralis',
    supports:
      'Second reference (a university library project, wild plants): stems 1 to 10; panicle long and narrow to pyramidal, 3 to 10 in long and 1 to 4 in wide, tip sometimes drooping; heads directed to one side on branches curving downward.',
  }),
  birdsCanada: Object.freeze({
    title: 'Solidago nemoralis, Birds Canada Bird Gardens',
    url: 'https://birdgardens.ca/plant/solidago-nemoralis/',
    supports: 'Winter foliage "dies back to ground"; full sun. Photographs show a very full panicle on dense stands (shape of the stand is not used: owner photographs set the arch).',
  }),
  biologyOfCanadianWeeds: Object.freeze({
    title: 'The Biology of Canadian Weeds. 130. Solidago nemoralis Ait. (Chmielewski and Semple 2011, Can. J. Plant Sci.)',
    url: 'https://cdnsciencepub.com/doi/pdf/10.4141/P03-200',
    supports:
      'Small clumps of 1 to 10 stems from a branched caudex; little energy to rhizomes, reproduction almost entirely by seed; perennial with vegetative parts dying down yearly; relatively short-lived, possibly even biennial; first-year bloom uncommon; typical bloom late August to late September lasting about 42 days, extending to December.',
  }),
  inatOhioBloom: Object.freeze({
    title: 'iNaturalist, Ohio, Solidago nemoralis, flowering weekly counts (55 flower-annotated observations, to 10 Dec 2026)',
    url: 'https://api.inaturalist.org/v1/observations/histogram?taxon_id=130377&place_id=31&term_id=12&term_value_id=13&date_field=observed&interval=week_of_year',
    supports:
      'Peak week 37 (10 to 16 September); first sustained week 35; flower-annotated tail to week 45 (5 to 11 November, one or two observations).',
  }),
  ownerPhotographs: Object.freeze({
    title: 'Owner photographs (Karen, 10 Dec 2026): a close-up of a flowering panicle, a thin-stemmed arching panicle in bloom, a seedling, winter seed heads. Provenance not yet known.',
    supports:
      'Shape only: a thin stem rising and bending over in a smooth hook of a quarter to a half turn with the tip nodding; a one-sided plume of crowded touching clusters riding the upper side of the arch; a few small leaves low on the stem; hairy, spoon-shaped to oblong mid-green young leaves broader toward the tip; in winter several thin dark stems leaning, each carrying a horizontal one-sided plume of gray-white fluff.',
  }),
  ownerDecisions: Object.freeze({
    title: 'Owner modelling decisions and plan approval, 10 Dec 2026 (modeling-decisions.md, silhouette-plan.md)',
    supports:
      'Stems 1, 2, 3, 4, 5 at ages 0, 1, 2, 3, 5; age 0 blooms with one small panicle; very full panicles; peak about day 255; height 1 ft 6 in to 2 ft; bloom August to about 10 November; heads per panicle 40, 110, 170, 225, 255 by age; lower end opens first; winter stems stand with fluff, cut about day 75, emergence about day 95; thinning after age 5 to 2 stems.',
  }),
});

/** Numbers the renderer needs that no source above states. */
export const NEMORALIS_RENDER_ASSUMPTIONS = Object.freeze([
  'height by age at the peak (8, 14, 17, 19, 20.5 and 21 in, i.e. 0.20, 0.36, 0.43, 0.48, 0.52 and 0.53 m at ages 0 to 5) and clump spread at head height (4, 8, 11, 13, 15 and 17 in) are assumptions approved by the owner; the mature 1 ft 6 in to 2 ft is the overlap of the garden sources, the wild 3 ft maximum is never drawn',
  'stems per clump are 1, 2, 3, 4, 4, 5 at ages 0 to 5 (the owner table: ages 0 to 3 and 5; age 4 holds); after age 5 the clump thins as old caudex crowns die: 5, 4, 4, 4, 3, 3, 2, 2, 2, 2 at ages 6 to 15 and 2 from then on (never below 2). No source gives numbers (the paper says short-lived, possibly biennial; USDA says short-lived on a rich site). Which stems stay: the stem that dies first is always the innermost still living, so the survivors are the outer stems and the middle of the clump opens; panicle count per stem and height stay as at age 5',
  'heads per stem are 40, 112, 168, 224, 240 and 256 at ages 0 to 5 (the owner approved 40, 110, 170, 225 and 255): 8 heads to a cluster, 5, 14, 21, 28, 30 and 32 clusters, on 5, 9, 12, 14, 14 and 16 side branches; a seed varies the heads in a cluster by 0.8 to 1.17 and each stem by 0.85 to 1.15; no source counts heads on a panicle (the 300 on Wikipedia is not reputable)',
  'one drawn cluster is a card of about 8 heads (30 mm by 18 mm, two rows of four, each head 1/4 in, 6.4 mm, across as the sources give); the heads are a painted texture, not geometry, so a 1,280-head clump costs about 160 instances (rule 9, fuzz is a texture)',
  'the stem rises almost straight, leaning 3 to 14 degrees outward in its own direction, then hooks over in the panicle zone through 80 to 125 degrees of turn (the owner photographs show a quarter to a half turn) with the tip nodding; side branches leave the upper (outer) side of the arch at 45 to 70 degrees, so the plume is one-sided; branch angle and the arch are read by eye from the owner photographs, not measured',
  'the panicle is 3 in long at age 0 growing to 9.5 in at age 5 along the arch (Kansas: 3 to 10 in); its vertical extent is a third of the plant height because the hook lies over, which is less than the 0.5 head zone of the first plan (the arch comes from the owner photographs)',
  'heads open from the lower end of the panicle first and the tip last, over about 12 days along the axis plus up to 6 days between stems (the owner proposal; no source states the order); each cluster is a bud for 22 days before it opens, open for about 22 days (36 days at age 0, 29 at age 1), fading 7 days (yellow to brown), then fluff turning from brown to gray-white over 10 days; stage lengths are assumptions',
  'the mean open day is 243 (so the open share peaks on day 255) plus 8 days at age 0, 3 days at age 1 and 1 day at age 2; first flowers about 18 August; about 3 percent of clusters on a stem of 28 or more open late (days 268 to 290) so a few late panicles reach about 10 November (iNaturalist week 45); the owner plant bloomed to late November, which is not the model rule',
  'seed fluff stays on the standing stems into winter (owner photograph) and thins: the share of fluffy clusters still standing falls from all of them on day 320 to about 60 percent on day 20 and about 30 percent on day 70 (assumed; Missouri DC hints fluff leaves in autumn)',
  'winter: the tops die back; stems stand thin and dark brown with the gray-white plumes and 4 to 8 small dry leaves each; no green rosette is drawn in winter (rosette in winter is unknown; sources say deciduous and "dies back to ground") and brown dried basal and fallen stem leaves lie flat as slow litter around the crown (leafLitterDecomposition: slow, assumed: no decay source); nothing is tidied',
  'the owner cuts the stems back in late winter: standing stems go in a seeded order between day 68 and day 78 (assumed, no source gives a date) leaving 5 cm stubs, and the leaves still hanging on them join the litter; the stubs and litter are covered and gone over day 95 to day 125 as the new rosette and stems come up from the crown (assumed emergence day 95, no source)',
  'stem elongation runs from day 150 to day 235 (assumed); basal leaves persist at flowering (Missouri Plants, an individual site) and brown and lie flat from day 280 to day 335',
  'stem leaves are simple, alternate, sessile lance blades 7.5 cm (3 in) by 1.2 cm low on the stem and 2.8 cm by 0.5 cm near the base of the panicle (USDA, Minnesota Wildflowers); 14, 18, 22, 24, 25 and 26 per stem at ages 0 to 5, on the lower 0.62 of the stem, held out at about 45 degrees low and nearer upright above, with 4 to 8 small axillary clusters of 1.5 cm leaves; counts, posture and the lower leaves browning and dropping from day 235 are assumptions',
  'the basal tuft has 16, 24, 28, 32, 34 and 36 leaves at ages 0 to 5 (assumed; the age-0 plug is a dense tuft of 16 broad light-green blades 3 to 5 cm long, as the research gives no plug size and the planner needs a plug that shows against a dark lawn); basal blades are spoon-shaped to oblong, widest toward the tip (owner seedling photograph), up to 10 cm long (USDA, Minnesota Wildflowers: up to 4 in)',
  'a winter tuft of 8 small leaves is drawn at age 0 before emergence so the plug is never leafless and never bare: assumed, the plug is bought or winter sown and has no source',
  'colours are estimates from photographs described in the research report, not measurements: stem gray-green #8b9873 above and reddish #8a6a55 below, basal leaf #6f8c52, stem leaf #85966b, bud #cfc64a, rays #e6c21e, fading brown #8c7458, fluff #d6d1c4; the base colours are lightened a little where the leaf plate shades them',
]);

/** Species profile for one maintained plant in a central-Ohio garden. */
export const NEMORALIS_PROFILE = Object.freeze({
  species: 'Solidago nemoralis',
  cultivar: 'Species',
  commonName: 'Gray goldenrod',
  locale: 'central Ohio (USDA zone 6b)',
  unit: 'metre',
  metresPerUnit: 1,
  architecture: Object.freeze({
    habit:
      'slowly widening, tidy clump of thin unbranched stems from a branched caudex, each hooking over at the top into a one-sided plume of crowded yellow clusters',
    hasTrunk: false,
    woody: false,
    deciduous: true,
    crownOrigin: 'persistent branched caudex with a small basal tuft',
    // 1 ft 6 in to 2 ft (garden sources overlap, research section 3); proposed
    // 21 in, approved by the owner.
    matureHeightM: 0.53,
    // 1 to 2 ft across (Native Plant Trust, Purdue); 17 in at head height.
    matureRadiusM: 0.215,
    matureCrownRadiusM: 0.045,
    modelHorizonYears: 20,
    maximumPrimaryShoots: 5,
    matureAge: 5,
    // [age, stems]: a step table. Ages 0 to 3 and 5 are the owner table, age 4
    // holds, and the thinning after age 5 is an assumption (see assumptions).
    stemCountSteps: Object.freeze([
      Object.freeze([0, 1]),
      Object.freeze([1, 2]),
      Object.freeze([2, 3]),
      Object.freeze([3, 4]),
      Object.freeze([4, 4]),
      Object.freeze([5, 5]),
      Object.freeze([6, 5]),
      Object.freeze([7, 4]),
      Object.freeze([8, 4]),
      Object.freeze([9, 4]),
      Object.freeze([10, 3]),
      Object.freeze([11, 3]),
      Object.freeze([12, 2]),
      Object.freeze([15, 2]),
    ]),
    // The age a stem is first alive, by the order stems are made.
    stemBirthAges: Object.freeze([0, 1, 2, 3, 5]),
    // How far out each stem stands from the crown centre (0 centre, 1 edge); the
    // innermost living stem is the first to die after age 5.
    stemRadialFractions: Object.freeze([0.2, 0.9, 0.75, 1, 0.55]),
    // Lean at the base in degrees, centre to edge.
    leanBaseDegrees: Object.freeze([1, 4]),
    // Turn of the hook through the panicle zone, degrees.
    hookTurnDegrees: Object.freeze([75, 115]),
    // The hook is gentler on a short young stem: its turn is this share of the full one on the
    // shortest stem (age 0) and grows with the stem's height to the full turn at the mature height.
    hookTurnYoungShare: 0.3,
    // Branching panicles (owner photograph 4): from this age, two of the five stalks split
    // near the top of the arch (at this fraction of it) into a small spray of 2 to 4 limbs.
    // The two are chosen by a seeded draw; every other stalk stays a single hooked plume.
    sprayFromAge: 5,
    sprayStems: 2,
    sprayLimbs: Object.freeze([2, 4]),
    spraySplitU: 0.5,
    // Share of the mature height reached, by age.
    heightScaleAnchors: Object.freeze([
      Object.freeze([0, 0.38]),
      Object.freeze([1, 0.68]),
      Object.freeze([2, 0.81]),
      Object.freeze([3, 0.91]),
      Object.freeze([4, 0.96]),
      Object.freeze([5, 1]),
    ]),
    // Panicle length along the arch, metres (3, 5, 7, 8.5 and 9.5 in).
    panicleLengthAnchorsM: Object.freeze([
      Object.freeze([0, 0.076]),
      Object.freeze([1, 0.127]),
      Object.freeze([2, 0.178]),
      Object.freeze([3, 0.216]),
      Object.freeze([5, 0.241]),
    ]),
    // Side branches and clusters per stem by age, 8 heads to a cluster.
    branchAnchors: Object.freeze([
      Object.freeze([0, 5]),
      Object.freeze([1, 9]),
      Object.freeze([2, 12]),
      Object.freeze([3, 14]),
      Object.freeze([4, 14]),
      Object.freeze([5, 16]),
    ]),
    clusterAnchors: Object.freeze([
      Object.freeze([0, 5]),
      Object.freeze([1, 14]),
      Object.freeze([2, 21]),
      Object.freeze([3, 28]),
      Object.freeze([4, 30]),
      Object.freeze([5, 32]),
    ]),
    basalLeafCountAnchors: Object.freeze([
      Object.freeze([0, 16]),
      Object.freeze([1, 24]),
      Object.freeze([2, 28]),
      Object.freeze([3, 32]),
      Object.freeze([4, 34]),
      Object.freeze([5, 36]),
    ]),
    crownRadiusAnchorsM: Object.freeze([
      Object.freeze([0, 0.012]),
      Object.freeze([1, 0.022]),
      Object.freeze([2, 0.03]),
      Object.freeze([3, 0.038]),
      Object.freeze([5, 0.045]),
    ]),
    spreadByAgeM: Object.freeze([
      Object.freeze([0, 0.1]),
      Object.freeze([1, 0.2]),
      Object.freeze([2, 0.28]),
      Object.freeze([3, 0.33]),
      Object.freeze([5, 0.43]),
    ]),
    heightByAgeM: Object.freeze([
      Object.freeze([0, 0.2]),
      Object.freeze([1, 0.36]),
      Object.freeze([2, 0.43]),
      Object.freeze([3, 0.48]),
      Object.freeze([5, 0.53]),
    ]),
  }),
  growth: Object.freeze({
    rate: 'slow clump; short-lived, thinning after about age 5',
    topGrowthAnnual: true,
    firstYearFlowers: true,
  }),
  stem: Object.freeze({
    kind: 'annual herbaceous flowering stem, thin, unbranched, hairy, gray-green to reddish',
    stemMaxHeightM: 0.535,
    heightShare: Object.freeze([0.86, 1]),
    baseRadiusM: Object.freeze([0.0016, 0.0021]),
    tipRadiusM: 0.0008,
    branchRadiusM: 0.0007,
    lowerSections: 6,
    arcSections: 8,
    branchesMax: 16,
    clustersMax: 32,
    // Lower stem leaves, the share of the stem's length that is leafy.
    leafReach: 0.62,
    bareShare: 0.2,
  }),
  leaf: Object.freeze({
    arrangement: 'simple, alternate, sessile on the stem, spoon-shaped and winged at the base',
    shape: 'lanceolate to oblanceolate, hairy, gray-green, no leaflets',
    stemLeavesAnchors: Object.freeze([
      Object.freeze([0, 14]),
      Object.freeze([1, 18]),
      Object.freeze([2, 22]),
      Object.freeze([3, 24]),
      Object.freeze([4, 25]),
      Object.freeze([5, 26]),
    ]),
    axillaryLeaves: 6,
    lowerLengthM: 0.075,
    upperLengthM: 0.028,
    axillaryLengthM: 0.015,
    stemWidthToLength: 0.16,
    basalLengthM: 0.1,
    basalWidthToLength: 0.26,
    ageScaleAnchors: Object.freeze([
      Object.freeze([0, 0.5]),
      Object.freeze([1, 0.75]),
      Object.freeze([2, 0.9]),
      Object.freeze([3, 1]),
      Object.freeze([5, 1]),
    ]),
    basalAgeScaleAnchors: Object.freeze([
      Object.freeze([0, 0.65]),
      Object.freeze([1, 0.8]),
      Object.freeze([2, 0.9]),
      Object.freeze([3, 1]),
      Object.freeze([5, 1]),
    ]),
    winterTuftLeaves: 8,
    retainedShare: 0.22,
    litterScale: 0.95,
    colour: 'gray-green; basal mid green; brown when dead',
    persistentThroughWinter: false,
    // ASSUMPTION: fallen leaves decompose slowly, so litter lies on the ground
    // until new growth covers it. 'fast' drops the litter in autumn.
    leafLitterDecomposition: 'slow',
  }),
  head: Object.freeze({
    kind: 'small yellow head, about 1/4 in across, 4 to 11 rays around 3 to 10 discs, in crowded one-sided clusters',
    diameterM: Object.freeze([0.0051, 0.0076]),
    headsPerCluster: 8,
    clusterLengthM: 0.0258,
    clusterWidthM: 0.0155,
    rays: Object.freeze([4, 11]),
    discs: Object.freeze([3, 10]),
    rayColour: 'rich yellow',
    progression:
      'yellow-green bud, open yellow head with a deeper disc, fading to brown with dark anthers, brown bracts, gray-white fluff that stands into winter',
  }),
  flowering: Object.freeze({
    observedDisplay:
      'late August to October, peak the week of 10 to 16 September (day about 255, Ohio iNaturalist week 37), a few late panicles to about 10 November (week 45)',
    stemsFlowerInCurrentSeason: true,
    flowersFirstYear: true,
    flowersAtAgeZero: true,
  }),
  management: Object.freeze({
    maintained: true,
    standsThroughWinter: true,
    // The owner cuts the stems in late winter and does not tidy the litter.
    cutbackWindow: 'late winter (modelled about day 68 to 78); leaf litter is left',
  }),
});
