import { dayOfYear } from '../../calendar.js';
import { CERNUUM_SOURCES } from './cernuum.js';

/** Weather-timing brackets around the central-Ohio baseline. */
export const CERNUUM_SEASON_PROFILES = Object.freeze({
  typical: Object.freeze({ label: 'Typical central-Ohio season', dayOffset: 0, observedAnchor: true }),
  early: Object.freeze({ label: 'Early warm season', dayOffset: -10, observedAnchor: false }),
  late: Object.freeze({ label: 'Late cool season', dayOffset: 10, observedAnchor: false }),
});

/** Central-Ohio baseline days. The bloom window is the owner's and the Ohio counts'; the rest are assumptions. */
export const CERNUUM_PHASE_ASSUMPTIONS = Object.freeze({
  baseline: Object.freeze({
    leafEmergenceStart: 60,
    leafEmergenceEnd: 130,
    oldLeafRemovalStart: 66,
    oldLeafRemovalEnd: 104,
    stalkCutStart: 76,
    stalkCutEnd: 84,
    firstOpen: 166,
    bulkOpenStart: 186,
    bulkOpenEnd: 205,
    floweringPeak: 213,
    lateOpenStart: 222,
    lateOpenEnd: 227,
    floweringEnd: 254,
    tipBrownStart: 190,
    tipBrownEnd: 255,
    summerYellowStart: 205,
    summerYellowEnd: 285,
    autumnFallStart: 285,
    autumnFallEnd: 340,
    dryCapsuleStart: 262,
    winterPaleStart: 315,
  }),
  note: 'Bloom mid June to early September with the peak about 1 August is the owner\'s decision and the Ohio counts; emergence, stage lengths, leaf yellowing and cutting dates are renderer assumptions.',
});

function createCalendar(seasonProfile = 'typical', offsetDays = 0) {
  if (!Object.hasOwn(CERNUUM_SEASON_PROFILES, seasonProfile)) {
    throw new RangeError("seasonProfile must be 'typical', 'early' or 'late'");
  }
  if (!Number.isFinite(offsetDays) || Math.abs(offsetDays) > 30) {
    throw new RangeError('offsetDays must be a finite number from -30 to 30');
  }
  const total = CERNUUM_SEASON_PROFILES[seasonProfile].dayOffset + Math.round(offsetDays);
  const shift = (day) => Math.max(1, Math.min(365, day + total));
  return Object.freeze(
    Object.fromEntries(Object.entries(CERNUUM_PHASE_ASSUMPTIONS.baseline).map(([key, day]) => [key, shift(day)])),
  );
}

export function getCernuumCalendar({ seasonProfile = 'typical', offsetDays = 0 } = {}) {
  return createCalendar(seasonProfile, offsetDays);
}

export const CERNUUM_CALENDAR = createCalendar();

export const CERNUUM_CALENDAR_PROVENANCE = Object.freeze({
  observationProfile: 'Ohio iNaturalist flowering weeks 24 to 38 (median 31); leaves basal, scapes standing with seed heads into March',
  seasonProfiles: CERNUUM_SEASON_PROFILES,
  assumptions: CERNUUM_PHASE_ASSUMPTIONS,
  sources: Object.freeze([CERNUUM_SOURCES.inatClump.url, CERNUUM_SOURCES.inatWinter.url]),
});

function seasonFor(day) {
  if (day >= 60 && day <= 151) return 'spring';
  if (day >= 152 && day <= 243) return 'summer';
  if (day >= 244 && day <= 334) return 'autumn';
  return 'winter';
}

function stageFor(day, c) {
  if (day < c.leafEmergenceStart) return ['winter', 'Dry seed heads over a thin, partly green tuft', '00'];
  if (day < c.stalkCutEnd) return ['emergence', 'New blades coming up as the old stalks are cut back', '09'];
  if (day < 148) return ['leaf-growth', 'A grassy tuft of strap leaves', '19'];
  if (day < c.firstOpen) return ['scapes', 'Hooked stalks rising with pointed buds', '55'];
  if (day < c.bulkOpenStart) return ['first-flowers', 'First nodding umbels opening', '61'];
  if (day < c.lateOpenStart) return ['peak-flowering', 'Peak bloom: lilac-pink bells hanging from hooked stalks', '65'];
  if (day < c.floweringEnd) return ['late-flowering', 'Late umbels among fading ones', '69'];
  if (day < c.dryCapsuleStart) return ['green-capsules', 'Flower stalks turning up with green capsules', '79'];
  if (day < c.winterPaleStart) return ['seed', 'Tan capsules with black seed; leaves yellowing', '89'];
  return ['winter', 'Dry seed heads over a thin, partly green tuft', '00'];
}

/** Continuous state for one leap-neutral calendar day. */
export function getCernuumPhenology(value = 213, { seasonProfile = 'typical', offsetDays = 0 } = {}) {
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
    seasonProfileLabel: CERNUUM_SEASON_PROFILES[seasonProfile].label,
    offsetDays: Math.round(offsetDays),
    calendar,
    shiftDays: calendar.floweringPeak - CERNUUM_PHASE_ASSUMPTIONS.baseline.floweringPeak,
    flowersOnCurrentSeasonStems: true,
    foliageDeciduous: false,
    winterSeedHeadsRetained: true,
  });
}

/** Care guidance relevant to the selected day. */
export function getCernuumCareHints(value = 213, { seasonProfile = 'typical', offsetDays = 0 } = {}) {
  const day = dayOfYear(value);
  const c = createCalendar(seasonProfile, offsetDays);
  const hints = [];
  if (day >= c.dryCapsuleStart && day <= c.winterPaleStart) {
    hints.push(Object.freeze({
      id: 'self-sows',
      category: 'self-seeding',
      priority: 'notice',
      title: 'It self-sows',
      message: 'Seed shakes out of the dry capsules; seedlings are tiny and slow.',
      source: CERNUUM_SOURCES.missouriBotanicalGarden.title,
    }));
  }
  return Object.freeze(hints);
}
