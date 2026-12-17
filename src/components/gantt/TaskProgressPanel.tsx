"use client";

import { useState } from "react";
import { Loader2, X } from "lucide-react";
import type { GanttTask } from "@/engine/ganttSerializer";
import { formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/Button";

/**
 * Recording what happened to one activity.
 *
 * The engine has always been able to reschedule from a progress state -
 * reforecast pins completed work to its actual dates and runs the rest from
 * the data date - but nothing in the product ever wrote the columns it reads,
 * so it ran on an empty update set and reported every project as 0% and
 * unstarted. This is the way in.
 */

const STATUSES = [
  "NOT_STARTED",
  "IN_PROGRESS",
  "COMPLETED",
  "DELAYED",
  "ON_HOLD",
  "CANCELLED",
] as const;

const label = (s: string) =>
  s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " ");

/** An ISO timestamp as the yyyy-mm-dd a date input needs. */
const dateValue = (iso?: string | null) => (iso ? iso.slice(0, 10) : "");

/** "" means the field was cleared, which is different from never set. */
const orNull = (v: string) => (v.trim() === "" ? null : v);
const numOrNull = (v: string) => (v.trim() === "" ? null : Number(v));

interface DelayImpact {
  delayAppliedDays?: number;
  projectImpactDays?: number;
  absorbedByFloatDays?: number;
  affectedActivities?: number;
  criticalActivitiesAffected?: number;
  criticalPathChanged?: boolean;
}

export default function TaskProgressPanel({
  projectId,
  task,
  onClose,
  onChanged,
}: {
  projectId: string;
  task: GanttTask;
  onClose: () => void;
  onChanged: () => Promise<void> | void;
}) {
  const [status, setStatus] = useState(task.status ?? "NOT_STARTED");
  const [progressPct, setProgressPct] = useState(String(task.progressPct ?? 0));
  const [actualStart, setActualStart] = useState(dateValue(task.actualStartDate));
  const [actualEnd, setActualEnd] = useState(dateValue(task.actualEndDate));
  const [remaining, setRemaining] = useState(
    task.remainingDurationDays == null ? "" : String(task.remainingDurationDays)
  );
  const [installed, setInstalled] = useState(
    task.actualQuantity == null ? "" : String(task.actualQuantity)
  );

  const [newEnd, setNewEnd] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [impact, setImpact] = useState<DelayImpact | null>(null);

  async function saveProgress() {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const res = await fetch(`/api/projects/${projectId}/tasks/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          progressPct: Number(progressPct || 0),
          actualStartDate: orNull(actualStart),
          actualEndDate: orNull(actualEnd),
          remainingDurationDays: numOrNull(remaining),
          ...(task.quantity != null
            ? { actualQuantity: numOrNull(installed) }
            : {}),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error ?? "Could not save the progress");
      setSaved(true);
      await onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the progress");
    } finally {
      setBusy(false);
    }
  }

  async function applyDelay() {
    if (!newEnd) return;
    setBusy(true);
    setError(null);
    setImpact(null);
    try {
      const res = await fetch(
        `/api/projects/${projectId}/tasks/${task.id}/delay`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            newEndDate: new Date(newEnd).toISOString(),
            reason: `Finish moved to ${newEnd} from the schedule view`,
          }),
        }
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error ?? "Could not apply the delay");
      // The route reports what the slip cost, under `impact`. Throwing it
      // away was why a planner could never see how much the float absorbed.
      setImpact((body?.impact ?? null) as DelayImpact | null);
      setNewEnd("");
      await onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not apply the delay");
    } finally {
      setBusy(false);
    }
  }

  const field =
    "mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm";

  return (
    <div className="absolute right-6 top-16 z-40 max-h-[80vh] w-96 overflow-y-auto rounded-xl border border-border bg-white p-4 shadow-lg">
      <div className="flex items-start justify-between">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900">{task.name}</p>
          <p className="text-xs text-slate-500">
            {task.code} · {task.phase}
          </p>
        </div>
        <button
          onClick={onClose}
          aria-label="Close"
          className="text-slate-400 hover:text-slate-700"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <dl className="mt-3 space-y-1 text-xs text-slate-600">
        <div className="flex justify-between">
          <dt>Planned start</dt>
          <dd>{formatDate(task.start)}</dd>
        </div>
        <div className="flex justify-between">
          <dt>Planned finish</dt>
          <dd>{formatDate(task.end)}</dd>
        </div>
        <div className="flex justify-between">
          <dt>Duration</dt>
          <dd>{task.durationDays} days</dd>
        </div>
        {(task.weatherDelayDays ?? 0) > 0 && (
          <div className="flex justify-between text-amber-700">
            <dt>Cannot work</dt>
            <dd>{task.weatherDelayDays} days</dd>
          </div>
        )}
        <div className="flex justify-between">
          <dt>Float</dt>
          <dd>{task.floatDays} days</dd>
        </div>
        <div className="flex justify-between">
          <dt>Critical</dt>
          <dd>{task.isCritical ? "Yes" : "No"}</dd>
        </div>
      </dl>

      {error && (
        <p className="mt-3 rounded-lg bg-red-50 px-2.5 py-2 text-xs text-red-700">
          {error}
        </p>
      )}

      {!task.isMilestone && (
        <div className="mt-4 border-t border-border pt-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Report progress
          </p>

          <label className="mt-2 block text-xs font-medium text-slate-700">
            Status
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className={field}
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {label(s)}
                </option>
              ))}
            </select>
          </label>

          <div className="mt-2 grid grid-cols-2 gap-2">
            <label className="block text-xs font-medium text-slate-700">
              Complete (%)
              <input
                type="number"
                min={0}
                max={100}
                value={progressPct}
                onChange={(e) => setProgressPct(e.target.value)}
                className={field}
              />
            </label>
            <label className="block text-xs font-medium text-slate-700">
              Days remaining
              <input
                type="number"
                min={0}
                value={remaining}
                onChange={(e) => setRemaining(e.target.value)}
                placeholder="—"
                className={field}
              />
            </label>
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            Days remaining is read first: being half complete does not mean half
            the time is left.
          </p>

          <div className="mt-2 grid grid-cols-2 gap-2">
            <label className="block text-xs font-medium text-slate-700">
              Actual start
              <input
                type="date"
                value={actualStart}
                onChange={(e) => setActualStart(e.target.value)}
                className={field}
              />
            </label>
            <label className="block text-xs font-medium text-slate-700">
              Actual finish
              <input
                type="date"
                value={actualEnd}
                onChange={(e) => setActualEnd(e.target.value)}
                className={field}
              />
            </label>
          </div>

          {task.quantity != null && (
            <label className="mt-2 block text-xs font-medium text-slate-700">
              Installed to date
              {task.quantityUnit ? ` (${task.quantityUnit})` : ""}
              <input
                type="number"
                min={0}
                value={installed}
                onChange={(e) => setInstalled(e.target.value)}
                placeholder={`of ${task.quantity}`}
                className={field}
              />
            </label>
          )}

          <Button
            onClick={saveProgress}
            disabled={busy}
            className="mt-3 w-full"
            size="sm"
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              "Save progress"
            )}
          </Button>
          {saved && (
            <p className="mt-1.5 text-center text-[11px] text-emerald-700">
              Saved. The forecast now reads this.
            </p>
          )}

          <div className="mt-4 border-t border-border pt-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Move the finish
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              Re-solves the network and writes the new dates. This is not a
              simulation.
            </p>
            <input
              type="date"
              value={newEnd}
              onChange={(e) => setNewEnd(e.target.value)}
              className={field}
            />
            <Button
              onClick={applyDelay}
              disabled={busy || !newEnd}
              variant="secondary"
              className="mt-2 w-full"
              size="sm"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                "Apply & cascade"
              )}
            </Button>

            {impact && (
              <dl className="mt-2 space-y-1 rounded-lg bg-slate-50 p-2.5 text-[11px] text-slate-600">
                <div className="flex justify-between">
                  <dt>Delay applied</dt>
                  <dd>{impact.delayAppliedDays ?? 0} days</dd>
                </div>
                <div className="flex justify-between">
                  <dt>Absorbed by float</dt>
                  <dd>{impact.absorbedByFloatDays ?? 0} days</dd>
                </div>
                <div className="flex justify-between font-medium text-slate-900">
                  <dt>Project finish moves</dt>
                  <dd>{impact.projectImpactDays ?? 0} days</dd>
                </div>
                <div className="flex justify-between">
                  <dt>Activities affected</dt>
                  <dd>
                    {impact.affectedActivities ?? 0}
                    {(impact.criticalActivitiesAffected ?? 0) > 0 &&
                      ` (${impact.criticalActivitiesAffected} critical)`}
                  </dd>
                </div>
                {impact.criticalPathChanged && (
                  <p className="pt-0.5 font-medium text-amber-700">
                    The critical path has moved.
                  </p>
                )}
              </dl>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
