"use client";

import { useEffect, useState } from "react";
import { Empty, ErrorState, Loading, Stat, useRemote } from "./RemoteData";

interface Scenario {
  id: string;
  name: string;
  description: string | null;
  changeCount: number;
  finishShiftDays: number | null;
  isFeasible: boolean | null;
  evaluatedAt: string | null;
  createdAt: string;
}

interface TaskOption {
  code: string;
  name: string;
  durationDays: number;
}

const day = (d?: string | null) => (d ? String(d).slice(0, 10) : "—");

const inputCls =
  "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none";

export default function ScenariosPanel({ projectId }: { projectId: string }) {
  const url = `/api/projects/${projectId}/scenarios`;
  const { data, error, loading, reload } = useRemote<Scenario[]>(url);

  const [tasks, setTasks] = useState<TaskOption[]>([]);
  const [name, setName] = useState("");
  const [taskCode, setTaskCode] = useState("");
  const [delta, setDelta] = useState<number>(-5);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [evaluating, setEvaluating] = useState<string | null>(null);

  // The activity list comes from the live schedule: a scenario that names an
  // activity the project does not have is rejected by the API, and picking
  // from a list is better than finding that out after typing a code.
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`/api/projects/${projectId}/schedule`, {
          cache: "no-store",
        });
        const body = await res.json().catch(() => null);
        const list = body?.tasks ?? body?.[0] ?? [];
        if (Array.isArray(list)) {
          setTasks(
            list
              .filter((t: TaskOption & { isMilestone?: boolean }) => !t.isMilestone)
              .map((t: TaskOption) => ({
                code: t.code,
                name: t.name,
                durationDays: t.durationDays,
              }))
          );
        }
      } catch {
        // A missing activity list only costs the dropdown; the rest works.
      }
    })();
  }, [projectId]);

  const create = async () => {
    if (!name.trim() || !taskCode) return;
    setBusy(true);
    setFormError(null);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          description: `${delta > 0 ? "Add" : "Remove"} ${Math.abs(delta)} day(s) on ${taskCode}`,
          changes: [{ kind: "DURATION_DELTA", taskCode, value: delta }],
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error ?? "Could not create the scenario");
      setName("");
      await reload();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Could not create the scenario");
    } finally {
      setBusy(false);
    }
  };

  const evaluate = async (id: string) => {
    setEvaluating(id);
    setFormError(null);
    try {
      const res = await fetch(`${url}/${id}`, { cache: "no-store" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error ?? "Could not evaluate it");
      await reload();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Could not evaluate it");
    } finally {
      setEvaluating(null);
    }
  };

  if (loading) return <Loading what="the scenarios" />;
  if (error) return <ErrorState message={error} onRetry={reload} />;

  const list = data ?? [];

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="text-sm font-semibold text-slate-900">
          Try a change without making it
        </h3>
        <p className="mt-0.5 text-xs text-slate-500">
          Changes are stored against the scenario and never applied to the live
          tasks, so the baseline stays untouched.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto_auto]">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Name
            </label>
            <input
              className={inputCls}
              placeholder="Two extra plastering gangs"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Activity
            </label>
            <select
              className={inputCls}
              value={taskCode}
              onChange={(e) => setTaskCode(e.target.value)}
            >
              <option value="">Choose an activity…</option>
              {tasks.map((t) => (
                <option key={t.code} value={t.code}>
                  {t.code} — {t.name} ({t.durationDays} d)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Change (days)
            </label>
            <input
              type="number"
              className={`${inputCls} w-28`}
              value={delta}
              onChange={(e) => setDelta(Number(e.target.value))}
            />
          </div>
          <div className="flex items-end">
            <button
              type="button"
              onClick={create}
              disabled={busy || !name.trim() || !taskCode}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
            >
              {busy ? "Saving…" : "Create"}
            </button>
          </div>
        </div>
        {formError && (
          <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800">
            {formError}
          </p>
        )}
      </div>

      {list.length === 0 ? (
        <Empty
          title="No scenarios yet"
          hint="A scenario answers 'what would happen if' without touching the programme everyone else is working to."
        />
      ) : (
        <div className="space-y-2">
          {list.map((s) => (
            <div
              key={s.id}
              className="rounded-xl border border-slate-200 bg-white p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">
                    {s.name}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {s.changeCount} change(s) · created {day(s.createdAt)}
                    {s.evaluatedAt && ` · evaluated ${day(s.evaluatedAt)}`}
                  </p>
                  {s.description && (
                    <p className="mt-1 text-xs text-slate-600">
                      {s.description}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-4">
                  {s.finishShiftDays === null ? (
                    <span className="text-xs text-slate-400">
                      Not evaluated
                    </span>
                  ) : (
                    <div className="text-right">
                      <p
                        className={`text-lg font-semibold tabular-nums ${
                          s.finishShiftDays > 0
                            ? "text-rose-700"
                            : s.finishShiftDays < 0
                              ? "text-emerald-700"
                              : "text-slate-500"
                        }`}
                      >
                        {s.finishShiftDays > 0 ? "+" : ""}
                        {s.finishShiftDays} d
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {s.isFeasible === false ? "misses the target" : "on the finish"}
                      </p>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => evaluate(s.id)}
                    disabled={evaluating === s.id}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-slate-900 disabled:opacity-50"
                  >
                    {evaluating === s.id ? "Running…" : "Evaluate"}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
