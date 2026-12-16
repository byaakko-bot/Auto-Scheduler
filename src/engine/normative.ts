/**
 * Published figures, with the document each one came from.
 *
 * This file is the counterpart to `assumptions.ts`. The rule there is that
 * nothing is a measured value; the rule here is that everything is, and
 * carries the clause it was read from. Keeping them apart is the point: a
 * planner reviewing this engine needs to know which numbers are somebody's
 * judgement and which are a standard they can look up and argue with.
 *
 * Every entry below was verified against the live source in December 2026.
 * Of 144 candidate figures the verifiers returned 137 CONFIRMED, 6 MISQUOTED,
 * 1 UNVERIFIABLE and 0 FABRICATED. (The research document's own summary says
 * 131/12/1; that tally is the synthesising agent's recount and disagrees with
 * the per-verdict record, which is the figure used here.) What did not
 * survive is recorded in docs/duration-calibration-2026-12-15.md, not here.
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
  /**
   * NORMATIVE = a standard's requirement, read off the document.
   * OBSERVED   = measured statistics.
   * DERIVED    = computed from one of the above by this engine. A derived
   *              figure carries a real citation and is still not a published
   *              number, which is exactly the distinction that gets lost when
   *              everything is filed as "sourced".
   * PRACTICE   = commercial or trade guidance, not a standard.
   */
  kind: "NORMATIVE" | "OBSERVED" | "DERIVED" | "PRACTICE";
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
  /**
   * Time surcharge for working under winter measures, where the trade has no
   * cure to lengthen.
   *
   * ASSUMPTION. No source in the research gives a winter-measures surcharge
   * for any trade: the evidence quantifies cold only as the cure extension
   * and as the hard floors. These are placeholders of the right sign and
   * plausible magnitude, and the `source` string on each regime says which
   * part of it is sourced and which is this.
   */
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
    source:
      "VDZ Zement-Merkblatt B 21 Part A §1 (the '<= 5 °C' statement; Tafel 1 is the separate fresh-concrete placing minimum); ACI 306R-16 cl. 1.1; МДС 12-48.2009",
  },
  STRUCTURE: {
    measuresBelowC: 5,
    measuresFactor: 1.25,
    cureShare: 0.7,
    stopBelowC: null,
    source:
      "VDZ Zement-Merkblatt B 21 Part A §1 (the '<= 5 °C' statement; Tafel 1 is the separate fresh-concrete placing minimum); ACI 306R-16 cl. 1.1; МДС 12-48.2009",
  },

  // Masonry: the only trade with a numeric floor on the WORK itself. (Roof
  // membranes carry +1 °C, but that is a product's minimum application
  // temperature rather than a limit on the trade, which is a different kind
  // of claim.) Units are not laid below 20 °F / -6.7 °C; between that and
  // +5 °C graded protection applies. Note DIN EN 1996-2/NA sets no numeric
  // air-temperature limit at all, so the figure is American - there is
  // nothing Kazakh or Georgian to prefer over it.
  ENVELOPE: {
    measuresBelowC: 5,
    measuresFactor: 1.3,
    stopBelowC: -6.7,
    source:
      "stop temperature: TMS 602 via IMI Table 1 (DIN EN 1996-2/NA sets no numeric limit). measuresFactor 1.3: ASSUMPTION, no source gives a masonry winter surcharge",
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
    source:
      "stop temperature: Forum Verlag Herkert, 21 Dec 2016 (bitumen thick coatings, some products +1 °C, held for up to four days of cure). measuresFactor 1.2: ASSUMPTION",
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
/**
 * THE BIGGEST JUDGEMENT CALL IN THIS FILE, stated plainly.
 *
 * The curing table is keyed on the CONCRETE'S SURFACE temperature. The engine
 * applies it to the month's MEAN AIR temperature, because a monthly mean is
 * the only climate figure it holds. Those are not the same quantity and the
 * substitution overstates the penalty: concrete is placed in the daytime, and
 * it generates its own heat of hydration, so its surface runs warmer than the
 * month's mean air.
 *
 * Astana's mean is below +15 °C for nine months of the year, so on this
 * mapping only June, July and August are unpenalised. In practice that comes
 * to about +12% on a 9-storey Astana frame's programme (101 weather days on
 * 836), because most trades are not concrete and the cure is only part of the
 * cycle. The direction is certainly right and the band structure is the
 * published one; the magnitude is plausible but unproven.
 *
 * It is left high rather than tuned down because tuning it would mean picking
 * an air-to-surface offset out of the air, and no source in the research
 * gives one. A planner reviewing this should either supply daily maxima - the
 * honest input - or set an offset here deliberately, as a decision with a
 * name on it. Registered under WEATHER_ON_MONTHLY_MEANS.
 */
export const COLD_CURE_FACTOR: { atOrAboveC: number; factor: number }[] = [
  { atOrAboveC: 15, factor: 1.0 }, // 25-15 °C row, 1-5 day cure: the baseline
  { atOrAboveC: 10, factor: 1.75 }, // 15-10 °C row, 2-10 days
  { atOrAboveC: 5, factor: 2.5 }, // 10-5 °C row, 3-15 days
  { atOrAboveC: -Infinity, factor: 3.0 }, // Astana: 10-14 days against 3-4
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
/**
 * Temperature a heated enclosure is taken to hold the concrete at.
 *
 * It is the cure table's own baseline row - at or above +15 °C concrete gains
 * strength at the rate the published cure periods assume - so heating to it
 * removes the cure stretch rather than discounting it by an invented amount.
 * Holding +15 °C inside a hoarded, heated frame is ordinary winter practice in
 * Kazakhstan; the standards prescribe the method rather than forbidding the
 * season.
 *
 * ASSUMPTION - to be validated: that site heating actually achieves and holds
 * it. This engine has no way to check, and the FUEL, PLANT AND ENCLOSURE COST
 * of doing so is not modelled at all - see WINTER_MEASURES_COST_NOT_MODELLED.
 */
export const ENCLOSURE_TEMP_C = 15;

/**
 * How much longer one month's work takes, all in.
 *
 * `enclosureC` is the temperature winter measures hold the concrete at. Pass
 * it when the project is working through the cold with heating and hoarding,
 * and the cure is read at that temperature instead of the month's air
 * temperature. The protection work itself is still charged: enclosing,
 * heating, monitoring and striking later is real labour, which is what
 * measuresFactor is for.
 */
export function coldMonthFactor(
  meanC: number,
  regime: ColdRegime,
  enclosureC?: number
): number {
  // A cure lengthens from about +15 °C downwards; winter MEASURES begin at
  // +5 °C. Those are two different temperatures and gating the cure on the
  // measures threshold collapsed the graded table into a step function -
  // 1.0 above +5 °C and 2.4 below it, with the 15-10 °C and 10-5 °C rows
  // unreachable. The cure table is therefore read at every temperature and
  // returns 1.0 of its own accord above +15 °C.
  //
  // Protection is charged on two counts: the month is cold enough to require
  // measures, OR an enclosure is being heated above the ambient air. The second
  // test matters between the measures threshold (+5 °C) and the cure baseline
  // (+15 °C): there the month needs no measures of its own, but an enclosure
  // held at +15 °C is still being hoarded, heated and monitored. Without it,
  // turning winter measures on removed the whole cure stretch across that band
  // and charged nothing whatever for removing it.
  const enclosureInUse = enclosureC !== undefined && enclosureC > meanC;
  const underMeasures = meanC < regime.measuresBelowC || enclosureInUse;
  const protection = underMeasures ? regime.measuresFactor : 1;

  if (regime.cureShare !== undefined) {
    const share = regime.cureShare;
    // Heated: the concrete cures at the enclosure's temperature, not the air's.
    const cureC =
      enclosureC !== undefined ? Math.max(meanC, enclosureC) : meanC;
    // The cure share pays the cure, the rest of the work pays the protection.
    // measuresFactor used to be unreachable for these trades - the cureShare
    // branch returned before it - so a frame under winter measures was charged
    // for its slower cure and nothing for the hoarding and heating around it,
    // even though the regime's own comment says the factor is there to cover
    // exactly that.
    return share * coldCureFactor(cureC) + (1 - share) * protection;
  }
  return protection;
}

/**
 * Cure-time multiplier for a month at this mean temperature.
 *
 * Bands are inclusive at the bottom, matching how the source table is written
 * - DIN's row is "10 bis 5 °C", so a surface at exactly 5 °C sits in it. The
 * comparison was previously a strict `>`, which put 5 °C in the band below.
 */
export function coldCureFactor(meanC: number): number {
  for (const band of COLD_CURE_FACTOR) {
    if (meanC >= band.atOrAboveC) return band.factor;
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

/**
 * Non-residential preparatory periods, which run far longer.
 *
 * Табл. Б.5.4.1 item 5: 50 pupils / 9.4 thousand m³ -> 1 month of prep;
 * 300 / 30.5 -> 2 months; 900 / 51.4 -> 3; 1,200 / 56.1 -> 3. The middle row
 * is TWO months, not one - an earlier version of this table collapsed the
 * 50-pupil and 300-pupil rows into a single 1-month band and lost it.
 *
 * [DERIVED] in one respect that matters: the norm keys institutional objects
 * on capacity and BUILDING VOLUME in thousands of m³, not on floor area, and
 * this engine holds only floor area. The area thresholds below come from
 * dividing the published volumes by a 4 m storey height, which is this
 * engine's assumption and not the norm's figure. A planner with the volume
 * should key off that instead.
 */
export const PREPARATORY_PERIOD_INSTITUTIONAL: PreparatoryBand[] = [
  { maxAreaSqm: 2500, workingDays: 22 }, // 1 month: 9.4 thsd m³, ~50 pupils
  { maxAreaSqm: 8000, workingDays: 44 }, // 2 months: 30.5 thsd m³, ~300 pupils
  { maxAreaSqm: Infinity, workingDays: 65 }, // 3 months: 51.4+ thsd m³, 900+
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
 * Задел: cumulative percent of estimate cost by month.
 *
 * Табл. Б.5.1.1 row 6, the 5,000 m² BRICK variant - not the 7,000 m²
 * monolithic one, which an earlier version of this comment claimed. The seven
 * points are why: that row is a 7-month programme.
 *
 * Each figure is the cumulative percentage at the END of its month, which is
 * what `normativeCurveAt` has to account for - reading index 0 at fraction 0
 * would start the curve at 11% on day one.
 *
 * The engine weights its own planned curve by activity duration, which is
 * defensible but is nobody's published figure. This is the only published
 * progress curve in the whole body of research.
 */
export const ZADEL_CURVE_RESIDENTIAL = [11, 26, 42, 58, 73, 88, 100];

/**
 * The same for a 900-pupil school, Табл. Б.5.4.1, a 20-month programme.
 *
 * The source extract runs "... 49 52 58 … 100" - the ellipsis stands for
 * months that were never read off the table. Writing 58 and 100 as adjacent
 * points would invent a 42-point jump in a single month that the source does
 * not show, so the series stops where the reading stops and the rest is
 * marked absent. A curve with a hole in it is honest; a fabricated final
 * month is not.
 */
export const ZADEL_CURVE_SCHOOL: (number | null)[] = [
  3, 4, 5, 7, 10, 12, 14, 17, 19, 22, 23, 27, 30, 34, 35, 41, 43, 49, 52, 58,
  null, // months 21+ were not read from the table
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
        // ASSUMPTION: 3rd responsibility level. The periods are 15/30/45/60
        // working days by level, and nothing in the research states the
        // criteria that put a given building in a given level - so the engine
        // cannot derive it from its own inputs, and this is a stated choice
        // rather than a finding. A 1st or 2nd-level object takes 45.
        name: "complex non-departmental expertise (3rd responsibility level assumed)",
        days: 30,
        unit: "working",
        source:
          "Правила, Order No. 240 of 15 May 2026 (reg. 38739), cl. 12, 12-1, 28-34, 82, 88, as amended by Order No. 486 of 29 Sep 2026 - 30 wd at 3rd responsibility level, 45 at 1st and 2nd, 60 for unique objects, 15 for estimate corrections. ASSUMPTION: which level a building falls in is not established by any source in the research",
      },
    ],
  },
  GEORGIA: {
    country: "Georgia",
    // The default route, which is two stages. Summing stage I, the
    // architectural-design approval and the two-stage stage II came to 47
    // working days by taking legs from BOTH routes at once: the 17-day
    // architectural-design approval belongs to the three-stage procedure, in
    // which stage II is 5 days rather than 20. Either route is defensible;
    // adding them together is not. Three-stage comes to 10 + 17 + 5 = 32.
    legs: [
      {
        name: "stage I permit",
        days: 10,
        unit: "working",
        source:
          "Code Arts. 105, 108; Decree No. 255 - extendable by up to 3 months, deemed approved if missed",
      },
      {
        name: "stage II permit",
        days: 20,
        unit: "working",
        source:
          "Decree No. 255 - the two-stage default. In the three-stage route this leg is 5 wd and a 17-wd architectural-design approval precedes it",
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
    code: "NORM_SHIFT_BASIS",
    value: "main machines 2 shifts, other works averaging 1.5",
    what: "The shift intensity the tabulated durations already assume. Load-bearing for reading the norm harness: the engine's rates are single-shift, so a single-shift programme should measure ABOVE 1.0 against this table, and the residual 1.11-1.43x is consistent with this basis rather than evidence of a modelling error.",
    source:
      "СНиП 1.04.03-85* Общие положения cl. 19: «выполнение строительно-монтажных работ основными строительными машинами в две смены, а остальных работ - в среднем в 1,5 смены». The Soviet parent of СП РК 1.03-102-2014*, whose cl. 5.3 shift coefficients reproduce it",
    country: "Kazakhstan / USSR",
    kind: "NORMATIVE",
    status: NORMATIVE_STATUS,
  },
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
    source:
      "VDZ Zement-Merkblatt B 21 Part A §1; ACI 306R-16 cl. 1.1; МДС 12-48.2009",
    country: "cross-cutting",
    kind: "NORMATIVE",
    status: NORMATIVE_STATUS,
  },
  {
    code: "MASONRY_STOP_TEMP",
    value: "-6.7 °C (20 °F)",
    what: "The only stop temperature found for a trade that is otherwise workable in the cold: masonry units are not laid below it. Membranes also carry one (+1 °C) but that is a minimum APPLICATION temperature for a product, not a limit on the trade.",
    source: "TMS 602 via IMI Table 1. DIN EN 1996-2/NA sets no numeric limit",
    country: "cross-cutting",
    kind: "NORMATIVE",
    status: NORMATIVE_STATUS,
  },
  {
    code: "COLD_CURE_FACTOR",
    value: "up to 3x the summer cure time at +5 °C",
    what: "How much longer concrete takes to reach striking strength in the cold. The 3x is the quotient of two rows of a standard's minimum-curing table (25-15 °C against 10-5 °C), corroborated by Astana practice, which the source string names. It is applied to a monthly MEAN AIR temperature where the table is keyed on the concrete's SURFACE - see the comment on the constant, which states the overstatement.",
    source:
      "Astana practice 10-14 days at +5 °C against 3-4 at +20 °C (supplier guidance); DIN 1045-3 minimum-curing table 10-5 °C row, corroborated by VDZ B 21 Tafel 2",
    country: "Kazakhstan / Germany",
    kind: "NORMATIVE",
    status: NORMATIVE_STATUS,
  },
  {
    code: "NORM_METHOD_FACTOR",
    value: "masonry 1.10, monolithic 1.00, large-block 0.75, volumetric 0.40",
    what: "Structure duration by method, above-ground leg, monolithic as 1.00. DERIVED: the norm publishes durations in months, not ratios; these are those durations divided by the monolithic row.",
    source: "СП РК 1.03-102-2014* Табл. Б.5.1.1 rows 6-7; СНиП 1.04.03-85* Часть II",
    country: "Kazakhstan",
    kind: "DERIVED",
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
    value: "11 wd small block, 22 wd larger; 22/44/65 wd for schools by size",
    what: "Site preparatory period, scaled by object size instead of a flat 7 days. DERIVED twice over: the norm gives months, converted here at a 5-day week, and it keys institutional objects on building VOLUME, converted here to floor area at an assumed 4 m storey height.",
    source:
      "СП РК 1.03-102-2014* Табл. Б.5.1.1, Б.5.4.1. Tabulated rows preferred over cl. 12.3's 15-25%, which governs the formula method",
    country: "Kazakhstan",
    kind: "DERIVED",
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
