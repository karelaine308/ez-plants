/**
 * Published evidence behind field pussytoes, Antennaria neglecta. One scene
 * unit is one metre.
 *
 * A female plant of the straight species as grown in a central-Ohio garden.
 * Every number below is traceable to a source here, an owner decision (25 Dec
 * 2026) or listed in `NEGLECTA_RENDER_ASSUMPTIONS` (library rule 3). Sources
 * are the ones named in the research report for this plant; an entry with no
 * `url` is named there without an address, and none has been added from memory.
 */
export const NEGLECTA_SOURCES = Object.freeze({
  minnesotaWildflowers: Object.freeze({
    title: 'Field pussytoes, Minnesota Wildflowers (with photographs of leaves, female and male heads and seed)',
    url: 'https://www.minnesotawildflowers.info/flower/field-pussytoes',
    supports:
      'Spoon-shaped untoothed one-veined basal leaves 0.5 to 2.5 in long and up to 0.75 in wide, silvery white beneath; narrow stalk leaves with a papery tip up the whole stalk; 2 to 8 heads at the tip of a white-woolly unbranched stalk; female head about 3/8 in with thread-like styles; seed with white hairs; dioecious; old leaves persist to the next season.',
  }),
  missouriBotanicalGarden: Object.freeze({
    title: 'Antennaria neglecta, Missouri Botanical Garden Plant Finder',
    url: 'https://plantfinder.mobot.org/PlantFinderDetails.aspx?taxonid=302490',
    supports: 'Height 6 to 12 in, spread about 6 in; leaves up to 2 by 0.5 in; heads about 1/4 in wide, fluffy in seed; bloom April to June; spreads by stolons; dry soil.',
  }),
  ncState: Object.freeze({
    title: 'Antennaria neglecta, NC State Extension Plant Toolbox',
    supports: 'Width 6 to 12 in; height 8 to 12 in; slow spreader; blooms April to June.',
  }),
  ndsu: Object.freeze({
    title: 'Antennaria neglecta, North Dakota State University (plant description PDF)',
    supports: 'Female flowering stalks lengthen to 7.9 to 11.8 in at fruit; some leaves stay alive through winter; resumes growth very early.',
  }),
  illinoisWildflowers: Object.freeze({
    title: 'Field pussytoes, Illinois Wildflowers',
    supports: 'Low rosettes and stolons forming mats; flowering lasts about 3 weeks; heads soon replaced by seed.',
  }),
  inaturalist: Object.freeze({
    title: 'iNaturalist flowering records, Ohio, Indiana and Pennsylvania (taxon 127005, fetched 25 Dec 2026)',
    url: 'https://www.inaturalist.org/observations/352132996',
    supports: 'First records week 14, peak weeks 15 to 17, last records late May; whole-clump photographs with 8 to 40 or more flowering stalks on patches of unknown age.',
  }),
  summerMat: Object.freeze({
    title: 'iNaturalist observation 307195047, summer mat (20 Jul 2025)',
    url: 'https://www.inaturalist.org/observations/307195047',
    supports: 'A dense bright silver mat in July with no flower stalks.',
  }),
  ownerDecisions: Object.freeze({
    title: 'Owner decisions, 25 Dec 2026',
    supports: 'Model a female plant; age 0 has no flowers, stalks or seed heads; about 1 ft across at age 5; bloom April to May; seed stalks gone by mid-July; peak means at least 9 in 10 heads open; the silhouette plan approved as written.',
  }),
});

/** Numbers the renderer needs that no source above states. */
export const NEGLECTA_RENDER_ASSUMPTIONS = Object.freeze([
  'rosettes by age (2, 6, 14, 25, 45 at ages 0, 1, 2, 3 and 5; 70 at age 8, then held), about 9 leaves each, are assumed (owner-approved plan); no source counts them',
  'flowering stalks by age (0, 2, 5, 10, 18; 30 at age 8) and heads per stalk (4, 4, 5, 5 on average, 2 to 8 by stalk) are assumed (owner-approved plan)',
  'mat width by age (3, 5, 7, 9, 12 in; 18 in at age 8) is assumed apart from the owner decision of about 1 ft at age 5',
  'height in bloom (5, 6, 7, 7 in at ages 1, 2, 3 and 5) and in seed (7, 9, 10, 10 in) is assumed within the source ranges; the plug is a 1 in mat',
  'age 1 flowers; no source covers a first year',
  'dates other than the iNaturalist bloom weeks (emergence, stalk rise, head stages, stalk fall by mid-July, runner growth, winter colour) are assumed; about 5 percent of heads are late and open in early May, and about 12 percent stay open to May 25 to 28 so the season ends with the iNaturalist tail (week 21)',
  'stalk and head-stub thickness (about a quarter to a third of a head width under the head) is an owner and photo judgement, not a sourced figure',
  'open heads about 1/4 in wide (owner and photo judgement) by 3/8 in long (Minnesota Wildflowers); the cluster sits tighter in bloom than in seed',
  'stalks lean 5 degrees at the centre and 20 degrees at the edge, each in its own direction',
  'runners are 1 to 3 in long; new baby rosettes at the mat edge in summer are a small assumed share',
  'leafLitterDecomposition: slow (rate unknown, treated as slow)',
  'colours are the research hexes, estimated by eye from photographs',
]);

const anchors = (list) => Object.freeze(list.map((pair) => Object.freeze(pair)));
const IN = 0.0254;

/** Species profile for one maintained female plant in a central-Ohio garden. */
export const NEGLECTA_PROFILE = Object.freeze({
  species: 'Antennaria neglecta',
  cultivar: 'Species',
  commonName: 'Field pussytoes',
  locale: 'central Ohio (USDA zone 6a/6b)',
  unit: 'metre',
  metresPerUnit: 1,
  sex: 'female',
  architecture: Object.freeze({
    habit: 'low silver semi-evergreen mat of many small rosettes joined by stolons; thin woolly stalks with a tight cluster of white heads in April',
    hasTrunk: false,
    woody: false,
    deciduous: false,
    crownOrigin: 'above-ground stolons',
    matureHeightM: 7 * IN,
    matureRadiusM: 6 * IN,
    modelHorizonYears: 20,
    holdAgeYears: 8,
    rosetteCountAnchors: anchors([[0, 2], [1, 6], [2, 14], [3, 25], [5, 45], [8, 70]]),
    leavesPerRosette: 9,
    stalkCountAnchors: anchors([[0, 0], [1, 2], [2, 5], [3, 10], [5, 18], [8, 30]]),
    headsPerStalkAnchors: anchors([[0, 0], [1, 4], [2, 4], [3, 5], [5, 5]]),
    matWidthAnchorsM: anchors([[0, 3 * IN], [1, 5 * IN], [2, 7 * IN], [3, 9 * IN], [5, 12 * IN], [8, 18 * IN]]),
    bloomHeightAnchorsM: anchors([[0, 1 * IN], [1, 5 * IN], [2, 6 * IN], [3, 7 * IN], [5, 7 * IN]]),
    seedHeightAnchorsM: anchors([[0, 1 * IN], [1, 7 * IN], [2, 9 * IN], [3, 10 * IN], [5, 10 * IN]]),
    leanDegreesCentre: 5,
    leanDegreesEdge: 20,
  }),
  growth: Object.freeze({
    rate: 'slow spreader by stolons',
    topGrowthAnnual: false,
    firstYearFlowers: false,
  }),
  stem: Object.freeze({
    kind: 'annual white-woolly flowering stalk, green to reddish, unbranched below the head cluster',
    heightShare: Object.freeze([0.66, 1]),
    // Owner and photo judgement, not a sourced figure: the white wool makes real
    // stalks look sturdy, roughly a quarter to a third of a head's width.
    baseRadiusM: Object.freeze([0.0015, 0.00195]),
    pedicelRadiusM: 0.00105,
    sections: 7,
    stemLeaves: 6,
  }),
  leaf: Object.freeze({
    arrangement: 'basal rosettes; narrow alternate leaves up the flowering stalk',
    shape: 'spoon-shaped, untoothed, one main vein; gray-green woolly above, silvery white beneath',
    bladeLengthAnchorsM: anchors([[0, 0.95 * IN], [1, 1.15 * IN], [3, 1.25 * IN]]),
    cardWidthToLength: 0.5,
    plugCardWidthToLength: 0.6,
    stemLeafLengthM: Object.freeze([0.55 * IN, 0.95 * IN]),
    stolonLengthM: Object.freeze([1 * IN, 3 * IN]),
    persistentThroughWinter: true,
    deadShare: 0.22,
    // ASSUMPTION: unknown breakdown rate counts as slow, so old leaves lie
    // until new growth replaces them in spring.
    leafLitterDecomposition: 'slow',
  }),
  head: Object.freeze({
    kind: 'female head: a small cylinder of white-tipped bracts with a white silky brush, no rays',
    // Oval, about 1/4 in wide by 3/8 in long (length: Minnesota Wildflowers;
    // width: owner and photo judgement).
    diameterM: Object.freeze([0.22 * IN, 0.28 * IN]),
    lengthM: 0.375 * IN,
    puffDiameterM: Object.freeze([0.5 * IN, 0.7 * IN]),
    progression: 'white-green bud, opening, open, fading, white seed puff, bare tan cup',
  }),
  flowering: Object.freeze({
    observedDisplay: 'April to May (owner); iNaturalist flowering records weeks 14 to 21, peak weeks 15 to 17; about 3 weeks of bloom (Illinois Wildflowers)',
    openDurationDays: Object.freeze([17, 24]),
    stemsFlowerInCurrentSeason: true,
    flowersFirstYear: false,
    flowersAtAgeZero: false,
  }),
  management: Object.freeze({
    maintained: true,
    standsThroughWinter: false,
    cutbackWindow: 'none; spent stalks lean over and are gone by mid-July',
  }),
});
