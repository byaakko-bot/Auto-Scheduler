/**
 * The Kazakh duration norm as a validation harness.
 *
 * Every row below is a published normative duration for a residential block,
 * from СП РК 1.03-102-2014* Табл. Б.5.1.1. The engine derives its durations a
 * completely different way - from quantities and productivity rates - so this
 * compares two independent routes to the same answer. That is what makes it
 * worth having: it is the only external check on the engine in existence.
 *
 * Both sides measure the same interval. The norm runs from the start of
 * on-site preparatory works to commissioning and expressly excludes design,
 * АПЗ, technical conditions and expertise (СН РК cl. 5.7); the site phases
 * below exclude DESIGN, PERMITS and PROCUREMENT for the same reason. Pooling
 * a norm with a permit-to-completion statistic is the error that makes
 * Destatis' 27 months useless as a target, and it is avoided here.
 *
 * WHAT THIS HARNESS SHOWS, stated plainly because it is the most important
 * output of the calibration and must not be buried.
 *
 * The engine was 1.70-2.12x the norm. It is now 1.11-1.43x. What closed the
 * gap was not a rate: comparing LEG BY LEG, against the norm's own published
 * split of preparatory / below-ground / above-ground / finishing, showed the
 * first three legs already sitting at 0.46-1.31x while the finishing leg ran
 * at 7.8-12.7x. The whole gap was in one place.
 *
 * The cause was sequencing. Every internal trade hung off a building-wide
 * finish-to-start link to the topped-out frame (PA1 <- ST2:FS, then PL1 <-
 * PA1, SC1 <- PA1, FN1 <- SC1/PL1), so nothing internal could begin until the
 * LAST storey of the frame was cast, and each following trade then waited for
 * the whole building again. A real multi-storey block runs those trades as a
 * flow up the floors. The engine already had the mechanism - per-location
 * scheduling - and it is now the default for a stack of three storeys or
 * more (defaultPerLocation in locations.ts).
 *
 * Two bugs had to be fixed before that default was safe, and both are worth
 * remembering because the broken version matched the norm BETTER:
 *   - The only inter-location link was the crew-return edge, so with four
 *     crews four storeys were cast simultaneously and nothing required storey
 *     2 to follow storey 1. That scored 0.75-1.24x by building the tower out
 *     of order. With the floor-below-first rule it scores 1.11-1.43x, and
 *     those are the honest numbers.
 *   - EARTHWORKS, FOUNDATIONS and ROOF were copied to every floor, each copy
 *     carrying the whole building's quantity, which put nine excavations and
 *     nine roofs on a nine-storey block.
 *
 * ON THE RESIDUAL 1.11-1.43x, and a correction to an earlier note in this
 * file. The shift hypothesis is CONFIRMED, not refuted. СНиП 1.04.03-85*
 * (Общие положения, cl. 19), the Soviet parent of this table, states the
 * durations assume "выполнение строительно-монтажных работ основными
 * строительными машинами в две смены, а остальных работ - в среднем в 1,5
 * смены" - main machines on TWO shifts, other works averaging 1.5. The
 * engine's productivity rates are single-shift. A single-shift programme
 * measured against a one-and-a-half-to-two-shift norm SHOULD sit above 1.0,
 * so a residual in this range is what the shift basis predicts rather than
 * evidence of a remaining modelling error. (Whether it is EXACTLY accounted
 * for is unproven - that would need the shift split per trade, which the
 * norm does not publish. Read the residual as consistent with the shift
 * basis, not as explained by it.)
 *
 * No correction factor has been applied, then or now. Dividing the engine's
 * output to make this pass would be inventing a rate silently and would
 * destroy the only external check the engine has. The band below is set
 * where the engine actually sits, so a REGRESSION is caught while whatever
 * remains stays visible.
 */

import { describe, it, expect } from "vitest";
import { generateSchedule } from "../index";
import { DEFAULT_PRODUCTIVITY } from "../constants";
import type { ConstructionMethod, ProjectInputs } from "../types";

interface NormRow {
  label: string;
  floors: number;
  areaSqm: number;
  units: number;
  method: ConstructionMethod;
  /** Normative total duration, months, site works only. */
  normMonths: number;
  /** Of which preparatory. */
  prepMonths: number;
}

// Табл. Б.5.1.1 rows 6 and 7. "Large-block" is read as the engine's precast
// family and "brick and small blocks" as its load-bearing masonry.
const NORM_ROWS: NormRow[] = [
  { label: "9-storey 4,000 m², large-block", floors: 9, areaSqm: 4000, units: 48, method: "PRECAST_CONCRETE", normMonths: 5.5, prepMonths: 0.5 },
  { label: "9-storey 4,000 m², monolithic", floors: 9, areaSqm: 4000, units: 48, method: "REINFORCED_CONCRETE", normMonths: 6.5, prepMonths: 0.5 },
  { label: "9-storey 4,000 m², brick", floors: 9, areaSqm: 4000, units: 48, method: "MASONRY_BLOCKWORK", normMonths: 8, prepMonths: 1 },
  { label: "9-storey 7,000 m², large-block", floors: 9, areaSqm: 7000, units: 84, method: "PRECAST_CONCRETE", normMonths: 7, prepMonths: 0.5 },
  { label: "5-storey 7,000 m², monolithic", floors: 5, areaSqm: 7000, units: 84, method: "REINFORCED_CONCRETE", normMonths: 8, prepMonths: 1 },
  { label: "5-storey 7,000 m², large-block", floors: 5, areaSqm: 7000, units: 84, method: "PRECAST_CONCRETE", normMonths: 7, prepMonths: 0.5 },
  { label: "5-storey 7,000 m², brick", floors: 5, areaSqm: 7000, units: 84, method: "MASONRY_BLOCKWORK", normMonths: 9, prepMonths: 1 },
  { label: "5-storey 5,000 m², brick", floors: 5, areaSqm: 5000, units: 60, method: "MASONRY_BLOCKWORK", normMonths: 7, prepMonths: 0.5 },
];

/** Four crews, which is what the comparison below is calibrated against. */
const CREWS = 4;

function siteMonths(row: NormRow): number {
  const inputs: ProjectInputs = {
    totalAreaSqm: row.areaSqm,
    numberOfFloors: row.floors,
    numberOfUnits: row.units,
    numberOfBasements: 1,
    crewSize: 4,
    crews: CREWS,
    productivityRates: DEFAULT_PRODUCTIVITY,
    constructionMethod: row.method,
    buildingType: "RESIDENTIAL_APARTMENT",
    startDate: new Date("2027-04-01"),
    workingDaysPerWeek: 5,
    country: "Kazakhstan",
  };
  const schedule = generateSchedule(inputs);
  const site = schedule.tasks.filter(
    (t) => !["DESIGN", "PERMITS", "PROCUREMENT"].includes(t.phase)
  );
  const start = Math.min(...site.map((t) => t.plannedStartDate.getTime()));
  const end = Math.max(...site.map((t) => t.plannedEndDate.getTime()));
  return (end - start) / 86_400_000 / 30.44;
}

describe("the engine against СП РК 1.03-102-2014* Табл. Б.5.1.1", () => {
  // siteMonths generates a whole schedule, so it is called ONCE per row and
  // the result reused. It used to be called twice - once for `months`, once
  // for `ratio` - which ran sixteen schedule generations instead of eight and,
  // worse, meant the figure the ordering tests read came from a different
  // invocation than the one the band tests read.
  const measured = NORM_ROWS.map((row) => {
    const months = siteMonths(row);
    return { row, months, ratio: months / row.normMonths };
  });

  // The gap is recorded, not corrected. If a future change moves the engine
  // closer to the norm this test fails and the band should be tightened; if
  // it moves further away, it fails and something has regressed. Either way
  // somebody has to look, which is the point.
  it.each(measured)("$row.label sits in the recorded band", ({ ratio }) => {
    // Measured 1.106-1.434. The band is deliberately tight: it is here to
    // catch a regression, not to be comfortable. If a change moves the engine
    // CLOSER to the norm this fails and the band should be tightened again;
    // if it drifts away it fails and something has broken. Either way a
    // person has to look, which is the point of the thing.
    expect(ratio).toBeGreaterThan(1.05);
    expect(ratio).toBeLessThan(1.55);
  });

  it("is systematically long rather than randomly wrong", () => {
    const ratios = measured.map((m) => m.ratio);
    const mean = ratios.reduce((a, b) => a + b, 0) / ratios.length;
    const spread = Math.max(...ratios) - Math.min(...ratios);
    // A consistent factor points at a structural cause - now the single-shift
    // against two-shift basis - whereas a wide spread would point at the
    // individual rates. The spread tightened from 0.42 to 0.33 when the
    // sequencing was corrected, which is itself evidence that what remains is
    // one systematic thing rather than eight separate rate errors.
    expect(mean).toBeGreaterThan(1.15);
    expect(mean).toBeLessThan(1.35);
    expect(spread).toBeLessThan(0.4);
  });

  // These are the assertions that genuinely pass on their own merits, and
  // they are the part of the norm the engine now reproduces correctly.
  describe("the orderings the norm requires", () => {
    const monthsFor = (label: string) =>
      measured.find((m) => m.row.label === label)!.months;

    it("builds brick more slowly than monolithic, not faster", () => {
      // The defect this caught: masonry cycled at 8 days per floor against
      // concrete's 10, so the engine had brick finishing FIRST - the opposite
      // of every source. Табл. Б.5.1.1 puts brick at 8 months against
      // monolithic's 6.5 over 9 storeys.
      expect(monthsFor("9-storey 4,000 m², brick")).toBeGreaterThan(
        monthsFor("9-storey 4,000 m², monolithic")
      );
      expect(monthsFor("5-storey 7,000 m², brick")).toBeGreaterThan(
        monthsFor("5-storey 7,000 m², monolithic")
      );

      // RECORDED FRAGILITY: the 5-storey margin is a single working day
      // (brick 247 against monolithic 246). The ordering is correct but it is
      // not comfortably correct, and a small change anywhere in the internal
      // trades could flip it. If this assertion starts failing, the ordering
      // is the thing to investigate - do not simply widen it.
      const margin =
        monthsFor("5-storey 7,000 m², brick") -
        monthsFor("5-storey 7,000 m², monolithic");
      expect(margin).toBeLessThan(0.2); // months - i.e. known to be thin
    });

    it("builds large-block faster than monolithic", () => {
      expect(monthsFor("9-storey 4,000 m², large-block")).toBeLessThan(
        monthsFor("9-storey 4,000 m², monolithic")
      );
      expect(monthsFor("5-storey 7,000 m², large-block")).toBeLessThan(
        monthsFor("5-storey 7,000 m², monolithic")
      );
    });

    it("takes longer on a bigger building of the same height", () => {
      expect(monthsFor("9-storey 7,000 m², large-block")).toBeGreaterThan(
        monthsFor("9-storey 4,000 m², large-block")
      );
      expect(monthsFor("5-storey 7,000 m², brick")).toBeGreaterThan(
        monthsFor("5-storey 5,000 m², brick")
      );
    });
  });
});
