/**
 * The seasonal model defers work rather than stretching it.
 *
 * The earlier model let an activity begin inside a closed season and simply
 * run slower, which arrived at roughly the right finish date for the wrong
 * reason: it reported concrete being poured in January, and gave its
 * predecessors float they did not have. These tests pin the behaviour that
 * replaced it - an activity waits for a month its trade can work in, and the
 * wait is a start constraint the solver reasons about.
 */

import { describe, it, expect } from "vitest";
import { ScheduleEngine, mergedConstraint } from "../index";
import { climateForCity, isWeatherBlocked, minTempFor } from "../weather";
import type { ProjectInputs, ScheduleConstraint } from "../types";

const astana = climateForCity("Astana")!;

function inputs(over: Partial<ProjectInputs> = {}): ProjectInputs {
  return {
    name: "Weather",
    code: "WX-001",
    country: "Kazakhstan",
    city: "Astana",
    buildingType: "RESIDENTIAL_HOUSE",
    constructionMethod: "REINFORCED_CONCRETE",
    totalAreaSqm: 600,
    numberOfFloors: 2,
    numberOfUnits: 4,
    numberOfBasements: 0,
    numberOfBuildings: 1,
    startDate: new Date("2027-10-01"),
    workingDaysPerWeek: 5,
    workingHoursPerDay: 8,
    crewSize: 20,
    crews: 1,
    holidays: [],
    productivityRates: {},
    climate: astana,
    ...over,
  } as unknown as ProjectInputs;
}

describe("weather stretches, and defers only where work genuinely stops", () => {
  it("does not start weather-sensitive work inside a closed season", () => {
    const schedule = new ScheduleEngine(inputs()).generate();

    const offenders = schedule.tasks.filter((t) => {
      if (t.isMilestone || t.durationDays <= 0) return false;
      const minTemp = minTempFor(t.baseCode ?? t.code, t.phase, false);
      if (minTemp === null) return false;
      return isWeatherBlocked(t.plannedStartDate, minTemp, astana);
    });

    // A start date inside a month the trade cannot work in is the bug this
    // replaced: the work was shown as under way through a Kazakh January.
    expect(
      offenders.map(
        (t) => `${t.code} starts ${t.plannedStartDate.toISOString().slice(0, 10)}`
      )
    ).toEqual([]);
  });

  it("pushes the programme out when the season closes on it", () => {
    // Same job, started in a month that runs straight into winter versus one
    // that gives the structure a clear run.
    const autumn = new ScheduleEngine(
      inputs({ startDate: new Date("2027-10-01") })
    ).generate();
    const spring = new ScheduleEngine(
      inputs({ startDate: new Date("2027-04-01") })
    ).generate();

    // The finish date, not the working-day count. Elapsed working days are
    // measured from each project's own start, and under a stretch model they
    // are not monotonic in the start date - which of the two spends more of
    // its structural work in the cold depends on where the activities land,
    // not on which month the job began. The handover date is monotonic and is
    // the figure a planner is held to.
    expect(autumn.projectEndDate.getTime()).toBeGreaterThan(
      spring.projectEndDate.getTime()
    );
  });

  it("says in the basis that the activity waited", () => {
    const schedule = new ScheduleEngine(inputs()).generate();
    const waited = schedule.tasks.filter((t) =>
      (t.durationBasis ?? "").includes("waits for a month")
    );

    expect(waited.length).toBeGreaterThan(0);
    // The explanation has to keep the work content separate from the wait, or
    // a planner sizing a gang from it would read the wrong number.
    for (const t of waited) {
      expect(t.durationBasis).toContain("Work content is unchanged");
    }
  });

  it("leaves a trade that never meets the cold alone", () => {
    // Design and permits are not weather-sensitive, so nothing should be
    // deferred and no basis should mention waiting.
    const schedule = new ScheduleEngine(inputs()).generate();
    const design = schedule.tasks.filter((t) => t.phase === "DESIGN");

    expect(design.length).toBeGreaterThan(0);
    for (const t of design) {
      expect(t.weatherDelayDays ?? 0).toBe(0);
      expect(t.durationBasis ?? "").not.toContain("waits for a month");
    }
  });

  it("still finishes when no climate is given", () => {
    const schedule = new ScheduleEngine(
      inputs({ climate: undefined } as Partial<ProjectInputs>)
    ).generate();

    expect(schedule.tasks.length).toBeGreaterThan(0);
    for (const t of schedule.tasks) {
      expect(t.weatherDelayDays ?? 0).toBe(0);
    }
  });
});

describe("a deferral does not overrule the planner", () => {
  it("takes the later of two start-no-earlier-than dates", () => {
    expect(mergedConstraint({ type: "SNET", offset: 10 }, 40)).toEqual({
      type: "SNET",
      offset: 40,
    });
    expect(mergedConstraint({ type: "SNET", offset: 60 }, 40)).toEqual({
      type: "SNET",
      offset: 60,
    });
  });

  it("creates a constraint where there was none", () => {
    expect(mergedConstraint(undefined, 40)).toEqual({
      type: "SNET",
      offset: 40,
    });
  });

  it("leaves a date somebody chose in place", () => {
    // A must-start-on is a commitment; a monthly mean is a model. The
    // activity keeps its pinned date and takes the span allowance instead.
    const pinned: ScheduleConstraint = { type: "MSO", offset: 5 };
    expect(mergedConstraint(pinned, 40)).toEqual(pinned);
  });

  it("changes nothing when there is nothing to defer", () => {
    expect(mergedConstraint(undefined, undefined)).toBeUndefined();
    expect(mergedConstraint(undefined, 0)).toBeUndefined();
    expect(mergedConstraint({ type: "SNET", offset: 7 }, 0)).toEqual({
      type: "SNET",
      offset: 7,
    });
  });
});
