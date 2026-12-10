import { dayOfYear, monthDayToDay } from '../../calendar.js';
import { CALICO_SOURCES } from './calico.js';

const clamp01 = (value) => Math.max(0, Math.min(1, value));
const progress = (value, start, end) =>
  clamp01((value - start) / Math.max(1, end - start));

/** Weather-timing brackets around the central-Ohio baseline. */
export const CALICO_SEASON_PROFILES = Object.freeze({
  typical: Object.freeze({
    label: 'Typical central-Ohio season',
    dayOffset: 0,
    observedAnchor: true,
  }),
  early: Object.freeze({ label: 'Early warm season', dayOffset: -10, observedAnchor: false }),
  late: Object.freeze({ label: 'Late cool season', dayOffset: 10, observedAnchor: false }),
});

/**
 * Continuous renderer calendar for central Ohio. Bloom from September to October
 * with a peak on 27 September (owner chart, agreeing with the Ohio
 * iNaturalist weekly counts), mid-April emergence and winter-standing stems
 * and seed heads are observations; every other date is a declared assumption.
 */
export const CALICO_PHASE_ASSUMPTIONS = Object.freeze({
  baseline: Object.freeze({
    stemBreakStart: monthDayToDay(3, 1),
    stemBreakEnd: monthDayToDay(4, 14),
    emergenceStart: monthDayToDay(4, 15),
    leafExpansionStart: monthDayToDay(4, 28),
    stemElongationStart: monthDayToDay(5, 1),
    foliageFullExpansion: monthDayToDay(6, 30),
    budStart: monthDayToDay(8, 3),
    stemFullHeight: monthDayToDay(8, 3),
    lowerLeafDropStart: monthDayToDay(10, 17),
    floweringStart: monthDayToDay(9, 1),
    floweringPeak: monthDayToDay(9, 27),
    autumnStart: monthDayToDay(10, 8),
    floweringEnd: monthDayToDay(10, 28),
    firstFrost: monthDayToDay(10, 22),
    leafFallStart: monthDayToDay(11, 5),
    dryFull: monthDayToDay(11, 14),
  }),
  note: 'September to October bloom with a 27 September peak (owner chart; Ohio iNaturalist median week 24 to 30 September), brittle stems standing through winter and mid-April emergence are observations or owner decisions. Elongation, lower-leaf drop, frost, leaf fall, the breakdown dates and the +/-10-day season brackets are renderer assumptions.',
});

function createCalendar(seasonProfile = 'typical', offsetDays = 0) {
  if (!Object.hasOwn(CALICO_SEASON_PROFILES, seasonProfile)) {
    throw new RangeError("seasonProfile must be 'typical', 'early' or 'late'");
  }
  if (!Number.isFinite(offsetDays) || Math.abs(offsetDays) > 30) {
    throw new RangeError('offsetDays must be a finite number from -30 to 30');
  }
  const total = CALICO_SEASON_PROFILES[seasonProfile].dayOffset + Math.round(offsetDays);
  const shift = (day) => Math.max(1, Math.min(365, day + total));
  return Object.freeze(
    Object.fromEntries(
      Object.entries(CALICO_PHASE_ASSUMPTIONS.baseline).map(([key, day]) => [key, shift(day)]),
    ),
  );
}

export function getCalicoCalendar({ seasonProfile = 'typical', offsetDays = 0 } = {}) {
  return createCalendar(seasonProfile, offsetDays);
}

export const CALICO_CALENDAR = createCalendar();

export const CALICO_CALENDAR_PROVENANCE = Object.freeze({
  observationProfile:
    'September to October bloom with a median in the week of 24-30 September in Ohio iNaturalist counts; brittle stems with dried heads standing through winter; shoots emerging mid April',
  seasonProfiles: CALICO_SEASON_PROFILES,
  assumptions: CALICO_PHASE_ASSUMPTIONS,
  sources: Object.freeze(
    [
      CALICO_SOURCES.chicagoBotanic.url,
      CALICO_SOURCES.fna.url,
    ].filter(Boolean),
  ),
});

function seasonFor(day) {
  if (day >= 60 && day <= 151) return 'spring';
  if (day >= 152 && day <= 243) return 'summer';
  if (day >= 244 && day <= 334) return 'autumn';
  return 'winter';
}

function stageFor(day, c) {
  if (day < c.stemBreakStart) return ['standing-dry', 'Brittle stems standing with dried heads and tiny dead leaves', '97'];
  if (day < c.emergenceStart) return ['stem-breakdown', 'Old stems breaking down over leaf litter', '00'];
  if (day < c.stemElongationStart) return ['emergence', 'Upright leafy shoots coming up through the litter', '09'];
  if (day < c.budStart) return ['stem-elongation', 'Leafy stems climbing, side branches arching out', '31'];
  if (day < c.floweringStart) return ['flower-bud', 'Arching branches forming green buds', '55'];
  if (day < c.floweringPeak - 14) return ['early-flowering', 'First white heads opening along the branches', '61'];
  if (day < c.floweringPeak + 14) return ['peak-flowering', 'Peak bloom: one-sided sprays of white heads, discs cream to magenta', '65'];
  if (day < c.floweringEnd) return ['late-flowering', 'Late heads among fading and seeding heads', '69'];
  if (day < c.dryFull) return ['senescence', 'Leaves browning, seed heads fluffing', '93'];
  return ['standing-dry', 'Brittle stems standing with dried heads and tiny dead leaves', '97'];
}

/** Continuous state for one leap-neutral calendar day. */
export function getCalicoPhenology(value = 270, { seasonProfile = 'typical', offsetDays = 0 } = {}) {
  const day = dayOfYear(value);
  const calendar = createCalendar(seasonProfile, offsetDays);
  const [phase, label, bbch] = stageFor(day, calendar);
  const breakProgress = progress(day, calendar.stemBreakStart, calendar.stemBreakEnd);
  const beforeSpringBreak = day < calendar.stemBreakEnd;
  const lateDryStand = day >= calendar.dryFull;
  const base = CALICO_PHASE_ASSUMPTIONS.baseline;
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
    seasonProfileLabel: CALICO_SEASON_PROFILES[seasonProfile].label,
    offsetDays: Math.round(offsetDays),
    calendar,
    // Days this season's calendar sits from the baseline one.
    shiftDays: calendar.floweringPeak - base.floweringPeak,
    breakProgress,
    standingDryVisibility: clamp01(beforeSpringBreak ? 1 - breakProgress : lateDryStand ? 1 : 0),
    emergenceProgress: progress(day, calendar.emergenceStart, calendar.foliageFullExpansion),
    leafProgress: progress(day, calendar.leafExpansionStart, calendar.foliageFullExpansion),
    stemGrowthProgress: progress(day, calendar.stemElongationStart, calendar.stemFullHeight),
    // Leaves go brown from early October and hang limp after the first frost.
    autumnProgress: progress(day, calendar.autumnStart, calendar.dryFull),
    wiltProgress:
      day >= calendar.firstFrost
        ? progress(day, calendar.firstFrost, calendar.firstFrost + 20)
        : beforeSpringBreak
          ? 1
          : 0,
    dryProgress: progress(day, calendar.autumnStart, calendar.dryFull),
    flowersOnCurrentSeasonStems: true,
    foliageDeciduous: true,
    winterSeedHeadsRetained: true,
  });
}

const hint = (id, category, priority, title, message, source) =>
  Object.freeze({ id, category, priority, title, message, source });

/** Care guidance relevant to the selected day. */
export function getCalicoCareHints(value = 270, { seasonProfile = 'typical', offsetDays = 0 } = {}) {
  const day = dayOfYear(value);
  const c = createCalendar(seasonProfile, offsetDays);
  const hints = [];
  if (day >= c.emergenceStart && day <= c.emergenceStart + 90) {
    hints.push(
      hint(
        'divide-crowded-clump',
        'division',
        'notice',
        'Divide an opened-up clump in spring',
        'Benefits from crown division every few years (Chicago Botanic Garden); divide in spring as the shoots come up.',
        CALICO_SOURCES.chicagoBotanic.url,
      ),
    );
  }
  if (day >= c.floweringStart && day <= c.floweringEnd) {
    hints.push(
      hint(
        'staking',
        'support',
        'notice',
        'Arching stems may flop in shade or wind',
        'Tall asters may need staking in partial shade or exposed windy sites (Chicago Botanic Garden); calico aster arches and leans by habit.',
        CALICO_SOURCES.chicagoBotanic.url,
      ),
    );
  }
  if (day >= c.leafFallStart || day < c.stemBreakStart) {
    hints.push(
      hint(
        'leave-winter-stems',
        'winter-interest',
        'recommended',
        'Leave the stems and leaves standing for winter',
        'Brittle stems carry dried heads and tiny dead leaves through winter and break down in spring; the fallen leaves stay as mulch.',
        CALICO_SOURCES.chicagoBotanic.url,
      ),
    );
  }
  return Object.freeze(hints);
}
