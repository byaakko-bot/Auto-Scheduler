import { describe, it, expect } from "vitest";
import { escalationsOf, isVerdictStale } from "../fitVerdict";

describe("a verdict about a date the project no longer has is stale", () => {
  it("is stale when the target has moved", () => {
    expect(
      isVerdictStale("2027-03-03T00:00:00.000Z", new Date("2027-06-30"))
    ).toBe(true);
  });

  it("is stale when the target was removed, or added", () => {
    expect(isVerdictStale("2027-03-03T00:00:00.000Z", null)).toBe(true);
    expect(isVerdictStale(null, new Date("2027-03-03"))).toBe(true);
  });

  it("is fresh when the date is the same, whatever the time of day", () => {
    expect(
      isVerdictStale("2027-03-03T00:00:00.000Z", new Date("2027-03-03T23:00:00Z"))
    ).toBe(false);
    expect(isVerdictStale(null, null)).toBe(false);
  });
});

describe("only what the search added counts as a measure", () => {
  it("does not report the planner's own resourcing as a measure", () => {
    // The search started at six crews and a six-day week, so neither was ever
    // tested against anything lower and neither is something it found to be
    // necessary. Absolute thresholds listed both.
    expect(
      escalationsOf(
        { crews: 6, winterMeasures: false, workingDaysPerWeek: 6 },
        { crews: 6, workingDaysPerWeek: 6 }
      )
    ).toEqual([]);
  });

  it("reports what it genuinely escalated", () => {
    expect(
      escalationsOf(
        { crews: 8, winterMeasures: true, workingDaysPerWeek: 7 },
        { crews: 2, workingDaysPerWeek: 5 }
      )
    ).toEqual([
      "8 crews per trade",
      "winter working under heating and hoarding",
      "a 7-day working week",
    ]);
  });

  it("reports winter measures however they got there", () => {
    // A planner who pinned them still needs to see them, and to see the cost
    // warning that rides with them.
    expect(
      escalationsOf(
        { crews: 1, winterMeasures: true, workingDaysPerWeek: 5 },
        { crews: 1, workingDaysPerWeek: 5 }
      )
    ).toEqual(["winter working under heating and hoarding"]);
  });

  it("falls back sanely for a verdict stored before the baseline existed", () => {
    expect(
      escalationsOf({ crews: 4, winterMeasures: false, workingDaysPerWeek: 7 })
    ).toEqual(["4 crews per trade", "a 7-day working week"]);
  });
});
