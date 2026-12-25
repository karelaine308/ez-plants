/**
 * Published evidence behind golden ragwort, Packera aurea. One scene unit is
 * one metre.
 *
 * This is the straight species as grown in a central-Ohio garden, not a named
 * cultivar. Every number below is either traceable to a source here, an owner
 * decision (9 Dec 2026) or listed in `AUREA_RENDER_ASSUMPTIONS` (library rule
 * 3). Sources are the ones named in the research reports for this plant; an
 * entry with no `url` is named there without an address, and none has been
 * added from memory.
 */
export const AUREA_SOURCES = Object.freeze({
  missouriBotanicalGarden: Object.freeze({
    title: 'Packera aurea, Missouri Botanical Garden Plant Finder (and photographs 131706, 132249, 132250, 135908, 135909, 135910, 188344)',
    url: 'https://www.missouribotanicalgarden.org/PlantFinder/PlantFinderDetails.aspx?kempercode=l350',
    supports:
      'Flowering stems rise 1 to 2 ft tall, total 0.5 to 2.5 ft by 0.5 to 1.5 ft; flat-topped clusters of yellow daisy heads up to 1 in across in April; heart-shaped, toothed, dark green basal leaves with a purplish tinge beneath, evergreen to semi-evergreen in zones 6 to 8, a groundcover if moisture is steady; naturalizes into large colonies. Whole-clump photographs: leaf mat about 25 to 35 percent of height, flower zone 55 to 70 percent, stalks straight and slightly outward, dark purple stalks and buds at spring emergence, white fluffy seed heads on wiry stalks.',
  }),
  illinoisWildflowers: Object.freeze({
    title: 'Packera aurea, Illinois Wildflowers',
    supports:
      'Basal rosette 6 to 8 in across, blades 2 to 3 in long and 2 in wide with a petiole as long as the blade; 2 to 3 alternate stem leaves; flat-headed corymb; 6 to 16 yellow rays and golden disc florets; green bracts in a single series; blooms about 3 weeks in mid to late spring; short rootstock producing rhizomes or stolons.',
  }),
  ncState: Object.freeze({
    title: 'Packera aurea, NC State Extension Plant Toolbox',
    url: 'https://plants.ces.ncsu.edu/plants/packera-aurea/common-name/golden-ragwort',
    supports:
      'Basal leaves 2 to 4 in, reddish purple below, remaining on the plant in mild winter; heads up to 1 in; 0.5 to 2.5 ft tall by 0.5 to 1.5 ft; forms thick spreading mats.',
  }),
  minnesotaWildflowers: Object.freeze({
    title: 'Packera aurea, Minnesota Wildflowers',
    supports: 'Heads about 0.75 in across with 8 to 13 rays; stem leaves pinnately lobed, narrow, stalkless; achenes with a white pappus.',
  }),
  umd: Object.freeze({
    title: 'Packera aurea, University of Maryland Extension',
    supports: 'Foliage to 6 in tall; spreads slowly by underground rhizomes; part sun to full shade.',
  }),
  mdc: Object.freeze({
    title: 'Ragworts and groundsels, Missouri Department of Conservation field guide',
    url: 'https://mdc.mo.gov/discover-nature/field-guide/ragworts-groundsels',
    supports:
      'Scalloped to coarsely toothed basal leaves; stalks to 2.5 ft; spreads into large patches by stolons and self-seeding; basal leaves a semi-evergreen groundcover; the basal rosette forms first and may or may not be present at flowering time; each seed head is a small fuzzy dandelion-like head.',
  }),
  goBotany: Object.freeze({
    title: 'Packera aurea, Go Botany, Native Plant Trust',
    url: 'https://gobotany.nativeplanttrust.org/species/packera/aurea/',
    supports: 'Each flowering stem has four or more flower heads; stolons on some plants; shows evidence of previous years\' leaves, stems or stem bases.',
  }),
  lbj: Object.freeze({
    title: 'Packera aurea, Lady Bird Johnson Wildflower Center (record modified 30 Jun 2026)',
    url: 'https://www.wildflower.org/plants/result.php?id_plant=PAAU3',
    supports: 'Erect flowering stems 1 to 3 ft; purple beneath the leaves; roots colonize to a groundcover over time; divide in spring.',
  }),
  virginiaCooperativeExtension: Object.freeze({
    title: 'Packera aurea, Master Gardeners of Northern Virginia plant sheet (15 Jan 2026)',
    url: 'https://mgnv.org/wp-content/uploads/2026/02/Packera_aurea.2026.pdf',
    supports:
      'About 2 ft stems; spreads aggressively in optimal conditions by rhizomes and often stolons; basal foliage may be evergreen with adequate moisture and in milder winters; purple tinge beneath.',
  }),
  louisvilleMsd: Object.freeze({
    title: 'Packera aurea, Louisville MSD plant list',
    url: 'https://louisvillemsd.org/node/28818',
    supports: 'Basal foliage serves as an attractive groundcover throughout the growing season; evergreen in mild winters; tendency to spread: medium.',
  }),
  loudounWildlife: Object.freeze({
    title: 'Golden groundsel, Loudoun Wildlife Conservancy (1 Jul 2017)',
    url: 'https://loudounwildlife.org/2017/07/golden-groundsel-ragwort-packera-aurea/',
    supports: 'Semi-evergreen; broad shiny basal leaves with a purple underside; fluffy white seed heads on a mostly bare flowering shoot; divide in very early spring.',
  }),
  dawes: Object.freeze({
    title: 'Packera aurea, Dawes Arboretum (Ohio, record updated 2 Dec 2026)',
    url: 'https://dawesarb.arboretumexplorer.org/taxon-18955.aspx',
    supports: 'Basal leaves distinctively heart-shaped with a slight purplish tinge underneath; blooms in April.',
  }),
  usaNpn: Object.freeze({
    title: 'Packera aurea, USA National Phenology Network',
    url: 'https://mynpn.usanpn.org/npnapps/species/Packera/aurea',
    supports: 'Fruit has a tuft of white fluff and changes to brown.',
  }),
  inatOhioMonths: Object.freeze({
    title: 'iNaturalist Ohio, golden ragwort, observations by month of year (all years, to 9 Dec 2026)',
    url: 'https://api.inaturalist.org/v1/observations/histogram?taxon_id=116329&place_id=31&date_field=observed&interval=month_of_year',
    supports:
      'Counts Jan 10, Feb 16, Mar 167, Apr 1474, May 1252, Jun 151, Jul 51, Aug 31, Sep 33, Oct 70, Nov 24, Dec 9: a summer low and an October rise. The weekly flowering counts (Ohio place 31, taxon 116329, Flowers annotation: first meaningful week 14, peak week 17, median week 18, tail to week 22, 274 observations) are in the research report; it gives no address for that query.',
  }),
  inatPhotographs: Object.freeze({
    title: 'iNaturalist Ohio photographs viewed: obs 67862949 (10 Jan 2021), 200735951 (16 Feb 2024), 407739883 (10 Oct 2026), 416459463 (22 Nov 2026), 391238875 (14 Aug 2026)',
    url: 'https://www.inaturalist.org/observations/416459463',
    supports:
      'Fresh bright green rounded rosette leaves on leaf litter in October, November, January and February; a healthy large heart-shaped leaf in August with no scorch.',
  }),
  plantAddicts: Object.freeze({
    title: 'Golden ragwort, Plant Addicts (nursery, read 9 Dec 2026)',
    url: 'https://plantaddicts.com/golden-ragwort',
    supports: 'Nursery only: 6 to 8 in tall and 18 to 24 in wide; quart pot 4 to 8 in; space 18 to 24 in apart.',
  }),
  prairieMoon: Object.freeze({
    title: 'Packera aurea, Prairie Moon Nursery (2026)',
    url: 'https://www.prairiemoon.com/packera-aurea-golden-ragwort',
    supports: 'Nursery only: potted plugs 2 in wide by 5 in deep; spacing 1 to 2 ft; spreads semi-aggressively by rhizomes.',
  }),
  ownerObservation: Object.freeze({
    title: 'Owner observation and decisions, 9 Dec 2026',
    supports:
      'The mat fades in summer (little leaf in July and August) and fresh rosette leaves return through autumn; her clumps are at least three years old and spread wider more than taller; age 0 is a plug that does not bloom; stalks are left standing to collapse, no cleanup.',
  }),
});

/** Numbers the renderer needs that no source above states. */
export const AUREA_RENDER_ASSUMPTIONS = Object.freeze([
  'stalks per plant by age (0, 4, 11, 19, 34 at ages 0 to 3 and 5; 38 at age 8, then held) are assumed, raised on 10 Dec 2026 so the flower sheet reads as a dense, near-continuous cover of heads as in the Missouri Botanical Garden whole-clump photograph (documentid 132249): no source or counted photograph gives stalks per plant or per square foot; seed varies them by x0.85-1.15. They stand in the middle of the mat (see the next line), so the flower sheet is dense',
  'flowering stalk height by age (the tallest stalk 0.28, 0.40, 0.445, 0.455 m at ages 1, 2, 3 and 5, flat after age 3) is assumed from the owner observation that height stays flat while the mat widens; the mature 1 to 2 ft is the Missouri Botanical Garden figure; each stalk is 0.72 to 1 times the tallest, so the head sheet sits on the top 35 to 40 percent of the plant',
  'mat width by age (0.13, 0.25, 0.36, 0.46, 0.66 m at ages 0 to 3 and 5, 0.84 m at age 8, then held) is assumed, anchored on the 10 to 18 in single-plant spread (Missouri Botanical Garden, NC State) and the nursery 18 to 24 in; no source gives width by year',
  'age 1 flowers (5 heads a stalk, opening about 7 days later); no source covers a division\'s or seedling\'s first year; age 0 does not (owner decision)',
  'heads per stalk is about 11 (6 to 15 on a stalk) at the top of the photo-counted 6 to 12 (FNA 6 to 20+ and Go Botany 4 or more are consistent), about 370 heads per plant at age 5, and never falls with age; at most 12 on a stalk',
  'a head opens, stays open 23 to 32 days (Illinois Wildflowers: about 3 weeks), fades pale for 7 days, then shows white fluff for about 28 days (assumed; no source gives seed-head persistence), after which the head is gone',
  'open dates: about 93 percent of heads open between day 98 and day 116 (peak day 120), 1 percent early from day 92, and 6 percent late between days 121 and 142 with open periods of 30 to 42 days; a quarter of the bulk heads stay open 38 to 52 days; this carries the open-head count into iNaturalist week 22 (days 148 to 154)',
  'stalks and stem leaves: the stalk emerges thin (45 percent of its full radius) and a warm, desaturated brown-purple (#4E2D30, eyeballed from the Missouri Botanical Garden early-spring photograph, documentid 135909, and the owner observation that stems start brown in March), and greens from the base up between about day 78 and day 110 (about 4 weeks; the greening span is assumed), so bloom-time stalks are green; it stands only about twice the height of the mat at emergence (the research report, section 10) and reaches full height by about day 108 (slow in March, then quicker; the curve is assumed), with its stem leaves appearing along it from the start at 60 percent of full size; buds are small round maroon-brown balls (about 7 mm) on the short curved pedicels of a corymb that opens as the stalk rises; 4 to 5 stem leaves 4.5 to 7.5 cm long on the lower half (the lobed shape is sourced; the count and size are assumed from the owner-supplied reference photos, which show a leafy lower half, where sources say 2 to 3); the stalk browns after its last head sheds and collapses to the ground between days 205 and 260, lying as litter until the spring emergence (the owner never cuts stalks; timing assumed)',
  'the corymb is tight and compact: a fan of pedicels, each a gentle arc (a bulge of about 4 percent of its length, drawn as one curve of three segments whose radii run on without steps (each tube ends at the radius the next begins at, so no ring creases), the bend at each joint under 8 degrees), fanning from the top 12 to 18 percent of the stalk, 1.6 to 3.8 cm of reach so neighbouring heads touch and overlap, tips at about the same height; heads sit on the pedicel tips; side branches only at the top (Missouri Botanical Garden photographs)',
  'stalks lean outward 3 degrees at the centre and 12 degrees at the clump edge, each in its own direction with an individual azimuth jitter; the whole clump never leans one way',
  'rosettes: about 13 leaves each, 1 rosette at age 0 (a plug of 16 young leaves), 3, 6, 9, 13 and 17 at ages 1, 2, 3, 5 and 8 (raised on 10 Dec 2026 so the mat reads as one continuous carpet, an owner request from reference photos, provenance not stated); blade 3 in (7.5 cm) mature, petiole shorter than before (the card is 38 percent petiole), the blade nearly as wide as long, rounded, with a heart base and shallow scallops; the mat lies low: outer leaves almost flat (about 3 degrees), inner ones a little raised (about 17 degrees), each at its own small height so overlapping leaves layer without gaps, well under the 6 in foliage ceiling (University of Maryland); plugs stand more upright; leaves are drawn glossy (surface roughness 0.5)',
  'the leaf mat is always wider than the stems (an owner observation, owner-supplied reference photos, provenance not stated): the stalk patch, with its heads, is about 60 percent of the mat width at every age from 1; stalk roots are scattered only in the inner 70 percent of that patch and lean out about 60 percent of it, and rosette leaves lie and cup outward past them on every side',
  'summer fade is an owner observation only (no source confirms or contradicts it): from about day 168 to 200 about 74 percent of leaves die and lie as brown litter, the rest shrink and pale, leaving about a quarter of the spring mat in July and August',
  'new rosette leaves appear from about day 250 to 295 (a persistent leaf regrows, a dead one is replaced in about a third of its slots) and stay green and low through winter at about half the spring leaf count (iNaturalist October and November photographs; January and February photographs)',
  'old overwintered leaves are removed between days 60 and 88 and the litter between days 60 and 96 as new leaves grow from each rosette (the Missouri Department of Conservation says the old rosette may not be present at flowering); before that the no-tidying rule holds',
  'leafLitterDecomposition: slow (leaf thickness unknown, treated as slow)',
  'the underside of a basal leaf is purple, painted by a back-face colour at a low assumed share (15 percent, a plum tint), so it shows only subtly on upturned edges; colours are hexes estimated by eye from photographs: rays #F2CF2A (drawn #F0BC0E to #F2C010 before lighting), disc #E6B01C (drawn #E0701A to #E8821C, distinctly more orange than the rays), bud #5B2A3C, leaf #3F6E2E (new #6FA33F), winter leaf #4C8A38, fluff #F3F1EA',
  'every head is one fan of 11 triangles carrying an alpha-cut plate (256 px cell, anti-aliased) of 11 separate long oblong rays with rounded tips and clear gaps between them, overlapping only at the base (the range is 8 to 13; unequal in length, slightly off their even angles, a darker golden vein down each), over a green bract cup; each ray vertex droops from a raised centre by its own small amount, with smooth authored normals (a fan has no vertex along a ray, so the ray tips do not curl up); the disc is a 4-triangle dome whose round outline is an alpha mask in its own plate cell, with a coarse floret texture, drawn orange; heads tilt at varied angles (up to about 30 degrees off the pedicel direction); head width 1.95 to 2.45 cm (0.77 to 0.96 in) against the sourced 0.75 to 1 in',
]);

/** Species profile for one maintained plant in a central-Ohio garden. */
export const AUREA_PROFILE = Object.freeze({
  species: 'Packera aurea',
  cultivar: 'Species',
  commonName: 'Golden ragwort',
  locale: 'central Ohio (USDA zone 6a/6b)',
  unit: 'metre',
  metresPerUnit: 1,
  architecture: Object.freeze({
    habit:
      'low semi-evergreen groundcover spreading as a patch of scattered basal rosettes by stolons and rhizomes; flowering stalks rise from the mat in spring to a flat corymb of yellow daisy heads',
    hasTrunk: false,
    woody: false,
    deciduous: false,
    crownOrigin: 'creeping rhizomes and stolons',
    // Tallest stalk tip at age 5 (its head adds 1 cm) (assumed from the 1 to 2 ft typical
    // and 2.5 ft tallest, Missouri Botanical Garden).
    matureHeightM: 0.467,
    matureRadiusM: 0.33,
    modelHorizonYears: 20,
    // Mature age: growth is held from here (the mat stays at its age-8 size).
    holdAgeYears: 8,
    maximumStalks: 64,
    // Owner observation: the leaf mat always spreads wider than the stems. The
    // heads' patch is this share of the mat's width; stalk roots fill the inner
    // rootShare of it and lean out to leanShare of it, the corymb reach the rest.
    stalkZone: Object.freeze({ headZoneShare: 0.6, rootShare: 0.7, leanShare: 0.6 }),
    leanTipDegreesCentre: 3,
    leanTipDegreesEdge: 12,
    leanJitterDeg: 2.5,
    stalkCountAnchors: Object.freeze([
      Object.freeze([0, 0]),
      Object.freeze([1, 4]),
      Object.freeze([2, 11]),
      Object.freeze([3, 19]),
      Object.freeze([5, 34]),
      Object.freeze([8, 38]),
    ]),
    headsPerStalkAnchors: Object.freeze([
      Object.freeze([0, 0]),
      Object.freeze([1, 6]),
      Object.freeze([2, 10]),
      Object.freeze([3, 11]),
      Object.freeze([5, 11]),
    ]),
    // Tallest stalk (m) by age; the plug has no stalk, 0.10 is its leaf mat.
    tallestStalkAnchorsM: Object.freeze([
      Object.freeze([0, 0.1]),
      Object.freeze([1, 0.28]),
      Object.freeze([2, 0.4]),
      Object.freeze([3, 0.445]),
      Object.freeze([5, 0.455]),
    ]),
    // Width of the leaf mat (m).
    matWidthAnchorsM: Object.freeze([
      Object.freeze([0, 0.13]),
      Object.freeze([1, 0.25]),
      Object.freeze([2, 0.36]),
      Object.freeze([3, 0.46]),
      Object.freeze([5, 0.66]),
      Object.freeze([8, 0.84]),
    ]),
    rosetteCountAnchors: Object.freeze([
      Object.freeze([0, 1]),
      Object.freeze([1, 3]),
      Object.freeze([2, 6]),
      Object.freeze([3, 9]),
      Object.freeze([5, 13]),
      Object.freeze([8, 17]),
    ]),
    leavesPerRosetteAnchors: Object.freeze([
      Object.freeze([0, 16]),
      Object.freeze([1, 13]),
      Object.freeze([2, 13]),
      Object.freeze([3, 13]),
      Object.freeze([5, 13]),
    ]),
  }),
  growth: Object.freeze({
    rate: 'medium; spreads by rhizomes and stolons to large colonies',
    topGrowthAnnual: true,
    firstYearFlowers: false,
  }),
  stem: Object.freeze({
    kind: 'annual flowering stalk, dark purple at emergence, green later, wiry',
    heightShare: Object.freeze([0.72, 1]),
    baseRadiusM: Object.freeze([0.0025, 0.0033]),
    pedicelRadiusM: 0.0013,
    mainAxisSections: 4,
    maxHeadsPerStalk: 15,
    // Pedicels leave the stalk in the top 12 to 18 percent of its height.
    pedicelReachM: Object.freeze([0.016, 0.038]),
    pedicelDropM: Object.freeze([0.02, 0.08]),
    stemLeavesPerStalk: Object.freeze([4, 5]),
    stemLeafZone: Object.freeze([0.1, 0.55]),
  }),
  leaf: Object.freeze({
    arrangement: 'basal rosettes of long-stalked leaves; 2 to 3 small alternate lobed stem leaves',
    shape: 'rounded to ovate, heart-based, scalloped; dark green above, purplish beneath',
    bladeLengthAnchorsM: Object.freeze([
      Object.freeze([0, 0.04]),
      Object.freeze([1, 0.05]),
      Object.freeze([2, 0.062]),
      Object.freeze([3, 0.07]),
      Object.freeze([5, 0.075]),
    ]),
    petioleToBlade: 1,
    cardWidthToLength: 0.56,
    stemLeafLengthM: Object.freeze([0.045, 0.075]),
    persistentShare: 0.26,
    // Share of the leaves that die in summer and are replaced by a new green
    // leaf in autumn (the rest persist, shrunken, through summer).
    autumnReplacementShare: 0.32,
    winterSize: 0.55,
    litterScale: 0.5,
    colour: 'dark green above, new leaves lighter, purplish beneath; bright green in autumn and winter',
    persistentThroughWinter: true,
    // ASSUMPTION: unknown leaf thickness counts as slow, so litter lies on the
    // ground until new growth replaces it in spring.
    leafLitterDecomposition: 'slow',
  }),
  head: Object.freeze({
    kind: 'daisy-like capitulum in a flat corymb, yellow rays around a golden disc, green bracts in one series',
    diameterM: Object.freeze([0.0195, 0.0245]),
    discDiameterM: 0.008,
    rays: Object.freeze([8, 13]),
    drawnRays: 11,
    rayColour: 'yellow',
    discColour: 'golden yellow',
    progression: 'dark maroon bud, opening, open, pale fading, white fluffy seed head, spent stalk',
  }),
  flowering: Object.freeze({
    observedDisplay:
      'April to early June, first meaningful week Apr 2-8, peak week of Apr 23-29, median week Apr 30-May 6, tail to Jun 3 (Ohio iNaturalist, 274 observations); each head open about 3 weeks (Illinois Wildflowers)',
    openDurationDays: Object.freeze([23, 32]),
    stemsFlowerInCurrentSeason: true,
    flowersFirstYear: true,
    flowersAtAgeZero: false,
  }),
  management: Object.freeze({
    maintained: true,
    standsThroughWinter: false,
    // Owner never tidies: stalks collapse to litter and stay until spring.
    cutbackWindow: 'none; stalks collapse and lie as litter until the spring emergence',
  }),
});
