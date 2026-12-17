import { randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/prisma";
import { ensureProjectParties, fail, handleError, ok } from "@/lib/api";
import { CircularDependencyError, ScheduleEngine } from "@/engine";
import { generateWithinTarget } from "@/engine/fit";
import { DEFAULT_PRODUCTIVITY } from "@/engine/constants";
import { overridesFrom, type RateOverrideMap } from "@/engine/productivity";
import { raciForPhase } from "@/engine/raciAssigner";
import { climateForCity, projectHolidays } from "@/engine/weather";
import { titleCase } from "@/lib/utils";
import { actualsByCode } from "@/lib/progressCarryOver";
import type {
  BuildingType,
  ConstructionMethod,
  ProductivityRates,
} from "@/engine/types";

export const dynamic = "force-dynamic";

/**
 * Seconds this route may run for.
 *
 * The fit search runs up to FIT_SEARCH_SOLVE_BUDGET full schedule generations
 * before the transaction opens, and a large network measured 32.6 s. Without
 * this the route ran on the platform default - 10 s on Hobby, 15 s on Pro - and
 * returned a 504 with no schedule, deterministically, so retrying could not
 * help. The solve budget bounds the work; this gives it room to finish.
 */
export const maxDuration = 300;

export async function POST(
  req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const project = await db.project.findUnique({ where: { id: params.id } });
    if (!project) return fail("Project not found", 404);

    const body = await req.json().catch(() => ({}));

    // §23 — regenerating replaces every activity. With an approved baseline in
    // place that discards the plan variance is measured against, so it has to
    // be a deliberate act rather than a side effect.
    const approved = await db.baseline.findFirst({
      where: { projectId: params.id, status: "APPROVED" },
      select: { name: true },
    });
    if (approved && body.force !== true) {
      return fail(
        `Baseline "${approved.name}" is approved. Regenerating replaces every ` +
          `activity and would discard the plan your variance is measured ` +
          `against. Re-send with { "force": true } to proceed deliberately.`,
        409,
        { approvedBaseline: approved.name }
      );
    }

    // Persisted on the project, with the request body as an override for
    // one-off what-ifs. The other way round meant a regenerate with no body
    // silently reset the project to one crew on library defaults.
    const crewSize: number = body.crewSize ?? project.crewSize;
    const permitWeeks: number | undefined =
      body.permitWeeks ?? project.permitWeeks ?? undefined;
    // Productivity the project states, keyed on the library's rate codes and
    // applied over the library. Only the output figure is taken: unit, basis
    // and reference crew stay the library's, so a stated figure cannot
    // silently change what is being divided.
    const productivityOverrides = overridesFrom(
      (body.productivityOverrides ??
        project.productivityOverrides) as RateOverrideMap | null
    );

    const storedHolidays = await db.publicHoliday.findMany({
      where: { projectId: project.id },
    });

    // PublicHoliday rows were read here and in the recovery route, and nothing
    // in the product ever wrote one, so every schedule was built on a calendar
    // with no statutory holidays in it. Rather than seed rows nobody can edit
    // yet, the known fixed-date holidays for the project's country are
    // generated for the years the programme spans and merged with whatever is
    // stored. Stored rows win, so a planner's own entry is never overwritten.
    const holidays = projectHolidays(
      storedHolidays.map((h) => h.date),
      project.country,
      project.startDate.getUTCFullYear()
    );

    // Seasonal working windows, for the cities whose climate is known.
    // Anywhere else is scheduled as though weather does not exist, which is
    // visible as such rather than silently applying Astana's winter to a job
    // in Dubai.
    const climate = climateForCity(project.city);

    // Almaty sits in a seismic zone of 7 or above, which carries a x1.05
    // duration coefficient under СП РК 1.03-101-2013* cl. 4.11 - the only one
    // of that group the norm makes prescriptive rather than advisory. Derived
    // from the city rather than asked of the user, because it is a fact about
    // the ground and not a choice about the programme.
    const seismicCity = ["almaty", "alma-ata", "almati"].includes(
      (project.city ?? "").trim().toLowerCase()
    );

    // Separate blocks drive facade quantity — eleven small buildings have far
    // more external wall than one block of the same total area — and govern
    // how many times a structural cycle has to repeat, because a gang pours
    // one building at a time.
    //
    // This was read from a count of Building rows, and nothing in the product
    // ever creates those rows, so every project resolved to a single building
    // however many it actually had. It is now a field on the project, with
    // the Building count kept only as a fallback for a project that predates
    // the column and really does have building records.
    const buildingCount = await db.building.count({
      where: { projectId: project.id },
    });
    const numberOfBuildings =
      body.numberOfBuildings ??
      Math.max(project.numberOfBuildings, buildingCount, 1);

    const crews: number = body.crews ?? project.crewsPerTrade;

    // When a target date is set, default to fitting the schedule inside it by
    // resourcing the work rather than reporting an overrun. Durations are never
    // compressed to make the date — crews are added until it fits, or the
    // response says plainly that it cannot.
    const fitToTarget =
      body.fitToTarget !== false && project.targetEndDate !== null;

    const engineInputs = {
      totalAreaSqm: project.totalAreaSqm,
      numberOfFloors: project.numberOfFloors,
      numberOfUnits: project.numberOfUnits ?? 1,
      numberOfBasements: project.numberOfBasements,
      numberOfBuildings,
      // null (nobody has said) has to reach the engine as undefined, or the
      // engine reads it as an explicit "no" and the default never fires.
      perLocation: body.perLocation ?? project.perLocation ?? undefined,
      // Same tri-state as perLocation: null means nobody has said, and the fit
      // search is free to turn winter working on if that is what holds the
      // date. An explicit false means the planner will not work the cold, and
      // the search must respect it.
      winterMeasures:
        body.winterMeasures ?? project.winterMeasures ?? undefined,
      // Modular only. Null means not stated, and the takeoff says so rather
      // than hiding behind a number nobody chose.
      moduleCount: body.moduleCount ?? project.moduleCount ?? undefined,
      crewSize,
      crews,
      // The generic seven-field set is now internal: it only backs the
      // fallback formulas for activities that have no rate binding. What a
      // planner states reaches the schedule through productivityOverrides.
      productivityRates: DEFAULT_PRODUCTIVITY,
      productivityOverrides,
      constructionMethod: project.constructionMethod as ConstructionMethod,
      buildingType: project.buildingType as BuildingType,
      startDate: project.startDate,
      targetEndDate: project.targetEndDate ?? undefined,
      workingDaysPerWeek: project.workingDaysPerWeek,
      workingHoursPerDay: project.workingHoursPerDay,
      holidays,
      climate,
      // Statutory consent comes from the country's own stack rather than one
      // global 63-day figure. A stated permitWeeks still wins over it.
      country: project.country,
      siteConditions: { seismic: seismicCity },
      permitWeeks,
      nearCriticalThreshold: project.nearCriticalThresholdDays,
      watchThreshold: project.watchThresholdDays,
      designComplete: project.designComplete,
      permitsObtained: project.permitsObtained,
      procurementPlaced: project.procurementPlaced,
    };

    let schedule;
    let fit: ReturnType<typeof generateWithinTarget> | null = null;
    try {
      if (fitToTarget) {
        fit = generateWithinTarget(engineInputs, {
          maxCrews: body.maxCrews ?? 8,
          minCrews: crews,
        });
        schedule = fit.schedule;
      } else {
        schedule = new ScheduleEngine(engineInputs).generate();
      }
    } catch (err) {
      // A cyclic network has no valid solution. Surface the offending chain
      // rather than persisting dates the engine cannot justify.
      if (err instanceof CircularDependencyError) {
        return fail(err.message, 422, { cycles: err.cycles });
      }
      throw err;
    }

    // Pre-assign ids so tasks, dependencies and RACI rows can all be written
    // with batched createMany instead of one round-trip per row.
    const phases: string[] = [];
    for (const t of schedule.tasks) {
      if (!phases.includes(t.phase)) phases.push(t.phase);
    }
    const phaseToWp: Record<string, string> = {};
    for (const phase of phases) phaseToWp[phase] = randomUUID();

    const codeToTaskId: Record<string, string> = {};
    for (const t of schedule.tasks) codeToTaskId[t.code] = randomUUID();

    // Regeneration replaces the plan, not the record of what happened. Read
    // the reported progress before the rows holding it are deleted, so it can
    // be carried onto the activities that survive into the new schedule.
    //
    // This covers the progress columns on Task. ProgressUpdate rows cascade
    // away with their task and are NOT carried: nothing writes that table
    // yet, so there is nothing to lose today, but a site-diary feature built
    // on it would have to re-point those rows rather than rely on this.
    const carried = actualsByCode(
      await db.task.findMany({
        where: { projectId: project.id },
        select: {
          code: true,
          progressPct: true,
          status: true,
          actualStartDate: true,
          actualEndDate: true,
          remainingDurationDays: true,
          actualQuantity: true,
        },
      })
    );

    const partyMap = await ensureProjectParties(project.companyId, project.id);

    const raciRows = schedule.tasks.flatMap((t) =>
      raciForPhase(t.phase)
        .filter((seed) => partyMap[seed.partyType])
        .map((seed) => ({
          taskId: codeToTaskId[t.code],
          partyId: partyMap[seed.partyType],
          raciRole: seed.raciRole,
        }))
    );

    const dependencyRows = schedule.tasks.flatMap((t) =>
      t.predecessors
        .filter((p) => codeToTaskId[p.code])
        .map((p) => ({
          predecessorId: codeToTaskId[p.code],
          successorId: codeToTaskId[t.code],
          type: p.type,
          lagDays: p.lag,
        }))
    );

    await db.$transaction([
      // Idempotent regeneration: clear any previously generated structure.
      db.dependency.deleteMany({
        where: { predecessor: { projectId: project.id } },
      }),
      db.task.deleteMany({ where: { projectId: project.id } }),
      db.workPackage.deleteMany({ where: { projectId: project.id } }),
      db.milestone.deleteMany({ where: { projectId: project.id } }),

      db.workPackage.createMany({
        data: phases.map((phase, i) => ({
          id: phaseToWp[phase],
          projectId: project.id,
          code: String(i + 1),
          name: titleCase(phase),
          phase,
          sortOrder: i,
          color: schedule.tasks.find((t) => t.phase === phase)?.color ?? null,
        })),
      }),

      db.task.createMany({
        data: schedule.tasks.map((t) => ({
          id: codeToTaskId[t.code],
          projectId: project.id,
          workPackageId: phaseToWp[t.phase],
          code: t.code,
          name: t.name,
          phase: t.phase,
          plannedStartDate: t.plannedStartDate,
          plannedEndDate: t.plannedEndDate,
          durationDays: t.durationDays,
          weatherDelayDays: t.weatherDelayDays ?? null,
          locationId: t.locationId ?? null,
          durationBasis: t.durationBasis ?? null,
          quantityDerivation: t.quantityDerivation ?? null,
          productivityCode: t.productivityCode ?? null,
          locationLabel: t.locationLabel ?? null,
          isCritical: t.isCritical,
          isMilestone: t.isMilestone,
          floatDays: t.floatDays,
          freeFloatDays: t.freeFloatDays,
          criticalityBand: t.band,
          earlyStartOffset: t.earlyStartOffset,
          earlyFinishOffset: t.earlyFinishOffset,
          lateStartOffset: t.lateStartOffset,
          lateFinishOffset: t.lateFinishOffset,
          crewSize,
          quantity: t.quantity ?? null,
          quantityUnit: t.quantityUnit ?? null,
          notes: t.durationBasis ?? null,
          sortOrder: t.sortOrder,
          // Last, so a reported actual wins over the fresh row's defaults.
          ...((carried.get(t.code) ?? {}) as Record<string, never>),
        })),
      }),

      db.dependency.createMany({ data: dependencyRows, skipDuplicates: true }),
      db.raciAssignment.createMany({ data: raciRows }),

      db.milestone.createMany({
        data: schedule.tasks
          .filter((x) => x.isMilestone)
          .map((t) => ({
            projectId: project.id,
            name: t.name,
            plannedDate: t.plannedStartDate,
          })),
      }),

      db.project.update({
        where: { id: project.id },
        data: {
          status: "ACTIVE",
          // Written beside the planner's stated crews/measures/week, never
          // over them: those are the question the search was asked, this is
          // its answer. Before this the whole fit was computed and discarded,
          // so the settings form showed "Crews per trade: 1" above an
          // eight-crew schedule and nothing said whether the date was met.
          // Written out field by field rather than spread: Prisma's Json
          // input needs an index signature, which a named interface does not
          // carry, and a double cast through unknown would silence the check
          // that keeps this shape plain data.
          fitSummary: fit
            ? {
                achieved: fit.achieved,
                levers: {
                  crews: fit.levers.crews,
                  winterMeasures: fit.levers.winterMeasures,
                  workingDaysPerWeek: fit.levers.workingDaysPerWeek,
                },
                // What the planner had already set. Without it a reader cannot
                // tell an ESCALATION from the project's own resourcing, and the
                // panel listed a six-day week the planner already worked as a
                // measure "holding it takes".
                baseline: {
                  crews: fit.baseline.crews,
                  workingDaysPerWeek: fit.baseline.workingDaysPerWeek,
                },
                overrunWorkingDays: fit.overrunWorkingDays,
                overrunCalendarDays: fit.overrunCalendarDays,
                criticalPathComposition: fit.criticalPathComposition.map(
                  (c) => ({ reason: String(c.reason), days: c.days })
                ),
                explanation: fit.explanation,
                targetEndDate: project.targetEndDate?.toISOString() ?? null,
                // The last day work is actually done, not the zero-duration
                // completion milestone that the solver dates a working day
                // later - which made a met target sit beside a forecast after it.
                forecastEndDate: fit.forecastEndDate.toISOString(),
                computedAt: new Date().toISOString(),
              }
            : Prisma.DbNull,
        },
      }),
    ]);

    return ok({
      taskCount: schedule.tasks.length,
      projectEndDate: schedule.projectEndDate,
      durationWorkingDays: schedule.projectDurationWorkingDays,
      // Returned alongside the duration because the duration alone misleads
      // when a season gates the job: it is elapsed working days from this
      // project's own start, so a later start can report a shorter programme
      // while finishing later.
      weather: schedule.weather,
      criticalPathCount: schedule.criticalPathCodes.length,
      criticalPaths: schedule.criticalPaths,
      feasibility: schedule.feasibility,
      fit: fit
        ? {
            requested: true,
            achieved: fit.achieved,
            crewsRequired: fit.crews,
            levers: fit.levers,
            residualGapDays: fit.residualGapDays,
            overrunWorkingDays: fit.overrunWorkingDays,
            overrunCalendarDays: fit.overrunCalendarDays,
            criticalPathComposition: fit.criticalPathComposition,
            crewsSearchedUpTo: fit.maxCrewsSearched,
            attempts: fit.attempts,
            explanation: fit.explanation,
          }
        : { requested: false },
    });
  } catch (err) {
    return handleError(err);
  }
}
