/**
 * Published evidence behind American alumroot, Heuchera americana. One scene
 * unit is one metre.
 *
 * This is the straight species as grown in a central-Ohio garden, not a named
 * cultivar. Leaf and flower colours live in this profile so a cultivar can be
 * added later without touching the renderer. Every number below is either
 * traceable to a source here, an owner decision (27 Dec 2026) or listed in
 * `AMERICANA_RENDER_ASSUMPTIONS` (library rule 3).
 */
export const AMERICANA_SOURCES = Object.freeze({
  missouriBotanicalGarden: Object.freeze({
    title: 'Heuchera americana, Missouri Botanical Garden Plant Finder (and photographs 73916, 154664, 154666, 154667, 154670, 190675, 190679)',
    url: 'https://plantfinder.mobot.org/PlantFinderDetails.aspx?kempercode=k460',
    supports:
      'Clump-forming native with 3 to 5 in rounded, lobed basal leaves on long stalks, new leaves purplish brown maturing green with silver marbling; leaf mound 12 to 15 in, flower stalks 18 to 24 in carrying small greenish-white bells with a red tinge; crowns can be lifted by frost and are divided every 3 to 4 years.',
  }),
  ncState: Object.freeze({
    title: 'Heuchera americana, NC State Extension Gardener Plant Toolbox',
    url: 'https://plants.ces.ncsu.edu/plants/heuchera-americana/',
    supports: 'Stalks 1 to 3 ft, hairy and nearly leafless; leaves 3 to 4 in with 7 to 9 lobes; flowers cream, green, orange or purple; fruit brown to copper; gold, purple and red autumn colour.',
  }),
  illinoisWildflowers: Object.freeze({
    title: 'Heuchera americana, Illinois Wildflowers',
    url: 'https://www.illinoiswildflowers.info/woodland/plants/wd_alumroot.htm',
    supports: 'Blades 2.5 to 4 in, 5 to 9 shallow rounded lobes with coarse scalloped teeth and a notch at the stalk; a narrow panicle 3 to 8 in long of flowers 4.0 to 4.5 mm with orange-red anthers; stalk bloom about 3 weeks.',
  }),
  ladyBirdJohnson: Object.freeze({
    title: 'Heuchera americana, Lady Bird Johnson Wildflower Center',
    url: 'https://www.wildflower.org/plants/result.php?id_plant=heam6',
    supports: 'Part shade to shade; semi-evergreen rosette; purple, red and yellow fall colour, bronze cast in sun; seed ripe 3 to 4 weeks after bloom; flowers pale greenish yellow to pale purple.',
  }),
  goBotany: Object.freeze({
    title: 'Heuchera americana, Go Botany (Native Plant Trust)',
    url: 'https://gobotany.nativeplanttrust.org/species/heuchera/americana',
    supports: 'Leaf blades 1.4 to 4.3 in long.',
  }),
  mtCuba: Object.freeze({
    title: 'Heuchera americana trial, Mt. Cuba Center',
    url: 'https://mtcubacenter.org/trials/heuchera/heuchera-americana/',
    supports: 'Medium green leaves with varying silver marbling and red-purple veins that differ plant to plant; very slow to make full mounds in the first two seasons; a flush of new leaves once bloom finishes; 10 in mound, stalks to 4 ft in the trial.',
  }),
  inaturalist: Object.freeze({
    title: 'iNaturalist flowering records, Ohio (place 31, taxon 127487)',
    url: 'https://www.inaturalist.org/observations?place_id=31&taxon_id=127487',
    supports: 'Ohio weekly flowering records run from late April to late June with the median in week 22; winter photographs show a low flattened rosette in green-grey, bronze, rust and purple.',
  }),
});

export const AMERICANA_RENDER_ASSUMPTIONS = Object.freeze([
  'flower stalks per plant by age: 0 at age 0; 3 to 6 at age 1; 8 to 15 at age 2; 15 to 20 at age 3; 18 to 22 from age 5, no thinning (owner decision; no source gives counts)',
  'no flowers at age 0 (owner decision; winter-sown or plug)',
  'mature mound 10 in (0.254 m) tall and 16 in wide; stalks about 2 ft, tallest about 24 in, others 0.75 to 1 times that (owner decision within the sourced 1 to 3 ft)',
  'mound height and width, leaf count (16, 35, 70, 100, 110 at ages 0, 1, 2, 3, 5), stalk height at ages 1 and 2, spray length at age 1, flowers per stalk (60, 75, 84, at most 90) in 11 knots are estimates (research gives flowers per stalk 40 to 100 by eye)',
  'calendar: new leaves from about 21 March so they show by mid April (one Ohio photograph of 16 April; no sourced date), old leaves drop to brown litter under the mound in April, litter gone by 15 May; stalks rise from about 20 April; first flowers about 5 May, peak 1 June, last by 30 June; capsules brown from July; stalks cut back 1 to 15 March (only the start of bloom and the peak rest on sources)',
  'each flower stays open 11 to 13 days; at peak about two thirds of each stalk\'s flowers are open and the rest buds or green capsules (owner decision)',
  'winter: 60 percent of the leaves stay, flattened within about 3 in of the ground; the rest die and lie as brown litter until May; tan stalks with capsules stand until the late-winter cutback (owner decision; neither is verified)',
  'leafLitterDecomposition: slow (no source; treated as slow)',
  'the bells are painted deeper and greener than the listed hex, and dead, autumn and winter leaf tones dimmed, so they render near the photographed hues under the review light',
  'winter leaf colours are mostly olive and green, some yellow-green, with a little bronze and muted pink (owner, 27 Dec 2026)',
  'the crown does not visibly lift up to age 5 (the research says it rises with age but gives no amount)',
  'the silver is a fine netted veil (colours, outline and knot arrangement from a reviewer\'s by-eye reading of the Mt. Cuba leaf photograph and a Missouri Botanical Garden stalk close-up); its strength is one of three levels per plant, one of them dusky purple near the hub; the purple underside is not drawn',
  'leaf colours, bronze and purple cool-season mixes and flower hexes are estimated by eye from photographs',
  'owner approved the look in the demo and the planner on 27 Dec 2026, including the age 0 plug at about 3 in tall by 5 in wide (the plan table said 3 in wide); in the planner the flowers read faint from the side and the silver does not show',
  'no lean toward light and no flop: stalks stand upright and fan about 0 to 15 degrees, each its own way (owner decision)',
]);

/** Leaf and flower colours (sRGB, estimated by eye): the species' own, kept here so a cultivar can override them. */
export const AMERICANA_COLOURS = Object.freeze({
  leafSummer: 0x52723a,
  leafSilver: 0x94ad7e,
  leafVein: 0x7d9a55,
  leafNew: 0x8a5a3c,
  leafAutumn: Object.freeze([0x7a3f55, 0x9a4a3a, 0x8f7048, 0xb08a3a, 0xa5815f]),
  // Olive, green, yellow-green, bronze, muted pink (by eye from December and March photographs).
  leafWinter: Object.freeze([0x7f8a44, 0x5d7c46, 0x9aa055, 0x8f7a48, 0x947262]),
  leafLitter: 0xa5815f,
  petiole: 0x8b8f55,
  stalk: 0xc4d29e,
  stalkDry: 0xa89060,
  flowerCup: 0xdde0a4,
  flowerCupBase: 0xa89068,
  flowerBud: 0xb6bb76,
  anther: 0xc4603a,
  capsuleGreen: 0x7f9a52,
  capsuleBrown: 0x7f5e3c,
});

/** Species profile for one maintained plant in a central-Ohio garden. */
export const AMERICANA_PROFILE = Object.freeze({
  species: 'Heuchera americana',
  cultivar: 'Species',
  commonName: 'American alumroot',
  locale: 'central Ohio (USDA zone 6b)',
  unit: 'metre',
  metresPerUnit: 1,
  colours: AMERICANA_COLOURS,
  architecture: Object.freeze({
    habit:
      'a clump of long-stalked, lobed, silver-marbled basal leaves in a low dome, with thin upright stalks carrying narrow airy sprays of tiny greenish bells in late spring',
    hasTrunk: false,
    woody: false,
    deciduous: false,
    crownOrigin: 'one branched woody crown',
    matureHeightM: 0.61,
    matureRadiusM: 0.203,
    modelHorizonYears: 20,
    holdAgeYears: 5,
    leanTipDegreesCentre: 3,
    leanTipDegreesEdge: 14,
    leanJitterDeg: 2,
    // Ranges [low, high] of stalks at ages 1, 2, 3 and 5 (owner decision).
    stalkCountRanges: Object.freeze([
      Object.freeze([0, 0]),
      Object.freeze([3, 6]),
      Object.freeze([8, 15]),
      Object.freeze([15, 20]),
      Object.freeze([15, 20]),
      Object.freeze([18, 22]),
    ]),
    maximumStalks: 22,
    // Tallest stalk (m) by age.
    tallestStalkAnchorsM: Object.freeze([
      Object.freeze([0, 0]),
      Object.freeze([1, 0.46]),
      Object.freeze([2, 0.56]),
      Object.freeze([3, 0.61]),
      Object.freeze([5, 0.615]),
    ]),
    // Leaf mound height and width (m) by age. Age 0 grows from a 3 in plug to 5 by 6 in.
    moundHeightAnchorsM: Object.freeze([
      Object.freeze([0, 0.127]),
      Object.freeze([1, 0.15]),
      Object.freeze([2, 0.23]),
      Object.freeze([3, 0.254]),
      Object.freeze([5, 0.254]),
    ]),
    moundWidthAnchorsM: Object.freeze([
      Object.freeze([0, 0.15]),
      Object.freeze([1, 0.23]),
      Object.freeze([2, 0.356]),
      Object.freeze([3, 0.406]),
      Object.freeze([5, 0.406]),
    ]),
    leafCountAnchors: Object.freeze([
      Object.freeze([0, 16]),
      Object.freeze([1, 35]),
      Object.freeze([2, 70]),
      Object.freeze([3, 100]),
      Object.freeze([5, 110]),
    ]),
  }),
  growth: Object.freeze({ rate: 'slow', firstYearFlowers: false }),
  stem: Object.freeze({
    kind: 'thin annual flowering stalk, light green and hairy, nearly leafless',
    heightShare: Object.freeze([0.75, 1]),
    baseRadiusM: Object.freeze([0.0016, 0.0022]),
    mainAxisSections: 6,
    // Very short side branches, each carrying a tight knot of 3 to 6.
    branchesPerSpray: 11,
    branchLengthM: Object.freeze([0.0064, 0.019]),
    sprayLengthAnchorsM: Object.freeze([
      Object.freeze([1, 0.127]),
      Object.freeze([2, 0.152]),
      Object.freeze([3, 0.165]),
      Object.freeze([5, 0.165]),
    ]),
  }),
  leaf: Object.freeze({
    arrangement: 'basal only, one simple blade on each long leaf stalk',
    shape: 'heart-shaped to nearly round, 7 shallow rounded lobes, scalloped teeth, a notch where the stalk joins',
    bladeWidthAnchorsM: Object.freeze([
      Object.freeze([0, 0.048]),
      Object.freeze([1, 0.052]),
      Object.freeze([2, 0.072]),
      Object.freeze([3, 0.09]),
      Object.freeze([5, 0.09]),
    ]),
    winterKeptShare: 0.6,
    persistentThroughWinter: true,
    leafLitterDecomposition: 'slow',
  }),
  head: Object.freeze({
    kind: 'narrow airy panicle of small hanging bells',
    flowerLengthM: Object.freeze([0.004, 0.0045]),
    sprayLengthM: Object.freeze([0.127, 0.2]),
    progression: 'olive bud, open greenish bell with orange anthers, green capsule, brown capsule on a tan stalk',
  }),
  flowering: Object.freeze({
    observedDisplay: 'May to June in central Ohio, peak about 1 June (iNaturalist median week 22); stalk bloom about 3 weeks (Illinois Wildflowers)',
    stemsFlowerInCurrentSeason: true,
    flowersAtAgeZero: false,
  }),
  management: Object.freeze({
    maintained: true,
    standsThroughWinter: true,
    cutbackWindow: 'late winter, about 1 to 15 March; leaves and litter are never cleared',
  }),
});
