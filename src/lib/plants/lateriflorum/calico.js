/**
 * Published evidence behind calico aster, Symphyotrichum lateriflorum (straight
 * species; not var. horizontale, not a cultivar). One scene unit is one metre.
 *
 * Every number below is either traceable to a source named here, an owner
 * decision (Karen, 5 to 6 Dec 2026), or listed in `CALICO_RENDER_ASSUMPTIONS`
 * (library rule 3). Sources are the ones named in the research report
 * (review/calico-aster/research-report.md); an entry has no address when the
 * report gives none, and none was added from memory.
 */
export const CALICO_SOURCES = Object.freeze({
  fna: Object.freeze({
    title: 'Symphyotrichum lateriflorum, Flora of North America vol. 20 p. 517 (owner copy, saved 1 Dec 2026)',
    url: 'https://floranorthamerica.org/Symphyotrichum_lateriflorum',
    supports:
      'Stems 1 to 5+, ascending to erect, arching, slender, brittle; cespitose caudex; heads in open pyramidal arrays whose branches are divaricate to long-arching or ascending, slender, wiry and secund; heads usually sessile, peduncles 0.1 to 1 cm; involucre 4 to 6 mm, phyllaries appressed in 3 to 4 series; rays 8 to 15, white, 3 to 5 x 0.9 to 1.2 mm; disc florets 8 to 16, cream to light yellow turning pink or reddish purple; pappus 3 to 4 mm; stem leaves sessile or tapering, not clasping; proximal leaves wither by flowering.',
  }),
  chicagoBotanic: Object.freeze({
    title: 'A Comparative Study of Cultivated Asters, Chicago Botanic Garden Plant Evaluation Notes 36 (2013)',
    url: 'https://ChicagoBotanic.org/downloads/planteval_notes/no36_asters.pdf',
    supports:
      'Wiry stems terminate in horizontally arched branches; sprays of small white blossoms cover the upper sides of the horizontal branches; new leaves bronze, fading to dark green; species 39 in tall by 60 in wide in a six-year trial; rabbits browsed it.',
  }),
  leavesForWildlife: Object.freeze({
    title: 'Aster, calico, Leaves for Wildlife, Sunbury OH',
    url: 'https://www.leavesforwildlife.com/product-page/aster-calico-symphyotrichum-lateriflorum',
    supports:
      'Typically 2 to 3 ft tall and wide; flowers on the upper sides of branches that arch out from the central stem; lower leaves usually fall off when the plant flowers; 7 to 20 white rays; panicles up to 10 x 6 in; bronze fall tones.',
  }),
  hudsonValley: Object.freeze({
    title: 'Calico aster, Hudson Valley Seed Company',
    url: 'https://hudsonvalleyseed.com/products/calico-aster-pollinatehv-local-ecotype',
    supports: '1 to 3 ft tall; strongly branched; centres often reddish or purplish; thin white petals; photograph with a hand: head about 1/3 to 1/2 in.',
  }),
  uwBotanic: Object.freeze({
    title: "UW Botanic Gardens, October 2010 plant profile, 'Prince' (cultivar, second reference only)",
    url: 'https://botanicgardens.uw.edu/about/blog/2010/10/11/october-2010-plant-profile-symphyotrichum-aster-laterifloru-prince/',
    supports: 'Dome wider than tall (width about 1.4 to 1.5 x height in the photograph); head zone about 85 to 90 percent of height.',
  }),
  eloiseButler: Object.freeze({
    title: 'Calico aster, Friends of the Eloise Butler Wildflower Garden',
    url: 'https://friendsofeloisebutler.org/pages/plants/calicoaster.html',
    supports: 'Stalkless mid and upper leaves; branches rise at about 45 to 70 degrees; head zone about 70 to 80 percent of height.',
  }),
  prairieNursery: Object.freeze({
    title: 'Calico aster, Prairie Nursery',
    url: 'https://www.prairienursery.com/calico-aster-aster-lateriflorus.html',
    supports: '2 to 3 ft; branches grow out horizontally from the main stalk; spacing 1 ft.',
  }),
  minnesotaWildflowers: Object.freeze({
    title: 'Calico aster, Minnesota Wildflowers (second tier, individual-run site)',
    url: 'https://www.minnesotawildflowers.info/flower/calico-aster',
    supports: 'Gallery of mature plants and organs: one main stem with about 8 side branches, 10 or more heads per branch; no seedling or first-year photograph.',
  }),
  bwsr: Object.freeze({
    title: 'Featured plant, calico aster, Minnesota Board of Water and Soil Resources (2019); address not given in the research report',
    supports: 'Heads 1/3 to 1/2 in; rays 8 to 16; flowers on one side of the branches; disc turns purple only after the head opens; florets about 1/8 in.',
  }),
});

/** Numbers the renderer needs that no source above states. */
export const CALICO_RENDER_ASSUMPTIONS = Object.freeze([
  'mature height 0.61 m (2 ft) and spread 0.82 m (1.35 x height) are owner assumptions inside the chart range of 1 to 3 ft and width ratio 1.2 to 1.5; the plant varies with sun exposure and the model draws the typical one',
  'stems from the crown by age (1, about 2.6, 3.4, 3.8, 4.3 at ages 0, 1, 2, 3, 5) follow the owner counts (plug 1, year 2 about 2 to 3, year 3 and mature 3 to 5 or more), varied x0.94-1.08 by seed; age 0 has no heads (no source shows a plug flowering)',
  'sprays per stem (0, 3, 5, 6.5, 7.5 at ages 0, 1, 2, 3, 5) and 20 to 27 heads per spray (owner: 20 to 30, trimmed to fit) give about 270, 420, 650 and 800 heads per plant at ages 1, 2, 3 and 5; photographs show about 8 side branches on one stem',
  'a spray is one slender wiry branch with 4 to 7 short twigs; heads sit only on its upper side, within about 55 degrees of straight up around the branch; lower branches leave the stem at about 70 to 90 degrees and arch over, upper ones at about 45 to 60 degrees with drooping tips; the first branch starts at 22 percent of the stem height',
  'every head sits at the tip of its own peduncle axis, which has length 0 and is not drawn (FNA: heads usually sessile, peduncles 0.1 to 1 cm), so the cup sits directly on its twig and nothing floats at any band',
  'a head is drawn about 11 mm (0.43 in) across: 14, 17 or 20 thin white strap rays with rounded tips (three plate variants, chosen by position on the plant; the sources give 8 to 15 (-23), the count is the owner’s choice from a photograph of large late-season heads) of near-equal length (about +/-5 percent), evenly spaced with a little jitter, around a round disc about 0.27 of the width with an orange-red centre dot while young',
  'head stages: bud, 3 days opening, open 30 to 34 days, then fading for about 10 days (rays shrink and droop), then seed with white pappus; no source gives durations of any stage',
  'opening dates: about day 252 plus 6 days standard deviation plus 0 to 8 days along the spray from its base to its tip, clipped to days 244 to 285, plus a whole-plant shift of +/-5 days by seed (owner decision, bloom proposal A plus B)',
  'the disc runs cream-yellow, pink, magenta, then dark with age: the order is sourced (FNA, BWSR, CBG, NC State, RHS); the timing is an assumption tuned to one photograph (Leaves for Wildlife, late September: about 60 to 70 percent pink or magenta, about 25 percent gold): yellow to about day 9, pink to day 13, magenta from about day 13, so on each plant’s own peak day about 26 percent of heads are yellow, 24 percent pink and 50 percent magenta',
  'stem leaves: 2 to 4 in (50 to 100 mm) low on the stem, 0.4 to 1.2 in on the sprays, width about one fifth of length, sessile and tapering; lowest 0 to 20 percent of the stem bare at bloom by age, leaves dropping from about day 225 to 275',
  'there is no winter rosette (owner decision): winter base is bare ground with brown litter, and brittle stems stand with tiny dead leaves and dried heads until they break between about 1 March and 14 April; litter itself is slow to decay (leafLitterDecomposition: slow, assumed) and is drawn as flat brown leaves on the ground',
  'spring shoots emerge about day 105 (April photographs); the stem reaches full height about day 215; side branches grow in the second half of that',
  'colours are estimates from the photographs described in the research report: white rays, cream to magenta disc, new leaves bronze fading to medium green, bronze-brown in autumn, dark brown dead leaves, stems green to reddish brown and dark brown in winter',
]);

const anchors = (pairs) => Object.freeze(pairs.map((pair) => Object.freeze(pair)));

/** Species profile for one maintained plant in a central-Ohio garden. */
export const CALICO_PROFILE = Object.freeze({
  species: 'Symphyotrichum lateriflorum',
  cultivar: 'Species',
  commonName: 'calico aster',
  locale: 'central Ohio (USDA zone 6a/6b)',
  unit: 'metre',
  metresPerUnit: 1,
  architecture: Object.freeze({
    habit:
      'dome wider than tall: a fan of slender arching stems from a small caudex, each carrying one-sided sprays of small white heads on the upper side of wiry arching branches',
    hasTrunk: false,
    woody: false,
    deciduous: true,
    crownOrigin: 'persistent small caudex or short rhizomes',
    matureHeightM: 0.61,
    matureRadiusM: 0.41,
    matureCrownRadiusM: 0.05,
    modelHorizonYears: 20,
    maximumPrimaryShoots: 7,
    // Stem tips sit on the dome: tip radius as a share of the plant radius (centre to edge stem) and tip height as a share of the dome's.
    stemTipReach: Object.freeze([0.32, 0.86]),
    stemTipHeightShare: 0.9,
    leanTipDegreesCentre: 4,
    leanTopCentreDegrees: 2,
    leanTopDegrees: 5,
    leanTipDegreesEdge: 14,
    leanJitterDeg: 2,
    randomLeanMaxDeg: 2,
    shootCountAnchors: anchors([[0, 1], [1, 2.6], [2, 3.4], [3, 3.8], [5, 4.8]]),
    /** Spray length as a share of the mature spray: short on a young plant, in step with its stems. */
    sprayLengthByAge: anchors([[0, 0.3], [1, 0.5], [2, 0.72], [3, 0.88], [5, 1]]),
    spraysPerStemAnchors: anchors([[0, 0], [1, 3], [2, 5.5], [3, 10], [5, 15]]),
    heightByAgeM: anchors([[0, 0.2], [1, 0.46], [2, 0.56], [3, 0.6], [5, 0.61]]),
    spreadByAgeM: anchors([[0, 0.2], [1, 0.53], [2, 0.76], [3, 0.78], [5, 0.82]]),
    crownRadiusAnchorsM: anchors([[0, 0.01], [1, 0.03], [2, 0.04], [3, 0.045], [5, 0.05]]),
  }),
  growth: Object.freeze({ rate: 'medium; 2 to 5 years to maturity (RHS)', topGrowthAnnual: true, firstYearFlowers: false }),
  stem: Object.freeze({
    kind: 'slender brittle herbaceous stem, green to reddish brown, with lines of fine white hairs',
    baseRadiusM: Object.freeze([0.0014, 0.0022]),
    branchRadiusM: 0.0008,
    twigRadiusM: 0.00045,
    mainAxisSections: 8,
    heightShare: Object.freeze([0.9, 1]),
    // First branch at 22 percent of stem height; the top of the stem is a short upright spray.
    branchZone: Object.freeze([0.12, 0.95]),
    branchLengthM: Object.freeze([0.38, 0.1]),
    branchAngleDeg: Object.freeze([79, 50]),
    branchDroopDeg: 26,
    headsPerSpray: Object.freeze([16, 21]),
    twigsPerSpray: Object.freeze([4, 6]),
    sprayArcDeg: 55,
    bareShareAnchors: anchors([[0, 0], [1, 0.05], [2, 0.1], [3, 0.15], [5, 0.2]]),
  }),
  leaf: Object.freeze({
    arrangement: 'alternate, sessile or tapering to the stem, not clasping',
    shape: 'narrow lance, lightly toothed toward the tip, hairy midrib beneath',
    nodesPerStem: 54,
    lowerLengthM: 0.075,
    upperLengthM: 0.028,
    widthToLength: 0.17,
    sprayLeafLengthM: Object.freeze([0.06, 0.006]),
    leavesPerSpray: 7,
    retainedShare: 0.55,
    colour: 'new leaves bronze fading to medium green; bronze-brown in autumn; dead leaves dark brown',
    leafLitterDecomposition: 'slow',
  }),
  head: Object.freeze({
    kind: 'small daisy-like capitulum on the upper side of an arching branch',
    diameterM: Object.freeze([0.0105, 0.0125]),
    discDiameterM: 0.0038,
    rays: Object.freeze([8, 15]),
    raysDrawn: 17,
    rayColour: 'white',
    discColour: 'cream to light yellow, turning pink, then reddish purple to magenta',
    progression: 'green bud, opening, open, fading, seed with white pappus, dried winter head',
  }),
  flowering: Object.freeze({
    observedDisplay: 'September to October, peak late September (owner chart; Ohio iNaturalist median week 24 to 30 September)',
    openMeanDay: 252,
    openSpreadDays: 6,
    sprayStaggerDays: 8,
    openMinDay: 244,
    openMaxDay: 285,
    plantShiftDays: 5,
    openDurationDays: Object.freeze([30, 34]),
    openingDays: 3,
    fadingDays: 10,
    flowersAtAgeZero: false,
  }),
  management: Object.freeze({ maintained: true, standsThroughWinter: true, cutbackWindow: 'none; brittle stems break down in spring' }),
});
