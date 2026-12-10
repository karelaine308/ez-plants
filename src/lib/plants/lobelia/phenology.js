import { dayOfYear, monthDayToDay } from '../../calendar.js';
import { CARDINALIS_SOURCES } from './cardinalis.js';

const clamp01 = (value) => Math.max(0, Math.min(1, value));
const progress = (value, start, end) =>
  clamp01((value - start) / Math.max(1, end - start));

/** Weather-timing brackets around the central-Ohio baseline. */
export const CARDINALIS_SEASON_PROFILES = Object.freeze({
  typical: Object.freeze({
    label: 'Typical central-Ohio season',
    dayOffset: 0,
    observedAnchor: true,
  }),
  early: Object.freeze({ label: 'Early warm season', dayOffset: -10, observedAnchor: false }),
  late: Object.freeze({ label: 'Late cool season', dayOffset: 10, observedAnchor: false }),
});

/**
 * Continuous renderer calendar for central Ohio. Bloom from mid July to
 * September with its median in week 33 (iNaturalist Ohio) and a peak proposed
 * at day 228, late-March to April emergence of the new rosette growth, an
 * evergreen winter rosette (UMD) and winter-standing dry stems with capsules
 * (research photographs) are the observations; every other date is a declared
 * assumption.
 */
export const CARDINALIS_PHASE_ASSUMPTIONS = Object.freeze({
  baseline: Object.freeze({
    stemBreakStart: monthDayToDay(3, 1),
    stemBreakEnd: monthDayToDay(3, 31),
    emergenceStart: monthDayToDay(3, 26),
    leafExpansionStart: monthDayToDay(4, 10),
    foliageFullExpansion: monthDayToDay(6, 15),
    stemElongationStart: monthDayToDay(5, 5),
    stemFullHeight: monthDayToDay(7, 9),
    budStart: monthDayToDay(6, 5),
    floweringStart: monthDayToDay(7, 14),
    floweringPeak: monthDayToDay(8, 16),
    floweringEnd: monthDayToDay(9, 27),
    autumnStart: monthDayToDay(9, 27),
    leafFallStart: monthDayToDay(10, 12),
    firstFrost: monthDayToDay(10, 22),
    dryFull: monthDayToDay(10, 27),
    leafFallEnd: monthDayToDay(11, 26),
    winterFormStart: monthDayToDay(10, 1),
    winterFormEnd: monthDayToDay(11, 15),
  }),
  note: 'Mid-July to September bloom with a median in week 33, an evergreen winter rosette, dry stems with capsules standing through winter and late-March emergence are observations; the 16 August peak (day 228) is a proposal and the other date steps are renderer assumptions.',
});

function createCalendar(seasonProfile = 'typical', offsetDays = 0) {
  if (!Object.hasOwn(CARDINALIS_SEASON_PROFILES, seasonProfile)) {
    throw new RangeError("seasonProfile must be 'typical', 'early' or 'late'");
  }
  if (!Number.isFinite(offsetDays) || Math.abs(offsetDays) > 30) {
    throw new RangeError('offsetDays must be a finite number from -30 to 30');
  }
  const total = CARDINALIS_SEASON_PROFILES[seasonProfile].dayOffset + Math.round(offsetDays);
  const shift = (day) => Math.max(1, Math.min(365, day + total));
  return Object.freeze(
    Object.fromEntries(
      Object.entries(CARDINALIS_PHASE_ASSUMPTIONS.baseline).map(([key, day]) => [key, shift(day)]),
    ),
  );
}

export function getCardinalisCalendar({ seasonProfile = 'typical', offsetDays = 0 } = {}) {
  return createCalendar(seasonProfile, offsetDays);
}

export const CARDINALIS_CALENDAR = createCalendar();

export const CARDINALIS_CALENDAR_PROVENANCE = Object.freeze({
  observationProfile:
    'flowers from mid July to September with median week 33 and a thin October tail (Ohio iNaturalist); evergreen basal rosette in winter (UMD); dry brown stems with capsules standing in winter; new rosette growth from late March',
  seasonProfiles: CARDINALIS_SEASON_PROFILES,
  assumptions: CARDINALIS_PHASE_ASSUMPTIONS,
  sources: Object.freeze(
    [CARDINALIS_SOURCES.usdaPlantGuide.url, CARDINALIS_SOURCES.illinoisWildflowers.url].filter(Boolean),
  ),
});

function seasonFor(day) {
  if (day >= 60 && day <= 151) return 'spring';
  if (day >= 152 && day <= 243) return 'summer';
  if (day >= 244 && day <= 334) return 'autumn';
  return 'winter';
}

function stageFor(day, c) {
  const winter = ['standing-dry', 'Evergreen rosette low under thin litter, dry stems with capsules standing', '97'];
  if (day < c.stemBreakStart) return winter;
  if (day < c.emergenceStart) return ['stem-breakdown', 'Old stems breaking down over the evergreen rosette', '00'];
  if (day < c.stemElongationStart) return ['emergence', 'New leaves on the rosettes, shoots rising from the crown', '09'];
  if (day < c.budStart) return ['stem-elongation', 'Leafy stems climbing from the rosette', '31'];
  if (day < c.floweringStart) return ['flower-bud', 'Green bud balls at the stem tops', '55'];
  if (day < c.floweringPeak - 7) return ['early-flowering', 'First red flowers opening at the bottom of the spikes', '61'];
  if (day < c.floweringPeak + 7) return ['peak-flowering', 'Peak bloom: spikes of red flowers with capsules forming below', '65'];
  if (day < c.floweringEnd) return ['late-flowering', 'Late flowers on a few side spikes among ribbed capsules', '69'];
  if (day < c.dryFull) return ['senescence', 'Capsules ripening, stem leaves yellowing', '93'];
  return winter;
}

/** Continuous state for one leap-neutral calendar day. */
export function getCardinalisPhenology(value = 228, { seasonProfile = 'typical', offsetDays = 0 } = {}) {
  const day = dayOfYear(value);
  const calendar = createCalendar(seasonProfile, offsetDays);
  const [phase, label, bbch] = stageFor(day, calendar);
  const breakProgress = progress(day, calendar.stemBreakStart, calendar.stemBreakEnd);
  const beforeSpringBreak = day < calendar.stemBreakEnd;
  const lateDryStand = day >= calendar.dryFull;
  const base = CARDINALIS_PHASE_ASSUMPTIONS.baseline;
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
    seasonProfileLabel: CARDINALIS_SEASON_PROFILES[seasonProfile].label,
    offsetDays: Math.round(offsetDays),
    calendar,
    // Days this season's calendar sits from the baseline one.
    shiftDays: calendar.floweringPeak - base.floweringPeak,
    breakProgress,
    standingDryVisibility: clamp01(beforeSpringBreak ? 1 - breakProgress : lateDryStand ? 1 : 0),
    emergenceProgress: progress(day, calendar.emergenceStart, calendar.foliageFullExpansion),
    leafProgress: progress(day, calendar.leafExpansionStart, calendar.foliageFullExpansion),
    stemGrowthProgress: progress(day, calendar.stemElongationStart, calendar.stemFullHeight),
    // 0 in summer form, 1 in the narrower darker winter rosette form.
    winterFormProgress: progress(day, calendar.winterFormStart, calendar.winterFormEnd),
    autumnProgress: progress(day, calendar.autumnStart, calendar.leafFallEnd),
    dryProgress: progress(day, calendar.autumnStart, calendar.dryFull),
    flowersOnCurrentSeasonStems: true,
    foliageDeciduous: false,
    winterSeedHeadsRetained: true,
  });
}

const hint = (id, category, priority, title, message, source) =>
  Object.freeze({ id, category, priority, title, message, source });

/** Care guidance relevant to the selected day. */
export function getCardinalisCareHints(value = 228, { seasonProfile = 'typical', offsetDays = 0 } = {}) {
  const day = dayOfYear(value);
  const c = createCalendar(seasonProfile, offsetDays);
  const hints = [];
  if (day >= c.leafFallStart || day < c.emergenceStart + 14) {
    hints.push(
      hint(
        'keep-the-rosette-clear',
        'winter-care',
        'recommended',
        'Keep the winter rosette from being smothered',
        'The evergreen rosette overwinters at the base; a thick cover of litter or mulch stops it making food and can starve it, so leave only a thin litter over it.',
        CARDINALIS_SOURCES.umdExtension.title,
      ),
    );
  }
  if (day >= c.stemBreakStart - 30 && day <= c.stemBreakEnd) {
    hints.push(
      hint(
        'cut-back-stems',
        'cutback',
        'notice',
        'Dry stems come down in late winter or spring',
        'The dry brown stems with capsules stand through winter and break down or are cut back in March, as the new rosette growth starts.',
        CARDINALIS_SOURCES.umdExtension.title,
      ),
    );
  }
  if (day >= c.floweringStart && day <= c.floweringEnd) {
    hints.push(
      hint(
        'let-it-self-seed',
        'renewal',
        'notice',
        'Offsets and self-sown seedlings replace the old plants',
        'The original rosette dies after flowering and the clump is renewed by offset rosettes and self-sown seedlings; the plant is short-lived.',
        CARDINALIS_SOURCES.wisconsinExtension.title,
      ),
    );
  }
  return Object.freeze(hints);
}
