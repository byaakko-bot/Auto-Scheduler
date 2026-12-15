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
 * WHAT THIS HARNESS CURRENTLY SHOWS, stated plainly because it is the most
 * important output of the calibration and must not be buried: the engine
 * produces schedules roughly 1.7-2.1x longer than the norm, consistently,
 * across every row. The spread tightened and the ordering came right once the
 * method cycles were corrected, but the level did not move. Two candidate
 * explanations, neither yet confirmed:
 *
 *   - The norm's tabulated durations already assume main machines on two
 *     shifts and other works on 1.5 shifts (СН РК 1.03-01-2023 cl. 5.3),
 *     while the engine's productivity rates are single-shift. That alone
 *     would account for most of a factor of two.
 *   - The engine may sequence trades more strictly than a real
 *     line-of-balance programme does.
 *
 * No correction factor has been applied. Dividing the engine's output by 1.9
 * to make this pass would be inventing a rate silently, and would destroy the
 * only external check the engine has. The band below is set where the engine
 * actually sits, so that a REGRESSION is caught while the gap stays visible.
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
    expect(ratio).toBeGreaterThan(1.5);
    expect(ratio).toBeLessThan(2.4);
  });

  it("is systematically long rather than randomly wrong", () => {
    const ratios = measured.map((m) => m.ratio);
    const mean = ratios.reduce((a, b) => a + b, 0) / ratios.length;
    const spread = Math.max(...ratios) - Math.min(...ratios);
    // A consistent factor points at a structural cause - the shift baseline
    // being the leading candidate - whereas a wide spread would point at the
    // individual rates. This records which of the two it is.
    expect(mean).toBeGreaterThan(1.6);
    expect(spread).toBeLessThan(0.7);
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
