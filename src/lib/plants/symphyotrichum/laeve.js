/**
 * Published evidence behind smooth blue aster, Symphyotrichum laeve (straight
 * species, Ohio plants var. laeve). One scene unit is one metre.
 *
 * Lives beside the New England aster profile in the same folder: the same
 * renderer class draws both, each from its own profile, calendar and plates.
 * Every number below is either traceable to a source here, an owner decision
 * (9 Dec 2026) or listed in `LAEVE_RENDER_ASSUMPTIONS` (library rule 3).
 * Entries without an address are named in the research report without one;
 * none was added from memory.
 */
export const LAEVE_SOURCES = Object.freeze({
  msuSheet: Object.freeze({
    title: 'Smooth blue aster, Michigan State University native plant facts',
    url: 'https://www.canr.msu.edu/nativeplants/plant_facts/smooth_blue_aster',
    supports:
      'Owner-supplied line (9 Dec 2026): spread 1 to 2 ft and head width 0.75 to 1.25 in. The page was empty to the research fetch tool, so the wording was not re-read there.',
  }),
  ncState: Object.freeze({
    title: 'Symphyotrichum laeve, NC State Extension Plant Toolbox',
    url: 'https://plants.ces.ncsu.edu/plants/symphyotrichum-laeve/',
    supports:
      'Height 2 to 4 ft; clumping and erect; rays violet to blue; blue-green leaves; seed display October to November. Width 2 to 4 ft (wider than the owner value, see assumptions).',
  }),
  missouriConservation: Object.freeze({
    title: 'New World asters, Missouri Department of Conservation field guide',
    url: 'https://mdc.mo.gov/discover-nature/field-guide/new-world-asters-american-asters',
    supports: 'Smooth blue aster stem leaves taper to a point, are widest at the base and strongly clasp the stem; bluish green, nearly waxy.',
  }),
  minnesotaWildflowers: Object.freeze({
    title: 'Smooth blue aster, Minnesota Wildflowers (individual-run, second reference)',
    url: 'https://www.minnesotawildflowers.info/flower/smooth-blue-aster',
    supports:
      '15 to 30 rays, light to medium blue or purplish; leaves up to 4 x 1.5 in; seed head a tuft of light brown hair; whole wild clump photograph (Dziuk 2007) read by eye for proportions.',
  }),
  pnwGabis: Object.freeze({
    title: 'Smooth blue aster, PNW Gabis Arboretum (updated 6 Mar 2026; no address in the research report)',
    supports: 'Sturdy stems left standing give erect structure through winter and seed for goldfinches; bloom August to October.',
  }),
  bwsr: Object.freeze({
    title: 'Featured plant, smooth blue aster, Minnesota Board of Water and Soil Resources (October 2017; no address in the research report)',
    supports: 'Heads 1/2 to 1 in with 15 to 30 rays; disc yellow darkening through the season; smooth glaucous stems; August to October bloom.',
  }),
  waterloo: Object.freeze({
    title: 'Astereae Lab key, University of Waterloo (13 May 2025; no address in the research report)',
    supports: 'Var. laeve leaves conspicuously auriculate-clasping; basal leaves usually withering by flowering; phyllaries strongly unequal with green diamond-shaped tips.',
  }),
  mtCuba: Object.freeze({
    title: 'Aster trial research report, Mt Cuba Center (PDF 2009; no address in the research report)',
    supports: "'Bluebird' (a cultivar of this species) 48 x 40 in within three years, needs no staking, leaves reduced in size up the stem, rays medium violet-blue.",
  }),
  chicagoBotanic: Object.freeze({
    title: 'A Comparative Study of Cultivated Asters, Chicago Botanic Garden Plant Evaluation Notes 36 (2013; no address in the research report)',
    supports: 'Species 44 x 39 in after up to six years (width to height 0.89), bloom early September to mid October, lavender rays.',
  }),
  inatOhioBloom: Object.freeze({
    title: 'iNaturalist API, Ohio (place 31), taxon 129607 (observations 2018-2026; no address in the research report)',
    supports:
      'Weekly counts: 82 percent of dated records fall 27 August to 21 October, peak week 38, last meaningful week 42 (15-21 October); only about 10 percent before 2 September; no Ohio records December to March.',
  }),
  inatPhotographs: Object.freeze({
    title: 'iNaturalist photographs: obs 312189789 (Ohio, 7 Sep 2025), 95556716 (Toledo Zoo, 20 Sep 2021), 410272838 (New York City, 22 Oct 2026), 67544536 (Ontario, 3 Jan 2021), 36172634 (Hocking Co. OH, 27 Nov 2019), 254726410 (Kentucky, 8 Dec 2024)',
    url: 'https://www.inaturalist.org/observations/312189789',
    supports:
      'Pale blue-violet rays around a yellow disc that darkens to purplish red (obs 312189789, 95556716); tan pappus seed heads with brown ray remnants and green bract tips (410272838); spent heads on thin stems standing on snow (67544536); dark brown dead leaves still hanging from a standing stem on 27 November (36172634); litter and withered leaves on a lying stem (254726410).',
  }),
  ownerDecisions: Object.freeze({
    title: 'Owner modelling decisions, 9 Dec 2026 (silhouette plan and answers)',
    supports:
      'Height 3 ft at age 5 on day 258; spread 1 to 2 ft (changed 10 Dec 2026 to 2 ft 9 in, 0.84 m, at head height, 11 in at the crown, round 4); 7 to 11 stems, median 9 at age 5; age 3 about 2.4 ft tall; age 0 plug has no heads; bloom 26 August to about 21 October with at least 9 in 10 heads open on day 258; head about 0.75 to 1 in, 15 to 30 rays; winter base bare ground with slow litter and no rosette.',
  }),
});

/** Numbers the renderer needs that no source above states. */
export const LAEVE_RENDER_ASSUMPTIONS = Object.freeze([
  'stems per clump by age (1, 3, 5, 7, 8, 9 at ages 0 to 5; seed varied x0.8-1.25, so 7 to 11 at maturity, median 9; round 5, 24 Dec 2026, to read as a denser mound) are an assumption from Karen photo, 10 Dec 2026 (a wild clump of many stems packed together; wild stands 5 to 10, widened from the owner 5 to 8); ages above 5 hold the age-5 clump',
  'heads per stem by age are about 0, 12, 28, 40, 46 and 50 (a plant about 36, 110, 200, 275 and 300 heads at ages 1 to 5): unsourced, no whole-clump count exists (one 12-head partial frame only); each stem varies x0.75-1.25 in vigour and the plant x0.9-1.1; at most 60 heads on a stem',
  'height by age (0.30, 0.55, 0.78, 0.88, 0.91 m at ages 0, 1, 2, 3, 5) is assumed except the mature 0.91 m (3 ft, owner decision inside the 2-4 ft of NC State, Lady Bird and Penn State); the Mt Cuba cultivar reached 48 in within three years',
  'spread by age (0.24, 0.42, 0.60, 0.74, 0.84 m) is assumed except the mature 0.84 m (2 ft 9 in at head height; Karen photo, 10 Dec 2026: a wild clump about as wide as tall, eyeballed, and the owner nearby Ohio nursery source gives spread 1 to 3 ft); the crown base is 0.28 m across (11 in; narrowed 10 Dec 2026 round 4 so stems stand close and their branches overlap); the Chicago trial ratio of 0.89 would give 0.81 m and NC State gives 2 to 4 ft, so spread is contested',
  'stems rise at about 4 degrees to 35% of their height, then flare to 22 degrees (centre) and 38 degrees (edge) over the next third, easing to about 14 degrees at the top (raised 10 Dec 2026 so the clump is about 0.84 m, 2 ft 9 in, wide at head height, inside the 1 to 3 ft of the Ohio nursery source), each in its own direction (sources say only straight, then slightly flaring); plus up to 2 degrees of random lean',
  'every head, bud and seed head is joined to a drawn stalk (a 1.1 mm twig up to about 5 cm long) from its cluster node at the branch tip, the top branch sits at the stem tip so no stem ends in a bare tube, and side branches are drawn at every distance band (Karen, 10 Dec 2026: heads were floating)',
  'each stem carries 6 ascending side branches from 35% to 97% of its height (8 cm at the top to 20 cm low), each a thicker, paler green twig (2.6 mm) forking once part-way out (fork 62% as long), plus 3 low axillary shoots at 12 to 28% of height (10 to 16 cm) so flowers sit lower down; every branch, fork and shoot ends in a cluster of up to 8 heads arranged as a small dome (about 8 to 10 cm across, heads at different heights facing up and out), so a stem is a broad branching panicle of about 70 to 80 heads and a plant carries 450 to 650 (Karen photo, 10 Dec 2026, eyeballed from wild Minnesota Wildflowers photographs: dense clusters of 4 to 8 open heads at the ends of ascending branches, about 8 clusters visible in the front of a clump, over the upper two thirds of the stems); the head zone is two thirds of the stem there, one other wild frame shows 65% and others 25 to 45%',
  'heads are 1.9 to 2.5 cm across including rays (owner decision, inside the sheet range 0.75 to 1.25 in) with 20 rays drawn in a generated plate (sources say 15 to 30); each head holds its rays open 24 to 50 days',
  'open dates: about 98 percent of heads open on a normal curve with mean day about 245 (241 plus the branch lag) and spread 5 days, clipped to day 238 (26 August) to day 262, lower branches up to about 9 days after the top ones (heads open down the panicle); each head holds its rays open 24 to 50 days (longer open periods carry the season to the end of the Ohio iNaturalist tail, week 42, 15 to 21 October, where the all-observation series is still 15 percent of its peak week, and a few heads beyond it); about 2 percent are late heads opening between day 264 and 280 for 22 to 36 days; weekly open counts then rise to a peak in weeks 37 to 38 and fall to about a quarter of the peak by week 42; age 1 opens 3 days later, age 2 one day later; buds from about 10 August; rays collapse over 7 days (a faded stage) before the tan pappus puff shows; about 55 percent of seed heads still stand in March',
  'the plug (age 0) is 1 leafy stem of about 0.30 m with young light-green broad basal leaves (7 at age 0 in the model, see the basal leaf count line; the earlier 14 to 18 was replaced on 25 Dec 2026) and no branches or heads; no source gives plug size (the UW protocol only says a 10 cu in container fills in 10 to 12 weeks); the plug rosette dies back and lies as litter in autumn',
  'stem leaves are alternate, clasping and broad lance-ovate, 10 cm by about 3.5 cm low on the stem (3 to 4 in by 1 to 1.5 in, Karen photo, 10 Dec 2026, eyeballed) and 5 cm near the top, 46 nodes on a full stem, plus three 2.5 to 4 cm leaves under each branch; small leaves reach the growing stem tip in early summer (leaf expansion does not lag stem growth); held 30 degrees above horizontal low on the stem and 60 degrees near the head zone; the lowest 10 percent of a stem (5 percent on outer stems) is bare by bloom as lower leaves wither',
  'basal rosette leaves and the lowest stem leaves stay green through bloom and wither from 25 September to 5 November, then lie as litter (ASSUMPTION, not sourced; Karen looked at renders on 25 Dec 2026 and the earlier withering between 9 July and 23 August, which followed Waterloo and NDSU saying basal leaves are usually gone by flowering, was replaced); basal leaf counts are 7, 10, 15, 22 and 28 at ages 0, 1, 2, 3 and 5 (ASSUMPTION, no source counts them); no source says whether a rosette forms in autumn, so none is modelled and the winter base is bare ground with litter (owner decision 9 Dec 2026)',
  'leaves stay green into November (green leaves on 20 November, Germantown OH), turn dark brown from 23 October to 25 November (no yellow or red), about 45 percent cling to the stems and the rest drop in a seeded order between 10 November and mid February',
  'dry stems stand through winter and are cut back in a seeded order from 1 to 31 March (late winter, assumed; the owner has no plants yet); new shoots emerge from 10 April and elongate from 20 April to full height on 23 August; the earliest Ohio records are in April',
  'fallen leaves lie flat within the plant spread, never cleaned up, and stay until new growth covers them over the two weeks after the 10 April emergence; leaf litter decomposition is assumed slow (leafLitterDecomposition: slow) because no source gives it and the leaves are thick and leathery',
  'OBSERVATIONS AND DECLARED ASSUMPTIONS FROM THE LOOK ROUNDS (25 Dec 2026; none of these is a sourced fact): first-year bloom was decided by Karen, so an age 0 plant has no flowers and first bloom is at age 1 (Prairie Moon says a seed-grown plant may bloom in its first year, not guaranteed; the Michigan State sheet snippet says plugs flower in year 1 or 2; neither was read in full)',
  'flower stalks are mostly single straight segments, about three quarters of them, so the plant fits the triangle budget (23,492 / 9,508 / 4,814 at age 5 day 230 against 25,000 / 10,000 / 5,000); bowing every stalk would cost about 4,000 more triangles and was not done; leaf cards are bent along the diagonal so none reads as a thread when seen edge-on; rosette leaves spring from the stem bases so none floats round the crown (Karen confirmed the age 0 plug looks attached)',
  'spread is held at about 3 ft at head height (median 0.88 m at age 5 day 258, widest seed about 3.25 ft; the Michigan State sheet gives 1 to 2 ft, NC State 2 to 4 ft and the Chicago trial 39 in, so spread stays contested); Karen accepted this as full enough after comparing with one bed-grown photograph (Symphyotrichum laeve, Washington, D.C.; Wikimedia Commons, user Nvss132, CC0, 11 Nov 2025: https://commons.wikimedia.org/wiki/File:Symphyotrichum_laeve,_Washington,_D.C.jpg), which was looked at and linked, not copied',
  'plants in the wild photographs (Minnesota Wildflowers) looked leaner than bed-grown ones, so a model fitted to the wild photographs alone came out too airy; the fullness round compared the model to the one bed-grown photograph above; this is one photograph and one viewer, not a measurement',
  'in the Sproutline planner (single sun, weaker sky light, pale ground) standing winter stems, seed heads and litter read much darker than in the EZ-Plants demo; the colours were left unchanged and Karen can decide whether to lighten them; the planner Top and Eye level views did not change in the automated browser and were not checked',
  'colours are estimates from photographs described in the research report: blue-green leaves (#6f9a82), pale blue-violet rays (#9a96d4), yellow disc (#e8c53a) darkening toward purplish red (#8e3b4a), green bracts (#a7c08a), tan seed heads (#cdb89a), dark brown dead leaves (#4a3426)',
]);

/** Species profile for one maintained plant in a central-Ohio garden. */
export const LAEVE_PROFILE = Object.freeze({
  species: 'Symphyotrichum laeve',
  cultivar: 'Species',
  commonName: 'Smooth blue aster',
  locale: 'central Ohio (USDA zone 6a/6b)',
  unit: 'metre',
  metresPerUnit: 1,
  architecture: Object.freeze({
    habit:
      'upright vase of smooth blue-green clasping-leaved stems from a stout woody crown, branching in the upper two thirds into a loose panicle of pale blue-violet heads',
    hasTrunk: false,
    woody: false,
    deciduous: true,
    crownOrigin: 'persistent woody caudex with short rhizomes',
    // 3 ft (owner decision, 9 Dec 2026); sources 2-4 ft.
    matureHeightM: 0.91,
    // 2.5 ft (0.76 m) wide at head height: Karen photo, 10 Dec 2026 (a wild clump about as wide
    // as tall, eyeballed by the orchestrator) with the owner's nearby Ohio nursery source giving
    // spread 1 to 3 ft; the Chicago trial ratio 0.89 would be 0.81 m.
    matureRadiusM: 0.44,
    matureCrownRadiusM: 0.17,
    modelHorizonYears: 20,
    maximumPrimaryShoots: 12,
    flareOnset: 0.22,
    leanBaseDegrees: 8,
    leanTipDegreesCentre: 17,
    leanTopCentreDegrees: 2,
    leanTopDegrees: 8,
    leanTipDegreesEdge: 23,
    leanJitterDeg: 1.5,
    randomLeanMaxDeg: 2,
    shootCountAnchors: Object.freeze([
      Object.freeze([0, 1]),
      Object.freeze([1, 3]),
      Object.freeze([2, 5]),
      Object.freeze([3, 7]),
      Object.freeze([4, 8]),
      Object.freeze([5, 9]),
    ]),
    headsPerStemAnchors: Object.freeze([
      Object.freeze([0, 0]),
      Object.freeze([1, 14]),
      Object.freeze([2, 32]),
      Object.freeze([3, 50]),
      Object.freeze([4, 66]),
      Object.freeze([5, 78]),
    ]),
    basalLeafCountAnchors: Object.freeze([
      Object.freeze([0, 7]),
      Object.freeze([1, 10]),
      Object.freeze([2, 15]),
      Object.freeze([3, 22]),
      Object.freeze([5, 28]),
    ]),
    crownRadiusAnchorsM: Object.freeze([
      Object.freeze([0, 0.05]),
      Object.freeze([1, 0.09]),
      Object.freeze([2, 0.13]),
      Object.freeze([3, 0.155]),
      Object.freeze([5, 0.17]),
    ]),
    stemHeightScaleAnchors: Object.freeze([
      Object.freeze([0, 0.25]),
      Object.freeze([1, 0.45]),
      Object.freeze([2, 0.62]),
      Object.freeze([3, 0.8]),
      Object.freeze([4, 0.92]),
      Object.freeze([5, 1]),
    ]),
    heightByAgeM: Object.freeze([
      Object.freeze([0, 0.24]),
      Object.freeze([1, 0.42]),
      Object.freeze([2, 0.58]),
      Object.freeze([3, 0.74]),
      Object.freeze([5, 0.91]),
    ]),
    spreadByAgeM: Object.freeze([
      Object.freeze([0, 0.22]),
      Object.freeze([1, 0.4]),
      Object.freeze([2, 0.6]),
      Object.freeze([3, 0.78]),
      Object.freeze([5, 0.95]),
    ]),
  }),
  growth: Object.freeze({
    rate: 'moderate; reaches about its full height by year 3',
    topGrowthAnnual: true,
    firstYearFlowers: false,
  }),
  stem: Object.freeze({
    kind: 'annual herbaceous flowering stem, smooth, glaucous, light green to bluish or reddish',
    stemMaxHeightM: 0.78,
    heightShare: Object.freeze([0.88, 1]),
    baseRadiusM: Object.freeze([0.0025, 0.004]),
    twigRadiusM: 0.0008,
    branchRadiusM: 0.0026,
    mainAxisSections: 11,
    branchesPerStem: 6,
    // Clusters of 4 to 8 heads at the ends of ascending branches (Karen photo, 10 Dec 2026).
    headsPerBranch: 8,
    maxHeadsPerStem: 110,
    branchZone: Object.freeze([0.3, 0.97]),
    branchLengthM: Object.freeze([0.09, 0.26]),
    bareShare: 0.03,
    outerBareShare: 0.02,
  }),
  leaf: Object.freeze({
    arrangement: 'alternate, clasping with ear-like lobes, both lower and upper leaves',
    shape: 'lance to egg shaped, smooth, thick, blue-green, nearly waxy',
    nodesPerStem: 38,
    lowerLengthM: 0.13,
    upperLengthM: 0.07,
    widthToLength: 0.36,
    branchLeafLengthM: Object.freeze([0.035, 0.06]),
    ageScaleAnchors: Object.freeze([
      Object.freeze([0, 0.5]),
      Object.freeze([1, 0.62]),
      Object.freeze([2, 0.8]),
      Object.freeze([3, 1]),
      Object.freeze([5, 1]),
    ]),
    densityAnchors: Object.freeze([
      Object.freeze([0, 0.22]),
      Object.freeze([1, 0.4]),
      Object.freeze([2, 0.62]),
      Object.freeze([3, 0.9]),
      Object.freeze([5, 1]),
    ]),
    basalLengthM: 0.13,
    basalWidthToLength: 0.36,
    // No winter tuft: bare ground with litter (owner decision, 9 Dec 2026).
    winterTuftSize: 0,
    retainedShare: 0.45,
    litterScale: 0.95,
    colour: 'blue-green; autumn leaves go dark brown and cling',
    persistentThroughWinter: false,
    // ASSUMPTION: no source gives decay speed; treated as slow.
    leafLitterDecomposition: 'slow',
  }),
  head: Object.freeze({
    kind: 'daisy-like capitulum, pale blue-violet rays around a yellow disc, green-tipped bracts',
    diameterM: Object.freeze([0.019, 0.025]),
    discDiameterM: 0.0085,
    rays: Object.freeze([15, 30]),
    rayColour: 'pale blue-violet',
    discColour: 'yellow turning purplish red',
    progression:
      'green bud, pale blue-violet rays opening around a yellow disc, disc darkening, rays collapsing, tan pappus seed head with brown ray remnants',
  }),
  flowering: Object.freeze({
    observedDisplay:
      'late August to October, peak mid September (owner decision; Ohio iNaturalist 82 percent of dated records 27 August to 21 October)',
    openDurationDays: Object.freeze([24, 50]),
    stemsFlowerInCurrentSeason: true,
    flowersFirstYear: true,
    flowersAtAgeZero: false,
  }),
  management: Object.freeze({
    maintained: true,
    standsThroughWinter: true,
    // Cut back by the owner in late winter (assumed window); litter is never cleared.
    cutbackWindow: 'late winter, 1 to 31 March (assumed)',
  }),
});

/**
 * Model parameters that differ between the aster species in this folder.
 * All are assumptions (rule 3) except where `LAEVE_RENDER_ASSUMPTIONS` says
 * otherwise.
 */
export const LAEVE_MODEL_PARAMS = Object.freeze({
  speciesKey: 'laeve',
  idPrefix: 'laeve',
  modelKind: 'symphyotrichum-laeve-growth-model',
  stemFactor: Object.freeze([0.8, 1.25]),
  // Stem leaves reach almost to the top: leaves are on the whole stem (Mt Cuba).
  stemLeafTop: 0.97,
  // The lowest 12% of every stem always carries leaves at every age, so no bare stem pokes out of the soil (Karen, 25 Dec 2026).
  lowLeavesAlways: 0.12,
  // Leaves of each birth cohort turn by the golden angle among themselves, so a young stem's few leaves never pile on one side.
  cohortPhyllotaxis: true,
  // Rosette leaves spring from the base of a stem (Karen, 25 Dec 2026: they floated round the crown).
  basalOnStems: true,
  // Rosette leaves arch out at 20 to 50 degrees above horizontal, so a flat card is less often seen edge-on (Karen, 25 Dec 2026).
  // A wider twist of each stem leaf about its midrib, so fewer flat cards sit edge-on to the eye.
  leafRollRange: Object.freeze([-0.8, 0.8]),
  // Upper stem leaves keep climbing (0.65 rad at the top, not 0.3), so they are not flat plates seen edge-on from a low eye.
  upperLeafElevation: 0.65,
  basalElevation: Object.freeze([0.35, 0.85]),
  headPositions: Object.freeze([1]),
  headUnitDiameterM: 0.038,
  headOffsetScale: 0.55,
  // Heads scatter a little wider sideways than up so a cluster reads as a mass, not a line.
  headOffsetSidewaysScale: 1.3,
  // Each cluster is a small dome of up to 8 heads (a ball about 6 to 9 cm across), Karen photo, 10 Dec 2026.
  cluster: Object.freeze({ radiusM: 0.03, heightM: 0.012, capacity: 8, stalkM: 0.034, stalkRadiusM: 0.0011, bowedStalksPerCluster: 2 }),
  // Side branches fork once and low axillary shoots end in small clusters (Karen photo, 10 Dec 2026).
  branching: Object.freeze({
    primaryCount: 4,
    leavesPrimary: 4,
    leavesFork: 3,
    leavesAxillary: 3,
    // Branch angles are measured from the parent axis; each branch is one smooth arc of 5 segments that curves upright.
    departDegrees: Object.freeze([25, 38]),
    forkDegrees: Object.freeze([20, 28]),
    segments: 5,
    uprightness: 0.6,
    forkAt: 0.55,
    forkLength: 0.62,
    axillaryCount: 3,
    axillaryZone: Object.freeze([0.12, 0.28]),
    axillaryPhiDegrees: Object.freeze([25, 38]),
    axillaryLengthM: Object.freeze([0.1, 0.16]),
  }),
  branchPhiDegrees: Object.freeze([28, 50]),
  leafElevation: Object.freeze([0.52, 1.05]),
  basalWidthToLength: 0.36,
  // Small leaves reach the growing stem tip in early summer (Karen photo, 10 Dec 2026).
  leafLagFloor: 0.3,
  // Rosette leaves become litter once withered; no tuft.
  basalLitter: true,
  bloom: Object.freeze({
    meanDay: 241,
    minDay: 238,
    maxDay: 262,
    shiftAnchors: Object.freeze([[0, 3], [1, 3], [2, 1], [3, 0], [50, 0]]),
    spreadAnchors: Object.freeze([[0, 5], [1, 5], [2, 5], [3, 5], [50, 5]]),
    branchLag: 0.65,
    twigLag: 1,
    lateShare: 0.02,
    lateOpenRange: Object.freeze([264, 280]),
    lateDurationDays: Object.freeze([22, 36]),
    fadedStage: true,
    fadedDays: 7,
  }),
});
