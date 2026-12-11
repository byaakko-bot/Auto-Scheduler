// Phase 1 regression tests.
//
// Each block reproduces a defect found in the 17 Aug engine against the
// reference project from the brief: 12 two-storey houses, 1,560 m², 12 units,
// AAC panels, no basement, one crew per trade, five-day week.

import { describe, expect, it } from "vitest";
import { ScheduleEngine } from "../index";
import { DEFAULT_PRODUCTIVITY, cycleFloorDays } from "../constants";
import { BASEMENT_WALL_CYCLE_DAYS_PER_LEVEL } from "../assumptions";
import {
  DEFAULT_RATES,
  overridesFrom,
  unknownRateCodes,
} from "../productivity";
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
        numberOfFloors: 2,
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
    const s = generate({ numberOfBasements: 1, numberOfFloors: 2 });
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
    const s = generate({ numberOfBasements: 1, numberOfFloors: 2 });
    expect(task(s, "F3")!.productivityCode).toBe("WATERPROOFING");
  });

  it("does not describe a slab membrane as basement waterproofing", () => {
    expect(task(generate(), "F3")!.name).not.toMatch(/basement/i);
    expect(task(generate({ numberOfBasements: 1, numberOfFloors: 2 }), "F3")!.name).toMatch(
      /basement/i
    );
  });

  // F2 in the industrial template is "Holding-Down Bolts & Grouting" — a
  // steel-frame activity that has nothing to do with basements.
  it("leaves the industrial template's F2 alone", () => {
    for (const basements of [0, 1]) {
      const template = selectTemplate("INDUSTRIAL_WAREHOUSE", "STEEL_FRAME", {
        numberOfBasements: basements,
        numberOfFloors: 2,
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
    const s = generate({ numberOfBasements: 1, numberOfFloors: 2 });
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
    const one = task(generate({ numberOfBasements: 1, numberOfFloors: 2 }), "F2")!.durationDays;
    const two = task(generate({ numberOfBasements: 2, numberOfFloors: 2 }), "F2")!.durationDays;
    expect(two).toBeGreaterThan(one);
    expect(two / one).toBeGreaterThan(1.8);
    expect(two / one).toBeLessThan(2.2);
  });

  it("is driven by wall area, not by a fixed figure", () => {
    const f2 = task(generate({ numberOfBasements: 1, numberOfFloors: 2 }), "F2")!;
    expect(f2.productivityCode).toBe("CONCRETE_WALL");
    expect(f2.quantityUnit).toBe("m2");
    expect(f2.quantity).toBeGreaterThan(0);
  });

  it("measures twice the wall area for twice the levels", () => {
    const one = task(generate({ numberOfBasements: 1, numberOfFloors: 2 }), "F2")!.quantity!;
    const two = task(generate({ numberOfBasements: 2, numberOfFloors: 2 }), "F2")!.quantity!;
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
    // One building: the walling rate governs, so it quotes area over output.
    const byRate =
      task(generate({ numberOfBasements: 1, numberOfBuildings: 1, crews: 1 }), "F2")!
        .durationBasis ?? "";
    expect(byRate).not.toMatch(/lead-time/i);
    expect(byRate).toMatch(/m2/i);

    // Twelve buildings on one crew: the lift cycle governs, so it says so and
    // gives the rate-driven figure it overrode.
    const byCycle =
      task(generate({ numberOfBasements: 1, numberOfBuildings: 12, crews: 1 }), "F2")!
        .durationBasis ?? "";
    expect(byCycle).not.toMatch(/lead-time/i);
    expect(byCycle).toMatch(/lift cycle/i);
    expect(byCycle).toMatch(/12 building/i);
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
      cycleFloorDays(
        "F2",
        "AAC_PANELS",
        {
          numberOfFloors: 2,
          numberOfBasements: 2,
          numberOfBuildings: 1,
          crews: 1,
        },
        "AAC_PANELS"
      )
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
// 2. Productivity the planner states has to reach the arithmetic
// ─────────────────────────────────────────────────────────────────────

describe("rate overrides reach the schedule", () => {
  const rates = (map: Record<string, number>) => ({
    productivityOverrides: overridesFrom(map),
  });

  // The guard that matters most. The previous generic form fields were
  // dimensionally mismatched with the library — wiring them through as they
  // stood added 107 days to an untouched form — so a form that states the
  // library's own defaults must produce the library's own schedule.
  it("changes nothing when the stated rates are the library's", () => {
    const stated: Record<string, number> = {};
    for (const r of DEFAULT_RATES) stated[r.code] = r.outputPerDay;

    const plain = generate();
    const restated = generate(rates(stated));

    expect(restated.projectDurationWorkingDays).toBe(
      plain.projectDurationWorkingDays
    );
    expect(restated.tasks.map((t) => `${t.code}:${t.durationDays}`)).toEqual(
      plain.tasks.map((t) => `${t.code}:${t.durationDays}`)
    );
  });

  it("halves the output and the work takes twice as long", () => {
    const rc = { constructionMethod: "REINFORCED_CONCRETE" as ConstructionMethod };
    const base = task(generate(rc), "PL1")!;
    const slower = task(generate({ ...rc, ...rates({ PLASTER: 30 }) }), "PL1")!;
    expect(base.productivityCode).toBe("PLASTER");
    expect(slower.durationDays / base.durationDays).toBeGreaterThan(1.9);
    expect(slower.durationDays / base.durationDays).toBeLessThan(2.1);
  });

  it("moves the project end date, not just one bar", () => {
    const plain = generate();
    const slower = generate(rates({ PLASTER: 30, PAINTING: 75, JOINERY: 20 }));
    expect(slower.projectDurationWorkingDays).toBeGreaterThan(
      plain.projectDurationWorkingDays
    );
  });

  it("explains itself with the stated rate, not the library's", () => {
    const basis =
      task(
        generate({
          constructionMethod: "REINFORCED_CONCRETE" as ConstructionMethod,
          ...rates({ PLASTER: 30 }),
        }),
        "PL1"
      )!.durationBasis ?? "";
    expect(basis).toContain("30 m2/day");
    expect(basis).not.toContain("60 m2/day");
  });

  it("leaves a rate alone when it is not overridden", () => {
    // Partitions are a different rate code and must not move with plastering.
    const rc = { constructionMethod: "REINFORCED_CONCRETE" as ConstructionMethod };
    const plain = task(generate(rc), "PA1")!;
    const other = task(generate({ ...rc, ...rates({ PLASTER: 30 }) }), "PA1")!;
    expect(plain.productivityCode).toBe("PARTITIONS");
    expect(other.durationDays).toBe(plain.durationDays);
  });

  // A project may restate how fast a gang works. It may not restate what the
  // rate measures, or the arithmetic stops meaning anything.
  it("keeps the library's unit, basis and reference crew", () => {
    const [override] = overridesFrom({ PLASTER: 30 });
    const library = DEFAULT_RATES.find((r) => r.code === "PLASTER")!;
    expect(override.outputPerDay).toBe(30);
    expect(override.unit).toBe(library.unit);
    expect(override.basis).toBe(library.basis);
    expect(override.crewSize).toBe(library.crewSize);
  });

  it("drops a code the library does not have rather than inventing a rate", () => {
    expect(overridesFrom({ NOT_A_RATE: 5 })).toEqual([]);
    expect(unknownRateCodes({ PLASTER: 30, NOT_A_RATE: 5 })).toEqual(["NOT_A_RATE"]);
    expect(unknownRateCodes({ PLASTER: 30 })).toEqual([]);
  });

  it("treats no overrides and an empty map alike", () => {
    expect(overridesFrom(undefined)).toEqual([]);
    expect(overridesFrom(null)).toEqual([]);
    expect(overridesFrom({})).toEqual([]);
  });
});

// ─────────────────────────────────────────────────────────────────────
// 4. A crew cannot be in twelve houses at once
// ─────────────────────────────────────────────────────────────────────

describe("cycle-governed work is per building", () => {
  // ST1 carries the curing cycle in the concrete network. AAC, precast and
  // modular move it to their own activities, covered in methodNetworks.
  const rc = { constructionMethod: "REINFORCED_CONCRETE" as ConstructionMethod };

  // The defect: ST1 was floors x cycle, applied once for the whole project,
  // so one crew "built" twelve separate two-storey houses in the fourteen days
  // it takes to build one.
  it("multiplies the structural cycle by the number of buildings", () => {
    const one = task(generate({ ...rc, numberOfBuildings: 1 }), "ST1")!.durationDays;
    const twelve = task(generate({ ...rc, numberOfBuildings: 12 }), "ST1")!.durationDays;
    expect(one).toBe(20); // 2 floors x 10 day reinforced-concrete cycle
    expect(twelve).toBe(240); // and twelve houses in sequence
  });

  it("runs buildings in parallel when there are crews to staff them", () => {
    const byCrews = [1, 2, 3, 4, 6, 12].map(
      (crews) =>
        task(generate({ ...rc, numberOfBuildings: 12, crews }), "ST1")!.durationDays
    );
    expect(byCrews).toEqual([240, 120, 80, 60, 40, 20]);
  });

  it("does not keep gaining from crews it cannot place", () => {
    // Thirteen crews on twelve houses is twelve crews and one standing idle.
    const twelve = task(generate({ ...rc, numberOfBuildings: 12, crews: 12 }), "ST1")!;
    const twenty = task(generate({ ...rc, numberOfBuildings: 12, crews: 20 }), "ST1")!;
    expect(twenty.durationDays).toBe(twelve.durationDays);
  });

  it("applies the same reasoning to basement lifts", () => {
    const one = task(
      generate({ numberOfBuildings: 1, numberOfBasements: 1, crews: 20 }),
      "F2"
    )!.durationDays;
    const twelve = task(
      generate({ numberOfBuildings: 12, numberOfBasements: 1, crews: 1 }),
      "F2"
    )!.durationDays;
    expect(one).toBe(BASEMENT_WALL_CYCLE_DAYS_PER_LEVEL);
    expect(twelve).toBe(BASEMENT_WALL_CYCLE_DAYS_PER_LEVEL * 12);
  });

  it("says how many buildings are in the sequence", () => {
    const basis =
      task(generate({ ...rc, numberOfBuildings: 12 }), "ST1")!.durationBasis ?? "";
    expect(basis).toMatch(/12/);
    expect(basis).toMatch(/building/i);
  });

  // Quantity-driven trades are already right: 1,560 m² of plaster is the same
  // area whether it sits in one block or twelve houses. Guard against
  // "fixing" them by multiplying a total that is already a total.
  it("does not multiply quantity-driven work that is already a project total", () => {
    const one = generate({ numberOfBuildings: 1 });
    const twelve = generate({ numberOfBuildings: 12 });
    expect(task(twelve, "PA1")!.quantity).toBe(task(one, "PA1")!.quantity);
    expect(task(twelve, "F1")!.quantity).toBe(task(one, "F1")!.quantity);
  });

  it("reports the per-building floor to the recovery planner", () => {
    expect(
      cycleFloorDays(
        "ST1",
        "REINFORCED_CONCRETE",
        {
          numberOfFloors: 2,
          numberOfBasements: 0,
          numberOfBuildings: 12,
          crews: 3,
        },
        "RC_RESIDENTIAL"
      )
    ).toBe(80);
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

  // Confirmed by the client: statutory approvals and supplier lead times are
  // quoted in calendar time. A factory does not add a week to its lead time
  // because the site works Saturdays.
  it.each([
    ["P2", 21],
    ["PR1", 28],
    ["PR2", 45],
    ["PR3", 56],
  ])(
    "%s converts its %i-day calendar period through the working week",
    (code, calendarDays) => {
      for (const workingDaysPerWeek of [5, 6, 7]) {
        const s = generate({ workingDaysPerWeek });
        expect(task(s, code)!.durationDays, `${code} @ ${workingDaysPerWeek}`).toBe(
          Math.ceil((calendarDays * workingDaysPerWeek) / 7)
        );
      }
    }
  );

  it.each(["P2", "PR1", "PR2", "PR3"])(
    "%s spans the same calendar time whatever the working week",
    (code) => {
      const spans = [5, 6, 7].map((workingDaysPerWeek) => {
        const t = task(generate({ workingDaysPerWeek }), code)!;
        return (
          Math.round(
            (t.plannedEndDate.getTime() - t.plannedStartDate.getTime()) /
              86_400_000
          ) + 1
        );
      });
      // Within a few days of each other, rather than the 40% spread a
      // working-day reading produced.
      expect(Math.max(...spans) - Math.min(...spans)).toBeLessThanOrEqual(3);
    }
  );

  it.each(["P2", "PR1", "PR2", "PR3"])(
    "%s says it is calendar-driven rather than calling itself a lead time",
    (code) => {
      const basis = task(generate(), code)!.durationBasis ?? "";
      expect(basis).toMatch(/calendar/i);
    }
  );

  it("still gets shorter on a longer working week, not longer", () => {
    // The defect reversed this: more site days meant a longer approval.
    const five = generate({ workingDaysPerWeek: 5 });
    const seven = generate({ workingDaysPerWeek: 7 });
    expect(task(seven, "PR3")!.durationDays).toBeGreaterThan(
      task(five, "PR3")!.durationDays
    );
    // But the same elapsed window.
    const span = (s: ReturnType<typeof generate>, c: string) =>
      Math.round(
        (task(s, c)!.plannedEndDate.getTime() -
          task(s, c)!.plannedStartDate.getTime()) /
          86_400_000
      ) + 1;
    expect(Math.abs(span(five, "PR3") - span(seven, "PR3"))).toBeLessThanOrEqual(3);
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
