import { db } from "@/lib/prisma";
import { fail, handleError, ok } from "@/lib/api";
import { approvalPatch } from "@/lib/baselineApproval";

/**
 * Approve a baseline, or withdraw an approval.
 *
 * Why-late measures slippage against the most recently approved baseline, so
 * until one is approved it has nothing to compare against and says so.
 */
export async function PATCH(
  req: Request,
  { params }: { params: { id: string; baselineId: string } }
) {
  try {
    const baseline = await db.baseline.findFirst({
      where: { id: params.baselineId, projectId: params.id },
    });
    if (!baseline) return fail("Baseline not found", 404);

    const body = await req.json().catch(() => ({}));
    if (typeof body.approve !== "boolean") {
      return fail("approve must be true or false", 422);
    }

    const patch = approvalPatch(body.approve, body.approvedBy, new Date());
    if (patch.status === baseline.status) {
      // Nothing to record. Re-stamping would move approvedAt for no reason
      // and put a meaningless entry in the audit trail.
      return ok({
        id: baseline.id,
        status: baseline.status,
        approvedAt: baseline.approvedAt,
        approvedBy: baseline.approvedBy,
        unchanged: true,
      });
    }

    const updated = await db.$transaction(async (tx) => {
      const next = await tx.baseline.update({
        where: { id: baseline.id },
        data: patch,
      });

      await tx.auditLog.create({
        data: {
          projectId: params.id,
          action: "UPDATE",
          entity: "Baseline",
          entityId: baseline.id,
          field: "status",
          oldValue: baseline.status,
          newValue: next.status,
          reason:
            body.reason ??
            (patch.status === "APPROVED"
              ? "Baseline approved"
              : "Baseline approval withdrawn"),
        },
      });

      return next;
    });

    return ok({
      id: updated.id,
      status: updated.status,
      approvedAt: updated.approvedAt,
      approvedBy: updated.approvedBy,
      unchanged: false,
    });
  } catch (err) {
    return handleError(err);
  }
}
