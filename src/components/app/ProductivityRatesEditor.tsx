"use client";

import {
  DEFAULT_RATES,
  RATE_GROUP_LABELS,
  RATE_GROUP_ORDER,
} from "@/engine/productivity";

/**
 * Lets a planner restate the library's productivity rates for one project.
 *
 * Keyed on the library's own rate codes, which is the whole point: the form
 * this replaced had seven generic fields — "Masonry m²/day", "Flooring
 * m²/day" — that did not correspond to anything the engine measures. Masonry
 * was offered at 8 m²/day against an AAC panel rate of 80, so a planner who
 * accepted the defaults and pressed save would have added 107 days to the
 * programme without changing a figure.
 *
 * Here every input starts at the library value, so an untouched form states
 * exactly what the engine would have done anyway, and only genuine edits are
 * submitted. Two of the old fields are gone rather than translated:
 * "Structure days/floor" and "MEP rough-in days/floor" are not rates, they
 * are a curing cycle and a guess at a floor, and neither divides a quantity.
 */
export function ProductivityRatesEditor({
  value,
  onChange,
}: {
  /** Only the codes the planner has actually changed. */
  value: Record<string, number>;
  onChange: (next: Record<string, number>) => void;
}) {
  const edited = Object.keys(value).length;

  const setRate = (code: string, raw: string, libraryValue: number) => {
    const next = { ...value };
    const parsed = Number(raw);
    // Back at the library figure, or not a usable number, means no override:
    // an empty map is what "I accept the library" has to serialise to.
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed === libraryValue) {
      delete next[code];
    } else {
      next[code] = parsed;
    }
    onChange(next);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-4">
        <p className="text-xs leading-relaxed text-slate-500">
          Whole-crew output per working day, against the reference crew shown.
          Every figure starts at the library value, so leaving this alone
          changes nothing. Durations are{" "}
          <span className="font-medium">quantity ÷ (rate × crews)</span>, and
          each task shows its own arithmetic.
        </p>
        {edited > 0 && (
          <button
            type="button"
            onClick={() => onChange({})}
            className="shrink-0 text-xs font-medium text-blue-600"
          >
            Reset all {edited} to library
          </button>
        )}
      </div>

      {RATE_GROUP_ORDER.map((group) => {
        const rates = DEFAULT_RATES.filter((r) => r.group === group);
        if (rates.length === 0) return null;
        return (
          <fieldset key={group} className="rounded-lg border border-slate-200 p-4">
            <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
              {RATE_GROUP_LABELS[group]}
            </legend>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {rates.map((rate) => {
                const overridden = value[rate.code] !== undefined;
                return (
                  <label key={rate.code} className="block">
                    <span className="mb-1 flex items-baseline justify-between gap-2">
                      <span className="text-sm font-medium text-slate-700">
                        {rate.name}
                      </span>
                      {overridden && (
                        <button
                          type="button"
                          onClick={() => setRate(rate.code, "", rate.outputPerDay)}
                          className="text-[11px] font-medium text-blue-600"
                        >
                          reset
                        </button>
                      )}
                    </span>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        step="any"
                        className={
                          "w-full rounded-md border px-3 py-2 text-sm " +
                          (overridden
                            ? "border-blue-400 bg-blue-50 font-medium"
                            : "border-slate-300")
                        }
                        value={value[rate.code] ?? rate.outputPerDay}
                        onChange={(e) =>
                          setRate(rate.code, e.target.value, rate.outputPerDay)
                        }
                      />
                      <span className="shrink-0 text-xs text-slate-500">
                        {rate.unit}/day
                      </span>
                    </div>
                    <span className="mt-1 block text-[11px] leading-snug text-slate-400">
                      crew of {rate.crewSize}
                      {overridden ? ` · library ${rate.outputPerDay}` : ""}
                      {rate.source ? ` · ${rate.source}` : ""}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}
