import { describe, expect, it } from "vitest";
import { buildCalendar, workingDayDate } from "../calendarEngine";
import { solve } from "../cpmSolver";
import {
  persistablePatch,
  toScheduleNodes,
  type NetworkTaskRow,
} from "../networkFromTasks";

const cal = buildCalendar(5);
const START = new Date("2027-01-04T00:00:00.000Z"); // a Monday
const day = (offset: number) => workingDayDate(START, offset, cal);

function row(over: Partial<NetworkTaskRow> & { code: string }): NetworkTaskRow {
  return {
    durationDays: 10,
    weatherDelayDays: null,
    constraintType: null,
    constraintDate: null,
    durationBasis: null,
    earlyStartOffset: null,
    ...over,
  };
}

const noPreds = new Map<string, never[]>();

describe("rebuilding the network from stored tasks", () => {
  describe("date constraints", () => {
    // loadNetwork used to hardcode `offset: 0` with a comment claiming the
    // caller resolved it against the calendar. No caller ever did, so every
    // stored constraint collapsed onto the project start.

    it("resolves a stored constraint date to its working-day offset", () => {
      const nodes = toScheduleNodes(
        [row({ code: "A", constraintType: "SNET", constraintDate: day(12) })],
        noPreds,
        START,
        cal
      );

      expect(nodes[0].constraint).toEqual({ type: "SNET", offset: 12 });
    });

    it("does not drag a must-start-on activity back to the project start", () => {
      const nodes = toScheduleNodes(
        [row({ code: "A", constraintType: "MSO", constraintDate: day(20) })],
        noPreds,
        START,
        cal
      );
      const solved = solve(nodes);

      expect(solved.nodes[0].es).toBe(20);
    });

    it("does not drive float negative with a deadline that is not near", () => {
      // FNLT is an upper bound, so a far-off one should cost nothing. Resolved
      // to offset 0 it became "finish before the project began", which drove
      // the late finish to zero and reported healthy work as infeasible.
      const nodes = toScheduleNodes(
        [
          row({ code: "A", durationDays: 5, constraintType: "FNLT", constraintDate: day(40) }),
          row({ code: "B", durationDays: 20 }),
        ],
        noPreds,
        START,
        cal
      );
      const solved = solve(nodes);
      const a = solved.nodes.find((n) => n.taskId === "A")!;

      expect(a.lf).toBe(20); // bounded by the project finish, not by the FNLT
      expect(a.float).toBe(15);
      expect(solved.isFeasible).toBe(true);
    });
  });

  describe("weather", () => {
    // The generator adds the weather allowance to the duration it solves with
    // and deliberately does NOT store it in durationDays, so a re-solve that
    // reads durationDays alone loses every winter day the plan allowed for.

    it("re-applies the stored weather allowance to the solved duration", () => {
      const nodes = toScheduleNodes(
        [row({ code: "A", durationDays: 10, weatherDelayDays: 5 })],
        noPreds,
        START,
        cal
      );

      expect(nodes[0].durationDays).toBe(15);
    });

    it("holds a deferred activity at the start the plan gave it", () => {
      // A winter-deferred activity carries its deferral in its stored start,
      // not in a constraint column. Losing it lets the trade restart in
      // January, which is the exact thing the deferral existed to prevent.
      const nodes = toScheduleNodes(
        [
          row({
            code: "A",
            durationBasis: "The activity waits for a month its trade can work in before it starts",
            earlyStartOffset: 60,
          }),
        ],
        noPreds,
        START,
        cal
      );

      expect(nodes[0].constraint).toEqual({ type: "SNET", offset: 60 });
    });

    it("lets a deferral be pushed later, but never earlier", () => {
      // SNET is a floor, not a pin: a delay upstream must still move it out.
      const nodes = toScheduleNodes(
        [
          row({ code: "A", durationDays: 100 }),
          row({
            code: "B",
            durationBasis: "The activity waits for a month its trade can work in before it starts",
            earlyStartOffset: 60,
          }),
        ],
        new Map([["B", [{ taskId: "A", type: "FS" as const, lag: 0 }]]]),
        START,
        cal
      );
      const solved = solve(nodes);

      expect(solved.nodes.find((n) => n.taskId === "B")!.es).toBe(100);
    });

    it("leaves an ordinary activity with no constraint at all", () => {
      const nodes = toScheduleNodes([row({ code: "A" })], noPreds, START, cal);
      expect(nodes[0].constraint).toBeUndefined();
      expect(nodes[0].durationDays).toBe(10);
    });
  });
});

describe("writing a re-solved activity back", () => {
  it("does not let the weather allowance creep into the stored duration", () => {
    // Load -> solve -> store has to be a round trip. The allowance is added
    // for the solve; if it is written back, the next load adds it again and
    // the stored duration grows without limit.
    const stored = row({ code: "A", durationDays: 10, weatherDelayDays: 5 });

    let nodes = toScheduleNodes([stored], noPreds, START, cal);
    expect(nodes[0].durationDays).toBe(15); // solved with the allowance

    solve(nodes);
    let patch = persistablePatch(nodes[0], START, cal, false, 5);
    expect(patch.durationDays).toBe(10); // stored without it

    // And again, to prove it is stable rather than merely smaller once.
    nodes = toScheduleNodes(
      [{ ...stored, durationDays: patch.durationDays }],
      noPreds,
      START,
      cal
    );
    solve(nodes);
    patch = persistablePatch(nodes[0], START, cal, false, 5);
    expect(patch.durationDays).toBe(10);
  });

  it("stores the last working day worked, not the day after", () => {
    const nodes = toScheduleNodes(
      [row({ code: "A", durationDays: 5 })],
      noPreds,
      START,
      cal
    );
    solve(nodes);
    const patch = persistablePatch(nodes[0], START, cal, false);

    expect(patch.plannedStartDate).toEqual(day(0));
    expect(patch.plannedEndDate).toEqual(day(4)); // five days: 0,1,2,3,4
  });
});
