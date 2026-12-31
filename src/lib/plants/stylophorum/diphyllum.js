/**
 * Published evidence behind celandine poppy (wood poppy), Stylophorum
 * diphyllum. One scene unit is one metre. Every number below is traceable to a
 * source here, to an owner decision (Dec 2026) or listed in
 * `DIPHYLLUM_RENDER_ASSUMPTIONS` (library rule 3). Entries without a `url`
 * are named in the research report without an address; none is added from
 * memory.
 */
const source = (title, supports, url) => Object.freeze(url ? { title, url, supports } : { title, supports });

export const DIPHYLLUM_SOURCES = Object.freeze({
  uwExtension: source(
    'Celandine poppy, University of Wisconsin Extension',
    '1 to 1.5 ft; blade to 6 in long and 2.5 in wide with 2 to 3 pairs of deep lobes, dark bluish green above; flowers 1 to 2 in; bristly nodding pods about 1 in that split; dormant in very dry soil, otherwise leaves stay until frost.',
    'https://hort.extension.wisc.edu/articles/celandine-poppy-stylophorum-diphyllum/',
  ),
  cosewic: source(
    'COSEWIC assessment and status report, wood poppy, Canada',
    'One crown on a short rhizome that does not spread vegetatively; 1 to 4 flowers a stem; 2 or 3 stem leaves; about 39 seeds a pod; pods split in summer; most seed germinates the next spring.',
    'https://www.canada.ca/en/environment-climate-change/services/species-risk-public-registry/cosewic-assessments-status-reports/wood-poppy/chapter-6.html',
  ),
  illinoisWildflowers: source(
    'Celandine poppy, Illinois Wildflowers',
    'A single flower or a small umbel of 2 to 4; bloom lasts about 2 to 3 weeks.',
    'https://www.illinoiswildflowers.info/woodland/plants/cel_poppy.htm',
  ),
  missouriBotanicalGarden: source(
    'Stylophorum diphyllum, Missouri Botanical Garden Plant Finder',
    '1 to 1.5 ft tall, 9 to 12 in wide; blooms April to June; goes dormant in early summer if the soil dries.',
  ),
  ncState: source(
    'Stylophorum diphyllum, NC State Extension Plant Toolbox',
    'Flowers 1.5 to 2 in; leaves silvery beneath; blue-green pods; not aggressive.',
  ),
  lowden: source(
    'Lowden 1997, Franklin County flora (OSU Herbarium)',
    'Native to Franklin County, Ohio; two opposite stem leaves; four petals, two sepals that drop.',
  ),
  inatGarden: source(
    'iNaturalist garden photographs, counted by eye (research rounds 2 and 3)',
    'Flowers sit in the top of the leafy clump (median about 0.05 of height above the leaves); small plants carry 3 to 8 leaves; spring stems are down or gone by August.',
    'https://www.inaturalist.org/observations/228275087',
  ),
  inatWinter: source(
    'iNaturalist winter photographs, Midwest gardens',
    'A few small green leaves or buds at ground level in leaf litter; nothing standing.',
    'https://www.inaturalist.org/observations/8966927',
  ),
  ownerDecision: source(
    'Owner decisions, Dec 2026',
    'Stems, open flowers, height and width by age; a low, loose mound wider than tall, about 12 by 14 in when mature; plug of 5 leaves; peak day 110; flowers late March to the end of May only; leaf litter slow; no cleanup.',
  ),
});

/** Numbers the renderer needs that no source above states. */
export const DIPHYLLUM_RENDER_ASSUMPTIONS = Object.freeze([
  'basal leaf counts 14, 19, 23, 26 at ages 1, 2, 3, 5 (the plug has 5, owner decision); growth is held after age 5',
  'from age 1 each basal leaf is an arching stalk and a blade up to about 6 in long, the lobes joined by a broad web along the midrib (three blade outlines, plus a broad shallow-lobed one for the small leaves under the flowers), drawn with two smaller blades down the stalk; together they make a dome: inner blades sit high (to about 0.68 of plant height) and nearly level, flank blades slope down facing outward, and outer blades reach to the ground, with no set tiers; the plug is a low rosette of single short-stalked leaves; the mound sinks in autumn',
  'flower stems leave the crown at 14 degrees from upright at the centre to 48 degrees at the clump edge and curve upward, each in its own direction; four small leaves sit at different heights down the top of the stem, under the flowers on each stem, and stem heights vary by a few inches',
  'about 4 flowers a stem (3 to 5, sometimes one vigorous stem with 7 to 8), each open 9 days then fading about 1.5 days; buds show 14 days before opening; a few open from late March, about 14 are open together about April 20, and fewer and fewer through May',
  'about 6 flowers in 10 leave a pod, which hangs 28 to 35 days, then splits for 10 days; the split valves are tan',
  'emergence, litter removal between days 60 and 90, stem lean in July, leaf yellowing from August to November and small new leaves from October are assumed dates; the summer behaviour is that of a moist garden',
  'leafLitterDecomposition: slow (thin soft leaves, breakdown rate not measured; owner decision)',
  'seed-to-seed variation: stems x0.8 to 1.2, open flowers at peak in step with them (11 to 17 at age 5), flower width 1.6 to 1.9 in',
  'colours are hexes estimated by eye from photographs: petals #ffd800, a round ball of stamens #ffac00, leaf #358a2a with paler veins, bud #c2d060 with hairs #dde3b4, pod #96ab7c, split pod #a9a05c, flower stem #c2de6c',
]);

const anchors = (...pairs) => Object.freeze(pairs.map((p) => Object.freeze(p)));
const IN = 0.0254;

export const DIPHYLLUM_PROFILE = Object.freeze({
  species: 'Stylophorum diphyllum',
  cultivar: 'Species',
  commonName: 'Celandine poppy',
  locale: 'central Ohio (USDA zone 6b)',
  unit: 'metre',
  metresPerUnit: 1,
  architecture: Object.freeze({
    habit:
      'one crown of long-stalked, deeply lobed basal leaves; upright hairy flower stems with one opposite leaf pair and a small cluster of four-petalled yellow flowers at the top of the leafy mound',
    hasTrunk: false,
    woody: false,
    deciduous: false,
    crownOrigin: 'short stocky rhizome',
    matureHeightM: 0.313,
    matureRadiusM: 0.17,
    modelHorizonYears: 20,
    holdAgeYears: 5,
    leanTipDegreesCentre: 10,
    leanTipDegreesEdge: 28,
    stemCountAnchors: anchors([0, 0], [1, 2], [2, 4], [3, 6], [4, 7], [5, 8]),
    openAtPeakAnchors: anchors([0, 0], [1, 3], [2, 7], [3, 10], [4, 12], [5, 14]),
    heightAnchorsM: anchors([0, 4 * IN], [1, 9 * IN], [2, 10.5 * IN], [3, 11.5 * IN], [5, 12.3 * IN]),
    widthAnchorsM: anchors([0, 6 * IN], [1, 9.5 * IN], [2, 12 * IN], [3, 13 * IN], [5, 13.4 * IN]),
    basalLeafCountAnchors: anchors([0, 5], [1, 14], [2, 19], [3, 23], [5, 26]),
    winterLeafCountAnchors: anchors([0, 3], [1, 4], [2, 6], [3, 7], [5, 8]),
    basalCardLengthAnchorsM: anchors([0, 0.135], [1, 0.215], [2, 0.26], [3, 0.29], [5, 0.31]),
  }),
  leaf: Object.freeze({
    shape: 'deeply pinnately cut into 5 to 7 rounded, shallowly toothed lobes',
    colour: 'blue-green above, pale silvery beneath',
    bladeShare: 0.58,
    widthToBlade: 0.7,
    persistentThroughWinter: true,
    leafLitterDecomposition: 'slow',
  }),
  flower: Object.freeze({
    kind: 'four broad petals in a shallow cup, orange-yellow stamen tuft and yellow-green style',
    diameterM: Object.freeze([1.6 * IN, 1.9 * IN]),
    flowersPerStem: Object.freeze([2, 5]),
    openDays: 9,
    progression: 'fuzzy bud, open flower, fading petals, hanging bristly pod, split pod',
  }),
  flowering: Object.freeze({
    observedDisplay: 'late March to the end of May, main show about April 8 to 28, peak day 110',
    peakDay: 110,
    stemsFlowerInCurrentSeason: true,
    flowersAtAgeZero: false,
  }),
  management: Object.freeze({
    maintained: true,
    standsThroughWinter: false,
    cutbackWindow: 'none; flower stems lean in July and are gone by August, leaves lie as litter until spring',
  }),
});
