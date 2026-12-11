import {
  buildCalendar,
  offsetOfDate,
  workingDayDate,
  type WorkingCalendar,
} from "./calendarEngine";
import { PHASE_ORDER, phaseColor } from "./constants";
import { buildScheduleNodes } from "./dependencyBuilder";
import { calculateTaskDurations } from "./durationCalculator";
import { solve } from "./cpmSolver";
import { selectTemplate, templateNameFor } from "./templateSelector";
import {
  assignmentsFromSchedule,
  capacitiesFor,
  detectResourceConflicts,
} from "./resources";
import {
  deriveLocations,
  expandForLocations,
  inputsForOneLocation,
} from "./locations";
import {
  describeBlockedMonths,
  isWeatherBlocked,
  minTempFor,
} from "./weather";
import type {
  FeasibilityReport,
  GeneratedSchedule,
  GeneratedTask,
  ProjectInputs,
} from "./types";

export * from "./types";
export { raciForPhase, DEFAULT_RACI } from "./raciAssigner";
export { phaseColor, PHASE_COLORS, METHOD_MODIFIERS } from "./constants";
export { CircularDependencyError, solve, solveCPM } from "./cpmSolver";

/** Networks whose structure is erected dry rather than poured in place. */
const DRY_STRUCTURE_TEMPLATES = new Set([
  "MODULAR",
  "PRECAST_CONCRETE",
  "AAC_PANELS",
  "INDUSTRIAL_STEEL",
]);

function phaseRank(phase: string): number {
  const idx = PHASE_ORDER.indexOf(phase);
  return idx === -1 ? 999 : idx;
}

/**
 * Weather is applied by re-solving, because the allowance depends on the
 * dates and the dates depend on the allowance. Allowances only grow, so this
 * settles; the cap is there so a pathological network cannot spin.
 */
const MAX_WEATHER_PASSES = 6;

interface WeatherAllowance {
  days: number;
  why: string;
}

// The ScheduleEngine is pure: it accepts inputs and returns a fully-dated,
// CPM-solved schedule. It performs no I/O and is fully unit-testable.
export class ScheduleEngine {
  private calendar: WorkingCalendar;

  constructor(private inputs: ProjectInputs) {
    this.calendar = buildCalendar(inputs.workingDaysPerWeek, inputs.holidays, {
      workingWeek: inputs.workingWeek,
      hoursPerDay: inputs.workingHoursPerDay,
    });
  }

  /**
   * Working days each activity loses to months its trade cannot work in.
   *
   * Counts real working days in the activity's own window, so a trade that
   * finishes in October loses nothing and one that runs into November loses
   * only the part that falls there. Mutates the map it is given so growth can
   * be detected across passes.
   */
  private weatherAllowances(
    tasks: {
      code: string;
      baseCode?: string;
      phase: string;
      durationDays: number;
    }[],
    result: { nodes: { taskId: string; es: number; ef: number }[] },
    templateName: string,
    into: Map<string, WeatherAllowance> = new Map()
  ): Map<string, WeatherAllowance> & { grew: boolean } {
    const climate = this.inputs.climate;
    const out = into as Map<string, WeatherAllowance> & { grew: boolean };
    out.grew = false;
    if (!climate) return out;

    // A frame that is bolted or craned together is not waiting for anything
    // to cure, so it is not stopped by the cold the way a poured one is.
    const isDryStructure = DRY_STRUCTURE_TEMPLATES.has(templateName);
    const byId = new Map(result.nodes.map((n) => [n.taskId, n]));

    for (const task of tasks) {
      const node = byId.get(task.code);
      if (!node || task.durationDays <= 0) continue;

      const minTemp = minTempFor(
        task.baseCode ?? task.code,
        task.phase,
        isDryStructure
      );
      if (minTemp === null) continue;

      // Walk the activity's own working days and count the blocked ones.
      let blocked = 0;
      for (let offset = node.es; offset < node.ef; offset++) {
        const day = workingDayDate(this.inputs.startDate, offset, this.calendar);
        if (isWeatherBlocked(day, minTemp, climate)) blocked++;
      }

      const previous = out.get(task.code)?.days ?? 0;
      if (blocked > previous) {
        out.set(task.code, {
          days: blocked,
          why:
            `${task.phase.toLowerCase()} stops below ${minTemp} °C in ` +
            `${climate.name}, which rules out ${describeBlockedMonths(minTemp, climate)}`,
        });
        out.grew = true;
      }
    }

    return out;
  }

  generate(): GeneratedSchedule {
    // The template name is resolved once and carried through, because some
    // activity codes mean different things in different networks: F2 is
    // basement walls in the residential template and holding-down bolts in
    // the industrial one.
    const templateName = templateNameFor(
      this.inputs.buildingType,
      this.inputs.constructionMethod
    );
    const template = selectTemplate(
      this.inputs.buildingType,
      this.inputs.constructionMethod,
      {
        numberOfBasements: this.inputs.numberOfBasements,
        numberOfFloors: this.inputs.numberOfFloors,
      }
    );

    // House-by-house scheduling. Durations are worked out twice on purpose:
    // a project-level activity like design is sized from the whole scheme,
    // while a location's foundations are sized from one house. Doing it once
    // with either set of inputs gets one of the two badly wrong.
    const plan = deriveLocations(this.inputs);
    const expanding = this.inputs.perLocation === true && plan.locations.length > 1;

    let withDurations: ReturnType<typeof calculateTaskDurations>;
    if (expanding) {
      const expanded = expandForLocations(
        template,
        plan,
        this.inputs.crews ?? 1
      );
      const oneLocation = inputsForOneLocation(this.inputs, plan);

      const projectSized = new Map(
        calculateTaskDurations(
          expanded.filter((t) => t.baseCode === undefined),
          this.inputs,
          { templateName }
        ).map((t) => [t.code, t])
      );
      const locationSized = calculateTaskDurations(
        expanded.filter((t) => t.baseCode !== undefined),
        oneLocation,
        { templateName }
      );

      // Rebuilt in the template's own order, so the schedule still reads
      // design-to-handover rather than grouping by location.
      const byCode = new Map([
        ...projectSized,
        ...locationSized.map((t) => [t.code, t] as const),
      ]);
      withDurations = expanded.map((t) => byCode.get(t.code)!);
    } else {
      withDurations = calculateTaskDurations(template, this.inputs, {
        templateName,
      });
    }

    const nodes = buildScheduleNodes(withDurations);

    // A target end date becomes a real CPM deadline, so activities that cannot
    // fit report negative float instead of a misleading zero.
    const deadline =
      this.inputs.targetEndDate !== undefined
        ? offsetOfDate(
            this.inputs.startDate,
            this.inputs.targetEndDate,
            this.calendar
          ) + 1
        : undefined;

    const solveOnce = (ns: typeof nodes) =>
      solve(ns, {
        deadline,
        nearCriticalThreshold: this.inputs.nearCriticalThreshold,
        watchThreshold: this.inputs.watchThreshold,
      });

    let result = solveOnce(nodes);

    // Weather has to be applied after the dates are known, because what a
    // trade loses to winter depends on when it is scheduled — and extending
    // it moves the work later, which can expose it to more winter. So this
    // iterates. Allowances only ever grow, so it settles rather than
    // oscillating, and it is capped regardless.
    const weather = this.weatherAllowances(withDurations, result, templateName);
    if (weather.size > 0) {
      for (let pass = 0; pass < MAX_WEATHER_PASSES; pass++) {
        const adjusted = nodes.map((n) => ({
          ...n,
          durationDays: n.durationDays + (weather.get(n.taskId)?.days ?? 0),
        }));
        result = solveOnce(adjusted);
        const next = this.weatherAllowances(withDurations, result, templateName, weather);
        if (!next.grew) break;
      }
      // The allowance is deliberately NOT added to durationDays. The work
      // content is still twenty days of pouring; it is spread across a
      // five-month shutdown. Folding the two together would report an
      // activity a planner cannot resource — and the recovery route divides
      // quantity by duration to size a crew, so it would have derived a gang
      // of nearly zero men.
      for (const t of withDurations) {
        const allowance = weather.get(t.code);
        if (!allowance || allowance.days === 0) continue;
        t.weatherDelayDays = allowance.days;
        t.durationBasis =
          `${t.durationBasis} The activity spans a further ` +
          `${allowance.days} working day(s) it cannot work: ${allowance.why}. ` +
          `Work content is unchanged at ${t.durationDays} day(s).`;
      }
    }

    const solvedById = new Map(result.nodes.map((n) => [n.taskId, n]));

    const start = this.inputs.startDate;

    const tasks: GeneratedTask[] = withDurations.map((t) => {
      const node = solvedById.get(t.code)!;
      const plannedStartDate = workingDayDate(start, node.es, this.calendar);
      // Milestones are zero-duration: start == end.
      const endOffset = t.isMilestone ? node.es : Math.max(node.ef - 1, node.es);
      const plannedEndDate = workingDayDate(start, endOffset, this.calendar);

      return {
        code: t.code,
        name: t.name,
        phase: t.phase,
        durationDays: t.durationDays,
        plannedStartDate,
        plannedEndDate,
        isCritical: node.isCritical,
        isMilestone: Boolean(t.isMilestone),
        floatDays: node.float,
        freeFloatDays: node.freeFloat,
        band: node.band,
        earlyStartOffset: node.es,
        earlyFinishOffset: node.ef,
        lateStartOffset: node.ls,
        lateFinishOffset: node.lf,
        sortOrder: 0,
        color: phaseColor(t.phase),
        quantity: t.quantity,
        quantityUnit: t.quantityUnit,
        // Carried through so the loading profile can tell which gang an
        // activity belongs to. Without these the conflict detector is handed
        // an empty list and reports a clean schedule whatever the truth.
        locationId: t.locationId,
        locationLabel: t.locationLabel,
        baseCode: t.baseCode,
        weatherDelayDays: t.weatherDelayDays,
        durationBasis: t.durationBasis,
        quantityDerivation: t.quantityDerivation,
        productivityCode: t.productivityCode,
        predecessors: t.predecessors,
      };
    });

    tasks.sort((a, b) => {
      const pr = phaseRank(a.phase) - phaseRank(b.phase);
      if (pr !== 0) return pr;
      return a.plannedStartDate.getTime() - b.plannedStartDate.getTime();
    });
    tasks.forEach((t, i) => (t.sortOrder = i));

    const projectEndDate = tasks.reduce(
      (max, t) => (t.plannedEndDate > max ? t.plannedEndDate : max),
      start
    );

    const feasibility: FeasibilityReport = {
      targetEndDate: this.inputs.targetEndDate,
      requiredWorkingDays: result.projectDuration,
      availableWorkingDays: deadline,
      gapWorkingDays:
        deadline === undefined
          ? 0
          : Math.max(0, result.projectDuration - deadline),
      isFeasible: result.isFeasible,
    };

    return {
      tasks,
      projectDurationWorkingDays: result.projectDuration,
      projectEndDate,
      criticalPathCodes: tasks.filter((t) => t.isCritical).map((t) => t.code),
      criticalPaths: result.criticalPaths,
      feasibility,
      locations: expanding
        ? plan.locations.map((l) => ({ id: l.id, label: l.label }))
        : undefined,
      // Checked rather than assumed. The crew-return edges should make this
      // empty, so anything in it means the levelling and the capacity model
      // disagree - which is worth knowing loudly rather than trusting.
      resourceConflicts: expanding
        ? (() => {
            const assignments = assignmentsFromSchedule(tasks);
            return detectResourceConflicts(
              assignments,
              capacitiesFor(assignments, this.inputs.crews ?? 1)
            );
          })()
        : undefined,
    };
  }
}

export function generateSchedule(inputs: ProjectInputs): GeneratedSchedule {
  return new ScheduleEngine(inputs).generate();
}
