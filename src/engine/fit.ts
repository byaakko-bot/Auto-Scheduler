// Fitting a schedule to a target completion date.
//
// The honest way to hit a date is to resource the work and take the measures
// the season needs, not to shorten activities until the arithmetic agrees.
// Nothing here is ever "impossible": a date the levers cannot reach comes back
// as a real schedule with the overrun stated and attributed, because a
// construction date that slips is a fact to be managed rather than an error to
// be refused (§42).

import { ScheduleEngine } from "./index";
import { ENCLOSURE_TEMP_C } from "./normative";
import type { GeneratedSchedule, ProjectInputs } from "./types";

/** Why a day on the critical path is there. */
export type FitReason =
  | "CURE"
  | "STATUTORY"
  | "OFF_SITE_LEAD"
  | "WEATHER"
  | "SEQUENCING"
  | "LABOUR";

/** The configuration a schedule was produced with. */
export interface FitLevers {
  /** Crews on each quantity-driven activity. */
  crews: number;
  /** Working the cold with heating and hoarding rather than waiting it out. */
  winterMeasures: boolean;
  /** Days of the week worked. */
  workingDaysPerWeek: number;
}

export interface FitAttempt {
  levers: FitLevers;
  /** Kept alongside `levers` because callers and tests read it directly. */
  crews: number;
  durationWorkingDays: number;
  /**
   * The date this attempt finishes.
   *
   * Working days are elapsed days on the attempt's OWN calendar, so they
   * cannot be compared between attempts that work different weeks. The date
   * can.
   */
  finishDate: Date;
  feasible: boolean;
}

export interface FitOptions {
  /** Most crews that may be assigned to any quantity-driven activity. */
  maxCrews?: number;
  /** Crews to start searching from. */
  minCrews?: number;
  /** Cap on the attempts carried back to the caller. */
  maxAttemptsReported?: number;
}

export interface FitResult {
  schedule: GeneratedSchedule;
  /** Crews the returned schedule was generated with. */
  crews: number;
  /** Everything the returned schedule was generated with. */
  levers: FitLevers;
  /** Whether the target completion date is met. */
  achieved: boolean;
  attempts: FitAttempt[];
  maxCrewsSearched: number;
  /**
   * Working days still short at the best configuration found. Zero when the
   * target is met.
   */
  residualGapDays: number;
  /** Same figure, named for what it is. */
  overrunWorkingDays: number;
  /** The overrun as a planner reads it off a calendar. */
  overrunCalendarDays: number;
  /**
   * What the critical path is made of, heaviest first. This is the answer to
   * "so what is the delay, then" - the days that cannot be bought back with
   * labour are the ones in CURE, STATUTORY and OFF_SITE_LEAD.
   */
  criticalPathComposition: { reason: FitReason; days: number }[];
  explanation: string;
}

/**
 * Why each critical activity takes the days it takes.
 *
 * Read off what the engine already recorded rather than re-derived, so the
 * attribution cannot drift from the durations it is describing.
 */
function reasonFor(task: {
  phase: string;
  durationBasis?: string;
}): FitReason {
  if (task.phase === "PERMITS" || task.phase === "DESIGN") return "STATUTORY";
  if (task.phase === "PROCUREMENT") return "OFF_SITE_LEAD";
  // The cycle floor is the engine's own name for "crews cannot compress this".
  if ((task.durationBasis ?? "").includes("Cycle-governed")) return "CURE";
  return "LABOUR";
}

function composeCriticalPath(
  schedule: GeneratedSchedule
): { reason: FitReason; days: number }[] {
  const totals = new Map<FitReason, number>();
  const add = (reason: FitReason, days: number) => {
    if (days > 0) totals.set(reason, (totals.get(reason) ?? 0) + days);
  };

  // Along ONE chain, not across every critical activity. Once a stack is
  // scheduled floor by floor almost everything is critical - 97 of 104
  // activities on a five-storey block - and those run in parallel, so adding
  // up their durations double-counts the floors: it reported 357 days of
  // labour on a 218-day programme.
  const byCode = new Map(schedule.tasks.map((t) => [t.code, t]));
  // Chosen by DAYS, not by activity count. A chain of many short activities is
  // not the one driving the date, and procurement chains here are few
  // activities carrying most of the time.
  const daysOf = (path: string[]) =>
    path.reduce((n, code) => {
      const t = byCode.get(code);
      return n + (t ? t.earlyFinishOffset - t.earlyStartOffset : 0);
    }, 0);
  const chain = schedule.criticalPaths.reduce<string[]>(
    (heaviest, path) => (daysOf(path) > daysOf(heaviest) ? path : heaviest),
    []
  );
  const onChain = chain.length
    ? chain
        .map((code) => byCode.get(code))
        .filter((t): t is NonNullable<typeof t> => t !== undefined)
    : // No chain reported (a milestone-only schedule): fall back to the
      // critical activities themselves rather than to nothing.
      schedule.tasks.filter((t) => t.isCritical);
  if (onChain.length === 0) return [];

  // Each activity is charged only the span it adds that the chain did not
  // already cover, in working days off the solver's own offsets.
  //
  // Summing durations instead double-counts every overlap, and these networks
  // are full of them: EN1 starts ten days after ST1 STARTS, not after it
  // finishes, so the two run together for most of their length. On a measured
  // single-location warehouse that came to 245 days of a 220-day programme -
  // an account of a programme that was longer than the programme.
  let covered = onChain[0].earlyStartOffset;
  for (const t of onChain) {
    // A wait before this activity: specified drying and trade-separation lags.
    if (t.earlyStartOffset > covered) {
      add("SEQUENCING", t.earlyStartOffset - covered);
      covered = t.earlyStartOffset;
    }
    const contribution = Math.max(0, t.earlyFinishOffset - covered);
    if (contribution > 0) {
      // The weather allowance is inside this span - the solver extended the
      // activity by it - so it is split out of the contribution rather than
      // added to it, which would count those days twice.
      const weather = Math.min(contribution, t.weatherDelayDays ?? 0);
      add("WEATHER", weather);
      add(reasonFor(t), contribution - weather);
      covered = t.earlyFinishOffset;
    }
  }

  return [...totals.entries()]
    .map(([reason, days]) => ({ reason, days }))
    .sort((a, b) => b.days - a.days);
}

/**
 * Generates the schedule that meets `targetEndDate` with the least disruption.
 *
 * Levers are pulled in escalating order: more crews first, then working the
 * winter with heating and hoarding, then a longer working week. The first
 * configuration that holds the date wins, so a date that needs nothing special
 * gets nothing special. Beyond some point the critical path is cure, consent
 * and lead time, which no amount of labour or heat compresses - and then the
 * result says so and hands back the overrun with its causes.
 */
export function generateWithinTarget(
  inputs: ProjectInputs,
  options: FitOptions = {}
): FitResult {
  const maxCrews = Math.max(options.maxCrews ?? 8, 1);
  const minCrews = Math.max(options.minCrews ?? 1, 1);
  const reportCap = options.maxAttemptsReported ?? 60;
  const baseWeek = inputs.workingDaysPerWeek;

  // Escalation order. Crews are the cheapest thing to add and the only one a
  // planner can reverse next week; winter measures cost money but nobody's
  // Saturday; a longer week costs both. A longer week is only offered where
  // there is one to be had.
  //
  // ASSUMPTION - to be validated, registered as LABOUR_CROWDING_NOT_MODELLED:
  // the engine divides quantity-driven work by crews with no congestion or
  // workface-density penalty whatever, so a high crew count is arithmetic
  // rather than a plan. maxCrews is therefore deliberately low, and the
  // recovery planner's own ceiling of 6 is the nearest precedent.
  //
  // Winter measures are only a lever where the planner has left the choice
  // open. inputs.winterMeasures is tri-state: undefined means nobody has said
  // and the search may take them; true means always; false means the planner
  // will not work the cold and the search must not quietly do it anyway - the
  // settings form offers exactly that option, and overriding it would make the
  // schedule a plan for a site nobody agreed to run.
  const coldChoices =
    inputs.winterMeasures === undefined
      ? [false, true]
      : [inputs.winterMeasures];

  const stages: { winterMeasures: boolean; workingDaysPerWeek: number }[] = [];
  for (const workingDaysPerWeek of baseWeek < 7 ? [baseWeek, 7] : [baseWeek]) {
    for (const winterMeasures of coldChoices) {
      stages.push({ winterMeasures, workingDaysPerWeek });
    }
  }

  const attempts: FitAttempt[] = [];
  let best: { schedule: GeneratedSchedule; levers: FitLevers } | null = null;
  let crewsSearched = minCrews;

  const finish = (s: GeneratedSchedule) => s.projectEndDate.getTime();

  for (const stage of stages) {
    for (let crews = minCrews; crews <= maxCrews; crews++) {
      const levers: FitLevers = { crews, ...stage };
      const schedule = new ScheduleEngine({
        ...inputs,
        crews,
        winterMeasures: stage.winterMeasures,
        workingDaysPerWeek: stage.workingDaysPerWeek,
      }).generate();
      crewsSearched = Math.max(crewsSearched, crews);

      attempts.push({
        levers,
        crews,
        durationWorkingDays: schedule.projectDurationWorkingDays,
        finishDate: schedule.projectEndDate,
        feasible: schedule.feasibility.isFeasible,
      });

      // Ranked on the DATE. Working days are elapsed days on the attempt's own
      // calendar: a five-day week can report fewer of them than a seven-day
      // week while finishing months later, so ranking on the count returned
      // the worse programme as soon as the search spanned calendars.
      if (!best || finish(schedule) < finish(best.schedule)) {
        best = { schedule, levers };
      }

      if (schedule.feasibility.isFeasible) {
        return {
          schedule,
          crews,
          levers,
          achieved: true,
          attempts: attempts.slice(0, reportCap),
          maxCrewsSearched: crewsSearched,
          residualGapDays: 0,
          overrunWorkingDays: 0,
          overrunCalendarDays: 0,
          criticalPathComposition: composeCriticalPath(schedule),
          explanation: describeHeld(levers, baseWeek, schedule),
        };
      }
    }
    // No early exit inside a stage. Duration is a ceil-ed step function of
    // crews, so one-crew plateaus are everywhere and mean nothing; the old
    // break fired on the first of them and reported a gap it had not tried to
    // close. Every attempt is one CPM solve of a few tens of milliseconds.
  }

  const chosen = best!;
  const gap = chosen.schedule.feasibility.gapWorkingDays;
  const target = inputs.targetEndDate;
  const overrunCalendarDays = target
    ? Math.max(
        0,
        Math.round(
          (chosen.schedule.projectEndDate.getTime() - target.getTime()) /
            86_400_000
        )
      )
    : 0;

  return {
    schedule: chosen.schedule,
    crews: chosen.levers.crews,
    levers: chosen.levers,
    achieved: false,
    attempts: attempts.slice(0, reportCap),
    maxCrewsSearched: crewsSearched,
    residualGapDays: gap,
    overrunWorkingDays: gap,
    overrunCalendarDays,
    criticalPathComposition: composeCriticalPath(chosen.schedule),
    explanation: describeMissed(chosen, gap, overrunCalendarDays, maxCrews),
  };
}

function describeHeld(
  levers: FitLevers,
  baseWeek: number,
  schedule: GeneratedSchedule
): string {
  const needed: string[] = [];
  if (levers.crews > 1) needed.push(`${levers.crews} crews per trade`);
  if (levers.winterMeasures)
    needed.push(
      `winter working under heating and hoarding, with concrete held at ` +
        `${ENCLOSURE_TEMP_C} °C`
    );
  if (levers.workingDaysPerWeek > baseWeek)
    needed.push(`a ${levers.workingDaysPerWeek}-day working week`);

  return needed.length === 0
    ? `Target met on the project's own settings: ` +
        `${schedule.projectDurationWorkingDays} working days, finishing ` +
        `${schedule.projectEndDate.toISOString().slice(0, 10)}.`
    : `Target met, and holding it needs ${needed.join(", and ")}. ` +
        `${schedule.projectDurationWorkingDays} working days, finishing ` +
        `${schedule.projectEndDate.toISOString().slice(0, 10)}.`;
}

function describeMissed(
  chosen: { schedule: GeneratedSchedule; levers: FitLevers },
  gap: number,
  overrunCalendarDays: number,
  maxCrews: number
): string {
  const composition = composeCriticalPath(chosen.schedule);
  const immovable = composition.filter(
    (c) =>
      c.reason === "CURE" ||
      c.reason === "STATUTORY" ||
      c.reason === "OFF_SITE_LEAD"
  );
  const immovableDays = immovable.reduce((n, c) => n + c.days, 0);

  const parts = [
    `The date cannot be held. The shortest programme the levers reach is ` +
      `${chosen.schedule.projectDurationWorkingDays} working days with ` +
      `${chosen.levers.crews} crew(s)` +
      `${chosen.levers.winterMeasures ? ", working the winter under heating and hoarding" : ""}` +
      `${chosen.levers.workingDaysPerWeek > 5 ? `, on a ${chosen.levers.workingDaysPerWeek}-day week` : ""}` +
      `, finishing ${chosen.schedule.projectEndDate.toISOString().slice(0, 10)} - ` +
      `${gap} working day(s) and ${overrunCalendarDays} calendar day(s) over.`,
  ];

  if (immovableDays > 0) {
    parts.push(
      `Of the critical path, ${immovableDays} day(s) are curing, statutory ` +
        `consent and off-site lead time, which neither crews nor heat ` +
        `compress: ` +
        immovable.map((c) => `${c.days} ${c.reason.toLowerCase().replace(/_/g, " ")}`).join(", ") +
        `.`
    );
  }
  parts.push(
    `Searched up to ${maxCrews} crews, with and without winter measures.`
  );
  return parts.join(" ");
}
