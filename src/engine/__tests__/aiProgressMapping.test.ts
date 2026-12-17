import { describe, expect, it } from "vitest";
import {
  keepKnownActivities,
  patchForUpdate,
} from "@/lib/ai/progressMapping";
import type {
  ReportableActivity,
  ReportedUpdate,
} from "@/lib/ai/progressSchema";

function update(over: Partial<ReportedUpdate> & { code: string }): ReportedUpdate {
  return {
    activityName: "Something",
    status: "",
    progressPct: null,
    remainingDurationDays: null,
    delayDays: null,
    actualStartDate: "",
    actualEndDate: "",
    cause: "",
    confidence: "HIGH",
    source: "the report said so",
    ...over,
  };
}

function activity(
  over: Partial<ReportableActivity> & { code: string }
): ReportableActivity {
  return {
    name: "Structure",
    phase: "STRUCTURE",
    plannedStartDate: "2027-01-04",
    plannedEndDate: "2027-02-12",
    durationDays: 30,
    status: "NOT_STARTED",
    progressPct: 0,
    remainingDurationDays: null,
    ...over,
  };
}

describe("only activities this project actually has", () => {
  // Too important to leave to the prompt: a code the model invented would
  // otherwise be PATCHed at a task id that does not exist, or worse, one that
  // does but belongs to something else.

  it("keeps an update whose code is on the project", () => {
    const { kept, discarded } = keepKnownActivities(
      [update({ code: "C3" })],
      new Set(["C3", "C4"])
    );
    expect(kept).toHaveLength(1);
    expect(discarded).toHaveLength(0);
  });

  it("discards a code the project does not have, and says so", () => {
    const { kept, discarded } = keepKnownActivities(
      [update({ code: "MADE-UP", activityName: "Tower crane strike" })],
      new Set(["C3"])
    );
    expect(kept).toHaveLength(0);
    expect(discarded[0]).toContain("MADE-UP");
  });

  it("discards a duplicate so one activity is not patched twice", () => {
    const { kept, discarded } = keepKnownActivities(
      [
        update({ code: "C3", progressPct: 40 }),
        update({ code: "C3", progressPct: 60 }),
      ],
      new Set(["C3"])
    );
    expect(kept).toHaveLength(1);
    expect(kept[0].progressPct).toBe(40); // the first reading wins
    expect(discarded).toHaveLength(1);
  });
});

describe("turning an observation into a patch", () => {
  it("passes a reported percentage straight through", () => {
    const p = patchForUpdate(
      update({ code: "C3", progressPct: 40 }),
      activity({ code: "C3" })
    );
    expect(p?.body.progressPct).toBe(40);
  });

  it("refuses a percentage outside 0-100 rather than clamping it", () => {
    // Clamping would turn a misreading into a plausible-looking number.
    expect(
      patchForUpdate(
        update({ code: "C3", progressPct: 140 }),
        activity({ code: "C3" })
      )
    ).toBeNull();
  });

  describe("days lost", () => {
    // "We lost two days" is an observation. Turning it into a remaining
    // duration is arithmetic, so code does it, not the model.

    it("adds lost days to the planned duration when nothing has been reported yet", () => {
      const p = patchForUpdate(
        update({ code: "C3", delayDays: 2 }),
        activity({ code: "C3", durationDays: 30 })
      );
      expect(p?.body.remainingDurationDays).toBe(32);
    });

    it("adds lost days to what was already left, not to the original duration", () => {
      const p = patchForUpdate(
        update({ code: "C3", delayDays: 2 }),
        activity({ code: "C3", durationDays: 30, remainingDurationDays: 10 })
      );
      expect(p?.body.remainingDurationDays).toBe(12);
    });

    it("lets an explicitly reported remaining duration win over lost days", () => {
      const p = patchForUpdate(
        update({ code: "C3", delayDays: 2, remainingDurationDays: 7 }),
        activity({ code: "C3", durationDays: 30, remainingDurationDays: 10 })
      );
      expect(p?.body.remainingDurationDays).toBe(7);
    });
  });

  describe("dates", () => {
    it("sends a reported actual start", () => {
      const p = patchForUpdate(
        update({ code: "C3", actualStartDate: "2027-01-11" }),
        activity({ code: "C3" })
      );
      expect(p?.body.actualStartDate).toBe("2027-01-11");
    });

    it("does not send an empty date, which would clear a stored one", () => {
      const p = patchForUpdate(
        update({ code: "C3", progressPct: 10, actualStartDate: "" }),
        activity({ code: "C3" })
      );
      expect(p?.body).not.toHaveProperty("actualStartDate");
    });

    it("rejects a date that is not a real calendar date", () => {
      expect(
        patchForUpdate(
          update({ code: "C3", actualStartDate: "2027-02-31" }),
          activity({ code: "C3" })
        )
      ).toBeNull();
    });
  });

  it("carries the cause and the quoted words into the reason, for the audit trail", () => {
    const p = patchForUpdate(
      update({
        code: "C3",
        delayDays: 2,
        cause: "SUBCONTRACTOR",
        source: "rebar crew did not turn up Tuesday",
      }),
      activity({ code: "C3" })
    );
    expect(p?.body.reason).toContain("Subcontractor");
    expect(p?.body.reason).toContain("rebar crew did not turn up Tuesday");
  });

  it("is nothing to apply when the report says nothing actionable", () => {
    expect(
      patchForUpdate(update({ code: "C3" }), activity({ code: "C3" }))
    ).toBeNull();
  });

  it("lists what it will change, for the confirmation line", () => {
    const p = patchForUpdate(
      update({ code: "C3", progressPct: 40, status: "IN_PROGRESS" }),
      activity({ code: "C3" })
    );
    expect(p?.changes).toEqual(
      expect.arrayContaining(["40% complete", "In progress"])
    );
  });
});
