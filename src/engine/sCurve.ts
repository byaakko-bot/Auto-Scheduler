// Progress curves (§27).
//
// Curves are weighted by activity duration, so a 60-day structural activity
// contributes thirty times what a 2-day inspection does. Weighting every
// activity equally produces a curve that looks plausible and means nothing.
//
// Three series, with different meanings:
//   planned  — the baseline, defined for the whole project
//   actual   — reported progress, defined only up to the data date
//   forecast — the re-solved schedule, defined from the data date onwards

import { workingDayDate, type WorkingCalendar } from "./calendarEngine";
import { ZADEL_CURVE_RESIDENTIAL, ZADEL_CURVE_SCHOOL } from "./normative";
import type { ScheduleNode } from "./types";

export interface CurvePoint {
  date: Date;
  workingDayOffset: number;
  plannedPct: number;
  actualPct: number | null;
  forecastPct: number | null;
  /**
   * The published задел curve at this point, where one applies.
   *
   * An overlay, not a replacement. The engine's planned curve is weighted by
   * activity duration, which is defensible but is nobody's published figure;
   * this is a normative progress curve for exactly the kind of building the
   * engine schedules (СП РК 1.03-102-2014* Табл. Б.5.1.1, K series). Showing
   * them together lets a planner see whether the engine front-loads or
   * back-loads against the norm - which is a real question about the
   * programme, and one no amount of internal consistency can answer.
   *
   * Null where no curve is published for the building type.
   */
  normativePct: number | null;
}

export interface SCurveInput {
  /** Building type, to pick a published progress curve. Omit for none. */
  buildingType?: string;
  /** Baseline-solved network. */
  planned: ScheduleNode[];
  /** Re-solved network including progress. Omit for a plan-only curve. */
  forecast?: ScheduleNode[];
  /** Reported percent complete per activity code, 0–100. */
  actualProgress?: Map<string, number>;
  projectStart: Date;
  calendar: WorkingCalendar;
  dataDateOffset?: number;
  /** Number of points across the project. */
  intervals?: number;
}

/** Cumulative weighted completion of a network at a given offset. */
function cumulativeAt(nodes: ScheduleNode[], offset: number): number {
  let earned = 0;
  let total = 0;
  for (const n of nodes) {
    const weight = Math.max(n.durationDays, 0);
    total += weight;
    if (weight === 0) continue;
    if (offset >= n.ef) earned += weight;
    else if (offset > n.es) earned += ((offset - n.es) / n.durationDays) * weight;
  }
  return total > 0 ? (earned / total) * 100 : 0;
}

/** Cumulative weighted completion from reported progress. */
function reportedCumulative(
  nodes: ScheduleNode[],
  progress: Map<string, number>,
  offset: number
): number {
  let earned = 0;
  let total = 0;
  for (const n of nodes) {
    const weight = Math.max(n.durationDays, 0);
    total += weight;
    if (weight === 0) continue;

    const pct = progress.get(n.taskId);
    if (pct === undefined) {
      // Not reported: credit it only if the plan says it finished before the
      // point being plotted, so unreported work is never credited early.
      if (offset >= n.ef) earned += weight;
      continue;
    }
    // Reported progress is a status at the data date, so it applies from the
    // activity's start onwards rather than being interpolated.
    if (offset >= n.es) earned += (Math.min(Math.max(pct, 0), 100) / 100) * weight;
  }
  return total > 0 ? (earned / total) * 100 : 0;
}

/**
 * The published curve at a fraction through the programme.
 *
 * The norm gives cumulative percent of estimate cost per month over its own
 * normative duration. The engine's programme is a different length, so this
 * reads the curve at the same FRACTION of the way through rather than the
 * same month - comparing month 6 of a 20-month programme with month 6 of a
 * 13-month one would say nothing. Linear interpolation between published
 * points; the norm publishes no shape between them.
 */
export function normativeCurveAt(
  fraction: number,
  buildingType: string | undefined
): number | null {
  const curve: (number | null)[] | null =
    buildingType === "EDUCATION"
      ? ZADEL_CURVE_SCHOOL
      : buildingType === "RESIDENTIAL_APARTMENT" ||
          buildingType === "RESIDENTIAL_HOUSE"
        ? ZADEL_CURVE_RESIDENTIAL
        : null;
  if (!curve) return null;

  // Each published figure is the cumulative percentage at the END of its
  // month, so month 1 sits at fraction 1/n, not 0. Reading index 0 at
  // fraction 0 started the overlay at 11% on day one - the curve was a whole
  // period early for its entire length.
  const n = curve.length;
  const clamped = Math.min(Math.max(fraction, 0), 1);
  const position = clamped * n - 1;
  if (position <= 0) {
    // Before the first published point, interpolate up from zero.
    const first = curve[0];
    return first === null ? null : first * Math.max(clamped * n, 0);
  }
  const low = Math.floor(position);
  const high = Math.min(low + 1, n - 1);
  const lowValue = curve[low];
  const highValue = curve[high];
  // A null marks a month that was never read from the table. The curve stops
  // there rather than inventing a value across the gap.
  if (lowValue === null) return null;
  if (highValue === null) return lowValue;
  return lowValue + (highValue - lowValue) * (position - low);
}

export function buildSCurve(input: SCurveInput): CurvePoint[] {
  const intervals = Math.max(input.intervals ?? 24, 2);
  const plannedEnd = input.planned.reduce((m, n) => Math.max(m, n.ef), 0);
  const forecastEnd = input.forecast
    ? input.forecast.reduce((m, n) => Math.max(m, n.ef), 0)
    : plannedEnd;
  const horizon = Math.max(plannedEnd, forecastEnd);
  if (horizon <= 0) return [];

  const step = horizon / intervals;
  const points: CurvePoint[] = [];

  for (let i = 0; i <= intervals; i++) {
    const offset = Math.round(i * step);

    const plannedPct = cumulativeAt(input.planned, offset);

    let actualPct: number | null = null;
    if (
      input.actualProgress &&
      input.dataDateOffset !== undefined &&
      offset <= input.dataDateOffset
    ) {
      actualPct = reportedCumulative(input.planned, input.actualProgress, offset);
    }

    let forecastPct: number | null = null;
    if (input.forecast) {
      // The forecast series is only meaningful from the data date onwards;
      // before that, actuals are the record.
      if (input.dataDateOffset === undefined || offset >= input.dataDateOffset) {
        forecastPct = cumulativeAt(input.forecast, offset);
      }
    }

    points.push({
      date: workingDayDate(input.projectStart, offset, input.calendar),
      workingDayOffset: offset,
      plannedPct,
      actualPct,
      forecastPct,
      normativePct: normativeCurveAt(
        horizon > 0 ? offset / horizon : 0,
        input.buildingType
      ),
    });
  }

  return points;
}

export interface ProgressVariance {
  dataDate: Date;
  plannedPct: number;
  actualPct: number;
  variancePct: number;
  /** Working days the project is ahead (negative) or behind (positive). */
  scheduleVarianceDays: number;
}

/**
 * Schedule variance at the data date. The day figure is derived by asking how
 * far back along the planned curve the actual percentage was due — the usual
 * "how many days behind are we" question.
 */
export function progressVarianceAt(
  planned: ScheduleNode[],
  actualPct: number,
  dataDateOffset: number,
  projectStart: Date,
  calendar: WorkingCalendar
): ProgressVariance {
  const plannedPct = cumulativeAt(planned, dataDateOffset);
  const horizon = planned.reduce((m, n) => Math.max(m, n.ef), 0);

  // Walk the planned curve to find where the achieved percentage was due.
  let equivalentOffset = dataDateOffset;
  for (let o = 0; o <= horizon; o++) {
    if (cumulativeAt(planned, o) >= actualPct) {
      equivalentOffset = o;
      break;
    }
  }

  return {
    dataDate: workingDayDate(projectStart, dataDateOffset, calendar),
    plannedPct,
    actualPct,
    variancePct: actualPct - plannedPct,
    scheduleVarianceDays: dataDateOffset - equivalentOffset,
  };
}
