import {
  buildCalendar,
  offsetOfDate,
  workingDayDate,
  type WorkingCalendar,
} from "./calendarEngine";
import { PHASE_ORDER, phaseColor } from "./constants";
import { ENCLOSURE_TEMP_C } from "./normative";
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
  defaultPerLocation,
  deriveLocations,
  expandForLocations,
  inputsForOneLocation,
} from "./locations";
import {
  describeBlockedMonths,
  coldMonthFactor,
  coldPenaltyDays,
  coldResponseFor,
  describeMonths,
  isWeatherBlocked,
  measuresMonths,
} from "./weather";
import type {
  FeasibilityReport,
  GeneratedSchedule,
  GeneratedTask,
  ProjectInputs,
  ScheduleConstraint,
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
/**
 * How far an activity may be pushed looking for a workable day. A trade
 * blocked every month of the year would otherwise search forever; two years
 * of working days is far past the point where the answer is "this trade
 * cannot work in this climate" rather than a date.
 */
const MAX_DEFER_WORKING_DAYS = 500;

const MAX_WEATHER_PASSES = 6;

interface WeatherAllowance {
  days: number;
  why: string;
  /**
   * Working-day offset the activity cannot start before, because the day its
   * predecessors free it up is one its trade cannot work. Undefined when the
   * activity can start on time and only loses days part-way through.
   */
  deferTo?: number;
}

/**
 * Combines a weather deferral with whatever constraint the activity already
 * carried.
 *
 * A project may already pin an activity - a must-start-on for a site handover,
 * a finish-no-later-than for a contractual milestone. The weather deferral is
 * a "no earlier than", so it composes with another SNET by taking the later of
 * the two, and otherwise defers to the constraint the planner set: a date
 * somebody chose outranks one this model inferred from a monthly mean. Those
 * activities still get the span allowance, so the cold is not simply ignored.
 */
export function mergedConstraint(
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

/**
 * The climate's cost to a programme, summarised from the activities it moved.
 *
 * Two different figures, because they answer two different questions and
 * conflating them overstates the damage badly once work runs in parallel.
 *
 * `lostWorkingDays` adds up every activity's allowance. That is a RESOURCE
 * figure - what the winter costs in gang-days across the job - and its days
 * are not all different days. On a stack scheduled floor by floor, nine
 * floors of trades sit in the same winter at once, so an Astana 9-storey
 * block reported 272 lost days against a 520-day programme: more than half
 * the job, which is not what happened.
 *
 * `lostOnCriticalPath` adds up only the allowances on critical activities.
 * Those are the days that actually moved the handover date, which is the
 * question a planner is asking when they look at this panel.
 */
function weatherSummary(
  tasks: {
    code: string;
    weatherDelayDays?: number;
    durationBasis?: string;
    isCritical?: boolean;
  }[]
): {
  deferredTasks: number;
  lostWorkingDays: number;
  lostOnCriticalPath: number;
  worstTaskCode?: string;
} {
  let deferredTasks = 0;
  let lostWorkingDays = 0;
  let lostOnCriticalPath = 0;
  let worstTaskCode: string | undefined;
  let worst = 0;

  for (const t of tasks) {
    if ((t.durationBasis ?? "").includes("waits for a month")) deferredTasks++;
    const lost = t.weatherDelayDays ?? 0;
    lostWorkingDays += lost;
    if (t.isCritical) lostOnCriticalPath += lost;
    if (lost > worst) {
      worst = lost;
      worstTaskCode = t.code;
    }
  }

  return { deferredTasks, lostWorkingDays, lostOnCriticalPath, worstTaskCode };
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
    templateName: string
  ): Map<string, WeatherAllowance> {
    const climate = this.inputs.climate;
    const out = new Map<string, WeatherAllowance>();
    if (!climate) return out;

    // Working through the cold under heating and hoarding: the concrete cures
    // at the enclosure's temperature rather than the month's mean.
    const enclosureC = this.inputs.winterMeasures
      ? ENCLOSURE_TEMP_C
      : undefined;

    // A frame that is bolted or craned together is not waiting for anything
    // to cure, so it is not stopped by the cold the way a poured one is.
    const isDryStructure = DRY_STRUCTURE_TEMPLATES.has(templateName);
    const byId = new Map(result.nodes.map((n) => [n.taskId, n]));

    for (const task of tasks) {
      const node = byId.get(task.code);
      if (!node || task.durationDays <= 0) continue;

      const response = coldResponseFor(
        task.baseCode ?? task.code,
        task.phase,
        isDryStructure
      );
      if (!response) continue;

      // An activity whose predecessors free it up inside a season it cannot
      // work in at all does not begin at a crawl: it waits. But most trades
      // have no such season. Concrete has none - it carries on under
      // enclosure and heating - so only masonry, membranes and the two
      // unsourced trades defer here, and the rest simply slow down.
      let startOffset = node.es;
      let deferred = 0;
      if (response.stopBelowC !== null) {
        while (
          isWeatherBlocked(
            workingDayDate(this.inputs.startDate, startOffset, this.calendar),
            response.stopBelowC,
            climate
          ) &&
          deferred < MAX_DEFER_WORKING_DAYS
        ) {
          startOffset++;
          deferred++;
        }
      }

      // From that start, charge the span for the cold it still runs through:
      // a stopped month costs the whole day, a month under winter measures
      // costs the fraction its measures factor implies. This is what replaced
      // deleting the winter outright.
      const span = Math.max(node.ef - node.es, 1);
      const means: number[] = [];
      for (let offset = startOffset; offset < startOffset + span; offset++) {
        const day = workingDayDate(this.inputs.startDate, offset, this.calendar);
        means.push(climate.monthlyMeanC[day.getUTCMonth()]);
      }
      const penalty = Math.ceil(
        coldPenaltyDays(means, response, task.durationDays, enclosureC)
      );

      // Charged from where this activity ACTUALLY sits in this pass, with no
      // floor under it from earlier passes. Allowances used to only ever grow,
      // because growing-only is what made the iteration settle - but an
      // allowance is a claim about the months the activity spans, and an
      // activity seeded in a winter pass and pushed out to July by later
      // passes kept its winter charge. Summer work carried a winter penalty.
      // Settling is now handled by the caller, which detects a repeat instead.
      const days = penalty;
      // Only a trade with a stop temperature can defer at all. Without this
      // the field was written for every activity whose ES was past day zero,
      // because deferTo fell back to node.es, and the basis then told a
      // planner the activity "waits for a month its trade can work in" when
      // it had waited for nothing. It also inflated the deferred-task count
      // in the weather summary - ten tasks reported where four trades carry a
      // stop temperature at all.
      // Deferral is the unprotected answer to a hard stop. A project taking
      // winter measures works through the month instead - see coldPenaltyDays,
      // which charges the protection factor for those days rather than writing
      // the whole day off - so nothing is pushed into spring.
      const canDefer =
        response.stopBelowC !== null && enclosureC === undefined;
      const deferTo = canDefer ? startOffset : 0;

      if (days > 0 || deferTo > 0) {
        const stopped =
          response.stopBelowC !== null && enclosureC !== undefined
            ? `would stop below ${response.stopBelowC} °C in ${climate.name}, ` +
              `and is worked through it under winter measures`
            : response.stopBelowC !== null
            ? `stops below ${response.stopBelowC} °C in ${climate.name} ` +
              `(${describeBlockedMonths(response.stopBelowC, climate)})`
            : `never stops for cold in ${climate.name}`;
        const monthsUnderMeasures = measuresMonths(response, climate);
        let why = `${task.phase.toLowerCase()} ${stopped}`;

        if (monthsUnderMeasures.length > 0) {
          // The cost is read back off the same function that charges it,
          // month by month, instead of quoting measuresFactor. For a trade
          // with a cure that factor is not what the engine charges at all -
          // the frame's measures factor is 1.25 while its cure stretch runs
          // to 2.4, so the basis told a planner "about 25% more time" beside
          // a number built from 140%.
          //
          // enclosureC MUST be passed. The comment above was true of the day
          // count and false of this sentence: the charge used the enclosure and
          // the explanation did not, so a schedule generated WITH winter
          // measures quoted the unheated figure - measured, "about 147% more
          // time" printed on a line the engine had priced at 7.5%, which is
          // the same misreading this text was written to fix.
          const factors = monthsUnderMeasures.map((m) =>
            coldMonthFactor(climate.monthlyMeanC[m], response, enclosureC)
          );
          const low = Math.round((Math.min(...factors) - 1) * 100);
          const high = Math.round((Math.max(...factors) - 1) * 100);
          const cost = low === high ? `${low}%` : `${low}-${high}%`;
          const heated = enclosureC !== undefined;
          const mechanism =
            response.cureShare === undefined
              ? `works under winter measures below ${response.measuresBelowC} °C`
              : heated
                ? `is cured inside a heated enclosure at ${enclosureC} °C and ` +
                  `protected below ${response.measuresBelowC} °C,`
                : `cures more slowly as it gets colder, under winter measures ` +
                  `below ${response.measuresBelowC} °C,`;
          why +=
            `, and ${mechanism} in ${describeMonths(monthsUnderMeasures)}, ` +
            `which costs about ${cost} more time`;
        }

        out.set(task.code, {
          days,
          why,
          // Only a real deferral is recorded - see canDefer above.
          deferTo: canDefer && deferTo > 0 ? deferTo : undefined,
        });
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
    // Undefined means "nobody has said", and for a stack of three storeys or
    // more the answer is yes - see defaultPerLocation. An explicit false still
    // turns it off, so a planner who wants the summary network keeps it.
    const wanted = this.inputs.perLocation ?? defaultPerLocation(plan);
    const expanding = wanted && plan.locations.length > 1;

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
    // iterates.
    //
    // Settling used to be bought by letting allowances only ever grow, which
    // terminates but lies: an activity seeded in a winter pass and pushed out
    // to July kept its winter charge. Each pass now recharges from where the
    // work actually sits, and settling comes from recognising a state already
    // seen.
    //
    // Two outcomes end the loop. A pass that reproduces the previous state has
    // converged. A pass that reproduces an OLDER state is a cycle - a charge
    // pushes work out of the cold, which releases the charge, which pulls it
    // back - and the cycle is resolved by taking each activity's HEAVIEST
    // charge across the states the system actually alternates between: if
    // releasing an allowance pulls the work back into the cold, the work is in
    // the cold and the allowance is real.
    //
    // Across the cycle's own members, not across every state seen. The seed
    // state is computed before any weather is applied, so every activity still
    // sits at its earliest possible date and as much of the job as will ever
    // be is in winter. It is therefore always the heaviest state, and taking
    // the heaviest overall just reinstated it - which is the ratchet again,
    // wearing a different hat. Measured on a five-storey Astana block: the
    // frame settled at a zero charge from the second pass onward, and the
    // seed's winter charge was resurrected onto floors that finish in July.
    //
    // However the loop ends, the schedule is solved once more against the
    // allowances that are kept, so the dates shown were produced by the
    // allowances shown.
    const stateOf = (m: Map<string, WeatherAllowance>) =>
      JSON.stringify(
        [...m.entries()]
          .map(([code, a]) => [code, a.days, a.deferTo ?? 0])
          .sort((x, y) => String(x[0]).localeCompare(String(y[0])))
      );
    const heaviestPerActivity = (
      states: Map<string, WeatherAllowance>[]
    ): Map<string, WeatherAllowance> => {
      const out = new Map<string, WeatherAllowance>();
      for (const state of states) {
        for (const [code, a] of state) {
          const held = out.get(code);
          if (!held || a.days > held.days) out.set(code, a);
        }
      }
      return out;
    };
    const applyTo = (allowances: Map<string, WeatherAllowance>) =>
      nodes.map((n) => {
        const allowance = allowances.get(n.taskId);
        return {
          ...n,
          durationDays: n.durationDays + (allowance?.days ?? 0),
          // The deferral is a real start constraint, so the solver carries
          // it through to every successor and the float either side is
          // computed against it. Stretching the activity instead would have
          // left its predecessors looking as though they had slack.
          constraint: mergedConstraint(n.constraint, allowance?.deferTo),
        };
      });

    let weather = this.weatherAllowances(withDurations, result, templateName);
    if (weather.size > 0) {
      const history: { key: string; map: Map<string, WeatherAllowance> }[] = [
        { key: stateOf(weather), map: weather },
      ];

      for (let pass = 0; pass < MAX_WEATHER_PASSES; pass++) {
        result = solveOnce(applyTo(weather));
        const next = this.weatherAllowances(
          withDurations,
          result,
          templateName
        );
        const key = stateOf(next);
        if (key === history[history.length - 1].key) break; // converged

        const first = history.findIndex((h) => h.key === key);
        if (first !== -1) {
          weather = heaviestPerActivity(
            history.slice(first).map((h) => h.map)
          );
          break;
        }
        history.push({ key, map: next });
        weather = next;
      }

      // The allowances that survived may not be the ones the last solve ran
      // on, so the dates are brought back into step with them.
      result = solveOnce(applyTo(weather));
      // The allowance is deliberately NOT added to durationDays. The work
      // content is still twenty days of pouring; it is spread across a
      // five-month shutdown. Folding the two together would report an
      // activity a planner cannot resource — and the recovery route divides
      // quantity by duration to size a crew, so it would have derived a gang
      // of nearly zero men.
      for (const t of withDurations) {
        const allowance = weather.get(t.code);
        if (!allowance) continue;
        if (allowance.days === 0 && !allowance.deferTo) continue;
        t.weatherDelayDays = allowance.days;
        const waited = allowance.deferTo ?? 0;
        const parts: string[] = [];
        if (waited > 0) {
          parts.push(
            `The activity waits for a month its trade can work in before it starts`
          );
        }
        if (allowance.days > 0) {
          parts.push(
            `${waited > 0 ? "It then spans" : "The activity spans"} a further ` +
              `${allowance.days} working day(s) it cannot work`
          );
        }
        if (parts.length === 0) continue;
        t.durationBasis =
          `${t.durationBasis} ${parts.join(", and ")}: ${allowance.why}. ` +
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
      // `tasks`, not `withDurations`: criticality is only known after the
      // solve, and summarising the pre-solve list left lostOnCriticalPath at
      // zero on every project.
      weather: weatherSummary(tasks),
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
