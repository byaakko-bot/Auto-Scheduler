import { db } from "@/lib/prisma";
import { handleError, ok } from "@/lib/api";
import { updateTaskSchema } from "@/lib/validation";
import { taskUpdateData } from "@/lib/taskUpdate";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: Request,
  { params }: { params: { id: string; taskId: string } }
) {
  try {
    const body = await req.json();
    const input = updateTaskSchema.parse(body);

    const data = taskUpdateData(input);

    const before = await db.task.findUnique({ where: { id: params.taskId } });

    const task = await db.task.update({
      where: { id: params.taskId },
      data,
    });

    // Progress edits are exactly the changes a planner needs to trace later.
    if (before) {
      await db.auditLog.create({
        data: {
          projectId: params.id,
          action: "UPDATE",
          entity: "Task",
          entityId: params.taskId,
          field: Object.keys(data).join(","),
          oldValue: JSON.stringify({
            progressPct: before.progressPct,
            actualStartDate: before.actualStartDate,
            actualEndDate: before.actualEndDate,
            remainingDurationDays: before.remainingDurationDays,
            actualQuantity: before.actualQuantity,
          }),
          newValue: JSON.stringify(data),
          reason: input.reason ?? "Progress update",
        },
      });
    }

    return ok(task);
  } catch (err) {
    return handleError(err);
  }
}
