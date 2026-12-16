import { formatDate, titleCase } from "@/lib/utils";
import { escalationsOf, isVerdictStale } from "@/lib/fitVerdict";

/**
 * What the fit search concluded, shown above the programme it produced.
 *
 * The verdict used to be computed on every generate and thrown away: three
 * entry points called the route, none read anything back but the error string,
 * and the feasibility report had no reader anywhere in the app. So a planner
 * saw a Gantt that quietly finished four months after their target and nothing
 * said so.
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
  /** What the planner had already set, so escalation is tellable from resourcing. */
  baseline?: { crews: number; workingDaysPerWeek: number };
  overrunWorkingDays: number;
  overrunCalendarDays: number;
  criticalPathComposition: Composition[];
  explanation: string;
  targetEndDate: string | null;
  forecastEndDate: string;
  computedAt?: string;
};

/** Plain words for what a day on the critical path was spent on. */
const REASON_LABEL: Record<string, string> = {
  CURE: "Concrete curing and strength gain",
  STATUTORY: "Statutory consents and design approval",
  OFF_SITE_LEAD: "Off-site manufacture and delivery",
  FIXED_PERIOD: "Inspections, commissioning and handover",
  WEATHER: "Cold-weather working and stand-downs",
  SEQUENCING: "Specified waits between trades",
  LABOUR: "Work on site",
};

/**
 * The ones more crews and more heat cannot shorten.
 *
 * Mirrors IMMOVABLE_REASONS in src/engine/fit.ts. FIXED_PERIOD belongs here:
 * the engine writes "not quantity based" into those activities' own basis,
 * which is exactly a statement that no crew count touches them.
 */
const IMMOVABLE = new Set([
  "CURE",
  "STATUTORY",
  "OFF_SITE_LEAD",
  "FIXED_PERIOD",
]);

export function ScheduleFitSummary({
  fit,
  currentTargetEndDate,
}: {
  fit: FitSummary;
  /**
   * The project's target as it stands NOW. The verdict carries the target it
   * was computed against, so the two can be compared - without that check a
   * green "holds your completion date" survived the date being pulled three
   * months earlier, and kept asserting it until someone regenerated.
   */
  currentTargetEndDate: Date | null;
}) {
  const { achieved, levers, criticalPathComposition: composition } = fit;
  const stale = isVerdictStale(fit.targetEndDate, currentTargetEndDate);

  // An ESCALATION is something the search added to what the planner had
  // already set. Comparing against absolute thresholds instead reported a
  // six-day week the planner already worked, and the planner's own crew count,
  // as measures the date needed.
  const escalations = escalationsOf(levers, fit.baseline);

  const total = composition.reduce((n, c) => n + c.days, 0);

  if (stale) {
    return (
      <section className="mb-6 rounded-lg border border-slate-200 bg-slate-50 p-4">
        <h3 className="text-sm font-semibold text-slate-900">
          The completion date has changed since this programme was generated
        </h3>
        <p className="mt-1 text-sm text-slate-600">
          This schedule was planned to{" "}
          {fit.targetEndDate ? formatDate(fit.targetEndDate) : "no target date"},
          and the project now targets{" "}
          {currentTargetEndDate
            ? formatDate(currentTargetEndDate)
            : "no date at all"}
          . Regenerate to find out what the new date takes.
        </p>
      </section>
    );
  }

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
            : fit.targetEndDate
              ? `This programme finishes ${fit.overrunCalendarDays} calendar ` +
                `days after your completion date`
              : "This programme has no completion date to hold"}
        </h3>
        <p className="text-xs text-slate-600">
          Target{" "}
          {fit.targetEndDate ? formatDate(fit.targetEndDate) : "not set"} · last
          working day {formatDate(fit.forecastEndDate)}
        </p>
      </div>

      {/*
        Two different things, kept apart. When the date is held these measures
        are what holds it. When it is missed they are only the configuration of
        the best attempt that still missed - this paragraph was gated on the
        measures list alone, so it printed "Holding it takes: 6 crews, winter
        working, a 7-day week" directly beneath a heading saying the programme
        finishes 77 days late, which reads as a recipe that works.
      */}
      {escalations.length > 0 && (
        <p className="mt-2 text-sm text-slate-700">
          <span className="font-medium">
            {achieved
              ? "Holding it takes:"
              : "Even with the most the search could apply —"}
          </span>{" "}
          {escalations.join(", ")}
          {achieved ? "." : " — the date is still missed."}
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

      {!achieved && fit.overrunWorkingDays > 0 && (
        <p className="mt-2 text-sm text-slate-700">
          The overrun is{" "}
          <span className="font-medium">
            {fit.overrunWorkingDays} working days
          </span>{" "}
          ({fit.overrunCalendarDays} calendar days). Nothing here is impossible
          — this is what the work takes once curing, consents and lead times are
          counted honestly.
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
                  {c.days} working days
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
