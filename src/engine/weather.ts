/**
 * Seasonal working windows and statutory holidays.
 *
 * Astana is hard-coded, as agreed: it is one of the coldest capitals in the
 * world and the only location this product has real projects in. Everything
 * here is an assumption pending a planner's review, and the climate figures
 * in particular should come from a met office dataset rather than a constant
 * in a source file.
 */

/**
 * Monthly mean temperature, °C, January first.
 *
 * Approximate 1991-2020 normals for Astana (51.13°N, 71.37°E). Published
 * figures differ by two or three degrees between datasets, which matters here
 * because several thresholds sit near +5 °C — April at 5.5 and October at 5.0
 * are both inside the working window by less than a degree.
 */
export const ASTANA_MONTHLY_MEAN_C = [
  -14.5, -13.5, -6.5, 5.5, 13.5, 19.5, 21.0, 19.0, 13.0, 5.0, -5.0, -12.0,
];

export interface Climate {
  name: string;
  monthlyMeanC: number[];
}

export const ASTANA: Climate = {
  name: "Astana, Kazakhstan",
  monthlyMeanC: ASTANA_MONTHLY_MEAN_C,
};

/**
 * Lowest monthly mean temperature at which a phase can proceed.
 *
 * Measured against the month's mean rather than a daily forecast: a schedule
 * built a year out cannot know the weather on a Tuesday, and a monthly mean
 * is the figure a planner would use for a seasonal allowance.
 *
 * Internal trades are absent on purpose. Once the building is watertight the
 * work is under cover and temporarily heated, so winter does not stop it.
 */
export const PHASE_MIN_TEMP_C: Record<string, number> = {
  // Frozen ground cannot be dug or compacted economically.
  EARTHWORKS: -5,
  // Concrete needs winter measures below +5 °C and is normally stopped well
  // before the mean reaches freezing.
  FOUNDATIONS: 5,
  STRUCTURE: 5,
  // Mortar will not cure, and panel joints and adhesives have the same limit.
  ENVELOPE: 5,
  // Membranes and adhesives have a stated minimum application temperature.
  ROOF: 5,
  FACADE: 5,
  // Paving, kerbs and planting.
  EXTERNAL_WORKS: 5,
};

/**
 * Activities that keep working in the cold despite their phase.
 *
 * A dry structure is bolted or craned together, not poured, so it is not
 * waiting on anything to cure. This is the difference between a steel or
 * modular frame and a concrete one in a Kazakh winter, and without it the
 * engine would stop a modular job for five months a year for no reason.
 */
export const COLD_TOLERANT_ACTIVITIES: Record<string, number> = {
  ST1: -20, // frame erection: steel, precast, AAC panels, module setting
  ST2: -20,
  ST4: -20, // inter-module seals, applied dry
  F2: 5, // basement walls are cast in situ, so they are not tolerant
};

/** Minimum workable mean temperature for one activity, or null if unaffected. */
export function minTempFor(
  activityCode: string,
  phase: string,
  isDryStructure: boolean
): number | null {
  if (isDryStructure && activityCode in COLD_TOLERANT_ACTIVITIES) {
    return COLD_TOLERANT_ACTIVITIES[activityCode];
  }
  return PHASE_MIN_TEMP_C[phase] ?? null;
}

/** Whether a given date falls inside a month this activity cannot work in. */
export function isWeatherBlocked(
  date: Date,
  minTempC: number,
  climate: Climate
): boolean {
  return climate.monthlyMeanC[date.getUTCMonth()] < minTempC;
}

/** Months a trade with this threshold cannot work, as month indices. */
export function blockedMonths(minTempC: number, climate: Climate): number[] {
  return climate.monthlyMeanC
    .map((mean, month) => (mean < minTempC ? month : -1))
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

export function describeBlockedMonths(
  minTempC: number,
  climate: Climate
): string {
  const months = blockedMonths(minTempC, climate);
  if (months.length === 0) return "no months";
  return months.map((m) => MONTH_NAMES[m]).join(", ");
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
  return undefined;
}
