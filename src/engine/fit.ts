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
  | "FIXED_PERIOD"
  | "WEATHER"
  | "SEQUENCING"
  | "LABOUR";

/**
 * The reasons no amount of labour or heat shortens.
 *
 * FIXED_PERIOD belongs here: the engine writes "not quantity based" into those
 * activities' own durationBasis, which is precisely a statement that no crew
 * count touches them. Charging them to LABOUR told a planner to buy gangs that
 * cannot move the date.
 */
export const IMMOVABLE_REASONS: ReadonlySet<FitReason> = new Set([
  "CURE",
  "STATUTORY",
  "OFF_SITE_LEAD",
  "FIXED_PERIOD",
] as const);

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
  /** Cap on CPM solves, so a large network cannot run the route past its limit. */
  maxSolves?: number;
}

/**
 * Most CPM solves one fit search may spend.
 *
 * ASSUMPTION - to be validated, registered as FIT_SEARCH_SOLVE_BUDGET: that 32
 * solves is enough to find the configuration that holds a date on a real
 * project. It is a time budget, not a modelling claim - a large network solved
 * 32 times took 32.6 s, past the platform function limit.
 */
export const MAX_FIT_SOLVES = 32;

export interface FitResult {
  schedule: GeneratedSchedule;
  /** Crews the returned schedule was generated with. */
  crews: number;
  /** Everything the returned schedule was generated with. */
  levers: FitLevers;
  /**
   * What the planner had already set, so a reader can tell an ESCALATION from
   * the project's own resourcing. Without it the panel listed a six-day week
   * the planner already worked as a measure "holding it takes", and called the
   * planner's own crew count the count the date needed.
   */
  baseline: { crews: number; workingDaysPerWeek: number };
  /**
   * The last day work is actually done.
   *
   * NOT projectEndDate. The terminal Practical Completion milestone is
   * zero-duration and the solver dates it at the working day AFTER the last
   * worked day, so projectEndDate can fall one working day past a target that
   * every real activity met - which produced a verdict reading "target met"
   * beside a forecast date later than the target.
   */
  forecastEndDate: Date;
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
 * Why an activity takes the days it takes.
 *
 * Read off what the engine already recorded rather than re-derived, so the
 * attribution cannot drift from the durations it is describing. That promise
 * was broken for a whole class of work: basisFor's final branch writes
 * "Lead-time / approval driven; not quantity based" for every activity with no
 * rate binding - inspections, commissioning, snagging, handover, site setup -
 * and those all fell through to LABOUR, which the panel renders as "Work on
 * site". Measured, that mislabelled 33 days of a 274-day chain as work crews
 * could compress, when their durations are identical at one crew and at eight.
 */
function reasonFor(task: {
  phase: string;
  durationBasis?: string;
}): FitReason {
  const basis = task.durationBasis ?? "";
  if (task.phase === "PERMITS" || task.phase === "DESIGN") return "STATUTORY";
  if (task.phase === "PROCUREMENT") return "OFF_SITE_LEAD";
  // The cycle floor is the engine's own name for "crews cannot compress this".
  if (basis.includes("Cycle-governed")) return "CURE";
  // And this is the engine's own words for "no quantity drives this".
  if (basis.includes("not quantity based")) return "FIXED_PERIOD";
  return "LABOUR";
}

/** Working-day offset at which `pred` lets `task` start, under its link type. */
function earliestStartUnder(
  link: { type?: string; lag?: number },
  pred: { earlyStartOffset: number; earlyFinishOffset: number },
  taskSpan: number
): number {
  const lag = link.lag ?? 0;
  switch (link.type) {
    case "SS":
      return pred.earlyStartOffset + lag;
    case "FF":
      return pred.earlyFinishOffset + lag - taskSpan;
    case "SF":
      return pred.earlyStartOffset + lag - taskSpan;
    default: // FS
      return pred.earlyFinishOffset + lag;
  }
}

type ChainTask = {
  code: string;
  phase: string;
  durationBasis?: string;
  durationDays: number;
  weatherDelayDays?: number;
  earlyStartOffset: number;
  earlyFinishOffset: number;
  predecessors?: { code: string; type?: string; lag?: number }[];
};

/**
 * What the programme is made of, along the chain that actually drives its end
 * date, from day zero to the finish.
 *
 * This walks BACKWARDS from the last activity, taking at each step the
 * predecessor that genuinely sets the current activity's early start - the one
 * the solver's max() picked. It does NOT use schedule.criticalPaths, and that
 * is the whole point of the rewrite.
 *
 * criticalPaths is a set of maximal near-critical chains, and a weather
 * deferral pins its activity with a start constraint, which leaves everything
 * upstream of it holding float. The enumerator then legitimately emits a chain
 * that begins in the middle of the programme: measured on a five-storey Astana
 * block, a 275-working-day schedule whose first enumerated chain starts at
 * offset 235. Walking that chain and starting the account at its own first
 * activity described the last 40 days of a 275-day job and presented the
 * result to a planner as "where the working days on the critical path go".
 *
 * Every day from 0 to the end is now charged to something, and the three kinds
 * of gap are told apart rather than all being called "specified waits":
 *  - a predecessor finishing early and a LAG holding the successor off -> SEQUENCING
 *  - no predecessor reaching the start at all, because a cold-weather stand-down
 *    pinned it -> WEATHER, which is where a 90-day earthworks shut-down was
 *    going missing while the panel called it a trade-separation wait
 *  - nothing before it at all -> the mobilisation that starts the job
 */
function composeCriticalPath(
  schedule: GeneratedSchedule
): { reason: FitReason; days: number }[] {
  const totals = new Map<FitReason, number>();
  const add = (reason: FitReason, days: number) => {
    if (days > 0) totals.set(reason, (totals.get(reason) ?? 0) + days);
  };

  const tasks = schedule.tasks as unknown as ChainTask[];
  if (tasks.length === 0) return [];
  const byCode = new Map(tasks.map((t) => [t.code, t]));

  // The activity that finishes last is the one the end date hangs on.
  let cursor: ChainTask | undefined = tasks.reduce((a, t) =>
    t.earlyFinishOffset > a.earlyFinishOffset ? t : a
  );

  // Guards against a cyclic or self-referential network: the solver rejects
  // real cycles, but this walk must terminate whatever it is handed.
  const visited = new Set<string>();
  let covered = cursor.earlyFinishOffset;

  while (cursor && !visited.has(cursor.code)) {
    visited.add(cursor.code);
    const task: ChainTask = cursor;
    const span = task.earlyFinishOffset - task.earlyStartOffset;

    // This activity's own contribution: the part of its span not already
    // covered by something downstream (overlapping SS links make that real).
    const contribution = Math.max(
      0,
      Math.min(covered, task.earlyFinishOffset) - task.earlyStartOffset
    );
    if (contribution > 0) {
      // The weather allowance is already inside the span - the solver extended
      // the activity by it - so it is split out rather than added on, which
      // would count those days twice.
      const weather = Math.min(contribution, task.weatherDelayDays ?? 0);
      add("WEATHER", weather);
      add(reasonFor(task), contribution - weather);
      covered = task.earlyStartOffset;
    }

    // Which predecessor actually set this start?
    let driver: ChainTask | undefined;
    let driverStart = -1;
    for (const link of task.predecessors ?? []) {
      const pred = byCode.get(link.code);
      if (!pred) continue;
      const at = earliestStartUnder(link, pred, span);
      if (at > driverStart) {
        driverStart = at;
        driver = pred;
      }
    }

    if (!driver) {
      // Nothing upstream. Whatever sits between day zero and this start is the
      // constraint that held the job off - a trade waiting for a month it can
      // work in, or the project start itself.
      add("WEATHER", Math.max(0, task.earlyStartOffset));
      break;
    }

    if (driverStart < task.earlyStartOffset) {
      // A predecessor chain that finishes before this activity may begin: the
      // gap is a stand-down, not a specified lag. This is the deferral the
      // solver applies as a start constraint, so it never appears in
      // weatherDelayDays and used to be charged to SEQUENCING.
      add("WEATHER", task.earlyStartOffset - Math.max(0, driverStart));
      covered = Math.max(0, driverStart);
    } else if (driverStart > driver.earlyFinishOffset) {
      // The link's own lag: specified drying and trade separation.
      add("SEQUENCING", driverStart - driver.earlyFinishOffset);
      covered = Math.min(covered, driver.earlyFinishOffset);
    }

    cursor = driver;
  }

  return [...totals.entries()]
    .map(([reason, days]) => ({ reason, days }))
    .sort((a, b) => b.days - a.days);
}

/**
 * The last day the programme actually does work.
 *
 * Zero-duration milestones are excluded: they mark a state, they do not occupy
 * a day, and the solver dates a terminal one on the working day after the work
 * it certifies. Comparing that against the target made the verdict contradict
 * itself by one working day.
 */
function lastWorkedDay(schedule: GeneratedSchedule): Date {
  let latest: Date | null = null;
  for (const t of schedule.tasks) {
    if (t.durationDays <= 0) continue;
    if (!latest || t.plannedEndDate > latest) latest = t.plannedEndDate;
  }
  return latest ?? schedule.projectEndDate;
}

/**
 * The attempts carried back to the caller when there are more than the cap.
 *
 * Keeps the LAST ones. attempts.slice(0, cap) kept the first, which are the
 * weakest configurations of the first stage - so a caller raising maxCrews
 * past the cap got a table that stopped before the stage the returned levers
 * came from, and the returned configuration was missing from its own report.
 */
function reportedAttempts(attempts: FitAttempt[], cap: number): FitAttempt[] {
  return attempts.length <= cap ? attempts : attempts.slice(-cap);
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
  const minCrews = Math.max(options.minCrews ?? 1, 1);
  // Clamped at BOTH ends. The floor was one-sided, so a project whose
  // crewsPerTrade exceeded the ceiling - the settings field accepts any
  // positive integer and the route passes it as minCrews - made every crew
  // loop iterate zero times, left `best` null, and threw a TypeError on
  // `best!` that surfaced as a 500 with no schedule generated at all.
  // SEARCH_CREW_CEILING is a soft cap on what the search will ADD, never a
  // refusal to schedule what the planner has.
  const maxCrews = Math.max(options.maxCrews ?? 8, minCrews, 1);
  const reportCap = Math.max(options.maxAttemptsReported ?? 60, 1);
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

  // A longer week is only a lever where there is one to be had - and only
  // where workingDaysPerWeek is what actually builds the calendar. An explicit
  // workingWeek mask overrides it (calendarEngine reads the mask first), so
  // raising the count would solve the identical calendar twice and then credit
  // a seven-day week that was never worked.
  const weekChoices =
    baseWeek < 7 && inputs.workingWeek === undefined ? [baseWeek, 7] : [baseWeek];

  const stages: { winterMeasures: boolean; workingDaysPerWeek: number }[] = [];
  for (const workingDaysPerWeek of weekChoices) {
    for (const winterMeasures of coldChoices) {
      stages.push({ winterMeasures, workingDaysPerWeek });
    }
  }

  // Every attempt is a full CPM solve with its own weather convergence loop.
  // On a small job that is ~37 ms, but it scales with the network, and the
  // worst case - an unreachable target, which is exactly the case this feature
  // exists to report on - runs every stage to the ceiling. Measured at 32.6 s
  // on a large project, past the platform's function limit, returning a 504
  // and no schedule. The budget caps the work; the crew step widens so the
  // range is still swept rather than truncated at the bottom.
  const budget = Math.max(options.maxSolves ?? MAX_FIT_SOLVES, stages.length);
  const perStage = Math.max(1, Math.floor(budget / stages.length));
  const crewSpan = maxCrews - minCrews + 1;
  const crewStep = Math.max(1, Math.ceil(crewSpan / perStage));

  const attempts: FitAttempt[] = [];
  let best: { schedule: GeneratedSchedule; levers: FitLevers } | null = null;
  let crewsSearched = minCrews;

  const finish = (s: GeneratedSchedule) => s.projectEndDate.getTime();

  for (const stage of stages) {
    for (let crews = minCrews; crews <= maxCrews; crews += crewStep) {
      // The ceiling is always tried, whatever the step landed on: it is the
      // configuration that decides whether the date is reachable at all.
      if (crews + crewStep > maxCrews) crews = maxCrews;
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
          baseline: { crews: minCrews, workingDaysPerWeek: baseWeek },
          forecastEndDate: lastWorkedDay(schedule),
          achieved: true,
          attempts: reportedAttempts(attempts, reportCap),
          maxCrewsSearched: crewsSearched,
          residualGapDays: 0,
          overrunWorkingDays: 0,
          overrunCalendarDays: 0,
          criticalPathComposition: composeCriticalPath(schedule),
          explanation: describeHeld(levers, baseWeek, schedule, minCrews),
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
  const chosenForecast = lastWorkedDay(chosen.schedule);
  const overrunCalendarDays = target
    ? Math.max(
        0,
        Math.round((chosenForecast.getTime() - target.getTime()) / 86_400_000)
      )
    : 0;

  return {
    schedule: chosen.schedule,
    crews: chosen.levers.crews,
    levers: chosen.levers,
    baseline: { crews: minCrews, workingDaysPerWeek: baseWeek },
    forecastEndDate: chosenForecast,
    achieved: false,
    attempts: reportedAttempts(attempts, reportCap),
    maxCrewsSearched: crewsSearched,
    residualGapDays: gap,
    overrunWorkingDays: gap,
    overrunCalendarDays,
    criticalPathComposition: composeCriticalPath(chosen.schedule),
    explanation: describeMissed(
      chosen,
      gap,
      overrunCalendarDays,
      maxCrews,
      coldChoices
    ),
  };
}

function describeHeld(
  levers: FitLevers,
  baseWeek: number,
  schedule: GeneratedSchedule,
  // The crew count the search STARTED from. Anything at or below it was never
  // tried against a lower figure, so it is the planner's own resourcing and
  // not something the search found to be necessary.
  minCrews: number
): string {
  const needed: string[] = [];
  if (levers.crews > minCrews) needed.push(`${levers.crews} crews per trade`);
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
        `${lastWorkedDay(schedule).toISOString().slice(0, 10)}.`
    : `Target met, and holding it needs ${needed.join(", and ")}. ` +
        `${schedule.projectDurationWorkingDays} working days, finishing ` +
        `${lastWorkedDay(schedule).toISOString().slice(0, 10)}.`;
}

function describeMissed(
  chosen: { schedule: GeneratedSchedule; levers: FitLevers },
  gap: number,
  overrunCalendarDays: number,
  maxCrews: number,
  // What the search was actually allowed to try. It used to claim "with and
  // without winter measures" unconditionally, including for a planner who had
  // pinned the setting and whose search therefore tried exactly one.
  coldSearched: boolean[]
): string {
  const composition = composeCriticalPath(chosen.schedule);
  const immovable = composition.filter((c) => IMMOVABLE_REASONS.has(c.reason));
  const immovableDays = immovable.reduce((n, c) => n + c.days, 0);

  const parts = [
    `The date cannot be held. The shortest programme the levers reach is ` +
      `${chosen.schedule.projectDurationWorkingDays} working days with ` +
      `${chosen.levers.crews} crew(s)` +
      `${chosen.levers.winterMeasures ? ", working the winter under heating and hoarding" : ""}` +
      `${chosen.levers.workingDaysPerWeek > 5 ? `, on a ${chosen.levers.workingDaysPerWeek}-day week` : ""}` +
      `, finishing ${lastWorkedDay(chosen.schedule).toISOString().slice(0, 10)} - ` +
      `${gap} working day(s) and ${overrunCalendarDays} calendar day(s) over.`,
  ];

  if (immovableDays > 0) {
    parts.push(
      `Of the critical path, ${immovableDays} day(s) are fixed periods - ` +
        `curing, statutory consent, off-site lead time and approval-driven ` +
        `work - which neither crews nor heat compress: ` +
        immovable.map((c) => `${c.days} ${c.reason.toLowerCase().replace(/_/g, " ")}`).join(", ") +
        `.`
    );
  }
  parts.push(
    `Searched up to ${maxCrews} crews${
      coldSearched.length > 1
        ? ", with and without winter measures"
        : coldSearched[0]
          ? ", working the winter throughout as set"
          : ", without winter measures as set"
    }.`
  );
  return parts.join(" ");
}
