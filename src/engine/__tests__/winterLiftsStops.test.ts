import { describe, it, expect } from "vitest";
import { COLD_REGIME, coldMonthFactor, ENCLOSURE_TEMP_C } from "../normative";
import { coldPenaltyDays, PHASE_COLD_RESPONSE, ASTANA } from "../weather";
import { ScheduleEngine } from "../index";
import { DEFAULT_PRODUCTIVITY } from "../constants";
import type { ProjectInputs } from "../types";

describe("heating is never free", () => {
  // Between the measures threshold (+5 °C) and the cure baseline (+15 °C),
  // meanC < measuresBelowC is false, so protection was 1 - while the enclosure
  // still lifted the cure to 1.0. Turning winter measures on therefore removed
  // the cure stretch in that whole band and charged nothing for the heating
  // that removed it.
  it("charges the protection whenever the enclosure is doing work", () => {
    const frame = COLD_REGIME.STRUCTURE;
    for (const mean of [6, 8, 10, 12, 14]) {
      const bare = coldMonthFactor(mean, frame);
      const heated = coldMonthFactor(mean, frame, ENCLOSURE_TEMP_C);
      expect(bare, `${mean} °C: nothing to buy back`).toBeGreaterThan(1);
      // Heating helps...
      expect(heated).toBeLessThan(bare);
      // ...but it is not free: the hoarding and monitoring are still charged.
      expect(heated, `${mean} °C: heated factor ${heated} is a free lunch`).toBeGreaterThan(1);
    }
  });

  it("charges nothing at all when the enclosure is not needed", () => {
    const frame = COLD_REGIME.STRUCTURE;
    for (const mean of [16, 20, 25]) {
      expect(coldMonthFactor(mean, frame, ENCLOSURE_TEMP_C)).toBeCloseTo(1, 6);
    }
  });
});

describe("nothing is impossible in winter - it costs more", () => {
  // A trade with a hard stopBelowC was deferred out of the cold month whatever
  // the planner had set, so winter measures were a complete no-op for exactly
  // the trades the planner buys heaters for. The product rule is that heating
  // and hoarding make the work possible; it is the cost that changes.
  const earthworks = PHASE_COLD_RESPONSE.EARTHWORKS;
  const deepWinter = [-15, -15, -15, -15, -15];

  it("stops the work when nobody is heating", () => {
    expect(earthworks.stopBelowC).not.toBeNull();
    const stopped = coldPenaltyDays(deepWinter, earthworks, 5);
    expect(stopped).toBe(5); // every day gone
  });

  it("works through it under measures, and charges for doing so", () => {
    const worked = coldPenaltyDays(deepWinter, earthworks, 5, ENCLOSURE_TEMP_C);
    // Not a whole month lost...
    expect(worked).toBeLessThan(5);
    // ...and not free either.
    expect(worked).toBeGreaterThan(0);
  });

  it("defers nothing on a project taking winter measures", () => {
    const job = (winterMeasures?: boolean): ProjectInputs => ({
      totalAreaSqm: 9645.9,
      numberOfFloors: 5,
      numberOfUnits: 243,
      numberOfBasements: 1,
      crewSize: 20,
      crews: 4,
      productivityRates: DEFAULT_PRODUCTIVITY,
      constructionMethod: "AAC_BLOCKS",
      buildingType: "RESIDENTIAL_APARTMENT",
      startDate: new Date("2026-11-01"),
      workingDaysPerWeek: 7,
      country: "Kazakhstan",
      climate: ASTANA,
      designComplete: true,
      permitsObtained: true,
      winterMeasures,
    });
    const bare = new ScheduleEngine(job(false)).generate();
    const heated = new ScheduleEngine(job(true)).generate();
    const waits = (s: typeof bare) =>
      s.tasks.filter((t) => (t.durationBasis ?? "").includes("waits for a month")).length;

    expect(waits(bare), "an unheated winter start should defer something").toBeGreaterThan(0);
    expect(waits(heated), "heating should leave nothing waiting for spring").toBe(0);
    // And it should finish sooner for it.
    expect(heated.projectDurationWorkingDays).toBeLessThanOrEqual(
      bare.projectDurationWorkingDays
    );
  });
});
