/**
 * Seasonal working windows and statutory holidays.
 *
 * The climate figures and every temperature threshold in this file are now
 * sourced; they live in `normative.ts` with the document each came from, and
 * are re-exported here so the rest of the engine keeps one import for
 * weather. What remains an assumption is marked as one in `assumptions.ts`.
 *
 * The model changed shape in December 2026. It used to hold one temperature
 * per phase and treat falling below it as a stop, which deleted five months a
 * year from an Astana programme. No published rule works that way, and the
 * output was falsifiable: ЖК «Дармен-1» completed in 17 months spanning two
 * complete Astana winters, and Kazakh housing is commissioned every January.
 * Cold slows this work down; it does not switch it off.
 */

import {
  ALMATY_MONTHLY_MEAN_C,
  ASTANA_MONTHLY_MEAN_C,
  COLD_REGIME,
  coldCureFactor,
  coldMonthFactor,
  type ColdRegime,
} from "./normative";

export {
  ASTANA_MONTHLY_MEAN_C,
  ALMATY_MONTHLY_MEAN_C,
  coldCureFactor,
  coldMonthFactor,
};

export interface Climate {
  name: string;
  monthlyMeanC: number[];
}

export const ASTANA: Climate = {
  name: "Astana, Kazakhstan",
  monthlyMeanC: ASTANA_MONTHLY_MEAN_C,
};

export const ALMATY: Climate = {
  name: "Almaty, Kazakhstan",
  monthlyMeanC: ALMATY_MONTHLY_MEAN_C,
};

/**
 * Activities that keep working in the cold despite their phase.
 *
 * A dry structure is bolted or craned together, not poured, so it is not
 * waiting on anything to cure.
 *
 * The -20 °C figure is NOT sourced and is deliberately left in
 * `assumptions.ts` rather than promoted here. The research found no
 * temperature threshold for dry erection anywhere, and МДС 12-48.2009's
 * "as a rule to -20 °C" governs heated-wire CONCRETING - borrowing it for
 * steel erection would be a misuse of a real citation, which is worse than an
 * admitted guess.
 */
export const COLD_TOLERANT_ACTIVITIES: Record<string, number> = {
  ST1: -20, // frame erection: steel, precast, AAC panels, module setting
  ST2: -20,
  ST4: -20, // inter-module seals, applied dry
};

/**
 * Activities that are wet work even inside an otherwise dry network.
 *
 * A basement wall is in-situ reinforced concrete whatever the frame above it
 * is made of, so it takes its phase's regime rather than the dry-erection
 * tolerance. This used to be expressed by giving F2 an entry of +5 in
 * COLD_TOLERANT_ACTIVITIES, which worked while thresholds were a single
 * number and broke the moment they became a regime: the tolerance path turned
 * that +5 into a hard STOP at +5 °C, so basement walls in a modular or
 * precast job lost their whole winter - reinstating, for exactly one
 * activity, the deleted-season behaviour this model exists to remove.
 */
export const WET_DESPITE_DRY_NETWORK = new Set(["F2"]);

/**
 * How a phase responds to cold: when measures start, how much they cost, and
 * whether there is a temperature below which the work genuinely stops.
 *
 * Earthworks is the one entry still carrying an invented number. No source in
 * the whole sweep gives a temperature threshold for excavating frozen ground,
 * so -5 °C stays an assumption and stays labelled as one.
 *
 * FACADE is deliberately absent. Every German "+5 °C for render and paint"
 * figure traced back to forum material with inconsistent standard references
 * and none survived verification. The defensible rule is a dew-point one -
 * surface at least 3 °C above the ambient dew point - and this engine holds
 * no dew-point data, so it models no facade restriction rather than a
 * plausible-looking one. Recorded as a gap, not quietly filled.
 */
export const UNSOURCED_EARTHWORKS_STOP_C = -5;

export const PHASE_COLD_RESPONSE: Record<string, ColdRegime> = {
  ...COLD_REGIME,
  EARTHWORKS: {
    measuresBelowC: 0,
    measuresFactor: 1.2,
    stopBelowC: UNSOURCED_EARTHWORKS_STOP_C,
    source: "ASSUMPTION - no source found for any earthworks temperature limit",
  },
  // Render, paint and external works keep the stop they always had, at the
  // old +5 °C, and keep it labelled as the assumption it is.
  //
  // This is deliberate restraint. The evidence refuted the German "+5 °C for
  // render and paint" citations, but refuting a citation is not the same as
  // establishing that the work proceeds - and the honest replacement, a
  // dew-point rule, needs dew-point data this engine does not hold. Dropping
  // the restriction outright would have silently made every facade and
  // external-works programme more optimistic on the strength of an absence of
  // evidence. So only the three trades the evidence actually speaks to -
  // concrete, masonry and membranes - changed behaviour.
  FACADE: {
    measuresBelowC: 5,
    measuresFactor: 1.2,
    stopBelowC: 5,
    source:
      "ASSUMPTION - the +5 °C render/paint figures did not verify; the sourced rule is dew-point based (surface >= 3 °C above dew point, Teknos/ISO 12944 lineage) and needs data the engine lacks",
  },
  EXTERNAL_WORKS: {
    measuresBelowC: 5,
    measuresFactor: 1.2,
    stopBelowC: 5,
    source: "ASSUMPTION - no source found for paving, kerbs or planting",
  },
};

/**
 * Lowest mean temperature at which a phase can proceed at all.
 *
 * Retained because the recovery planner and the health checks read it, but it
 * now reports the STOP temperature, not the measures threshold. Most trades
 * have no stop temperature and so are absent: that absence is the fix.
 */
export const PHASE_MIN_TEMP_C: Record<string, number> = Object.fromEntries(
  Object.entries(PHASE_COLD_RESPONSE)
    .filter(([, r]) => r.stopBelowC !== null)
    .map(([phase, r]) => [phase, r.stopBelowC as number])
);

/** How one activity responds to cold, or null where cold is irrelevant. */
export function coldResponseFor(
  activityCode: string,
  phase: string,
  isDryStructure: boolean
): ColdRegime | null {
  if (
    isDryStructure &&
    !WET_DESPITE_DRY_NETWORK.has(activityCode) &&
    activityCode in COLD_TOLERANT_ACTIVITIES
  ) {
    return {
      measuresBelowC: COLD_TOLERANT_ACTIVITIES[activityCode],
      measuresFactor: 1.1,
      stopBelowC: COLD_TOLERANT_ACTIVITIES[activityCode],
      source: "ASSUMPTION - dry erection tolerance, no source found",
    };
  }
  return PHASE_COLD_RESPONSE[phase] ?? null;
}

/**
 * Minimum workable mean temperature for one activity, or null if unaffected.
 *
 * Kept for callers that only need the hard floor. Returns null where the
 * trade has no stop temperature, which now includes concrete.
 */
export function minTempFor(
  activityCode: string,
  phase: string,
  isDryStructure: boolean
): number | null {
  return coldResponseFor(activityCode, phase, isDryStructure)?.stopBelowC ?? null;
}

/** Whether a date falls in a month this activity cannot work in at all. */
export function isWeatherBlocked(
  date: Date,
  minTempC: number,
  climate: Climate
): boolean {
  return climate.monthlyMeanC[date.getUTCMonth()] < minTempC;
}

/**
 * Working days this activity loses across a span, counting a stopped month as
 * a whole day lost and a month under winter measures as the fraction its
 * measures factor implies.
 *
 * This is the difference between the old model and this one. A concrete frame
 * in an Astana January is not idle: it is working at roughly a third of its
 * summer rhythm, under enclosure and heating, and the programme stretches
 * instead of stopping.
 */
export function coldPenaltyDays(
  monthMeansAcrossSpan: number[],
  response: ColdRegime,
  contentDays?: number,
  enclosureC?: number
): number {
  // `contentDays` is the activity's WORK CONTENT - the days of actual work,
  // before any winter allowance. The months are sampled across the ELAPSED
  // span, because that is what decides which months the activity runs
  // through, but the stretch is charged on the content.
  //
  // Charging it on the elapsed span instead charges the winter on top of
  // itself: the engine re-solves with the allowance added, hands the longer
  // span back, and stretches the days the stretch itself created. With
  // (factor - 1) per elapsed day that diverged outright - a 20-day winter
  // frame activity ran 28 -> 68 -> 124 -> 202 -> 311 -> 464 days and stopped
  // only because the pass limit ran out. With (1 - 1/factor) per elapsed day
  // it converges on the right answer, but approaches it from below over about
  // seven passes, and the engine runs six - so the number a planner saw would
  // have depended on the iteration limit.
  //
  // Charging the content directly lands on the same fixed point in one pass:
  // a span of W content days at factor f settles at f x W elapsed days.
  let stoppedDays = 0;
  let factorSum = 0;
  let workableDays = 0;

  // A hard stop is a statement about an UNPROTECTED site. Under winter
  // measures the trade works through the month inside the enclosure and pays
  // the protection factor instead, because heating and hoarding is precisely
  // what the standards prescribe for the season rather than forbidding it.
  // Without this, winterMeasures was a complete no-op for every trade with a
  // stop - earthworks, facade, external works - which are exactly the trades a
  // planner buys heaters and hoarding for: measured, 13 activities still
  // waiting for spring on a project set to work the winter throughout.
  const measuresLiftStops = enclosureC !== undefined;

  for (const mean of monthMeansAcrossSpan) {
    if (
      !measuresLiftStops &&
      response.stopBelowC !== null &&
      mean < response.stopBelowC
    ) {
      stoppedDays += 1; // the whole day is gone
    } else {
      // coldMonthFactor returns 1 where the month costs nothing, so it is
      // asked unconditionally rather than gated on the measures threshold - a
      // cure lengthens from +15 °C down, well before measures begin.
      factorSum += coldMonthFactor(mean, response, enclosureC);
      workableDays += 1;
    }
  }

  if (workableDays === 0) return stoppedDays;

  const meanFactor = factorSum / workableDays;
  // Fall back to the elapsed span only when no content is supplied, which
  // keeps the function usable on its own in tests.
  const content = contentDays ?? workableDays;
  const share = workableDays / monthMeansAcrossSpan.length;
  const stretch = content * share * (meanFactor - 1);
  // Rounded before it reaches the caller's Math.ceil. A factor of exactly 2.4
  // makes (factor - 1) 1.4000000000000001 in binary floating point, so a
  // 20-day activity came to 28.000000000000004 days of penalty and got
  // ceilinged up to 29 - one phantom day per activity, from arithmetic noise
  // rather than from any decision about the weather.
  return stoppedDays + Math.round(stretch * 1e6) / 1e6;
}


/** Months a trade with this stop temperature cannot work, as month indices. */
export function blockedMonths(minTempC: number, climate: Climate): number[] {
  return climate.monthlyMeanC
    .map((mean, month) => (mean < minTempC ? month : -1))
    .filter((m) => m >= 0);
}

/** Months in which a trade works, but only under winter measures. */
export function measuresMonths(response: ColdRegime, climate: Climate): number[] {
  return climate.monthlyMeanC
    .map((mean, month) => {
      const stopped = response.stopBelowC !== null && mean < response.stopBelowC;
      return !stopped && mean < response.measuresBelowC ? month : -1;
    })
    .filter((m) => m >= 0);
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function describeMonths(months: number[]): string {
  if (months.length === 0) return "no months";
  return months.map((m) => MONTH_NAMES[m]).join(", ");
}

export function describeBlockedMonths(
  minTempC: number,
  climate: Climate
): string {
  return describeMonths(blockedMonths(minTempC, climate));
}

// ─────────────────────────────────────────────────────────────────────
// Statutory holidays
// ─────────────────────────────────────────────────────────────────────

export interface FixedHoliday {
  month: number; // 1-12
  day: number;
  name: string;
}

/**
 * Kazakhstan's fixed-date public holidays.
 *
 * Set by Law No. 267 "On Holidays in the Republic of Kazakhstan". Two things
 * this list cannot do: Kurban Ait follows the Hajj and moves roughly eleven
 * days earlier each year, so it is not here at all; and Constitution Day on
 * 30 August is reported as having been removed from the non-working list, a
 * point the sources disagree on. Both want checking against egov.kz.
 */
export const KAZAKHSTAN_FIXED_HOLIDAYS: FixedHoliday[] = [
  { month: 1, day: 1, name: "New Year" },
  { month: 1, day: 2, name: "New Year" },
  { month: 1, day: 7, name: "Orthodox Christmas" },
  { month: 3, day: 8, name: "International Women's Day" },
  { month: 3, day: 21, name: "Nauryz" },
  { month: 3, day: 22, name: "Nauryz" },
  { month: 3, day: 23, name: "Nauryz" },
  { month: 5, day: 1, name: "People's Unity Day" },
  { month: 5, day: 7, name: "Defender of the Fatherland Day" },
  { month: 5, day: 9, name: "Victory Day" },
  { month: 7, day: 6, name: "Capital City Day" },
  { month: 8, day: 30, name: "Constitution Day" },
  { month: 10, day: 25, name: "Republic Day" },
  { month: 12, day: 16, name: "Independence Day" },
];

/** Fixed-date holidays across a span of years, as UTC dates. */
export function kazakhstanHolidays(
  fromYear: number,
  toYear: number
): { date: Date; name: string }[] {
  const out: { date: Date; name: string }[] = [];
  for (let year = fromYear; year <= toYear; year++) {
    for (const h of KAZAKHSTAN_FIXED_HOLIDAYS) {
      out.push({
        date: new Date(Date.UTC(year, h.month - 1, h.day)),
        name: `${h.name} ${year}`,
      });
    }
  }
  return out;
}

/** Countries this engine can supply a holiday calendar for. */
export function holidaysForCountry(
  country: string,
  fromYear: number,
  toYear: number
): { date: Date; name: string }[] {
  const key = country.trim().toLowerCase();
  if (key === "kazakhstan" || key === "kz" || key === "qazaqstan") {
    return kazakhstanHolidays(fromYear, toYear);
  }
  return [];
}

/**
 * A project's non-working holiday dates: whatever is stored, plus the known
 * fixed-date holidays for its country, with stored rows winning on a clash.
 *
 * Both the generator and the progress/recovery loader need this, and they
 * have to agree — a schedule generated against one calendar and re-solved
 * against another would drift for no visible reason.
 */
export function projectHolidays(
  stored: Date[],
  country: string,
  startYear: number,
  yearsAhead = 6
): Date[] {
  const storedKeys = new Set(stored.map((d) => d.toISOString().slice(0, 10)));
  const generated = holidaysForCountry(country, startYear, startYear + yearsAhead)
    .filter((h) => !storedKeys.has(h.date.toISOString().slice(0, 10)))
    .map((h) => h.date);
  return [...stored, ...generated];
}

/**
 * Climate for a city name, or null where none is known.
 *
 * Deliberately narrow: an unknown city is scheduled with no weather at all,
 * which is what every project did before item 6. Guessing Astana's winter for
 * a job in Dubai would be far worse than modelling no winter.
 */
export function climateForCity(city: string | null | undefined): Climate | undefined {
  const key = (city ?? "").trim().toLowerCase();
  if (key === "astana" || key === "nur-sultan" || key === "nursultan") {
    return ASTANA;
  }
  if (key === "almaty" || key === "alma-ata" || key === "almati") {
    return ALMATY;
  }
  return undefined;
}
