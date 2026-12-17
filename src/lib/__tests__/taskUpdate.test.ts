import { describe, expect, it } from "vitest";
import { taskUpdateData } from "../taskUpdate";

describe("building the patch for a progress update", () => {
  it("leaves out anything that was not sent", () => {
    expect(taskUpdateData({ progressPct: 40 })).toEqual({
      progressPct: 40,
      status: "IN_PROGRESS",
    });
  });

  describe("clearing a value", () => {
    // The validator accepts null for exactly this purpose, but the route
    // tested truthiness, so null fell through the same branch as "not sent"
    // and a date typed in by mistake could never be taken back out.

    it("clears an actual start that was entered by mistake", () => {
      const data = taskUpdateData({ actualStartDate: null });
      expect(data).toHaveProperty("actualStartDate", null);
    });

    it("clears an actual finish", () => {
      expect(taskUpdateData({ actualEndDate: null })).toHaveProperty(
        "actualEndDate",
        null
      );
    });

    it("clears a remaining duration", () => {
      expect(taskUpdateData({ remainingDurationDays: null })).toHaveProperty(
        "remainingDurationDays",
        null
      );
    });

    it("does not touch a field that was simply not sent", () => {
      expect(taskUpdateData({ progressPct: 10 })).not.toHaveProperty(
        "actualStartDate"
      );
    });
  });

  describe("status", () => {
    it("derives completion from a full percentage", () => {
      expect(taskUpdateData({ progressPct: 100 }).status).toBe("COMPLETED");
    });

    it("lets an explicit status win over the derived one", () => {
      // A planner marking a part-finished activity ON_HOLD means it.
      expect(
        taskUpdateData({ progressPct: 40, status: "ON_HOLD" }).status
      ).toBe("ON_HOLD");
    });

    it("converts dates to Date objects", () => {
      const data = taskUpdateData({ actualStartDate: "2027-01-11" });
      expect(data.actualStartDate).toBeInstanceOf(Date);
    });
  });

  it("keeps the reason out of the columns, since there is none for it", () => {
    // Task has no reason column; Prisma would reject the write. It belongs
    // to the audit entry, which the route writes separately.
    const data = taskUpdateData({ progressPct: 10, reason: "Rebar crew absent" });
    expect(data).not.toHaveProperty("reason");
    expect(data.progressPct).toBe(10);
  });

  describe("completion and percentage stay in step", () => {
    it("records a completed activity as 100%", () => {
      // The reverse rule already existed: 100% implies COMPLETED. Without
      // this one a site report saying only "that's finished" stored COMPLETED
      // against 0% complete, which reads as untouched everywhere it is shown.
      expect(taskUpdateData({ status: "COMPLETED" }).progressPct).toBe(100);
    });

    it("does not overwrite a percentage that was actually reported", () => {
      expect(
        taskUpdateData({ status: "COMPLETED", progressPct: 95 }).progressPct
      ).toBe(95);
    });

    it("leaves other statuses to report their own percentage", () => {
      expect(taskUpdateData({ status: "ON_HOLD" })).not.toHaveProperty(
        "progressPct"
      );
    });
  });
});
