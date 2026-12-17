import { describe, expect, it } from "vitest";
import { approvalPatch } from "../baselineApproval";

const NOW = new Date("2027-03-01T09:30:00.000Z");

describe("approving a baseline", () => {
  // Why-late compares against the most recently APPROVED baseline. Nothing
  // could ever approve one, so every baseline stayed DRAFT and the whole
  // root-cause engine answered "no approved baseline" forever.

  it("stamps the approval", () => {
    expect(approvalPatch(true, "A. Planner", NOW)).toEqual({
      status: "APPROVED",
      approvedAt: NOW,
      approvedBy: "A. Planner",
    });
  });

  it("approves without a name, since there is no signed-in user to take one from", () => {
    expect(approvalPatch(true, null, NOW)).toEqual({
      status: "APPROVED",
      approvedAt: NOW,
      approvedBy: null,
    });
  });

  it("treats a blank name as no name", () => {
    expect(approvalPatch(true, "   ", NOW).approvedBy).toBeNull();
  });

  it("trims a name that was given", () => {
    expect(approvalPatch(true, "  Sandro  ", NOW).approvedBy).toBe("Sandro");
  });

  it("withdraws an approval cleanly", () => {
    // Leaving the stamp behind on a withdrawn baseline would show it as
    // approved by someone who has since taken that back.
    expect(approvalPatch(false, "A. Planner", NOW)).toEqual({
      status: "DRAFT",
      approvedAt: null,
      approvedBy: null,
    });
  });
});
