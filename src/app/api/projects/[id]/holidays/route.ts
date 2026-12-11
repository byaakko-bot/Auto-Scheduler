import { db } from "@/lib/prisma";
import { fail, handleError, ok } from "@/lib/api";
import { holidaysForCountry } from "@/engine/weather";
import { z } from "zod";

export const dynamic = "force-dynamic";

// Matches the other project routes: no auth helper exists yet and this phase
// does not touch auth or middleware.
const loadProject = (id: string) =>
  db.project.findUnique({
    where: { id },
    select: { id: true, country: true, startDate: true },
  });

/**
 * Public holidays for a project.
 *
 * The engine has always read these and nothing ever wrote one, so every
 * schedule was built on a calendar with no statutory holidays in it. The
 * generator now falls back to the country's known fixed dates, but a fallback
 * a planner cannot see or correct is not much better than a blank list — so
 * this materialises those dates as real rows they can edit.
 */

const createSchema = z.object({
  date: z.string().min(1),
  name: z.string().min(1).max(120),
});

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/** A date-only UTC value, so a timezone cannot shift a holiday by a day. */
function parseDay(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (!match) return null;
  const [, y, m, d] = match;
  const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function GET(
  _req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const project = await loadProject(params.id);
    if (!project) return fail("Project not found", 404);

    const stored = await db.publicHoliday.findMany({
      where: { projectId: project.id },
      orderBy: { date: "asc" },
    });

    // What the generator would fall back to, so the screen can offer it
    // rather than leaving the user to type fourteen dates a year by hand.
    const startYear = project.startDate.getUTCFullYear();
    const available = holidaysForCountry(project.country, startYear, startYear + 6);
    const storedKeys = new Set(stored.map((h) => isoDay(h.date)));

    return ok({
      holidays: stored.map((h) => ({
        id: h.id,
        date: isoDay(h.date),
        name: h.name,
        source: h.source,
      })),
      // Non-zero means the generator is silently supplying dates the planner
      // has never seen. The screen says so and offers to import them.
      availableFromCountry: available.filter((h) => !storedKeys.has(isoDay(h.date)))
        .length,
      country: project.country,
    });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(
  req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const project = await loadProject(params.id);
    if (!project) return fail("Project not found", 404);

    const body = await req.json().catch(() => ({}));

    // Import the country calendar as editable rows.
    if (body?.action === "importCountry") {
      const startYear = project.startDate.getUTCFullYear();
      const generated = holidaysForCountry(
        project.country,
        startYear,
        startYear + 6
      );
      if (generated.length === 0) {
        return fail(`No holiday calendar is known for ${project.country}`, 400);
      }

      // createMany with skipDuplicates leans on the unique index, so running
      // this twice cannot double the list and will not clobber a date the
      // planner has already entered themselves.
      const result = await db.publicHoliday.createMany({
        data: generated.map((h) => ({
          projectId: project.id,
          date: h.date,
          name: h.name,
          source: "GENERATED",
        })),
        skipDuplicates: true,
      });
      return ok({ imported: result.count });
    }

    const parsed = createSchema.safeParse(body);
    if (!parsed.success) {
      return fail(parsed.error.issues[0]?.message ?? "Invalid holiday", 400);
    }
    const date = parseDay(parsed.data.date);
    if (!date) return fail("Date must be yyyy-mm-dd", 400);

    const created = await db.publicHoliday.upsert({
      where: { projectId_date: { projectId: project.id, date } },
      create: {
        projectId: project.id,
        date,
        name: parsed.data.name,
        source: "ENTERED",
      },
      // Re-entering a date the country calendar supplied makes it the
      // planner's own, which is what naming it again means.
      update: { name: parsed.data.name, source: "ENTERED" },
    });

    return ok(
      { id: created.id, date: isoDay(created.date), name: created.name },
      201
    );
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const project = await loadProject(params.id);
    if (!project) return fail("Project not found", 404);

    const url = new URL(req.url);
    const id = url.searchParams.get("holidayId");
    const all = url.searchParams.get("all");

    if (all === "generated") {
      const result = await db.publicHoliday.deleteMany({
        where: { projectId: project.id, source: "GENERATED" },
      });
      return ok({ deleted: result.count });
    }

    if (!id) return fail("holidayId is required", 400);

    // Scoped by projectId as well as id, so an id from another project
    // cannot delete a row through this route.
    const result = await db.publicHoliday.deleteMany({
      where: { id, projectId: project.id },
    });
    if (result.count === 0) return fail("Holiday not found", 404);

    return ok({ deleted: result.count });
  } catch (error) {
    return handleError(error);
  }
}
