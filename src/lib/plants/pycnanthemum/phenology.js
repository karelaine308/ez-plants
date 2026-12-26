import { calendarLabel, dayOfYear, monthDayToDay } from '../../calendar.js';
import { TENUIFOLIUM_SOURCES } from './tenuifolium.js';

const clamp01 = (value) => Math.max(0, Math.min(1, value));
const progress = (value, start, end) =>
  clamp01((value - start) / Math.max(1, end - start));

/** Weather-timing brackets around the central-Ohio baseline. */
export const TENUIFOLIUM_SEASON_PROFILES = Object.freeze({
  typical: Object.freeze({ label: 'Typical central-Ohio season', dayOffset: 0, observedAnchor: true }),
  early: Object.freeze({ label: 'Early warm season', dayOffset: -10, observedAnchor: false }),
  late: Object.freeze({ label: 'Late cool season', dayOffset: 10, observedAnchor: false }),
});

/**
 * Continuous renderer calendar for central Ohio. First clusters about mid-June,
 * peak about day 200 (15-21 July median of iNaturalist) and a thin tail to about
 * 20 September are observations / owner decisions (see `TENUIFOLIUM_SOURCES`);
 * every other date is a declared assumption.
 */
export const TENUIFOLIUM_PHASE_ASSUMPTIONS = Object.freeze({
  baseline: Object.freeze({
    cutbackStart: monthDayToDay(3, 1),
    cutbackEnd: monthDayToDay(3, 16),
    emergenceStart: monthDayToDay(4, 15),
    litterClearEnd: monthDayToDay(5, 15),
    leafExpansionStart: monthDayToDay(4, 22),
    stemElongationStart: monthDayToDay(4, 28),
    stemFullHeight: monthDayToDay(6, 9),
    budStart: monthDayToDay(5, 28),
    floweringStart: 166,
    floweringPeak: 200,
    floweringEnd: 263,
    basalFadeStart: monthDayToDay(5, 20),
    basalFadeEnd: monthDayToDay(6, 20),
    basalReturn: monthDayToDay(9, 27),
    autumnStart: monthDayToDay(9, 30),
    firstFrost: monthDayToDay(10, 22),
    leafFallStart: monthDayToDay(10, 12),
    leafFallEnd: monthDayToDay(12, 10),
    dryFull: monthDayToDay(11, 25),
  }),
  note: 'First open mid-June, peak day 200 and the tail to about 20 September are observations (iNaturalist, owner decision). Emergence, elongation, the leaf-colour and leaf-fall dates, the frost date and the +/-10-day season brackets are renderer assumptions.',
});

function createCalendar(seasonProfile = 'typical', offsetDays = 0) {
  if (!Object.hasOwn(TENUIFOLIUM_SEASON_PROFILES, seasonProfile)) {
    throw new RangeError("seasonProfile must be 'typical', 'early' or 'late'");
  }
  if (!Number.isFinite(offsetDays) || Math.abs(offsetDays) > 30) {
    throw new RangeError('offsetDays must be a finite number from -30 to 30');
  }
  const totalOffset = TENUIFOLIUM_SEASON_PROFILES[seasonProfile].dayOffset + Math.round(offsetDays);
  const shift = (day) => Math.max(1, Math.min(365, day + totalOffset));
  return Object.freeze(
    Object.fromEntries(
      Object.entries(TENUIFOLIUM_PHASE_ASSUMPTIONS.baseline).map(([key, day]) => [key, shift(day)]),
    ),
  );
}

export function getTenuifoliumCalendar({ seasonProfile = 'typical', offsetDays = 0 } = {}) {
  return createCalendar(seasonProfile, offsetDays);
}

export const TENUIFOLIUM_CALENDAR = createCalendar();

export const TENUIFOLIUM_CALENDAR_PROVENANCE = Object.freeze({
  observationProfile:
    'Mid-June first clusters, peak July (median iNaturalist week 29), tail to mid or late September; winter-standing seed heads; late-winter cutback',
  seasonProfiles: TENUIFOLIUM_SEASON_PROFILES,
  assumptions: TENUIFOLIUM_PHASE_ASSUMPTIONS,
  sources: Object.freeze([
    TENUIFOLIUM_SOURCES.inaturalist.url,
    TENUIFOLIUM_SOURCES.ncbg.url,
    TENUIFOLIUM_SOURCES.ncState.url,
    TENUIFOLIUM_SOURCES.nybgFlora.url,
  ]),
});

function seasonFor(day) {
  if (day >= 60 && day <= 151) return 'spring';
  if (day >= 152 && day <= 243) return 'summer';
  if (day >= 244 && day <= 334) return 'autumn';
  return 'winter';
}

function stageFor(day, calendar) {
  if (day < calendar.cutbackStart) return ['standing-dry', 'Dark stems and seed balls standing', '97'];
  if (day < calendar.cutbackEnd) return ['cut-back', 'Last year’s stems being cut back', '00'];
  if (day < calendar.emergenceStart) return ['dormant', 'Dormant crown, low green shoots among litter', '00'];
  if (day < calendar.stemElongationStart) return ['emergence', 'Shoots emerging through the litter', '09'];
  if (day < calendar.budStart) return ['stem-elongation', 'Leafy stems climbing', '31'];
  if (day < calendar.floweringStart) return ['flower-bud', 'Pale gray-green bud balls forming flat tops', '55'];
  if (day < calendar.floweringPeak) return ['early-flowering', 'First clusters opening white', '61'];
  if (day < calendar.floweringPeak + 25) return ['peak-flowering', 'Peak bloom: clusters of white flowers on gray-green balls', '65'];
  if (day < calendar.floweringEnd) return ['late-flowering', 'Late clusters open; early ones turn pale green', '69'];
  if (day < calendar.leafFallStart) return ['seed-ripening', 'Pale green to dark gray seed balls', '89'];
  if (day < calendar.dryFull) return ['senescence', 'Leaves olive to golden, seed balls dark gray', '93'];
  return ['standing-dry', 'Dark stems and seed balls standing', '97'];
}

/** Continuous state for one leap-neutral calendar day. */
export function getTenuifoliumPhenology(value = 200, { seasonProfile = 'typical', offsetDays = 0 } = {}) {
  const day = dayOfYear(value);
  const calendar = createCalendar(seasonProfile, offsetDays);
  const [phase, label, bbch] = stageFor(day, calendar);
  const beforeSpringCut = day < calendar.cutbackEnd;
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
    seasonProfileLabel: TENUIFOLIUM_SEASON_PROFILES[seasonProfile].label,
    offsetDays: Math.round(offsetDays),
    calendar,
    cutProgress,
    standingDryVisibility: clamp01(beforeSpringCut ? 1 - cutProgress : day >= calendar.dryFull ? 1 : 0),
    emergenceProgress: progress(day, calendar.emergenceStart, calendar.stemFullHeight),
    litterClearProgress: progress(day, calendar.emergenceStart, calendar.litterClearEnd),
    leafProgress: progress(day, calendar.leafExpansionStart, calendar.stemFullHeight + 10),
    stemGrowthProgress: progress(day, calendar.stemElongationStart, calendar.stemFullHeight),
    autumnProgress: progress(day, calendar.autumnStart, calendar.leafFallEnd),
    dryProgress: progress(day, calendar.autumnStart + 10, calendar.dryFull),
    flowersOnCurrentSeasonStems: true,
    foliageDeciduous: true,
    winterSeedHeadsRetained: true,
  });
}

const hint = (id, category, priority, title, message, source) =>
  Object.freeze({ id, category, priority, title, message, source });

/** Care guidance relevant to the selected day. */
export function getTenuifoliumCareHints(value = 200, { seasonProfile = 'typical', offsetDays = 0 } = {}) {
  const day = dayOfYear(value);
  const calendar = createCalendar(seasonProfile, offsetDays);
  const hints = [];
  if (day >= calendar.cutbackStart && day <= calendar.cutbackEnd) {
    hints.push(
      hint(
        'late-winter-cutback',
        'pruning',
        'important',
        'Cut the old stems before new growth',
        `Cut last year’s stems between ${calendarLabel(calendar.cutbackStart)} and ${calendarLabel(calendar.cutbackEnd)}; leave fallen leaves where they lie.`,
        TENUIFOLIUM_SOURCES.pennState.title,
      ),
    );
  }
  if (day >= calendar.leafFallStart || day < calendar.cutbackStart) {
    hints.push(
      hint(
        'leave-winter-heads',
        'winter-interest',
        'recommended',
        'Leave the seed heads standing for winter',
        'Dark gray seed balls stay on the stems well after the leaves drop.',
        TENUIFOLIUM_SOURCES.ncbg.url,
      ),
    );
  }
  return Object.freeze(hints);
}
