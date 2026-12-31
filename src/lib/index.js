export { Tree } from './tree.js';
export { Trellis } from './trellis.js';
export { TreePreset } from './presets/index.js';
export { Billboard, ShadowCast, TreeType } from './enums.js';
export { PlantRenderer } from './plant-renderer.js';
// Optional, caller-driven. Nothing in the library constructs one: a plant's
// level is set by `setLevel`, never by a camera.
export {
  normalizePlantLODLevels,
  PlantLODController,
  selectPlantLODLevel,
} from './plant-lod.js';

export { Blackcurrant } from './plants/blackcurrant/blackcurrant.js';
export {
  dayOfYear,
  calendarLabel,
  monthDayToDay,
  isLeapYear,
} from './calendar.js';
export { TISEL_PROFILE, TISEL_SOURCES } from './plants/blackcurrant/tisel.js';
export {
  getTiselPhenology,
  getTiselCareHints,
  TISEL_CALENDAR,
  TISEL_CALENDAR_PROVENANCE,
} from './plants/blackcurrant/phenology.js';

export { Forsythia } from './plants/forsythia/forsythia.js';
export {
  LYNWOOD_PROFILE,
  LYNWOOD_SOURCES,
} from './plants/forsythia/lynwood.js';
export {
  getLynwoodPhenology,
  getLynwoodCareHints,
  LYNWOOD_CALENDAR,
  LYNWOOD_CALENDAR_PROVENANCE,
  LYNWOOD_REGION_OBSERVATIONS,
} from './plants/forsythia/phenology.js';
export {
  createLynwoodModel,
  evaluateLynwoodModel,
} from './plants/forsythia/model.js';

export { Hydrangea } from './plants/hydrangea/hydrangea.js';
export {
  LIMELIGHT_PROFILE,
  LIMELIGHT_SOURCES,
} from './plants/hydrangea/limelight.js';
export {
  getLimelightPhenology,
  getLimelightCareHints,
  getLimelightCalendar,
  LIMELIGHT_CALENDAR,
  LIMELIGHT_CALENDAR_PROVENANCE,
  LIMELIGHT_PHASE_ASSUMPTIONS,
  LIMELIGHT_SEASON_PROFILES,
} from './plants/hydrangea/phenology.js';
export {
  createLimelightModel,
  evaluateLimelightModel,
} from './plants/hydrangea/model.js';

export { Miscanthus } from './plants/miscanthus/miscanthus.js';
export {
  MALEPARTUS_PROFILE,
  MALEPARTUS_SOURCES,
} from './plants/miscanthus/malepartus.js';
export {
  getMalepartusPhenology,
  getMalepartusCareHints,
  getMalepartusCalendar,
  MALEPARTUS_CALENDAR,
  MALEPARTUS_CALENDAR_PROVENANCE,
  MALEPARTUS_PHASE_ASSUMPTIONS,
  MALEPARTUS_SEASON_PROFILES,
} from './plants/miscanthus/phenology.js';
export {
  createMalepartusModel,
  evaluateMalepartusModel,
} from './plants/miscanthus/model.js';

export { Pennisetum } from './plants/pennisetum/pennisetum.js';
export { HAMELN_PROFILE, HAMELN_SOURCES } from './plants/pennisetum/hameln.js';
export {
  getHamelnPhenology,
  getHamelnCareHints,
  getHamelnCalendar,
  HAMELN_CALENDAR,
  HAMELN_CALENDAR_PROVENANCE,
  HAMELN_PHASE_ASSUMPTIONS,
  HAMELN_SEASON_PROFILES,
} from './plants/pennisetum/phenology.js';
export {
  createHamelnModel,
  evaluateHamelnModel,
} from './plants/pennisetum/model.js';
export { Lavender } from './plants/lavender/lavender.js';
export {
  HIDCOTE_PROFILE,
  HIDCOTE_RENDER_PRIORS,
  HIDCOTE_SOURCES,
} from './plants/lavender/hidcote.js';
export {
  getHidcotePhenology,
  getHidcoteCareHints,
  getHidcoteCalendar,
  HIDCOTE_CALENDAR,
  HIDCOTE_CALENDAR_PROVENANCE,
  HIDCOTE_PHASE_ASSUMPTIONS,
  HIDCOTE_REGION_OBSERVATIONS,
} from './plants/lavender/phenology.js';
export {
  createHidcoteModel,
  evaluateHidcoteModel,
} from './plants/lavender/model.js';

export { Echinacea } from './plants/echinacea/echinacea.js';
export { MAGNUS_PROFILE, MAGNUS_SOURCES } from './plants/echinacea/magnus.js';
export {
  getMagnusPhenology,
  getMagnusCareHints,
  getMagnusCalendar,
  MAGNUS_CALENDAR,
  MAGNUS_CALENDAR_PROVENANCE,
  MAGNUS_PHASE_ASSUMPTIONS,
  MAGNUS_SEASON_PROFILES,
} from './plants/echinacea/phenology.js';
export {
  createMagnusModel,
  evaluateMagnusModel,
} from './plants/echinacea/model.js';

export { Eutrochium } from './plants/eutrochium/eutrochium.js';
export {
  MACULATUM_PROFILE,
  MACULATUM_RENDER_ASSUMPTIONS,
  MACULATUM_SOURCES,
} from './plants/eutrochium/maculatum.js';
export {
  getMaculatumPhenology,
  getMaculatumCareHints,
  getMaculatumCalendar,
  MACULATUM_CALENDAR,
  MACULATUM_CALENDAR_PROVENANCE,
  MACULATUM_PHASE_ASSUMPTIONS,
  MACULATUM_SEASON_PROFILES,
} from './plants/eutrochium/phenology.js';
export {
  createMaculatumModel,
  evaluateMaculatumModel,
} from './plants/eutrochium/model.js';

export { Heliopsis } from './plants/heliopsis/heliopsis.js';
export {
  HELIANTHOIDES_PROFILE,
  HELIANTHOIDES_RENDER_ASSUMPTIONS,
  HELIANTHOIDES_SOURCES,
} from './plants/heliopsis/helianthoides.js';
export {
  getHelianthoidesPhenology,
  getHelianthoidesCareHints,
  getHelianthoidesCalendar,
  HELIANTHOIDES_CALENDAR,
  HELIANTHOIDES_CALENDAR_PROVENANCE,
  HELIANTHOIDES_PHASE_ASSUMPTIONS,
  HELIANTHOIDES_SEASON_PROFILES,
} from './plants/heliopsis/phenology.js';
export {
  createHelianthoidesModel,
  evaluateHelianthoidesModel,
} from './plants/heliopsis/model.js';

export { Ratibida } from './plants/ratibida/ratibida.js';
export {
  PINNATA_PROFILE,
  PINNATA_RENDER_ASSUMPTIONS,
  PINNATA_SOURCES,
} from './plants/ratibida/pinnata.js';
export {
  getPinnataPhenology,
  getPinnataCareHints,
  getPinnataCalendar,
  PINNATA_CALENDAR,
  PINNATA_CALENDAR_PROVENANCE,
  PINNATA_PHASE_ASSUMPTIONS,
  PINNATA_SEASON_PROFILES,
} from './plants/ratibida/phenology.js';
export {
  createPinnataModel,
  evaluatePinnataModel,
} from './plants/ratibida/model.js';

export { Coreopsis } from './plants/coreopsis/coreopsis.js';
export {
  LANCEOLATA_PROFILE,
  LANCEOLATA_RENDER_ASSUMPTIONS,
  LANCEOLATA_SOURCES,
} from './plants/coreopsis/lanceolata.js';
export {
  getCoreopsisPhenology,
  getCoreopsisCareHints,
  getCoreopsisCalendar,
  COREOPSIS_SEASON_PROFILES,
} from './plants/coreopsis/phenology.js';
export {
  createCoreopsisModel,
  evaluateCoreopsisModel,
} from './plants/coreopsis/model.js';

export { Symphyotrichum } from './plants/symphyotrichum/symphyotrichum.js';
export {
  NOVAE_ANGLIAE_PROFILE,
  NOVAE_ANGLIAE_RENDER_ASSUMPTIONS,
  NOVAE_ANGLIAE_SOURCES,
} from './plants/symphyotrichum/novaeangliae.js';
export {
  getNovaeAngliaePhenology,
  getNovaeAngliaeCareHints,
  getNovaeAngliaeCalendar,
  NOVAE_ANGLIAE_CALENDAR,
  NOVAE_ANGLIAE_CALENDAR_PROVENANCE,
  NOVAE_ANGLIAE_PHASE_ASSUMPTIONS,
  NOVAE_ANGLIAE_SEASON_PROFILES,
  getLaeveCalendar,
  getLaeveCareHints,
  getLaevePhenology,
  LAEVE_CALENDAR,
  LAEVE_CALENDAR_PROVENANCE,
  LAEVE_PHASE_ASSUMPTIONS,
} from './plants/symphyotrichum/phenology.js';
export {
  createNovaeAngliaeModel,
  evaluateNovaeAngliaeModel,
  createSymphyotrichumModel,
  evaluateSymphyotrichumModel,
  SYMPHYOTRICHUM_SPECIES_KEYS,
} from './plants/symphyotrichum/model.js';
export {
  LAEVE_MODEL_PARAMS,
  LAEVE_PROFILE,
  LAEVE_RENDER_ASSUMPTIONS,
  LAEVE_SOURCES,
} from './plants/symphyotrichum/laeve.js';

export { Solidago } from './plants/solidago/solidago.js';
export {
  NEMORALIS_PROFILE,
  NEMORALIS_RENDER_ASSUMPTIONS,
  NEMORALIS_SOURCES,
} from './plants/solidago/nemoralis.js';
export {
  getNemoralisPhenology,
  getNemoralisCareHints,
  getNemoralisCalendar,
  NEMORALIS_CALENDAR,
  NEMORALIS_CALENDAR_PROVENANCE,
  NEMORALIS_PHASE_ASSUMPTIONS,
  NEMORALIS_SEASON_PROFILES,
} from './plants/solidago/phenology.js';
export {
  createNemoralisModel,
  evaluateNemoralisModel,
} from './plants/solidago/model.js';

export { Monarda } from './plants/monarda/monarda.js';
export {
  FISTULOSA_PROFILE,
  FISTULOSA_RENDER_ASSUMPTIONS,
  FISTULOSA_SOURCES,
} from './plants/monarda/fistulosa.js';
export {
  getFistulosaPhenology,
  getFistulosaCareHints,
  getFistulosaCalendar,
  FISTULOSA_CALENDAR,
  FISTULOSA_CALENDAR_PROVENANCE,
  FISTULOSA_PHASE_ASSUMPTIONS,
  FISTULOSA_SEASON_PROFILES,
} from './plants/monarda/phenology.js';
export {
  createFistulosaModel,
  evaluateFistulosaModel,
} from './plants/monarda/model.js';

export { Lobelia } from './plants/lobelia/lobelia.js';
export {
  CARDINALIS_PROFILE,
  CARDINALIS_RENDER_ASSUMPTIONS,
  CARDINALIS_SOURCES,
} from './plants/lobelia/cardinalis.js';
export {
  getCardinalisPhenology,
  getCardinalisCareHints,
  getCardinalisCalendar,
  CARDINALIS_CALENDAR,
  CARDINALIS_CALENDAR_PROVENANCE,
  CARDINALIS_PHASE_ASSUMPTIONS,
  CARDINALIS_SEASON_PROFILES,
} from './plants/lobelia/phenology.js';
export {
  createCardinalisModel,
  evaluateCardinalisModel,
} from './plants/lobelia/model.js';
export { Verbena } from './plants/verbena/verbena.js';
export {
  STRICTA_PROFILE,
  STRICTA_RENDER_ASSUMPTIONS,
  STRICTA_SOURCES,
} from './plants/verbena/stricta.js';
export {
  getVerbenaPhenology,
  getVerbenaCareHints,
  getVerbenaCalendar,
  STRICTA_CALENDAR,
  STRICTA_CALENDAR_PROVENANCE,
  STRICTA_PHASE_ASSUMPTIONS,
  STRICTA_SEASON_PROFILES,
} from './plants/verbena/phenology.js';
export {
  createVerbenaModel,
  evaluateVerbenaModel,
} from './plants/verbena/model.js';
export { Lateriflorum } from './plants/lateriflorum/lateriflorum.js';
export {
  CALICO_PROFILE,
  CALICO_RENDER_ASSUMPTIONS,
  CALICO_SOURCES,
} from './plants/lateriflorum/calico.js';
export {
  getCalicoPhenology,
  getCalicoCareHints,
  getCalicoCalendar,
  CALICO_CALENDAR,
  CALICO_CALENDAR_PROVENANCE,
  CALICO_PHASE_ASSUMPTIONS,
  CALICO_SEASON_PROFILES,
} from './plants/lateriflorum/phenology.js';
export {
  createLateriflorumModel,
  evaluateLateriflorumModel,
} from './plants/lateriflorum/model.js';

export { Pycnanthemum } from './plants/pycnanthemum/pycnanthemum.js';
export {
  TENUIFOLIUM_PROFILE,
  TENUIFOLIUM_RENDER_ASSUMPTIONS,
  TENUIFOLIUM_SOURCES,
} from './plants/pycnanthemum/tenuifolium.js';
export {
  getTenuifoliumPhenology,
  getTenuifoliumCareHints,
  getTenuifoliumCalendar,
  TENUIFOLIUM_CALENDAR,
  TENUIFOLIUM_CALENDAR_PROVENANCE,
  TENUIFOLIUM_PHASE_ASSUMPTIONS,
  TENUIFOLIUM_SEASON_PROFILES,
} from './plants/pycnanthemum/phenology.js';
export {
  createTenuifoliumModel,
  evaluateTenuifoliumModel,
} from './plants/pycnanthemum/model.js';
export { LobeliaSiphilitica } from './plants/lobelia/lobelia-siphilitica.js';
export {
  SIPHILITICA_PROFILE,
  SIPHILITICA_RENDER_ASSUMPTIONS,
  SIPHILITICA_SOURCES,
} from './plants/lobelia/siphilitica.js';
export {
  getSiphiliticaPhenology,
  getSiphiliticaCareHints,
  getSiphiliticaCalendar,
  SIPHILITICA_CALENDAR,
  SIPHILITICA_CALENDAR_PROVENANCE,
  SIPHILITICA_PHASE_ASSUMPTIONS,
  SIPHILITICA_SEASON_PROFILES,
} from './plants/lobelia/siphilitica-phenology.js';
export {
  createSiphiliticaModel,
  evaluateSiphiliticaModel,
} from './plants/lobelia/siphilitica-model.js';
export { Packera } from './plants/packera/packera.js';
export {
  AUREA_PROFILE,
  AUREA_RENDER_ASSUMPTIONS,
  AUREA_SOURCES,
} from './plants/packera/aurea.js';
export {
  getAureaPhenology,
  getAureaCareHints,
  getAureaCalendar,
  AUREA_CALENDAR,
  AUREA_CALENDAR_PROVENANCE,
  AUREA_PHASE_ASSUMPTIONS,
  AUREA_SEASON_PROFILES,
} from './plants/packera/phenology.js';
export {
  createAureaModel,
  evaluateAureaModel,
} from './plants/packera/model.js';

export { Heuchera } from './plants/heuchera/heuchera.js';
export {
  AMERICANA_PROFILE,
  AMERICANA_RENDER_ASSUMPTIONS,
  AMERICANA_SOURCES,
} from './plants/heuchera/americana.js';
export {
  getAmericanaPhenology,
  getAmericanaCareHints,
  getAmericanaCalendar,
  AMERICANA_CALENDAR,
  AMERICANA_CALENDAR_PROVENANCE,
  AMERICANA_PHASE_ASSUMPTIONS,
  AMERICANA_SEASON_PROFILES,
} from './plants/heuchera/phenology.js';
export {
  createAmericanaModel,
  evaluateAmericanaModel,
} from './plants/heuchera/model.js';

export { Allium } from './plants/allium/allium.js';
export {
  CERNUUM_PROFILE,
  CERNUUM_RENDER_ASSUMPTIONS,
  CERNUUM_SOURCES,
} from './plants/allium/cernuum.js';
export {
  getCernuumPhenology,
  getCernuumCareHints,
  getCernuumCalendar,
  CERNUUM_CALENDAR,
  CERNUUM_CALENDAR_PROVENANCE,
  CERNUUM_PHASE_ASSUMPTIONS,
  CERNUUM_SEASON_PROFILES,
} from './plants/allium/phenology.js';
export {
  createCernuumModel,
  evaluateCernuumModel,
} from './plants/allium/model.js';
export { Antennaria } from './plants/antennaria/antennaria.js';
export {
  NEGLECTA_PROFILE,
  NEGLECTA_RENDER_ASSUMPTIONS,
  NEGLECTA_SOURCES,
} from './plants/antennaria/neglecta.js';
export {
  getNeglectaPhenology,
  getNeglectaCareHints,
  getNeglectaCalendar,
  NEGLECTA_CALENDAR,
  NEGLECTA_CALENDAR_PROVENANCE,
  NEGLECTA_PHASE_ASSUMPTIONS,
  NEGLECTA_SEASON_PROFILES,
} from './plants/antennaria/phenology.js';
export {
  createNeglectaModel,
  evaluateNeglectaModel,
} from './plants/antennaria/model.js';

export { Phlox } from './plants/phlox/phlox.js';
export {
  SUBULATA_PROFILE,
  SUBULATA_RENDER_ASSUMPTIONS,
  SUBULATA_SOURCES,
} from './plants/phlox/subulata.js';
export {
  getPhloxPhenology,
  getPhloxCareHints,
  getPhloxCalendar,
  PHLOX_SEASON_PROFILES,
} from './plants/phlox/phenology.js';
export {
  createPhloxModel,
  evaluatePhloxModel,
} from './plants/phlox/model.js';

export { Schizachyrium } from './plants/schizachyrium/schizachyrium.js';
export {
  SCOPARIUM_PROFILE,
  SCOPARIUM_RENDER_ASSUMPTIONS,
  SCOPARIUM_SOURCES,
} from './plants/schizachyrium/scoparium.js';
export {
  getScopariumPhenology,
  getScopariumCareHints,
  getScopariumCalendar,
  SCOPARIUM_CALENDAR,
  SCOPARIUM_CALENDAR_PROVENANCE,
  SCOPARIUM_PHASE_ASSUMPTIONS,
  SCOPARIUM_SEASON_PROFILES,
} from './plants/schizachyrium/phenology.js';
export {
  createScopariumModel,
  evaluateScopariumModel,
} from './plants/schizachyrium/model.js';

export { Cherrylaurel } from './plants/cherrylaurel/cherrylaurel.js';
export {
  ROTUNDIFOLIA_PROFILE,
  ROTUNDIFOLIA_SOURCES,
} from './plants/cherrylaurel/rotundifolia.js';
export {
  getRotundifoliaPhenology,
  getRotundifoliaCareHints,
  getRotundifoliaCalendar,
  ROTUNDIFOLIA_CALENDAR,
  ROTUNDIFOLIA_CALENDAR_PROVENANCE,
  ROTUNDIFOLIA_PHASE_ASSUMPTIONS,
  ROTUNDIFOLIA_SEASON_PROFILES,
} from './plants/cherrylaurel/phenology.js';
export {
  createRotundifoliaModel,
  evaluateRotundifoliaModel,
} from './plants/cherrylaurel/model.js';

export { Thuja } from './plants/thuja/thuja.js';
export {
  SMARAGD_PROFILE,
  SMARAGD_RENDER_PRIORS,
  SMARAGD_SOURCES,
} from './plants/thuja/smaragd.js';
export {
  getSmaragdCalendar,
  getSmaragdPhenology,
  getSmaragdCareHints,
  SMARAGD_CALENDAR,
  SMARAGD_CALENDAR_PROVENANCE,
  SMARAGD_PHASE_ASSUMPTIONS,
  SMARAGD_SEASON_PROFILES,
} from './plants/thuja/phenology.js';
export {
  createSmaragdModel,
  evaluateSmaragdModel,
} from './plants/thuja/model.js';

export { Stylophorum } from './plants/stylophorum/stylophorum.js';
export {
  DIPHYLLUM_PROFILE,
  DIPHYLLUM_RENDER_ASSUMPTIONS,
  DIPHYLLUM_SOURCES,
} from './plants/stylophorum/diphyllum.js';
export {
  getDiphyllumPhenology,
  getDiphyllumCareHints,
  getDiphyllumCalendar,
  DIPHYLLUM_CALENDAR,
  DIPHYLLUM_CALENDAR_PROVENANCE,
  DIPHYLLUM_PHASE_ASSUMPTIONS,
  DIPHYLLUM_SEASON_PROFILES,
} from './plants/stylophorum/phenology.js';
export {
  createDiphyllumModel,
  evaluateDiphyllumModel,
} from './plants/stylophorum/model.js';
export { Rudbeckia } from './plants/rudbeckia/rudbeckia.js';
export {
  HIRTA_PROFILE,
  HIRTA_RENDER_ASSUMPTIONS,
  HIRTA_SOURCES,
} from './plants/rudbeckia/hirta.js';
export {
  RUDBECKIA_SEASON_PROFILES,
  getRudbeckiaCareHints,
  getRudbeckiaPhenology,
} from './plants/rudbeckia/phenology.js';
export {
  createRudbeckiaModel,
  evaluateRudbeckiaModel,
} from './plants/rudbeckia/model.js';

export { Fulgida } from './plants/fulgida/fulgida.js';
export {
  FULGIDA_PROFILE,
  FULGIDA_RENDER_ASSUMPTIONS,
  FULGIDA_SOURCES,
} from './plants/fulgida/orange.js';
export {
  FULGIDA_SEASON_PROFILES,
  getFulgidaCareHints,
  getFulgidaPhenology,
} from './plants/fulgida/phenology.js';
export {
  createFulgidaModel,
  evaluateFulgidaModel,
} from './plants/fulgida/model.js';
