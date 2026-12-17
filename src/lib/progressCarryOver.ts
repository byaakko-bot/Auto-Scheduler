/**
 * Keeping what the site reported when a schedule is regenerated.
 *
 * generate-schedule is a delete-and-recreate: every Task row for the project
 * is removed and written again from the engine's output. That is the right
 * shape for the plan - regenerating is how a planner adopts a new one - but
 * the progress columns on those rows are not plan, they are record. Actual
 * start and finish dates, percent complete, remaining duration and installed
 * quantity are observations of what happened on site, and no amount of
 * replanning makes them untrue.
 *
 * Activities are matched by code, which is the engine's stable identity for
 * an activity across generations. An activity the new plan no longer contains
 * simply loses its record along with itself; a code that is new to this
 * generation starts clean.
 */

export interface StoredActuals {
  code: string;
  progressPct: number;
  status: string;
  actualStartDate: Date | null;
  actualEndDate: Date | null;
  remainingDurationDays: number | null;
  actualQuantity: number | null;
}

export type CarriedActuals = Omit<StoredActuals, "code">;

/**
 * Whether anything has actually been reported against an activity.
 *
 * A row nobody has touched carries its own defaults, so copying them forward
 * would rewrite every untouched activity on every regeneration and bury the
 * ones that were genuinely reported on.
 */
export function hasRecordedProgress(row: StoredActuals): boolean {
  return (
    row.progressPct > 0 ||
    row.status !== "NOT_STARTED" ||
    row.actualStartDate !== null ||
    row.actualEndDate !== null ||
    row.remainingDurationDays !== null ||
    row.actualQuantity !== null
  );
}

/** Activity code -> the progress record to carry onto the new row. */
export function actualsByCode(
  rows: StoredActuals[]
): Map<string, CarriedActuals> {
  const out = new Map<string, CarriedActuals>();
  for (const row of rows) {
    if (!hasRecordedProgress(row)) continue;
    out.set(row.code, {
      progressPct: row.progressPct,
      status: row.status,
      actualStartDate: row.actualStartDate,
      actualEndDate: row.actualEndDate,
      remainingDurationDays: row.remainingDurationDays,
      actualQuantity: row.actualQuantity,
    });
  }
  return out;
}
