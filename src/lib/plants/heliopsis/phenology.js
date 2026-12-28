import { calendarLabel, dayOfYear, monthDayToDay } from '../../calendar.js';
import { HELIANTHOIDES_SOURCES } from './helianthoides.js';

const clamp01 = (value) => Math.max(0, Math.min(1, value));
const progress = (value, start, end) => clamp01((value - start) / Math.max(1, end - start));

/** Weather-timing brackets around the central-Ohio baseline. */
export const HELIANTHOIDES_SEASON_PROFILES = Object.freeze({
  typical: Object.freeze({ label: 'Typical central-Ohio season', dayOffset: 0, observedAnchor: true }),
  early: Object.freeze({ label: 'Early warm season', dayOffset: -10, observedAnchor: false }),
  late: Object.freeze({ label: 'Late cool season', dayOffset: 10, observedAnchor: false }),
});

/**
 * The mid-June start, the July and August strength, the tail into October and
 * winter-standing stalks are observations or the owner's decision; every other
 * date is an assumption.
 */
export const HELIANTHOIDES_PHASE_ASSUMPTIONS = Object.freeze({
  baseline: Object.freeze({
    cutbackStart: monthDayToDay(3, 25),
    cutbackEnd: monthDayToDay(4, 8),
    emergenceStart: monthDayToDay(4, 10),
    stemElongationStart: monthDayToDay(5, 5),
    budStart: monthDayToDay(5, 25),
    floweringStart: monthDayToDay(6, 15),
    stemFullHeight: monthDayToDay(6, 18),
    floweringPeak: monthDayToDay(7, 27),
    floweringEnd: monthDayToDay(10, 15),
    autumnStart: monthDayToDay(10, 1),
    leafFallStart: monthDayToDay(10, 17),
    leafFallEnd: monthDayToDay(11, 21),
    dryFull: monthDayToDay(11, 1),
  }),
  note: 'Bloom mid June to end of September, strongest July and August, with stragglers into October, and stalks standing into late March are observed or decided; the rest is assumed.',
});

function createCalendar(seasonProfile = 'typical', offsetDays = 0) {
  if (!Object.hasOwn(HELIANTHOIDES_SEASON_PROFILES, seasonProfile)) {
    throw new RangeError("seasonProfile must be 'typical', 'early' or 'late'");
  }
  if (!Number.isFinite(offsetDays) || Math.abs(offsetDays) > 30) {
    throw new RangeError('offsetDays must be a finite number from -30 to 30');
  }
  const total = HELIANTHOIDES_SEASON_PROFILES[seasonProfile].dayOffset + Math.round(offsetDays);
  const shift = (day) => Math.max(1, Math.min(365, day + total));
  return Object.freeze(
    Object.fromEntries(
      Object.entries(HELIANTHOIDES_PHASE_ASSUMPTIONS.baseline).map(([key, day]) => [key, shift(day)]),
    ),
  );
}

export function getHelianthoidesCalendar({ seasonProfile = 'typical', offsetDays = 0 } = {}) {
  return createCalendar(seasonProfile, offsetDays);
}

export const HELIANTHOIDES_CALENDAR = createCalendar();

export const HELIANTHOIDES_CALENDAR_PROVENANCE = Object.freeze({
  observationProfile:
    'Ohio flowering observations weeks 24-39 (peak week 34); stalks and seed heads standing January to March',
  seasonProfiles: HELIANTHOIDES_SEASON_PROFILES,
  assumptions: HELIANTHOIDES_PHASE_ASSUMPTIONS,
  sources: Object.freeze([
    HELIANTHOIDES_SOURCES.inatOhioBloom.url,
    HELIANTHOIDES_SOURCES.inatWinterPhotographs.url,
    HELIANTHOIDES_SOURCES.wildflowerCenter.url,
  ]),
});

function seasonFor(day) {
  if (day >= 60 && day <= 151) return 'spring';
  if (day >= 152 && day <= 243) return 'summer';
  if (day >= 244 && day <= 334) return 'autumn';
  return 'winter';
}

function stageFor(day, c) {
  if (day < c.cutbackStart) return ['standing-dry', 'Bare grey-brown stalks with dark seed heads', '97'];
  if (day < c.cutbackEnd) return ['cut-back', 'Last year’s stalks being cut back', '00'];
  if (day < c.emergenceStart) return ['dormant', 'Dormant crown', '00'];
  if (day < c.stemElongationStart) return ['emergence', 'Leafy shoots coming up', '19'];
  if (day < c.budStart) return ['stem-elongation', 'Leafy stems climbing', '31'];
  if (day < c.floweringStart) return ['flower-bud', 'Green knob buds forming', '55'];
  if (day < c.floweringPeak - 14) return ['early-flowering', 'First flat yellow daisies', '61'];
  if (day < c.floweringPeak + 30) return ['peak-flowering', 'Full yellow bloom', '65'];
  if (day < c.floweringEnd) return ['late-flowering', 'Heads turning to seed, a few late blooms', '69'];
  if (day < c.dryFull) return ['senescence', 'Leaves yellowing, brown seed heads', '93'];
  return ['standing-dry', 'Bare grey-brown stalks with dark seed heads', '97'];
}

/** Continuous state for one leap-neutral calendar day. */
export function getHelianthoidesPhenology(value = 208, { seasonProfile = 'typical', offsetDays = 0 } = {}) {
  const day = dayOfYear(value);
  const calendar = createCalendar(seasonProfile, offsetDays);
  const [phase, label, bbch] = stageFor(day, calendar);
  const cutProgress = progress(day, calendar.cutbackStart, calendar.cutbackEnd);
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
    seasonProfileLabel: HELIANTHOIDES_SEASON_PROFILES[seasonProfile].label,
    offsetDays: Math.round(offsetDays),
    calendar,
    shiftDays: calendar.floweringStart - HELIANTHOIDES_PHASE_ASSUMPTIONS.baseline.floweringStart,
    cutProgress,
    standingDryVisibility: clamp01(
      day < calendar.cutbackEnd ? 1 - cutProgress : day >= calendar.dryFull ? 1 : 0,
    ),
    autumnProgress: progress(day, calendar.autumnStart, calendar.leafFallEnd),
    dryProgress: progress(day, calendar.autumnStart, calendar.dryFull),
    flowersOnCurrentSeasonStems: true,
    foliageDeciduous: true,
    winterSeedHeadsRetained: true,
  });
}

const hint = (id, category, priority, title, message, source) =>
  Object.freeze({ id, category, priority, title, message, source });

/** Care guidance relevant to the selected day. */
export function getHelianthoidesCareHints(value = 208, { seasonProfile = 'typical', offsetDays = 0 } = {}) {
  const day = dayOfYear(value);
  const c = createCalendar(seasonProfile, offsetDays);
  const hints = [];
  if (day >= c.cutbackStart && day <= c.cutbackEnd) {
    hints.push(hint('late-winter-cutback', 'pruning', 'important', 'Cut the old stalks before new growth',
      `Cut last year’s stalks to the crown between ${calendarLabel(c.cutbackStart)} and ${calendarLabel(c.cutbackEnd)}.`,
      HELIANTHOIDES_SOURCES.inatWinterPhotographs.url));
  }
  if (day >= 135 && day <= 155) {
    hints.push(hint('late-may-cutback', 'pruning', 'notice', 'Cut back for a shorter plant',
      'Cutting the stems back by a third to half in late May lowers the plant.',
      HELIANTHOIDES_SOURCES.missouriBotanical.url));
  }
  if (day >= c.floweringStart && day <= c.floweringEnd) {
    hints.push(hint('staking', 'support', 'notice', 'May need support in shade',
      'Stems are sturdy in full sun; in heavier shade or grown alone they can lean.',
      HELIANTHOIDES_SOURCES.missouriBotanical.url));
  }
  if (day >= c.leafFallStart || day < c.cutbackStart) {
    hints.push(hint('leave-winter-heads', 'winter-interest', 'recommended', 'Leave the stalks standing',
      'The stalks give winter cover and the seed feeds birds; clear them in late winter.',
      HELIANTHOIDES_SOURCES.usdaFactSheet.url));
  }
  return Object.freeze(hints);
}
