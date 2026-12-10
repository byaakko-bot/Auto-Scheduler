// Phase 1 regression tests.
//
// Each block reproduces a defect found in the 17 Aug engine against the
// reference project from the brief: 12 two-storey houses, 1,560 m², 12 units,
// AAC panels, no basement, one crew per trade, five-day week.

import { describe, expect, it } from "vitest";
import { ScheduleEngine } from "../index";
import { DEFAULT_PRODUCTIVITY } from "../constants";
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

  it("hangs the membrane off the foundations, not off a missing task", () => {
    const s = generate();
    expect(predsOf(s, "F3")).toContain("F1");
    expect(predsOf(s, "F3")).not.toContain("F2");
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
