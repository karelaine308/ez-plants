import { dayOfYear } from '../../calendar.js';
import { DIPHYLLUM_SOURCES } from './diphyllum.js';

const progress = (value, start, end) => Math.max(0, Math.min(1, (value - start) / Math.max(1, end - start)));

export const DIPHYLLUM_SEASON_PROFILES = Object.freeze({
  typical: Object.freeze({ label: 'Typical central-Ohio season', dayOffset: 0, observedAnchor: true }),
  early: Object.freeze({ label: 'Early warm season', dayOffset: -10, observedAnchor: false }),
  late: Object.freeze({ label: 'Late cool season', dayOffset: 10, observedAnchor: false }),
});

export const DIPHYLLUM_PHASE_ASSUMPTIONS = Object.freeze({
  baseline: Object.freeze({
    emergenceStart: 62,
    emergenceEnd: 108,
    removalStart: 60,
    removalEnd: 90,
    stemStart: 64,
    stemFull: 100,
    firstOpen: 85,
    floweringPeak: 110,
    floweringEnd: 151,
    stemLeanStart: 185,
    stemLeanEnd: 210,
    stemGoneEnd: 213,
    mottleStart: 190,
    yellowStart: 218,
    yellowEnd: 312,
    autumnLeavesStart: 275,
    autumnLeavesEnd: 305,
  }),
  note: 'Bloom season and peak follow the owner decision and the Ohio observations; every other date is a renderer assumption.',
});

export function getDiphyllumCalendar({ seasonProfile = 'typical', offsetDays = 0 } = {}) {
  if (!Object.hasOwn(DIPHYLLUM_SEASON_PROFILES, seasonProfile)) {
    throw new RangeError("seasonProfile must be 'typical', 'early' or 'late'");
  }
  if (!Number.isFinite(offsetDays) || Math.abs(offsetDays) > 30) {
    throw new RangeError('offsetDays must be a finite number from -30 to 30');
  }
  const total = DIPHYLLUM_SEASON_PROFILES[seasonProfile].dayOffset + Math.round(offsetDays);
  return Object.freeze(
    Object.fromEntries(
      Object.entries(DIPHYLLUM_PHASE_ASSUMPTIONS.baseline).map(([k, d]) => [k, Math.max(1, Math.min(365, d + total))]),
    ),
  );
}

export const DIPHYLLUM_CALENDAR = getDiphyllumCalendar();

export const DIPHYLLUM_CALENDAR_PROVENANCE = Object.freeze({
  observationProfile: 'Late March to mid May in Ohio observations; a thin tail to the end of May',
  seasonProfiles: DIPHYLLUM_SEASON_PROFILES,
  assumptions: DIPHYLLUM_PHASE_ASSUMPTIONS,
  sources: Object.freeze([DIPHYLLUM_SOURCES.uwExtension.url, DIPHYLLUM_SOURCES.illinoisWildflowers.url]),
});

function stageFor(day, c) {
  if (day < c.emergenceStart) return ['winter', 'A few small leaves in the leaf litter', '00'];
  if (day < c.firstOpen) return ['emergence', 'New leaves and fuzzy buds rising', '51'];
  if (day < c.floweringPeak - 10) return ['first-flowers', 'First yellow flowers', '61'];
  if (day < c.floweringPeak + 10) return ['peak-flowering', 'Peak bloom at the top of the leaf mound', '65'];
  if (day <= c.floweringEnd) return ['late-flowering', 'Late flowers among hanging pods', '69'];
  if (day < c.stemLeanStart) return ['pods', 'Pods ripening and splitting', '81'];
  if (day < c.yellowStart) return ['summer-foliage', 'Leaf mound; flower stems leaning away', '91'];
  if (day < c.autumnLeavesEnd) return ['autumn', 'Leaves yellowing and lying down', '95'];
  return ['winter', 'A few small leaves in the leaf litter', '97'];
}

function seasonFor(day) {
  if (day >= 60 && day <= 151) return 'spring';
  if (day >= 152 && day <= 243) return 'summer';
  if (day >= 244 && day <= 334) return 'autumn';
  return 'winter';
}

export function getDiphyllumPhenology(value = 110, { seasonProfile = 'typical', offsetDays = 0 } = {}) {
  const day = dayOfYear(value);
  const calendar = getDiphyllumCalendar({ seasonProfile, offsetDays });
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
    seasonProfileLabel: DIPHYLLUM_SEASON_PROFILES[seasonProfile].label,
    offsetDays: Math.round(offsetDays),
    calendar,
    shiftDays: calendar.floweringPeak - DIPHYLLUM_PHASE_ASSUMPTIONS.baseline.floweringPeak,
    emergenceProgress: progress(day, calendar.emergenceStart, calendar.emergenceEnd),
    flowersOnCurrentSeasonStems: true,
    foliageDeciduous: false,
    winterSeedHeadsRetained: false,
  });
}

export function getDiphyllumCareHints(value = 110, options = {}) {
  const day = dayOfYear(value);
  const c = getDiphyllumCalendar(options);
  const hints = [];
  if (day >= c.floweringPeak + 10 && day < c.yellowStart) {
    hints.push(Object.freeze({
      id: 'steady-moisture',
      category: 'watering',
      priority: 'notice',
      title: 'Keep the soil moist',
      message: 'In dry soil it goes dormant in early summer and returns the next season.',
      source: DIPHYLLUM_SOURCES.uwExtension.url,
    }));
  }
  return Object.freeze(hints);
}
