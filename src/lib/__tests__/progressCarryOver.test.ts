import { describe, expect, it } from "vitest";
import {
  actualsByCode,
  hasRecordedProgress,
  type StoredActuals,
} from "../progressCarryOver";

function stored(over: Partial<StoredActuals> & { code: string }): StoredActuals {
  return {
    progressPct: 0,
    status: "NOT_STARTED",
    actualStartDate: null,
    actualEndDate: null,
    remainingDurationDays: null,
    actualQuantity: null,
    ...over,
  };
}

const JAN = new Date("2027-01-11T00:00:00.000Z");
const FEB = new Date("2027-02-08T00:00:00.000Z");

describe("carrying recorded progress across a regeneration", () => {
  // generate-schedule deletes every Task and recreates it. Anything the site
  // reported lives on those rows, so without this it is destroyed the next
  // time anyone presses Generate.

  it("keeps what was reported against an activity that still exists", () => {
    const carried = actualsByCode([
      stored({
        code: "C3",
        progressPct: 40,
        status: "IN_PROGRESS",
        actualStartDate: JAN,
        remainingDurationDays: 6,
        actualQuantity: 120,
      }),
    ]);

    expect(carried.get("C3")).toEqual({
      progressPct: 40,
      status: "IN_PROGRESS",
      actualStartDate: JAN,
      actualEndDate: null,
      remainingDurationDays: 6,
      actualQuantity: 120,
    });
  });

  it("keeps a completed activity complete", () => {
    const carried = actualsByCode([
      stored({
        code: "A1",
        progressPct: 100,
        status: "COMPLETED",
        actualStartDate: JAN,
        actualEndDate: FEB,
      }),
    ]);

    expect(carried.get("A1")?.status).toBe("COMPLETED");
    expect(carried.get("A1")?.actualEndDate).toEqual(FEB);
  });

  it("carries nothing for an activity nobody has reported on", () => {
    // Otherwise every untouched row would be rewritten with its own defaults,
    // which is noise in the audit trail and hides what was really reported.
    const carried = actualsByCode([stored({ code: "Z9" })]);
    expect(carried.has("Z9")).toBe(false);
  });

  it("treats a bare actual start as progress worth keeping", () => {
    const carried = actualsByCode([
      stored({ code: "B2", actualStartDate: JAN }),
    ]);
    expect(carried.get("B2")?.actualStartDate).toEqual(JAN);
  });

  it("treats a status change alone as progress worth keeping", () => {
    const carried = actualsByCode([stored({ code: "B3", status: "ON_HOLD" })]);
    expect(carried.get("B3")?.status).toBe("ON_HOLD");
  });

  describe("hasRecordedProgress", () => {
    it("is false for an untouched activity", () => {
      expect(hasRecordedProgress(stored({ code: "x" }))).toBe(false);
    });

    it("is true once any one field has been set", () => {
      expect(hasRecordedProgress(stored({ code: "x", progressPct: 5 }))).toBe(true);
      expect(hasRecordedProgress(stored({ code: "x", actualEndDate: FEB }))).toBe(true);
      expect(hasRecordedProgress(stored({ code: "x", remainingDurationDays: 0 }))).toBe(true);
      expect(hasRecordedProgress(stored({ code: "x", actualQuantity: 0 }))).toBe(true);
    });
  });
});
