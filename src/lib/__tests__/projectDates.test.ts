import { describe, it, expect } from "vitest";
import { createProjectSchema, updateProjectSchema } from "../validation";

// A target completion date before the start date is not a tight programme, it
// is a contradiction - and the engine answers it with a schedule that misses by
// its whole length. The create wizard gated only on startDate being present, so
// this reached the engine.
const base = {
  name: "Contradiction",
  code: "CTR-001",
  country: "Kazakhstan",
  city: "Astana",
  buildingType: "RESIDENTIAL_APARTMENT",
  constructionMethod: "AAC_BLOCKS",
  totalAreaSqm: 5000,
  numberOfFloors: 5,
  startDate: "2027-06-01",
};

describe("a completion date before the start is refused", () => {
  it("rejects a target that precedes the start", () => {
    const r = createProjectSchema.safeParse({
      ...base,
      targetEndDate: "2027-01-01",
    });
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(JSON.stringify(r.error.issues)).toMatch(/after the start/i);
    }
  });

  it("rejects a target equal to the start", () => {
    expect(
      createProjectSchema.safeParse({ ...base, targetEndDate: "2027-06-01" })
        .success
    ).toBe(false);
  });

  it("accepts a target after the start", () => {
    expect(
      createProjectSchema.safeParse({ ...base, targetEndDate: "2028-06-01" })
        .success
    ).toBe(true);
  });

  it("accepts no target at all - it is optional", () => {
    expect(createProjectSchema.safeParse(base).success).toBe(true);
    expect(
      createProjectSchema.safeParse({ ...base, targetEndDate: null }).success
    ).toBe(true);
  });

  it("checks the pair on update too, when both are supplied", () => {
    expect(
      updateProjectSchema.safeParse({
        startDate: "2027-06-01",
        targetEndDate: "2027-01-01",
      }).success
    ).toBe(false);
  });

  it("leaves a lone date on update alone - the other is unchanged", () => {
    // Only one half of the pair is being edited, so there is nothing here to
    // compare it against; the route reads the stored value.
    expect(
      updateProjectSchema.safeParse({ targetEndDate: "2027-01-01" }).success
    ).toBe(true);
  });
});
