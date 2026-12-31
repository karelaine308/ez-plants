import {
  Blackcurrant,
  CARDINALIS_PROFILE,
  CARDINALIS_SOURCES,
  CALICO_PROFILE,
  LAEVE_PROFILE,
  LAEVE_SOURCES,
  CALICO_SOURCES,
  SIPHILITICA_PROFILE,
  SIPHILITICA_SOURCES,
  Cherrylaurel,
  Echinacea,
  Eutrochium,
  Forsythia,
  HAMELN_PROFILE,
  HAMELN_SOURCES,
  HIDCOTE_PROFILE,
  HIDCOTE_SOURCES,
  HELIANTHOIDES_PROFILE,
  HELIANTHOIDES_SOURCES,
  Heliopsis,
  Hydrangea,
  Lateriflorum,
  Lavender,
  Lobelia,
  LobeliaSiphilitica,
  Verbena,
  STRICTA_PROFILE,
  STRICTA_SOURCES,
  LIMELIGHT_PROFILE,
  LIMELIGHT_SOURCES,
  FISTULOSA_PROFILE,
  FISTULOSA_SOURCES,
  AUREA_PROFILE,
  AUREA_SOURCES,
  Allium,
  CERNUUM_PROFILE,
  CERNUUM_SOURCES,
  Antennaria,
  NEGLECTA_PROFILE,
  NEGLECTA_SOURCES,
  Phlox,
  SUBULATA_PROFILE,
  SUBULATA_SOURCES,
  LYNWOOD_PROFILE,
  LYNWOOD_SOURCES,
  MALEPARTUS_PROFILE,
  MALEPARTUS_SOURCES,
  Miscanthus,
  Monarda,
  Packera,
  Heuchera,
  AMERICANA_PROFILE,
  AMERICANA_SOURCES,
  MACULATUM_PROFILE,
  MACULATUM_SOURCES,
  MAGNUS_PROFILE,
  MAGNUS_SOURCES,
  NEMORALIS_PROFILE,
  NEMORALIS_SOURCES,
  NOVAE_ANGLIAE_PROFILE,
  NOVAE_ANGLIAE_SOURCES,
  PINNATA_PROFILE,
  PINNATA_SOURCES,
  DIPHYLLUM_PROFILE,
  DIPHYLLUM_SOURCES,
  Stylophorum,
  Coreopsis,
  LANCEOLATA_PROFILE,
  LANCEOLATA_SOURCES,
  Pennisetum,
  Pycnanthemum,
  Ratibida,
  FULGIDA_PROFILE,
  FULGIDA_SOURCES,
  Fulgida,
  HIRTA_PROFILE,
  HIRTA_SOURCES,
  Rudbeckia,
  ROTUNDIFOLIA_PROFILE,
  ROTUNDIFOLIA_SOURCES,
  SCOPARIUM_PROFILE,
  SCOPARIUM_SOURCES,
  Schizachyrium,
  Solidago,
  SMARAGD_PROFILE,
  SMARAGD_SOURCES,
  Symphyotrichum,
  TENUIFOLIUM_PROFILE,
  TENUIFOLIUM_SOURCES,
  TISEL_PROFILE,
  TISEL_SOURCES,
  Thuja,
  TreePreset,
} from '@detoix/ez-plants';
import { getBarkMaps, getLeafMap, LeafType } from './textures';

// EZ-Tree v2 expresses textureScale.x per unit of branch radius. The shrub
// models are expressed in metres, so this is the Bark001 calibration in metre
// units.
const BARK_WRAPS_PER_METRE_RADIUS = 250;

/**
 * Reuse EZ-Tree's shrub bark contract directly: a preset selects the bark
 * texture set, tint, shading and longitudinal UV scale, and only the
 * circumferential scale is converted from generic Tree units to metres.
 */
function shrubBark(presetName) {
  const bark = structuredClone(TreePreset[presetName].bark);
  bark.textureScale.x = BARK_WRAPS_PER_METRE_RADIUS;
  bark.maps = getBarkMaps(bark.type);
  return bark;
}

/**
 * Build the camera review poses for a plant from its own size, so a 1.3 m
 * currant and a 2.3 m forsythia are both framed correctly without hand-tuned
 * numbers per species.
 */
function reviewViews({ heightM, radiusM }) {
  const eye = heightM * 0.62;
  const target = heightM * 0.52;
  const distance = Math.max(heightM * 1.9, radiusM * 3.4);
  return Object.freeze({
    front: { position: [0, eye, distance], target: [0, target, 0] },
    'three-quarter': {
      position: [distance * 0.72, eye * 1.1, distance * 0.72],
      target: [0, target, 0],
    },
    side: { position: [distance, eye, 0], target: [0, target, 0] },
    top: {
      position: [0.01, heightM * 2.3, 0.01],
      target: [0, target * 0.8, 0],
      up: [0, 0, -1],
    },
    'close-up': {
      position: [distance * 0.42, eye * 0.86, distance * 0.42],
      target: [0, target * 1.05, 0],
    },
  });
}

/**
 * Every plant in the library declares the same descriptor shape, which is what
 * lets one demo page, one control panel and one React component drive all of
 * them. Species-specific knowledge lives here, not in the UI.
 */
export const PLANTS = Object.freeze({
  blackcurrant: Object.freeze({
    id: 'blackcurrant',
    label: 'Blackcurrant',
    labelPl: 'Porzeczka czarna',
    cultivar: 'Tisel',
    species: TISEL_PROFILE.species,
    kicker: 'Garden digital twin · proof 01',
    profile: TISEL_PROFILE,
    sources: TISEL_SOURCES,
    defaults: Object.freeze({ age: 4, day: 175 }),
    maxYears: 50,
    size: Object.freeze({
      heightM: TISEL_PROFILE.architecture.matureHeightM,
      radiusM: TISEL_PROFILE.architecture.matureRadiusM,
    }),
    bedRadiusM: 0.68,
    // The phenology axis this plant is scrubbed along, beyond age and day.
    profileControl: Object.freeze({
      key: 'trialYear',
      label: 'Trial year',
      options: Object.freeze([
        ['mean', 'Mean'],
        ['2022', '2022'],
        ['2023', '2023'],
        ['2024', '2024'],
      ]),
    }),
    seasons: Object.freeze([
      { label: 'Dormant', day: 30 },
      { label: 'Budbreak', day: 88 },
      { label: 'Flower', day: 112 },
      { label: 'Green fruit', day: 145 },
      { label: 'Ripe', day: 175 },
      { label: 'Autumn', day: 288 },
    ]),
    stats: Object.freeze([
      { key: 'visibleCanes', label: 'Canes' },
      { key: 'visibleLeaves', label: 'Leaves' },
      { key: 'visibleFlowers', label: 'Flowers' },
      { key: 'visibleGreenBerries', label: 'Green fruit' },
      { key: 'visibleRipeBerries', label: 'Ripe fruit' },
    ]),
    yieldLine: Object.freeze({
      label: 'Source-calibrated crop remaining',
      key: 'estimatedYieldKg',
      unit: 'kg',
      note: 'Berry meshes are a representative visual sample, not one sphere per berry in the crop estimate.',
    }),
    actions: Object.freeze([
      { id: 'prune', label: 'Prune oldest' },
      { id: 'harvest', label: 'Harvest ripe' },
    ]),
    modelNote:
      '<strong>50 years ≠ one immortal bush.</strong> After year 15 the view represents replacement cycles rather than one continuously ageing plant. These are visual hypotheses, not yield forecasts.',
    create(state) {
      return new Blackcurrant({
        cultivar: 'Tisel',
        seed: state.seed ?? 24051987,
        // Lets the field page switch the wind off; it is the most expensive
        // per-vertex work in the scene, so it has to be measurable.
        leafWind: state.leafWind,
        ageYears: state.age,
        dayOfYear: state.day,
        trialYear: state.phenologyProfile,
        assets: {
          bark: shrubBark('Bush 1'),
          leaf: {
            tint: 0xffffff,
            alphaTest: 0.5,
            roundedNormals: true,
          },
        },
      });
    },
  }),

  forsythia: Object.freeze({
    id: 'forsythia',
    label: 'Forsythia',
    labelPl: 'Forsycja pośrednia',
    cultivar: 'Lynwood',
    species: LYNWOOD_PROFILE.species,
    kicker: 'Garden digital twin · proof 02',
    profile: LYNWOOD_PROFILE,
    sources: LYNWOOD_SOURCES,
    // Default to the flowering peak: it is the whole point of the plant.
    defaults: Object.freeze({ age: 6, day: 96 }),
    maxYears: 50,
    size: Object.freeze({
      heightM: LYNWOOD_PROFILE.architecture.matureHeightM,
      radiusM: LYNWOOD_PROFILE.architecture.matureRadiusM,
    }),
    bedRadiusM: 1.05,
    profileControl: Object.freeze({
      key: 'region',
      label: 'Region',
      options: Object.freeze([
        ['central', 'Central PL'],
        ['northeast', 'NE PL'],
        ['early', 'Mild yr'],
        ['late', 'Cold yr'],
      ]),
    }),
    seasons: Object.freeze([
      { label: 'Dormant', day: 30 },
      { label: 'Buds', day: 76 },
      { label: 'Bloom', day: 96 },
      { label: 'Leaf-out', day: 115 },
      { label: 'Summer', day: 200 },
      { label: 'Autumn', day: 295 },
    ]),
    stats: Object.freeze([
      { key: 'visibleCanes', label: 'Canes' },
      { key: 'visibleLeaves', label: 'Leaves' },
      { key: 'visibleFlowers', label: 'Open flowers' },
      { key: 'visibleFlowerBuds', label: 'Flower buds' },
      { key: 'visibleCapsules', label: 'Capsules' },
    ]),
    // Forsythia has no crop. The headline number is the plant's own size.
    yieldLine: Object.freeze({
      label: 'Modelled height × spread',
      key: 'dimensions',
      unit: 'm',
      format: (value) =>
        value
          ? `${value.heightM.toFixed(2)} × ${value.spreadM.toFixed(2)} m`
          : '—',
      note: 'Fruit is a dry, non-ornamental capsule. This clone is thrum-eyed, so an isolated plant sets almost no seed.',
    }),
    actions: Object.freeze([{ id: 'prune', label: 'Prune after flowering' }]),
    modelNote:
      '<strong>Flowers open on bare, one- and two-year-old wood before any leaf.</strong> The oldest canes are renewed automatically after the display; pruning after mid-July removes the wood carrying next spring&rsquo;s flowers.',
    create(state) {
      return new Forsythia({
        cultivar: 'Lynwood',
        seed: state.seed ?? 19460412,
        // Lets the field page switch the wind off; it is the most expensive
        // per-vertex work in the scene, so it has to be measurable.
        leafWind: state.leafWind,
        ageYears: state.age,
        dayOfYear: state.day,
        region: state.phenologyProfile,
        assets: {
          // Bush 3 is EZ-Tree's coarser, greyer shrub bark, which suits
          // forsythia's lenticel-dotted stems better than the currant's.
          bark: shrubBark('Bush 3'),
          leaf: {
            tint: 0xffffff,
            alphaTest: 0.5,
            roundedNormals: true,
          },
        },
      });
    },
  }),

  hydrangea: Object.freeze({
    id: 'hydrangea',
    label: 'Hydrangea',
    labelPl: 'Hortensja bukietowa',
    cultivar: 'Limelight',
    species: LIMELIGHT_PROFILE.species,
    kicker: 'Garden digital twin · proof 03',
    profile: LIMELIGHT_PROFILE,
    sources: LIMELIGHT_SOURCES,
    defaults: Object.freeze({ age: 6, day: 230 }),
    maxYears: 30,
    size: Object.freeze({
      heightM: LIMELIGHT_PROFILE.architecture.matureHeightM,
      radiusM: LIMELIGHT_PROFILE.architecture.matureRadiusM,
    }),
    bedRadiusM: 1.16,
    profileControl: Object.freeze({
      key: 'seasonProfile',
      label: 'Season timing',
      options: Object.freeze([
        ['typical', 'Typical'],
        ['early', 'Early'],
        ['late', 'Late'],
      ]),
    }),
    seasons: Object.freeze([
      { label: 'Winter heads', day: 30 },
      { label: 'Leaf-out', day: 112 },
      { label: 'Green buds', day: 181 },
      { label: 'Lime', day: 205 },
      { label: 'Cream', day: 230 },
      { label: 'Pink', day: 263 },
      { label: 'Dry', day: 300 },
    ]),
    stats: Object.freeze([
      { key: 'visibleCanes', label: 'Framework stems' },
      { key: 'visibleLeaves', label: 'Leaves' },
      { key: 'visiblePanicles', label: 'Panicles' },
      { key: 'visibleDryPanicles', label: 'Dry heads' },
    ]),
    yieldLine: Object.freeze({
      label: 'Modelled height × spread',
      key: 'dimensions',
      unit: 'm',
      format: (value) =>
        value
          ? `${value.heightM.toFixed(2)} × ${value.spreadM.toFixed(2)} m`
          : '—',
      note: 'Each panicle is one representative branched head. Its visible florets sample a biological total reported at 850–1,200 per head.',
    }),
    // Medium pruning drives the modelled plant. A public care event is
    // omitted until the shared UI can represent current-shoot cutback without
    // mislabelling it as blackcurrant-style whole-cane renewal.
    actions: Object.freeze([]),
    modelNote:
      '<strong>Flowers form at the tips of shoots grown this season.</strong> Lime heads open from the base upward, pass through cream and dusty pink, then persist tan on bare winter stems. The plant is medium-pruned before growth, which keeps the heads large and the outer shoots upright.',
    create(state) {
      return new Hydrangea({
        cultivar: 'Limelight',
        seed: state.seed ?? 1986,
        // Lets the field page switch the wind off; it is the most expensive
        // per-vertex work in the scene, so it has to be measurable.
        leafWind: state.leafWind,
        maxYears: 30,
        ageYears: state.age,
        dayOfYear: state.day,
        seasonProfile: state.phenologyProfile,
        assets: {
          bark: shrubBark('Bush 3'),
          leaf: {
            tint: 0xffffff,
            alphaTest: 0.5,
            roundedNormals: true,
          },
        },
      });
    },
  }),

  miscanthus: Object.freeze({
    id: 'miscanthus',
    label: 'Miscanthus',
    labelPl: 'Miskant chinski',
    cultivar: 'Malepartus',
    species: MALEPARTUS_PROFILE.species,
    kicker: 'Garden digital twin \u00b7 proof 04',
    profile: MALEPARTUS_PROFILE,
    sources: MALEPARTUS_SOURCES,
    // Late September: plumes fully fluffed and just starting to silver, over
    // foliage that has begun to turn. The cultivar at its best.
    defaults: Object.freeze({ age: 6, day: 250 }),
    maxYears: 25,
    size: Object.freeze({
      heightM: MALEPARTUS_PROFILE.architecture.matureHeightM,
      radiusM: MALEPARTUS_PROFILE.architecture.matureRadiusM,
    }),
    bedRadiusM: 0.78,
    profileControl: Object.freeze({
      key: 'seasonProfile',
      label: 'Season timing',
      options: Object.freeze([
        ['typical', 'Typical'],
        ['early', 'Early'],
        ['late', 'Late'],
      ]),
    }),
    seasons: Object.freeze([
      { label: 'Winter stand', day: 20 },
      { label: 'Cut back', day: 78 },
      { label: 'Bare crown', day: 104 },
      { label: 'Emerging', day: 135 },
      { label: 'Summer', day: 200 },
      { label: 'Heading', day: 228 },
      { label: 'Plumes', day: 250 },
      { label: 'Silver', day: 290 },
    ]),
    stats: Object.freeze([
      { key: 'visibleCulms', label: 'Culms' },
      { key: 'visibleBlades', label: 'Blades' },
      { key: 'visiblePlumes', label: 'Plumes' },
      { key: 'standingDeadCulms', label: 'Last year' },
    ]),
    yieldLine: Object.freeze({
      label: 'Modelled height \u00d7 spread',
      key: 'dimensions',
      unit: 'm',
      format: (value) =>
        value
          ? `${value.heightM.toFixed(2)} \u00d7 ${value.spreadM.toFixed(2)} m`
          : '\u2014',
      note: 'The clump is a bounded 118-tiller sample of one that really carries hundreds, and each plume samples its silky spikelet hairs.',
    }),
    // The single annual cut is part of the calendar, not an event: there is nothing
    // selective to prune on a grass.
    actions: Object.freeze([]),
    modelNote:
      '<strong>Nothing here is woody, and nothing above the crown is older than one season.</strong> A C4 grass waits for warm soil, so the clump is still bare in April, then builds to 2\u00a0m by August and stands dry all winter. The clump is cut to 10&nbsp;cm in the March window and divided regularly, so its centre stays full.',
    create(state) {
      return new Miscanthus({
        cultivar: 'Malepartus',
        seed: state.seed ?? 19130212,
        // Lets the field page switch the wind off; it is the most expensive
        // per-vertex work in the scene, so it has to be measurable.
        leafWind: state.leafWind,
        maxYears: 25,
        ageYears: state.age,
        dayOfYear: state.day,
        seasonProfile: state.phenologyProfile,
        // A grass needs no bark or leaf plate: culms, blades and plumes are
        // all geometry with baked vertex colours, so this plant ships with no
        // texture files. It generates one small map itself — the strip that
        // lights the white midribs — and owns its disposal.
      });
    },
  }),

  pennisetum: Object.freeze({
    id: 'pennisetum',
    label: 'Fountain grass',
    labelPl: 'Rozplenica japońska',
    cultivar: 'Hameln',
    species: HAMELN_PROFILE.species,
    kicker: 'Garden digital twin · proof 05',
    profile: HAMELN_PROFILE,
    sources: HAMELN_SOURCES,
    // Mid-August: the compact fountain is deep green and its cream brushes
    // are fully expanded, before autumn colour begins.
    defaults: Object.freeze({ age: 5, day: 230 }),
    maxYears: 20,
    size: Object.freeze({
      heightM: HAMELN_PROFILE.architecture.matureHeightM,
      radiusM: HAMELN_PROFILE.architecture.matureRadiusM,
    }),
    bedRadiusM: 0.56,
    profileControl: Object.freeze({
      key: 'seasonProfile',
      label: 'Season timing',
      options: Object.freeze([
        ['typical', 'Typical'],
        ['early', 'Early'],
        ['late', 'Late'],
      ]),
    }),
    seasons: Object.freeze([
      { label: 'Winter stand', day: 25 },
      { label: 'Cut back', day: 88 },
      { label: 'Bare crown', day: 105 },
      { label: 'Emerging', day: 125 },
      { label: 'Green fountain', day: 185 },
      { label: 'Heading', day: 210 },
      { label: 'Cream brushes', day: 230 },
      { label: 'Autumn', day: 285 },
    ]),
    stats: Object.freeze([
      { key: 'visibleCulms', label: 'Culms' },
      { key: 'visibleBlades', label: 'Blades' },
      { key: 'visiblePanicles', label: 'Bottlebrush heads' },
      { key: 'standingDeadCulms', label: 'Last year' },
    ]),
    yieldLine: Object.freeze({
      label: 'Modelled height × spread',
      key: 'dimensions',
      unit: 'm',
      format: (value) =>
        value
          ? `${value.heightM.toFixed(2)} × ${value.spreadM.toFixed(2)} m`
          : '—',
      note: 'The renderer samples a biologically denser crown with 140 stable tiller sites; bristles are carried by a procedural alpha plate.',
    }),
    actions: Object.freeze([]),
    modelNote:
      '<strong>A compact, non-woody warm-season fountain.</strong> Narrow blades build a dense dome from the crown; short cream bottlebrush heads appear from late July, then mature pink-beige to grey-brown. The dry clump stands through winter and is cut to about 8&nbsp;cm in early spring.',
    create(state) {
      return new Pennisetum({
        cultivar: 'Hameln',
        seed: state.seed ?? 1964,
        leafWind: state.leafWind,
        maxYears: 20,
        ageYears: state.age,
        dayOfYear: state.day,
        seasonProfile: state.phenologyProfile,
      });
    },
  }),
  lavender: Object.freeze({
    id: 'lavender',
    label: 'Lavender',
    labelPl: 'Lawenda w\u0105skolistna',
    cultivar: 'Hidcote',
    species: HIDCOTE_PROFILE.species,
    kicker: 'Garden digital twin \u00b7 proof 06',
    profile: HIDCOTE_PROFILE,
    sources: HIDCOTE_SOURCES,
    // Early July: the whole plant in flower, which is the eight weeks a
    // lavender is grown for.
    defaults: Object.freeze({ age: 4, day: 190 }),
    maxYears: HIDCOTE_PROFILE.architecture.modelHorizonYears,
    size: Object.freeze({
      heightM: HIDCOTE_PROFILE.architecture.matureHeightM,
      radiusM: HIDCOTE_PROFILE.architecture.matureRadiusM,
    }),
    bedRadiusM: 0.46,
    profileControl: Object.freeze({
      key: 'region',
      label: 'Region',
      options: Object.freeze([
        ['central', 'Central PL'],
        ['northeast', 'NE PL'],
        ['early', 'Mild yr'],
        ['late', 'Cold yr'],
      ]),
    }),
    seasons: Object.freeze([
      { label: 'Winter mound', day: 30 },
      { label: 'Spring growth', day: 120 },
      { label: 'Green spikes', day: 165 },
      { label: 'First colour', day: 180 },
      { label: 'Peak', day: 190 },
      { label: 'Going over', day: 212 },
      { label: 'Sheared', day: 226 },
      { label: 'Regrown', day: 268 },
    ]),
    stats: Object.freeze([
      { key: 'visibleBranches', label: 'Framework' },
      { key: 'visibleShoots', label: 'Shoots' },
      { key: 'visibleLeaves', label: 'Leaves' },
      { key: 'visibleSpikes', label: 'Spikes' },
    ]),
    yieldLine: Object.freeze({
      label: 'Modelled height \u00d7 spread',
      key: 'dimensions',
      unit: 'm',
      format: (value) =>
        value
          ? `${value.heightM.toFixed(2)} \u00d7 ${value.spreadM.toFixed(2)} m`
          : '\u2014',
      note: 'Height is measured to the tips of the flower stems; RHS measures the foliage mound alone, which this model keeps separately.',
    }),
    // There is nothing selective to prune on a lavender and no renewal cut
    // available at all. The one shear it gets is in the calendar.
    actions: Object.freeze([]),
    modelNote:
      '<strong>A subshrub: the frame is permanent, and it will not break from old wood.</strong> Everything green is this year\u2019s shoot or last year\u2019s; the display is held on leafless stems for about eight weeks and then sheared off in a day, together with 2.5&nbsp;cm of leaf. There is no renewal cut \u2014 an old, woody plant is replaced, so past year 10 this is the next lavender in the same ground.',
    create(state) {
      return new Lavender({
        cultivar: 'Hidcote',
        seed: state.seed ?? 20260626,
        // Lets the field page switch the wind off; it is the most expensive
        // per-vertex work in the scene, so it has to be measurable.
        leafWind: state.leafWind,
        maxYears: HIDCOTE_PROFILE.architecture.modelHorizonYears,
        ageYears: state.age,
        dayOfYear: state.day,
        region: state.phenologyProfile,
        assets: {
          // Bush 3 is EZ-Tree's coarser, greyer shrub bark. On this plant it
          // is tinted olive rather than brown: see the renderer's barkTint.
          bark: shrubBark('Bush 3'),
          leaf: {
            tint: 0xffffff,
            alphaTest: 0.5,
            roundedNormals: true,
          },
        },
      });
    },
  }),

  echinacea: Object.freeze({
    id: 'echinacea',
    label: 'Purple coneflower',
    labelPl: 'Jeżówka purpurowa',
    cultivar: 'Magnus',
    species: MAGNUS_PROFILE.species,
    kicker: 'Garden digital twin · proof 07',
    profile: MAGNUS_PROFILE,
    sources: MAGNUS_SOURCES,
    defaults: Object.freeze({ age: 5, day: 205 }),
    maxYears: 20,
    size: Object.freeze({
      heightM: MAGNUS_PROFILE.architecture.matureHeightM,
      radiusM: MAGNUS_PROFILE.architecture.matureRadiusM,
    }),
    bedRadiusM: 0.38,
    profileControl: Object.freeze({
      key: 'seasonProfile',
      label: 'Season timing',
      options: Object.freeze([
        ['typical', 'Typical'],
        ['early', 'Early'],
        ['late', 'Late'],
      ]),
    }),
    seasons: Object.freeze([
      { label: 'Winter heads', day: 25 },
      { label: 'Cut back', day: 62 },
      { label: 'Emerging', day: 105 },
      { label: 'Buds', day: 170 },
      { label: 'Peak bloom', day: 205 },
      { label: 'Late flowers', day: 250 },
      { label: 'Dry heads', day: 330 },
    ]),
    stats: Object.freeze([
      { key: 'visibleStems', label: 'Flowering stems' },
      { key: 'visibleLeaves', label: 'Leaves' },
      { key: 'visibleFlowers', label: 'Open flowers' },
      { key: 'visibleFlowerBuds', label: 'Buds' },
      { key: 'visibleSeedHeads', label: 'Seed heads' },
    ]),
    yieldLine: Object.freeze({
      label: 'Modelled height × spread',
      key: 'dimensions',
      unit: 'm',
      format: (value) =>
        value
          ? `${value.heightM.toFixed(2)} × ${value.spreadM.toFixed(2)} m`
          : '—',
      note: 'Each capitulum is one complete instanced head with broad Magnus rays, an orange-brown cone and a small involucral bract ring.',
    }),
    actions: Object.freeze([]),
    modelNote:
      '<strong>A persistent crown, but entirely annual top growth.</strong> Rough alternate leaves build a low clump, sturdy current-season stems carry large upward-facing heads, and the dark cones remain after the leaves and rays have gone. The stand is cleared in late winter before spring emergence.',
    create(state) {
      return new Echinacea({
        cultivar: 'Magnus',
        seed: state.seed ?? 1985,
        leafWind: state.leafWind,
        maxYears: 20,
        ageYears: state.age,
        dayOfYear: state.day,
        seasonProfile: state.phenologyProfile,
      });
    },
  }),

  eutrochium: Object.freeze({
    id: 'eutrochium',
    label: 'Spotted Joe Pye weed',
    labelPl: 'Sadziec plamisty',
    cultivar: 'Species',
    species: MACULATUM_PROFILE.species,
    kicker: 'Garden digital twin · Sproutline 01',
    profile: MACULATUM_PROFILE,
    sources: MACULATUM_SOURCES,
    defaults: Object.freeze({ age: 5, day: 212 }),
    maxYears: 20,
    size: Object.freeze({
      heightM: MACULATUM_PROFILE.architecture.matureHeightM,
      radiusM: MACULATUM_PROFILE.architecture.matureRadiusM,
    }),
    bedRadiusM: 0.7,
    profileControl: Object.freeze({
      key: 'seasonProfile',
      label: 'Season timing',
      options: Object.freeze([
        ['typical', 'Typical'],
        ['early', 'Early'],
        ['late', 'Late'],
      ]),
    }),
    seasons: Object.freeze([
      { label: 'Winter stems', day: 25 },
      { label: 'Cut back', day: 80 },
      { label: 'Emerging', day: 125 },
      { label: 'Buds', day: 185 },
      { label: 'Peak bloom', day: 212 },
      { label: 'Seed heads', day: 270 },
      { label: 'Winter', day: 340 },
    ]),
    stats: Object.freeze([
      { key: 'visibleStems', label: 'Stems' },
      { key: 'visibleLeaves', label: 'Leaves' },
      { key: 'visibleFlowers', label: 'Open arrays' },
      { key: 'visibleFlowerBuds', label: 'Bud arrays' },
      { key: 'visibleSeedHeads', label: 'Seed heads' },
    ]),
    yieldLine: Object.freeze({
      label: 'Modelled height × spread',
      key: 'dimensions',
      unit: 'm',
      format: (value) =>
        value
          ? `${value.heightM.toFixed(2)} × ${value.spreadM.toFixed(2)} m`
          : '—',
      note: 'Each flat-topped array is one instance of a card-built corymb; the fuzzy florets live in a generated texture.',
    }),
    actions: Object.freeze([]),
    modelNote:
      '<strong>A persistent crown, entirely annual top growth.</strong> Tall purple-spotted stems carry whorls of four or five toothed leaves and end in flat dusky-pink arrays in mid-summer. The arrays turn to fluffy tan seed, then stand bronze through winter until the late-winter cutback.',
    create(state) {
      return new Eutrochium({
        seed: state.seed ?? 1818,
        leafWind: state.leafWind,
        maxYears: 20,
        ageYears: state.age,
        dayOfYear: state.day,
        seasonProfile: state.phenologyProfile,
      });
    },
  }),

  'stylophorum-diphyllum': Object.freeze({
    id: 'stylophorum-diphyllum',
    label: 'Celandine poppy',
    labelPl: 'Celandine poppy',
    cultivar: 'Species',
    species: DIPHYLLUM_PROFILE.species,
    kicker: 'Garden digital twin · Sproutline 07',
    profile: DIPHYLLUM_PROFILE,
    sources: DIPHYLLUM_SOURCES,
    defaults: Object.freeze({ age: 5, day: 110 }),
    maxYears: 20,
    size: Object.freeze({
      heightM: DIPHYLLUM_PROFILE.architecture.matureHeightM,
      radiusM: DIPHYLLUM_PROFILE.architecture.matureRadiusM,
    }),
    bedRadiusM: 0.3,
    profileControl: Object.freeze({
      key: 'seasonProfile',
      label: 'Season timing',
      options: Object.freeze([
        ['typical', 'Typical'],
        ['early', 'Early'],
        ['late', 'Late'],
      ]),
    }),
    seasons: Object.freeze([
      { label: 'Winter leaves', day: 20 },
      { label: 'Buds rising', day: 80 },
      { label: 'Peak bloom', day: 110 },
      { label: 'Pods', day: 140 },
      { label: 'Summer leaves', day: 190 },
      { label: 'Yellowing', day: 265 },
      { label: 'Late autumn', day: 320 },
    ]),
    stats: Object.freeze([
      { key: 'visibleStems', label: 'Flower stems' },
      { key: 'visibleLeaves', label: 'Leaves' },
      { key: 'visibleFlowers', label: 'Open flowers' },
      { key: 'visibleBuds', label: 'Buds' },
      { key: 'visibleFadedHeads', label: 'Fading flowers' },
      { key: 'visibleCapsules', label: 'Seed pods' },
      { key: 'visibleLitterLeaves', label: 'Litter leaves' },
    ]),
    yieldLine: Object.freeze({
      label: 'Modelled height × spread',
      key: 'dimensions',
      unit: 'm',
      format: (value) =>
        value
          ? `${value.heightM.toFixed(2)} × ${value.spreadM.toFixed(2)} m`
          : '—',
      note: 'Each flower, bud or pod is one instance.',
    }),
    actions: Object.freeze([]),
    modelNote:
      '<strong>One crown of deeply lobed leaves.</strong> Blue-green leaves, silvery beneath, form a low mound. In April upright hairy stems carry a pair of leaves and a few four-petal yellow flowers at the top of the mound, with fuzzy buds and hanging bristly pods. The stems lean away in July, the leaves yellow in autumn and lie as litter, and a few small leaves stay green through winter.',
    create(state) {
      return new Stylophorum({
        seed: state.seed ?? 1836,
        leafWind: state.leafWind,
        maxYears: 20,
        ageYears: state.age,
        dayOfYear: state.day,
        seasonProfile: state.phenologyProfile,
      });
    },
  }),

  ratibida: Object.freeze({
    id: 'ratibida',
    label: 'Gray-headed coneflower',
    labelPl: 'Rudbekia pierzasta',
    cultivar: 'Species',
    species: PINNATA_PROFILE.species,
    kicker: 'Garden digital twin · Sproutline 02',
    profile: PINNATA_PROFILE,
    sources: PINNATA_SOURCES,
    defaults: Object.freeze({ age: 5, day: 205 }),
    maxYears: 20,
    size: Object.freeze({
      heightM: PINNATA_PROFILE.architecture.matureHeightM,
      radiusM: PINNATA_PROFILE.architecture.matureRadiusM,
    }),
    bedRadiusM: 0.5,
    profileControl: Object.freeze({
      key: 'seasonProfile',
      label: 'Season timing',
      options: Object.freeze([
        ['typical', 'Typical'],
        ['early', 'Early'],
        ['late', 'Late'],
      ]),
    }),
    seasons: Object.freeze([
      { label: 'Winter stems', day: 25 },
      { label: 'Cut back', day: 105 },
      { label: 'Emerging', day: 125 },
      { label: 'Buds', day: 175 },
      { label: 'Peak bloom', day: 205 },
      { label: 'Cones ripening', day: 265 },
      { label: 'Winter', day: 340 },
    ]),
    stats: Object.freeze([
      { key: 'visibleStems', label: 'Stems' },
      { key: 'visibleLeaves', label: 'Leaves' },
      { key: 'visibleFlowers', label: 'Open heads' },
      { key: 'visibleFlowerBuds', label: 'Buds' },
      { key: 'visibleSeedHeads', label: 'Seed cones' },
    ]),
    yieldLine: Object.freeze({
      label: 'Modelled height × spread',
      key: 'dimensions',
      unit: 'm',
      format: (value) =>
        value
          ? `${value.heightM.toFixed(2)} × ${value.spreadM.toFixed(2)} m`
          : '—',
      note: 'Each head is one instance: a cone with nine drooping rays that fold in under it as the head goes to seed.',
    }),
    actions: Object.freeze([]),
    modelNote:
      '<strong>A persistent crown and a green rosette that stays all year.</strong> Slender leafy stems carry cut, rough leaves up to a long bare stalk and one head of drooping yellow rays around a brown cone. Heads open in turn from July to October, then stand as black cones through winter until the April cutback.',
    create(state) {
      return new Ratibida({
        seed: state.seed ?? 1822,
        leafWind: state.leafWind,
        maxYears: 20,
        ageYears: state.age,
        dayOfYear: state.day,
        seasonProfile: state.phenologyProfile,
      });
    },
  }),

  'coreopsis-lanceolata': Object.freeze({
    id: 'coreopsis-lanceolata',
    label: 'Lanceleaf coreopsis',
    labelPl: 'Nachyłek lancetowaty',
    cultivar: 'Species',
    species: LANCEOLATA_PROFILE.species,
    kicker: 'Garden digital twin · Sproutline',
    profile: LANCEOLATA_PROFILE,
    sources: LANCEOLATA_SOURCES,
    defaults: Object.freeze({ age: 3, day: 160 }),
    maxYears: 20,
    size: Object.freeze({
      heightM: LANCEOLATA_PROFILE.architecture.matureHeightM,
      radiusM: LANCEOLATA_PROFILE.architecture.matureRadiusM,
    }),
    bedRadiusM: 0.4,
    focusViews: Object.freeze([
      ['head', 'Head'],
      ['head-top', 'Head top'],
      ['head-side', 'Head side'],
    ]),
    profileControl: Object.freeze({
      key: 'seasonProfile',
      label: 'Season timing',
      options: Object.freeze([
        ['typical', 'Typical'],
        ['early', 'Early'],
        ['late', 'Late'],
      ]),
    }),
    seasons: Object.freeze([
      { label: 'Winter', day: 20 },
      { label: 'Emerging', day: 100 },
      { label: 'Buds', day: 130 },
      { label: 'Peak bloom', day: 160 },
      { label: 'Thinning', day: 196 },
      { label: 'Seed cups', day: 260 },
      { label: 'Late autumn', day: 340 },
    ]),
    stats: Object.freeze([
      { key: 'visibleStems', label: 'Stems' },
      { key: 'visibleLeaves', label: 'Leaves' },
      { key: 'visibleFlowers', label: 'Open heads' },
      { key: 'visibleFlowerBuds', label: 'Buds' },
      { key: 'visibleFadedHeads', label: 'Fading heads' },
      { key: 'visibleSeedHeads', label: 'Seed cups' },
    ]),
    yieldLine: Object.freeze({
      label: 'Modelled height × spread',
      key: 'dimensions',
      unit: 'm',
      format: (value) =>
        value
          ? `${value.heightM.toFixed(2)} × ${value.spreadM.toFixed(2)} m`
          : '—',
      note: 'Each head is one instance carrying every stage: bud, eight toothed rays round a darker disc, and seed cup.',
    }),
    actions: Object.freeze([]),
    modelNote:
      '<strong>A low tuft under a dome of golden heads.</strong> Narrow leaves stay mostly in the lower half; thin bare stalks each hold one head. Full from late May to late June, thinning through July, then brown seed cups stand above the leaves and into winter. Short-lived: the clump thins by year 5.',
    create(state) {
      return new Coreopsis({
        seed: state.seed ?? 1826,
        leafWind: state.leafWind,
        maxYears: 20,
        ageYears: state.age,
        dayOfYear: state.day,
        seasonProfile: state.phenologyProfile,
      });
    },
  }),

  'rudbeckia-hirta': Object.freeze({
    id: 'rudbeckia-hirta',
    label: 'Black-eyed Susan',
    labelPl: 'Rudbekia owłosiona',
    cultivar: 'Species',
    species: HIRTA_PROFILE.species,
    kicker: 'Garden digital twin · Sproutline',
    profile: HIRTA_PROFILE,
    sources: HIRTA_SOURCES,
    defaults: Object.freeze({ age: 5, day: 183 }),
    maxYears: 20,
    size: Object.freeze({
      heightM: HIRTA_PROFILE.architecture.matureHeightM,
      radiusM: HIRTA_PROFILE.architecture.matureRadiusM,
    }),
    bedRadiusM: 0.4,
    focusViews: Object.freeze([
      ['head', 'Head'],
      ['head-top', 'Head top'],
      ['head-side', 'Head side'],
    ]),
    profileControl: Object.freeze({
      key: 'seasonProfile',
      label: 'Season timing',
      options: Object.freeze([
        ['typical', 'Typical'],
        ['early', 'Early'],
        ['late', 'Late'],
      ]),
    }),
    seasons: Object.freeze([
      { label: 'Winter stems', day: 20 },
      { label: 'Cut back', day: 100 },
      { label: 'Rising stems', day: 135 },
      { label: 'Buds', day: 150 },
      { label: 'Peak bloom', day: 183 },
      { label: 'Late heads', day: 250 },
      { label: 'Winter', day: 340 },
    ]),
    stats: Object.freeze([
      { key: 'visibleStems', label: 'Stems' },
      { key: 'visibleLeaves', label: 'Leaves' },
      { key: 'visibleFlowers', label: 'Open heads' },
      { key: 'visibleFlowerBuds', label: 'Buds' },
      { key: 'visibleSeedHeads', label: 'Seed heads' },
    ]),
    yieldLine: Object.freeze({
      label: 'Modelled height × spread',
      key: 'dimensions',
      unit: 'm',
      format: (value) =>
        value
          ? `${value.heightM.toFixed(2)} × ${value.spreadM.toFixed(2)} m`
          : '—',
      note: 'A patch: a few short-lived plants and their seedling rosettes.',
    }),
    actions: Object.freeze([]),
    modelNote:
      '<strong>A short-lived plant kept going by its own seed.</strong> Stiff hairy stems branch one side shoot at a time, each ending in a gold head with a dark dome, mostly from June into July with a thinner show to October. Dark seed heads stand through winter.',
    create(state) {
      return new Rudbeckia({
        seed: state.seed ?? 1931,
        leafWind: state.leafWind,
        maxYears: 20,
        ageYears: state.age,
        dayOfYear: state.day,
        seasonProfile: state.phenologyProfile,
      });
    },
  }),

  'rudbeckia-fulgida': Object.freeze({
    id: 'rudbeckia-fulgida',
    label: 'Orange coneflower',
    labelPl: 'Rudbekia błyskotliwa',
    cultivar: 'Species',
    species: FULGIDA_PROFILE.species,
    kicker: 'Garden digital twin · Sproutline',
    profile: FULGIDA_PROFILE,
    sources: FULGIDA_SOURCES,
    defaults: Object.freeze({ age: 5, day: 222 }),
    maxYears: 20,
    size: Object.freeze({
      heightM: FULGIDA_PROFILE.architecture.matureHeightM,
      radiusM: FULGIDA_PROFILE.architecture.matureRadiusM,
    }),
    bedRadiusM: 0.5,
    focusViews: Object.freeze([
      ['head', 'Head'],
      ['head-top', 'Head top'],
      ['head-side', 'Head side'],
    ]),
    profileControl: Object.freeze({
      key: 'seasonProfile',
      label: 'Season timing',
      options: Object.freeze([
        ['typical', 'Typical'],
        ['early', 'Early'],
        ['late', 'Late'],
      ]),
    }),
    seasons: Object.freeze([
      { label: 'Winter stems', day: 20 },
      { label: 'Rising stems', day: 135 },
      { label: 'Buds', day: 180 },
      { label: 'Peak bloom', day: 222 },
      { label: 'Seed heads', day: 275 },
      { label: 'Winter', day: 340 },
    ]),
    stats: Object.freeze([
      { key: 'visibleStems', label: 'Stems' },
      { key: 'visibleLeaves', label: 'Leaves' },
      { key: 'visibleFlowers', label: 'Open heads' },
      { key: 'visibleFlowerBuds', label: 'Buds' },
      { key: 'visibleSeedHeads', label: 'Seed heads' },
    ]),
    yieldLine: Object.freeze({
      label: 'Modelled height × spread',
      key: 'dimensions',
      unit: 'm',
      format: (value) =>
        value
          ? `${value.heightM.toFixed(2)} × ${value.spreadM.toFixed(2)} m`
          : '—',
      note: 'A clump widening by short rhizomes.',
    }),
    actions: Object.freeze([]),
    modelNote:
      '<strong>A slowly spreading clump.</strong> Branched stems carry many small yellow-orange daisies with low dark domes, mostly in August. Dark seed heads stand through winter.',
    create(state) {
      return new Fulgida({
        seed: state.seed ?? 81,
        leafWind: state.leafWind,
        maxYears: 20,
        ageYears: state.age,
        dayOfYear: state.day,
        seasonProfile: state.phenologyProfile,
      });
    },
  }),

  'heliopsis-helianthoides': Object.freeze({
    id: 'heliopsis-helianthoides',
    label: 'False sunflower',
    labelPl: 'Słoneczniczek szorstki',
    cultivar: 'Species',
    species: HELIANTHOIDES_PROFILE.species,
    kicker: 'Garden digital twin · Sproutline',
    profile: HELIANTHOIDES_PROFILE,
    sources: HELIANTHOIDES_SOURCES,
    defaults: Object.freeze({ age: 5, day: 208 }),
    maxYears: 20,
    size: Object.freeze({
      heightM: HELIANTHOIDES_PROFILE.architecture.matureHeightM,
      radiusM: HELIANTHOIDES_PROFILE.architecture.matureRadiusM,
    }),
    bedRadiusM: 0.6,
    focusViews: Object.freeze([
      ['head-top', 'Head top'],
      ['head-side', 'Head side'],
    ]),
    profileControl: Object.freeze({
      key: 'seasonProfile',
      label: 'Season timing',
      options: Object.freeze([
        ['typical', 'Typical'],
        ['early', 'Early'],
        ['late', 'Late'],
      ]),
    }),
    seasons: Object.freeze([
      { label: 'Winter stalks', day: 25 },
      { label: 'Emerging', day: 115 },
      { label: 'Buds', day: 162 },
      { label: 'Peak bloom', day: 208 },
      { label: 'Going to seed', day: 245 },
      { label: 'Autumn', day: 290 },
      { label: 'Winter', day: 340 },
    ]),
    stats: Object.freeze([
      { key: 'visibleStems', label: 'Stems' },
      { key: 'visibleLeaves', label: 'Leaves' },
      { key: 'visibleFlowers', label: 'Open heads' },
      { key: 'visibleFlowerBuds', label: 'Buds' },
      { key: 'visibleSeedHeads', label: 'Seed heads' },
    ]),
    yieldLine: Object.freeze({
      label: 'Modelled height × spread',
      key: 'dimensions',
      unit: 'm',
      format: (value) =>
        value
          ? `${value.heightM.toFixed(2)} × ${value.spreadM.toFixed(2)} m`
          : '—',
      note: 'Each head is one instance: a low orange cone with twelve flat rays; hanging and upright rays are drawn with the stems.',
    }),
    actions: Object.freeze([]),
    modelNote:
      '<strong>A persistent crown, entirely annual top growth.</strong> Leafy stems carry simple toothed leaves in opposite pairs and fork into flat orange-yellow daisies with low cones from mid June. The brown seed heads stand through winter until the late March cutback.',
    create(state) {
      return new Heliopsis({
        seed: state.seed ?? 1767,
        leafWind: state.leafWind,
        maxYears: 20,
        ageYears: state.age,
        dayOfYear: state.day,
        seasonProfile: state.phenologyProfile,
      });
    },
  }),

  symphyotrichum: Object.freeze({
    id: 'symphyotrichum',
    label: 'New England aster',
    labelPl: 'Aster nowoangielski',
    cultivar: 'Species',
    species: NOVAE_ANGLIAE_PROFILE.species,
    kicker: 'Garden digital twin · Sproutline 04',
    profile: NOVAE_ANGLIAE_PROFILE,
    sources: NOVAE_ANGLIAE_SOURCES,
    defaults: Object.freeze({ age: 5, day: 266 }),
    maxYears: 20,
    size: Object.freeze({
      heightM: NOVAE_ANGLIAE_PROFILE.architecture.matureHeightM,
      radiusM: NOVAE_ANGLIAE_PROFILE.architecture.matureRadiusM,
    }),
    bedRadiusM: 0.5,
    profileControl: Object.freeze({
      key: 'seasonProfile',
      label: 'Season timing',
      options: Object.freeze([
        ['typical', 'Typical'],
        ['early', 'Early'],
        ['late', 'Late'],
      ]),
    }),
    seasons: Object.freeze([
      { label: 'Winter stand', day: 25 },
      { label: 'Emerging', day: 125 },
      { label: 'Leafy stems', day: 190 },
      { label: 'Buds', day: 220 },
      { label: 'Peak bloom', day: 266 },
      { label: 'Seed heads', day: 310 },
      { label: 'Winter', day: 345 },
    ]),
    stats: Object.freeze([
      { key: 'visibleStems', label: 'Stems' },
      { key: 'visibleLeaves', label: 'Leaves' },
      { key: 'visibleFlowers', label: 'Open heads' },
      { key: 'visibleFlowerBuds', label: 'Buds' },
      { key: 'visibleSeedHeads', label: 'Seed heads' },
      { key: 'visibleLitterLeaves', label: 'Litter leaves' },
    ]),
    yieldLine: Object.freeze({
      label: 'Modelled height × spread',
      key: 'dimensions',
      unit: 'm',
      format: (value) =>
        value
          ? `${value.heightM.toFixed(2)} × ${value.spreadM.toFixed(2)} m`
          : '—',
      note: 'Each head is one instance: a dish of ray plate with 55 painted rays around a small yellow disc.',
    }),
    actions: Object.freeze([]),
    modelNote:
      '<strong>A persistent crown and entirely annual top growth.</strong> Leafy stems flare out of a tight crown, lose their lower leaves by bloom and branch in the top two fifths into dense clusters of violet heads from August to October. Dry stems, seed heads and clinging brown leaves stand through winter over a small green tuft and slow litter until the stems break down in spring.',
    create(state) {
      return new Symphyotrichum({
        seed: state.seed ?? 1790,
        leafWind: state.leafWind,
        maxYears: 20,
        ageYears: state.age,
        dayOfYear: state.day,
        seasonProfile: state.phenologyProfile,
      });
    },
  }),

  'symphyotrichum-laeve': Object.freeze({
    id: 'symphyotrichum-laeve',
    label: 'Smooth blue aster',
    labelPl: 'Aster gładki',
    cultivar: 'Species',
    species: LAEVE_PROFILE.species,
    kicker: 'Garden digital twin · Sproutline 05',
    profile: LAEVE_PROFILE,
    sources: LAEVE_SOURCES,
    defaults: Object.freeze({ age: 5, day: 258 }),
    maxYears: 20,
    size: Object.freeze({
      heightM: LAEVE_PROFILE.architecture.matureHeightM,
      radiusM: LAEVE_PROFILE.architecture.matureRadiusM,
    }),
    bedRadiusM: 0.3,
    profileControl: Object.freeze({
      key: 'seasonProfile',
      label: 'Season timing',
      options: Object.freeze([
        ['typical', 'Typical'],
        ['early', 'Early'],
        ['late', 'Late'],
      ]),
    }),
    seasons: Object.freeze([
      { label: 'Winter stand', day: 25 },
      { label: 'Emerging', day: 125 },
      { label: 'Leafy stems', day: 190 },
      { label: 'Buds', day: 232 },
      { label: 'Opening', day: 246 },
      { label: 'Peak bloom', day: 258 },
      { label: 'Fading', day: 285 },
      { label: 'Seed heads', day: 315 },
      { label: 'Winter', day: 345 },
    ]),
    stats: Object.freeze([
      { key: 'visibleStems', label: 'Stems' },
      { key: 'visibleLeaves', label: 'Leaves' },
      { key: 'visibleFlowers', label: 'Open heads' },
      { key: 'visibleFlowerBuds', label: 'Buds' },
      { key: 'visibleFadedHeads', label: 'Fading heads' },
      { key: 'visibleSeedHeads', label: 'Seed heads' },
      { key: 'visibleLitterLeaves', label: 'Litter leaves' },
    ]),
    yieldLine: Object.freeze({
      label: 'Modelled height × spread',
      key: 'dimensions',
      unit: 'm',
      format: (value) =>
        value
          ? `${value.heightM.toFixed(2)} × ${value.spreadM.toFixed(2)} m`
          : '—',
      note: 'Each head is one instance: about 0.9 in across, 20 pale blue-violet rays around a yellow disc that darkens with age.',
    }),
    actions: Object.freeze([]),
    modelNote:
      '<strong>An upright vase of smooth blue-green stems.</strong> Clasping leaves run up the whole stem; a loose panicle of pale blue-violet heads opens down each stem from late August to about 21 October, peaking mid September. Dry stems stand through winter over bare ground and slow brown litter until they are cut back in late winter.',
    create(state) {
      return new Symphyotrichum({
        species: 'laeve',
        seed: state.seed ?? 1790,
        leafWind: state.leafWind,
        maxYears: 20,
        ageYears: state.age,
        dayOfYear: state.day,
        seasonProfile: state.phenologyProfile,
      });
    },
  }),

  'symphyotrichum-lateriflorum': Object.freeze({
    id: 'symphyotrichum-lateriflorum',
    label: 'Calico aster',
    labelPl: 'Aster rozłogowy',
    cultivar: 'Species',
    species: CALICO_PROFILE.species,
    kicker: 'Garden digital twin · Sproutline 05',
    profile: CALICO_PROFILE,
    sources: CALICO_SOURCES,
    defaults: Object.freeze({ age: 5, day: 270 }),
    maxYears: 20,
    size: Object.freeze({
      heightM: CALICO_PROFILE.architecture.matureHeightM,
      radiusM: CALICO_PROFILE.architecture.matureRadiusM,
    }),
    bedRadiusM: 0.45,
    // Close views that aim at one spray and one head, found by the plant itself.
    focusViews: Object.freeze([
      ['spray', 'Spray'],
      ['head', 'Head'],
      ['head-top', 'Head top'],
      ['head-side', 'Head side'],
    ]),
    profileControl: Object.freeze({
      key: 'seasonProfile',
      label: 'Season timing',
      options: Object.freeze([
        ['typical', 'Typical'],
        ['early', 'Early'],
        ['late', 'Late'],
      ]),
    }),
    seasons: Object.freeze([
      { label: 'Winter stand', day: 25 },
      { label: 'Emerging', day: 125 },
      { label: 'Leafy stems', day: 190 },
      { label: 'Buds', day: 232 },
      { label: 'Opening', day: 250 },
      { label: 'Peak bloom', day: 270 },
      { label: 'Fading', day: 298 },
      { label: 'Seed heads', day: 320 },
      { label: 'Winter', day: 345 },
    ]),
    stats: Object.freeze([
      { key: 'visibleStems', label: 'Stems' },
      { key: 'visibleLeaves', label: 'Leaves' },
      { key: 'visibleFlowers', label: 'Open heads' },
      { key: 'visibleFlowerBuds', label: 'Buds' },
      { key: 'visibleFadedHeads', label: 'Fading heads' },
      { key: 'visibleSeedHeads', label: 'Seed heads' },
    ]),
    yieldLine: Object.freeze({
      label: 'Modelled height × spread',
      key: 'dimensions',
      unit: 'm',
      format: (value) =>
        value
          ? `${value.heightM.toFixed(2)} × ${value.spreadM.toFixed(2)} m`
          : '—',
      note: 'Each head is one instance: about 0.43 in across, a green cup, 11 narrow white rays and a disc running cream, pink, magenta.',
    }),
    actions: Object.freeze([]),
    modelNote:
      '<strong>One-sided sprays on arching branches.</strong> Slender brittle stems arch out from a small crown; small white heads sit only on the upper side of wiry branches that leave nearly horizontal low down and rise with drooping tips higher up. The disc of each head turns from cream through pink to magenta as it ages. Winter: brittle stems stand with dried heads and tiny dead leaves. Head build only: litter and the winter work are still to come.',
    create(state) {
      return new Lateriflorum({
        seed: state.seed ?? 1790,
        leafWind: state.leafWind,
        maxYears: 20,
        ageYears: state.age,
        dayOfYear: state.day,
        seasonProfile: state.phenologyProfile,
      });
    },
  }),

  'pycnanthemum-tenuifolium': Object.freeze({
    id: 'pycnanthemum-tenuifolium',
    label: 'Slender mountain mint',
    labelPl: 'Slender mountain mint',
    cultivar: 'Species',
    species: TENUIFOLIUM_PROFILE.species,
    kicker: 'Garden digital twin · Sproutline 06',
    profile: TENUIFOLIUM_PROFILE,
    sources: TENUIFOLIUM_SOURCES,
    defaults: Object.freeze({ age: 4, day: 200 }),
    maxYears: 20,
    size: Object.freeze({
      heightM: TENUIFOLIUM_PROFILE.architecture.matureHeightM,
      radiusM: TENUIFOLIUM_PROFILE.architecture.matureRadiusM,
    }),
    bedRadiusM: 0.4,
    // Close views that aim at one flower cluster, found by the plant itself.
    focusViews: Object.freeze([
      ['head', 'Cluster'],
      ['head-top', 'Cluster top'],
      ['head-side', 'Cluster side'],
    ]),
    profileControl: Object.freeze({
      key: 'seasonProfile',
      label: 'Season timing',
      options: Object.freeze([
        ['typical', 'Typical'],
        ['early', 'Early'],
        ['late', 'Late'],
      ]),
    }),
    seasons: Object.freeze([
      { label: 'Winter stand', day: 20 },
      { label: 'Cut back', day: 85 },
      { label: 'Emerging', day: 125 },
      { label: 'Leafy stems', day: 150 },
      { label: 'Buds', day: 160 },
      { label: 'Opening', day: 175 },
      { label: 'Peak bloom', day: 200 },
      { label: 'Tail', day: 245 },
      { label: 'Seed balls', day: 285 },
      { label: 'Winter', day: 340 },
    ]),
    stats: Object.freeze([
      { key: 'visibleStems', label: 'Stems' },
      { key: 'visibleLeaves', label: 'Leaves' },
      { key: 'visibleFlowers', label: 'Open clusters' },
      { key: 'visibleFlowerBuds', label: 'Bud clusters' },
      { key: 'visibleFadedHeads', label: 'Fading clusters' },
      { key: 'visibleSeedHeads', label: 'Seed clusters' },
    ]),
    yieldLine: Object.freeze({
      label: 'Modelled height × spread',
      key: 'dimensions',
      unit: 'm',
      format: (value) =>
        value
          ? `${value.heightM.toFixed(2)} × ${value.spreadM.toFixed(2)} m`
          : '—',
      note: 'Each flat-topped cluster is one instance, about 1 to 2 in across (assumption); the gray-green balls and white flowers with purple dots are painted in two generated plates.',
    }),
    actions: Object.freeze([]),
    modelNote:
      '<strong>Up to 60 thin leafy stems from a crown that widens into a patch.</strong> Narrow gray-green opposite leaves go up most of each stem; the stem tip and short upper branches end in flat-topped clusters of gray-green hairy balls with white flowers dotted purple. Clusters turn pale green, then dark gray seed balls that stand through winter; Karen cuts the stems in late winter and leaves the fallen leaves where they lie.',
    create(state) {
      return new Pycnanthemum({
        seed: state.seed ?? 1827,
        leafWind: state.leafWind,
        maxYears: 20,
        ageYears: state.age,
        dayOfYear: state.day,
        seasonProfile: state.phenologyProfile,
      });
    },
  }),

  'monarda-fistulosa': Object.freeze({
    id: 'monarda-fistulosa',
    label: 'Wild bergamot',
    labelPl: 'Wild bergamot',
    cultivar: 'Species',
    species: FISTULOSA_PROFILE.species,
    kicker: 'Garden digital twin · Sproutline 05',
    profile: FISTULOSA_PROFILE,
    sources: FISTULOSA_SOURCES,
    defaults: Object.freeze({ age: 3, day: 195 }),
    maxYears: 20,
    size: Object.freeze({
      heightM: FISTULOSA_PROFILE.architecture.matureHeightM,
      radiusM: FISTULOSA_PROFILE.architecture.matureRadiusM,
    }),
    bedRadiusM: 0.4,
    profileControl: Object.freeze({
      key: 'seasonProfile',
      label: 'Season timing',
      options: Object.freeze([
        ['typical', 'Typical'],
        ['early', 'Early'],
        ['late', 'Late'],
      ]),
    }),
    seasons: Object.freeze([
      { label: 'Winter stand', day: 25 },
      { label: 'Emerging', day: 110 },
      { label: 'Leafy stems', day: 160 },
      { label: 'Buds', day: 178 },
      { label: 'Peak bloom', day: 195 },
      { label: 'Mildewed', day: 235 },
      { label: 'Seed heads', day: 290 },
      { label: 'Winter', day: 345 },
    ]),
    stats: Object.freeze([
      { key: 'visibleStems', label: 'Stems' },
      { key: 'visibleLeaves', label: 'Leaves' },
      { key: 'visibleFlowers', label: 'Open heads' },
      { key: 'visibleFlowerBuds', label: 'Buds' },
      { key: 'visibleSeedHeads', label: 'Seed heads' },
      { key: 'visibleLitterLeaves', label: 'Litter leaves' },
    ]),
    yieldLine: Object.freeze({
      label: 'Modelled height × spread',
      key: 'dimensions',
      unit: 'm',
      format: (value) =>
        value
          ? `${value.heightM.toFixed(2)} × ${value.spreadM.toFixed(2)} m`
          : '—',
      note: 'Each head is one instance: a dome of tubular flowers, a round seed head and a ring of bracts.',
    }),
    actions: Object.freeze([]),
    modelNote:
      '<strong>A rhizomatous clump of square, opposite-leaved stems.</strong> Each stem carries a terminal head of lavender tubular flowers and one to three side heads from July into September, fading pale before they turn brown, while powdery mildew greys the leaves and the lower ones drop. Stems and round brown seed heads stand through winter over slow leaf litter until the spring shoots come up.',
    create(state) {
      return new Monarda({
        seed: state.seed ?? 1783,
        leafWind: state.leafWind,
        maxYears: 20,
        ageYears: state.age,
        dayOfYear: state.day,
        seasonProfile: state.phenologyProfile,
      });
    },
  }),

  'lobelia-cardinalis': Object.freeze({
    id: 'lobelia-cardinalis',
    label: 'Cardinal flower',
    labelPl: 'Cardinal flower',
    cultivar: 'Species',
    species: CARDINALIS_PROFILE.species,
    kicker: 'Garden digital twin · Sproutline 06',
    profile: CARDINALIS_PROFILE,
    sources: CARDINALIS_SOURCES,
    defaults: Object.freeze({ age: 3, day: 228 }),
    maxYears: 20,
    size: Object.freeze({
      heightM: CARDINALIS_PROFILE.architecture.matureHeightM,
      radiusM: CARDINALIS_PROFILE.architecture.matureRadiusM,
    }),
    bedRadiusM: 0.3,
    profileControl: Object.freeze({
      key: 'seasonProfile',
      label: 'Season timing',
      options: Object.freeze([
        ['typical', 'Typical'],
        ['early', 'Early'],
        ['late', 'Late'],
      ]),
    }),
    seasons: Object.freeze([
      { label: 'Winter rosette', day: 25 },
      { label: 'Emerging', day: 110 },
      { label: 'Leafy stems', day: 160 },
      { label: 'Bud balls', day: 185 },
      { label: 'First flowers', day: 205 },
      { label: 'Peak bloom', day: 228 },
      { label: 'Capsules', day: 260 },
      { label: 'Winter stems', day: 330 },
    ]),
    stats: Object.freeze([
      { key: 'visibleStems', label: 'Stems' },
      { key: 'visibleHeads', label: 'Spikes' },
      { key: 'visibleFlowers', label: 'Open flowers' },
      { key: 'visibleFlowerBuds', label: 'Unopened buds' },
      { key: 'visibleCapsules', label: 'Capsules' },
      { key: 'visibleLitterLeaves', label: 'Litter leaves' },
    ]),
    yieldLine: Object.freeze({
      label: 'Modelled height × spread',
      key: 'dimensions',
      unit: 'm',
      format: (value) =>
        value
          ? `${value.heightM.toFixed(2)} × ${value.spreadM.toFixed(2)} m`
          : '—',
      note: 'Each flower is one instance: corolla, capsule and bud in one; a spike is a column of them.',
    }),
    actions: Object.freeze([]),
    modelNote:
      '<strong>A short-lived clump of leafy round stems over an evergreen rosette.</strong> Each stem ends in a spike of red two-lipped flowers that open from the bottom up under a green bud ball, with ribbed capsules forming below, and carries side spikes from its upper leaf axils from July into September. The low rosette stays green through winter under thin slow litter while the dry stems with capsules stand until spring; offsets and self-sown seedlings renew the clump.',
    create(state) {
      return new Lobelia({
        seed: state.seed ?? 1805,
        leafWind: state.leafWind,
        maxYears: 20,
        ageYears: state.age,
        dayOfYear: state.day,
        seasonProfile: state.phenologyProfile,
      });
    },
  }),

  'lobelia-siphilitica': Object.freeze({
    id: 'lobelia-siphilitica',
    label: 'Great blue lobelia',
    labelPl: 'Great blue lobelia',
    cultivar: 'Species',
    species: SIPHILITICA_PROFILE.species,
    kicker: 'Garden digital twin · Sproutline 07',
    profile: SIPHILITICA_PROFILE,
    sources: SIPHILITICA_SOURCES,
    defaults: Object.freeze({ age: 3, day: 249 }),
    maxYears: 20,
    size: Object.freeze({
      heightM: SIPHILITICA_PROFILE.architecture.matureHeightM,
      radiusM: SIPHILITICA_PROFILE.architecture.matureRadiusM,
    }),
    bedRadiusM: 0.25,
    profileControl: Object.freeze({
      key: 'seasonProfile',
      label: 'Season timing',
      options: Object.freeze([
        ['typical', 'Typical'],
        ['early', 'Early'],
        ['late', 'Late'],
      ]),
    }),
    seasons: Object.freeze([
      { label: 'Winter rosette', day: 25 },
      { label: 'Emerging', day: 110 },
      { label: 'Leafy stems', day: 165 },
      { label: 'Bud tips', day: 195 },
      { label: 'First flowers', day: 210 },
      { label: 'Peak bloom', day: 249 },
      { label: 'Late tail', day: 275 },
      { label: 'Winter stalks', day: 330 },
    ]),
    stats: Object.freeze([
      { key: 'visibleStems', label: 'Stems' },
      { key: 'visibleHeads', label: 'Spikes' },
      { key: 'visibleFlowers', label: 'Open flowers' },
      { key: 'visibleFlowerBuds', label: 'Unopened buds' },
      { key: 'visibleCapsules', label: 'Capsules' },
      { key: 'visibleLitterLeaves', label: 'Litter leaves' },
    ]),
    yieldLine: Object.freeze({
      label: 'Modelled height × spread',
      key: 'dimensions',
      unit: 'm',
      format: (value) =>
        value
          ? `${value.heightM.toFixed(2)} × ${value.spreadM.toFixed(2)} m`
          : '—',
      note: 'Each flower is one instance: corolla, capsule and bud in one, over a leaf-like bract; a spike is a column of them.',
    }),
    actions: Object.freeze([]),
    modelNote:
      '<strong>A short-lived clump of leafy stems over a green rosette.</strong> Each stem ends in a leafy spike of blue-violet two-lipped flowers with white stripes, opening from the bottom up under a green bract-and-bud tip while tan-ripening capsules form below, from late July into October and at their best in early September. The low rosette stays green through winter under thin slow litter while the dry straw stalks with capsules stand until spring; offsets and self-sown seedlings renew the clump.',
    create(state) {
      return new LobeliaSiphilitica({
        seed: state.seed ?? 1812,
        leafWind: state.leafWind,
        maxYears: 20,
        ageYears: state.age,
        dayOfYear: state.day,
        seasonProfile: state.phenologyProfile,
      });
    },
  }),

  'allium-cernuum': Object.freeze({
    id: 'allium-cernuum',
    label: 'Nodding onion',
    labelPl: 'Nodding onion',
    cultivar: 'Species',
    species: CERNUUM_PROFILE.species,
    kicker: 'Garden digital twin · Sproutline',
    profile: CERNUUM_PROFILE,
    sources: CERNUUM_SOURCES,
    defaults: Object.freeze({ age: 5, day: 213 }),
    maxYears: 20,
    size: Object.freeze({
      heightM: CERNUUM_PROFILE.architecture.heightByAgeM[5],
      radiusM: CERNUUM_PROFILE.architecture.clumpWidthByAgeM[5] / 2,
    }),
    bedRadiusM: 0.15,
    // Close views on the tallest open umbel.
    focusViews: Object.freeze([
      ['head', 'Umbel'],
      ['head-side', 'Umbel side'],
      ['head-top', 'Umbel top'],
    ]),
    profileControl: Object.freeze({
      key: 'seasonProfile',
      label: 'Season timing',
      options: Object.freeze([
        ['typical', 'Typical'],
        ['early', 'Early'],
        ['late', 'Late'],
      ]),
    }),
    seasons: Object.freeze([
      { label: 'Winter seed heads', day: 20 },
      { label: 'New blades', day: 100 },
      { label: 'Hooked buds', day: 170 },
      { label: 'Peak bloom', day: 213 },
      { label: 'Capsules', day: 258 },
      { label: 'Autumn', day: 300 },
    ]),
    stats: Object.freeze([
      { key: 'visibleStems', label: 'Stalks' },
      { key: 'visibleHeads', label: 'Umbels' },
      { key: 'visibleOpenHeads', label: 'Open umbels' },
      { key: 'visibleFlowers', label: 'Open bells' },
      { key: 'visibleSeedHeads', label: 'Seed heads' },
      { key: 'visibleLeaves', label: 'Leaves' },
      { key: 'visibleLitterLeaves', label: 'Litter leaves' },
    ]),
    yieldLine: Object.freeze({
      label: 'Modelled height × spread',
      key: 'dimensions',
      unit: 'm',
      format: (value) =>
        value
          ? `${value.heightM.toFixed(2)} × ${value.spreadM.toFixed(2)} m`
          : '—',
      note: 'Each bell is one instance on its own short stalk; its tips close for buds and capsules.',
    }),
    actions: Object.freeze([]),
    modelNote:
      '<strong>A grassy clump under hooked stalks.</strong> Flat strap leaves rise from one tight base. Leafless stalks bend into a hook and hang a loose half globe of small lilac-pink bells, mid June to early September. The dry seed heads stand into March.',
    create(state) {
      return new Allium({
        seed: state.seed ?? 1756,
        leafWind: state.leafWind,
        maxYears: 20,
        ageYears: state.age,
        dayOfYear: state.day,
        seasonProfile: state.phenologyProfile,
      });
    },
  }),

  'packera-aurea': Object.freeze({
    id: 'packera-aurea',
    label: 'Golden ragwort',
    labelPl: 'Golden ragwort',
    cultivar: 'Species',
    species: AUREA_PROFILE.species,
    kicker: 'Garden digital twin · Sproutline 06',
    profile: AUREA_PROFILE,
    sources: AUREA_SOURCES,
    defaults: Object.freeze({ age: 5, day: 120 }),
    maxYears: 20,
    size: Object.freeze({
      heightM: AUREA_PROFILE.architecture.matureHeightM,
      radiusM: AUREA_PROFILE.architecture.matureRadiusM,
    }),
    bedRadiusM: 0.4,
    profileControl: Object.freeze({
      key: 'seasonProfile',
      label: 'Season timing',
      options: Object.freeze([
        ['typical', 'Typical'],
        ['early', 'Early'],
        ['late', 'Late'],
      ]),
    }),
    seasons: Object.freeze([
      { label: 'Winter rosette', day: 20 },
      { label: 'Buds rising', day: 70 },
      { label: 'First heads', day: 98 },
      { label: 'Peak bloom', day: 120 },
      { label: 'Seed fluff', day: 150 },
      { label: 'Early summer', day: 175 },
      { label: 'Summer fade', day: 210 },
      { label: 'Autumn leaves', day: 290 },
    ]),
    stats: Object.freeze([
      { key: 'visibleStems', label: 'Stalks' },
      { key: 'visibleLeaves', label: 'Leaves' },
      { key: 'visibleFlowers', label: 'Open heads' },
      { key: 'visibleFlowerBuds', label: 'Buds' },
      { key: 'visibleFadedHeads', label: 'Fading heads' },
      { key: 'visibleSeedHeads', label: 'Seed heads' },
      { key: 'visibleLitterLeaves', label: 'Litter leaves' },
    ]),
    yieldLine: Object.freeze({
      label: 'Modelled height × spread',
      key: 'dimensions',
      unit: 'm',
      format: (value) =>
        value
          ? `${value.heightM.toFixed(2)} × ${value.spreadM.toFixed(2)} m`
          : '—',
      note: 'Each head is one instance: a dish of ray plate with 11 painted rays around a golden disc, a cup of bracts and a white fluff card for the seed head.',
    }),
    actions: Object.freeze([]),
    modelNote:
      '<strong>A patch of scattered basal rosettes.</strong> Long-stalked, rounded, heart-based leaves lie in a low mat, purplish beneath. In April dark brownish-purple stalks with maroon buds rise through it, with small feathery lobed leaves low on the stalk, and open a flat sheet of yellow daisy heads that fade to white fluff by June. The mat thins in summer, new leaves return in autumn and stay green through winter, and the fallen stalks lie as litter until spring.',
    create(state) {
      return new Packera({
        seed: state.seed ?? 1798,
        leafWind: state.leafWind,
        maxYears: 20,
        ageYears: state.age,
        dayOfYear: state.day,
        seasonProfile: state.phenologyProfile,
      });
    },
  }),
  'heuchera-americana': Object.freeze({
    id: 'heuchera-americana',
    label: 'American alumroot',
    labelPl: 'American alumroot',
    cultivar: 'Species',
    species: AMERICANA_PROFILE.species,
    kicker: 'Garden digital twin · Sproutline',
    profile: AMERICANA_PROFILE,
    sources: AMERICANA_SOURCES,
    defaults: Object.freeze({ age: 5, day: 152 }),
    maxYears: 20,
    size: Object.freeze({
      heightM: AMERICANA_PROFILE.architecture.matureHeightM,
      radiusM: AMERICANA_PROFILE.architecture.matureRadiusM,
    }),
    bedRadiusM: 0.25,
    focusViews: Object.freeze([
      ['leaf', 'Leaf'],
      ['stalk', 'Flower stalk'],
      ['flower', 'Flower'],
    ]),
    profileControl: Object.freeze({
      key: 'seasonProfile',
      label: 'Season timing',
      options: Object.freeze([
        ['typical', 'Typical'],
        ['early', 'Early'],
        ['late', 'Late'],
      ]),
    }),
    seasons: Object.freeze([
      { label: 'Winter rosette', day: 20 },
      { label: 'New leaves', day: 110 },
      { label: 'Stalks rising', day: 128 },
      { label: 'Peak bloom', day: 152 },
      { label: 'Capsules', day: 182 },
      { label: 'Summer mound', day: 215 },
      { label: 'Autumn colour', day: 305 },
    ]),
    stats: Object.freeze([
      { key: 'visibleStems', label: 'Stalks' },
      { key: 'visibleLeaves', label: 'Leaves' },
      { key: 'visibleFlowers', label: 'Open flowers' },
      { key: 'visibleFlowerBuds', label: 'Buds' },
      { key: 'visibleCapsules', label: 'Capsules' },
      { key: 'visibleLitterLeaves', label: 'Litter leaves' },
    ]),
    yieldLine: Object.freeze({
      label: 'Modelled height × spread',
      key: 'dimensions',
      unit: 'm',
      format: (value) => (value ? `${value.heightM.toFixed(2)} × ${value.spreadM.toFixed(2)} m` : '—'),
      note: 'Each blade is one card of a lobed, marbled outline; each bell is one small mesh at its real size.',
    }),
    actions: Object.freeze([]),
    modelNote:
      '<strong>A low dome of lobed, silver-marbled leaves.</strong> Thin upright stalks carry narrow airy sprays of tiny greenish bells with orange anthers in May and June, then capsules. Leaves turn purple, red and bronze in autumn and lie flattened through winter.',
    create(state) {
      return new Heuchera({
        seed: state.seed ?? 1836,
        leafWind: state.leafWind,
        maxYears: 20,
        ageYears: state.age,
        dayOfYear: state.day,
        seasonProfile: state.phenologyProfile,
      });
    },
  }),

  'verbena-stricta': Object.freeze({
    id: 'verbena-stricta',
    label: 'Hoary vervain',
    labelPl: 'Hoary vervain',
    cultivar: 'Species',
    species: STRICTA_PROFILE.species,
    kicker: 'Garden digital twin · Sproutline 07',
    profile: STRICTA_PROFILE,
    sources: STRICTA_SOURCES,
    defaults: Object.freeze({ age: 3, day: 193 }),
    maxYears: 20,
    size: Object.freeze({
      heightM: STRICTA_PROFILE.architecture.matureHeightM,
      radiusM: STRICTA_PROFILE.architecture.matureRadiusM,
    }),
    bedRadiusM: 0.3,
    // Close views the plant aims by itself: one spike from the side, from above, one flower.
    focusViews: Object.freeze([
      ['head-side', 'Head side'],
      ['head-top', 'Head top'],
      ['flower', 'Flower'],
      ['leaf', 'Leaf'],
    ]),
    profileControl: Object.freeze({
      key: 'seasonProfile',
      label: 'Season timing',
      options: Object.freeze([
        ['typical', 'Typical'],
        ['early', 'Early'],
        ['late', 'Late'],
      ]),
    }),
    seasons: Object.freeze([
      { label: 'Winter stems', day: 20 },
      { label: 'Emerging', day: 125 },
      { label: 'Leafy stems', day: 150 },
      { label: 'First flowers', day: 170 },
      { label: 'Peak bloom', day: 193 },
      { label: 'Late spikes', day: 245 },
      { label: 'Seed spikes', day: 290 },
      { label: 'Dry stems', day: 330 },
    ]),
    stats: Object.freeze([
      { key: 'visibleStems', label: 'Stems' },
      { key: 'visibleHeads', label: 'Spikes' },
      { key: 'visibleFlowers', label: 'Open flowers' },
      { key: 'visibleFlowerBuds', label: 'Unopened buds' },
      { key: 'visibleCapsules', label: 'Capsules' },
      { key: 'visibleLitterLeaves', label: 'Litter leaves' },
    ]),
    yieldLine: Object.freeze({
      label: 'Modelled height × spread',
      key: 'dimensions',
      unit: 'm',
      format: (value) =>
        value
          ? `${value.heightM.toFixed(2)} × ${value.spreadM.toFixed(2)} m`
          : '—',
      note: 'Each flower is one instance: corolla, capsule and bud in one; a spike is rings of them.',
    }),
    actions: Object.freeze([]),
    modelNote:
      '<strong>A short-lived taproot clump of square, hairy, opposite-leaved stems.</strong> Each stem branches near the top into a candelabra of narrow spikes whose lavender flowers open in a climbing ring from the bottom up over dark plum buds and a gray-green fuzzy tip, from June into September, leaving green then brown capsules below. The stems stand through winter with gray curled leaves clinging until the gardener cuts them in April; new shoots come up through the litter.',
    create(state) {
      return new Verbena({
        seed: state.seed ?? 1812,
        leafWind: state.leafWind,
        maxYears: 20,
        ageYears: state.age,
        dayOfYear: state.day,
        seasonProfile: state.phenologyProfile,
      });
    },
  }),

  'antennaria-neglecta': Object.freeze({
    id: 'antennaria-neglecta',
    label: 'Field pussytoes',
    labelPl: 'Field pussytoes',
    cultivar: 'Species',
    species: NEGLECTA_PROFILE.species,
    kicker: 'Garden digital twin · Sproutline',
    profile: NEGLECTA_PROFILE,
    sources: NEGLECTA_SOURCES,
    defaults: Object.freeze({ age: 5, day: 110 }),
    maxYears: 20,
    size: Object.freeze({
      heightM: NEGLECTA_PROFILE.architecture.matureHeightM,
      radiusM: NEGLECTA_PROFILE.architecture.matureRadiusM,
    }),
    bedRadiusM: 0.2,
    bedSurfaceM: -0.0002,
    shadowNormalBias: 0.0015,
    focusViews: Object.freeze([
      ['head-top', 'Head top'],
      ['head-side', 'Head side'],
    ]),
    profileControl: Object.freeze({
      key: 'seasonProfile',
      label: 'Season timing',
      options: Object.freeze([
        ['typical', 'Typical'],
        ['early', 'Early'],
        ['late', 'Late'],
      ]),
    }),
    seasons: Object.freeze([
      { label: 'Winter mat', day: 20 },
      { label: 'Buds', day: 93 },
      { label: 'Peak bloom', day: 110 },
      { label: 'Seed puffs', day: 145 },
      { label: 'Bare stalks', day: 175 },
      { label: 'Summer mat', day: 210 },
      { label: 'Autumn', day: 300 },
    ]),
    stats: Object.freeze([
      { key: 'visibleStems', label: 'Stalks' },
      { key: 'visibleLeaves', label: 'Leaves' },
      { key: 'visibleFlowers', label: 'Open heads' },
      { key: 'visibleFlowerBuds', label: 'Buds' },
      { key: 'visibleFadedHeads', label: 'Fading heads' },
      { key: 'visibleSeedHeads', label: 'Seed heads' },
      { key: 'visibleLitterLeaves', label: 'Litter leaves' },
    ]),
    yieldLine: Object.freeze({
      label: 'Modelled height × spread',
      key: 'dimensions',
      unit: 'm',
      format: (value) =>
        value
          ? `${value.heightM.toFixed(2)} × ${value.spreadM.toFixed(2)} m`
          : '—',
      note: 'Each head is one instance: a cup of bracts, a silky brush and a seed puff.',
    }),
    actions: Object.freeze([]),
    modelNote:
      '<strong>A silver mat of small rosettes.</strong> Spoon-shaped woolly leaves, silvery beneath, on runners. Thin woolly stalks carry tight clusters of white female heads in April, fluff into seed puffs in May and are gone by mid-July.',
    create(state) {
      return new Antennaria({
        seed: state.seed ?? 1799,
        leafWind: state.leafWind,
        maxYears: 20,
        ageYears: state.age,
        dayOfYear: state.day,
        seasonProfile: state.phenologyProfile,
      });
    },
  }),

  'phlox-subulata': Object.freeze({
    id: 'phlox-subulata',
    label: 'Creeping phlox',
    labelPl: 'Creeping phlox',
    cultivar: 'Species',
    species: SUBULATA_PROFILE.species,
    kicker: 'Garden digital twin · Sproutline',
    profile: SUBULATA_PROFILE,
    sources: SUBULATA_SOURCES,
    defaults: Object.freeze({ age: 5, day: 112 }),
    maxYears: 20,
    size: Object.freeze({
      heightM: SUBULATA_PROFILE.architecture.matureHeightM,
      radiusM: SUBULATA_PROFILE.architecture.matureRadiusM,
    }),
    bedRadiusM: 0.36,
    fogRange: Object.freeze([2.5, 6]),
    bedSurfaceM: -0.0002,
    shadowNormalBias: 0.0015,
    focusViews: Object.freeze([
      ['close-up', 'Close'],
      ['head-top', 'Flowers top'],
      ['top', 'Whole top'],
    ]),
    profileControl: Object.freeze({
      key: 'seasonProfile',
      label: 'Season timing',
      options: Object.freeze([
        ['typical', 'Typical'],
        ['early', 'Early'],
        ['late', 'Late'],
      ]),
    }),
    seasons: Object.freeze([
      { label: 'Winter mat', day: 20 },
      { label: 'Buds', day: 80 },
      { label: 'Peak bloom', day: 112 },
      { label: 'Fading', day: 135 },
      { label: 'Summer mat', day: 200 },
      { label: 'Autumn', day: 310 },
    ]),
    stats: Object.freeze([
      { key: 'visibleShoots', label: 'Shoot tufts' },
      { key: 'visibleFlowers', label: 'Flowers' },
      { key: 'visibleFlowerBuds', label: 'Buds' },
      { key: 'visibleHeads', label: 'Clusters' },
      { key: 'visibleLitterLeaves', label: 'Straw and fallen leaves' },
    ]),
    yieldLine: Object.freeze({
      label: 'Modelled height × spread',
      key: 'dimensions',
      unit: 'm',
      format: (value) =>
        value
          ? `${value.heightM.toFixed(2)} × ${value.spreadM.toFixed(2)} m`
          : '—',
      note: 'Each shoot tuft is one instance of real needle blades; each flower is one card.',
    }),
    actions: Object.freeze([]),
    modelNote:
      '<strong>A low needle-leaved mat.</strong> Lavender five-lobed flowers with a dark eye sheet it in April; it stays green all year, duller in winter.',
    create(state) {
      return new Phlox({
        seed: state.seed ?? 1121,
        leafWind: state.leafWind,
        maxYears: 20,
        ageYears: state.age,
        dayOfYear: state.day,
        seasonProfile: state.phenologyProfile,
      });
    },
  }),

  schizachyrium: Object.freeze({
    id: 'schizachyrium',
    label: 'Little bluestem',
    labelPl: 'Little bluestem',
    cultivar: 'Species',
    species: SCOPARIUM_PROFILE.species,
    kicker: 'Garden digital twin · Sproutline 03',
    profile: SCOPARIUM_PROFILE,
    sources: SCOPARIUM_SOURCES,
    // Late September: culms full height, silvery seed heads at their best,
    // blades just starting to turn.
    defaults: Object.freeze({ age: 5, day: 270 }),
    maxYears: 20,
    size: Object.freeze({
      heightM: SCOPARIUM_PROFILE.architecture.matureHeightM,
      radiusM: SCOPARIUM_PROFILE.architecture.matureRadiusM,
    }),
    bedRadiusM: 0.45,
    profileControl: Object.freeze({
      key: 'seasonProfile',
      label: 'Season timing',
      options: Object.freeze([
        ['typical', 'Typical'],
        ['early', 'Early'],
        ['late', 'Late'],
      ]),
    }),
    seasons: Object.freeze([
      { label: 'Winter stand', day: 25 },
      { label: 'Cut back', day: 85 },
      { label: 'Regrowth', day: 125 },
      { label: 'Leaf mound', day: 185 },
      { label: 'Culms rising', day: 225 },
      { label: 'Silver heads', day: 270 },
      { label: 'Copper', day: 320 },
    ]),
    stats: Object.freeze([
      { key: 'visibleCulms', label: 'Culms' },
      { key: 'visibleBlades', label: 'Blades' },
      { key: 'visiblePanicles', label: 'Racemes' },
      { key: 'visiblePlumes', label: 'Silvery seed heads' },
      { key: 'visibleFlowers', label: 'In bloom' },
    ]),
    yieldLine: Object.freeze({
      label: 'Modelled height × spread',
      key: 'dimensions',
      unit: 'm',
      format: (value) =>
        value
          ? `${value.heightM.toFixed(2)} × ${value.spreadM.toFixed(2)} m`
          : '—',
      note: 'Culm counts are estimates from photographs; each raceme is one alpha card whose awns live in a generated texture.',
    }),
    actions: Object.freeze([]),
    modelNote:
      '<strong>A native bunchgrass: blue-green blades, wiry culms and silver seed heads.</strong> A tight mound of narrow blades builds slowly from May; culms rise through it in August and carry small pink-purple flowers, then silvery seed heads from September. Blades turn burgundy then copper, and the clump stands through winter until the cut to 2 to 4&nbsp;inches.',
    create(state) {
      return new Schizachyrium({
        seed: state.seed ?? 1927,
        leafWind: state.leafWind,
        maxYears: 20,
        ageYears: state.age,
        dayOfYear: state.day,
        seasonProfile: state.phenologyProfile,
      });
    },
  }),

  cherrylaurel: Object.freeze({
    id: 'cherrylaurel',
    label: 'Cherry laurel',
    labelPl: 'Laurowiśnia wschodnia',
    cultivar: 'Rotundifolia',
    species: ROTUNDIFOLIA_PROFILE.species,
    kicker: 'Garden digital twin · proof 08',
    profile: ROTUNDIFOLIA_PROFILE,
    sources: ROTUNDIFOLIA_SOURCES,
    // Late April: the year's pale-green flush expands over the evergreen crown.
    defaults: Object.freeze({ age: 8, day: 119 }),
    maxYears: 50,
    size: Object.freeze({
      heightM: ROTUNDIFOLIA_PROFILE.architecture.matureHeightM,
      radiusM: ROTUNDIFOLIA_PROFILE.architecture.matureRadiusM,
    }),
    bedRadiusM: 2.6,
    profileControl: Object.freeze({
      key: 'seasonProfile',
      label: 'Season timing',
      options: Object.freeze([
        ['typical', 'Typical'],
        ['early', 'Early'],
        ['late', 'Late'],
      ]),
    }),
    seasons: Object.freeze([
      { label: 'Winter evergreen', day: 30 },
      { label: 'Bud swell', day: 96 },
      { label: 'Flowering', day: 119 },
      { label: 'Fruit set', day: 155 },
      { label: 'Fruit developing', day: 205 },
      { label: 'Ripe fruit', day: 250 },
      { label: 'Evergreen', day: 330 },
    ]),
    stats: Object.freeze([
      { key: 'visibleCanes', label: 'Framework stems' },
      { key: 'visibleLeaves', label: 'Evergreen leaves' },
    ]),
    yieldLine: Object.freeze({
      label: 'Modelled height × spread',
      key: 'dimensions',
      unit: 'm',
      format: (value) =>
        value
          ? `${value.heightM.toFixed(2)} × ${value.spreadM.toFixed(2)} m`
          : '—',
      note: 'The renderer focuses on the woody framework and evergreen foliage.',
    }),
    actions: Object.freeze([]),
    modelNote:
      '<strong>The glossy crown remains leafed through winter.</strong> This two-draw renderer intentionally models only woody stems and foliage; fresh pale-green growth expands over the older dark canopy as the year advances.',
    create(state) {
      return new Cherrylaurel({
        cultivar: 'Rotundifolia',
        seed: state.seed ?? 29,
        leafWind: state.leafWind,
        maxYears: 50,
        ageYears: state.age,
        dayOfYear: state.day,
        seasonProfile: state.phenologyProfile,
        assets: {
          bark: shrubBark('Bush 3'),
          leaf: {
            tint: 0xffffff,
            alphaTest: 0.5,
            roundedNormals: true,
          },
        },
      });
    },
  }),

  thuja: Object.freeze({
    id: 'thuja',
    label: 'Thuja',
    labelPl: 'Żywotnik zachodni',
    cultivar: 'Smaragd',
    species: SMARAGD_PROFILE.species,
    kicker: 'Garden digital twin · proof 09',
    profile: SMARAGD_PROFILE,
    sources: SMARAGD_SOURCES,
    defaults: Object.freeze({ age: 10, day: 160 }),
    maxYears: 30,
    size: Object.freeze({
      heightM: SMARAGD_PROFILE.architecture.tenYearHeightM,
      radiusM: SMARAGD_PROFILE.architecture.matureRadiusM,
    }),
    bedRadiusM: 0.82,
    profileControl: Object.freeze({
      key: 'seasonProfile',
      label: 'Season timing',
      options: Object.freeze([
        ['typical', 'Typical'],
        ['early', 'Early'],
        ['late', 'Late'],
      ]),
    }),
    seasons: Object.freeze([
      { label: 'Winter green', day: 30 },
      { label: 'Bud swell', day: 108 },
      { label: 'Fresh tips', day: 140 },
      { label: 'Summer', day: 200 },
      { label: 'Hardened', day: 270 },
      { label: 'Winter green', day: 330 },
    ]),
    stats: Object.freeze([
      { key: 'visibleBoughs', label: 'Crown samples' },
      { key: 'visibleSprays', label: 'Foliage modules' },
    ]),
    yieldLine: Object.freeze({
      label: 'Modelled height × spread',
      key: 'dimensions',
      unit: 'm',
      format: (value) =>
        value
          ? `${value.heightM.toFixed(2)} × ${value.spreadM.toFixed(2)} m`
          : '—',
      note: 'Each instanced module represents a small cluster of overlapping flat branchlets, not one of the thousands of millimetre-scale leaves.',
    }),
    actions: Object.freeze([]),
    modelNote:
      '<strong>The foliage is made of flat sprays, not needles.</strong> One merged EZ-Tree leader carries persistent scaffold and renewal cohorts; every branchlet layers four staggered pairs of independently oriented planar scale-spray fans into the closed outer shell. “Smaragd” stays emerald through winter, so the calendar grows pale spring tips but never invents deciduous loss or the wild species&rsquo; bronze winter phase.',
    create(state) {
      return new Thuja({
        cultivar: 'Smaragd',
        seed: state.seed ?? 1950,
        leafWind: state.leafWind,
        maxYears: 30,
        ageYears: state.age,
        dayOfYear: state.day,
        seasonProfile: state.phenologyProfile,
        assets: {
          bark: shrubBark('Pine Medium'),
          leaf: { tint: 0xffffff, roundedNormals: true },
        },
      });
    },
  }),
  'solidago-nemoralis': Object.freeze({
    id: 'solidago-nemoralis',
    label: 'Gray goldenrod',
    labelPl: 'Gray goldenrod',
    cultivar: 'Species',
    species: NEMORALIS_PROFILE.species,
    kicker: 'Garden digital twin · Sproutline 06',
    profile: NEMORALIS_PROFILE,
    sources: NEMORALIS_SOURCES,
    defaults: Object.freeze({ age: 5, day: 255 }),
    maxYears: 20,
    size: Object.freeze({
      heightM: NEMORALIS_PROFILE.architecture.matureHeightM,
      radiusM: NEMORALIS_PROFILE.architecture.matureRadiusM,
    }),
    bedRadiusM: 0.35,
    profileControl: Object.freeze({
      key: 'seasonProfile',
      label: 'Season timing',
      options: Object.freeze([
        ['typical', 'Typical'],
        ['early', 'Early'],
        ['late', 'Late'],
      ]),
    }),
    seasons: Object.freeze([
      { label: 'Winter stand', day: 20 },
      { label: 'Cut back', day: 85 },
      { label: 'Emerging', day: 125 },
      { label: 'Leafy stems', day: 190 },
      { label: 'Buds', day: 220 },
      { label: 'Peak bloom', day: 255 },
      { label: 'Fluff', day: 300 },
      { label: 'Winter', day: 345 },
    ]),
    stats: Object.freeze([
      { key: 'visibleStems', label: 'Stems' },
      { key: 'visibleLeaves', label: 'Leaves' },
      { key: 'visibleFlowers', label: 'Open heads' },
      { key: 'visibleFlowerBuds', label: 'Buds' },
      { key: 'visibleFadedHeads', label: 'Fading heads' },
      { key: 'visibleSeedHeads', label: 'Seed heads' },
      { key: 'visibleLitterLeaves', label: 'Litter leaves' },
    ]),
    yieldLine: Object.freeze({
      label: 'Modelled height × spread',
      key: 'dimensions',
      unit: 'm',
      format: (value) =>
        value
          ? `${value.heightM.toFixed(2)} × ${value.spreadM.toFixed(2)} m`
          : '—',
      note: 'Each instance is one cluster of about eight heads painted on crossed cards, riding the outer side of the arching stem.',
    }),
    actions: Object.freeze([]),
    modelNote:
      '<strong>A slowly widening clump of thin, unbranched stems that hook over at the top.</strong> Each stem carries a one-sided plume of crowded yellow clusters that open from the lower end of the arch to its tip, from late August to early November, then goes to gray-white fluff. The dead stems stand through winter over brown litter until they are cut in late winter, and the clump thins after about age five as old crowns die.',
    create(state) {
      return new Solidago({
        seed: state.seed ?? 1796,
        leafWind: state.leafWind,
        maxYears: 20,
        ageYears: state.age,
        dayOfYear: state.day,
        seasonProfile: state.phenologyProfile,
      });
    },
  }),

  schizachyrium: Object.freeze({
    id: 'schizachyrium',
    label: 'Little bluestem',
    labelPl: 'Little bluestem',
    cultivar: 'Species',
    species: SCOPARIUM_PROFILE.species,
    kicker: 'Garden digital twin · Sproutline 03',
    profile: SCOPARIUM_PROFILE,
    sources: SCOPARIUM_SOURCES,
    // Late September: culms full height, silvery seed heads at their best,
    // blades just starting to turn.
    defaults: Object.freeze({ age: 5, day: 270 }),
    maxYears: 20,
    size: Object.freeze({
      heightM: SCOPARIUM_PROFILE.architecture.matureHeightM,
      radiusM: SCOPARIUM_PROFILE.architecture.matureRadiusM,
    }),
    bedRadiusM: 0.45,
    profileControl: Object.freeze({
      key: 'seasonProfile',
      label: 'Season timing',
      options: Object.freeze([
        ['typical', 'Typical'],
        ['early', 'Early'],
        ['late', 'Late'],
      ]),
    }),
    seasons: Object.freeze([
      { label: 'Winter stand', day: 25 },
      { label: 'Cut back', day: 85 },
      { label: 'Regrowth', day: 125 },
      { label: 'Leaf mound', day: 185 },
      { label: 'Culms rising', day: 225 },
      { label: 'Silver heads', day: 270 },
      { label: 'Copper', day: 320 },
    ]),
    stats: Object.freeze([
      { key: 'visibleCulms', label: 'Culms' },
      { key: 'visibleBlades', label: 'Blades' },
      { key: 'visiblePanicles', label: 'Racemes' },
      { key: 'visiblePlumes', label: 'Silvery seed heads' },
      { key: 'visibleFlowers', label: 'In bloom' },
    ]),
    yieldLine: Object.freeze({
      label: 'Modelled height × spread',
      key: 'dimensions',
      unit: 'm',
      format: (value) =>
        value
          ? `${value.heightM.toFixed(2)} × ${value.spreadM.toFixed(2)} m`
          : '—',
      note: 'Culm counts are estimates from photographs; each raceme is one alpha card whose awns live in a generated texture.',
    }),
    actions: Object.freeze([]),
    modelNote:
      '<strong>A native bunchgrass: blue-green blades, wiry culms and silver seed heads.</strong> A tight mound of narrow blades builds slowly from May; culms rise through it in August and carry small pink-purple flowers, then silvery seed heads from September. Blades turn burgundy then copper, and the clump stands through winter until the cut to 2 to 4&nbsp;inches.',
    create(state) {
      return new Schizachyrium({
        seed: state.seed ?? 1927,
        leafWind: state.leafWind,
        maxYears: 20,
        ageYears: state.age,
        dayOfYear: state.day,
        seasonProfile: state.phenologyProfile,
      });
    },
  }),

  cherrylaurel: Object.freeze({
    id: 'cherrylaurel',
    label: 'Cherry laurel',
    labelPl: 'Laurowiśnia wschodnia',
    cultivar: 'Rotundifolia',
    species: ROTUNDIFOLIA_PROFILE.species,
    kicker: 'Garden digital twin · proof 08',
    profile: ROTUNDIFOLIA_PROFILE,
    sources: ROTUNDIFOLIA_SOURCES,
    // Late April: the year's pale-green flush expands over the evergreen crown.
    defaults: Object.freeze({ age: 8, day: 119 }),
    maxYears: 50,
    size: Object.freeze({
      heightM: ROTUNDIFOLIA_PROFILE.architecture.matureHeightM,
      radiusM: ROTUNDIFOLIA_PROFILE.architecture.matureRadiusM,
    }),
    bedRadiusM: 2.6,
    profileControl: Object.freeze({
      key: 'seasonProfile',
      label: 'Season timing',
      options: Object.freeze([
        ['typical', 'Typical'],
        ['early', 'Early'],
        ['late', 'Late'],
      ]),
    }),
    seasons: Object.freeze([
      { label: 'Winter evergreen', day: 30 },
      { label: 'Bud swell', day: 96 },
      { label: 'Flowering', day: 119 },
      { label: 'Fruit set', day: 155 },
      { label: 'Fruit developing', day: 205 },
      { label: 'Ripe fruit', day: 250 },
      { label: 'Evergreen', day: 330 },
    ]),
    stats: Object.freeze([
      { key: 'visibleCanes', label: 'Framework stems' },
      { key: 'visibleLeaves', label: 'Evergreen leaves' },
    ]),
    yieldLine: Object.freeze({
      label: 'Modelled height × spread',
      key: 'dimensions',
      unit: 'm',
      format: (value) =>
        value
          ? `${value.heightM.toFixed(2)} × ${value.spreadM.toFixed(2)} m`
          : '—',
      note: 'The renderer focuses on the woody framework and evergreen foliage.',
    }),
    actions: Object.freeze([]),
    modelNote:
      '<strong>The glossy crown remains leafed through winter.</strong> This two-draw renderer intentionally models only woody stems and foliage; fresh pale-green growth expands over the older dark canopy as the year advances.',
    create(state) {
      return new Cherrylaurel({
        cultivar: 'Rotundifolia',
        seed: state.seed ?? 29,
        leafWind: state.leafWind,
        maxYears: 50,
        ageYears: state.age,
        dayOfYear: state.day,
        seasonProfile: state.phenologyProfile,
        assets: {
          bark: shrubBark('Bush 3'),
          leaf: {
            tint: 0xffffff,
            alphaTest: 0.5,
            roundedNormals: true,
          },
        },
      });
    },
  }),

  thuja: Object.freeze({
    id: 'thuja',
    label: 'Thuja',
    labelPl: 'Żywotnik zachodni',
    cultivar: 'Smaragd',
    species: SMARAGD_PROFILE.species,
    kicker: 'Garden digital twin · proof 09',
    profile: SMARAGD_PROFILE,
    sources: SMARAGD_SOURCES,
    defaults: Object.freeze({ age: 10, day: 160 }),
    maxYears: 30,
    size: Object.freeze({
      heightM: SMARAGD_PROFILE.architecture.tenYearHeightM,
      radiusM: SMARAGD_PROFILE.architecture.matureRadiusM,
    }),
    bedRadiusM: 0.82,
    profileControl: Object.freeze({
      key: 'seasonProfile',
      label: 'Season timing',
      options: Object.freeze([
        ['typical', 'Typical'],
        ['early', 'Early'],
        ['late', 'Late'],
      ]),
    }),
    seasons: Object.freeze([
      { label: 'Winter green', day: 30 },
      { label: 'Bud swell', day: 108 },
      { label: 'Fresh tips', day: 140 },
      { label: 'Summer', day: 200 },
      { label: 'Hardened', day: 270 },
      { label: 'Winter green', day: 330 },
    ]),
    stats: Object.freeze([
      { key: 'visibleBoughs', label: 'Crown samples' },
      { key: 'visibleSprays', label: 'Foliage modules' },
    ]),
    yieldLine: Object.freeze({
      label: 'Modelled height × spread',
      key: 'dimensions',
      unit: 'm',
      format: (value) =>
        value
          ? `${value.heightM.toFixed(2)} × ${value.spreadM.toFixed(2)} m`
          : '—',
      note: 'Each instanced module represents a small cluster of overlapping flat branchlets, not one of the thousands of millimetre-scale leaves.',
    }),
    actions: Object.freeze([]),
    modelNote:
      '<strong>The foliage is made of flat sprays, not needles.</strong> One merged EZ-Tree leader carries persistent scaffold and renewal cohorts; every branchlet layers four staggered pairs of independently oriented planar scale-spray fans into the closed outer shell. “Smaragd” stays emerald through winter, so the calendar grows pale spring tips but never invents deciduous loss or the wild species&rsquo; bronze winter phase.',
    create(state) {
      return new Thuja({
        cultivar: 'Smaragd',
        seed: state.seed ?? 1950,
        leafWind: state.leafWind,
        maxYears: 30,
        ageYears: state.age,
        dayOfYear: state.day,
        seasonProfile: state.phenologyProfile,
        assets: {
          bark: shrubBark('Pine Medium'),
          leaf: { tint: 0xffffff, roundedNormals: true },
        },
      });
    },
  }),
});

export const DEFAULT_PLANT_ID = 'hydrangea';

export function getPlantDescriptor(id) {
  return PLANTS[id] ?? PLANTS[DEFAULT_PLANT_ID];
}

export function plantReviewViews(descriptor) {
  return reviewViews(descriptor.size);
}

/** Names of the close views a plant aims by itself (`plant.reviewFocus(name)`), if it offers any. */
export function plantFocusViews(descriptor) {
  return descriptor.focusViews ?? [];
}

export const PLANT_IDS = Object.freeze(Object.keys(PLANTS));
