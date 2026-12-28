import { dayOfYear } from '../../calendar.js';

/**
 * Calendar for a mat phlox. Species-free: every day comes from the profile
 * passed in (`profile.calendar`).
 */

const clamp01 = (value) => Math.max(0, Math.min(1, value));
const progress = (value, start, end) => clamp01((value - start) / Math.max(1, end - start));

/** Weather-timing brackets around the central-Ohio baseline. */
export const PHLOX_SEASON_PROFILES = Object.freeze({
  typical: Object.freeze({ label: 'Typical central-Ohio season', dayOffset: 0, observedAnchor: true }),
  early: Object.freeze({ label: 'Early warm season', dayOffset: -10, observedAnchor: false }),
  late: Object.freeze({ label: 'Late cool season', dayOffset: 10, observedAnchor: false }),
});

/** The profile's calendar, shifted by the season profile and a site offset. */
export function getPhloxCalendar(profile, { seasonProfile = 'typical', offsetDays = 0 } = {}) {
  if (!Object.hasOwn(PHLOX_SEASON_PROFILES, seasonProfile)) {
    throw new RangeError("seasonProfile must be 'typical', 'early' or 'late'");
  }
  if (!Number.isFinite(offsetDays) || Math.abs(offsetDays) > 30) {
    throw new RangeError('offsetDays must be a finite number from -30 to 30');
  }
  const total = PHLOX_SEASON_PROFILES[seasonProfile].dayOffset + Math.round(offsetDays);
  const shift = (day) => Math.max(1, Math.min(365, day + total));
  return Object.freeze(
    Object.fromEntries(
      Object.entries(profile.calendar).map(([key, value]) => [
        key,
        Array.isArray(value) ? Object.freeze(value.map(shift)) : shift(value),
      ]),
    ),
  );
}

function seasonFor(day) {
  if (day >= 60 && day <= 151) return 'spring';
  if (day >= 152 && day <= 243) return 'summer';
  if (day >= 244 && day <= 334) return 'autumn';
  return 'winter';
}

function stageFor(day, c) {
  if (day < c.budStart) return ['winter-mat', 'Olive winter mat with straw leaves', '00'];
  if (day < c.earlyOpen[0]) return ['buds', 'Slim purple buds on the mat', '55'];
  if (day < c.bulkOpen[1]) return ['first-flowers', 'Flowers opening', '61'];
  if (day < c.lateOpen[0]) return ['peak-flowering', 'Peak bloom: the mat sheeted with flowers', '65'];
  if (day < c.longClose[1]) return ['late-flowering', 'Flowers fading to tan flecks', '69'];
  if (day < c.winterStart) return ['summer-mat', 'Dense green needle mat', '39'];
  return ['autumn-mat', 'Mat turning olive for winter', '10'];
}

/** Continuous state for one leap-neutral calendar day. */
export function getPhloxPhenology(profile, value, { seasonProfile = 'typical', offsetDays = 0 } = {}) {
  const day = dayOfYear(value ?? profile.calendar.floweringPeak);
  const calendar = getPhloxCalendar(profile, { seasonProfile, offsetDays });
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
    seasonProfileLabel: PHLOX_SEASON_PROFILES[seasonProfile].label,
    offsetDays: Math.round(offsetDays),
    calendar,
    shiftDays: calendar.floweringPeak - profile.calendar.floweringPeak,
    bloomProgress: progress(day, calendar.earlyOpen[0], calendar.longClose[1]),
    foliageDeciduous: false,
    winterSeedHeadsRetained: false,
  });
}

/** Care guidance relevant to the selected day. No shearing: the mat is left alone. */
export function getPhloxCareHints(profile, value, options = {}) {
  const day = dayOfYear(value ?? profile.calendar.floweringPeak);
  const c = getPhloxCalendar(profile, options);
  const hints = [];
  if (day >= c.longClose[1] && day < c.winterStart) {
    hints.push(
      Object.freeze({
        id: 'sharp-drainage',
        category: 'watering',
        priority: 'notice',
        title: 'Keep drainage sharp',
        message: 'The mat likes well-drained soil and can rot if it stays wet.',
      }),
    );
  }
  return Object.freeze(hints);
}
