import { describe, expect, it } from "vitest";
import { DelayCause } from "@prisma/client";
import { CAUSE_VALUES, CAUSE_LABELS } from "@/lib/ai/progressSchema";

describe("the delay causes the database and the app agree on", () => {
  // The same eight values are declared twice: once as a Prisma enum, once as
  // CAUSE_VALUES for the report reader and the drawer. Adding one to either
  // list alone would mean a cause the reader can return and the column will
  // reject, which fails at write time against real data rather than here.

  it("holds exactly the same set in both places", () => {
    expect(Object.values(DelayCause).sort()).toEqual([...CAUSE_VALUES].sort());
  });

  it("gives every cause something to display", () => {
    for (const cause of Object.values(DelayCause)) {
      expect(CAUSE_LABELS[cause]).toBeTruthy();
    }
  });
});
