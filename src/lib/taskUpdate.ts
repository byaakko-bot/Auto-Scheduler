import type { z } from "zod";
import type { updateTaskSchema } from "./validation";

export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;

/**
 * Turns a validated progress update into the columns to write.
 *
 * The distinction that matters is between a field that was not sent and one
 * sent as null. Not sent means leave it alone; null means take it back out.
 * Testing truthiness collapsed the two, so an actual date entered by mistake
 * could never be cleared - the validator accepted the null and the route
 * then ignored it.
 */
export function taskUpdateData(
  input: UpdateTaskInput
): Record<string, unknown> {
  const data: Record<string, unknown> = {};

  if (input.progressPct !== undefined) {
    data.progressPct = input.progressPct;
    if (input.progressPct >= 100) data.status = "COMPLETED";
    else if (input.progressPct > 0) data.status = "IN_PROGRESS";
  }
  // Set last, so a status the planner chose outright wins over the one
  // implied by the percentage.
  if (input.status !== undefined) {
    data.status = input.status;
    // The reverse of the rule above, and for the same reason. A site report
    // that says only "that's finished" gives a status and no percentage;
    // storing COMPLETED against 0% leaves the activity reading as untouched
    // everywhere the percentage is shown.
    if (input.status === "COMPLETED" && input.progressPct === undefined) {
      data.progressPct = 100;
    }
  }

  // Planned dates are plan, not record: they are only ever set, never cleared.
  if (input.plannedStartDate) {
    data.plannedStartDate = new Date(input.plannedStartDate);
  }
  if (input.plannedEndDate) {
    data.plannedEndDate = new Date(input.plannedEndDate);
  }

  if (input.actualStartDate !== undefined) {
    data.actualStartDate = input.actualStartDate
      ? new Date(input.actualStartDate)
      : null;
  }
  if (input.actualEndDate !== undefined) {
    data.actualEndDate = input.actualEndDate
      ? new Date(input.actualEndDate)
      : null;
  }
  if (input.remainingDurationDays !== undefined) {
    data.remainingDurationDays = input.remainingDurationDays;
  }
  if (input.actualQuantity !== undefined) {
    data.actualQuantity = input.actualQuantity;
  }

  // `reason` is deliberately absent: there is no column for it, and Prisma
  // would reject the write. It belongs to the audit entry, which the route
  // writes separately.

  return data;
}
