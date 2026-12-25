import { dayOfYear, monthDayToDay } from '../../calendar.js';
import { SIPHILITICA_SOURCES } from './siphilitica.js';

const clamp01 = (value) => Math.max(0, Math.min(1, value));
const progress = (value, start, end) =>
  clamp01((value - start) / Math.max(1, end - start));

/** Weather-timing brackets around the central-Ohio baseline. */
export const SIPHILITICA_SEASON_PROFILES = Object.freeze({
  typical: Object.freeze({
    label: 'Typical central-Ohio season',
    dayOffset: 0,
    observedAnchor: true,
  }),
  early: Object.freeze({ label: 'Early warm season', dayOffset: -10, observedAnchor: false }),
  late: Object.freeze({ label: 'Late cool season', dayOffset: 10, observedAnchor: false }),
});

/**
 * Continuous renderer calendar for central Ohio. Bloom from July to October
 * with a peak in week 36 (3 to 9 September, iNaturalist Ohio) proposed at day
 * 249 (6 September), a green winter rosette (one photograph) and a dry straw
 * stalk with tan capsules standing in winter (one photograph) are the
 * observations; every other date is a declared assumption.
 */
export const SIPHILITICA_PHASE_ASSUMPTIONS = Object.freeze({
  baseline: Object.freeze({
    stemBreakStart: monthDayToDay(3, 1),
    stemBreakEnd: monthDayToDay(3, 31),
    emergenceStart: 85,
    leafExpansionStart: 100,
    foliageFullExpansion: 165,
    stemElongationStart: 125,
    stemFullHeight: 200,
    budStart: 182,
    floweringStart: 205,
    floweringPeak: 249,
    floweringEnd: 273,
    autumnStart: 288,
    leafFallStart: 298,
    firstFrost: 295,
    dryFull: 309,
    leafFallEnd: 334,
    winterFormStart: 290,
    winterFormEnd: 330,
  }),
  note: 'July to October bloom with the peak on day 249 (the median is week 36), a green winter rosette, dry straw stalks with tan capsules standing through winter and late-March emergence are observations or owner decisions; the other date steps are renderer assumptions.',
});

function createCalendar(seasonProfile = 'typical', offsetDays = 0) {
  if (!Object.hasOwn(SIPHILITICA_SEASON_PROFILES, seasonProfile)) {
    throw new RangeError("seasonProfile must be 'typical', 'early' or 'late'");
  }
  if (!Number.isFinite(offsetDays) || Math.abs(offsetDays) > 30) {
    throw new RangeError('offsetDays must be a finite number from -30 to 30');
  }
  const total = SIPHILITICA_SEASON_PROFILES[seasonProfile].dayOffset + Math.round(offsetDays);
  const shift = (day) => Math.max(1, Math.min(365, day + total));
  return Object.freeze(
    Object.fromEntries(
      Object.entries(SIPHILITICA_PHASE_ASSUMPTIONS.baseline).map(([key, day]) => [key, shift(day)]),
    ),
  );
}

export function getSiphiliticaCalendar({ seasonProfile = 'typical', offsetDays = 0 } = {}) {
  return createCalendar(seasonProfile, offsetDays);
}

export const SIPHILITICA_CALENDAR = createCalendar();

export const SIPHILITICA_CALENDAR_PROVENANCE = Object.freeze({
  observationProfile:
    'flowers from July to October with the median in week 36 and a thin October tail (Ohio iNaturalist, OSU weed guide); a green basal rosette in winter and a dry straw stalk with tan capsules standing (one photograph each); new rosette growth from late March',
  seasonProfiles: SIPHILITICA_SEASON_PROFILES,
  assumptions: SIPHILITICA_PHASE_ASSUMPTIONS,
  sources: Object.freeze(
    [
      SIPHILITICA_SOURCES.ohioStateWeedGuide.url,
      SIPHILITICA_SOURCES.butlerSwcd.url,
      SIPHILITICA_SOURCES.inatPhotographs.url,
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
  const winter = ['standing-dry', 'Green rosette low under thin litter, dry straw stalks with tan capsules standing', '97'];
  if (day < c.stemBreakStart) return winter;
  if (day < c.emergenceStart) return ['stem-breakdown', 'Old stalks breaking down over the green rosette', '00'];
  if (day < c.stemElongationStart) return ['emergence', 'New leaves on the rosettes, shoots rising from the crown', '09'];
  if (day < c.budStart) return ['stem-elongation', 'Leafy stems climbing from the rosette', '31'];
  if (day < c.floweringStart) return ['flower-bud', 'Green bract-and-bud tips at the stem tops', '55'];
  if (day < c.floweringPeak - 12) return ['early-flowering', 'First blue flowers opening at the bottom of the spikes', '61'];
  if (day < c.floweringPeak + 9) return ['peak-flowering', 'Peak bloom: leafy spikes of blue flowers with capsules forming below', '65'];
  if (day < c.floweringEnd) return ['late-flowering', 'Late flowers at the spike tips among capsules, and a few late side spikes', '69'];
  if (day < c.dryFull) return ['senescence', 'Last flowers, capsules ripening, stem leaves yellowing', '93'];
  return winter;
}

/** Continuous state for one leap-neutral calendar day. */
export function getSiphiliticaPhenology(value = 249, { seasonProfile = 'typical', offsetDays = 0 } = {}) {
  const day = dayOfYear(value);
  const calendar = createCalendar(seasonProfile, offsetDays);
  const [phase, label, bbch] = stageFor(day, calendar);
  const breakProgress = progress(day, calendar.stemBreakStart, calendar.stemBreakEnd);
  const beforeSpringBreak = day < calendar.stemBreakEnd;
  const lateDryStand = day >= calendar.dryFull;
  const base = SIPHILITICA_PHASE_ASSUMPTIONS.baseline;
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
    seasonProfileLabel: SIPHILITICA_SEASON_PROFILES[seasonProfile].label,
    offsetDays: Math.round(offsetDays),
    calendar,
    // Days this season's calendar sits from the baseline one.
    shiftDays: calendar.floweringPeak - base.floweringPeak,
    breakProgress,
    standingDryVisibility: clamp01(beforeSpringBreak ? 1 - breakProgress : lateDryStand ? 1 : 0),
    emergenceProgress: progress(day, calendar.emergenceStart, calendar.foliageFullExpansion),
    leafProgress: progress(day, calendar.leafExpansionStart, calendar.foliageFullExpansion),
    stemGrowthProgress: progress(day, calendar.stemElongationStart, calendar.stemFullHeight),
    // 0 in summer form, 1 in the lower, narrower winter rosette form.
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
export function getSiphiliticaCareHints(value = 249, { seasonProfile = 'typical', offsetDays = 0 } = {}) {
  const day = dayOfYear(value);
  const c = createCalendar(seasonProfile, offsetDays);
  const hints = [];
  if (day >= c.leafFallStart || day < c.emergenceStart + 14) {
    hints.push(
      hint(
        'keep-the-rosette-clear',
        'winter-care',
        'recommended',
        'Do not bury the winter rosette',
        'The rosette overwinters at the base on a crown at ground level; excess moisture can kill plants over winter and a thick mulch or litter cover should be avoided, so leave only a thin litter over it.',
        SIPHILITICA_SOURCES.newMoonNursery.title,
      ),
    );
  }
  if (day >= c.stemBreakStart - 30 && day <= c.stemBreakEnd) {
    hints.push(
      hint(
        'cut-back-stems',
        'cutback',
        'notice',
        'Dry stalks come down in late winter or spring',
        'The dry straw stalks with tan capsules stand through winter and break down or are cut back in March, as the new rosette growth starts; do not cut plants back in fall.',
        SIPHILITICA_SOURCES.cornell.title,
      ),
    );
  }
  if (day >= c.floweringStart && day <= c.dryFull) {
    hints.push(
      hint(
        'let-it-self-seed',
        'renewal',
        'notice',
        'Offsets and self-sown seedlings replace the old plants',
        'The plant is short-lived: the shoots and roots die after it sets seed, and the clump is renewed by offset rosettes and self-sown seedlings.',
        SIPHILITICA_SOURCES.goBotany.title,
      ),
    );
  }
  return Object.freeze(hints);
}
