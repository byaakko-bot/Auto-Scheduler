import { describe, it, expect } from "vitest";
import { generateSchedule } from "../index";
import { DEFAULT_PRODUCTIVITY } from "../constants";
import { ASTANA } from "../weather";
import type { ProjectInputs } from "../types";

const stack = (o: Partial<ProjectInputs> = {}): ProjectInputs => ({
  totalAreaSqm: 9645.9,
  numberOfFloors: 5,
  numberOfUnits: 243,
  numberOfBasements: 1,
  crewSize: 20,
  crews: 8,
  productivityRates: DEFAULT_PRODUCTIVITY,
  constructionMethod: "REINFORCED_CONCRETE",
  buildingType: "RESIDENTIAL_APARTMENT",
  startDate: new Date("2026-10-01"),
  workingDaysPerWeek: 7,
  country: "Kazakhstan",
  designComplete: true,
  permitsObtained: true,
  ...o,
});

describe("a building has one roof", () => {
  // ST2 "Roof Slab" is declared phase STRUCTURE, and per-location scheduling
  // replicates every STRUCTURE activity per floor. STACK_WIDE_PHASES covers
  // ROOF but ST2 is not in that phase, so a five-storey block was given five
  // roof slabs - 50 working days of in-situ roof where one roof exists.
  it("does not build a roof slab on every storey", () => {
    const s = generateSchedule(stack());
    const roofSlabs = s.tasks.filter((t) => /^ST2(-L\d+)?$/.test(t.code));
    expect(roofSlabs.map((t) => t.code)).toHaveLength(1);
  });

  it("still tops out after the topmost frame", () => {
    const s = generateSchedule(stack());
    const roof = s.tasks.find((t) => /^ST2(-L\d+)?$/.test(t.code))!;
    const frames = s.tasks.filter((t) => /^ST1(-L\d+)?$/.test(t.code));
    const lastFrame = frames.reduce((a, t) =>
      t.plannedEndDate > a.plannedEndDate ? t : a
    );
    expect(roof.plannedStartDate.getTime()).toBeGreaterThanOrEqual(
      lastFrame.plannedEndDate.getTime()
    );
  });
});

describe("a winter cure allowance is released when the work moves to summer", () => {
  // index.ts charged `Math.max(penalty, previousDays)` - allowances only ever
  // grew, because growing-only is what made the iteration settle. But the
  // allowance is meant to describe the months the activity ACTUALLY spans. An
  // activity seeded in a winter pass and pushed out to July by later passes
  // kept its winter charge, so summer work carried a winter penalty.
  it("charges no cold allowance to an activity that ends up entirely in summer", () => {
    const s = generateSchedule(stack({ climate: ASTANA, workingDaysPerWeek: 5 }));
    const charged = s.tasks.filter((t) => (t.weatherDelayDays ?? 0) > 0);
    expect(charged.length).toBeGreaterThan(0); // the test would pass vacuously otherwise

    const summerCharged = charged.filter((t) => {
      const m0 = t.plannedStartDate.getUTCMonth();
      const m1 = t.plannedEndDate.getUTCMonth();
      const summer = (m: number) => m >= 5 && m <= 7; // June, July, August
      return summer(m0) && summer(m1) && t.plannedStartDate.getUTCFullYear() === t.plannedEndDate.getUTCFullYear();
    });
    expect(
      summerCharged.map((t) => `${t.code} ${t.plannedStartDate.toISOString().slice(0, 10)}..${t.plannedEndDate.toISOString().slice(0, 10)} charged ${t.weatherDelayDays}`)
    ).toEqual([]);
  });
});
