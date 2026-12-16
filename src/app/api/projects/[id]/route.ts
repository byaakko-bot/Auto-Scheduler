import { db } from "@/lib/prisma";
import { fail, handleError, ok } from "@/lib/api";
import { Prisma } from "@prisma/client";
import { updateProjectSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const project = await db.project.findUnique({
      where: { id: params.id },
      include: {
        company: true,
        _count: {
          select: { tasks: true, milestones: true, risks: true, workPackages: true },
        },
      },
    });
    if (!project) return fail("Project not found", 404);
    return ok(project);
  } catch (err) {
    return handleError(err);
  }
}

/** Fields that change what the engine produces, so editing them stales the schedule. */
const SCHEDULE_DRIVING = new Set([
  "buildingType",
  "constructionMethod",
  "totalAreaSqm",
  "numberOfFloors",
  "numberOfUnits",
  "numberOfBasements",
  "numberOfBuildings",
  "perLocation",
  "winterMeasures",
  "moduleCount",
  // Resourcing drives durations as directly as geometry does: crews divide
  // quantity-driven work, the consent period is a duration in itself, and a
  // stated rate replaces a library one.
  "crewSize",
  "crewsPerTrade",
  "permitWeeks",
  "productivityOverrides",
  "startDate",
  "targetEndDate",
  "workingDaysPerWeek",
  "workingHoursPerDay",
  "designComplete",
  "permitsObtained",
  "procurementPlaced",
]);

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v) && !(v instanceof Date);
}

/** Key order is not meaningful in a rate map, so it must not read as a change. */
function stableJson(v: unknown): string {
  if (!isPlainObject(v)) return JSON.stringify(v ?? null);
  const keys = Object.keys(v).sort();
  return JSON.stringify(keys.map((k) => [k, v[k]]));
}

export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const before = await db.project.findUnique({ where: { id: params.id } });
    if (!before) return fail("Project not found", 404);

    const input = updateProjectSchema.parse(await req.json());

    // Clients typically submit the whole form, so "supplied" is not the same
    // as "changed". Compare against stored values and keep only genuine
    // differences, otherwise every save would report every field as edited and
    // mark the schedule stale for no reason.
    const current = before as unknown as Record<string, unknown>;
    const sameAsStored = (key: string, value: unknown): boolean => {
      const stored = current[key];
      if (value instanceof Date || stored instanceof Date) {
        const a = value instanceof Date ? value.getTime() : null;
        const b = stored instanceof Date ? stored.getTime() : null;
        return a === b;
      }
      // The productivity map is an object, and === would call it changed on
      // every save, marking the schedule stale for nothing.
      if (isPlainObject(value) || isPlainObject(stored)) {
        return stableJson(stored) === stableJson(value);
      }
      // Treat "" and null as equivalent for optional text fields.
      const norm = (v: unknown) => (v === "" || v === null ? null : v);
      return norm(stored) === norm(value);
    };

    const data: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(input)) {
      if (value === undefined) continue;

      let next: unknown;
      if (key === "startDate" && typeof value === "string") {
        next = new Date(value);
      } else if (key === "targetEndDate") {
        next = value ? new Date(value as string) : null;
      } else {
        next = value;
      }

      if (sameAsStored(key, next)) continue;
      data[key] = next;
    }

    if (Object.keys(data).length === 0) {
      return ok({
        project: before,
        scheduleStale: false,
        staleBecause: [],
        message: "No changes to save.",
      });
    }

    // Validate against the effective values: only changed fields are present
    // in `data`, so an unchanged start date still has to be honoured.
    const effectiveStart = (data.startDate as Date) ?? before.startDate;
    const effectiveTarget =
      "targetEndDate" in data
        ? (data.targetEndDate as Date | null)
        : before.targetEndDate;

    if (effectiveTarget && effectiveStart && effectiveTarget <= effectiveStart) {
      return fail("Target end date must be after the start date", 422);
    }

    // The stored fit verdict describes the inputs it was computed from, and it
    // carries its OWN targetEndDate and forecast date. Editing a driving field
    // leaves it asserting a conclusion about a project that no longer exists -
    // worst of all a green "this programme holds your completion date" over a
    // target that has since been pulled three months earlier. The route already
    // knows exactly which fields do that; it just never acted on it.
    const stales = Object.keys(data).filter((k) => SCHEDULE_DRIVING.has(k));
    if (stales.length > 0) data.fitSummary = Prisma.DbNull;

    const project = await db.project.update({
      where: { id: params.id },
      data,
    });

    // §45 — record what changed, from what, to what.
    const changed = Object.keys(data);
    await db.auditLog.create({
      data: {
        projectId: params.id,
        action: "UPDATE",
        entity: "Project",
        entityId: params.id,
        field: changed.join(","),
        oldValue: JSON.stringify(
          Object.fromEntries(
            changed.map((k) => [k, (before as Record<string, unknown>)[k]])
          )
        ),
        newValue: JSON.stringify(data),
        reason: "Project edited",
      },
    });

    // Editing an input the engine reads leaves the stored schedule describing
    // a project that no longer exists. Say so rather than silently diverging.
    const touchedDrivers = changed.filter((k) => SCHEDULE_DRIVING.has(k));
    const taskCount = await db.task.count({ where: { projectId: params.id } });

    return ok({
      project,
      scheduleStale: touchedDrivers.length > 0 && taskCount > 0,
      staleBecause: touchedDrivers,
      message:
        touchedDrivers.length > 0 && taskCount > 0
          ? `Changed ${touchedDrivers.join(", ")}. The existing schedule was built ` +
            `from the previous values — regenerate it to reflect this change.`
          : undefined,
    });
  } catch (err) {
    return handleError(err);
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: { id: string } }
) {
  try {
    await db.project.delete({ where: { id: params.id } });
    return ok({ deleted: true });
  } catch (err) {
    return handleError(err);
  }
}
