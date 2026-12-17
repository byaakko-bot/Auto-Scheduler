"use client";

import { useState } from "react";
import { Card, Empty, ErrorState, Loading, useRemote } from "./RemoteData";

interface Baseline {
  id: string;
  name: string;
  status: string;
  approvedAt: string | null;
  approvedBy: string | null;
  notes: string | null;
  createdAt: string;
  taskCount: number;
}

interface Variance {
  summary?: {
    tasksCompared?: number;
    tasksSlipped?: number;
    worstSlipDays?: number;
    projectFinishVarianceDays?: number;
  };
  tasks?: {
    code: string;
    name?: string;
    durationVarianceDays: number;
    startVarianceDays?: number;
    finishVarianceDays?: number;
  }[];
}

const day = (d?: string | null) => (d ? String(d).slice(0, 10) : "—");

export default function BaselinesPanel({ projectId }: { projectId: string }) {
  const url = `/api/projects/${projectId}/baselines`;
  const { data, error, loading, reload } = useRemote<Baseline[]>(url);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [variance, setVariance] = useState<Variance | null>(null);
  const [varianceError, setVarianceError] = useState<string | null>(null);

  const capture = async () => {
    setBusy(true);
    setActionError(null);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: `Baseline ${new Date().toISOString().slice(0, 10)}`,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error ?? "Could not capture a baseline");
      await reload();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Could not capture a baseline");
    } finally {
      setBusy(false);
    }
  };

  const setApproval = async (id: string, approve: boolean) => {
    setBusy(true);
    setActionError(null);
    try {
      const res = await fetch(`${url}/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approve }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          body?.error ??
            (approve
              ? "Could not approve the baseline"
              : "Could not withdraw the approval")
        );
      }
      await reload();
    } catch (e) {
      setActionError(
        e instanceof Error ? e.message : "Could not change the approval"
      );
    } finally {
      setBusy(false);
    }
  };

  const showVariance = async (id: string) => {
    if (open === id) {
      setOpen(null);
      return;
    }
    setOpen(id);
    setVariance(null);
    setVarianceError(null);
    try {
      const res = await fetch(`${url}/${id}/variance`, { cache: "no-store" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error ?? "Could not load the variance");
      setVariance(body);
    } catch (e) {
      setVarianceError(e instanceof Error ? e.message : "Could not load the variance");
    }
  };

  if (loading) return <Loading what="the baselines" />;
  if (error) return <ErrorState message={error} onRetry={reload} />;

  const list = data ?? [];

  return (
    <div className="space-y-4">
      {actionError && <ErrorState message={actionError} />}

      {list.length === 0 ? (
        <div className="space-y-3">
          <Empty
            title="No baseline yet"
            hint="A baseline freezes the programme as it stands. Until one exists the schedule can drift without anything registering as slippage. Capture one, then approve it — Why late measures against the approved baseline."
          />
          <button
            type="button"
            onClick={capture}
            disabled={busy}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {busy ? "Capturing…" : "Capture the current schedule"}
          </button>
        </div>
      ) : (
        <>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={capture}
              disabled={busy}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {busy ? "Capturing…" : "Capture a new baseline"}
            </button>
          </div>

          <div className="space-y-2">
            {list.map((b) => (
              <div
                key={b.id}
                className="rounded-xl border border-slate-200 bg-white"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">
                      {b.name}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {b.taskCount} activities · captured {day(b.createdAt)}
                      {b.approvedAt && ` · approved ${day(b.approvedAt)}`}
                      {b.approvedBy && ` by ${b.approvedBy}`}
                    </p>
                    {b.notes && (
                      <p className="mt-1 text-xs text-slate-600">{b.notes}</p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span
                      className={`rounded-full px-2.5 py-1 text-[11px] font-medium uppercase tracking-wide ${
                        b.status === "APPROVED"
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {b.status}
                    </span>
                    <button
                      type="button"
                      onClick={() => setApproval(b.id, b.status !== "APPROVED")}
                      disabled={busy}
                      className="text-xs font-medium text-blue-700 underline disabled:opacity-50"
                    >
                      {b.status === "APPROVED" ? "Withdraw" : "Approve"}
                    </button>
                    <button
                      type="button"
                      onClick={() => showVariance(b.id)}
                      className="text-xs font-medium text-blue-700 underline"
                    >
                      {open === b.id ? "Hide variance" : "Variance"}
                    </button>
                  </div>
                </div>

                {open === b.id && (
                  <div className="border-t border-slate-100 bg-slate-50 p-4">
                    {varianceError ? (
                      <ErrorState message={varianceError} />
                    ) : !variance ? (
                      <p className="text-sm text-slate-500">
                        Comparing with the live schedule…
                      </p>
                    ) : (
                      <VarianceView variance={variance} />
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function VarianceView({ variance }: { variance: Variance }) {
  const slipped = (variance.tasks ?? [])
    .filter((t) => (t.finishVarianceDays ?? t.durationVarianceDays) !== 0)
    .sort(
      (a, b) =>
        Math.abs(b.finishVarianceDays ?? b.durationVarianceDays) -
        Math.abs(a.finishVarianceDays ?? a.durationVarianceDays)
    )
    .slice(0, 12);

  if (slipped.length === 0) {
    return (
      <p className="text-sm text-slate-600">
        Nothing has moved since this baseline was taken.
      </p>
    );
  }

  return (
    <Card title="Biggest movers" subtitle="Against this baseline">
      <ul className="divide-y divide-slate-100">
        {slipped.map((t) => {
          const delta = t.finishVarianceDays ?? t.durationVarianceDays;
          return (
            <li key={t.code} className="flex items-center gap-3 py-1.5">
              <span className="w-24 shrink-0 font-mono text-xs text-slate-500">
                {t.code}
              </span>
              <span className="flex-1 truncate text-sm text-slate-800">
                {t.name ?? t.code}
              </span>
              <span
                className={`shrink-0 text-sm font-medium tabular-nums ${
                  delta > 0 ? "text-rose-700" : "text-emerald-700"
                }`}
              >
                {delta > 0 ? "+" : ""}
                {delta} d
              </span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
