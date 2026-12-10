// Phase 1 regression tests.
//
// Each block reproduces a defect found in the 17 Aug engine against the
// reference project from the brief: 12 two-storey houses, 1,560 m², 12 units,
// AAC panels, no basement, one crew per trade, five-day week.

import { describe, expect, it } from "vitest";
import { ScheduleEngine } from "../index";
import { DEFAULT_PRODUCTIVITY, cycleFloorDays } from "../constants";
import { BASEMENT_WALL_CYCLE_DAYS_PER_LEVEL } from "../assumptions";
import { selectTemplate } from "../templateSelector";
import type { BuildingType, ConstructionMethod, ProjectInputs } from "../types";

function reference(over: Partial<ProjectInputs> = {}): ProjectInputs {
  return {
    totalAreaSqm: 1560,
    numberOfFloors: 2,
    numberOfUnits: 12,
    numberOfBasements: 0,
    numberOfBuildings: 12,
    crewSize: 20,
    crews: 1,
    productivityRates: DEFAULT_PRODUCTIVITY,
    constructionMethod: "AAC_PANELS" as ConstructionMethod,
    buildingType: "RESIDENTIAL_HOUSE" as BuildingType,
    startDate: new Date(Date.UTC(2027, 2, 1)),
    workingDaysPerWeek: 5,
    workingHoursPerDay: 8,
    ...over,
  };
}

const generate = (over: Partial<ProjectInputs> = {}) =>
  new ScheduleEngine(reference(over)).generate();

const task = (s: ReturnType<typeof generate>, code: string) =>
  s.tasks.find((t) => t.code === code);

const predsOf = (s: ReturnType<typeof generate>, code: string) =>
  task(s, code)!.predecessors.map((p) => p.code);

// ─────────────────────────────────────────────────────────────────────
// 1. Phantom basement
// ─────────────────────────────────────────────────────────────────────

describe("a building with no basement has no basement walls", () => {
  it("omits F2 entirely when numberOfBasements is 0", () => {
    const s = generate();
    expect(task(s, "F2")).toBeUndefined();
  });

  it("no longer puts 16 days of basement walls on the critical path", () => {
    // The defect: F2 was unconditional, 16 working days, and critical — in a
    // two-storey house with no basement at all.
    const s = generate();
    const critical = s.tasks.filter((t) => t.isCritical).map((t) => t.name);
    expect(critical).not.toContain("Basement Walls");
  });

  it("hangs the superstructure off the foundations, not off a missing task", () => {
    const s = generate();
    expect(predsOf(s, "ST1")).toContain("F1");
    expect(predsOf(s, "ST1")).not.toContain("F2");
  });

  // Where the membrane sits in the sequence is asserted separately below; here
  // the point is only that it is still attached to something that exists.
  it("does not leave the membrane pointing at a removed task", () => {
    const s = generate();
    expect(predsOf(s, "F3")).not.toContain("F2");
    expect(predsOf(s, "F3").length).toBeGreaterThan(0);
  });

  // buildScheduleNodes drops links whose target is absent, silently. A task
  // can therefore lose its only predecessor and float to day one without any
  // error being raised, which is how this defect stayed invisible.
  it("leaves no dependency pointing at an activity that is not in the network", () => {
    for (const basements of [0, 1, 2]) {
      const template = selectTemplate("RESIDENTIAL_HOUSE", "AAC_PANELS", {
        numberOfBasements: basements,
      });
      const codes = new Set(template.map((t) => t.code));
      const broken = template.flatMap((t) =>
        t.predecessors
          .filter((p) => !codes.has(p.code))
          .map((p) => `${p.code}->${t.code}`)
      );
      expect(broken, `${basements} basement(s)`).toEqual([]);
    }
  });

  it("still builds basement walls when there is a basement", () => {
    const s = generate({ numberOfBasements: 1 });
    expect(task(s, "F2")).toBeDefined();
    expect(predsOf(s, "ST1")).toContain("F2");
  });

  it("measures a slab membrane, not applied tanking, when there is no basement", () => {
    const s = generate();
    // SLAB_MEMBRANE is sheet DPM rolled over blinding at 800 m²/day.
    // WATERPROOFING is tanking brushed onto retaining walls at 120 m²/day.
    expect(task(s, "F3")!.productivityCode).toBe("SLAB_MEMBRANE");
  });

  it("measures applied tanking when there is a basement", () => {
    const s = generate({ numberOfBasements: 1 });
    expect(task(s, "F3")!.productivityCode).toBe("WATERPROOFING");
  });

  it("does not describe a slab membrane as basement waterproofing", () => {
    expect(task(generate(), "F3")!.name).not.toMatch(/basement/i);
    expect(task(generate({ numberOfBasements: 1 }), "F3")!.name).toMatch(
      /basement/i
    );
  });

  // F2 in the industrial template is "Holding-Down Bolts & Grouting" — a
  // steel-frame activity that has nothing to do with basements.
  it("leaves the industrial template's F2 alone", () => {
    for (const basements of [0, 1]) {
      const template = selectTemplate("INDUSTRIAL_WAREHOUSE", "STEEL_FRAME", {
        numberOfBasements: basements,
      });
      const f2 = template.find((t) => t.code === "F2");
      expect(f2, `${basements} basement(s)`).toBeDefined();
      expect(f2!.name).toBe("Holding-Down Bolts & Grouting");
    }
  });
});

// ─────────────────────────────────────────────────────────────────────
// 1b. A damp-proof membrane goes under the slab, not after it
// ─────────────────────────────────────────────────────────────────────

describe("the membrane is laid before the slab is poured", () => {
  it("runs excavation -> membrane -> foundations when there is no basement", () => {
    const s = generate();
    expect(predsOf(s, "F3")).toEqual(["E1"]);
    expect(predsOf(s, "F1")).toContain("F3");
    // The direct E1 link is now redundant: F3 already waits on it.
    expect(predsOf(s, "F1")).not.toContain("E1");
  });

  it("finishes the membrane before the pour starts", () => {
    const s = generate();
    expect(task(s, "F3")!.plannedEndDate.getTime()).toBeLessThan(
      task(s, "F1")!.plannedStartDate.getTime()
    );
  });

  // Tanking a basement is the opposite case: it is applied to the outside of
  // retaining walls that have to exist first.
  it("still tanks the basement after the walls are cast", () => {
    const s = generate({ numberOfBasements: 1 });
    expect(predsOf(s, "F3")).toEqual(["F2"]);
    expect(predsOf(s, "F1")).toContain("E1");
    expect(task(s, "F3")!.plannedStartDate.getTime()).toBeGreaterThan(
      task(s, "F2")!.plannedStartDate.getTime()
    );
  });

  it("keeps the building permit gating the foundations either way", () => {
    for (const numberOfBasements of [0, 1]) {
      expect(
        predsOf(generate({ numberOfBasements }), "F1"),
        `${numberOfBasements} basement(s)`
      ).toContain("P2");
    }
  });
});

// ─────────────────────────────────────────────────────────────────────
// 1c. Basement walls scale with the number of levels
// ─────────────────────────────────────────────────────────────────────

describe("basement walls scale with depth", () => {
  // The defect: BASEMENT_WALLS was max(14, 21 x structureFactor) — no
  // reference to basement count at all, so two levels of retaining wall took
  // exactly as long as one.
  it("takes longer for two levels than for one", () => {
    const one = task(generate({ numberOfBasements: 1 }), "F2")!.durationDays;
    const two = task(generate({ numberOfBasements: 2 }), "F2")!.durationDays;
    expect(two).toBeGreaterThan(one);
    expect(two / one).toBeGreaterThan(1.8);
    expect(two / one).toBeLessThan(2.2);
  });

  it("is driven by wall area, not by a fixed figure", () => {
    const f2 = task(generate({ numberOfBasements: 1 }), "F2")!;
    expect(f2.productivityCode).toBe("CONCRETE_WALL");
    expect(f2.quantityUnit).toBe("m2");
    expect(f2.quantity).toBeGreaterThan(0);
  });

  it("measures twice the wall area for twice the levels", () => {
    const one = task(generate({ numberOfBasements: 1 }), "F2")!.quantity!;
    const two = task(generate({ numberOfBasements: 2 }), "F2")!.quantity!;
    expect(two / one).toBeCloseTo(2, 1);
  });

  it("scales with the number of separate buildings", () => {
    const oneBuilding = task(
      generate({ numberOfBasements: 1, numberOfBuildings: 1 }),
      "F2"
    )!.quantity!;
    const twelve = task(
      generate({ numberOfBasements: 1, numberOfBuildings: 12 }),
      "F2"
    )!.quantity!;
    expect(twelve).toBeGreaterThan(oneBuilding);
  });

  it("explains the derivation instead of claiming a lead time", () => {
    const basis = task(generate({ numberOfBasements: 1 }), "F2")!.durationBasis ?? "";
    expect(basis).not.toMatch(/lead-time/i);
    expect(basis).toMatch(/m2/i);
  });

  // Each level is a formwork-rebar-pour-cure-strike lift. Labour does not
  // compress curing, so crews cannot take it below the cycle.
  it("never goes below the lift cycle however many crews are assigned", () => {
    for (const numberOfBasements of [1, 2]) {
      const f2 = task(
        generate({ numberOfBasements, crews: 20 }),
        "F2"
      )!;
      expect(f2.durationDays, `${numberOfBasements} level(s)`).toBe(
        BASEMENT_WALL_CYCLE_DAYS_PER_LEVEL * numberOfBasements
      );
    }
  });

  it("reports the same floor to the recovery planner", () => {
    // Recovery reads this helper to clamp what it may promise. If it returned
    // zero for F2, recovery would offer compression the generator refuses.
    expect(
      cycleFloorDays("F2", "AAC_PANELS", {
        numberOfFloors: 2,
        numberOfBasements: 2,
      })
    ).toBe(BASEMENT_WALL_CYCLE_DAYS_PER_LEVEL * 2);
  });

  // A basement is cast in reinforced concrete whatever the frame above it is.
  it("does not take the superstructure method's cycle", () => {
    const rc = task(
      generate({ numberOfBasements: 1, constructionMethod: "REINFORCED_CONCRETE", crews: 20 }),
      "F2"
    )!.durationDays;
    const timber = task(
      generate({ numberOfBasements: 1, constructionMethod: "TIMBER_FRAME", crews: 20 }),
      "F2"
    )!.durationDays;
    expect(timber).toBe(rc);
  });

  it("leaves the industrial template's holding-down bolts fixed", () => {
    const s = new ScheduleEngine(
      reference({
        buildingType: "INDUSTRIAL_WAREHOUSE" as BuildingType,
        constructionMethod: "STEEL_FRAME" as ConstructionMethod,
        numberOfBasements: 1,
      })
    ).generate();
    const f2 = s.tasks.find((t) => t.code === "F2")!;
    expect(f2.name).toBe("Holding-Down Bolts & Grouting");
    expect(f2.durationDays).toBe(10);
    expect(f2.productivityCode).toBeUndefined();
  });
});

// ─────────────────────────────────────────────────────────────────────
// 5. Permit weeks were counted as working days
// ─────────────────────────────────────────────────────────────────────

describe("statutory approval periods run on calendar time", () => {
  // The defect: permitWeeks * 7 was used directly as a working-day duration,
  // so a six-week consent became 42 working days — eight and a half calendar
  // weeks on a five-day week.
  it.each([
    [5, 30],
    [6, 36],
    [7, 42],
  ])(
    "turns 6 calendar weeks into the right working days on a %i-day week",
    (workingDaysPerWeek, expected) => {
      const s = generate({ permitWeeks: 6, workingDaysPerWeek });
      expect(task(s, "P1")!.durationDays).toBe(expected);
    }
  );

  it("spans roughly six calendar weeks, whatever the working week", () => {
    for (const workingDaysPerWeek of [5, 6, 7]) {
      const p1 = task(generate({ permitWeeks: 6, workingDaysPerWeek }), "P1")!;
      const calendarDays =
        Math.round(
          (p1.plannedEndDate.getTime() - p1.plannedStartDate.getTime()) /
            86_400_000
        ) + 1;
      expect(calendarDays / 7, `${workingDaysPerWeek}-day week`).toBeGreaterThan(5.5);
      expect(calendarDays / 7, `${workingDaysPerWeek}-day week`).toBeLessThan(6.6);
    }
  });

  it("scales with the number of weeks requested", () => {
    const six = task(generate({ permitWeeks: 6 }), "P1")!.durationDays;
    const twelve = task(generate({ permitWeeks: 12 }), "P1")!.durationDays;
    expect(twelve).toBe(six * 2);
  });

  it("explains the conversion rather than calling it a lead time", () => {
    const basis = task(generate({ permitWeeks: 6 }), "P1")!.durationBasis ?? "";
    expect(basis).toMatch(/calendar/i);
    expect(basis).toMatch(/6/);
  });

  it("uses the same conversion when no permit period is given", () => {
    // An unset permitWeeks previously meant 42 working days; it should mean
    // the default consent period in calendar terms, like any other.
    const unset = task(generate(), "P1")!.durationDays;
    const explicit = task(generate({ permitWeeks: 6 }), "P1")!.durationDays;
    expect(unset).toBe(explicit);
  });

  it("counts a bespoke working week, not just the days-per-week number", () => {
    // Mon-Thu only: four working days per calendar week.
    const s = generate({
      permitWeeks: 6,
      workingWeek: [false, true, true, true, true, false, false],
    });
    expect(task(s, "P1")!.durationDays).toBe(24);
  });
});
