import { dayOfYear } from '../../calendar.js';
import { AUREA_SOURCES } from './aurea.js';

const clamp01 = (value) => Math.max(0, Math.min(1, value));
const progress = (value, start, end) => clamp01((value - start) / Math.max(1, end - start));

/** Weather-timing brackets around the central-Ohio baseline. */
export const AUREA_SEASON_PROFILES = Object.freeze({
  typical: Object.freeze({ label: 'Typical central-Ohio season', dayOffset: 0, observedAnchor: true }),
  early: Object.freeze({ label: 'Early warm season', dayOffset: -10, observedAnchor: false }),
  late: Object.freeze({ label: 'Late cool season', dayOffset: 10, observedAnchor: false }),
});

/**
 * Continuous renderer calendar for central Ohio. The bloom days follow the
 * Ohio iNaturalist weekly counts (first meaningful week 14, peak week 17,
 * median week 18, tail to week 22) and the 3-week open period (Illinois
 * Wildflowers); the summer fade is an owner observation; every other date is
 * a declared assumption (library rule 3).
 */
export const AUREA_PHASE_ASSUMPTIONS = Object.freeze({
  baseline: Object.freeze({
    // Stalks rise dark purple through the mat; buds show as soon as they do.
    stalkEmergenceStart: 48,
    stalkFullHeight: 108,
    // Old overwintered leaves and litter are replaced by this window.
    leafEmergenceStart: 56,
    leafEmergenceEnd: 95,
    oldLeafRemovalStart: 60,
    oldLeafRemovalEnd: 88,
    litterRemovalStart: 60,
    litterRemovalEnd: 96,
    stalkGreenStart: 78,
    stalkGreenEnd: 110,
    // Bloom: earliest head, the bulk of heads, the last late heads.
    firstOpen: 92,
    bulkOpenStart: 98,
    bulkOpenEnd: 116,
    floweringPeak: 120,
    lateOpenStart: 121,
    lateOpenEnd: 142,
    floweringEnd: 154,
    // Stalks brown and collapse after the seed fluff has gone.
    stalkWitherStart: 170,
    stalkCollapseStart: 205,
    stalkCollapseEnd: 260,
    // Owner observation: the mat thins in summer.
    summerFadeStart: 168,
    summerFadeEnd: 200,
    // New rosette leaves return late summer through autumn.
    autumnLeavesStart: 250,
    autumnLeavesEnd: 295,
  }),
  note: 'The bloom weeks and the 3-week open period are observations; the summer fade is an owner observation; stage durations, the seed-fluff period, the stalk collapse, the emergence window and the autumn return are renderer assumptions.',
});

function createCalendar(seasonProfile = 'typical', offsetDays = 0) {
  if (!Object.hasOwn(AUREA_SEASON_PROFILES, seasonProfile)) {
    throw new RangeError("seasonProfile must be 'typical', 'early' or 'late'");
  }
  if (!Number.isFinite(offsetDays) || Math.abs(offsetDays) > 30) {
    throw new RangeError('offsetDays must be a finite number from -30 to 30');
  }
  const total = AUREA_SEASON_PROFILES[seasonProfile].dayOffset + Math.round(offsetDays);
  const shift = (day) => Math.max(1, Math.min(365, day + total));
  return Object.freeze(
    Object.fromEntries(Object.entries(AUREA_PHASE_ASSUMPTIONS.baseline).map(([key, day]) => [key, shift(day)])),
  );
}

export function getAureaCalendar({ seasonProfile = 'typical', offsetDays = 0 } = {}) {
  return createCalendar(seasonProfile, offsetDays);
}

export const AUREA_CALENDAR = createCalendar();

export const AUREA_CALENDAR_PROVENANCE = Object.freeze({
  observationProfile:
    'April to early June bloom (first meaningful week Apr 2-8, peak week 17, tail to Jun 3) in Ohio iNaturalist counts; green rosette leaves in October, November, January and February; the summer fade is the owner\'s observation',
  seasonProfiles: AUREA_SEASON_PROFILES,
  assumptions: AUREA_PHASE_ASSUMPTIONS,
  sources: Object.freeze(
    [AUREA_SOURCES.inatOhioMonths.url, AUREA_SOURCES.missouriBotanicalGarden.url, AUREA_SOURCES.louisvilleMsd.url].filter(Boolean),
  ),
});

function seasonFor(day) {
  if (day >= 60 && day <= 151) return 'spring';
  if (day >= 152 && day <= 243) return 'summer';
  if (day >= 244 && day <= 334) return 'autumn';
  return 'winter';
}

function stageFor(day, c) {
  if (day < c.stalkEmergenceStart) return ['winter-rosette', 'Green rosette leaves low on the old litter', '00'];
  if (day < c.firstOpen) return ['emergence', 'Dark purple stalks and maroon buds rising through the mat', '55'];
  if (day < c.bulkOpenStart) return ['first-flowers', 'First yellow heads opening', '61'];
  if (day < c.lateOpenStart) return ['peak-flowering', 'Peak bloom: a flat sheet of yellow heads over the leaf mat', '65'];
  if (day < c.floweringEnd) return ['late-flowering', 'Late heads among fading and fluffy ones', '69'];
  if (day < c.summerFadeStart) return ['seed-fluff', 'White seed heads on wiry stalks', '87'];
  if (day < c.stalkCollapseStart) return ['summer-fade', 'The mat thins; stalks browning', '93'];
  if (day < c.autumnLeavesStart) return ['stalk-collapse', 'Spent stalks falling over, the mat at its thinnest', '97'];
  return ['autumn-rosette', 'New rosette leaves returning, green through winter', '10'];
}

/** Continuous state for one leap-neutral calendar day. */
export function getAureaPhenology(value = 120, { seasonProfile = 'typical', offsetDays = 0 } = {}) {
  const day = dayOfYear(value);
  const calendar = createCalendar(seasonProfile, offsetDays);
  const [phase, label, bbch] = stageFor(day, calendar);
  const base = AUREA_PHASE_ASSUMPTIONS.baseline;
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
    seasonProfileLabel: AUREA_SEASON_PROFILES[seasonProfile].label,
    offsetDays: Math.round(offsetDays),
    calendar,
    // Days this season's calendar sits from the baseline one.
    shiftDays: calendar.floweringPeak - base.floweringPeak,
    stalkProgress: progress(day, calendar.stalkEmergenceStart, calendar.stalkFullHeight),
    stalkGreenProgress: progress(day, calendar.stalkGreenStart, calendar.stalkGreenEnd),
    emergenceProgress: progress(day, calendar.leafEmergenceStart, calendar.leafEmergenceEnd),
    summerFadeProgress: progress(day, calendar.summerFadeStart, calendar.summerFadeEnd),
    autumnProgress: progress(day, calendar.autumnLeavesStart, calendar.autumnLeavesEnd),
    flowersOnCurrentSeasonStems: true,
    foliageDeciduous: false,
    winterSeedHeadsRetained: false,
  });
}

const hint = (id, category, priority, title, message, source) =>
  Object.freeze({ id, category, priority, title, message, source });

/** Care guidance relevant to the selected day. */
export function getAureaCareHints(value = 120, { seasonProfile = 'typical', offsetDays = 0 } = {}) {
  const day = dayOfYear(value);
  const c = createCalendar(seasonProfile, offsetDays);
  const hints = [];
  if (day >= c.leafEmergenceStart - 30 && day <= c.leafEmergenceStart + 10) {
    hints.push(
      hint(
        'divide-in-early-spring',
        'division',
        'notice',
        'Divide in very early spring',
        'A mat can be dug and divided in early spring, before the stalks rise; each piece with a rosette re-roots.',
        AUREA_SOURCES.loudounWildlife.url,
      ),
    );
  }
  if (day >= c.floweringEnd && day <= c.stalkCollapseEnd) {
    hints.push(
      hint(
        'seed-and-spread',
        'self-seeding',
        'notice',
        'It self-seeds and spreads',
        'White fluffy seed heads disperse on the wind; the stalks collapse by autumn and the old leaves are replaced in spring.',
        AUREA_SOURCES.mdc.url,
      ),
    );
  }
  if (day >= c.summerFadeStart && day <= c.autumnLeavesStart) {
    hints.push(
      hint(
        'steady-moisture',
        'watering',
        'notice',
        'Keep the moisture steady',
        'The foliage stays a groundcover only with consistent moisture; a thin mat in a dry summer is expected.',
        AUREA_SOURCES.louisvilleMsd.url,
      ),
    );
  }
  return Object.freeze(hints);
}
