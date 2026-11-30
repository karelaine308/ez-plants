/**
 * Published evidence behind wild bergamot, Monarda fistulosa. One scene unit
 * is one metre.
 *
 * This is the straight species as grown in a central-Ohio garden, not a named
 * cultivar. Every number below is either traceable to a source here, an owner
 * decision (29 Nov 2026) or listed in `FISTULOSA_RENDER_ASSUMPTIONS`
 * (library rule 3). Sources are the ones named in the research report for this
 * plant; entries without an address are named there without one.
 *
 * Mildew is an owner decision, not a pathology simulation: on the owner's site
 * the plant gets powdery mildew every year whatever the spacing, so the model
 * draws the late-summer foliage the Chicago Botanic Garden trial describes
 * (library rule 2 is overridden for this one look, by the owner).
 */
export const FISTULOSA_SOURCES = Object.freeze({
  missouriConservation: Object.freeze({
    title: 'Wild bergamot, Missouri Department of Conservation field guide',
    url: 'https://mdc.mo.gov/discover-nature/field-guide/wild-bergamot',
    supports:
      'Square stem; opposite, short-stalked gray-green leaves; normally one terminal flower cluster; bracts pale green or lilac-tinged, subtending leaves frequently rose-purple; blooms May to August; height to about 3 ft.',
  }),
  chicagoBotanic: Object.freeze({
    title: 'Plant Evaluation Notes 12, Monarda, Chicago Botanic Garden (1998, trial 1993 to 1996)',
    url: 'https://www.chicagobotanic.org/downloads/planteval_notes/no12_monarda.pdf',
    supports:
      'Plain M. fistulosa rated very poor for mildew: complete infection by late July to early August with partial to full defoliation, leaf spot added in late August and September; height 40 to 50 in; heads 2 to 2.5 in, light purple with colorful leafy bracts often tinted pink; bloom mid July to mid August; basal shoots plentiful and vigorous, the clump centre overcrowds and dies out after three or four years unless divided; plants cut to the ground after flowering.',
  }),
  ncState: Object.freeze({
    title: 'Monarda fistulosa, NC State Extension Plant Toolbox',
    url: 'https://plants.ces.ncsu.edu/plants/monarda-fistulosa/common-name/wild-bergamot/',
    supports:
      'Height 2 to 4 ft, width 2 to 3 ft; leaves 3 to 6 in; solitary terminal heads; fruit display August to October; leave stems standing through winter (cut to 12 to 24 in); describes the species as showing mildew resistance, which the owner overrides.',
  }),
  illinoisWildflowers: Object.freeze({
    title: 'Wild bergamot, Illinois Wildflowers',
    url: 'https://conditions.illinoiswildflowers.info/prairie/plantx/wld_bergamotx.htm',
    supports:
      'Branching frequently in the upper half; shallow rhizomes sending up several stems in a tight cluster; leaves up to 4 in by 2 in; rounded head 1 to 3 in across of lavender to pink two-lipped flowers about 1 in long opening from the centre outward; lower leaves often develop powdery mildew in rainy weather.',
  }),
  montanaState: Object.freeze({
    title: 'Wild bergamot, Montana State University (plugs from greenhouse seed)',
    supports:
      'Plugs set out from greenhouse seed do not flower in the planting year and bloom abundantly in the next two years; spreads by rhizomes. Address not given in the research report.',
  }),
  minnesotaBwsr: Object.freeze({
    title: 'Wild bergamot, Minnesota Board of Water and Soil Resources',
    supports: '20 to 50 tubular flowers per head; white coating where airflow is poor. Address not given in the research report.',
  }),
  illinoisExtension: Object.freeze({
    title: 'Monarda, University of Illinois Extension (16 Jul 2022)',
    supports: 'Mildew is common on most Monarda species and lowers the look of the plant in late summer. Address not given in the research report.',
  }),
  wildflowerCenter: Object.freeze({
    title: 'Monarda fistulosa, Lady Bird Johnson Wildflower Center',
    supports:
      'Four brown nutlets per flower; open-branched stems; up to about 5 ft in the wild. Address not given in the research report.',
  }),
  marylandExtension: Object.freeze({
    title: 'Wild bergamot, University of Maryland Extension',
    supports: 'Clump-forming ("will not run over your garden"); bloom July to August; seed heads inspire leaving it standing. Address not given in the research report.',
  }),
  inatOhioBloom: Object.freeze({
    title: 'iNaturalist, Ohio, wild bergamot, flowering weekly counts (628 observations, all years; 198 in 2021 to 2025)',
    url: 'https://api.inaturalist.org/v1/observations/histogram?taxon_id=85320&place_id=31&term_id=12&term_value_id=13&date_field=observed&interval=week_of_year',
    supports:
      'Peak week 28 (9 to 15 July), 5 to 10 percent cumulative by week 26, 90 percent by week 32 (6 to 12 August); no later shift in 2021 to 2025. Query built from the taxon, place and annotation ids in the research report.',
  }),
  inatPhotographs: Object.freeze({
    title: 'iNaturalist photographs listed in the research report (observation numbers 300456925, 559889933, 228762212, 408317153, 602901470, 631428171, 614545863, 593408963, 713334788, 629958056, 52973901)',
    supports:
      'Clump proportions (width at head height about 0.7 of height, base about 0.25, head zone from about 0.35 of height up); late-summer thin foliage with bare lower stems and yellow-mottled leaves; thin pale-tan stems with round brown ring-of-tubes seed heads standing in December to February; green low leaves in late November; opposite-leaved shoots through litter from late March to mid April. Observation pages were blocked to the research agent; only the image files were seen.',
  }),
  ownerDecisions: Object.freeze({
    title: 'Owner modelling decisions, 29 Nov 2026 (modeling-decisions.md)',
    supports:
      'Mean height 3 ft 6 in (1.07 m) at age 5 on the peak day; width 2 ft 6 in at head height; stems by age 1 / 6-10 / 10-15 / 12-18 / 15-20 held from age 4; about 3 heads per stem; age 0 one unbranched stem with two or three leaf pairs and no flowers; stems straight at ages 0 and 1, fanning and leaning slightly after; peak age 3 on day 195; mildew every year from late July; division at age 4 so no dying centre; winter stems and round brown seed heads stand, leaves lie as slow litter, low green leaves until late November, spring shoots late March to mid April; no tidying.',
  }),
});

/** Numbers the renderer needs that no source above states. */
export const FISTULOSA_RENDER_ASSUMPTIONS = Object.freeze([
  'stems per clump by age are an owner decision (29 Nov 2026, unsourced): 1 at age 0, 6 to 10 at age 1, 10 to 15 at age 2, 12 to 18 at age 3, 15 to 20 from age 4 (held: the owner divides at age 4, so no dying centre is modelled); each seed draws one position within every range, so the count never falls with age',
  'heads per stem are 3 to 4 (owner, peak abundance, 29 Nov 2026): one terminal head plus two or three side heads on branches in the upper part of the plant, held out toward the outside of the clump so they show from every side; every stem flowers from age 1; the first two side heads are on every stem from age 1 and the third is added on half the stems by age 3 (30 percent at age 2), so a stem carries 3 at age 1 and about 3.5 from age 3; this gives about 24 heads per plant at age 1, about 53 at age 3 and about 62 at age 5 (median over seeds)',
  'height by age (0.30, 0.85, 1.00, 1.05, 1.07 m at ages 0 to 5) is assumed except the mature 1.07 m, the owner decision (3 ft 6 in at age 5 on the peak day); the tallest stems set the plant height; width at head height by age (0.10, 0.26, 0.47, 0.66, 0.78 m, taken from what the model produces across seeds, measured as the mean width seen from 12 directions) is assumed except the mature 0.76 m (owner decision, 2 ft 6 in); no source gives either below the mature figure and the owner has no measurements of her own young plants',
  'stems rise from points scattered over an uneven, lobed rhizome patch (owner by-eye review 1, 29 Nov 2026): the outline is four seeded harmonics, so no two seeds share it and none is a circle; the patch radius is 0.02 m at age 0, 0.07 at age 1 (a tight cluster), 0.095 at age 2 and 0.16 m mean at age 5, scaled by the outline; the base is then about as wide as the leafy body; stems stand straight at ages 0 and 1, then each leans in its own outward direction, up to about 20 degrees at the clump edge and 2 degrees at the centre, easing toward 11 degrees near the top, plus an individual random lean of up to 2 degrees; this fans the clump to about 0.7 of its height at head height; the lean and patch numbers are assumed, tuned to the owner width of 2 ft 6 in',
  'the main stem is square (Missouri Department of Conservation), about 5 to 8 mm across at the base and 2 mm near the top, drawn as a four-sided tube; light green with a reddish brown tint, going purple-red from late August and tan when dry; widths and colours are assumed',
  'stem leaves are opposite pairs, each pair turned 90 degrees from the one below (the usual arrangement for the mint family, from the research report), 15 pairs on a full stem, crowded in the lower and middle body, running up to just below the head (about 0.93 of the stem) and getting smaller toward the top, so there is no long bare stalk (owner, by-eye review 4, replacing the earlier bare head zone; research photograph 300456925: heads spread over a leafy mound); blade 9 cm long and about half as wide low on the stem and 5 cm near the top (research: 3 to 4 in, NC State 3 to 6 in, Illinois Wildflowers up to 4 by 2 in), ovate-lanceolate and serrated, short petiole; pair count, leaf size by height and the 30 to 60 degree upward angle, drooping toward the lower stem, are assumed',
  'a young plant has fewer pairs (3 at age 0, 11 at age 1, 15 from age 2); the age 0 stem carries three pairs (owner: two or three) and no branches',
  'each side head sits at the tip of a branch from the upper half of the stem (research: branching frequently in the upper half; the owner sets side branches from about half the stem height), starting from the nodes nearest 0.8, 0.62 and 0.45 of the stem (the research says upper half; the lowest is just under half), 7 to 28 cm long (the lowest longest), held 30 to 50 degrees from the stem, with two small pairs of leaves on it, about 4 cm near its base and 3 cm just under the head; lengths and angles are assumed, matched by eye to nothing (no photograph measures them)',
  'the head is a shaggy crown 5.08 to 6.35 cm (2 to 2.5 in, Chicago Botanic Garden trial) across when open, the width of the drawn tube crown, and about 3.5 cm tall (owner, by-eye review 2: a green calyx ball with many long slender lilac tubes splaying up and out, widest at the top, ragged and airy, hooded upper lips with thin stamens, a short curled lower lip, a few pale green bracts curving out and down; owner: 1.5 to 2.5 in; research: 2 to 2.5 in in the Chicago trial, 1 to 3 in Illinois Wildflowers) of lavender to pink-lilac tubular two-lipped flowers drawn as 22 crossed alpha-cut cards in three tiers, each carrying a generated plate of three curved tubes, so about 66 tube images in the crown (the sources say 20 to 50), sitting directly on the end of its stem or branch with its bract ring around the join, and a round seed ball (about 3.4 cm across, a little wider than tall, 1.3 in; owner by-eye review 3 and her photograph) standing straight on the stem tip, its whole surface a honeycomb of short hollow calyx tubes (a painted texture) with fine pale bristle tips for a fuzzy outline, grey-brown to dark brown and greyer in winter, that shows only at the seed and winter stages, with a ring of six pale green, pink-tinged bracts beneath it; the flower plate, bract size and colours are estimates',
  'bloom runs from early July to mid September (owner, "bloom season revised" and "peak abundance", 29 Nov 2026: peak means fully in bloom, at least 9 in 10 heads fully open on 15 July; the owner chart still says July to August); no source gives the order in which one stem opens its heads or the open period of a head, so the stagger is assumed and made without adding heads: terminal heads open between 2 and about 10 July (centred on 4 July), side heads 0.5 to 1 day later plus up to 2.5 days, so nearly the whole clump is open from about 8 July to 25 July; the tail comes from a fixed 7 percent of side heads (about 5 percent of all heads) that open 14 to 58 days later, no stem is late as a whole, and from open periods of 26 to 46 days; on 15 August about 13 of 53 heads (age 3) are still fresh, on 1 September about 2, and the last open by 20 September',
  'a spent head does not jump from lilac to brown: it fades for 12 to 16 days (owner; research photograph 559889933, 30 August 2025, pale faded and white-lilac heads), washed out to white-lilac (the instance tint brightens the lilac), its tubes thinning and drooping in to 55 percent of their spread, and only then turns into the brown seed ball; a faded head is not an open flower (`visibleFlowers` excludes it) but is counted in `visibleHeads` and in `visibleFadedHeads`; on 15 August a clump of 45 heads is about 6 fresh, 22 faded and 12 brown, with a few late buds; by mid September it is mostly brown',
  'buds are visible from 22 June (late June is the first buds; Ohio observations put only a few percent of records before 1 July); a spent head keeps a round brown seed head 3 to 5 cm across, a ring of hollow calyx tubes around a ball (research: photograph 614545863), and every head is kept through winter apart from a seeded share that weathers off by March',
  'the mildew look is an owner decision, drawn from 20 July: a grey-white cast spreads over the leaves, lowest first; the lowest leaves yellow and drop between 22 July and early September in a patchy seeded order, so August is patchy and September sparse; about 35 percent of the stem is bare by 31 August and about 60 percent by 30 September; the upper leaves colour yellow-brown from 20 September and drop between 1 October and 15 November; the date steps and bare shares are assumed, shaped by the Chicago trial and the Ohio photographs, and spacing does not change it (owner)',
  'no leaves cling through winter (the winter photographs show bare stems); every fallen leaf lies flat inside the plant spread and stays as litter until new growth covers it over the two weeks after 1 April emergence; litter decomposition is assumed slow (leafLitterDecomposition: slow), the research gives no speed',
  'low green leaves: from 1 September a few short non-flowering shoots of small oval leaf pairs (4 to 6 cm) grow around the crown and stay green until 20 November, then are gone (owner: low green leaves until late November, then none; research photograph 593408963); they do not carry into spring',
  'stems stand through winter and break down in a seeded order between 10 March and 30 March as the shoots come up; this is breakdown, not a cleanup, and the dates are assumed (no source dates collapse); emergence is 1 April (late March to mid April, owner and research), stems reach full height on 5 July (assumed)',
  'colours are estimates from the photographs described in the research report, not measurements: grey-green leaves, lavender flowers, pale green and pink bracts, brown seed heads, tan winter stems',
]);

/** Species profile for one maintained plant in a central-Ohio garden. */
export const FISTULOSA_PROFILE = Object.freeze({
  species: 'Monarda fistulosa',
  cultivar: 'Species',
  commonName: 'Wild bergamot',
  locale: 'central Ohio (USDA zone 6a/6b)',
  unit: 'metre',
  metresPerUnit: 1,
  architecture: Object.freeze({
    habit:
      'rhizomatous clump of square, leafy stems from a tight crown, standing straight up in the first two years and fanning and leaning slightly after, branching in the upper half so each stem carries a terminal head of lavender tubular flowers and one to three side heads',
    hasTrunk: false,
    woody: false,
    deciduous: true,
    crownOrigin: 'persistent rhizomatous basal crown, divided by the owner at age 4',
    // 3 ft 6 in (owner decision, 29 Nov 2026); sources 2 to 4 ft.
    matureHeightM: 1.07,
    // 2 ft 6 in wide at head height: owner decision, 29 Nov 2026.
    matureRadiusM: 0.38,
    matureCrownRadiusM: 0.19,
    modelHorizonYears: 20,
    maximumPrimaryShoots: 20,
    // Each stem leans outward in its own direction, tip tangent off vertical.
    leanTipDegreesCentre: 2,
    leanTopCentreDegrees: 1,
    leanTopDegrees: 11,
    leanTipDegreesEdge: 20,
    leanJitterDeg: 2,
    randomLeanMaxDeg: 2,
    // Share of the full lean a cohort shows by age: straight at ages 0 and 1.
    leanScaleAnchors: Object.freeze([
      Object.freeze([0, 0]),
      Object.freeze([1, 0.1]),
      Object.freeze([2, 0.6]),
      Object.freeze([3, 0.9]),
      Object.freeze([4, 1]),
      Object.freeze([5, 1]),
    ]),
    // Owner ranges of stems per age; one seeded position within each.
    shootCountRanges: Object.freeze([
      Object.freeze([0, 1, 1]),
      Object.freeze([1, 6, 10]),
      Object.freeze([2, 10, 15]),
      Object.freeze([3, 12, 18]),
      Object.freeze([4, 15, 20]),
      Object.freeze([5, 15, 20]),
    ]),
    // Chance a stem has its third side head; the first two are certain from age 1 (3 to 4 heads per stem).
    extraSideHeadChanceAnchors: Object.freeze([
      Object.freeze([0, 0]),
      Object.freeze([1, 0]),
      Object.freeze([2, 0.3]),
      Object.freeze([3, 0.5]),
      Object.freeze([5, 0.5]),
    ]),
    basalLeafCountAnchors: Object.freeze([
      Object.freeze([0, 4]),
      Object.freeze([1, 6]),
      Object.freeze([2, 8]),
      Object.freeze([3, 10]),
      Object.freeze([5, 12]),
    ]),
    crownRadiusAnchorsM: Object.freeze([
      Object.freeze([0, 0.02]),
      Object.freeze([1, 0.085]),
      Object.freeze([2, 0.118]),
      Object.freeze([3, 0.16]),
      Object.freeze([4, 0.18]),
      Object.freeze([5, 0.19]),
    ]),
    // Share of the mature stem height reached, by age.
    stemHeightScaleAnchors: Object.freeze([
      Object.freeze([0, 0.29]),
      Object.freeze([1, 0.8]),
      Object.freeze([2, 0.95]),
      Object.freeze([3, 0.99]),
      Object.freeze([4, 1]),
      Object.freeze([5, 1]),
    ]),
    heightByAgeM: Object.freeze([
      Object.freeze([0, 0.3]),
      Object.freeze([1, 0.85]),
      Object.freeze([2, 1.0]),
      Object.freeze([3, 1.05]),
      Object.freeze([5, 1.07]),
    ]),
    spreadByAgeM: Object.freeze([
      Object.freeze([0, 0.1]),
      Object.freeze([1, 0.26]),
      Object.freeze([2, 0.47]),
      Object.freeze([3, 0.66]),
      Object.freeze([5, 0.78]),
    ]),
  }),
  growth: Object.freeze({
    rate: 'fast; takes off in its second season, then a full clump from age 2 to 3',
    topGrowthAnnual: true,
    firstYearFlowers: false,
  }),
  stem: Object.freeze({
    kind: 'annual herbaceous flowering stem, square, light green to reddish brown, branching in the upper half',
    // Longest stem before lean; per-stem share below.
    stemMaxHeightM: 1.07,
    heightShare: Object.freeze([0.82, 1]),
    baseRadiusM: Object.freeze([0.0028, 0.004]),
    branchRadiusM: 0.0016,
    mainAxisSections: 8,
    // Branches leave the stem between these shares of its height.
    branchZone: Object.freeze([0.45, 0.8]),
    branchLengthM: Object.freeze([0.08, 0.21]),
    branchAngleDeg: Object.freeze([30, 44]),
    sideSlotsPerStem: 3,
    // The terminal head sits this far above the stem tip.
    headLiftM: 0.02,
  }),
  leaf: Object.freeze({
    arrangement: 'opposite pairs, each pair turned 90 degrees from the last, short-stalked',
    shape: 'ovate-lanceolate, toothed, aromatic, grey-green',
    pairsByAge: Object.freeze([
      Object.freeze([0, 3]),
      Object.freeze([1, 11]),
      Object.freeze([2, 15]),
      Object.freeze([5, 15]),
    ]),
    lowerLengthM: 0.1,
    upperLengthM: 0.055,
    widthToLength: 0.5,
    branchLeafLengthM: 0.04,
    ageScaleAnchors: Object.freeze([
      Object.freeze([0, 0.75]),
      Object.freeze([1, 0.9]),
      Object.freeze([2, 1]),
      Object.freeze([5, 1]),
    ]),
    basalLengthM: 0.05,
    litterScale: 0.95,
    colour: 'grey-green; a pale grey-white cast from late July; yellowing as the lower leaves drop',
    persistentThroughWinter: false,
    // ASSUMPTION: fallen leaves decompose slowly, so litter lies on the ground
    // until new growth covers it. 'fast' drops the litter in autumn.
    leafLitterDecomposition: 'slow',
  }),
  head: Object.freeze({
    kind: 'verticillaster: a dome of tubular two-lipped flowers over a ring of leafy bracts',
    // Open crown width, 2 to 2.5 in (Chicago Botanic Garden trial, owner by-eye review 5).
    diameterM: Object.freeze([0.0508, 0.0635]),
    // Width of the unit geometry's tube crown (a test measures it), so a head's drawn width is diameterM.
    crownUnitDiameterM: 0.0891,
    flowersPerHead: Object.freeze([20, 50]),
    flowerColour: 'lavender to pale pink-lilac',
    bractColour: 'pale green, often pink-tinged',
    seedHeadColour: 'dark brown to tan, round, a ring of hollow calyx tubes',
    progression:
      'green bud in its bracts, lavender flowers opening from the centre outward, flowers falling, round brown seed head standing through winter',
  }),
  flowering: Object.freeze({
    observedDisplay:
      'early July to mid September, peak 14 July (owner, revised 29 Nov 2026; Ohio iNaturalist peak week 9 to 15 July, records to about week 36; the owner chart still says July to August)',
    openDurationDays: Object.freeze([26, 46]),
    stemsFlowerInCurrentSeason: true,
    flowersFirstYear: false,
    flowersAtAgeZero: false,
  }),
  management: Object.freeze({
    maintained: true,
    standsThroughWinter: true,
    // Owner never tidies; stems break down as spring growth comes up.
    cutbackWindow: 'none; stems break down in spring',
    divisionAgeYears: 4,
  }),
});
