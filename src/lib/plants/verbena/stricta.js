/**
 * Published evidence behind hoary vervain, Verbena stricta Vent. One scene unit
 * is one metre.
 *
 * Everything that is specific to this species lives here, so a second vervain
 * (blue vervain, Verbena hastata) is a second profile object and no change to
 * the shared model, geometry, phenology or renderer, which take a profile as an
 * option and default to this one.
 *
 * This is the straight species as grown in a central-Ohio garden. Every number
 * below is traceable to a source in `STRICTA_SOURCES`, is an owner decision
 * (24 Dec 2026, approved silhouette plan) or is listed in
 * `STRICTA_RENDER_ASSUMPTIONS` (library rule 3). Addresses are the ones in the
 * research report (10 Dec 2026, rounds 2 and 3); an entry without one is named
 * in the report without one, and no address is added from memory.
 */
export const STRICTA_SOURCES = Object.freeze({
  ncsu: Object.freeze({
    title: 'Verbena stricta, NC State Extension Plant Toolbox',
    url: 'https://plants.ces.ncsu.edu/plants/verbena-stricta/common-name/hoary-vervain/',
    supports:
      'Height 2 to 4 ft, spread 1.5 to 2 ft; blue-purple flowers about 1/4 in; spikes 1 to 8 in; leaves opposite, toothed, hairy, gray-green, 3 to 4 in by 2 to 3 in; bloom about 6 weeks in mid to late summer; seed-grown plants bloom in the second year; clump forming, naturalizes by self-seeding; common buckeye host. Reputable.',
  }),
  bwsr: Object.freeze({
    title: 'Hoary vervain, Minnesota Board of Water and Soil Resources plant sheet (Oct 2024)',
    supports: 'Height 2 to 4 ft; light purple flowers; late July into September; deep taproot, hard to transplant. Reputable. Address not given in the research report.',
  }),
  wildOnes: Object.freeze({
    title: 'Hoary vervain, Wild Ones Front Range and Keweenaw plant pages',
    supports: 'Height 2 to 4 ft, spread 1 to 2 ft, spacing 1 ft. Reputable (plant society). Address not given in the research report.',
  }),
  tennessee: Object.freeze({
    title: 'Hoary vervain, University of Tennessee Yards and Neighborhoods',
    supports: 'Height 2 to 4 ft; blue-lavender; full to part sun; blooms in the second year; generally short-lived but self-seeds. Reputable. Address not given in the research report.',
  }),
  illinoisWildflowers: Object.freeze({
    title: 'Hoary vervain, Illinois Wildflowers (individual-run; used only where a reputable source agrees)',
    url: 'https://m.illinoiswildflowers.info/prairie/plantx/hry_vervainx.htm',
    supports:
      'Square stem, light green to dull reddish purple, long white hairs; flowers about 1/4 in or a little wider, usually lavender; spikes 1 to 8 in with relatively few flowers open at a time; lower leaves may shrivel and drop in drought; short-lived; taproot may send up multiple stems.',
  }),
  minnesotaWildflowers: Object.freeze({
    title: 'Hoary vervain, Minnesota Wildflowers (individual-run; photographs by Dziuk 2001, 2006, 2007, 2009, 2010, 2013)',
    url: 'https://www.minnesotawildflowers.info/flower/hoary-vervain',
    supports:
      'Opens bottom up; purple to blue-violet; pink-red stems at the nodes; lower lobe notched; whole-plant proportions (head zone 30 to 40 percent of height, widest at the heads); winter frames: stems stand, spikes dark brown (2013-11-30), clumps in snow (2009).',
  }),
  kansasWildflowers: Object.freeze({
    title: 'Hoary vervain, Kansas Wildflowers and Grasses (updated 15 Jul 2026)',
    supports: 'Flowers about 1/3 in; calyx under 1/4 in, densely hairy; nutlets grayish brown; June to September. Address not given in the research report.',
  }),
  prairieMoon: Object.freeze({
    title: 'Verbena stricta, Prairie Moon Nursery (nursery)',
    url: 'https://www.prairiemoon.com/verbena-stricta-hoary-vervain',
    supports:
      'Spikes persist 4 to 6 weeks; may dwindle after 3 to 4 years; potted plug about two to three pairs of serrated bright-green leaves on one short stem; nutlets 2 to 3 mm; tan frosted winter spikes.',
  }),
  lublinPhoto: Object.freeze({
    title: 'Verbena stricta kz01, Wikimedia Commons, UMCS Botanical Garden, Lublin, 2017-09-29',
    url: 'https://commons.wikimedia.org/wiki/File:Verbena_stricta_kz01.jpg',
    supports: 'Open band of about 6 to 30 flowers with dark plum buds above and green fuzzy buds above that; pale eye; flower colour about lilac-lavender.',
  }),
  usfwsPhoto: Object.freeze({
    title: 'Hoary vervain, USFWS, Wikimedia Commons, 2017-07-22',
    url: 'https://commons.wikimedia.org/wiki/File:Hoary_Vervain_(35324449253).jpg',
    supports: 'About 8 open, 40 buds and 24 spent in frame: about 17 percent open.',
  }),
  glacialRidgePhoto: Object.freeze({
    title: 'Hoary vervain in bloom at Glacier Ridge NWR, Wikimedia Commons, 2012-07-25',
    url: 'https://commons.wikimedia.org/wiki/File:Hoary_vervain_in_bloom_at_Glacier_Ridge_NWR.jpg',
    supports: 'Head zone 35 to 40 percent of the height, width at head height about 0.4 of the height, about 8 spikes in a clump.',
  }),
  inatOhioBloom: Object.freeze({
    title: 'iNaturalist, Ohio place 31, hoary vervain (taxon 63319), Flowering annotation, weekly counts (43 observations all years, 14 in 2021 to 2025; retrieved Dec 2026)',
    supports:
      'Median week 28 (9 to 15 July); 39 of 43 observations in weeks 26 to 32; a single observation in week 37; wider set (Ohio, Indiana, Michigan, Pennsylvania, Kentucky) last stragglers in weeks 39 and 40.',
  }),
  inatWinterSpring: Object.freeze({
    title: 'iNaturalist frames: 2022-12-29 Morocco IN, 2022-02-14 Indiana, 2022-05-28 Gary IN, 2023-04-07 Portage IN, 2026-04-24 Brown County IN, 2026-05-02 Rosedale',
    url: 'https://www.inaturalist.org/observations/354831698',
    supports:
      'Gray curled dead leaves cling to the stems into February; stems stand and arch in snow; about 10 spikes still standing 7 April; new shoot comes up through last year stems and litter; shoots 6 to 10 in tall with 3 to 5 leaf pairs on 24 April in Indiana; no green winter rosette.',
  }),
  ohioDnr: Object.freeze({
    title: 'Ohio DNR Native Summer Wildflower Checklist (2022)',
    supports: 'Native to Ohio, open grassland habitat. Address not given in the research report.',
  }),
  ownerDecisions: Object.freeze({
    title: 'Owner modelling decisions, 24 Dec 2026 (approved silhouette plan, assumptions kept and labelled)',
    supports:
      'Mean height 3 ft at age 3 on the peak day within 2 to 4 ft; spread 1.5 to 2 ft (widened by the owner on 25 Dec 2026, brought back by her request of 26 Dec 2026 that the stems stand nearly upright); age 0 plug, no flowers; age 1 first bloom (her plugs planted 2025 bloomed 2026); stems and spikes by age; peak day 193 (12 July); bloom end in later September; peak rule 15 to 35 percent of unspent flowers open in a dense band of 14 to 26 flowers (owner decision of 25 Dec 2026); stems stand through winter until about mid April.',
  }),
});

/** Numbers the renderer needs that no source above states. */
export const STRICTA_RENDER_ASSUMPTIONS = Object.freeze([
  'THE BUSHY HABIT is an owner decision of 25 Dec 2026 and an assumption, not sourced (from a photograph of a garden plant she showed, not held here): stems per plant age 0 one, age 1 two or three, age 2 four or five, ages 3 and older five to seven; spikes per plant age 1 five to ten, age 2 25 to 35, ages 3 and older 50 to 70, with no thinning. She accepts losing close-up detail for it',
  'branching: each stem has a terminal spike and up to six primary branches from about 60 percent of its height and eight secondary branches in their axils; a branch leaves at about 28 to 36 degrees from vertical and turns up, and its spike end stands 4 to 14 degrees off vertical (owner observation, and a Minnesota Wildflowers whole-plant photograph checked by the coordinating session: spikes stay upright)',
  'height by age is an assumption except age 3 and older (owner: mean 3 ft, seeds 2 to 4 ft): age 0 reaches 0.40 m (16 in) by about day 280, age 1 0.70 m, age 2 0.85 m; a thinned older plant is not shorter',
  'spread: stems are bunched at the base (crown disc 0.02 m radius at age 0, 0.1 m at age 3, 0.11 m from age 4), curve outward by only 0.1 to 0.18 m (owner request of 26 Dec 2026: stems nearly upright) and stand upright again at the top, so the age 3 plant is about 0.52 m (1.7 ft) wide, inside the sourced 1.5 to 2 ft (this replaces the 25 Dec 2026 decision of up to about 3 ft); the stems fan further when dry',
  'one crown from a taproot, not a patch (research); no offsets, no rosette',
  'leaves: opposite pairs a quarter turn apart, 9 pairs at age 0, 13 at age 1, 18 from age 2, up to 0.8 of the stem height (0.90 at age 0), most blades held flat, the upper ones only slightly raised (owner request of 26 Dec 2026 to layer the plant like photographs: flat tiers below, spikes standing clear above; angles eyeballed); a lower blade 0.12 m, upper blades 0.08 m, small pairs 0.055 m on the side branches, and four short leafy side shoots low on each stem; size, teeth, density and the fresher gray-green follow the owner decision of 25 Dec 2026',
  'the age 0 plug is three pairs of broad light-green leaves 0.03 m long on a 0.04 m shoot at emergence (2 to 3 pairs, Prairie Moon), eight pairs by day 170 and nine by autumn; on 1 January it is a dormant tuft of three pairs',
  'leaf colours are estimates from photographs by eye: top about #7d9a6a with a pale hairy haze, underside about #a8b59c (a card has one face colour, so the underside is carried only as a pale haze in the plate), young leaves #8fb06e',
  'flower: a five-lobed star 0.0085 m (1/3 in, the top of the sourced range) across; only open flowers are geometry, two corollas to an instance (the flower and a neighbour) so the open band closes into a collar. Every other freshly spent flower is also drawn, wilted and tan-brown (owner request). Buds, older capsules and the calyx are counted in the stats and not drawn; the spike is a column about 8 mm across with a generated overlapping-scale plate and a stepped outline, darker green where buds are still closed, purplish gray at the point while buds remain, browning from the bottom up as the seed ripens (owner request, about six weeks, an assumption) and brown once dry',
  'flowers per spike: 580 a metre, held between 84 and 110 so a short side spike still opens a band of the same size (packed closer, an assumption); a late spike has 36 to 46',
  'flower life: no source; a flower is open 8.6 to 9.8 days and 1.9 to 2.3 open a day (late spikes 1.5 to 1.8), so about 19 are open at once on a spike at peak',
  'a flower goes bud, opening over 1 day, open, fading over 2 days, then capsule; the model tracks every stage for the stats',
  'bloom: first open flower about 153 to 165 (June, research: June), so the plant peak is day 193 (owner); about 6 weeks above half the peak open count; about an eighth of the spikes are late side spikes of 36 to 46 flowers that open 222 to 234 onward and carry real flowers into weeks 37 to 39, last flowers about day 262 to 273 (late September, owner; the sourced tail is weeks 35 to 37)',
  'winter: stems stand until about day 98, the gardener cuts them between day 98 and 112 (assumption, RHS: early spring); about 40 percent of the leaves cling, gray and curled, to the stems, and fall between day 1 and day 60; the rest fall from day 300 to 335 as litter; the lowest two pairs shed from day 225 (Illinois, drought)',
  'leafLitterDecomposition: slow (assumption; the research says litter decay is unknown); litter and old leaves are removed over the emergence window day 112 to 135',
  'colours: see the flower block for the blue-violet and eye; stem about #92b06c (assumption) with pink-red nodes about #a8506a, dry spikes medium brown about #947d63 (lightened 26 Dec 2026 at the owner request), dead leaves gray about #8a8478 (assumption)',
]);

/** Weather-timing brackets around the central-Ohio baseline. */
export const STRICTA_SEASON_PROFILES = Object.freeze({
  typical: Object.freeze({ label: 'Typical central-Ohio season', dayOffset: 0, observedAnchor: true }),
  early: Object.freeze({ label: 'Early warm season', dayOffset: -10, observedAnchor: false }),
  late: Object.freeze({ label: 'Late cool season', dayOffset: 10, observedAnchor: false }),
});

const day = (month, dayOfMonth) => {
  const lengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return lengths.slice(0, month - 1).reduce((a, b) => a + b, 0) + dayOfMonth;
};

/**
 * Calendar baseline, days of a 365-day year. Peak (day 193), bloom June to
 * September and week 28 median are observed or owner decisions; the other
 * dates are declared assumptions.
 */
export const STRICTA_PHASE_ASSUMPTIONS = Object.freeze({
  baseline: Object.freeze({
    stemBreakStart: 98,
    stemBreakEnd: 112,
    emergenceStart: 112,
    litterGoneEnd: 135,
    leafExpansionStart: 118,
    foliageFullExpansion: 175,
    stemElongationStart: 114,
    stemFullHeight: 185,
    plugGrowthEnd: 280,
    budStart: 150,
    floweringStart: 162,
    floweringPeak: 193,
    floweringEnd: 268,
    lowerLeafShedStart: 225,
    autumnStart: 285,
    dryFull: 285,
    leafFallStart: 300,
    leafFallEnd: 335,
    clingFallStart: 1,
    clingFallEnd: 60,
  }),
  note: 'June to September bloom, median week 28 (Ohio iNaturalist) and standing stems with gray leaves clinging to February are observations; the peak day 193 and the bloom end are owner decisions; every other date is a declared assumption.',
});

const range = (lo, hi) => Object.freeze([lo, hi]);
const rows = (...r) => Object.freeze(r.map((x) => Object.freeze(x)));

/** Species profile for one plant in a central-Ohio garden. */
export const STRICTA_PROFILE = Object.freeze({
  species: 'Verbena stricta',
  cultivar: 'Species',
  commonName: 'Hoary vervain',
  locale: 'central Ohio (USDA zone 6a/6b)',
  unit: 'metre',
  metresPerUnit: 1,
  architecture: Object.freeze({
    habit:
      'short-lived clump of erect, square, hairy stems from one taproot crown; each stem branches near the top into a candelabra of narrow spikes; no rosette, no offsets',
    hasTrunk: false,
    woody: false,
    deciduous: false,
    crownOrigin: 'one crown (taproot); colonies only from self-sown seedlings',
    // 3 ft (owner).
    matureHeightM: 0.91,
    // 1.7 ft wide at the mean (sourced 1.5 to 2 ft).
    matureRadiusM: 0.26,
    matureCrownRadiusM: 0.18,
    modelHorizonYears: 20,
    maximumPrimaryShoots: 7,
    // Mature stem height at size factor 1 (the tallest stem carries the plant height).
    stemMaxHeightM: 0.95,
    // Seed size factor range: plant height 0.61 to 1.22 m (2 to 4 ft).
    sizeFactor: range(0.72, 1.26),
    // The first stem of a plant carries the plant height; others are a little shorter.
    firstStemHeightShare: range(0.97, 1),
    otherStemHeightShare: range(0.82, 0.97),
    baseRadiusM: range(0.003, 0.0042),
    mainAxisSections: 10,
    // How far out from its root a stem's top stands, metres (the fan comes from the stems and branches,
    // not from tilting spikes).
    stemSpreadM: range(0.1, 0.18),
    // Standing dry stems fan outward by this much at the tip.
    dryFanDegrees: range(5, 9),
    // THE BUSHY HABIT (owner decision of 25 Dec 2026 from a photograph of a garden hoary vervain she showed:
    // several leafy stems bunched at the base, side branches from about mid-height, spikes fanning out and up,
    // about 3 ft tall and wide). Every count here is an owner decision and an assumption, not sourced; she
    // accepts losing close-up detail for it.
    // [age, min, max] stems per plant.
    stemCountRanges: rows([0, 1, 1], [1, 2, 3], [2, 4, 5], [3, 5, 7], [4, 5, 7], [5, 5, 7]),
    // [age, min, max] spikes per plant; no thinning after age 3.
    spikeCountRanges: rows([0, 0, 0], [1, 5, 10], [2, 25, 35], [3, 50, 70], [4, 50, 70], [5, 50, 70]),
    maxSideSpikesPerStem: 14,
    // [age, scale] of the full stem height.
    stemHeightScaleAnchors: rows([0, 0.43], [1, 0.77], [2, 0.93], [3, 1], [5, 1]),
    crownRadiusAnchorsM: rows([0, 0.02], [1, 0.04], [2, 0.07], [3, 0.1], [4, 0.11], [5, 0.11]),
    // Share of spikes that are late-tail side spikes, and whether age 1 gets one.
    lateSpikeShare: 0.12,
    lateSpikeChanceAge1: 0.33,
  }),
  phenology: Object.freeze({ baseline: STRICTA_PHASE_ASSUMPTIONS.baseline, seasonProfiles: STRICTA_SEASON_PROFILES }),
  growth: Object.freeze({
    rate: 'a leafy single shoot the first year with no flowers, first bloom in the second year, a full clump at age 3 that holds (self-sowing keeps it from thinning; owner decision of 25 Dec 2026, an assumption)',
    topGrowthAnnual: true,
    firstYearFlowers: false,
  }),
  stem: Object.freeze({
    kind: 'annual herbaceous flowering stem, square, hairy, green to reddish, branching near the top',
    // Side branches (owner decision of 25 Dec 2026, assumption): six primary branches from about 46 percent
    // of stem height up, then eight secondary branches in their leaf axils, each ending in a spike.
    primaryU: Object.freeze([0.6, 0.65, 0.7, 0.75, 0.8, 0.85]),
    // A primary branch's length, as a multiple of the stem left above where it leaves.
    primaryReach: range(0.85, 1.05),
    primarySpikeM: range(0.09, 0.14),
    sideBranchAngleDeg: range(28, 36),
    // Tilt from vertical of the spike end of a branch: the upper, then the outer branches. Owner
    // observation and Minnesota Wildflowers whole-plant photograph: spikes stay upright.
    spikeTiltDeg: range(4, 14),
    // [primary it leaves from, share along that branch] for each secondary branch.
    secondarySlots: Object.freeze([[0, 0.4], [1, 0.4], [2, 0.35], [3, 0.35], [0, 0.6], [1, 0.6], [2, 0.6], [4, 0.35]].map(Object.freeze)),
    secondaryLengthM: range(0.08, 0.13),
    secondarySpikeM: range(0.06, 0.095),
    // A late spike is a short branch: this share of a normal one.
    lateBranchShare: 0.4,
  }),
  leaf: Object.freeze({
    arrangement: 'opposite pairs, each pair a quarter turn from the one below, stalkless',
    shape: 'oval to obovate, coarsely toothed, simple, densely hairy, net-veined',
    pairsByAge: rows([0, 9], [1, 13], [2, 18], [5, 18]),
    // Share of stem height the pairs run up to, by age (0 is a leafy plug).
    reachShareByAge: rows([0, 0.9], [1, 0.8], [5, 0.8]),
    lowestShare: 0.04,
    lowerLengthM: 0.12,
    upperLengthM: 0.08,
    // Small leaves in pairs on the side branches.
    branchLengthM: 0.055,
    // Short leafy side shoots low on each stem, without spikes: share of stem height and length.
    shootU: Object.freeze([0.05, 0.11, 0.2, 0.3]),
    shootLengthM: range(0.1, 0.18),
    lowerWidthToLength: 0.8,
    upperWidthToLength: 0.66,
    plugLengthM: range(0.05, 0.03),
    plugWidthToLength: 0.72,
    // Blade angle above horizontal at the lowest and the highest pair, radians.
    elevation: range(-0.08, 0.35),
    // The plug keeps its leaves held up.
    plugElevation: range(0.6, 1.1),
    // Small leaves on the side branches: angle, and where the pairs sit along the stalk below the spike.
    branchElevation: 0.12,
    branchPairShares: Object.freeze([0.3, 0.62, 0.92]),
    secondaryPairShares: Object.freeze([0.4, 0.85]),
    colour: 'gray-green with pale hairs, paler underneath',
    persistentThroughWinter: false,
    clingingShare: 0.55,
    // Pairs below this index shed early in drought (Illinois).
    earlyShedPairs: 2,
    // Plate parameters: widest point, teeth, hair haze.
    plate: Object.freeze({ widestAt: 0.42, teeth: 8, toothDepth: 0.32, hair: 0.3 }),
    // ASSUMPTION: fallen leaves decompose slowly (research: decay unknown), so litter
    // lies until new shoots come up. 'fast' leaves no litter.
    leafLitterDecomposition: 'slow',
    litterScale: 0.9,
  }),
  spike: Object.freeze({
    kind: 'narrow spike, drawn as a tapered column with only its open flowers, opening bottom to top',
    terminalLengthM: range(0.13, 0.19),
    // Sourced spike length 1 to 8 in; tests use this band.
    testLengthM: range(0.0254, 0.2032),
    flowersPerMetre: 580,
    // A short side spike carries as many flowers as this, packed closer, so the open band keeps its size.
    flowersPerSpike: range(84, 110),
    openFlowersPerDay: range(1.9, 2.3),
    lateFlowersPerDay: range(1.5, 1.8),
    openDays: range(8.6, 9.8),
    fadeDays: range(1.5, 2.5),
    leadDays: 14,
    plumBudDays: 8,
    flowersPerTurn: 5,
    ballBudsMax: 5,
    radiusM: 0.0078,
    // The spike body is about 11 mm across with a rounded tip, matched by eye to Minnesota Wildflowers
    // garden photographs (owner request of 26 Dec 2026); thicker than her own hand-held photo suggested,
    // not sourced.
    bodyRadiusM: 0.0056,
    // Flower direction off the spike axis, degrees, at the base and the tip.
    flowerAngleDeg: range(80, 68),
  }),
  flower: Object.freeze({
    kind: 'five-lobed star card with a darker eye, in rings round a tapered spike column',
    lobes: 5,
    widthM: 0.0085,
    // The owner checks drawn width against 1/4 to 1/3 in (0.00635 to 0.00847 m); the drawn flower sits at the top, near 8.5 mm.
    testWidthM: range(0.00635, 0.00847),
    sizeScale: range(0.94, 0.995),
    // Colours here are eyeballed on screen from the owner's photo of a hoary vervain spike (25 Dec 2026):
    // open flowers a saturated violet, a little warmer since 25 Dec 2026 (toward about #9a6fd0), with a darker purple eye. The
    // lobe hex is the lit albedo; the render must land near #8f6fd0 after light and tone mapping.
    flowerColour: '#8a66d0',
    // Shade fill so a flower seen from behind never goes black; a deep violet, not a pale grey-lilac.
    flowerEmissive: '#4a2a8c',
    flowerEmissiveIntensity: 0.1,
    eyeColour: '#7a3c9c',
    // Dark blue-violet knobs in the same photos (eyeballed); the Lublin photo shows red-purple.
    budColour: '#6a5ab0',
    tipBudColour: '#8a9b62',
    calyxColour: '#8f9f80',
    capsuleGreen: '#8a9a7c',
    capsuleBrown: '#5a4a3c',
    capsuleWinter: '#7a6650',
    progression: 'gray-green fuzzy bud, plum bud, open (bottom to top), fading, green capsule ripening brown',
  }),
  flowering: Object.freeze({
    observedDisplay:
      'June to September in Ohio, median bloom week 28 (9 to 15 July), peak day 193 (12 July, owner), about 6 weeks per plant, a few late side spikes to late September (owner)',
    // Start of a spike's first flower: plant offset plus a triangular spread, days.
    plantStartDay: range(153, 161),
    spikeStartSpreadDays: range(0, 20),
    firstStemStartSpreadDays: range(0, 5),
    sideStartDelayDays: range(2, 7),
    lateStartDay: range(222, 234),
    flowersFirstYear: false,
    flowersAtAgeZero: false,
    flowersAtAge: 1,
  }),
  management: Object.freeze({
    maintained: true,
    standsThroughWinter: true,
    cutbackWindow: 'mid April (day 98 to 112): the gardener cuts the standing stems; litter stays until new shoots cover it',
  }),
  colours: Object.freeze({
    leaf: '#8cb866',
    leafUnder: '#a8b59c',
    leafYoung: '#a0c874',
    leafYellow: '#b5ab55',
    leafBrown: '#7a5f3c',
    leafDead: '#8a8478',
    litterFresh: '#b09c70',
    litterOld: '#958265',
    stem: '#92b06c',
    stemNode: '#a8506a',
    stemDry: '#6a5642',
    // The spike body is a fat gray-green fuzzy cylinder (iNaturalist 379532283 and 236095749, eyeballed).
    spikeBody: '#b9c6a6',
    // The soft purplish-gray point of a spike (eyeballed from the owner's photograph).
    spikeTip: '#aaa6a8',
    // Ripening seed along a finished spike (eyeballed; timing of about six weeks is an assumption).
    spikeRipe: '#b39470',
    // Dry spikes, lighter than the dry stems so they read in the planner (owner request, 26 Dec 2026).
      spikeDry: '#947d63',
      spikeWeathered: '#84735f',
    // The unopened upper part of a spike, where the buds would be (bud geometry is not drawn).
    spikeBudZone: '#a8b690',
    stemWeathered: '#5a4a3c',
  }),
  // Tests and gate-style checks read these; they are sourced or owner bands.
  // The share (15 to 35 percent of unspent flowers open, open over open plus unopened buds, capsules
  // ignored) and the band (14 to 26 open) are the owner's decision of 25 Dec 2026 from two iNaturalist
  // photographs (379532283, 236095749), not a source range; the earlier 10 to 25 percent came from
  // three counted spikes.
  checks: Object.freeze({
    peakDay: 193,
    openShareOfUnspent: range(0.15, 0.35),
    openRing: range(14, 26),
  }),
});
