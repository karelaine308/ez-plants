import { calendarLabel, dayOfYear } from '../../calendar.js';

/**
 * Calendar for a Rudbeckia. The species dates arrive in the profile; this file
 * only reads them.
 */
const clamp01 = (value) => Math.max(0, Math.min(1, value));
const progress = (value, start, end) => clamp01((value - start) / Math.max(1, end - start));

function seasonFor(day) {
  if (day >= 60 && day <= 151) return 'spring';
  if (day >= 152 && day <= 243) return 'summer';
  if (day >= 244 && day <= 334) return 'autumn';
  return 'winter';
}

function stageFor(day, c) {
  if (day < c.cutbackStart) return ['standing-dry', 'Branched dry stems with dark seed heads', '97'];
  if (day < c.cutbackEnd) return ['cut-back', 'Last year’s stems going', '00'];
  if (day < c.emergenceStart) return ['dormant', 'Green rosettes over winter', '00'];
  if (day < c.stemElongationStart) return ['emergence', 'Rosettes growing', '19'];
  if (day < c.budStart) return ['stem-elongation', 'Hairy stems rising and branching', '31'];
  if (day < c.floweringStart) return ['flower-bud', 'Buds on every branch tip', '55'];
  if (day < c.floweringPeak - 8) return ['early-flowering', 'First heads opening', '61'];
  if (day < c.floweringPeak + 14) return ['peak-flowering', 'Heads in full bloom', '65'];
  if (day < c.floweringEnd) return ['late-flowering', 'Late heads among darkening domes', '69'];
  if (day < c.dryFull) return ['senescence', 'Leaves browning, dark seed heads', '93'];
  return ['standing-dry', 'Branched dry stems with dark seed heads', '97'];
}

/** Day shifts of the growth and bloom dates; assumed, the calendar is one typical year. */
export const RUDBECKIA_SEASON_PROFILES = Object.freeze({ typical: 0, early: -10, late: 10 });

const SHIFTED = ['stemElongationStart', 'stemFullHeight', 'budStart', 'floweringStart', 'floweringPeak', 'floweringEnd'];

function shiftedCalendar(calendar, { seasonProfile = 'typical', offsetDays = 0 }) {
  if (!Object.hasOwn(RUDBECKIA_SEASON_PROFILES, seasonProfile)) {
    throw new RangeError(`Unknown season profile: ${seasonProfile}`);
  }
  if (!Number.isFinite(offsetDays) || Math.abs(offsetDays) > 30) {
    throw new RangeError('offsetDays must be between -30 and 30');
  }
  const offset = RUDBECKIA_SEASON_PROFILES[seasonProfile] + Math.round(offsetDays);
  if (offset === 0) return { calendar, offset };
  const shifted = { ...calendar };
  for (const key of SHIFTED) shifted[key] = calendar[key] + offset;
  return { calendar: Object.freeze(shifted), offset };
}

/** Continuous state for one calendar day. */
export function getRudbeckiaPhenology(value, baseCalendar, options = {}) {
  const day = dayOfYear(value);
  const { calendar, offset } = shiftedCalendar(baseCalendar, options);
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
    calendar,
    offsetDays: offset,
    cutProgress,
    emergenceProgress: progress(day, calendar.emergenceStart, calendar.emergenceEnd),
    stemGrowthProgress: progress(day, calendar.stemElongationStart, calendar.stemFullHeight),
    autumnProgress: progress(day, calendar.autumnStart, calendar.leafFallEnd),
    dryProgress: progress(day, calendar.autumnStart, calendar.dryFull),
    winterSeedHeadsRetained: true,
  });
}

const hint = (id, category, priority, title, message, source) =>
  Object.freeze({ id, category, priority, title, message, source });

/** Care notes for the day. The garden is never tidied. */
export function getRudbeckiaCareHints(value, calendar, sources = {}) {
  const day = dayOfYear(value);
  const hints = [];
  if (day >= calendar.cutbackStart && day <= calendar.cutbackEnd) {
    hints.push(
      hint(
        'late-winter-cutback',
        'pruning',
        'important',
        'Old stems can come down',
        `Between ${calendarLabel(calendar.cutbackStart)} and ${calendarLabel(calendar.cutbackEnd)}, before new growth. Leave the fallen leaves.`,
        sources.inatWinterStand?.url,
      ),
    );
  }
  if (day >= calendar.floweringEnd || day < calendar.cutbackStart) {
    hints.push(
      hint(
        'leave-seed-heads',
        'winter-interest',
        'recommended',
        'Leave the seed heads',
        'They feed birds and sow the next plants of the patch.',
        sources.missouriBotanical?.url,
      ),
    );
  }
  return Object.freeze(hints);
}
