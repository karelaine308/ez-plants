/**
 * Published evidence behind creeping (moss) phlox, Phlox subulata. One scene
 * unit is one metre.
 *
 * The straight species as grown in a central-Ohio garden, medium lavender with
 * a dark eye. Every number below is traceable to a source here, an owner
 * decision (27 Dec 2026) or listed in `SUBULATA_RENDER_ASSUMPTIONS` (library
 * rule 3). Flower and leaf colours sit in `colours`, so a cultivar can be added
 * as another profile without touching the shared files. Sources without a
 * `url` are named in the research report without an address.
 */
export const SUBULATA_SOURCES = Object.freeze({
  ncState: Object.freeze({
    title: 'Phlox subulata, NC State Extension Plant Toolbox',
    url: 'https://plants.ces.ncsu.edu/plants/phlox-subulata/',
    supports: 'Mat-forming, stems root at the nodes; needle leaves 1/4 to 3/4 in long, 1 to 2 mm wide; flowers to 3/4 in in clusters of 2 to 8.',
  }),
  missouriBotanicalGarden: Object.freeze({
    title: 'Phlox subulata, Missouri Botanical Garden Plant Finder',
    url: 'https://plantfinder.mobot.org/PlantFinderDetails.aspx?taxonid=285439',
    supports: 'Height 3 to 6 in, spread 1 to 2 ft; five-lobed flowers to 3/4 in; March to May.',
  }),
  clemson: Object.freeze({
    title: 'Phlox, Clemson HGIC factsheet',
    url: 'https://hgic.clemson.edu/factsheet/phlox/',
    supports: 'Height 3 to 6 in; rooted edge stems; many forms have a contrasting eye; flowers so thick that no leaves can be seen; evergreen.',
  }),
  goBotany: Object.freeze({
    title: 'Phlox subulata, Go Botany, Native Plant Trust',
    url: 'https://gobotany.nativeplanttrust.org/species/phlox/subulata/',
    supports: 'Trailing stems with tips turned up; flowers 12 to 20 mm, lobes notched; old leaves wither and persist or drop.',
  }),
  cornell: Object.freeze({
    title: 'Creeping phlox, Cornell Fruition blog (14 Jul 2025)',
    url: 'https://blogs.cornell.edu/fruition/2025/07/14/',
    supports: 'Stems fan from one point into a carpet, woody with age; the middle thins as the edges grow on.',
  }),
  inaturalist: Object.freeze({
    title: 'iNaturalist flowering records, Ohio (taxon 68884, read 27 Dec 2026)',
    url: 'https://www.inaturalist.org/observations/129364810',
    supports: 'Flowering weeks 12 to 22, peak weeks 15 to 17 (349 records); photographs give the leaf, flower, bud and winter colours.',
  }),
  ownerDecisions: Object.freeze({
    title: 'Owner decisions, 27 Dec 2026',
    supports:
      'Round mat; sizes by age as listed; medium lavender with a dark eye; no flowers on the plug; no fall or winter flowers; a few fallen leaves caught on mats 8 years and older; never shear or tidy.',
  }),
});

/** Numbers the model needs that no source above states. */
export const SUBULATA_RENDER_ASSUMPTIONS = Object.freeze([
  'width and height by age (3 x 2, 8 x 3, 12 x 4, 16 x 4, 20 x 4.5, 24 x 4.5 in at ages 0, 1, 2, 3, 5, 8, held after 8) are owner-approved placeholders; no source gives size by age',
  'leafy shoot tufts by age (18, 105, 235, 390, 660, 810), main stems (5, 10, 16, 22, 30, 36), flower clusters (0, 60, 170, 320, 540, 640) and 4 to 7 flowers a cluster are assumed (2 to 8 is NC State); no source counts stems, shoots or flowers',
  'an upper shoot is 24 drawn needle leaves about 14 mm long and 2.5 mm wide at the base, tapering to a point (about the sourced 1 to 2 mm); about a quarter of shoots, the understory, are flat painted sprigs',
  'flower width 17 to 19 mm (0.67 to 0.75 in), inside the sourced 12 to 20 mm',
  'dates other than the iNaturalist weeks (buds from about 10 March, days per stage, 10-day fade) are assumed; about 4 percent of flowers are late and about 8 percent stay open into late May so the season ends with the iNaturalist tail',
  'mild thinning in the middle at age 5 and three thin patches at age 8 are assumed (Cornell and NC State say the middle thins; no source gives when or how much)',
  'straw old leaves, winter olive colour, bare tan stems and the few fallen leaves on old mats are assumed amounts; the fallen leaves are an owner choice',
  'a few buds stay among the open flowers at peak (about 4 in 100) and about half the clusters show a reddish stalk; amounts assumed',
  'leafLitterDecomposition: slow (rate unknown, treated as slow); nothing is tidied, spring growth hides old leaves',
  'root-down of edge stems from age 3 is not drawn (it is under the leaves)',
  'colours are the research hexes, estimated by eye from photographs; new-growth green is assumed',
]);

const anchors = (list) => Object.freeze(list.map((pair) => Object.freeze(pair)));
const IN = 0.0254;

/** Species profile for one maintained plant in a central-Ohio garden. */
export const SUBULATA_PROFILE = Object.freeze({
  species: 'Phlox subulata',
  cultivar: 'Species',
  commonName: 'Creeping phlox',
  locale: 'central Ohio (USDA zone 6b)',
  unit: 'metre',
  metresPerUnit: 1,
  architecture: Object.freeze({
    habit: 'low evergreen mat of needle-leaved trailing stems, sheeted with lavender flowers in April',
    hasTrunk: false,
    woody: false,
    deciduous: false,
    crownOrigin: 'central crown, stems rooting along the edge',
    matureHeightM: 4.5 * IN,
    matureRadiusM: 10 * IN,
    modelHorizonYears: 20,
    holdAgeYears: 8,
    matWidthAnchorsM: anchors([[0, 3 * IN], [1, 8 * IN], [2, 12 * IN], [3, 16 * IN], [5, 20 * IN], [8, 24 * IN]]),
    heightAnchorsM: anchors([[0, 2 * IN], [1, 3 * IN], [2, 4 * IN], [3, 4 * IN], [5, 4.5 * IN], [8, 4.5 * IN]]),
    shootCountAnchors: anchors([[0, 18], [1, 105], [2, 235], [3, 390], [5, 660], [8, 810]]),
    stemCountAnchors: anchors([[0, 5], [1, 10], [2, 16], [3, 22], [5, 30], [8, 36]]),
    clusterCountAnchors: anchors([[0, 0], [1, 60], [2, 170], [3, 320], [5, 540], [8, 640]]),
    flowersPerCluster: Object.freeze([4, 7]),
    edgeLumpiness: anchors([[0, 0.02], [3, 0.04], [5, 0.07], [8, 0.13]]),
    centreThinning: anchors([[0, 0], [3, 0], [5, 0.3], [8, 0.55]]),
    patchesFromAge: 8,
    patchCount: 3,
    fallenLeavesFromAge: 8,
    fallenLeafCount: 8,
  }),
  growth: Object.freeze({
    rate: 'medium',
    topGrowthAnnual: false,
    firstYearFlowers: false,
  }),
  leaf: Object.freeze({
    arrangement: 'opposite, needle-like, in tufts along trailing stems',
    bladeLengthM: 14 * 0.001,
    shootLengthM: 0.037,
    persistentThroughWinter: true,
    leafLitterDecomposition: 'slow',
    winterStrawShare: 0.11,
    summerStrawShare: 0.035,
    plugStrawShare: 0.1,
  }),
  head: Object.freeze({
    kind: 'flat five-lobed flower with a notched lobe and a dark eye, in loose clusters',
    diameterM: Object.freeze([0.017, 0.019]),
    lobes: 5,
  }),
  flowering: Object.freeze({
    observedDisplay: 'late March to late May in Ohio iNaturalist records, peak late April',
    peakDay: 112,
    flowersAtAgeZero: false,
    fallRebloom: false,
  }),
  management: Object.freeze({ maintained: true, standsThroughWinter: true, cutbackWindow: 'none' }),
  /** Lit colours estimated by eye from photographs (research report). */
  colours: Object.freeze({
    petal: '#b596dc',
    petalShade: '#a887d4',
    eye: '#5b2a80',
    anther: '#f2b42c',
    bud: '#8a62a0',
    calyx: '#6f6070',
    leafSummer: '#5f8a40',
    leafWinter: '#737a3c',
    leafNew: '#80ab4a',
    straw: '#b3a082',
    stem: '#a89070',
    fallenLeaf: '#9a7444',
  }),
  /** Calendar days for a typical central-Ohio season. */
  calendar: Object.freeze({
    budStart: 69,
    budEnd: 84,
    earlyOpen: Object.freeze([84, 94]),
    bulkOpen: Object.freeze([95, 108]),
    lateOpen: Object.freeze([122, 132]),
    longClose: Object.freeze([141, 147]),
    floweringPeak: 112,
    newGrowthStart: 100,
    newGrowthEnd: 170,
    winterStart: 305,
    winterFull: 345,
    winterEnd: 75,
    springGreen: 112,
    strawGoneStart: 92,
    strawGoneEnd: 128,
    fallenStart: 295,
    fallenFull: 325,
    fallenGoneStart: 80,
    fallenGoneEnd: 115,
  }),
});
