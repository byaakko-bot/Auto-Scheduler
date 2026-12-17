import { describe, expect, it } from "vitest";
import { buildCalendar, workingDayDate } from "../calendarEngine";
import { reforecast } from "../forecast";
import type { ScheduleNode } from "../types";

const cal = buildCalendar(5);
const START = new Date("2027-01-04T00:00:00.000Z"); // a Monday

function node(id: string, dur: number): ScheduleNode {
  return {
    taskId: id,
    durationDays: dur,
    predecessors: [],
    es: 0,
    ef: 0,
    ls: 0,
    lf: 0,
    float: 0,
    freeFloat: 0,
    isCritical: false,
    band: "NORMAL",
  };
}

/** Working-day offset -> the stored date for that day. */
const day = (offset: number) => workingDayDate(START, offset, cal);

describe("reforecast: a completed activity's duration is inclusive of both ends", () => {
  // The engine's convention, fixed by cpmSolver (`ef = es + durationDays`) and
  // persistablePatch (`endOffset = ef - 1`): a stored end date is the LAST
  // working day worked, not the day after. So an activity that started and
  // finished on the same day took one day, not zero.

  it("counts a single-day activity as one day, not zero", () => {
    const { cpm } = reforecast({
      nodes: [node("A", 3)],
      projectStart: START,
      calendar: cal,
      dataDate: day(5),
      updates: [
        {
          taskCode: "A",
          actualStartDate: day(2),
          actualFinishDate: day(2),
        },
      ],
    });

    const a = cpm.nodes.find((t) => t.taskId === "A")!;
    expect(a.durationDays).toBe(1);
  });

  it("counts a five-working-day activity as five days", () => {
    const { cpm } = reforecast({
      nodes: [node("A", 5)],
      projectStart: START,
      calendar: cal,
      dataDate: day(20),
      updates: [
        {
          taskCode: "A",
          actualStartDate: day(10),
          actualFinishDate: day(14), // 10,11,12,13,14 == five working days
        },
      ],
    });

    const a = cpm.nodes.find((t) => t.taskId === "A")!;
    expect(a.durationDays).toBe(5);
  });

  it("leaves the finish where it was reported, not a day early", () => {
    const { cpm } = reforecast({
      nodes: [node("A", 5)],
      projectStart: START,
      calendar: cal,
      dataDate: day(20),
      updates: [
        {
          taskCode: "A",
          actualStartDate: day(10),
          actualFinishDate: day(14),
        },
      ],
    });

    const a = cpm.nodes.find((t) => t.taskId === "A")!;
    // ef is exclusive, so the last worked day is ef - 1 == 14.
    expect(a.ef - 1).toBe(14);
  });

  it("leaves a completed milestone at zero duration", () => {
    // A milestone is an instant. The inclusive rule must not inflate it to a
    // day's work just because its start and finish fall on the same date.
    const { cpm } = reforecast({
      nodes: [node("M", 0)],
      projectStart: START,
      calendar: cal,
      dataDate: day(20),
      updates: [
        { taskCode: "M", actualStartDate: day(7), actualFinishDate: day(7) },
      ],
    });

    expect(cpm.nodes.find((t) => t.taskId === "M")!.durationDays).toBe(0);
  });

  it("infers a start from the finish without losing a day", () => {
    // No actual start reported: the start is inferred from the finish and the
    // planned duration. A 4-day activity finishing on day 13 started on day 10.
    const { cpm } = reforecast({
      nodes: [node("A", 4)],
      projectStart: START,
      calendar: cal,
      dataDate: day(20),
      updates: [{ taskCode: "A", actualFinishDate: day(13) }],
    });

    const a = cpm.nodes.find((t) => t.taskId === "A")!;
    expect(a.es).toBe(10);
    expect(a.durationDays).toBe(4);
  });
});
