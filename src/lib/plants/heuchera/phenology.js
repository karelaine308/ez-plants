import { dayOfYear } from '../../calendar.js';
import { AMERICANA_SOURCES } from './americana.js';

const clamp01 = (value) => Math.max(0, Math.min(1, value));
const progress = (value, start, end) => clamp01((value - start) / Math.max(1, end - start));

/** Weather-timing brackets around the central-Ohio baseline. */
export const AMERICANA_SEASON_PROFILES = Object.freeze({
  typical: Object.freeze({ label: 'Typical central-Ohio season', dayOffset: 0, observedAnchor: true }),
  early: Object.freeze({ label: 'Early warm season', dayOffset: -10, observedAnchor: false }),
  late: Object.freeze({ label: 'Late cool season', dayOffset: 10, observedAnchor: false }),
});

/**
 * Continuous renderer calendar. The May to June bloom and its median follow the
 * Ohio iNaturalist weekly counts; every other date is a declared assumption
 * (library rule 3).
 */
export const AMERICANA_PHASE_ASSUMPTIONS = Object.freeze({
  baseline: Object.freeze({
    // Last year's stalks are cut back (1 to 15 March).
    cutbackStart: 60,
    cutbackEnd: 74,
    // New leaves from about 21 March; old winter leaves drop to litter under them
    // (removalStart to removalEnd), and the litter is gone by 15 May.
    leafEmergenceStart: 80,
    leafEmergenceEnd: 135,
    removalStart: 96,
    removalEnd: 120,
    litterEnd: 135,
    stalkEmergenceStart: 110,
    stalkFullHeight: 140,
    // Flower open days (the model spreads the bulk over openStart..openEnd).
    firstOpen: 125,
    openStart: 138,
    openEnd: 156,
    floweringPeak: 152,
    floweringEnd: 181,
    // A flush of new leaves once bloom finishes.
    flushStart: 170,
    flushEnd: 200,
    capsuleBrownStart: 183,
    autumnStart: 274,
    autumnEnd: 320,
    winterStart: 305,
    winterEnd: 350,
  }),
  note: 'The May to June bloom and its late-May median are observations; every stage date is a renderer assumption.',
});

function createCalendar(seasonProfile = 'typical', offsetDays = 0) {
  if (!Object.hasOwn(AMERICANA_SEASON_PROFILES, seasonProfile)) {
    throw new RangeError("seasonProfile must be 'typical', 'early' or 'late'");
  }
  if (!Number.isFinite(offsetDays) || Math.abs(offsetDays) > 30) {
    throw new RangeError('offsetDays must be a finite number from -30 to 30');
  }
  const total = AMERICANA_SEASON_PROFILES[seasonProfile].dayOffset + Math.round(offsetDays);
  const shift = (day) => Math.max(1, Math.min(365, day + total));
  return Object.freeze(
    Object.fromEntries(Object.entries(AMERICANA_PHASE_ASSUMPTIONS.baseline).map(([key, day]) => [key, shift(day)])),
  );
}

export function getAmericanaCalendar({ seasonProfile = 'typical', offsetDays = 0 } = {}) {
  return createCalendar(seasonProfile, offsetDays);
}

export const AMERICANA_CALENDAR = createCalendar();

export const AMERICANA_CALENDAR_PROVENANCE = Object.freeze({
  observationProfile: 'May to June bloom in Ohio iNaturalist counts (median week 22); winter rosettes in Ohio photographs from December to February',
  seasonProfiles: AMERICANA_SEASON_PROFILES,
  assumptions: AMERICANA_PHASE_ASSUMPTIONS,
  sources: Object.freeze([AMERICANA_SOURCES.inaturalist.url, AMERICANA_SOURCES.illinoisWildflowers.url]),
});

function seasonFor(day) {
  if (day >= 60 && day <= 151) return 'spring';
  if (day >= 152 && day <= 243) return 'summer';
  if (day >= 244 && day <= 334) return 'autumn';
  return 'winter';
}

function stageFor(day, c) {
  if (day < c.leafEmergenceStart) return ['winter-rosette', 'Flattened coloured leaves; tan stalks until the March cutback', '00'];
  if (day < c.stalkEmergenceStart) return ['emergence', 'New purplish-brown leaves from the crown', '11'];
  if (day < c.firstOpen) return ['stalks-rising', 'Stalks rising with tight buds', '51'];
  if (day < c.openStart) return ['first-flowers', 'First tiny bells opening', '61'];
  if (day < c.floweringPeak + 14) return ['peak-flowering', 'Airy sprays of greenish bells over the mound', '65'];
  if (day < c.floweringEnd) return ['late-flowering', 'Most bells turning to capsules', '69'];
  if (day < c.autumnStart) return ['seed', 'Brown capsules on tan stalks over a green mound', '87'];
  if (day < c.winterStart) return ['autumn', 'Leaves turning purple, red, bronze and gold', '92'];
  return ['winter', 'Flattened coloured rosette, tan stalks standing', '97'];
}

/** Continuous state for one leap-neutral calendar day. */
export function getAmericanaPhenology(value = 152, { seasonProfile = 'typical', offsetDays = 0 } = {}) {
  const day = dayOfYear(value);
  const calendar = createCalendar(seasonProfile, offsetDays);
  const [phase, label, bbch] = stageFor(day, calendar);
  return Object.freeze({
    dayOfYear: day,
    season: seasonFor(day),
    phase,
    stage: label,
    label,
    bbch,
    bbchCode: bbch,
    bbchScale: 'general',
    seasonProfile,
    seasonProfileLabel: AMERICANA_SEASON_PROFILES[seasonProfile].label,
    offsetDays: Math.round(offsetDays),
    calendar,
    shiftDays: calendar.floweringPeak - AMERICANA_PHASE_ASSUMPTIONS.baseline.floweringPeak,
    stalkProgress: progress(day, calendar.stalkEmergenceStart, calendar.stalkFullHeight),
    emergenceProgress: progress(day, calendar.leafEmergenceStart, calendar.leafEmergenceEnd),
    autumnProgress: progress(day, calendar.autumnStart, calendar.autumnEnd),
    winterProgress: progress(day, calendar.winterStart, calendar.winterEnd),
    flowersOnCurrentSeasonStems: true,
    foliageDeciduous: false,
    winterSeedHeadsRetained: true,
  });
}

const hint = (id, category, priority, title, message, source) =>
  Object.freeze({ id, category, priority, title, message, source });

/** Care guidance relevant to the selected day. */
export function getAmericanaCareHints(value = 152, { seasonProfile = 'typical', offsetDays = 0 } = {}) {
  const day = dayOfYear(value);
  const c = createCalendar(seasonProfile, offsetDays);
  const hints = [];
  if (day >= c.cutbackStart - 14 && day <= c.cutbackEnd) {
    hints.push(hint('cut-stalks', 'pruning', 'notice', 'Cut the old stalks', 'Cut the old stalks in late winter and leave the leaves and litter where they are.', AMERICANA_SOURCES.missouriBotanicalGarden.url));
  }
  if (day >= c.leafEmergenceStart && day <= c.leafEmergenceEnd) {
    hints.push(hint('frost-heave', 'planting', 'notice', 'Check for frost-lifted crowns', 'Press any crown that frost has lifted back into the soil.', AMERICANA_SOURCES.missouriBotanicalGarden.url));
  }
  return Object.freeze(hints);
}
