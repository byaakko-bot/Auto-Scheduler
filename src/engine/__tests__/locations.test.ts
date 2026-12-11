import { describe, expect, it } from "vitest";
import { ScheduleEngine } from "../index";
import { DEFAULT_PRODUCTIVITY } from "../constants";
import {
  MAX_LOCATIONS,
  PROJECT_LEVEL_PHASES,
  deriveLocations,
} from "../locations";
import {
  assignmentsFromSchedule,
  capacitiesFor,
  detectResourceConflicts,
} from "../resources";
import type {
  BuildingType,
  ConstructionMethod,
  GeneratedSchedule,
  ProjectInputs,
} from "../types";

/**
 * Phase 2 — house-by-house scheduling.
 *
 * Phase 1 made twelve houses take twelve cycles by multiplying one activity's
 * duration, which is arithmetically right and operationally useless: it
 * cannot say which house a gang is in, cannot put two trades on two houses at
 * once, and reports a 120-day activity nobody can resource or progress.
 */
const base = (over: Partial<ProjectInputs> = {}): ProjectInputs =>
  ({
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
    startDate: new Date("2027-03-01"),
    workingDaysPerWeek: 5,
    workingHoursPerDay: 8,
    holidays: [],
    ...over,
  }) as ProjectInputs;

const gen = (over: Partial<ProjectInputs> = {}): GeneratedSchedule =>
  new ScheduleEngine(base(over)).generate();

const perLoc = (over: Partial<ProjectInputs> = {}) =>
  gen({ perLocation: true, ...over });

const located = (s: GeneratedSchedule) =>
  s.tasks.filter((t) => t.code.includes("-B") && !t.isMilestone);

describe("per-location scheduling is opt-in", () => {
  it("changes nothing unless it is asked for", () => {
    const plain = gen();
    const same = gen({ perLocation: undefined });
    expect(same.tasks.length).toBe(plain.tasks.length);
    expect(same.projectDurationWorkingDays).toBe(
      plain.projectDurationWorkingDays
    );
  });

  it("does not divide a single building", () => {
    const one = perLoc({ numberOfBuildings: 1 });
    expect(one.locations).toBeUndefined();
    expect(one.tasks.every((t) => !t.code.includes("-B"))).toBe(true);
  });
});

describe("dividing the work", () => {
  it("makes one location per separate building", () => {
    const plan = deriveLocations(base({ numberOfBuildings: 12 }));
    expect(plan.kind).toBe("BUILDING");
    expect(plan.locations).toHaveLength(12);
    expect(plan.locations[0].id).toBe("B01");
  });

  it("makes one location per floor in a stacked building", () => {
    const plan = deriveLocations(
      base({
        numberOfBuildings: 1,
        numberOfFloors: 8,
        buildingType: "RESIDENTIAL_APARTMENT" as BuildingType,
      })
    );
    expect(plan.kind).toBe("FLOOR");
    expect(plan.locations).toHaveLength(8);
  });

  it("never combines buildings and floors", () => {
    // Twelve eight-storey blocks are twelve locations, not ninety-six.
    const plan = deriveLocations(
      base({
        numberOfBuildings: 12,
        numberOfFloors: 8,
        buildingType: "RESIDENTIAL_APARTMENT" as BuildingType,
      })
    );
    expect(plan.locations).toHaveLength(12);
  });

  it("caps an unreadably large network and says so", () => {
    const plan = deriveLocations(base({ numberOfBuildings: 200 }));
    expect(plan.locations).toHaveLength(MAX_LOCATIONS);
    expect(plan.requested).toBe(200);
    expect(plan.rationale).toMatch(/capped/i);
  });
});

describe("what stays at project level", () => {
  it("keeps design, permits, shared site works and handover single", () => {
    const s = perLoc();
    for (const code of ["D1", "P1", "S1", "EX1", "HO2", "M_COMPLETE"]) {
      const copies = s.tasks.filter(
        (t) => t.code === code || t.code.startsWith(`${code}-B`)
      );
      expect(copies, code).toHaveLength(1);
      expect(copies[0].code, code).toBe(code);
    }
  });

  it("repeats the trades that actually visit each house", () => {
    const s = perLoc();
    for (const code of ["F1", "ST1", "PA1", "FN2"]) {
      const copies = s.tasks.filter((t) => t.code.startsWith(`${code}-B`));
      expect(copies, code).toHaveLength(12);
    }
  });

  it("holds completion until every house is finished", () => {
    // "Practical Completion" cannot mean the first house.
    const s = perLoc();
    const complete = s.tasks.find((t) => t.code === "M_COMPLETE")!;
    const last = Math.max(...located(s).map((t) => t.plannedEndDate.getTime()));
    expect(complete.plannedEndDate.getTime()).toBeGreaterThanOrEqual(last);
  });

  it("classifies every phase one way or the other", () => {
    const s = perLoc();
    for (const t of s.tasks) {
      const isSplit = t.code.includes("-B");
      expect(PROJECT_LEVEL_PHASES.has(t.phase), `${t.code} ${t.phase}`).toBe(
        !isSplit
      );
    }
  });
});

describe("a location is sized as one building, not twelve", () => {
  it("gives each house its own share of the work", () => {
    const flat = gen();
    const s = perLoc();
    const house = s.tasks.find((t) => t.code === "PL1-B01")!;
    const whole = flat.tasks.find((t) => t.code === "PL1")!;
    expect(house.quantity).toBeLessThan(whole.quantity!);
    // Twelve houses share the scheme's area between them.
    expect(house.quantity! * 12).toBeCloseTo(whole.quantity!, -1);
  });

  it("does not charge for repetition twice", () => {
    // Phase 1 multiplied the structural cycle by the building count. With the
    // repetition expressed as separate activities, that multiplier has to be
    // off, or twelve houses would each take twelve cycles.
    const s = perLoc();
    const one = s.tasks.find((t) => t.code === "ST3-B01")!;
    const singleHouse = gen({ numberOfBuildings: 1, totalAreaSqm: 1560 / 12 });
    const reference = singleHouse.tasks.find((t) => t.code === "ST3")!;
    expect(one.durationDays).toBe(reference.durationDays);
  });
});

describe("crews move between houses", () => {
  it("sends one gang through the houses in turn", () => {
    const s = perLoc({ crews: 1 });
    const pours = [...Array(12)].map(
      (_, i) => s.tasks.find((t) => t.code === `F1-B${String(i + 1).padStart(2, "0")}`)!
    );
    for (let i = 1; i < pours.length; i++) {
      expect(
        pours[i].plannedStartDate.getTime(),
        `house ${i + 1} starts after house ${i}`
      ).toBeGreaterThanOrEqual(pours[i - 1].plannedEndDate.getTime());
    }
  });

  it("lets different trades work different houses at the same time", () => {
    // The thing Phase 1 could not express at all.
    const s = perLoc({ crews: 1 });
    const probe = located(s).find((t) => t.code.startsWith("FN2-B0"))!;
    const concurrent = located(s).filter(
      (t) =>
        t.code.split("-B")[0] !== probe.code.split("-B")[0] &&
        t.plannedStartDate <= probe.plannedEndDate &&
        probe.plannedStartDate <= t.plannedEndDate
    );
    expect(concurrent.length).toBeGreaterThan(2);
    // And they are genuinely in different houses.
    expect(new Set(concurrent.map((t) => t.code.split("-B")[1])).size)
      .toBeGreaterThan(1);
  });

  it("runs houses in parallel once there are crews to do it", () => {
    const sameTrade = (s: GeneratedSchedule, a: string, b: string) => {
      const x = s.tasks.find((t) => t.code === a)!;
      const y = s.tasks.find((t) => t.code === b)!;
      return x.plannedStartDate <= y.plannedEndDate &&
        y.plannedStartDate <= x.plannedEndDate;
    };
    expect(sameTrade(perLoc({ crews: 1 }), "F1-B01", "F1-B02")).toBe(false);
    expect(sameTrade(perLoc({ crews: 2 }), "F1-B01", "F1-B02")).toBe(true);
  });

  it("makes the fourth house wait for the first gang to come free", () => {
    const s = perLoc({ crews: 3 });
    const first = s.tasks.find((t) => t.code === "F1-B01")!;
    const fourth = s.tasks.find((t) => t.code === "F1-B04")!;
    expect(fourth.plannedStartDate.getTime()).toBeGreaterThanOrEqual(
      first.plannedEndDate.getTime()
    );
  });
});

describe("levelling: a crew is never in two places at once", () => {
  it.each([1, 2, 3, 4, 6, 12])("reports no conflict with %i crew(s)", (crews) => {
    const s = perLoc({ crews });
    expect(s.resourceConflicts).toEqual([]);
  });

  it("never exceeds the crew count for any trade", () => {
    // Checked directly against the dates, not just via the detector, so the
    // two have to agree.
    for (const crews of [1, 2, 3]) {
      const byTrade = new Map<string, typeof s.tasks>();
      const s = perLoc({ crews });
      for (const t of located(s)) {
        const trade = t.code.split("-B")[0];
        byTrade.set(trade, [...(byTrade.get(trade) ?? []), t]);
      }
      for (const [trade, list] of byTrade) {
        for (const probe of list) {
          const overlapping = list.filter(
            (x) =>
              x.earlyStartOffset < probe.earlyFinishOffset &&
              probe.earlyStartOffset < x.earlyFinishOffset
          ).length;
          expect(overlapping, `${trade} with ${crews} crew(s)`).toBeLessThanOrEqual(
            crews
          );
        }
      }
    }
  });

  it("would have caught an unlevelled schedule", () => {
    // Guards the guard: the detector must actually object to a crew in two
    // places, or the test above proves nothing.
    const assignments = [
      { taskCode: "F1-B01", resourceId: "F1", resourceName: "F1", crews: 1, es: 0, ef: 10 },
      { taskCode: "F1-B02", resourceId: "F1", resourceName: "F1", crews: 1, es: 5, ef: 15 },
    ];
    const conflicts = detectResourceConflicts(
      assignments,
      capacitiesFor(assignments, 1)
    );
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].peakDemand).toBe(2);
  });

  it("builds assignments only for work that repeats", () => {
    const s = perLoc();
    const assignments = assignmentsFromSchedule(s.tasks);
    // Project-level activities are single, so they cannot clash with
    // themselves and have no place in the loading profile.
    expect(assignments.every((a) => a.taskCode.includes("-B"))).toBe(true);
    expect(assignments.some((a) => a.resourceId === "F1")).toBe(true);
  });
});

describe("more crews, earlier finish", () => {
  it("shortens the programme monotonically", () => {
    const finishes = [1, 2, 3, 4, 6].map(
      (crews) => perLoc({ crews }).projectDurationWorkingDays
    );
    for (let i = 1; i < finishes.length; i++) {
      expect(finishes[i], `${i}`).toBeLessThan(finishes[i - 1]);
    }
  });

  it("stops paying off once the shared work governs", () => {
    // Design, permits and procurement do not go faster with more gangs, so
    // the curve has to flatten rather than reaching zero.
    const twelve = perLoc({ crews: 12 }).projectDurationWorkingDays;
    const twentyFour = perLoc({ crews: 24 }).projectDurationWorkingDays;
    expect(twentyFour).toBe(twelve);
    expect(twelve).toBeGreaterThan(100);
  });

  it("keeps the schedule sound at every crew count", () => {
    for (const crews of [1, 2, 3]) {
      const s = perLoc({ crews });
      const codes = new Set(s.tasks.map((t) => t.code));
      for (const t of s.tasks) {
        for (const p of t.predecessors ?? []) {
          expect(codes.has(p.code), `${p.code} -> ${t.code}`).toBe(true);
        }
      }
    }
  });
});
