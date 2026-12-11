"use client";

import { useState } from "react";
import { Card, Empty, ErrorState, Loading, Stat, useRemote } from "./RemoteData";

const SEVERITY_TONE: Record<string, string> = {
  CRITICAL: "border-rose-200 bg-rose-50 text-rose-900",
  WARNING: "border-amber-200 bg-amber-50 text-amber-900",
  INFO: "border-slate-200 bg-slate-50 text-slate-700",
};

const day = (d: string | null | undefined) =>
  d ? String(d).slice(0, 10) : "—";

// ─── Schedule health ──────────────────────────────────────────────────

interface Health {
  score: number;
  grade: string;
  summary: {
    critical: number;
    warnings: number;
    info: number;
    activitiesValidated: number;
    activitiesTotal: number;
    validatedPct: number;
  };
  categories: {
    category: string;
    score: number;
    maxScore: number;
    pointsLost: number;
    findings: string[];
  }[];
  findings: {
    check: string;
    severity: string;
    message: string;
    taskCodes: string[];
    taskNames?: string[];
  }[];
}

function HealthPanel({ projectId }: { projectId: string }) {
  const { data, error, loading, reload } = useRemote<Health>(
    `/api/projects/${projectId}/health`
  );

  if (loading) return <Loading what="the schedule health checks" />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return null;

  const tone =
    data.score >= 90 ? "good" : data.score >= 70 ? "warn" : "bad";

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-4">
        <Stat label="Score" value={`${data.score} / 100`} tone={tone} />
        <Stat label="Grade" value={data.grade} tone={tone} />
        <Stat
          label="Critical"
          value={data.summary.critical}
          tone={data.summary.critical > 0 ? "bad" : "good"}
        />
        <Stat
          label="Warnings"
          value={data.summary.warnings}
          tone={data.summary.warnings > 0 ? "warn" : "good"}
        />
      </div>

      <Card
        title="Where the points went"
        subtitle={`${data.summary.activitiesValidated} of ${data.summary.activitiesTotal} activities checked (${data.summary.validatedPct}%)`}
      >
        <ul className="space-y-2">
          {data.categories.map((c) => (
            <li key={c.category} className="flex items-center gap-3">
              <span className="w-44 shrink-0 text-xs text-slate-600">
                {c.category}
              </span>
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                <span
                  className={`block h-full rounded-full ${
                    c.pointsLost === 0 ? "bg-emerald-500" : "bg-amber-500"
                  }`}
                  style={{
                    width: `${Math.round((c.score / Math.max(c.maxScore, 1)) * 100)}%`,
                  }}
                />
              </span>
              <span className="w-16 shrink-0 text-right text-xs tabular-nums text-slate-500">
                {c.score}/{c.maxScore}
              </span>
            </li>
          ))}
        </ul>
      </Card>

      {data.findings.length === 0 ? (
        <Empty
          title="Nothing to report"
          hint="Every check passed. That is a statement about the logic, not about whether the durations are right."
        />
      ) : (
        <div className="space-y-2">
          {data.findings.map((f, i) => (
            <div
              key={`${f.check}-${i}`}
              className={`rounded-xl border p-4 ${
                SEVERITY_TONE[f.severity] ?? SEVERITY_TONE.INFO
              }`}
            >
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-mono text-xs opacity-70">{f.check}</span>
                <span className="text-[10px] font-semibold uppercase tracking-wide opacity-70">
                  {f.severity}
                </span>
              </div>
              <p className="mt-1 text-sm">{f.message}</p>
              {f.taskNames && f.taskNames.length > 0 && (
                <p className="mt-2 text-xs opacity-80">
                  {f.taskNames.slice(0, 6).join(" · ")}
                  {f.taskCodes.length > 6 &&
                    ` · and ${f.taskCodes.length - 6} more`}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Why late ─────────────────────────────────────────────────────────

interface WhyLate {
  hasBaseline: boolean;
  baselineName: string | null;
  summary: string;
  forecast: {
    forecastDurationWorkingDays: number;
    baselineDurationWorkingDays: number | null;
    forecastFinishDate: string;
    contractFinishDate: string | null;
    daysOverContract: number;
  };
  attribution: {
    forecastDelayDays: number;
    explainedDays: number;
    unexplainedDays: number;
  };
  causes: {
    taskCode: string;
    taskName?: string;
    delayDays: number;
    reason?: string;
    contributionDays?: number;
  }[];
}

function WhyLatePanel({ projectId }: { projectId: string }) {
  const { data, error, loading, reload } = useRemote<WhyLate>(
    `/api/projects/${projectId}/why-late`
  );

  if (loading) return <Loading what="what pushed the finish out" />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return null;

  if (!data.hasBaseline) {
    return (
      <Empty
        title="No baseline to compare against"
        hint="Approve a baseline first — without one there is nothing to be late against, only a forecast."
      />
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <p className="text-sm text-slate-800">{data.summary}</p>
      </Card>

      <div className="grid gap-3 sm:grid-cols-4">
        <Stat
          label="Forecast finish"
          value={day(data.forecast.forecastFinishDate)}
        />
        <Stat
          label="Contract finish"
          value={day(data.forecast.contractFinishDate)}
        />
        <Stat
          label="Over contract"
          value={`${data.forecast.daysOverContract} d`}
          tone={data.forecast.daysOverContract > 0 ? "bad" : "good"}
        />
        <Stat
          label="Unexplained"
          value={`${data.attribution.unexplainedDays} d`}
          tone={data.attribution.unexplainedDays > 0 ? "warn" : "good"}
          hint="Slippage no single activity accounts for"
        />
      </div>

      {data.causes.length === 0 ? (
        <Empty title="Nothing is driving a delay" />
      ) : (
        <Card title="What is driving it" subtitle="Largest contribution first">
          <ul className="divide-y divide-slate-100">
            {data.causes.map((c) => (
              <li key={c.taskCode} className="flex gap-3 py-2">
                <span className="w-24 shrink-0 font-mono text-xs text-slate-500">
                  {c.taskCode}
                </span>
                <span className="flex-1 text-sm text-slate-800">
                  {c.taskName ?? c.taskCode}
                  {c.reason && (
                    <span className="mt-0.5 block text-xs text-slate-500">
                      {c.reason}
                    </span>
                  )}
                </span>
                <span className="shrink-0 text-sm font-medium tabular-nums text-rose-700">
                  +{c.contributionDays ?? c.delayDays} d
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

// ─── Forecast ─────────────────────────────────────────────────────────

interface Forecast {
  dataDate: string;
  forecast: {
    forecastFinishDate: string;
    contractFinishDate: string | null;
    forecastDurationWorkingDays: number;
    baselineDurationWorkingDays: number;
    varianceWorkingDays: number;
    isFeasible: boolean;
  };
  progress: {
    plannedPct: number;
    actualPct: number;
    variancePct: number;
    scheduleVarianceDays: number;
  };
  states: Record<string, number>;
}

function ForecastPanel({ projectId }: { projectId: string }) {
  const { data, error, loading, reload } = useRemote<Forecast>(
    `/api/projects/${projectId}/forecast`
  );

  if (loading) return <Loading what="the forecast" />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return null;

  const behind = data.progress.variancePct < 0;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-4">
        <Stat
          label="Forecast finish"
          value={day(data.forecast.forecastFinishDate)}
          tone={data.forecast.isFeasible ? "normal" : "bad"}
        />
        <Stat
          label="Variance"
          value={`${data.forecast.varianceWorkingDays > 0 ? "+" : ""}${data.forecast.varianceWorkingDays} d`}
          tone={data.forecast.varianceWorkingDays > 0 ? "bad" : "good"}
          hint="Against the baseline"
        />
        <Stat
          label="Planned"
          value={`${data.progress.plannedPct}%`}
          hint={`as at ${day(data.dataDate)}`}
        />
        <Stat
          label="Actual"
          value={`${data.progress.actualPct}%`}
          tone={behind ? "bad" : "good"}
          hint={`${behind ? "behind" : "ahead"} by ${Math.abs(data.progress.variancePct)}%`}
        />
      </div>

      <Card title="Where the work stands">
        <div className="flex flex-wrap gap-2">
          {Object.entries(data.states).map(([state, count]) => (
            <span
              key={state}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700"
            >
              {state.toLowerCase().replace(/_/g, " ")}:{" "}
              <strong className="tabular-nums">{count}</strong>
            </span>
          ))}
        </div>
      </Card>
    </div>
  );
}

// ─── Recovery ─────────────────────────────────────────────────────────

interface Recovery {
  situation: {
    forecastDurationWorkingDays: number;
    availableWorkingDays: number;
    shortfallWorkingDays: number;
    contractFinishDate: string | null;
  };
  quantityDrivenActivities: number;
  options: {
    id: string;
    title: string;
    description?: string;
    recoveryDays: number;
    targetActivityNames?: string[];
    cost?: string;
    risk?: string;
  }[];
  bestOption: { id: string; title: string; recoveryDays: number } | null;
  requiresCombination: boolean;
}

function RecoveryPanel({ projectId }: { projectId: string }) {
  const { data, error, loading, reload } = useRemote<Recovery>(
    `/api/projects/${projectId}/recovery`
  );

  if (loading) return <Loading what="the recovery options" />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return null;

  if (data.situation.shortfallWorkingDays <= 0) {
    return (
      <Empty
        title="Nothing to recover"
        hint="The forecast finish is inside the contract date, so no recovery is needed."
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat
          label="Shortfall"
          value={`${data.situation.shortfallWorkingDays} d`}
          tone="bad"
        />
        <Stat
          label="Available"
          value={`${data.situation.availableWorkingDays} d`}
          hint={`to ${day(data.situation.contractFinishDate)}`}
        />
        <Stat
          label="Can be resourced"
          value={data.quantityDrivenActivities}
          hint="Activities driven by a quantity and a rate"
        />
      </div>

      {data.requiresCombination && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          No single option closes the gap. These have to be combined, and
          combining them is not simply additive — two levers often pull on the
          same activities.
        </div>
      )}

      {data.options.length === 0 ? (
        <Empty
          title="No options found"
          hint="Nothing on the critical path can be resourced up — the remaining work is governed by curing or by lead times, which labour cannot compress."
        />
      ) : (
        <div className="space-y-2">
          {data.options.map((o) => (
            <div
              key={o.id}
              className={`rounded-xl border p-4 ${
                data.bestOption?.id === o.id
                  ? "border-emerald-300 bg-emerald-50"
                  : "border-slate-200 bg-white"
              }`}
            >
              <div className="flex items-baseline justify-between gap-3">
                <h4 className="text-sm font-semibold text-slate-900">
                  {o.title}
                </h4>
                <span className="shrink-0 text-sm font-medium tabular-nums text-emerald-700">
                  −{o.recoveryDays} d
                </span>
              </div>
              {o.description && (
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {o.description}
                </p>
              )}
              {o.targetActivityNames && o.targetActivityNames.length > 0 && (
                <p className="mt-2 text-xs text-slate-500">
                  {o.targetActivityNames.slice(0, 5).join(" · ")}
                </p>
              )}
              <div className="mt-2 flex gap-3 text-[11px] text-slate-500">
                {o.cost && <span>Cost: {o.cost}</span>}
                {o.risk && <span>Risk: {o.risk}</span>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Tabs ─────────────────────────────────────────────────────────────

const VIEWS = [
  { id: "health", label: "Schedule health", Panel: HealthPanel },
  { id: "forecast", label: "Forecast", Panel: ForecastPanel },
  { id: "why-late", label: "Why late", Panel: WhyLatePanel },
  { id: "recovery", label: "Recovery", Panel: RecoveryPanel },
] as const;

export default function AnalysisPanels({ projectId }: { projectId: string }) {
  const [view, setView] = useState<(typeof VIEWS)[number]["id"]>("health");
  const Active = VIEWS.find((v) => v.id === view)!.Panel;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
        {VIEWS.map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => setView(v.id)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
              view === v.id
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-500 hover:text-slate-900"
            }`}
          >
            {v.label}
          </button>
        ))}
      </div>
      {/* Keyed so switching views refetches rather than showing stale data. */}
      <Active key={view} projectId={projectId} />
    </div>
  );
}
