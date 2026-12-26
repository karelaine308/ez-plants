import { dayOfYear } from '../../calendar.js';
import { NEGLECTA_SOURCES } from './neglecta.js';

const clamp01 = (value) => Math.max(0, Math.min(1, value));
const progress = (value, start, end) => clamp01((value - start) / Math.max(1, end - start));

/** Weather-timing brackets around the central-Ohio baseline. */
export const NEGLECTA_SEASON_PROFILES = Object.freeze({
  typical: Object.freeze({ label: 'Typical central-Ohio season', dayOffset: 0, observedAnchor: true }),
  early: Object.freeze({ label: 'Early warm season', dayOffset: -10, observedAnchor: false }),
  late: Object.freeze({ label: 'Late cool season', dayOffset: 10, observedAnchor: false }),
});

/**
 * Continuous renderer calendar. The bloom weeks follow iNaturalist flowering
 * records (first week 14, peak weeks 15 to 17, last late May); stalks gone by
 * mid-July is an owner decision; every other date is a declared assumption.
 */
export const NEGLECTA_PHASE_ASSUMPTIONS = Object.freeze({
  baseline: Object.freeze({
    // Fresh rosette leaves; last year's leaves and litter give way to them.
    leafEmergenceStart: 70,
    leafEmergenceEnd: 100,
    oldLeafRemovalStart: 78,
    oldLeafRemovalEnd: 104,
    litterRemovalStart: 76,
    litterRemovalEnd: 106,
    stalkEmergenceStart: 80,
    stalkFullHeight: 106,
    firstOpen: 98,
    bulkOpenEnd: 107,
    floweringPeak: 110,
    lateOpenStart: 121,
    lateOpenEnd: 128,
    // A share of heads stays open to the end of the iNaturalist tail.
    longCloseStart: 145,
    longCloseEnd: 148,
    floweringEnd: 148,
    // Female stalks stretch as the seed ripens.
    elongationStart: 118,
    elongationEnd: 142,
    stalkDryStart: 148,
    stalkLeanStart: 164,
    stalkGoneStart: 184,
    stalkGoneEnd: 195,
    // New runners with baby rosettes in summer.
    runnerStart: 186,
    runnerEnd: 245,
    // Some outer leaves die and lie flat in autumn; the mat greys for winter.
    litterStart: 290,
    winterStart: 300,
    winterFull: 350,
  }),
  note: 'The bloom weeks and the about 3 weeks of bloom are observations; stalks gone by mid-July is an owner decision; stage durations, emergence, stalk stretch, runners and winter colour are renderer assumptions.',
});

function createCalendar(seasonProfile = 'typical', offsetDays = 0) {
  if (!Object.hasOwn(NEGLECTA_SEASON_PROFILES, seasonProfile)) {
    throw new RangeError("seasonProfile must be 'typical', 'early' or 'late'");
  }
  if (!Number.isFinite(offsetDays) || Math.abs(offsetDays) > 30) {
    throw new RangeError('offsetDays must be a finite number from -30 to 30');
  }
  const total = NEGLECTA_SEASON_PROFILES[seasonProfile].dayOffset + Math.round(offsetDays);
  const shift = (day) => Math.max(1, Math.min(365, day + total));
  return Object.freeze(
    Object.fromEntries(Object.entries(NEGLECTA_PHASE_ASSUMPTIONS.baseline).map(([key, day]) => [key, shift(day)])),
  );
}

export function getNeglectaCalendar({ seasonProfile = 'typical', offsetDays = 0 } = {}) {
  return createCalendar(seasonProfile, offsetDays);
}

export const NEGLECTA_CALENDAR = createCalendar();

export const NEGLECTA_CALENDAR_PROVENANCE = Object.freeze({
  observationProfile: 'April to late May bloom in Ohio, Indiana and Pennsylvania iNaturalist records; a silver mat in summer; green to silver-brown mat in winter',
  seasonProfiles: NEGLECTA_SEASON_PROFILES,
  assumptions: NEGLECTA_PHASE_ASSUMPTIONS,
  sources: Object.freeze([NEGLECTA_SOURCES.inaturalist.url, NEGLECTA_SOURCES.minnesotaWildflowers.url, NEGLECTA_SOURCES.summerMat.url]),
});

function seasonFor(day) {
  if (day >= 60 && day <= 151) return 'spring';
  if (day >= 152 && day <= 243) return 'summer';
  if (day >= 244 && day <= 334) return 'autumn';
  return 'winter';
}

function stageFor(day, c) {
  if (day < c.leafEmergenceStart) return ['winter-mat', 'Flat silver gray-brown mat', '00'];
  if (day < c.firstOpen) return ['emergence', 'Fresh rosettes and tight buds on short stalks', '55'];
  if (day < c.bulkOpenEnd) return ['first-flowers', 'First white heads opening', '61'];
  if (day < c.lateOpenStart) return ['peak-flowering', 'Peak bloom: clusters of white heads over the silver mat', '65'];
  if (day < c.floweringEnd) return ['late-flowering', 'Stalks stretching, heads fading and fluffing', '69'];
  if (day < c.stalkLeanStart) return ['seed-fluff', 'White seed puffs turning tan', '87'];
  if (day < c.stalkGoneEnd) return ['stalk-decline', 'Bare tan stalks leaning over', '97'];
  if (day < c.winterStart) return ['summer-mat', 'Dense silver gray-green mat with new runners', '39'];
  return ['autumn-mat', 'Gray-green mat greying toward winter', '10'];
}

/** Continuous state for one leap-neutral calendar day. */
export function getNeglectaPhenology(value = 110, { seasonProfile = 'typical', offsetDays = 0 } = {}) {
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
    seasonProfileLabel: NEGLECTA_SEASON_PROFILES[seasonProfile].label,
    offsetDays: Math.round(offsetDays),
    calendar,
    shiftDays: calendar.floweringPeak - NEGLECTA_PHASE_ASSUMPTIONS.baseline.floweringPeak,
    stalkProgress: progress(day, calendar.stalkEmergenceStart, calendar.stalkFullHeight),
    emergenceProgress: progress(day, calendar.leafEmergenceStart, calendar.leafEmergenceEnd),
    elongationProgress: progress(day, calendar.elongationStart, calendar.elongationEnd),
    flowersOnCurrentSeasonStems: true,
    foliageDeciduous: false,
    winterSeedHeadsRetained: false,
  });
}

const hint = (id, category, priority, title, message, source) =>
  Object.freeze({ id, category, priority, title, message, source });

/** Care guidance relevant to the selected day. */
export function getNeglectaCareHints(value = 110, { seasonProfile = 'typical', offsetDays = 0 } = {}) {
  const day = dayOfYear(value);
  const c = createCalendar(seasonProfile, offsetDays);
  const hints = [];
  if (day >= c.stalkDryStart && day <= c.winterStart) {
    hints.push(
      hint(
        'dry-lean-soil',
        'watering',
        'notice',
        'Keep it on the dry side',
        'Field pussytoes likes lean, well-drained soil and does poorly where it stays wet or rich.',
        NEGLECTA_SOURCES.missouriBotanicalGarden.url,
      ),
    );
  }
  return Object.freeze(hints);
}
