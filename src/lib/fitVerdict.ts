/**
 * The judgements the fit panel makes, as plain functions.
 *
 * Extracted from the component so they can be tested: both of them were wrong
 * in ways no type-check could catch, and both are about truth rather than
 * presentation.
 */

export type VerdictLevers = {
  crews: number;
  winterMeasures: boolean;
  workingDaysPerWeek: number;
};

export type VerdictBaseline = { crews: number; workingDaysPerWeek: number };

/**
 * Is the stored verdict still about the project's current completion date?
 *
 * The verdict carries the target it was computed against. Nothing compared the
 * two, so a green "this programme holds your completion date" survived the
 * date being pulled three months earlier and kept asserting it until someone
 * happened to regenerate.
 */
export function isVerdictStale(
  verdictTarget: string | null | undefined,
  currentTarget: Date | null | undefined
): boolean {
  const a = verdictTarget ? verdictTarget.slice(0, 10) : null;
  const b = currentTarget ? currentTarget.toISOString().slice(0, 10) : null;
  return a !== b;
}

/**
 * What the search ADDED to what the planner had already set.
 *
 * Absolute thresholds - crews > 1, week >= 6 - reported the planner's own
 * resourcing as a measure the date needed: a six-day week they already worked
 * was listed under "Holding it takes", and so was the crew count the search
 * started from and therefore never tested against anything lower.
 */
export function escalationsOf(
  levers: VerdictLevers,
  baseline?: VerdictBaseline
): string[] {
  const out: string[] = [];
  const baseCrews = baseline?.crews ?? 1;
  if (levers.crews > baseCrews) out.push(`${levers.crews} crews per trade`);
  if (levers.winterMeasures)
    out.push("winter working under heating and hoarding");
  const baseWeek = baseline?.workingDaysPerWeek ?? 5;
  if (levers.workingDaysPerWeek > baseWeek)
    out.push(`a ${levers.workingDaysPerWeek}-day working week`);
  return out;
}
