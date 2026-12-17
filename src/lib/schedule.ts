import { db } from "./prisma";
import { buildCalendar, type WorkingCalendar } from "@/engine/calendarEngine";
import type { DependencyType, ScheduleNode } from "@/engine/types";
import {
  persistablePatch,
  toScheduleNodes,
  type NetworkTaskRow,
} from "@/engine/networkFromTasks";
import { projectHolidays } from "@/engine/weather";

export interface LoadedNetwork {
  project: NonNullable<Awaited<ReturnType<typeof db.project.findUnique>>>;
  nodes: ScheduleNode[];
  calendar: WorkingCalendar;
  /** Activity code -> task id, for writing results back. */
  codeToId: Map<string, string>;
  /** Activity code -> stored weather allowance, to take back out on write. */
  weatherByCode: Map<string, number>;
  tasks: Awaited<ReturnType<typeof db.task.findMany>>;
}

/**
 * Rebuilds the CPM network from stored tasks and dependencies so the engine
 * can be re-run against live data. Durations and logic come from the database,
 * never from a regenerated template — regenerating would discard any manual
 * edits a planner has made.
 */
export async function loadNetwork(
  projectId: string
): Promise<LoadedNetwork | null> {
  const project = await db.project.findUnique({ where: { id: projectId } });
  if (!project) return null;

  const [tasks, deps, storedHolidays] = await Promise.all([
    db.task.findMany({ where: { projectId }, orderBy: { sortOrder: "asc" } }),
    db.dependency.findMany({
      where: { predecessor: { projectId } },
      include: {
        predecessor: { select: { code: true } },
        successor: { select: { code: true } },
      },
    }),
    db.publicHoliday.findMany({ where: { projectId } }),
  ]);

  // Same calendar the generator used: stored rows plus the country's known
  // fixed-date holidays. If these two disagreed, a re-solve would move dates
  // the user never changed.
  const holidays = projectHolidays(
    storedHolidays.map((h) => h.date),
    project.country,
    project.startDate.getUTCFullYear()
  );

  const predecessorsOf = new Map<
    string,
    { taskId: string; type: DependencyType; lag: number }[]
  >();
  for (const t of tasks) predecessorsOf.set(t.code, []);
  for (const d of deps) {
    predecessorsOf.get(d.successor.code)?.push({
      taskId: d.predecessor.code,
      type: d.type as DependencyType,
      lag: d.lagDays,
    });
  }

  const calendar = buildCalendar(project.workingDaysPerWeek, holidays, {
    hoursPerDay: project.workingHoursPerDay,
  });

  // Rebuilding the network is pure and lives in the engine, so the stored
  // constraint dates and weather allowances are put back the same way
  // wherever a re-solve happens.
  const nodes = toScheduleNodes(
    tasks as unknown as NetworkTaskRow[],
    predecessorsOf,
    project.startDate,
    calendar
  );

  return {
    project,
    nodes,
    calendar,
    codeToId: new Map(tasks.map((t) => [t.code, t.id])),
    weatherByCode: new Map(
      tasks.map((t) => [t.code, t.weatherDelayDays ?? 0])
    ),
    tasks,
  };
}

export { persistablePatch };
