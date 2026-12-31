/**
 * The calendar of a herbaceous coreopsis. Every date comes from the species
 * profile; this file only turns a day into a stage.
 */
import { calendarLabel, dayOfYear } from '../../calendar.js';
import { LANCEOLATA_PROFILE, LANCEOLATA_SOURCES } from './lanceolata.js';

const clamp01 = (value) => Math.max(0, Math.min(1, value));
const progress = (value, start, end) => clamp01((value - start) / Math.max(1, end - start));

export const COREOPSIS_SEASON_PROFILES = Object.freeze({
  typical: Object.freeze({ label: 'Typical central-Ohio season', dayOffset: 0, observedAnchor: true }),
  early: Object.freeze({ label: 'Early warm season', dayOffset: -10, observedAnchor: false }),
  late: Object.freeze({ label: 'Late cool season', dayOffset: 10, observedAnchor: false }),
});

/** Days the season is moved from the profile's own calendar. */
export function seasonShift({ seasonProfile = 'typical', offsetDays = 0 } = {}) {
  if (!Object.hasOwn(COREOPSIS_SEASON_PROFILES, seasonProfile)) {
    throw new RangeError("seasonProfile must be 'typical', 'early' or 'late'");
  }
  if (!Number.isFinite(offsetDays) || Math.abs(offsetDays) > 30) {
    throw new RangeError('offsetDays must be a finite number from -30 to 30');
  }
  return COREOPSIS_SEASON_PROFILES[seasonProfile].dayOffset + Math.round(offsetDays);
}

export function getCoreopsisCalendar({ profile = LANCEOLATA_PROFILE, ...options } = {}) {
  const shift = seasonShift(options);
  return Object.freeze(
    Object.fromEntries(
      Object.entries(profile.calendar).map(([key, value]) => [
        key,
        Math.max(1, Math.min(365, value + shift)),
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
  if (day < c.cutbackStart) return ['standing-dry', 'Winter rosette under dry stalks and seed cups', '97'];
  if (day < c.cutbackEnd) return ['cut-back', 'Old stalks going, rosette waking', '00'];
  if (day < c.stemElongationStart) return ['emergence', 'New leaves growing from the crown', '19'];
  if (day < c.budStart) return ['stem-elongation', 'Leafy stems rising', '31'];
  if (day < c.floweringStart) return ['flower-bud', 'Round buds on thin stalks', '55'];
  if (day < c.floweringPeak - 10) return ['early-flowering', 'First golden heads opening', '61'];
  if (day < c.floweringThin) return ['peak-flowering', 'A dome of golden heads', '65'];
  if (day <= c.floweringEnd) return ['late-flowering', 'A thinning scatter of heads among seed cups', '69'];
  if (day < c.leafFallStart) return ['seed', 'Brown seed cups on bare stalks above the leaves', '89'];
  if (day < c.stalkCollapseEnd) return ['senescence', 'Stem leaves falling, a green rosette remains', '93'];
  return ['standing-dry', 'Winter rosette under dry stalks and seed cups', '97'];
}

/** Continuous state for one leap-neutral calendar day. */
export function getCoreopsisPhenology(
  value = LANCEOLATA_PROFILE.flowering.peakDay,
  { seasonProfile = 'typical', offsetDays = 0, profile = LANCEOLATA_PROFILE } = {},
) {
  const day = dayOfYear(value);
  const calendar = getCoreopsisCalendar({ profile, seasonProfile, offsetDays });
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
    seasonProfileLabel: COREOPSIS_SEASON_PROFILES[seasonProfile].label,
    offsetDays: Math.round(offsetDays),
    calendar,
    shiftDays: seasonShift({ seasonProfile, offsetDays }),
    cutProgress: progress(day, calendar.cutbackStart, calendar.cutbackEnd),
    emergenceProgress: progress(day, calendar.emergenceStart, calendar.foliageFull),
    stemGrowthProgress: progress(day, calendar.stemElongationStart, calendar.stemFullHeight),
    autumnProgress: progress(day, calendar.autumnStart, calendar.leafFallEnd),
    flowersOnCurrentSeasonStems: true,
    foliageDeciduous: false,
    winterSeedHeadsRetained: true,
  });
}

const hint = (id, category, priority, title, message, source) =>
  Object.freeze({ id, category, priority, title, message, source });

/** Care guidance relevant to the selected day. */
export function getCoreopsisCareHints(value = LANCEOLATA_PROFILE.flowering.peakDay, options = {}) {
  const day = dayOfYear(value);
  const c = getCoreopsisCalendar(options);
  const hints = [];
  if (day >= c.cutbackStart && day <= c.cutbackEnd) {
    hints.push(
      hint(
        'late-winter-cutback',
        'pruning',
        'recommended',
        'Cut the old stalks before new growth',
        `Remove last year's dry stalks between ${calendarLabel(c.cutbackStart)} and ${calendarLabel(c.cutbackEnd)}. Leave the leaves where they lie.`,
        LANCEOLATA_SOURCES.winterPhotograph.url,
      ),
    );
  }
  if (day >= c.floweringStart && day <= c.floweringThin) {
    hints.push(
      hint(
        'lean-soil',
        'support',
        'notice',
        'May sprawl in rich or wet soil',
        'Keep the soil lean and dry to medium; in rich soil the stalks lean over.',
        LANCEOLATA_SOURCES.missouriBotanical.url,
      ),
    );
  }
  return Object.freeze(hints);
}
