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
    code: "DPM_FOLLOWS_FOUNDATIONS",
    value: "F3 after F1 (finish-to-start)",
    what: "With no basement the membrane is sequenced after the foundations.",
    why: "Specified in the Phase 1 brief to avoid an orphaned activity. Physically a DPM is laid on blinding BEFORE the slab is poured, so this ordering is wrong on site and should be reviewed.",
    status: ASSUMPTION_STATUS,
  },
];
