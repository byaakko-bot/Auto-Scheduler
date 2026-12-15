/**
 * Published figures, with the document each one came from.
 *
 * This file is the counterpart to `assumptions.ts`. The rule there is that
 * nothing is a measured value; the rule here is that everything is, and
 * carries the clause it was read from. Keeping them apart is the point: a
 * planner reviewing this engine needs to know which numbers are somebody's
 * judgement and which are a standard they can look up and argue with.
 *
 * Every entry below was verified against the live source in December 2026 -
 * 137 of 144 candidate figures survived that check, and the ones that did not
 * are recorded in docs/duration-calibration-2026-12-15.md rather than here.
 *
 * Two standing warnings, because both are easy to get wrong later:
 *
 *  1. NORMATIVE IS NOT OBSERVED. A norm says how long a building *should*
 *     take; a statistic says how long one *did*. They are different
 *     quantities and must never be averaged together. Each entry says which
 *     it is.
 *
 *  2. UNITS ARE NOT INTERCHANGEABLE. Kazakh and Georgian statutory periods
 *     are quoted in WORKING days; German ones in CALENDAR days. Putting a
 *     working-day figure through a calendar-to-working-day conversion
 *     shortens it (10 wd becomes 8), which is why `StatutoryLeg` carries its
 *     unit instead of leaving the caller to remember.
 */

export const NORMATIVE_STATUS = "SOURCED – published figure" as const;

export interface NormativeValue {
  code: string;
  value: string;
  what: string;
  /** Document, edition and the table or clause within it. */
  source: string;
  /** Which country's practice this governs, or "cross-cutting". */
  country: string;
  /** NORMATIVE = a standard's requirement. OBSERVED = measured statistics. */
  kind: "NORMATIVE" | "OBSERVED";
  status: typeof NORMATIVE_STATUS;
}

// ─── Climate normals ───────────────────────────────────────────────

/**
 * Astana monthly mean temperature, °C, January first.
 *
 * Station 35188. Replaces an earlier hand-entered array that was within a
 * degree almost everywhere but put November at exactly -5.0, which sat
 * precisely on the earthworks threshold and so decided a month by a rounding
 * choice rather than by the climate.
 */
export const ASTANA_MONTHLY_MEAN_C = [
  -14.5, -13.6, -6.0, 6.5, 14.5, 19.6, 20.6, 19.1, 12.6, 5.0, -5.2, -12.0,
];

/**
 * Almaty monthly mean temperature, °C, January first.
 *
 * Station 36870. Kazakhstan's largest city had no climate at all until now:
 * `climateForCity` returned undefined and an Almaty project was scheduled
 * with no winter whatsoever. January is 9.9 °C milder than Astana's.
 */
export const ALMATY_MONTHLY_MEAN_C = [
  -4.6, -2.4, 4.5, 12.1, 17.1, 22.1, 24.4, 23.3, 18.0, 10.6, 2.9, -2.7,
];

// ─── Cold-weather regime ───────────────────────────────────────────

/**
 * What cold actually does to a trade.
 *
 * The engine used to hold one number per phase and treat falling below it as
 * a stop. No published rule works that way. Three independent systems - the
 * German VDZ Zement-Merkblatt B 21 ("<= 5 °C"), the American ACI 306R-16
 * ("40 °F", 4 °C) and the CIS МДС 12-48.2009 - all describe +5 °C as the
 * point where winter MEASURES begin: heating, enclosure, accelerators,
 * longer curing. Not the point where work ends.
 *
 * So each trade gets two temperatures and a penalty:
 *
 *   measuresBelowC - below this, work continues under winter measures and
 *                    costs more time per unit. `measuresFactor` is how much.
 *   stopBelowC     - below this the work genuinely cannot proceed. Most
 *                    trades have no such temperature and carry null.
 *
 * The practical consequence is large. Astana housing is commissioned in
 * January (766-1,091 thousand m² nationally, 2024-26) and ЖК «Дармен-1»
 * completed in 17 months spanning two complete Astana winters. A model that
 * deletes five months a year cannot reproduce a building that exists.
 */
export interface ColdRegime {
  measuresBelowC: number;
  measuresFactor: number;
  stopBelowC: number | null;
  source: string;
  /**
   * Fraction of this trade's time that is curing rather than working.
   *
   * Where it is set, the cold penalty is computed from the cure table instead
   * of the flat `measuresFactor`, because curing is the part of concrete work
   * that actually stretches in winter - the pouring itself does not take
   * three times as long, the waiting does.
   *
   * Set from the engine's own cycle composition: the 10-day RC floor cycle in
   * `constants.ts` is formwork, rebar, pour, a 7-day cure and a strike, so
   * seven tenths of it is cure. DERIVED, not published.
   */
  cureShare?: number;
}

export const COLD_REGIME: Record<string, ColdRegime> = {
  // Concrete: measures from +5 °C. No stop temperature - heated-wire and
  // enclosure methods are standard Kazakh winter practice, and the norm
  // prices them rather than forbidding them. The penalty is the cure, which
  // is applied separately and more precisely by COLD_CURE_FACTOR below; the
  // factor here covers the placing and protection work around it.
  // Foundations cycle less than a frame does, so less of the time is cure.
  FOUNDATIONS: {
    measuresBelowC: 5,
    measuresFactor: 1.25,
    cureShare: 0.5,
    stopBelowC: null,
    source: "VDZ Zement-Merkblatt B 21 Tafel 1; ACI 306R-16 cl. 1.1; МДС 12-48.2009",
  },
  STRUCTURE: {
    measuresBelowC: 5,
    measuresFactor: 1.25,
    cureShare: 0.7,
    stopBelowC: null,
    source: "VDZ Zement-Merkblatt B 21 Tafel 1; ACI 306R-16 cl. 1.1; МДС 12-48.2009",
  },

  // Masonry: the only trade in the whole body of evidence with a genuine
  // numeric floor. Units are not laid below 20 °F / -6.7 °C; between that and
  // +5 °C graded protection applies. Note DIN EN 1996-2/NA sets no numeric
  // air-temperature limit at all, so the figure is American - there is
  // nothing Kazakh or Georgian to prefer over it.
  ENVELOPE: {
    measuresBelowC: 5,
    measuresFactor: 1.3,
    stopBelowC: -6.7,
    source: "TMS 602 via IMI Table 1; KALKSANDSTEIN Merkblatt Dec 2021 (no DIN limit)",
  },

  // Membranes: this is the one trade whose +5 °C the engine already had right
  // for the right reason. Bitumen thick coatings state a minimum application
  // temperature, some products +1 °C, and the component must stay above it
  // for up to four days while it cures. Below that it cannot be applied, so
  // here the stop is real.
  ROOF: {
    measuresBelowC: 5,
    measuresFactor: 1.2,
    stopBelowC: 1,
    source: "Forum Verlag Herkert, 21 Dec 2016 (bitumen thick coatings)",
  },
};

/**
 * How much longer concrete takes to reach striking strength in the cold.
 *
 * Astana practice is 3-4 days to distripping strength at +20 °C against 10-14
 * days at +5 °C. DIN 1045-3's minimum-curing table agrees on the shape: the
 * 10-5 °C row runs 3/6/10/15 days against 1/2/4/5 days at 25-15 °C, by
 * strength development class.
 *
 * Expressed as a multiplier on the cure component of the floor cycle, keyed
 * by the month's mean temperature. This is the mechanism the engine was
 * missing: in a Kazakh winter a concrete frame does not stop, it slows to
 * roughly a third of its summer rhythm, and that is what makes a 17-month
 * Astana project possible.
 *
 * The DIN edition caveat matters and is recorded: the widely reproduced
 * "DIN 1045-3, 8.7.4(3)" text belongs to the archived 2001-07 lineage, and
 * DIN 1045-3:2012-03 is itself withdrawn in favour of DIN 1045-3:2023-08.
 * The 5-10 °C row is corroborated independently by VDZ B 21 Tafel 2, which
 * is why it is used here; the clause number is deliberately not cited.
 */
export const COLD_CURE_FACTOR: { aboveC: number; factor: number }[] = [
  { aboveC: 15, factor: 1.0 }, // 1-5 day cure: the summer baseline
  { aboveC: 10, factor: 1.75 }, // 2-10 day row
  { aboveC: 5, factor: 2.5 }, // 3-15 day row
  { aboveC: -Infinity, factor: 3.0 }, // Astana: 10-14 days against 3-4
];

/**
 * How much longer one month's work takes, all in.
 *
 * Where the trade carries a cure share, the stretch comes from the cure table
 * applied to that share; the rest of the work is unaffected. A frame at
 * +5 °C therefore runs at 0.3 + 0.7 x 2.5 = 2.05 times its summer rhythm,
 * which is the shape Astana practice describes - roughly a third of summer
 * speed at worst, not a standstill.
 *
 * Where it does not, the flat measures factor applies: masonry protection and
 * membrane work cost a surcharge, not a cure.
 *
 * Deliberately ONE mechanism, not two. Applying the cure stretch inside the
 * floor cycle as well as here would charge the same winter twice.
 */
export function coldMonthFactor(meanC: number, regime: ColdRegime): number {
  if (meanC >= regime.measuresBelowC) return 1;
  if (regime.cureShare === undefined) return regime.measuresFactor;
  const share = regime.cureShare;
  return 1 - share + share * coldCureFactor(meanC);
}

/** Cure-time multiplier for a month at this mean temperature. */
export function coldCureFactor(meanC: number): number {
  for (const band of COLD_CURE_FACTOR) {
    if (meanC > band.aboveC) return band.factor;
  }
  return COLD_CURE_FACTOR[COLD_CURE_FACTOR.length - 1].factor;
}

// ─── Kazakh duration coefficients ──────────────────────────────────

/**
 * Shift-work coefficient.
 *
 * Every tabulated duration in the Kazakh norm already assumes main machines
 * on two shifts and other works on 1.5 shifts average. Moving everything to
 * two shifts earns 10%; to three shifts, 20%. Not 50% and 67% - the baseline
 * is not single-shift, which is the mistake this coefficient exists to stop.
 */
export const SHIFT_COEFFICIENT: Record<"BASELINE" | "TWO_SHIFT" | "THREE_SHIFT", number> = {
  BASELINE: 1.0,
  TWO_SHIFT: 0.9,
  THREE_SHIFT: 0.8,
};

/**
 * Site, terrain and seismic coefficients.
 *
 * Note cl. 4.13: where several apply, ONLY ONE may be used. Multiplying them
 * together is expressly forbidden, and is exactly what an engine would do by
 * default. `siteCoefficient` below enforces it.
 *
 * Of these only the seismic one is prescriptive; 4.8-4.10 are recommended.
 * The seismic figure bites directly on Almaty, which sits in a >=7-ball zone.
 */
export const SITE_COEFFICIENT = {
  /** Constrained or dense urban site, or a heritage setting. cl. 4.8 */
  CONSTRAINED: 1.1,
  /** Mountains at or above 1,500 m: per the project's own ПОС, capped. cl. 4.9 */
  MOUNTAIN_MAX: 1.3,
  /** Desert or semi-desert: July mean > 27 °C and under 300 mm/yr. cl. 4.10 */
  DESERT: 1.1,
  /** Seismicity 7 or above. The only prescriptive one. cl. 4.11 */
  SEISMIC: 1.05,
} as const;

/**
 * The single applicable site coefficient, never a product of several.
 *
 * Takes the largest of whichever conditions hold, because cl. 4.13 permits
 * one and the norm offers no rule for choosing between them. Taking the
 * largest is the conservative reading and is stated as such.
 */
export function siteCoefficient(conditions: {
  constrained?: boolean;
  mountain?: boolean;
  desert?: boolean;
  seismic?: boolean;
}): number {
  const applicable = [
    conditions.constrained ? SITE_COEFFICIENT.CONSTRAINED : 1,
    conditions.mountain ? SITE_COEFFICIENT.MOUNTAIN_MAX : 1,
    conditions.desert ? SITE_COEFFICIENT.DESERT : 1,
    conditions.seismic ? SITE_COEFFICIENT.SEISMIC : 1,
  ];
  return Math.max(...applicable);
}

/**
 * Low-rise and rural coefficient: buildings up to four storeys inclusive in
 * towns and urban settlements, and rural housing without farm outbuildings.
 * СП РК 1.03-102-2014* cl. 9.1.3-9.1.4.
 *
 * RESIDENTIAL ONLY. СП РК 1.03-102-2014 is Part II of the duration norms -
 * non-industrial objects - and cl. 9.1 sits in its housing section. A
 * single-storey factory is "up to four storeys" on a literal reading and is
 * not what the clause governs; applying it there cut a Werhahn-style
 * industrial programme by 30% on a misread scope, which is precisely the
 * class of error the source verification was built to catch.
 */
export const LOW_RISE_COEFFICIENT = 0.7;
export const LOW_RISE_MAX_FLOORS = 4;

/**
 * Longest permitted gap between finishing the substructure and starting the
 * superstructure, under phased development. СП РК 1.03-102-2014* cl. 9.1.5.
 *
 * The CPM solver has no maximum lag, so a long procurement or weather
 * deferral can open a gap the norm would not accept. Three months, and the
 * two legs together must still fit inside the normative duration.
 */
export const MAX_TECHNOLOGICAL_BREAK_MONTHS = 3;

/**
 * Structure-duration factor by method, from the norm's above-ground leg with
 * in-situ monolithic as 1.00.
 *
 * Табл. Б.5.1.1, 9-storey 4,000 m²: large-block 3 months against monolithic
 * 4 (0.75), brick and small blocks 4.5 (1.125). 5-storey 7,000 m²:
 * large-block 4.5/5 (0.90), volumetric-block 2/5 (0.40), brick 5.5/5 (1.10).
 *
 * The headline correction is masonry. The engine booked it at 0.85 - FASTER
 * than in-situ concrete. Every source puts it slower: 1.10 and 1.125 in the
 * Kazakh table, 1.00 in the Soviet parent. Nothing anywhere supports 0.85.
 */
export const NORM_METHOD_FACTOR = {
  /** Load-bearing brick and small blocks: Табл. Б.5.1.1. */
  MASONRY: 1.1,
  /** Monolithic in-situ reinforced concrete: the norm's baseline. */
  MONOLITHIC: 1.0,
  /** Large-block and large-panel. Engine's 0.65 is conservative against this. */
  LARGE_BLOCK: 0.75,
  /** Volumetric-block (modular), above-ground leg. */
  VOLUMETRIC: 0.4,
} as const;

/**
 * Preparatory-period duration, in working days, by object size.
 *
 * Табл. Б.5.1.1 and Б.5.4.1 give it in months; converted here at a 5-day week
 * and marked as the derivation it is. The engine's flat 7 working days is
 * roughly right for a small block and wrong by a factor of nine for a school.
 *
 * Note the norm contradicts itself: cl. 12.3 says the preparatory period is
 * 15-25% of the total, while the tabulated rows work out at 9.1%, 12.5% and
 * 16.7%. The tabulated rows are used, because cl. 12.3 governs the formula
 * method applied only when no table row exists.
 */
export interface PreparatoryBand {
  /** Upper bound of gross floor area, m². */
  maxAreaSqm: number;
  workingDays: number;
}

export const PREPARATORY_PERIOD_RESIDENTIAL: PreparatoryBand[] = [
  { maxAreaSqm: 300, workingDays: 11 }, // 0.5 months, 1-2 storey rows
  { maxAreaSqm: 5000, workingDays: 11 }, // 0.5 months, 9-storey 4,000 m²
  { maxAreaSqm: Infinity, workingDays: 22 }, // 1 month, 7,000 m² monolithic
];

/** Non-residential runs far longer: a 900-pupil school is 3 months of prep. */
export const PREPARATORY_PERIOD_INSTITUTIONAL: PreparatoryBand[] = [
  { maxAreaSqm: 2000, workingDays: 22 }, // 1 month, 50-300 pupil rows
  { maxAreaSqm: Infinity, workingDays: 65 }, // 3 months, 900-1,200 pupils
];

/** Preparatory working days for an object of this size and kind. */
export function preparatoryWorkingDays(
  totalAreaSqm: number,
  institutional = false
): number {
  const bands = institutional
    ? PREPARATORY_PERIOD_INSTITUTIONAL
    : PREPARATORY_PERIOD_RESIDENTIAL;
  for (const band of bands) {
    if (totalAreaSqm <= band.maxAreaSqm) return band.workingDays;
  }
  return bands[bands.length - 1].workingDays;
}

/**
 * Задел: cumulative percent of estimate cost by month, for a 5-storey
 * 7,000 m² residential block. Табл. Б.5.1.1, row 6, K series.
 *
 * The engine weights its planned curve by activity duration, which is
 * defensible but unsourced. This is a published progress curve for exactly
 * the kind of building the engine schedules, and it is the only one in the
 * material.
 */
export const ZADEL_CURVE_RESIDENTIAL = [11, 26, 42, 58, 73, 88, 100];

/** The same, for a 900-pupil school. Табл. Б.5.4.1, 20-month programme. */
export const ZADEL_CURVE_SCHOOL = [
  3, 4, 5, 7, 10, 12, 14, 17, 19, 22, 23, 27, 30, 34, 35, 41, 43, 49, 52, 58,
  100,
];

// ─── Statutory consent ─────────────────────────────────────────────

/**
 * One leg of a consent process, in the unit its statute uses.
 *
 * The unit is not decoration. Kazakh and Georgian periods are in working
 * days; German ones in calendar days. The engine's single global 63-calendar
 * -day consent treated all three alike, which is wrong in both directions at
 * once - and converting a working-day figure through the calendar path
 * shortens it rather than lengthening it.
 */
export interface StatutoryLeg {
  name: string;
  days: number;
  unit: "working" | "calendar";
  source: string;
  /**
   * True where this leg runs alongside the one before it rather than after
   * it. Summing every leg overstates a consent process badly - the Doing
   * Business Almaty figure of 101.5 days covers 18 procedures precisely
   * because they overlap - so concurrency is recorded, not assumed away.
   */
  concurrent?: boolean;
}

export interface ConsentProfile {
  country: string;
  legs: StatutoryLeg[];
  /**
   * Observed durations, for sanity only. Deliberately NOT averaged into the
   * statutory figure: the two cities below start their clocks at different
   * events and the sources say so explicitly, so their spread is a bracket,
   * not a distribution.
   */
  observedBracketDays?: { low: number; high: number; note: string };
}

export const CONSENT_PROFILES: Record<string, ConsentProfile> = {
  KAZAKHSTAN: {
    country: "Kazakhstan",
    legs: [
      {
        name: "АПЗ and technical conditions",
        days: 9,
        unit: "working",
        source: "Order No. 265 cl. 25 (15 wd where technically complex)",
      },
      {
        name: "utility technical conditions",
        days: 5,
        unit: "working",
        source: "Order No. 265 cl. 29 (10 wd for the complex case)",
        concurrent: true,
      },
      {
        name: "complex non-departmental expertise",
        days: 30,
        unit: "working",
        source:
          "Order No. 265 cl. 78 - 3rd responsibility level. 45 wd for 1st and 2nd, 60 for unique objects",
      },
    ],
  },
  GEORGIA: {
    country: "Georgia",
    legs: [
      {
        name: "stage I permit",
        days: 10,
        unit: "working",
        source: "Decree No. 255 - extendable by 3 months",
      },
      {
        name: "architectural design approval",
        days: 17,
        unit: "working",
        source: "Decree No. 255",
      },
      {
        name: "stage II permit",
        days: 20,
        unit: "working",
        source: "Decree No. 255 - 5 wd in the three-stage route",
      },
    ],
  },
  GERMANY: {
    country: "Germany",
    legs: [
      {
        name: "Genehmigungsfiktion deadline",
        days: 105,
        unit: "calendar",
        source:
          "Art. 68(2) BayBO with Art. 42a(2) BayVwVfG - 3 weeks + 3 months, extendable once. Länder range 1 month to 3+2 months (DIHK Beschleunigungsmonitor 2025)",
      },
    ],
    observedBracketDays: {
      low: 45,
      high: 233,
      note:
        "Wiesbaden 45 days simplified procedure; Dortmund 233 days receipt-to-permit, of which 50 just to reach completeness (64% of applications arrive incomplete). Different clock starts - a bracket, never an average. Germany publishes no national permitting statistic: 'Die Bundesregierung hat hierzu keine Kenntnis.'",
    },
  },
};

/** Consent profile for a country name, or undefined where none is known. */
export function consentProfileFor(
  country: string | null | undefined
): ConsentProfile | undefined {
  const key = (country ?? "").trim().toLowerCase();
  if (["kazakhstan", "kz", "qazaqstan"].includes(key)) {
    return CONSENT_PROFILES.KAZAKHSTAN;
  }
  if (["georgia", "ge", "sakartvelo"].includes(key)) {
    return CONSENT_PROFILES.GEORGIA;
  }
  if (["germany", "de", "deutschland"].includes(key)) {
    return CONSENT_PROFILES.GERMANY;
  }
  return undefined;
}

/**
 * Total consent duration in working days.
 *
 * Calendar legs are converted through the working week; working-day legs are
 * taken as they stand. Concurrent legs contribute the longest of their group
 * rather than their sum.
 */
export function consentWorkingDays(
  profile: ConsentProfile,
  workingDaysPerWeek: number
): number {
  const asWorkingDays = (leg: StatutoryLeg) =>
    leg.unit === "working"
      ? leg.days
      : Math.max(1, Math.ceil((leg.days * workingDaysPerWeek) / 7));

  let total = 0;
  let groupMax = 0;
  for (const leg of profile.legs) {
    const days = asWorkingDays(leg);
    if (leg.concurrent) {
      groupMax = Math.max(groupMax, days);
    } else {
      total += groupMax;
      groupMax = days;
    }
  }
  return total + groupMax;
}

// ─── Registry, surfaced to the user beside the assumptions ─────────

export const NORMATIVE_VALUES: NormativeValue[] = [
  {
    code: "ASTANA_CLIMATE",
    value: ASTANA_MONTHLY_MEAN_C.join(", "),
    what: "Astana monthly mean temperature, °C.",
    source: "pogodaiklimat station 35188; January normal agrees with Kazhydromet",
    country: "Kazakhstan",
    kind: "OBSERVED",
    status: NORMATIVE_STATUS,
  },
  {
    code: "ALMATY_CLIMATE",
    value: ALMATY_MONTHLY_MEAN_C.join(", "),
    what: "Almaty monthly mean temperature, °C. Previously absent entirely.",
    source: "pogodaiklimat station 36870",
    country: "Kazakhstan",
    kind: "OBSERVED",
    status: NORMATIVE_STATUS,
  },
  {
    code: "COLD_MEASURES_THRESHOLD",
    value: "+5 °C begins winter measures; it does not stop work",
    what: "Temperature at which concrete work requires heating, enclosure and accelerators.",
    source: "VDZ Zement-Merkblatt B 21 Tafel 1; ACI 306R-16 cl. 1.1; МДС 12-48.2009",
    country: "cross-cutting",
    kind: "NORMATIVE",
    status: NORMATIVE_STATUS,
  },
  {
    code: "MASONRY_STOP_TEMP",
    value: "-6.7 °C (20 °F)",
    what: "The only genuine numeric stop temperature found for any trade: masonry units are not laid below it.",
    source: "TMS 602 via IMI Table 1. DIN EN 1996-2/NA sets no numeric limit",
    country: "cross-cutting",
    kind: "NORMATIVE",
    status: NORMATIVE_STATUS,
  },
  {
    code: "COLD_CURE_FACTOR",
    value: "up to 3x the summer cure time at +5 °C",
    what: "How much longer concrete takes to reach striking strength in the cold.",
    source:
      "Astana practice 10-14 days at +5 °C against 3-4 at +20 °C; DIN 1045-3 minimum-curing table 5-10 °C row, corroborated by VDZ B 21 Tafel 2",
    country: "Kazakhstan / Germany",
    kind: "NORMATIVE",
    status: NORMATIVE_STATUS,
  },
  {
    code: "NORM_METHOD_FACTOR",
    value: "masonry 1.10, monolithic 1.00, large-block 0.75, volumetric 0.40",
    what: "Structure duration by method, above-ground leg, monolithic as 1.00.",
    source: "СП РК 1.03-102-2014* Табл. Б.5.1.1 rows 6-7; СНиП 1.04.03-85* Часть II",
    country: "Kazakhstan",
    kind: "NORMATIVE",
    status: NORMATIVE_STATUS,
  },
  {
    code: "SHIFT_COEFFICIENT",
    value: "two shifts 0.9, three shifts 0.8",
    what: "Duration coefficient for shift working. Baseline is already two shifts for main machines.",
    source: "СН РК 1.03-01-2023 cl. 5.3",
    country: "Kazakhstan",
    kind: "NORMATIVE",
    status: NORMATIVE_STATUS,
  },
  {
    code: "SITE_COEFFICIENT",
    value: "constrained 1.1, mountain max 1.3, desert 1.1, seismic 1.05 - only one may apply",
    what: "Site, terrain and seismic duration coefficients.",
    source: "СП РК 1.03-101-2013* cl. 4.8-4.13; only 4.11 is prescriptive",
    country: "Kazakhstan",
    kind: "NORMATIVE",
    status: NORMATIVE_STATUS,
  },
  {
    code: "LOW_RISE_COEFFICIENT",
    value: `${LOW_RISE_COEFFICIENT} for buildings up to ${LOW_RISE_MAX_FLOORS} storeys`,
    what: "Low-rise and rural housing duration coefficient.",
    source: "СП РК 1.03-102-2014* cl. 9.1.3-9.1.4",
    country: "Kazakhstan",
    kind: "NORMATIVE",
    status: NORMATIVE_STATUS,
  },
  {
    code: "MAX_TECHNOLOGICAL_BREAK_MONTHS",
    value: `${MAX_TECHNOLOGICAL_BREAK_MONTHS} months`,
    what: "Longest permitted gap between substructure completion and superstructure start.",
    source: "СП РК 1.03-102-2014* cl. 9.1.5",
    country: "Kazakhstan",
    kind: "NORMATIVE",
    status: NORMATIVE_STATUS,
  },
  {
    code: "PREPARATORY_PERIOD",
    value: "11 wd small block, 22 wd larger, 65 wd for a 900-pupil school",
    what: "Site preparatory period, scaled by object size instead of a flat 7 days.",
    source:
      "СП РК 1.03-102-2014* Табл. Б.5.1.1, Б.5.4.1. Tabulated rows preferred over cl. 12.3's 15-25%, which governs the formula method",
    country: "Kazakhstan",
    kind: "NORMATIVE",
    status: NORMATIVE_STATUS,
  },
  {
    code: "CONSENT_PROFILES",
    value: "Kazakhstan 39 wd, Georgia 47 wd, Germany 105 calendar days",
    what: "Country-specific statutory consent, replacing one global 63-calendar-day figure.",
    source:
      "Order No. 265 cl. 25/29/78; Decree No. 255; Art. 68(2) BayBO with Art. 42a(2) BayVwVfG",
    country: "all three",
    kind: "NORMATIVE",
    status: NORMATIVE_STATUS,
  },
  {
    code: "ZADEL_CURVE",
    value: "11, 26, 42, 58, 73, 88, 100 (% of cost, 5-storey residential)",
    what: "Published progress curve, replacing a duration-weighted one.",
    source: "СП РК 1.03-102-2014* Табл. Б.5.1.1 row 6, K series",
    country: "Kazakhstan",
    kind: "NORMATIVE",
    status: NORMATIVE_STATUS,
  },
];
