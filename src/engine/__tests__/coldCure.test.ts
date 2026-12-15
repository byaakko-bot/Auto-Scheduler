import { describe, it, expect } from "vitest";
import { COLD_CURE_FACTOR, coldCureFactor, coldMonthFactor } from "../normative";
import {
  PHASE_COLD_RESPONSE,
  WET_DESPITE_DRY_NETWORK,
  coldPenaltyDays,
  coldResponseFor,
} from "../weather";
import { DEFAULT_PRODUCTIVITY } from "../constants";
import { normCoefficient } from "../durationCalculator";
import { inputsForOneLocation, deriveLocations } from "../locations";
import { LOW_RISE_COEFFICIENT, ZADEL_CURVE_SCHOOL } from "../normative";
import { normativeCurveAt } from "../sCurve";
import { generateSchedule } from "../index";
import type { ProjectInputs } from "../types";

describe("the graded cure table is actually reachable", () => {
  // The defect: coldMonthFactor returned 1 above the +5 °C measures threshold
  // and only then consulted the cure table, where every temperature below 5
  // fell through to the deepest band. The result was a step function - 1.0
  // above +5 °C, 2.4 below - and the 15-10 °C and 10-5 °C rows of the DIN
  // table were dead code. A cure lengthens from about +15 °C downwards;
  // winter MEASURES begin at +5 °C. Two different temperatures.
  it("reaches every band through coldMonthFactor, not just the deepest", () => {
    const frame = PHASE_COLD_RESPONSE.STRUCTURE;
    const factors = [20, 12, 7, 0].map((t) => coldMonthFactor(t, frame));
    expect(new Set(factors).size).toBe(4);
    // Monotonic: colder is never quicker.
    for (let i = 1; i < factors.length; i++) {
      expect(factors[i]).toBeGreaterThan(factors[i - 1]);
    }
  });

  it("uses every band in the published table", () => {
    const reached = new Set(
      [20, 12, 7, -14.5].map((t) => coldCureFactor(t))
    );
    expect(reached.size).toBe(COLD_CURE_FACTOR.length);
  });

  // DIN writes the row as "10 bis 5 °C", so a surface at exactly 5 °C is in
  // it. A strict > put 5 °C in the band below.
  it("includes a band's lower bound in that band", () => {
    expect(coldCureFactor(15)).toBe(1.0);
    expect(coldCureFactor(10)).toBe(1.75);
    expect(coldCureFactor(5)).toBe(2.5);
    expect(coldCureFactor(4.9)).toBe(3.0);
  });

  it("leaves summer alone", () => {
    expect(coldMonthFactor(20, PHASE_COLD_RESPONSE.STRUCTURE)).toBe(1);
    expect(coldMonthFactor(20, PHASE_COLD_RESPONSE.ENVELOPE)).toBe(1);
  });
});

describe("a basement wall is wet work in any network", () => {
  // F2 is in-situ reinforced concrete whatever the frame above it is. It used
  // to carry an entry of +5 in COLD_TOLERANT_ACTIVITIES to say "not
  // tolerant", which the regime rewrite silently turned into a hard STOP at
  // +5 °C - so basement walls in a modular or precast job lost their whole
  // winter, reinstating for one activity the behaviour this model removes.
  it("does not manufacture a stop for F2 in a dry network", () => {
    const dry = coldResponseFor("F2", "FOUNDATIONS", true);
    const wet = coldResponseFor("F2", "FOUNDATIONS", false);
    expect(dry).toEqual(wet);
    expect(dry!.stopBelowC).toBeNull();
    expect(dry!.cureShare).toBeGreaterThan(0);
  });

  it("still lets the dry frame itself carry on", () => {
    expect(coldResponseFor("ST1", "STRUCTURE", true)!.stopBelowC).toBe(-20);
    expect(WET_DESPITE_DRY_NETWORK.has("ST1")).toBe(false);
  });
});

describe("the low-rise coefficient reads the building, not the slice", () => {
  const nineStorey: ProjectInputs = {
    totalAreaSqm: 8000,
    numberOfFloors: 9,
    numberOfUnits: 96,
    numberOfBasements: 1,
    crewSize: 4,
    crews: 2,
    productivityRates: DEFAULT_PRODUCTIVITY,
    constructionMethod: "REINFORCED_CONCRETE",
    buildingType: "RESIDENTIAL_APARTMENT",
    startDate: new Date("2027-04-01"),
    workingDaysPerWeek: 5,
  };

  // Per-location scheduling splits a stack into one set of activities per
  // floor and sets numberOfFloors to 1 on each. Reading the storey test off
  // that made a nine-storey tower look like a bungalow and gave the whole
  // programme a silent 30% discount - but only when a planner turned
  // per-location scheduling on, which is the worst way for a bug to behave.
  it("does not discount a tower because its floors were split up", () => {
    expect(normCoefficient(nineStorey)).toBe(1);
    const perFloor = inputsForOneLocation(
      nineStorey,
      deriveLocations({ ...nineStorey, perLocation: true })
    );
    expect(perFloor.numberOfFloors).toBe(1);
    expect(normCoefficient(perFloor)).toBe(1);
  });

  it("still discounts a genuinely low-rise building split by building", () => {
    const houses: ProjectInputs = {
      ...nineStorey,
      numberOfFloors: 2,
      numberOfBuildings: 12,
      perLocation: true,
    };
    const perBuilding = inputsForOneLocation(houses, deriveLocations(houses));
    expect(normCoefficient(perBuilding)).toBe(LOW_RISE_COEFFICIENT);
  });

  // Per-location scheduling legitimately shortens a programme a lot, because
  // trades work different floors at once - so comparing the two totals proves
  // nothing either way. What matters is that no activity of a nine-storey
  // building claims the low-rise coefficient, whichever way it was scheduled.
  it("claims no low-rise discount anywhere in a split tower", () => {
    const split = generateSchedule({ ...nineStorey, perLocation: true });
    expect(split.tasks.length).toBeGreaterThan(20);
    for (const t of split.tasks) {
      expect(t.durationBasis ?? "", t.code).not.toMatch(/9\.1\.3/);
    }
  });
});

describe("the winter is charged once, not on top of itself", () => {
  const frame = PHASE_COLD_RESPONSE.STRUCTURE;
  const deepWinter = (days: number) => Array<number>(days).fill(-14.5);

  // The defect: the penalty was (factor - 1) per ELAPSED day, charged on a
  // span that already contained the previous pass's allowance. The engine
  // re-solved, handed the longer span back, and charged the surcharge again
  // on the days the surcharge itself had created. For factor > 2 there was no
  // fixed point: a 20-day winter frame activity ran 28 -> 68 -> 124 -> 202 ->
  // 311 -> 464 days and stopped only because the pass limit ran out.
  it("converges instead of compounding when the span is fed back", () => {
    const content = 20;
    let span = content;
    const seen: number[] = [];
    for (let pass = 0; pass < 8; pass++) {
      const penalty = Math.ceil(coldPenaltyDays(deepWinter(span), frame, content));
      span = content + penalty;
      seen.push(span);
    }
    // Settled immediately and stayed there, rather than merely being bounded
    // by the pass limit: the engine runs six passes and the per-elapsed-day
    // form needed about seven to converge, so a planner's number moved with
    // the iteration cap. Every pass after the first must agree.
    expect(new Set(seen.slice(1)).size).toBe(1);
    const factor = coldMonthFactor(-14.5, frame);
    expect(span).toBe(Math.ceil(content * factor));
  });

  // The stretch is charged on work CONTENT, so a content day whose month
  // costs 2.4x legitimately adds 1.4 days - that is what a stretch means. The
  // invariant worth pinning is the one the old arithmetic broke: the elapsed
  // span settles at exactly factor x content, for every regime.
  it("settles at factor x content for every trade", () => {
    for (const [phase, regime] of Object.entries(PHASE_COLD_RESPONSE)) {
      if (regime.stopBelowC !== null) continue; // deferral, not a stretch
      const content = 30;
      const factor = coldMonthFactor(-14.5, regime);
      const penalty = coldPenaltyDays(deepWinter(content), regime, content);
      expect(content + penalty, phase).toBeCloseTo(content * factor, 6);
    }
  });

  it("charges nothing for a summer span", () => {
    expect(coldPenaltyDays(Array<number>(30).fill(20), frame, 30)).toBe(0);
  });
});

describe("the published progress curve is actually wired up", () => {
  // normativePct is non-null only when buildingType is supplied, and the
  // production caller did not supply it - so the only external check the
  // engine has on its own S-curve shape returned null on every request.
  it("returns a curve for a residential project", () => {
    const first = normativeCurveAt(0, "RESIDENTIAL_APARTMENT");
    const mid = normativeCurveAt(0.5, "RESIDENTIAL_APARTMENT");
    const end = normativeCurveAt(1, "RESIDENTIAL_APARTMENT");
    expect(first).not.toBeNull();
    expect(end).toBe(100);
    expect(mid!).toBeGreaterThan(first!);
    expect(mid!).toBeLessThan(end!);
  });

  // The published figures are cumulative percentages at the END of each
  // month, so month 1's 11% belongs at fraction 1/7, not at fraction 0. The
  // overlay used to open at 11% on day one - a whole period early, for its
  // entire length.
  it("starts at zero, not at the first month's figure", () => {
    expect(normativeCurveAt(0, "RESIDENTIAL_APARTMENT")).toBe(0);
    expect(normativeCurveAt(1 / 7, "RESIDENTIAL_APARTMENT")).toBeCloseTo(11, 6);
  });

  // ZADEL_CURVE_SCHOOL ends in a null: the source extract elides the months
  // between 58% and 100%, and writing them as adjacent points would invent a
  // 42-point jump in a single month.
  it("stops where the source reading stops instead of inventing a jump", () => {
    expect(ZADEL_CURVE_SCHOOL.at(-1)).toBeNull();
    expect(normativeCurveAt(1, "EDUCATION")).toBeNull();
    expect(normativeCurveAt(0.5, "EDUCATION")).not.toBeNull();
  });
});
