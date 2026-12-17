import {
  offsetOfDate,
  workingDayDate,
  type WorkingCalendar,
} from "./calendarEngine";
import type {
  ConstraintType,
  DependencyType,
  ScheduleConstraint,
  ScheduleNode,
} from "./types";

/**
 * Rebuilding a solvable network from stored task rows.
 *
 * Kept apart from lib/schedule.ts, which owns the database access, so the
 * reconstruction itself is pure and can be tested without Prisma.
 *
 * Two things the stored columns do not say outright have to be put back, or
 * every re-solve quietly returns a different schedule from the one the
 * generator produced:
 *
 *  1. A constraint date is stored as a date. The solver works in working-day
 *     offsets, so it has to be resolved against the project calendar. This
 *     used to be hardcoded to 0, which pinned every constrained activity to
 *     the project start - and for FNLT drove the whole network's late finish
 *     to zero.
 *
 *  2. The weather allowance is deliberately NOT part of durationDays: the
 *     work content is unchanged, it is simply spread across days the trade
 *     cannot work (see ScheduleEngine.generate). The generator solves with
 *     duration + allowance and defers cold-blocked trades with an SNET. Only
 *     the allowance is stored, so the deferral has to be recovered from the
 *     start the plan gave the activity.
 */

/** The phrase ScheduleEngine writes into durationBasis when it defers a trade. */
export const DEFERRED_BASIS_MARKER = "waits for a month";

export interface NetworkTaskRow {
  code: string;
  durationDays: number;
  weatherDelayDays: number | null;
  constraintType: string | null;
  constraintDate: Date | null;
  durationBasis: string | null;
  earlyStartOffset: number | null;
}

export type PredecessorMap = Map<
  string,
  { taskId: string; type: DependencyType; lag: number }[]
>;

/**
 * SNET floors merge by taking the later of the two; any other constraint the
 * planner set explicitly wins, because they chose it and the weather did not.
 * Mirrors mergedConstraint in ScheduleEngine, inlined to keep this module free
 * of a dependency on the generator.
 */
function withDeferral(
  existing: ScheduleConstraint | undefined,
  deferTo: number | undefined
): ScheduleConstraint | undefined {
  if (deferTo === undefined || deferTo <= 0) return existing;
  if (!existing) return { type: "SNET", offset: deferTo };
  if (existing.type === "SNET") {
    return { type: "SNET", offset: Math.max(existing.offset, deferTo) };
  }
  return existing;
}

export function toScheduleNodes(
  tasks: NetworkTaskRow[],
  predecessorsOf: PredecessorMap,
  projectStart: Date,
  calendar: WorkingCalendar
): ScheduleNode[] {
  return tasks.map((t) => {
    const stored: ScheduleConstraint | undefined =
      t.constraintType && t.constraintDate
        ? {
            type: t.constraintType as ConstraintType,
            offset: offsetOfDate(projectStart, t.constraintDate, calendar),
          }
        : undefined;

    // A deferred activity carries its deferral in the start the plan gave it,
    // not in a constraint column. SNET is a floor, so a delay upstream can
    // still push it later - it simply cannot slide back into the cold.
    const deferred =
      (t.durationBasis ?? "").includes(DEFERRED_BASIS_MARKER) &&
      t.earlyStartOffset != null &&
      t.earlyStartOffset > 0
        ? t.earlyStartOffset
        : undefined;

    return {
      taskId: t.code,
      durationDays: t.durationDays + (t.weatherDelayDays ?? 0),
      predecessors: predecessorsOf.get(t.code) ?? [],
      constraint: withDeferral(stored, deferred),
      es: 0,
      ef: 0,
      ls: 0,
      lf: 0,
      float: 0,
      freeFloat: 0,
      isCritical: false,
      band: "NORMAL",
    };
  });
}

/**
 * Converts solved CPM offsets back into stored dates and float.
 *
 * The weather allowance is taken back out of the duration before it is
 * written. It was added for the solve only: durationDays records the work
 * content, and the generator keeps the two apart deliberately, because the
 * recovery route divides quantity by duration to size a crew. Writing the
 * inflated figure back would have grown the stored duration on every
 * re-solve and shrunk the crew it implies each time.
 */
export function persistablePatch(
  node: ScheduleNode,
  projectStart: Date,
  calendar: WorkingCalendar,
  isMilestone: boolean,
  weatherDelayDays = 0
) {
  const plannedStartDate = workingDayDate(projectStart, node.es, calendar);
  const endOffset = isMilestone ? node.es : Math.max(node.ef - 1, node.es);
  return {
    plannedStartDate,
    plannedEndDate: workingDayDate(projectStart, endOffset, calendar),
    durationDays: Math.max(node.durationDays - weatherDelayDays, 0),
    floatDays: node.float,
    freeFloatDays: node.freeFloat,
    isCritical: node.isCritical,
    criticalityBand: node.band as never,
    earlyStartOffset: node.es,
    earlyFinishOffset: node.ef,
    lateStartOffset: node.ls,
    lateFinishOffset: node.lf,
  };
}
