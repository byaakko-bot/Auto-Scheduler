import { db } from "@/lib/prisma";
import { fail, handleError, ok } from "@/lib/api";
import { ScheduleEngine } from "@/engine";
import { DEFAULT_PRODUCTIVITY } from "@/engine/constants";
import { overridesFrom, type RateOverrideMap } from "@/engine/productivity";
import { climateForCity, projectHolidays } from "@/engine/weather";
import { deriveLocations } from "@/engine/locations";
import type { BuildingType, ConstructionMethod } from "@/engine/types";

export const dynamic = "force-dynamic";

/**
 * What crews-per-trade does to the finish date.
 *
 * The question the brief asks - "show how 1, 2 and 3 crews change the finish
 * date" - only has a meaningful answer once the work is scheduled house by
 * house. Before that, more crews only compressed the handful of activities
 * governed by a curing cycle; now a second gang genuinely means two houses at
 * once, and the curve flattens where the shared work takes over.
 *
 * Read-only. Nothing here writes a schedule: it answers a planning question,
 * and the planner decides which answer to generate.
 */

const OPTIONS = [1, 2, 3, 4, 6];

export async function GET(
  req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const project = await db.project.findUnique({ where: { id: params.id } });
    if (!project) return fail("Project not found", 404);

    const url = new URL(req.url);
    const perLocation = url.searchParams.get("perLocation") !== "false";

    const storedHolidays = await db.publicHoliday.findMany({
      where: { projectId: project.id },
    });
    const holidays = projectHolidays(
      storedHolidays.map((h) => h.date),
      project.country,
      project.startDate.getUTCFullYear()
    );

    const baseInputs = {
      totalAreaSqm: project.totalAreaSqm,
      numberOfFloors: project.numberOfFloors,
      numberOfUnits: project.numberOfUnits ?? 1,
      numberOfBasements: project.numberOfBasements,
      numberOfBuildings: project.numberOfBuildings,
      moduleCount: project.moduleCount ?? undefined,
      crewSize: project.crewSize,
      productivityRates: DEFAULT_PRODUCTIVITY,
      productivityOverrides: overridesFrom(
        project.productivityOverrides as RateOverrideMap | null
      ),
      constructionMethod: project.constructionMethod as ConstructionMethod,
      buildingType: project.buildingType as BuildingType,
      startDate: project.startDate,
      workingDaysPerWeek: project.workingDaysPerWeek,
      workingHoursPerDay: project.workingHoursPerDay,
      holidays,
      climate: climateForCity(project.city),
      permitWeeks: project.permitWeeks ?? undefined,
      designComplete: project.designComplete,
      permitsObtained: project.permitsObtained,
      procurementPlaced: project.procurementPlaced,
      perLocation,
    };

    const plan = deriveLocations(baseInputs as never);

    const options = OPTIONS.map((crews) => {
      const schedule = new ScheduleEngine({
        ...baseInputs,
        crews,
      } as never).generate();

      return {
        crews,
        workingDays: schedule.projectDurationWorkingDays,
        finishDate: schedule.projectEndDate.toISOString().slice(0, 10),
        taskCount: schedule.tasks.length,
        // Should always be zero. A number here means the levelling and the
        // capacity model disagree, which the planner deserves to see rather
        // than a quietly wrong date.
        conflicts: schedule.resourceConflicts?.length ?? 0,
      };
    });

    const slowest = options[0];
    const withSaving = options.map((o) => ({
      ...o,
      daysSaved: slowest.workingDays - o.workingDays,
      // Each extra crew buys less than the last once design, permits,
      // procurement and handover start to govern. Worth stating, because the
      // naive reading of the first row is that six crews finish six times
      // sooner.
      savedPerExtraCrew:
        o.crews === slowest.crews
          ? null
          : Math.round(
              (slowest.workingDays - o.workingDays) / (o.crews - slowest.crews)
            ),
    }));

    return ok({
      perLocation,
      locationCount: plan.locations.length,
      locationKind: plan.kind,
      rationale: plan.rationale,
      // A capped project is scheduled on fewer locations than it has, so the
      // finish is optimistic. Say so rather than letting it pass as fact.
      cappedFrom:
        plan.kind !== null && plan.requested > plan.locations.length
          ? plan.requested
          : null,
      options: withSaving,
    });
  } catch (err) {
    return handleError(err);
  }
}
