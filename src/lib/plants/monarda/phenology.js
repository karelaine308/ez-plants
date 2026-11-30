import { dayOfYear, monthDayToDay } from '../../calendar.js';
import { FISTULOSA_SOURCES } from './fistulosa.js';

const clamp01 = (value) => Math.max(0, Math.min(1, value));
const progress = (value, start, end) =>
  clamp01((value - start) / Math.max(1, end - start));

/** Weather-timing brackets around the central-Ohio baseline. */
export const FISTULOSA_SEASON_PROFILES = Object.freeze({
  typical: Object.freeze({
    label: 'Typical central-Ohio season',
    dayOffset: 0,
    observedAnchor: true,
  }),
  early: Object.freeze({ label: 'Early warm season', dayOffset: -10, observedAnchor: false }),
  late: Object.freeze({ label: 'Late cool season', dayOffset: 10, observedAnchor: false }),
});

/**
 * Continuous renderer calendar for central Ohio. Bloom from early July to mid
 * September with a peak on 14 July (owner chart, agreeing with the Ohio iNaturalist
 * weekly counts), late-March to mid-April emergence (owner, photographs),
 * winter-standing stems and seed heads, and the owner's mildew reading (Chicago
 * Botanic Garden: infection from late July, partial to full defoliation) are
 * the observations; every other date is a declared assumption.
 */
export const FISTULOSA_PHASE_ASSUMPTIONS = Object.freeze({
  baseline: Object.freeze({
    stemBreakStart: monthDayToDay(3, 10),
    stemBreakEnd: monthDayToDay(3, 30),
    emergenceStart: monthDayToDay(4, 1),
    leafExpansionStart: monthDayToDay(4, 10),
    stemElongationStart: monthDayToDay(4, 10),
    foliageFullExpansion: monthDayToDay(6, 10),
    budStart: monthDayToDay(6, 22),
    floweringStart: monthDayToDay(7, 3),
    stemFullHeight: monthDayToDay(7, 5),
    floweringPeak: monthDayToDay(7, 14),
    floweringEnd: monthDayToDay(9, 20),
    mildewStart: monthDayToDay(7, 20),
    mildewFull: monthDayToDay(8, 20),
    lowerLeafDropStart: monthDayToDay(7, 22),
    tuftStart: monthDayToDay(9, 1),
    tuftFull: monthDayToDay(10, 15),
    autumnStart: monthDayToDay(9, 20),
    leafFallStart: monthDayToDay(10, 1),
    firstFrost: monthDayToDay(10, 22),
    dryFull: monthDayToDay(10, 31),
    leafFallEnd: monthDayToDay(11, 15),
    tuftGoneStart: monthDayToDay(11, 20),
    tuftGoneEnd: monthDayToDay(11, 28),
  }),
  note: 'Early July to mid September bloom with a 14 July peak, stems and seed heads standing through winter, late-March to mid-April emergence, low green leaves until late November, and the owner mildew reading are observations or owner decisions. Elongation, the date steps of the mildew and leaf drop, frost, the stem breakdown dates and the +/-10-day season brackets are renderer assumptions.',
});

function createCalendar(seasonProfile = 'typical', offsetDays = 0) {
  if (!Object.hasOwn(FISTULOSA_SEASON_PROFILES, seasonProfile)) {
    throw new RangeError("seasonProfile must be 'typical', 'early' or 'late'");
  }
  if (!Number.isFinite(offsetDays) || Math.abs(offsetDays) > 30) {
    throw new RangeError('offsetDays must be a finite number from -30 to 30');
  }
  const total = FISTULOSA_SEASON_PROFILES[seasonProfile].dayOffset + Math.round(offsetDays);
  const shift = (day) => Math.max(1, Math.min(365, day + total));
  return Object.freeze(
    Object.fromEntries(
      Object.entries(FISTULOSA_PHASE_ASSUMPTIONS.baseline).map(([key, day]) => [key, shift(day)]),
    ),
  );
}

export function getFistulosaCalendar({ seasonProfile = 'typical', offsetDays = 0 } = {}) {
  return createCalendar(seasonProfile, offsetDays);
}

export const FISTULOSA_CALENDAR = createCalendar();

export const FISTULOSA_CALENDAR_PROVENANCE = Object.freeze({
  observationProfile:
    'early July to mid September bloom (owner) with its peak in the week of 9 to 15 July in Ohio iNaturalist counts; stems and round brown seed heads standing December to February; shoots emerging late March to mid April; mildew from late July (Chicago Botanic Garden, owner)',
  seasonProfiles: FISTULOSA_SEASON_PROFILES,
  assumptions: FISTULOSA_PHASE_ASSUMPTIONS,
  sources: Object.freeze(
    [
      FISTULOSA_SOURCES.chicagoBotanic.url,
      FISTULOSA_SOURCES.inatOhioBloom.url,
      FISTULOSA_SOURCES.missouriConservation.url,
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
  const winter = ['standing-dry', 'Bare stems and round brown seed heads standing, leaves lying as litter', '97'];
  if (day < c.stemBreakStart) return winter;
  if (day < c.emergenceStart) return ['stem-breakdown', 'Old stems breaking down over leaf litter', '00'];
  if (day < c.stemElongationStart) return ['emergence', 'Square-stemmed shoots with opposite leaves coming up through the litter', '09'];
  if (day < c.budStart) return ['stem-elongation', 'Leafy stems climbing, leaf pairs turning at each node', '31'];
  if (day < c.floweringStart) return ['flower-bud', 'Green buds in leafy bracts at the stem tops', '55'];
  if (day < c.floweringPeak - 7) return ['early-flowering', 'First lavender heads opening from the centre outward', '61'];
  if (day < c.floweringPeak + 7) return ['peak-flowering', 'Peak bloom: lavender heads over grey-green leaves', '65'];
  if (day < c.floweringEnd) return ['late-flowering', 'Late fresh heads among faded and brown ones, lower leaves mildewed and dropping', '69'];
  if (day < c.dryFull) return ['senescence', 'Sparse leaves, bare lower stems, brown seed heads', '93'];
  return winter;
}

/** Continuous state for one leap-neutral calendar day. */
export function getFistulosaPhenology(value = 195, { seasonProfile = 'typical', offsetDays = 0 } = {}) {
  const day = dayOfYear(value);
  const calendar = createCalendar(seasonProfile, offsetDays);
  const [phase, label, bbch] = stageFor(day, calendar);
  const breakProgress = progress(day, calendar.stemBreakStart, calendar.stemBreakEnd);
  const beforeSpringBreak = day < calendar.stemBreakEnd;
  const lateDryStand = day >= calendar.dryFull;
  const base = FISTULOSA_PHASE_ASSUMPTIONS.baseline;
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
    seasonProfileLabel: FISTULOSA_SEASON_PROFILES[seasonProfile].label,
    offsetDays: Math.round(offsetDays),
    calendar,
    // Days this season's calendar sits from the baseline one.
    shiftDays: calendar.floweringPeak - base.floweringPeak,
    breakProgress,
    standingDryVisibility: clamp01(beforeSpringBreak ? 1 - breakProgress : lateDryStand ? 1 : 0),
    emergenceProgress: progress(day, calendar.emergenceStart, calendar.foliageFullExpansion),
    leafProgress: progress(day, calendar.leafExpansionStart, calendar.foliageFullExpansion),
    stemGrowthProgress: progress(day, calendar.stemElongationStart, calendar.stemFullHeight),
    // The grey-white cast spreads over the leaves from late July (owner mildew reading).
    mildewProgress: progress(day, calendar.mildewStart, calendar.mildewFull),
    // The upper leaves colour and drop from late September.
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
export function getFistulosaCareHints(value = 195, { seasonProfile = 'typical', offsetDays = 0 } = {}) {
  const day = dayOfYear(value);
  const c = createCalendar(seasonProfile, offsetDays);
  const hints = [];
  if (day >= c.emergenceStart && day <= c.emergenceStart + 90) {
    hints.push(
      hint(
        'divide-crowded-clump',
        'division',
        'notice',
        'Divide the clump in spring at about four years',
        'Basal shoots are plentiful and vigorous and the centre of an undivided clump overcrowds and dies out after three or four years; the owner divides at four.',
        FISTULOSA_SOURCES.chicagoBotanic.url,
      ),
    );
  }
  if (day >= c.mildewStart && day <= c.leafFallStart) {
    hints.push(
      hint(
        'late-summer-mildew',
        'foliage',
        'notice',
        'Expect mildew and bare lower stems',
        'On this site powdery mildew greys the leaves from late July and the lower leaves yellow and drop whatever the spacing; the last flowers fade by mid September.',
        FISTULOSA_SOURCES.chicagoBotanic.url,
      ),
    );
  }
  if (day >= c.leafFallStart || day < c.stemBreakStart) {
    hints.push(
      hint(
        'leave-winter-stems',
        'winter-interest',
        'recommended',
        'Leave the stems and seed heads standing for winter',
        'The round seed heads stand through winter and insects overwinter in the stems; the fallen leaves stay as mulch.',
        FISTULOSA_SOURCES.ncState.url,
      ),
    );
  }
  return Object.freeze(hints);
}
