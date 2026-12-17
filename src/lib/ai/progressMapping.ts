/**
 * From what the model read to what gets written.
 *
 * This is the line the AI does not cross. The model returns observations
 * about activities; everything here is ordinary, testable code that decides
 * what those observations mean, and the engine decides what they do to the
 * programme. Two rules in particular are enforced here rather than asked for
 * in the prompt, because they are too important to leave to a model
 * following an instruction:
 *
 *  - an activity code the project does not have is discarded, never guessed
 *    at. A code the model invented would otherwise be written to whatever
 *    task happened to answer to it.
 *  - a percentage outside 0-100, or a date that is not a real calendar date,
 *    is rejected outright rather than clamped or coerced. Clamping turns a
 *    misreading into a plausible-looking number, which is worse than nothing.
 */

import { CAUSE_LABELS, type ReportableActivity, type ReportedUpdate } from "./progressSchema";

export interface UpdatePatch {
  /** The body to PATCH onto the task. */
  body: Record<string, unknown>;
  /** What this will change, in words, for the confirmation line. */
  changes: string[];
}

const STATUS_LABELS: Record<string, string> = {
  NOT_STARTED: "Not started",
  IN_PROGRESS: "In progress",
  COMPLETED: "Completed",
  DELAYED: "Delayed",
  ON_HOLD: "On hold",
  CANCELLED: "Cancelled",
};

/** A real yyyy-mm-dd, not merely a string shaped like one. */
function isCalendarDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/**
 * Keeps only updates naming an activity this project has, and only the first
 * reading of each - two updates for one activity would otherwise be applied
 * one after the other, leaving whichever happened to go last.
 */
export function keepKnownActivities(
  updates: ReportedUpdate[],
  knownCodes: Set<string>
): { kept: ReportedUpdate[]; discarded: string[] } {
  const kept: ReportedUpdate[] = [];
  const discarded: string[] = [];
  const seen = new Set<string>();

  for (const u of updates) {
    if (!knownCodes.has(u.code)) {
      discarded.push(
        `"${u.code}"${u.activityName ? ` (${u.activityName})` : ""} is not an activity on this project.`
      );
      continue;
    }
    if (seen.has(u.code)) {
      discarded.push(
        `A second reading of ${u.code} was ignored; the first one was kept.`
      );
      continue;
    }
    seen.add(u.code);
    kept.push(u);
  }

  return { kept, discarded };
}

/**
 * The patch one observation implies, or null when it implies nothing - either
 * because the report said nothing actionable about the activity, or because
 * what it said did not survive checking.
 */
export function patchForUpdate(
  update: ReportedUpdate,
  activity: ReportableActivity
): UpdatePatch | null {
  const body: Record<string, unknown> = {};
  const changes: string[] = [];

  if (update.progressPct !== null) {
    if (update.progressPct < 0 || update.progressPct > 100) return null;
    body.progressPct = update.progressPct;
    changes.push(`${update.progressPct}% complete`);
  }

  if (update.status !== "") {
    body.status = update.status;
    changes.push(STATUS_LABELS[update.status] ?? update.status);
  }

  // Remaining duration as reported wins. Otherwise days lost are added to
  // what was already left to do, falling back to the planned duration when
  // nothing has been reported against this activity yet.
  if (update.remainingDurationDays !== null) {
    if (update.remainingDurationDays < 0) return null;
    body.remainingDurationDays = update.remainingDurationDays;
    changes.push(`${update.remainingDurationDays} days remaining`);
  } else if (update.delayDays !== null) {
    if (update.delayDays < 0) return null;
    const left = activity.remainingDurationDays ?? activity.durationDays;
    const remaining = left + update.delayDays;
    body.remainingDurationDays = remaining;
    changes.push(
      `${update.delayDays} day${update.delayDays === 1 ? "" : "s"} lost, ${remaining} remaining`
    );
  }

  for (const [key, value, label] of [
    ["actualStartDate", update.actualStartDate, "started"],
    ["actualEndDate", update.actualEndDate, "finished"],
  ] as const) {
    if (value === "") continue;
    if (!isCalendarDate(value)) return null;
    body[key] = value;
    changes.push(`${label} ${value}`);
  }

  if (changes.length === 0) return null;

  // The cause and the words it was read from have no column of their own, so
  // they go into the audit entry - which is where "why are we late" has to
  // look later, and the only place the original wording survives at all.
  const cause = update.cause === "" ? null : CAUSE_LABELS[update.cause];
  body.reason = [
    "Progress reported",
    cause ? `· ${cause}` : "",
    update.source ? `· "${update.source}"` : "",
  ]
    .filter(Boolean)
    .join(" ");

  return { body, changes };
}
