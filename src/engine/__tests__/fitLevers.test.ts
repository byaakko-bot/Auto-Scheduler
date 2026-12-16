import { describe, it, expect } from "vitest";
import { generateWithinTarget } from "../fit";
import { DEFAULT_PRODUCTIVITY } from "../constants";
import { ASTANA } from "../weather";
import type { ProjectInputs } from "../types";

const astanaWinterJob = (o: Partial<ProjectInputs> = {}): ProjectInputs => ({
  totalAreaSqm: 9645.9,
  numberOfFloors: 5,
  numberOfUnits: 243,
  numberOfBasements: 1,
  crewSize: 20,
  crews: 1,
  productivityRates: DEFAULT_PRODUCTIVITY,
  constructionMethod: "AAC_BLOCKS",
  buildingType: "RESIDENTIAL_APARTMENT",
  startDate: new Date("2026-10-01"),
  workingDaysPerWeek: 5,
  workingHoursPerDay: 9,
  country: "Kazakhstan",
  climate: ASTANA,
  designComplete: true,
  permitsObtained: true,
  ...o,
});

describe("the search is ranked by the date, not by the working-day count", () => {
  // Working days are elapsed days from the project's own start on its own
  // calendar, so they are not comparable between calendars: a five-day week
  // can report FEWER working days than a seven-day week while finishing months
  // later. fit.ts ranked `best` on projectDurationWorkingDays, so once the
  // search spans working weeks it returned the later-finishing programme and
  // called it the best achievable.
  it("never returns a programme that another attempt beat to the finish", () => {
    const r = generateWithinTarget(
      astanaWinterJob({ targetEndDate: new Date("2027-03-03") }),
      { maxCrews: 8 }
    );
    const best = r.schedule.projectEndDate.getTime();
    for (const a of r.attempts) {
      expect(
        a.finishDate.getTime(),
        `attempt ${JSON.stringify(a.levers)} finishes ${a.finishDate
          .toISOString()
          .slice(0, 10)}, before the returned ${r.schedule.projectEndDate
          .toISOString()
          .slice(0, 10)}`
      ).toBeGreaterThanOrEqual(best);
    }
  });

  it("reports a finish date on every attempt, not just a day count", () => {
    const r = generateWithinTarget(astanaWinterJob(), { maxCrews: 3 });
    expect(r.attempts.length).toBeGreaterThan(0);
    for (const a of r.attempts) expect(a.finishDate).toBeInstanceOf(Date);
  });
});

describe("the search does not give up at the first plateau", () => {
  // Duration is a ceil-ed step function of crews, so one-crew plateaus are
  // everywhere and do not mean the lever is exhausted. The old break fired on
  // a single flat step and reported a gap it had not actually tried to close.
  it("keeps going past a crew count that bought nothing", () => {
    // An unreachable target, so the stage is forced to exhaust rather than
    // stopping at the first configuration that happens to fit.
    const r = generateWithinTarget(
      astanaWinterJob({ targetEndDate: new Date("2027-03-03") }),
      { maxCrews: 8 }
    );
    const crewsTried = r.attempts
      .filter((a) => !a.levers.winterMeasures && a.levers.workingDaysPerWeek === 5)
      .map((a) => a.levers.crews);
    expect(Math.max(...crewsTried)).toBe(8);
  });
});

describe("winter measures are a lever the search can pull", () => {
  it("tries heating and hoarding before reporting a date unreachable", () => {
    const r = generateWithinTarget(
      astanaWinterJob({ targetEndDate: new Date("2027-03-03") }),
      { maxCrews: 8 }
    );
    expect(r.attempts.some((a) => a.levers.winterMeasures)).toBe(true);
  });

  it("holds a date that needs them, and says that it needed them", () => {
    // Far enough out that the job fits, but only if the winter is worked
    // through rather than waited out.
    const r = generateWithinTarget(
      astanaWinterJob({
        targetEndDate: new Date("2027-11-01"),
        workingDaysPerWeek: 7,
      }),
      { maxCrews: 8 }
    );
    expect(r.achieved).toBe(true);
    expect(r.schedule.projectEndDate.getTime()).toBeLessThanOrEqual(
      new Date("2027-11-01").getTime()
    );
  });

  it("does not pull a lever it did not need", () => {
    // A generous target from a spring start. Crews still have to be resourced
    // - one gang per trade does not build a five-storey block in two years -
    // but nothing beyond the first stage should be reached.
    const r = generateWithinTarget(
      astanaWinterJob({
        startDate: new Date("2027-04-01"),
        workingDaysPerWeek: 7,
        targetEndDate: new Date("2029-04-01"),
      }),
      { maxCrews: 8 }
    );
    expect(r.achieved).toBe(true);
    expect(r.levers.winterMeasures).toBe(false);
    expect(r.levers.workingDaysPerWeek).toBe(7);
    // And it is the FEWEST crews that hold the date: every lower count was
    // tried and missed.
    for (const a of r.attempts) {
      if (a.crews < r.levers.crews) expect(a.feasible).toBe(false);
    }
  });
});

describe("a date it cannot hold is explained, not refused", () => {
  it("still returns a real schedule, with the overrun and what drives it", () => {
    const r = generateWithinTarget(
      astanaWinterJob({ targetEndDate: new Date("2027-03-03") }),
      { maxCrews: 8 }
    );
    expect(r.achieved).toBe(false);
    expect(r.schedule.tasks.length).toBeGreaterThan(0);
    expect(r.overrunWorkingDays).toBeGreaterThan(0);
    // The composition must account for the critical path it is describing.
    const total = r.criticalPathComposition.reduce((n, c) => n + c.days, 0);
    expect(total).toBeGreaterThan(0);
    for (const c of r.criticalPathComposition) {
      expect([
        "CURE",
        "STATUTORY",
        "OFF_SITE_LEAD",
        "WEATHER",
        "SEQUENCING",
        "LABOUR",
      ]).toContain(c.reason);
    }
  });
});

describe("the overrun account adds up", () => {
  // The composition is read by a planner as "where did my programme go", so
  // its days have to be days of the programme. Summing every critical
  // activity instead double-counts floors that run in parallel - it reported
  // 357 days of labour on a 218-day programme.
  it("does not attribute more days than the programme has", () => {
    const r = generateWithinTarget(
      astanaWinterJob({ targetEndDate: new Date("2027-03-03") }),
      { maxCrews: 8 }
    );
    const total = r.criticalPathComposition.reduce((n, c) => n + c.days, 0);
    expect(total).toBeGreaterThan(0);
    expect(total).toBeLessThanOrEqual(r.schedule.projectDurationWorkingDays);
  });
});

describe("the account holds for a network full of overlaps", () => {
  // The warehouse network hangs trades off START-to-start links, so
  // consecutive critical activities run together for most of their length.
  // Summing their durations came to 245 days of a 220-day programme.
  it("never attributes more than the programme, overlapping links and all", () => {
    for (const method of [
      "REINFORCED_CONCRETE",
      "MASONRY_BLOCKWORK",
      "PRECAST_CONCRETE",
      "AAC_BLOCKS",
    ] as const) {
      for (const floors of [1, 5]) {
        const r = generateWithinTarget(
          astanaWinterJob({
            constructionMethod: method,
            numberOfFloors: floors,
            buildingType: floors === 1 ? "INDUSTRIAL_WAREHOUSE" : "RESIDENTIAL_APARTMENT",
            targetEndDate: new Date("2027-03-03"),
          }),
          { maxCrews: 4 }
        );
        const total = r.criticalPathComposition.reduce((n, c) => n + c.days, 0);
        expect(
          total,
          `${method} ${floors}fl attributed ${total}d of a ${r.schedule.projectDurationWorkingDays}d programme`
        ).toBeLessThanOrEqual(r.schedule.projectDurationWorkingDays);
        expect(total).toBeGreaterThan(0);
      }
    }
  });
});

describe("an explicit choice about the cold is respected", () => {
  // The settings form offers "Never, let the cold slow the work". The search
  // overrode it: every stage set winterMeasures from its own escalation plan,
  // so a planner who had said no got a schedule built on heating anyway.
  it("never takes winter measures when the planner has said no", () => {
    const r = generateWithinTarget(
      astanaWinterJob({
        winterMeasures: false,
        targetEndDate: new Date("2027-03-03"),
      }),
      { maxCrews: 4 }
    );
    expect(r.attempts.every((a) => !a.levers.winterMeasures)).toBe(true);
    expect(r.levers.winterMeasures).toBe(false);
  });

  it("always takes them when the planner has said to", () => {
    const r = generateWithinTarget(
      astanaWinterJob({
        winterMeasures: true,
        targetEndDate: new Date("2027-03-03"),
      }),
      { maxCrews: 4 }
    );
    expect(r.attempts.every((a) => a.levers.winterMeasures)).toBe(true);
    expect(r.levers.winterMeasures).toBe(true);
  });

  it("decides for itself when nobody has said", () => {
    const r = generateWithinTarget(
      astanaWinterJob({ targetEndDate: new Date("2027-03-03") }),
      { maxCrews: 4 }
    );
    expect(r.attempts.some((a) => a.levers.winterMeasures)).toBe(true);
    expect(r.attempts.some((a) => !a.levers.winterMeasures)).toBe(true);
  });
});
