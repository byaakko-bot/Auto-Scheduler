import { titleCase } from "@/lib/utils";

/**
 * What the fit search concluded, shown above the programme it produced.
 *
 * The verdict used to be computed on every generate and thrown away: three
 * entry points called the route, none of them read anything back but the error
 * string, and the feasibility report had no reader anywhere in the app. So a
 * planner saw a Gantt that quietly finished four months after their target and
 * nothing said so.
 *
 * It never says a date is impossible. Construction is not impossible; it is
 * late, and dearer, and the honest thing to show is by how much and on account
 * of what.
 */

type Composition = { reason: string; days: number };

export type FitSummary = {
  achieved: boolean;
  levers: {
    crews: number;
    winterMeasures: boolean;
    workingDaysPerWeek: number;
  };
  overrunWorkingDays: number;
  overrunCalendarDays: number;
  criticalPathComposition: Composition[];
  explanation: string;
  targetEndDate: string | null;
  forecastEndDate: string;
};

/** Plain words for what a day on the critical path was spent on. */
const REASON_LABEL: Record<string, string> = {
  CURE: "Concrete curing and strength gain",
  STATUTORY: "Statutory consents and design approval",
  OFF_SITE_LEAD: "Off-site manufacture and delivery",
  WEATHER: "Cold-weather working",
  SEQUENCING: "Specified waits between trades",
  LABOUR: "Work on site",
};

/** The ones more crews and more heat cannot shorten. */
const IMMOVABLE = new Set(["CURE", "STATUTORY", "OFF_SITE_LEAD"]);

function formatDate(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function ScheduleFitSummary({ fit }: { fit: FitSummary }) {
  const { achieved, levers, criticalPathComposition: composition } = fit;
  const measures: string[] = [];
  if (levers.crews > 1) measures.push(`${levers.crews} crews per trade`);
  if (levers.winterMeasures)
    measures.push("winter working under heating and hoarding");
  if (levers.workingDaysPerWeek >= 6)
    measures.push(`a ${levers.workingDaysPerWeek}-day working week`);

  const total = composition.reduce((n, c) => n + c.days, 0);

  return (
    <section
      className={`mb-6 rounded-lg border p-4 ${
        achieved
          ? "border-emerald-200 bg-emerald-50"
          : "border-amber-200 bg-amber-50"
      }`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3
          className={`text-sm font-semibold ${
            achieved ? "text-emerald-900" : "text-amber-900"
          }`}
        >
          {achieved
            ? "This programme holds your completion date"
            : `This programme finishes ${fit.overrunCalendarDays} days after your completion date`}
        </h3>
        <p className="text-xs text-slate-600">
          Target {formatDate(fit.targetEndDate)} · forecast{" "}
          {formatDate(fit.forecastEndDate)}
        </p>
      </div>

      {measures.length > 0 && (
        <p className="mt-2 text-sm text-slate-700">
          <span className="font-medium">Holding it takes:</span>{" "}
          {measures.join(", ")}.
          {levers.winterMeasures && (
            <span className="text-slate-500">
              {" "}
              The time those measures buy is in the programme; their cost in
              fuel, plant and hoarding is not modelled and must be priced
              separately.
            </span>
          )}
        </p>
      )}

      {composition.length > 0 && (
        <div className="mt-3">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Where the {total} working days on the critical path go
          </p>
          <ul className="mt-1.5 space-y-1">
            {composition.map((c) => (
              <li
                key={c.reason}
                className="flex items-baseline justify-between gap-3 text-sm"
              >
                <span className="text-slate-700">
                  {REASON_LABEL[c.reason] ?? titleCase(c.reason)}
                  {IMMOVABLE.has(c.reason) && (
                    <span
                      className="ml-1.5 text-xs text-slate-500"
                      title="Neither more crews nor more heat shortens this"
                    >
                      (fixed)
                    </span>
                  )}
                </span>
                <span className="shrink-0 tabular-nums text-slate-600">
                  {c.days} d
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
