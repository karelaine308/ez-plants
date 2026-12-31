/**
 * Coreopsis lanceolata, lanceleaf coreopsis, the straight species.
 *
 * Every number here is either taken from a source named in
 * LANCEOLATA_SOURCES or declared an assumption (README rule 3). "Owner"
 * means the gardener's decision of 27 December 2026.
 */
const source = (title, url, supports) => Object.freeze({ title, url, supports });

export const LANCEOLATA_SOURCES = Object.freeze({
  missouriBotanical: source(
    'Missouri Botanical Garden plant finder: Coreopsis lanceolata',
    'https://plantfinder.mobot.org/PlantFinderDetails.aspx?taxonid=277306',
    'Height 1-2 ft, width 1-1.5 ft, heads 1-2 in, mostly basal leaves, long bare single-headed stalks, sprawls in rich soil.',
  ),
  missouriDepartment: source(
    'Missouri Department of Conservation field guide: lanceleaf coreopsis',
    'https://mdc.mo.gov/discover-nature/field-guide/tickseed-coreopsis-lanceleaf-coreopsis',
    'Leaves on the lower half, usually 8 toothed rays, two rings of bracts, seed head closing into a cup.',
  ),
  kansasWildflowers: source(
    'Kansas Wildflowers and Grasses: Coreopsis lanceolata',
    'https://kswildflower.org/plants/coreopsis-lanceolata',
    'Ray tips with 3 to 5 teeth, bare flower stalks 3 to 14 in, leaves on the lower third.',
  ),
  goBotany: source(
    'Native Plant Trust Go Botany: Coreopsis lanceolata',
    'https://gobotany.nativeplanttrust.org/species/Coreopsis/lanceolata',
    'Disc 10 to 20 mm across, leaf width 8 to 18 mm, 6 to 10 rays, long bare flower stalks.',
  ),
  mtCuba: source(
    'Mt. Cuba Center Coreopsis trial: Coreopsis lanceolata',
    'https://mtcubacenter.org/trials/coreopsis/coreopsis-lanceolata/',
    'Meager bloom in years 1 and 2, about 80 flowers per plant in June of year 3, sporadic bloom to August.',
  ),
  inatOhioBloom: source(
    'iNaturalist flowering observations, Ohio (taxon 76444, place 31)',
    'https://www.inaturalist.org/observations?place_id=31&taxon_id=76444&term_id=12&term_value_id=13',
    'First Ohio flowers in mid May, most photographs late May to mid June, a thin scatter later in the year.',
  ),
  mbgHeadPhotograph: source(
    'Missouri Botanical Garden photograph of the flower head',
    'https://plantfinder.mobot.org/FullImageDisplay.aspx?documentid=101157',
    'Ray and disc colours sampled from the photograph; broad overlapping rays with toothed tips and a darker disc.',
  ),
  winterPhotograph: source(
    'iNaturalist winter observation, Michigan, 4 January 2026',
    'https://www.inaturalist.org/observations/333478181',
    'Brown ragged seed cups on thin dry stalks standing in January (species not confirmed by the community).',
  ),
});

const day = (month, date) => [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334][month - 1] + date;

/**
 * The season. First flowers in mid May and the June crowd are Ohio
 * observations; full bloom late May to late June, the peak about 9 June,
 * thinning through July and strays in August are the owner's decision; every
 * other date is an assumption.
 */
const CALENDAR = Object.freeze({
  cutbackStart: day(3, 1),
  cutbackEnd: day(3, 15),
  emergenceStart: day(3, 15),
  foliageFull: day(4, 30),
  stemElongationStart: day(4, 10),
  stemFullHeight: day(5, 15),
  budStart: day(5, 1),
  floweringStart: day(5, 17),
  floweringPeak: 160,
  floweringFullEnd: day(6, 25),
  floweringThin: day(7, 1),
  floweringEnd: day(8, 22),
  autumnStart: day(10, 10),
  leafFallStart: day(11, 1),
  leafFallEnd: day(11, 25),
  stalkCollapseEnd: day(12, 24),
});

export const LANCEOLATA_PROFILE = Object.freeze({
  species: 'Coreopsis lanceolata',
  cultivar: 'Species',
  unit: 'metres',
  calendar: CALENDAR,
  architecture: Object.freeze({
    habit:
      'one crown of narrow leaves, thickest low down, on leafy stems that fork about halfway up into thin curving flower stalks, one head each, held as a loose mound',
    hasTrunk: false,
    woody: false,
    deciduous: false,
    matureHeightM: 0.46,
    matureRadiusM: 0.23,
    matureAge: 5,
    modelHorizonYears: 20,
    // By age in years. Heads at peak are the owner's figures (only age 2 comes
    // from a trial); stems, widths and young heights are assumptions.
    stemCountByAge: Object.freeze([0, 5, 16, 18, 15, 12]),
    headCountByAge: Object.freeze([0, 15, 80, 90, 75, 60]),
    heightByAgeM: Object.freeze([0.1, 0.355, 0.43, 0.46, 0.46, 0.46]),
    spreadByAgeM: Object.freeze([0.15, 0.23, 0.43, 0.46, 0.46, 0.46]),
    crownRadiusByAgeM: Object.freeze([0.012, 0.025, 0.052, 0.062, 0.062, 0.062]),
    // Share of the middle left open in an old clump (assumption).
    openCentreByAge: Object.freeze([0, 0, 0, 0, 0.08, 0.15]),
    // Lean of each leafy stem, each in its own outward direction (assumption).
    leanDegreesCentre: 3,
    leanDegreesEdge: 28,
  }),
  stem: Object.freeze({
    // Real stalks are about 1/32 to 1/16 in (not verified); drawn about 1/10 in
    // so they still show at planner distance.
    stalkRadiusM: 0.00125,
    stemRadiusM: 0.0022,
    // Height of the low branching, as a share of plant height.
    branchHeightShare: Object.freeze([0.35, 0.56]),
  }),
  leaf: Object.freeze({
    // Basal leaves by age, and pairs of leaves up each leafy stem.
    basalCountByAge: Object.freeze([14, 35, 70, 75, 65, 55]),
    basalLengthByAgeM: Object.freeze([0.095, 0.1, 0.12, 0.122, 0.122, 0.12]),
    widthToLength: 0.165,
    // Height of each pair along its stem, 0 at the ground and 1 at the fork.
    stemPairAt: Object.freeze([0.16, 0.36, 0.56, 0.76, 0.95]),
    stemPairLengthM: Object.freeze([0.115, 0.108, 0.096, 0.078, 0.056]),
    // A small pair low on some flower stalks.
    stalkPairShare: 0.6,
    stalkPairLengthM: 0.046,
    lobedShare: 0.125,
    winterCountByAge: Object.freeze([14, 22, 28, 28, 27, 25]),
    winterLengthScale: 0.68,
    // ASSUMPTION: no source gives a decay rate, so litter is slow.
    leafLitterDecomposition: 'slow',
    renewalDays: 25,
    persistentBasalRosette: true,
  }),
  head: Object.freeze({
    kind: 'flat head of 8 broad toothed golden rays around a low orange-yellow disc',
    raysPerHead: 8,
    diameterM: 0.044,
    diameterRangeM: Object.freeze([0.038, 0.051]),
    discRadiusM: 0.0054,
    teethPerRay: 4,
    // Petals: the owner chose the yellower of two shown side by side, and
    // approved the whole look on the review board, 30 December 2026.
    colours: Object.freeze({
      rayBase: '#e3a812',
      rayTip: '#ecc01a',
      discRim: '#e07e00',
      discCentre: '#f89e0c',
      bract: '#6c7604',
      bud: '#b0b32e',
      greenCup: '#76712c',
      dryCup: '#564333',
    }),
    progression:
      'round green-gold bud in a star of bracts, rays opening, flat golden head, rays shortening and dulling, closed green-brown cup, ragged dry brown cup',
  }),
  flowering: Object.freeze({
    peakDay: 160,
    observedDisplay:
      'Ohio photographs: first flowers mid May, most late May to mid June, a thin scatter later',
    // Main heads stay open about 4 to 5 weeks, so the clump is still full in
    // late June: not sourced, probably longer than a real head lasts.
    mainOpenDays: Object.freeze([137, 149]),
    mainOpenDurationDays: Object.freeze([29, 34]),
    // Extra heads beyond the peak count, as shares of it.
    budsAtPeakShare: 0.05,
    julyShare: 0.42,
    // Their buds appear after the peak day.
    julyOpenDays: Object.freeze([166, 193]),
    julyDurationDays: Object.freeze([18, 24]),
    augustShare: 0.05,
    augustOpenDays: Object.freeze([206, 222]),
    augustDurationDays: Object.freeze([8, 12]),
    flowersFirstYear: false,
  }),
  management: Object.freeze({
    maintained: true,
    // Never deadheaded or tidied (owner).
    deadheaded: false,
    standsThroughWinter: true,
    cutbackWindow: 'late winter before spring growth',
    // Share of flower stalks still upright in winter (assumption).
    winterStalkRetention: 0.5,
  }),
});

export const LANCEOLATA_RENDER_ASSUMPTIONS = Object.freeze({
  note: 'Stem counts, young heights and widths, lean angles, leaf counts and heights, stalk curves, head duration (about 4 to 5 weeks), stalk thickness (drawn 2 to 4 times life), share of stalks standing in winter, litter decay and every date outside the first flower, peak, bloom window and winter stand are assumptions.',
});
