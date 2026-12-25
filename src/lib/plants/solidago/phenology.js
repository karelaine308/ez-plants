import { dayOfYear, monthDayToDay } from '../../calendar.js';
import { NEMORALIS_SOURCES } from './nemoralis.js';

const clamp01 = (value) => Math.max(0, Math.min(1, value));
const progress = (value, start, end) => clamp01((value - start) / Math.max(1, end - start));

/** Weather-timing brackets around the central-Ohio baseline. */
export const NEMORALIS_SEASON_PROFILES = Object.freeze({
  typical: Object.freeze({ label: 'Typical central-Ohio season', dayOffset: 0, observedAnchor: true }),
  early: Object.freeze({ label: 'Early warm season', dayOffset: -10, observedAnchor: false }),
  late: Object.freeze({ label: 'Late cool season', dayOffset: 10, observedAnchor: false }),
});

/**
 * Renderer calendar for central Ohio. The bloom peak (day 255, the week of 10
 * to 16 September) and the flower tail to week 45 come from the Ohio
 * iNaturalist counts; stems and seed fluff standing in winter come from the
 * owner photograph and Birds Canada; every other date is a declared
 * assumption (library rule 3).
 */
export const NEMORALIS_PHASE_ASSUMPTIONS = Object.freeze({
  baseline: Object.freeze({
    // The owner cuts the stems back in late winter (about 9 to 19 March).
    cutStart: monthDayToDay(3, 9),
    cutEnd: monthDayToDay(3, 19),
    emergenceStart: monthDayToDay(4, 5),
    leafExpansionStart: monthDayToDay(4, 10),
    stemElongationStart: monthDayToDay(5, 30),
    foliageFullExpansion: monthDayToDay(6, 24),
    budStart: monthDayToDay(7, 26),
    floweringStart: monthDayToDay(8, 17),
    stemFullHeight: monthDayToDay(8, 23),
    lowerLeafDropStart: monthDayToDay(8, 23),
    floweringPeak: monthDayToDay(9, 12),
    autumnStart: monthDayToDay(9, 27),
    basalSenesceStart: monthDayToDay(10, 7),
    leafFallStart: monthDayToDay(10, 12),
    firstFrost: monthDayToDay(10, 22),
    floweringEnd: monthDayToDay(11, 10),
    basalSenesceEnd: monthDayToDay(12, 1),
    dryFull: monthDayToDay(11, 16),
  }),
  /** Days over which the litter and the cut stubs are covered by new growth. */
  coverDays: 30,
  note: 'Late August to early November bloom with a peak on 12 September, stems and fluffy seed heads standing through winter and a late-winter cut are observations or owner decisions. Emergence, elongation, leaf-fall dates, the cut dates and the plus or minus 10-day season brackets are renderer assumptions.',
});

function createCalendar(seasonProfile = 'typical', offsetDays = 0) {
  if (!Object.hasOwn(NEMORALIS_SEASON_PROFILES, seasonProfile)) {
    throw new RangeError("seasonProfile must be 'typical', 'early' or 'late'");
  }
  if (!Number.isFinite(offsetDays) || Math.abs(offsetDays) > 30) {
    throw new RangeError('offsetDays must be a finite number from -30 to 30');
  }
  const total = NEMORALIS_SEASON_PROFILES[seasonProfile].dayOffset + Math.round(offsetDays);
  const shift = (day) => Math.max(1, Math.min(365, day + total));
  return Object.freeze(
    Object.fromEntries(
      Object.entries(NEMORALIS_PHASE_ASSUMPTIONS.baseline).map(([key, day]) => [key, shift(day)]),
    ),
  );
}

export function getNemoralisCalendar({ seasonProfile = 'typical', offsetDays = 0 } = {}) {
  return createCalendar(seasonProfile, offsetDays);
}

export const NEMORALIS_CALENDAR = createCalendar();

export const NEMORALIS_CALENDAR_PROVENANCE = Object.freeze({
  observationProfile:
    'late August to early November bloom with a peak in the week of 10 to 16 September in Ohio iNaturalist counts; thin stems and gray-white fluff standing through winter (owner photograph)',
  seasonProfiles: NEMORALIS_SEASON_PROFILES,
  assumptions: NEMORALIS_PHASE_ASSUMPTIONS,
  sources: Object.freeze(
    [
      NEMORALIS_SOURCES.inatOhioBloom.url,
      NEMORALIS_SOURCES.biologyOfCanadianWeeds.url,
      NEMORALIS_SOURCES.birdsCanada.url,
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
  if (day < c.cutStart) return ['standing-dry', 'Thin dark stems standing with gray-white fluff and a few dry leaves over brown litter', '97'];
  if (day < c.emergenceStart) return ['cut-back', 'Stems cut back to stubs over brown litter', '00'];
  if (day < c.stemElongationStart) return ['emergence', 'A new leafy tuft coming up from the crown through the litter', '09'];
  if (day < c.budStart) return ['stem-elongation', 'Leafy stems climbing, hairy gray-green', '31'];
  if (day < c.floweringStart) return ['flower-bud', 'Arching panicles forming yellow-green buds', '55'];
  if (day < c.floweringPeak - 10) return ['early-flowering', 'First clusters opening at the lower end of each panicle', '61'];
  if (day < c.floweringPeak + 10) return ['peak-flowering', 'Peak bloom: crowded yellow clusters along each arching plume', '65'];
  if (day < c.floweringEnd) return ['late-flowering', 'Late clusters among fading and fluffing heads', '69'];
  if (day < c.dryFull) return ['seed-fluff', 'Heads gone to gray-white fluff, leaves browning', '89'];
  return ['standing-dry', 'Thin dark stems standing with gray-white fluff and a few dry leaves over brown litter', '97'];
}

/** Continuous state for one leap-neutral calendar day. */
export function getNemoralisPhenology(value = 255, { seasonProfile = 'typical', offsetDays = 0 } = {}) {
  const day = dayOfYear(value);
  const calendar = createCalendar(seasonProfile, offsetDays);
  const [phase, label, bbch] = stageFor(day, calendar);
  const base = NEMORALIS_PHASE_ASSUMPTIONS.baseline;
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
    seasonProfileLabel: NEMORALIS_SEASON_PROFILES[seasonProfile].label,
    offsetDays: Math.round(offsetDays),
    calendar,
    // Days this season's calendar sits from the baseline one.
    shiftDays: calendar.floweringPeak - base.floweringPeak,
    cutProgress: progress(day, calendar.cutStart, calendar.cutEnd),
    emergenceProgress: progress(day, calendar.emergenceStart, calendar.foliageFullExpansion),
    leafProgress: progress(day, calendar.leafExpansionStart, calendar.foliageFullExpansion),
    stemGrowthProgress: progress(day, calendar.stemElongationStart, calendar.stemFullHeight),
    autumnProgress: progress(day, calendar.autumnStart, calendar.dryFull),
    basalSenescence: progress(day, calendar.basalSenesceStart, calendar.basalSenesceEnd),
    wiltProgress: day >= calendar.firstFrost ? progress(day, calendar.firstFrost, calendar.firstFrost + 20) : day < calendar.cutEnd ? 1 : 0,
    dryProgress: progress(day, calendar.autumnStart, calendar.dryFull),
    flowersOnCurrentSeasonStems: true,
    foliageDeciduous: true,
    winterSeedHeadsRetained: true,
  });
}

const hint = (id, category, priority, title, message, source) =>
  Object.freeze({ id, category, priority, title, message, source });

/** Care guidance relevant to the selected day. */
export function getNemoralisCareHints(value = 255, { seasonProfile = 'typical', offsetDays = 0 } = {}) {
  const day = dayOfYear(value);
  const c = createCalendar(seasonProfile, offsetDays);
  const hints = [];
  if (day >= c.leafFallStart || day < c.cutStart) {
    hints.push(
      hint(
        'leave-winter-stems',
        'winter-interest',
        'recommended',
        'Leave the stems and fluff standing for winter',
        'The fluffy seed heads stand on the dead stems and goldfinches and other birds feed on the seed; the leaf litter is left where it falls.',
        NEMORALIS_SOURCES.usdaFactSheet.url,
      ),
    );
  }
  if (day >= c.cutStart && day <= c.emergenceStart) {
    hints.push(
      hint(
        'cut-stems-late-winter',
        'pruning',
        'notice',
        'Cut the old stems back in late winter',
        'Cut the dead stems before new growth starts; the plant regrows from the crown each year.',
        NEMORALIS_SOURCES.biologyOfCanadianWeeds.url,
      ),
    );
  }
  if (day >= c.emergenceStart && day <= c.emergenceStart + 60) {
    hints.push(
      hint(
        'rich-site-short-lived',
        'site',
        'notice',
        'Keep the site lean',
        'The plant can be short-lived on a rich site, and the clump thins with age.',
        NEMORALIS_SOURCES.usdaFactSheet.url,
      ),
    );
  }
  return Object.freeze(hints);
}
