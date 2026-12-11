"use client";

import { useState } from "react";
import { Card, Empty, ErrorState, Loading, Stat, useRemote } from "./RemoteData";

interface Pkg {
  code: string;
  material?: string;
  status?: string;
  totalLeadDays?: number;
  bufferDays?: number;
  latestOrderDate?: string;
  requiredOnSiteDate?: string;
  consumingActivityCode?: string;
  consumingActivityName?: string;
  consumingActivityFloat?: number;
  projectImpactDays?: number;
  slipDays?: number;
  risk?: string;
  explanation?: string;
}

interface Payload {
  packages: Pkg[];
  summary: {
    total: number;
    worstProjectImpactDays: number;
    atRiskCount: number;
    notOrderedCount: number;
    overdueOrderCount: number;
  };
  message?: string;
}

const day = (d?: string | null) => (d ? String(d).slice(0, 10) : "—");

export default function ProcurementPanel({ projectId }: { projectId: string }) {
  const url = `/api/projects/${projectId}/procurement`;
  const { data, error, loading, reload } = useRemote<Payload>(url);
  const [seeding, setSeeding] = useState(false);
  const [seedError, setSeedError] = useState<string | null>(null);

  const seed = async () => {
    setSeeding(true);
    setSeedError(null);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error ?? "Could not create packages");
      await reload();
    } catch (e) {
      setSeedError(e instanceof Error ? e.message : "Could not create packages");
    } finally {
      setSeeding(false);
    }
  };

  if (loading) return <Loading what="the procurement position" />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return null;

  if (data.packages.length === 0) {
    return (
      <div className="space-y-3">
        <Empty
          title="No procurement packages yet"
          hint="Long-lead items are derived from the schedule's own procurement activities — the dates they have to be ordered by come from when the work that consumes them starts."
        />
        {seedError && <ErrorState message={seedError} />}
        <button
          type="button"
          onClick={seed}
          disabled={seeding}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {seeding ? "Creating…" : "Create packages from the schedule"}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-4">
        <Stat label="Packages" value={data.summary.total} />
        <Stat
          label="At risk"
          value={data.summary.atRiskCount}
          tone={data.summary.atRiskCount > 0 ? "warn" : "good"}
        />
        <Stat
          label="Order date passed"
          value={data.summary.overdueOrderCount}
          tone={data.summary.overdueOrderCount > 0 ? "bad" : "good"}
        />
        <Stat
          label="Worst impact"
          value={`${data.summary.worstProjectImpactDays} d`}
          tone={data.summary.worstProjectImpactDays > 0 ? "bad" : "good"}
          hint="If that package slips one more day"
        />
      </div>

      <Card title="Packages" subtitle="Soonest order date first">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-xs uppercase tracking-wide text-slate-500">
              <tr className="border-b border-slate-100">
                <th className="py-2 text-left font-medium">Package</th>
                <th className="py-2 text-right font-medium">Lead + buffer</th>
                <th className="py-2 text-right font-medium">Order by</th>
                <th className="py-2 text-right font-medium">Needed</th>
                <th className="py-2 text-right font-medium">Float</th>
                <th className="py-2 text-right font-medium">Impact</th>
                <th className="py-2 text-right font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.packages.map((p) => (
                <tr
                  key={p.code}
                  className={
                    p.risk === "HIGH" || (p.slipDays ?? 0) > 0
                      ? "bg-amber-50"
                      : undefined
                  }
                >
                  <td className="py-2 pr-3">
                    <span className="font-medium text-slate-900">
                      {p.material ?? p.code}
                    </span>
                    <span className="ml-2 font-mono text-[11px] text-slate-400">
                      {p.code}
                    </span>
                    {p.consumingActivityName && (
                      <span className="mt-0.5 block text-xs text-slate-500">
                        for {p.consumingActivityName}
                      </span>
                    )}
                    {p.explanation && (
                      <span className="mt-0.5 block text-xs leading-snug text-slate-500">
                        {p.explanation}
                      </span>
                    )}
                  </td>
                  <td className="py-2 text-right tabular-nums text-slate-600">
                    {p.totalLeadDays != null
                      ? `${p.totalLeadDays}${p.bufferDays ? ` +${p.bufferDays}` : ""}`
                      : "—"}
                  </td>
                  <td className="py-2 text-right tabular-nums text-slate-600">
                    {day(p.latestOrderDate)}
                  </td>
                  <td className="py-2 text-right tabular-nums text-slate-600">
                    {day(p.requiredOnSiteDate)}
                  </td>
                  <td className="py-2 text-right tabular-nums text-slate-600">
                    {p.consumingActivityFloat ?? "—"}
                  </td>
                  <td
                    className={`py-2 text-right tabular-nums ${
                      (p.projectImpactDays ?? 0) > 0
                        ? "font-medium text-rose-700"
                        : "text-slate-400"
                    }`}
                  >
                    {p.projectImpactDays ?? 0} d
                  </td>
                  <td className="py-2 text-right text-xs text-slate-500">
                    {p.status ?? "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <p className="text-xs leading-relaxed text-slate-500">
        An order-by date is the activity&apos;s start less the lead time, so it
        moves whenever the schedule does. Impact is what one more day of delay
        costs the finish date — zero means the package is sitting on float.
      </p>
    </div>
  );
}
