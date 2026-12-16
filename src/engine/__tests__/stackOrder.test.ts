import { describe, it, expect } from "vitest";
import { generateSchedule } from "../index";
import { DEFAULT_PRODUCTIVITY } from "../constants";
import {
  STACK_WIDE_PHASES,
  defaultPerLocation,
  deriveLocations,
} from "../locations";
import { ASTANA } from "../weather";
import type { ProjectInputs } from "../types";

const stack = (over: Partial<ProjectInputs> = {}): ProjectInputs => ({
  totalAreaSqm: 4000,
  numberOfFloors: 9,
  numberOfUnits: 48,
  numberOfBasements: 1,
  crewSize: 4,
  crews: 4,
  productivityRates: DEFAULT_PRODUCTIVITY,
  constructionMethod: "REINFORCED_CONCRETE",
  buildingType: "RESIDENTIAL_APARTMENT",
  startDate: new Date("2027-04-01"),
  workingDaysPerWeek: 5,
  perLocation: true,
  ...over,
});

type Scheduled = ReturnType<typeof generateSchedule>["tasks"][number];

const floorsOf = (tasks: Scheduled[], base: string) =>
  tasks
    .filter((t) => t.code.startsWith(`${base}-`))
    .sort((a, b) => a.code.localeCompare(b.code));

describe("a stack is built from the bottom up", () => {
  // Before this, the ONLY inter-location link was the crew-return edge
  // (locations[index - crews]). With four crews, storeys 1-4 were cast
  // simultaneously and nothing whatsoever required storey 2 to follow storey
  // 1. At nine crews the engine erected nine storeys in a single day. The
  // resulting schedules matched the Kazakh norm closely - which was
  // flattering and meaningless, because they matched by building the tower
  // out of order.
  it("never starts a storey before the one below it finishes", () => {
    const s = generateSchedule(stack());
    // ST1 only. ST2 used to be checked here too, on the assumption that a
    // nine-storey block has nine of them - it is the single roof slab, and
    // replicating it was a bug of its own (see roofAndRatchet.test.ts).
    for (const base of ["ST1"]) {
      const f = floorsOf(s.tasks, base);
      expect(f.length, base).toBe(9);
      for (let i = 1; i < f.length; i++) {
        expect(
          f[i].plannedStartDate.getTime(),
          `${f[i].code} must follow ${f[i - 1].code}`
        ).toBeGreaterThanOrEqual(f[i - 1].plannedEndDate.getTime());
      }
    }
  });

  // The sharpest form of the same bug: crews must not buy physical
  // simultaneity on a stack. Nine gangs cannot each take a storey that does
  // not yet have a storey beneath it.
  it("cannot erect nine storeys at once however many crews are hired", () => {
    const few = generateSchedule(stack({ crews: 1 }));
    const many = generateSchedule(stack({ crews: 9 }));
    const frameSpan = (s: ReturnType<typeof generateSchedule>) => {
      const f = floorsOf(s.tasks, "ST1");
      return (
        Math.max(...f.map((t) => t.plannedEndDate.getTime())) -
        Math.min(...f.map((t) => t.plannedStartDate.getTime()))
      );
    };
    // More crews may shorten each storey's own work, but the nine storeys
    // still have to happen one after another, so the frame cannot collapse
    // to a fraction of its single-crew span.
    expect(frameSpan(many)).toBeGreaterThan(frameSpan(few) * 0.4);
  });
});

describe("a stack has one substructure, not one per storey", () => {
  // Below-ground quantities are figured from the building FOOTPRINT, so every
  // per-floor copy dug the whole building's basement: 36 below-ground tasks
  // and 153 working days where 4 tasks and 17 days are real.
  it("digs once and founds once", () => {
    const s = generateSchedule(stack());
    for (const phase of STACK_WIDE_PHASES) {
      const tasks = s.tasks.filter((t) => t.phase === phase);
      expect(tasks.length, phase).toBeGreaterThan(0);
      for (const t of tasks) {
        expect(t.code, `${phase} must not be split by floor`).not.toMatch(
          /-L\d+$/
        );
      }
    }
  });

  it("costs the same below ground whether or not floors are split", () => {
    const below = (perLocation: boolean) => {
      const s = generateSchedule(stack({ perLocation }));
      const g = s.tasks.filter((t) => t.phase === "FOUNDATIONS");
      return (
        Math.max(...g.map((t) => t.plannedEndDate.getTime())) -
        Math.min(...g.map((t) => t.plannedStartDate.getTime()))
      );
    };
    expect(below(true)).toBe(below(false));
  });
});

describe("separate buildings still run in parallel", () => {
  // The floor-below-first rule must not leak into a BUILDING split: twelve
  // houses genuinely have twelve foundations and three gangs genuinely build
  // three houses at once.
  it("builds crews houses at a time, not one at a time", () => {
    const houses = generateSchedule(
      stack({
        numberOfFloors: 2,
        numberOfBuildings: 6,
        numberOfUnits: 6,
        crews: 3,
      })
    );
    const f = floorsOf(houses.tasks, "ST1");
    expect(f.length).toBe(6);
    // Houses 1-3 start together; house 4 waits for house 1.
    expect(f[1].plannedStartDate.getTime()).toBe(
      f[0].plannedStartDate.getTime()
    );
    expect(f[3].plannedStartDate.getTime()).toBeGreaterThanOrEqual(
      f[0].plannedEndDate.getTime()
    );
  });

  it("keeps a foundation per house", () => {
    const houses = generateSchedule(
      stack({ numberOfFloors: 2, numberOfBuildings: 6, numberOfUnits: 6 })
    );
    const found = houses.tasks.filter((t) => t.phase === "FOUNDATIONS");
    expect(found.some((t) => /-B\d+$/.test(t.code))).toBe(true);
  });
});

describe("floor-by-floor is the default for a stack", () => {
  const plan = (over: Partial<ProjectInputs>) =>
    deriveLocations({ ...stack(), ...over });

  it("is on from three storeys up", () => {
    expect(defaultPerLocation(plan({ numberOfFloors: 3 }))).toBe(true);
    expect(defaultPerLocation(plan({ numberOfFloors: 9 }))).toBe(true);
  });

  // A flow needs three zones - one being worked, one behind it, one finished.
  it("is off for one and two storeys", () => {
    expect(defaultPerLocation(plan({ numberOfFloors: 1 }))).toBe(false);
    expect(defaultPerLocation(plan({ numberOfFloors: 2 }))).toBe(false);
  });

  // Twelve houses are twelve sites a gang drives between, not a flow, and the
  // planner's crew count is what decides how many run at once.
  it("is off for a scheme of separate buildings", () => {
    const p = plan({ numberOfFloors: 9, numberOfBuildings: 6 });
    expect(p.kind).toBe("BUILDING");
    expect(defaultPerLocation(p)).toBe(false);
  });

  it("actually reaches a generated schedule without being asked", () => {
    const { perLocation, ...noChoice } = stack();
    void perLocation;
    const s = generateSchedule(noChoice as ProjectInputs);
    expect(s.tasks.some((t) => /-L\d+$/.test(t.code))).toBe(true);
  });

  // An explicit choice must still win, or a planner cannot get the summary
  // network back.
  it("still obeys an explicit no", () => {
    const s = generateSchedule(stack({ perLocation: false }));
    expect(s.tasks.some((t) => /-L\d+$/.test(t.code))).toBe(false);
  });
});

describe("the weather summary separates gang-days from programme days", () => {
  // lostWorkingDays adds up every activity's allowance, and once floors run
  // in parallel those are not all different days: an Astana 9-storey block
  // reported 272 lost days against a 520-day programme - more than half the
  // job, which is not what happened. The days that moved the handover date
  // are the ones on critical activities.
  it("reports fewer critical days than gang-days on a parallel stack", () => {
    const s = generateSchedule({ ...stack(), climate: ASTANA });
    const w = s.weather!;
    expect(w.lostWorkingDays).toBeGreaterThan(0);
    expect(w.lostOnCriticalPath).toBeGreaterThan(0);
    expect(w.lostOnCriticalPath).toBeLessThan(w.lostWorkingDays);
    // And the programme-level figure has to be physically possible.
    expect(w.lostOnCriticalPath).toBeLessThanOrEqual(
      s.projectDurationWorkingDays
    );
  });
});
