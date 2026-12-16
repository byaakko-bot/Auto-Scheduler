import { Prisma } from "@prisma/client";
import { db } from "./prisma";

/**
 * Prisma codes that mean the database could not be reached, or does not hold
 * the schema this build expects. None of them mean "the query found nothing",
 * which is the distinction the pages need: an empty portfolio and an
 * unreadable one look identical once the error has been swallowed.
 */
const UNAVAILABLE_CODES = new Set([
  "P1000", // authentication failed
  "P1001", // can't reach database server
  "P1002", // reached the server, timed out
  "P1003", // database does not exist
  "P1008", // operation timed out
  "P1010", // access denied
  "P1017", // server closed the connection
  "P2021", // table does not exist
  "P2022", // column does not exist
]);

export function isDatabaseUnavailable(err: unknown): boolean {
  if (err instanceof Prisma.PrismaClientInitializationError) return true;
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    return UNAVAILABLE_CODES.has(err.code);
  }
  return false;
}

export type DatabaseHealth = { reachable: boolean; detail?: string };

/**
 * Worth calling only once a loader has come back empty, which keeps it off the
 * happy path: it decides whether "nothing here" is an answer about the data or
 * about the connection.
 */
export async function checkDatabase(): Promise<DatabaseHealth> {
  try {
    await db.$queryRaw`SELECT 1`;
    return { reachable: true };
  } catch (err) {
    return {
      reachable: false,
      detail:
        err instanceof Error ? err.message.split("\n")[0] : String(err),
    };
  }
}

// Wraps a DB call so that pages render an empty/fallback state instead of
// crashing when DATABASE_URL is not reachable (e.g. before first setup).
export async function safeDb<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    // Always, not in development alone. Logging only in dev is how a preview
    // deployment with no DATABASE_URL served a confident "No projects yet"
    // over a database holding four of them, leaving no trace anywhere.
    console.error(
      isDatabaseUnavailable(err)
        ? "[data] database unavailable, serving a fallback:"
        : "[data] query failed, serving a fallback:",
      message
    );
    return fallback;
  }
}

export async function getProjects() {
  return safeDb(
    () =>
      db.project.findMany({
        orderBy: { createdAt: "desc" },
        include: {
          company: true,
          _count: { select: { tasks: true, risks: true, milestones: true } },
        },
      }),
    []
  );
}

export async function getProject(id: string) {
  return safeDb(
    () =>
      db.project.findUnique({
        where: { id },
        include: { company: true },
      }),
    null
  );
}

export async function getProjectScheduleData(projectId: string) {
  return safeDb(
    async () => {
      const tasks = await db.task.findMany({
        where: { projectId },
        orderBy: { sortOrder: "asc" },
      });
      const deps = await db.dependency.findMany({
        where: {
          predecessor: { projectId },
        },
        include: {
          predecessor: { select: { code: true } },
          successor: { select: { code: true } },
        },
      });
      // The fit verdict is read alongside the tasks it describes, so the page
      // can say whether the target date is held rather than leaving the reader
      // to compare two dates themselves.
      const project = await db.project.findUnique({
        where: { id: projectId },
        select: { fitSummary: true, targetEndDate: true },
      });
      return {
        tasks,
        deps,
        fit: project?.fitSummary ?? null,
        // The project's CURRENT target, so the page can tell whether the stored
        // verdict still describes it. The loader selected this and then threw it
        // away, which is how a green "holds your completion date" survived the
        // date being pulled three months earlier.
        targetEndDate: project?.targetEndDate ?? null,
      };
    },
    { tasks: [], deps: [], fit: null, targetEndDate: null }
  );
}

export async function getRaciData(projectId: string) {
  return safeDb(
    async () => {
      const parties = await db.projectParty.findMany({
        where: { projectId },
        include: { party: true },
      });
      const tasks = await db.task.findMany({
        where: { projectId },
        orderBy: { sortOrder: "asc" },
        include: { raciAssignments: true },
      });
      return {
        parties: parties.map((pp) => ({
          id: pp.party.id,
          name: pp.party.name,
          type: pp.party.type as string,
        })),
        tasks: tasks.map((t) => ({
          id: t.id,
          code: t.code,
          name: t.name,
          phase: t.phase,
          isMilestone: t.isMilestone,
          raci: t.raciAssignments.map((r) => ({
            partyId: r.partyId,
            raciRole: r.raciRole as string,
          })),
        })),
      };
    },
    { parties: [], tasks: [] }
  );
}

export async function getDashboardData(projectId: string) {
  return safeDb(
    async () => {
      const [project, tasks, milestones, risks] = await Promise.all([
        db.project.findUnique({ where: { id: projectId }, include: { company: true } }),
        db.task.findMany({ where: { projectId }, orderBy: { sortOrder: "asc" } }),
        db.milestone.findMany({ where: { projectId }, orderBy: { plannedDate: "asc" } }),
        db.risk.findMany({ where: { projectId }, orderBy: { riskScore: "desc" } }),
      ]);
      return { project, tasks, milestones, risks };
    },
    { project: null, tasks: [], milestones: [], risks: [] }
  );
}
