import { db } from "./prisma";
import { projectHolidays } from "@/engine/weather";
import type {
  ExportLink,
  ExportProject,
  ExportTask,
} from "@/engine/exporters/msproject";

/**
 * The saved schedule, in the shape both exporters want.
 *
 * Read from the database rather than regenerated, so an export is of what the
 * planner is looking at - manual edits included - and not of what the engine
 * would produce if asked again. That is the whole promise of an export.
 */
export async function loadForExport(projectId: string): Promise<{
  project: ExportProject;
  tasks: ExportTask[];
  links: ExportLink[];
} | null> {
  const project = await db.project.findUnique({ where: { id: projectId } });
  if (!project) return null;

  const [tasks, deps, storedHolidays] = await Promise.all([
    db.task.findMany({
      where: { projectId },
      orderBy: [{ sortOrder: "asc" }, { plannedStartDate: "asc" }],
    }),
    db.dependency.findMany({
      where: { predecessor: { projectId } },
      include: {
        predecessor: { select: { code: true } },
        successor: { select: { code: true } },
      },
    }),
    db.publicHoliday.findMany({ where: { projectId } }),
  ]);

  return {
    project: {
      name: project.name,
      code: project.code,
      startDate: project.startDate,
      workingDaysPerWeek: project.workingDaysPerWeek,
      workingHoursPerDay: project.workingHoursPerDay,
      // The same calendar the schedule was built on, so Project does not
      // reschedule the dates the moment the file is opened.
      holidays: projectHolidays(
        storedHolidays.map((h) => h.date),
        project.country,
        project.startDate.getUTCFullYear()
      ),
    },
    tasks: tasks.map((t) => ({
      code: t.code,
      name: t.name,
      phase: t.phase,
      plannedStartDate: t.plannedStartDate,
      plannedEndDate: t.plannedEndDate,
      durationDays: t.durationDays,
      isMilestone: t.isMilestone,
      isCritical: t.isCritical,
      floatDays: t.floatDays,
      freeFloatDays: t.freeFloatDays,
      progressPct: t.progressPct,
      quantity: t.quantity,
      quantityUnit: t.quantityUnit,
      durationBasis: t.durationBasis,
      weatherDelayDays: t.weatherDelayDays,
      locationId: t.locationId,
      locationLabel: t.locationLabel,
      sortOrder: t.sortOrder,
    })),
    links: deps.map((d) => ({
      predecessorCode: d.predecessor.code,
      successorCode: d.successor.code,
      type: d.type,
      lagDays: d.lagDays,
    })),
  };
}

/** A filename that survives being emailed around. */
export function exportFilename(code: string, extension: string): string {
  const safe = code.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "");
  const day = new Date().toISOString().slice(0, 10);
  return `${safe || "schedule"}-${day}.${extension}`;
}
