// Every number this engine assumes rather than derives, in one place.
//
// The rule is that no duration may appear in a schedule without a traceable
// origin. Quantities come from the takeoff, rates come from the productivity
// library, and durations follow from the two. What is left over — default
// consent periods, conversions between calendar and working time — lives here,
// labelled, so a planner can see exactly which figures still need a human to
// confirm them.
//
// Nothing here is a measured value. Every entry is marked
// "ASSUMPTION – to be validated" and is listed back to the user.

export const ASSUMPTION_STATUS = "ASSUMPTION – to be validated" as const;

export interface EngineAssumption {
  code: string;
  value: string;
  what: string;
  why: string;
  status: typeof ASSUMPTION_STATUS;
}

// ─── Values ────────────────────────────────────────────────────────

/**
 * Consent period used when a project does not state one.
 *
 * Previously an unset `permitWeeks` meant a bare 42 working days, which is a
 * different thing in every working week. Expressing the default in calendar
 * weeks means it converts the same way an explicit value does.
 */
export const DEFAULT_PERMIT_WEEKS = 6;

/**
 * Periods the client has confirmed run on calendar time: statutory review and
 * supplier lead times. A factory does not add a week to its lead time because
 * the site has started working Saturdays.
 *
 * Keyed by duration formula so the calculator cannot convert one and miss
 * another.
 */
export const CALENDAR_DAY_PERIODS: Record<string, number> = {
  BUILDING_PERMIT: 21,
  PROCUREMENT_STRUCTURE: 28,
  PROCUREMENT_MEP: 45,
  PROCUREMENT_WINDOWS: 56,
};

/** Plain-language label for each, used in the duration explanation. */
export const CALENDAR_PERIOD_LABELS: Record<string, string> = {
  BUILDING_PERMIT: "statutory review",
  PROCUREMENT_STRUCTURE: "supplier lead time for the frame",
  PROCUREMENT_MEP: "supplier lead time for MEP plant",
  PROCUREMENT_WINDOWS: "supplier lead time for windows and facade",
};

/** Excavation depth per basement level, floor to floor. */
export const BASEMENT_DEPTH_M = 3.5;

/**
 * Whole-crew output for reinforced-concrete retaining wall, measured on the
 * wall face: formwork, reinforcement, pour and strike as one cycle.
 *
 * The library had no RC walling rate at all, which is why basement walls were
 * a flat 21 days times a method factor and took the same time at two levels as
 * at one.
 */
export const BASEMENT_WALL_M2_PER_DAY = 30;

/**
 * Irreducible time per basement level, in working days.
 *
 * A retaining wall is cast in lifts, and each lift has to cure before the
 * formwork is struck and the next is set. Labour does not compress curing, so
 * no crew count takes a level below this — the same reasoning as the
 * superstructure cycle, applied downwards.
 *
 * Deliberately NOT taken from the superstructure method: a basement is
 * reinforced concrete whether the frame above it is timber, steel or modular.
 */
export const BASEMENT_WALL_CYCLE_DAYS_PER_LEVEL = 10;

// ─── Calendar / working-time conversions ───────────────────────────

/**
 * Working days available per calendar week.
 *
 * An explicit seven-slot `workingWeek` mask wins over the days-per-week count,
 * because a project may work Monday to Thursday and still report 4.
 */
export function workingDaysInWeek(inputs: {
  workingDaysPerWeek: number;
  workingWeek?: boolean[];
}): number {
  const mask = inputs.workingWeek;
  if (mask && mask.length === 7) {
    const open = mask.filter(Boolean).length;
    if (open > 0) return open;
  }
  return Math.min(Math.max(inputs.workingDaysPerWeek, 1), 7);
}

/**
 * Converts a period that elapses in calendar time into the working-day
 * duration the CPM solver needs.
 *
 * An authority reviewing an application, a factory running a production slot
 * and concrete curing all consume calendar time: they do not pause because the
 * site does. The solver works in working days, so the elapsed period has to be
 * expressed as the number of site days it covers — six calendar weeks is 30
 * working days on a five-day week and 42 on a seven-day week, and both describe
 * the same six weeks on the wall.
 *
 * This deliberately ignores public holidays: including them would make the
 * duration depend on when the activity happens to land, which is not known
 * until the network is solved.
 */
export function calendarWeeksToWorkingDays(
  weeks: number,
  workingDaysPerWeek: number
): number {
  return Math.max(1, Math.round(weeks * workingDaysPerWeek));
}

/** As above, for a period quoted in calendar days. */
export function calendarDaysToWorkingDays(
  days: number,
  workingDaysPerWeek: number
): number {
  return Math.max(1, Math.ceil((days * workingDaysPerWeek) / 7));
}

// ─── Registry, surfaced to the user ────────────────────────────────

export const ENGINE_ASSUMPTIONS: EngineAssumption[] = [
  {
    code: "DEFAULT_PERMIT_WEEKS",
    value: `${DEFAULT_PERMIT_WEEKS} calendar weeks`,
    what: "Planning consent period when the project does not state one.",
    why: "Placeholder for a jurisdiction-specific statutory period. Astana, Dubai and Berlin differ by months.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "PERMIT_HOLIDAYS_IGNORED",
    value: "public holidays excluded",
    what: "Calendar-to-working-day conversion counts only the working week, not public holidays.",
    why: "Including them would make a duration depend on the dates the solver has not yet chosen. Overstates site days available during a holiday-heavy period.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "NO_BASEMENT_SLAB_DPM",
    value: "sheet DPM at 800 m²/day",
    what: "With no basement, the waterproofing activity is a sheet damp-proof membrane over the footprint rather than applied tanking to retaining walls.",
    why: "Rate is taken from the existing SLAB_MEMBRANE library entry, itself unvalidated. The 1.05 lap-and-upstand allowance on footprint area is also an assumption.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "DPM_PRECEDES_SLAB",
    value: "E1 -> F3 -> F1",
    what: "With no basement the membrane is laid after excavation and before the slab pour.",
    why: "Correct sequence on site, but the blinding layer the DPM is laid on is not modelled as its own activity — its time is absorbed into excavation.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "CALENDAR_DAY_PERIODS",
    value: "building permit 21, frame 28, MEP 45, windows 56 calendar days",
    what: "Statutory review and supplier lead times, converted to working days through the project's working week.",
    why: "Confirmed as calendar periods by the client, but the figures themselves are the engine's originals and were never sourced. Lead times in particular are market- and order-book-dependent: they belong on a procurement register per supplier, not in a constant.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "BASEMENT_DEPTH_M",
    value: `${BASEMENT_DEPTH_M} m per level`,
    what: "Floor-to-floor depth of a basement level. Drives excavation volume, tanking area and now basement wall area.",
    why: "A single figure for every building type. A car park level and a plant room are not the same height.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "BASEMENT_WALL_M2_PER_DAY",
    value: `${BASEMENT_WALL_M2_PER_DAY} m²/day per crew`,
    what: "Reinforced-concrete retaining wall output, measured on the wall face, covering formwork, reinforcement, pour and strike.",
    why: "Invented for this fix — the library had no RC walling rate. Needs a planner's figure, and it should probably vary with wall thickness and whether the formwork is proprietary panel or traditional.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "BASEMENT_WALL_CYCLE_DAYS_PER_LEVEL",
    value: `${BASEMENT_WALL_CYCLE_DAYS_PER_LEVEL} working days per level`,
    what: "Irreducible lift cycle per basement level: no crew count goes below it.",
    why: "Taken by analogy from the reinforced-concrete superstructure cycle. Assumes one lift sequence per level, which is optimistic for a deep level cast in two or three lifts.",
    status: ASSUMPTION_STATUS,
  },
];
