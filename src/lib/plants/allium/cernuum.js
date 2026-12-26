/**
 * Nodding onion, Allium cernuum (straight species), for a central-Ohio garden.
 * One scene unit is one metre; comments give inches because the owner works in them.
 *
 * Every number is traceable to a source below, an owner decision (25 Dec 2026)
 * or listed in `CERNUUM_RENDER_ASSUMPTIONS` (library rule 3). Sources named
 * without a `url` were named in the research report without an address; none
 * has been added from memory.
 */
export const CERNUUM_SOURCES = Object.freeze({
  missouriBotanicalGarden: Object.freeze({
    title: 'Allium cernuum, Missouri Botanical Garden Plant Finder',
    supports: 'Height 12 to 18 in (rarely 24); spread 3 to 6 in; leaves to 12 in; bloom June to August; the scape bends like a shepherd\'s crook below the umbel; foliage dies back in late summer.',
  }),
  illinoisWildflowers: Object.freeze({
    title: 'Allium cernuum, Illinois Wildflowers',
    supports: 'Leaves all basal, linear, flat, slightly keeled, up to 8 mm wide; scape leafless, smooth, light green or reddish; papery bracts split before bloom; umbel 1 to 2 in; about 3 to 4 weeks in bloom per plant.',
  }),
  ncState: Object.freeze({
    title: 'Allium cernuum, NC State Extension Plant Toolbox',
    supports: 'Height 1 to 2 ft; umbel 1.5 to 2 in; bell flowers about 1/4 in.',
  }),
  minnesotaWildflowers: Object.freeze({
    title: 'Allium cernuum, Minnesota Wildflowers (and the K. Chayka / P. Dziuk garden photographs)',
    url: 'https://www.minnesotawildflowers.info/udata/r9ndp23q/pd/allium-cernuum-3.jpg',
    supports: 'Umbel 1.5 to 2 in; stamens protrude; 3-lobed capsules; a mature garden clump with about 27 umbels.',
  }),
  eloiseButler: Object.freeze({
    title: 'Allium cernuum, Eloise Butler Wildflower Garden',
    supports: '8 to 35 flowers per umbel; 6 protruding stamens; pedicels turn up in fruit.',
  }),
  inatClump: Object.freeze({
    title: 'iNaturalist observation 303000488, a mature clump in flower (1 Aug 2025)',
    url: 'https://www.inaturalist.org/observations/303000488',
    supports: 'About 19 umbels; umbels in the top 40 percent of height; clump about 0.6 as wide as tall; leaves reach about 0.3 of height; bright yellow-green leaves (seen by the orchestrator), hook clear against bare stalks.',
  }),
  inatWinter: Object.freeze({
    title: 'iNaturalist observation 109159812, dry stalks and seed heads in Ohio (20 Mar 2022)',
    url: 'https://www.inaturalist.org/observations/109159812',
    supports: 'Scapes with seed heads stand into March.',
  }),
  inatOhio: Object.freeze({
    title: 'iNaturalist, Ohio flowering observations by week (from the research report)',
    supports: 'Bloom weeks 24 to 38, median week 31 (about 1 August).',
  }),
});

export const CERNUUM_RENDER_ASSUMPTIONS = Object.freeze([
  'Heights at ages 0 to 3 (4, 11, 13 and 14 in) are assumptions; 15 in at age 5 is the owner\'s decision.',
  'Scapes by age (0, 1, 3, 8, 19 at ages 0, 1, 2, 3, 5) are the owner\'s; ages 1 to 3 are her assumptions and age 4 (14) is interpolated. Seed spread: age 2 2 to 4, age 3 6 to 10, age 5 15 to 23. No thinning after 5.',
  'Leaves per clump (14, 22, 35, 60, 110) and about 5 to 6 per bulb are assumptions: no source counts them.',
  'Leaf colour is brighter and yellower than the research hex #5f8a4a, at the owner\'s request (25 Dec 2026).',
  'leafLitterDecomposition: slow (no source for breakdown; the owner never cleans beds).',
  'Stalk bends (how lopsided, how far round, how loose an open head stands, the occasional far-reaching one) and the arch of the flower stalks follow a description of garden photographs.',
  'The share of leaves that yellow in summer, fall in autumn or stay through winter (about 45, 30, 25 percent), stage lengths, the bloom stagger, emergence and cutting dates are assumptions.',
  'Stamens are drawn as three filament and anther pairs for the six real ones.',
]);

export const CERNUUM_PROFILE = Object.freeze({
  species: 'Allium cernuum',
  commonName: 'Nodding onion',
  cultivar: 'Species',
  unit: 'metres',
  metresPerUnit: 1,
  architecture: Object.freeze({
    woody: false,
    modelHorizonYears: 20,
    holdAgeYears: 5,
    // Per age 0 to 5.
    scapesByAge: Object.freeze([0, 1, 3, 8, 14, 19]),
    scapeSpreadByAge: Object.freeze([0, 0, 1, 2, 3, 4]),
    heightByAgeM: Object.freeze([0.102, 0.279, 0.33, 0.356, 0.369, 0.381]),
    clumpWidthByAgeM: Object.freeze([0.051, 0.089, 0.127, 0.178, 0.216, 0.254]),
    crownRadiusByAgeM: Object.freeze([0.005, 0.009, 0.015, 0.024, 0.031, 0.037]),
  }),
  scape: Object.freeze({
    radiusM: 0.0016,
    shaftSections: 7,
    hookSections: 12,
    /** Arc length of the crook, and how far round it turns (radians from upright). */
    bendM: Object.freeze([0.042, 0.068]),
    youngBendM: 0.036,
    hookedRadians: Object.freeze([2.35, 3.25]),
    looseRadians: Object.freeze([1.05, 1.9]),
    youngRadians: Object.freeze([2.7, 3.3]),
    tiltDegrees: Object.freeze([1, 8]),
  }),
  leaf: Object.freeze({
    leafLitterDecomposition: 'slow',
    countByAge: Object.freeze([14, 22, 35, 60, 85, 110]),
    lengthByAgeM: Object.freeze([0.112, 0.155, 0.17, 0.18, 0.186, 0.19]),
    widthByAgeM: Object.freeze([0.0042, 0.0042, 0.0046, 0.0048, 0.005, 0.005]),
    // Highest a leaf reaches, as a share of the plant's height.
    reachShareByAge: Object.freeze([1, 0.6, 0.5, 0.45, 0.42, 0.4]),
    // Angle from vertical at the base (radians), lowest and highest, per age.
    baseAngleByAge: Object.freeze([
      Object.freeze([-0.62, -0.42]),
      Object.freeze([-0.48, -0.24]),
      Object.freeze([-0.34, -0.06]),
      Object.freeze([-0.24, 0.06]),
      Object.freeze([-0.16, 0.16]),
      Object.freeze([-0.12, 0.22]),
    ]),
    /** Total bend of the blade from base to tip, radians; shared by model and geometry. */
    archRadians: 1.31,
    archPower: 1.6,
    persistShare: 0.25,
    summerShare: 0.45,
  }),
  head: Object.freeze({
    flowersPerUmbel: Object.freeze([21, 29]),
    pedicelM: 0.0168,
    /** How far each flower stalk arches from where it leaves the umbel to the bell. */
    pedicelBendRadians: 1.55,
    /** Bell base to tepal tips at size 1. */
    bellM: 0.0073,
    openWidthM: Object.freeze([0.038, 0.051]),
  }),
  flowering: Object.freeze({
    observedDisplay: 'Mid June to early September, peak about 1 August (owner; Ohio iNaturalist weeks 24 to 38)',
  }),
});
