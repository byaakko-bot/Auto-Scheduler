/**
 * POST /api/projects/[id]/ai/progress - read a site report into proposals.
 *
 * Nothing is written here. The model reads the report against this project's
 * own activity list and the route returns what it would change, each reading
 * carrying the words it came from. Applying is a separate, deliberate act by
 * the user, through the ordinary task endpoint - so a misreading is something
 * they decline, not something they discover afterwards.
 */

import { db } from "@/lib/prisma";
import { aiConfigured, aiProvider, MissingApiKeyError } from "@/lib/ai/provider";
import {
  readProgressReport,
  ProgressReadFailedError,
} from "@/lib/ai/progressReport";
import { patchForUpdate } from "@/lib/ai/progressMapping";
import type { ReportableActivity } from "@/lib/ai/progressSchema";

export const runtime = "nodejs";
/** A long report against a large network takes a while to read. */
export const maxDuration = 300;
export const dynamic = "force-dynamic";

const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "");

function fail(error: string, status: number) {
  return Response.json({ error }, { status });
}

export async function GET() {
  return Response.json({ available: aiConfigured() });
}

export async function POST(
  req: Request,
  { params }: { params: { id: string } }
) {
  if (!aiConfigured()) {
    return fail(
      "Reading reports is not configured on this server. Enter the progress by hand.",
      503
    );
  }

  try {
    const body = await req.json().catch(() => ({}));
    const narrative: string = (body.narrative ?? "").trim();
    if (!narrative) {
      return fail("Write what happened on site first.", 422);
    }
    if (narrative.length > 8000) {
      return fail("That report is too long to read in one go.", 413);
    }

    const project = await db.project.findUnique({ where: { id: params.id } });
    if (!project) return fail("Project not found", 404);

    const tasks = await db.task.findMany({
      where: { projectId: params.id },
      orderBy: { sortOrder: "asc" },
      select: {
        id: true,
        code: true,
        name: true,
        phase: true,
        plannedStartDate: true,
        plannedEndDate: true,
        durationDays: true,
        status: true,
        progressPct: true,
        remainingDurationDays: true,
      },
    });

    const activities: ReportableActivity[] = tasks.map((t) => ({
      code: t.code,
      name: t.name,
      phase: t.phase,
      plannedStartDate: day(t.plannedStartDate),
      plannedEndDate: day(t.plannedEndDate),
      durationDays: t.durationDays,
      status: t.status,
      progressPct: t.progressPct,
      remainingDurationDays: t.remainingDurationDays,
    }));

    const outcome = await readProgressReport(aiProvider(), {
      narrative,
      activities,
      reportDate: (body.reportDate as string) || day(new Date()),
    });

    const byCode = new Map(activities.map((a) => [a.code, a]));
    const idByCode = new Map(tasks.map((t) => [t.code, t.id]));

    // What each reading would change, worked out here so the browser only
    // ever displays and confirms.
    const proposals = outcome.updates
      .map((u) => {
        const activity = byCode.get(u.code);
        const taskId = idByCode.get(u.code);
        if (!activity || !taskId) return null;
        const patch = patchForUpdate(u, activity);
        if (!patch) return null;
        return {
          taskId,
          code: u.code,
          activityName: activity.name,
          phase: activity.phase,
          confidence: u.confidence,
          source: u.source,
          reasoning: u.reasoning ?? null,
          cause: u.cause === "" ? null : u.cause,
          changes: patch.changes,
          body: patch.body,
        };
      })
      .filter(Boolean);

    const unreadable = outcome.updates.length - proposals.length;

    return Response.json({
      summary: outcome.report.summary,
      proposals,
      unmatched: outcome.report.unmatched,
      openQuestions: outcome.report.openQuestions,
      discarded: [
        ...outcome.discarded,
        ...(unreadable > 0
          ? [
              `${unreadable} reading${unreadable === 1 ? "" : "s"} could not be turned into a change and ${unreadable === 1 ? "was" : "were"} dropped.`,
            ]
          : []),
      ],
      model: outcome.model,
      inputTokens: outcome.inputTokens,
      outputTokens: outcome.outputTokens,
    });
  } catch (err) {
    if (err instanceof MissingApiKeyError) return fail(err.message, 503);
    if (err instanceof ProgressReadFailedError) return fail(err.message, 422);
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("[ai/progress] error:", message);
    return fail(message, 500);
  }
}
