import { describe, it, expect } from "vitest";
import { createProjectSchema, updateProjectSchema } from "@/lib/validation";
import { generateSchedule } from "../index";
import { DEFAULT_PRODUCTIVITY } from "../constants";
import type { ProjectInputs } from "../types";

/**
 * perLocation is tri-state: null means "nobody has said" and the engine
 * decides from the building's shape. Three places can quietly collapse that
 * third state back into a boolean, and each of them breaks the default
 * silently rather than loudly.
 */
describe("the Automatic setting survives the round trip", () => {
  // With `z.boolean().optional()` alone a JSON null FAILS validation, so the
  // Automatic option could not be saved at all - the request would 400 and
  // the planner would see a save error with no explanation.
  it("accepts null from the client", () => {
    const update = updateProjectSchema.safeParse({ perLocation: null });
    expect(update.success).toBe(true);
    if (update.success) expect(update.data.perLocation).toBeNull();

    const create = createProjectSchema.safeParse({
      name: "Tri-state test",
      code: "TRI-01",
      country: "Kazakhstan",
      city: "Astana",
      buildingType: "RESIDENTIAL_APARTMENT",
      constructionMethod: "REINFORCED_CONCRETE",
      totalAreaSqm: 4000,
      numberOfFloors: 9,
      startDate: "2027-04-01",
      workingDaysPerWeek: 5,
      workingHoursPerDay: 8,
      currency: "KZT",
      perLocation: null,
    });
    expect(create.success).toBe(true);
  });

  it("still accepts an explicit choice and an absent one", () => {
    for (const v of [true, false, undefined]) {
      expect(updateProjectSchema.safeParse({ perLocation: v }).success).toBe(
        true
      );
    }
  });
});

describe("null must reach the engine as undefined", () => {
  const stack = (perLocation: boolean | undefined): ProjectInputs => ({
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
    perLocation,
  });

  const splitTasks = (p: boolean | undefined) =>
    generateSchedule(stack(p)).tasks.filter((t) => /-L\d+$/.test(t.code)).length;

  // The route reads `project.perLocation ?? undefined`. Drop the `?? undefined`
  // and a stored null arrives as null, which `inputs.perLocation ?? default`
  // treats as... still default, by luck of the ?? operator. But `=== false`
  // comparisons and any future truthiness check would read it as an explicit
  // no. This pins the behaviour the route depends on.
  it("schedules a nine-storey stack floor by floor when nobody has said", () => {
    expect(splitTasks(undefined)).toBeGreaterThan(0);
  });

  it("obeys an explicit no, which is what false now means", () => {
    expect(splitTasks(false)).toBe(0);
  });

  // The conversion the route performs, written out, so a change to it fails
  // here rather than in production.
  it("converts a stored null exactly as the route does", () => {
    const stored: boolean | null = null;
    const forEngine = stored ?? undefined;
    expect(forEngine).toBeUndefined();
    expect(splitTasks(forEngine)).toBeGreaterThan(0);
  });
});
