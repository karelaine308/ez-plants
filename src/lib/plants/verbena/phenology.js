import { dayOfYear } from '../../calendar.js';
import {
  STRICTA_PHASE_ASSUMPTIONS,
  STRICTA_PROFILE,
  STRICTA_SEASON_PROFILES,
  STRICTA_SOURCES,
} from './stricta.js';

export { STRICTA_PHASE_ASSUMPTIONS, STRICTA_SEASON_PROFILES };

const clamp01 = (value) => Math.max(0, Math.min(1, value));
const progress = (value, start, end) => clamp01((value - start) / Math.max(1, end - start));

/**
 * Shared calendar machinery. It reads dates from a profile's `phenology`
 * block when it has one, and otherwise from the hoary vervain baseline, so a
 * second vervain brings dates and no new code.
 */
const baselineFor = (profile) => profile?.phenology?.baseline ?? STRICTA_PHASE_ASSUMPTIONS.baseline;
const seasonProfilesFor = (profile) => profile?.phenology?.seasonProfiles ?? STRICTA_SEASON_PROFILES;

function createCalendar(profile, seasonProfile = 'typical', offsetDays = 0) {
  const profiles = seasonProfilesFor(profile);
  if (!Object.hasOwn(profiles, seasonProfile)) {
    throw new RangeError("seasonProfile must be 'typical', 'early' or 'late'");
  }
  if (!Number.isFinite(offsetDays) || Math.abs(offsetDays) > 30) {
    throw new RangeError('offsetDays must be a finite number from -30 to 30');
  }
  const total = profiles[seasonProfile].dayOffset + Math.round(offsetDays);
  const shift = (d) => Math.max(1, Math.min(365, d + total));
  return Object.freeze(Object.fromEntries(Object.entries(baselineFor(profile)).map(([key, d]) => [key, shift(d)])));
}

export function getVerbenaCalendar({ profile = STRICTA_PROFILE, seasonProfile = 'typical', offsetDays = 0 } = {}) {
  return createCalendar(profile, seasonProfile, offsetDays);
}

export const STRICTA_CALENDAR = createCalendar(STRICTA_PROFILE);

export const STRICTA_CALENDAR_PROVENANCE = Object.freeze({
  observationProfile:
    'flowers June to September with median week 28 (Ohio iNaturalist); stems stand through winter with gray curled leaves clinging into February and no green rosette; new shoots through last year litter from late April',
  seasonProfiles: STRICTA_SEASON_PROFILES,
  assumptions: STRICTA_PHASE_ASSUMPTIONS,
  sources: Object.freeze([STRICTA_SOURCES.ncsu.url, STRICTA_SOURCES.minnesotaWildflowers.url, STRICTA_SOURCES.inatWinterSpring.url].filter(Boolean)),
});

function seasonFor(d) {
  if (d >= 60 && d <= 151) return 'spring';
  if (d >= 152 && d <= 243) return 'summer';
  if (d >= 244 && d <= 334) return 'autumn';
  return 'winter';
}

function stageFor(d, c) {
  const winter = ['standing-dry', 'Dry stems with brown spikes standing, gray curled leaves clinging, litter below', '97'];
  if (d < c.stemBreakStart) return winter;
  if (d < c.emergenceStart) return ['stem-cutback', 'Old stems cut back by the gardener, litter still on the ground', '00'];
  if (d < c.stemElongationStart + 14) return ['emergence', 'New leafy shoots coming up through last year litter', '09'];
  if (d < c.budStart) return ['stem-elongation', 'Leafy square stems climbing in opposite pairs', '31'];
  if (d < c.floweringStart) return ['flower-bud', 'Gray-green fuzzy spikes forming at the stem tops', '55'];
  if (d < c.floweringPeak - 7) return ['early-flowering', 'First rings of lavender flowers opening at the bottom of the spikes', '61'];
  if (d < c.floweringPeak + 7) return ['peak-flowering', 'Peak: a ring of open flowers climbing each spike over dark buds, capsules below', '65'];
  if (d < c.floweringEnd) return ['late-flowering', 'Late flowers on a few side spikes among brown capsules', '69'];
  if (d < c.dryFull) return ['senescence', 'Spikes browning, leaves yellowing', '93'];
  return winter;
}

/** Continuous state for one leap-neutral calendar day. */
export function getVerbenaPhenology(value = 193, { profile = STRICTA_PROFILE, seasonProfile = 'typical', offsetDays = 0 } = {}) {
  const d = dayOfYear(value);
  const calendar = createCalendar(profile, seasonProfile, offsetDays);
  const base = baselineFor(profile);
  const [phase, label, bbch] = stageFor(d, calendar);
  const breakProgress = progress(d, calendar.stemBreakStart, calendar.stemBreakEnd);
  const beforeSpringBreak = d < calendar.stemBreakEnd;
  const lateDryStand = d >= calendar.dryFull;
  return Object.freeze({
    dayOfYear: d,
    season: seasonFor(d),
    phase,
    stage: label,
    label,
    bbch,
    bbchCode: bbch,
    bbchScale: 'general',
    seasonProfile,
    seasonProfileLabel: seasonProfilesFor(profile)[seasonProfile].label,
    offsetDays: Math.round(offsetDays),
    calendar,
    shiftDays: calendar.floweringPeak - base.floweringPeak,
    breakProgress,
    standingDryVisibility: clamp01(beforeSpringBreak ? 1 - breakProgress : lateDryStand ? 1 : 0),
    emergenceProgress: progress(d, calendar.emergenceStart, calendar.foliageFullExpansion),
    leafProgress: progress(d, calendar.leafExpansionStart, calendar.foliageFullExpansion),
    stemGrowthProgress: progress(d, calendar.stemElongationStart, calendar.stemFullHeight),
    plugGrowthProgress: progress(d, calendar.emergenceStart, calendar.plugGrowthEnd),
    autumnProgress: progress(d, calendar.autumnStart, calendar.leafFallEnd),
    dryProgress: progress(d, calendar.leafFallStart - 15, calendar.dryFull),
    flowersOnCurrentSeasonStems: true,
    foliageDeciduous: false,
    winterSeedHeadsRetained: true,
  });
}

const hint = (id, category, priority, title, message, source) =>
  Object.freeze({ id, category, priority, title, message, source });

/** Care guidance relevant to the selected day. */
export function getVerbenaCareHints(value = 193, { profile = STRICTA_PROFILE, seasonProfile = 'typical', offsetDays = 0 } = {}) {
  const d = dayOfYear(value);
  const c = createCalendar(profile, seasonProfile, offsetDays);
  const hints = [];
  if (d >= c.stemBreakStart - 30 && d <= c.stemBreakEnd) {
    hints.push(
      hint(
        'cut-back-stems',
        'cutback',
        'notice',
        'Cut the standing stems in early spring',
        'The dry stems with brown spikes stand through winter and are cut to the ground in early spring, just before new shoots come up through the litter.',
        'RHS (early spring cut, research report) and Minnesota Wildflowers winter frames',
      ),
    );
  }
  if (d >= c.floweringStart && d <= c.floweringEnd + 20) {
    hints.push(
      hint(
        'deadhead-or-self-sow',
        'renewal',
        'notice',
        'It self-sows abundantly, so a bed clump holds',
        'Spikes left to set seed give self-sown seedlings that replace the short-lived plants; deadhead to limit it.',
        STRICTA_SOURCES.ncsu.title,
      ),
    );
  }
  return Object.freeze(hints);
}
