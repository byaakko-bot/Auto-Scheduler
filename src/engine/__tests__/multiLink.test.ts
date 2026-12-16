import { describe, it, expect } from "vitest";
import { solve } from "../cpmSolver";
import type { ScheduleNode } from "../types";

/**
 * A pair of activities joined by TWO links - the line-of-balance SS+FF pair.
 *
 * The forward pass always looped over every predecessor, so dates were right.
 * The backward and free-float passes used `find(p => p.taskId === ...)`, which
 * returns whichever link was written FIRST, so float and criticality depended
 * on the order the two links happened to appear in the template. The same pair
 * reported total float 15 and "not critical" one way round, and 0 and
 * "critical" the other.
 */
const pair = (first: "SS" | "FF"): ScheduleNode[] => {
  const links =
    first === "SS"
      ? [
          { taskId: "A", type: "SS" as const, lag: 4 },
          { taskId: "A", type: "FF" as const, lag: 4 },
        ]
      : [
          { taskId: "A", type: "FF" as const, lag: 4 },
          { taskId: "A", type: "SS" as const, lag: 4 },
        ];
  return [
    { taskId: "A", durationDays: 20, predecessors: [] },
    { taskId: "B", durationDays: 5, predecessors: links },
  ] as ScheduleNode[];
};

describe("an activity pair joined by more than one link", () => {
  it("gives the same float whichever link is written first", () => {
    const ss = solve(pair("SS"));
    const ff = solve(pair("FF"));

    const a = (r: ReturnType<typeof solve>) =>
      r.nodes.find((n) => n.taskId === "A")!;

    expect(ss.projectDuration).toBe(ff.projectDuration);
    expect(a(ss).float).toBe(a(ff).float);
    expect(a(ss).freeFloat).toBe(a(ff).freeFloat);
  });

  // The 20-day activity governs the 24-day project through its FF link, so it
  // has no slack. Reporting a fortnight of float on it would invite a planner
  // to spend time that does not exist.
  it("does not invent float on an activity that governs the finish", () => {
    for (const order of ["SS", "FF"] as const) {
      const r = solve(pair(order));
      const a = r.nodes.find((n) => n.taskId === "A")!;
      expect(a.float, order).toBe(0);
      expect(a.freeFloat, order).toBe(0);
    }
  });

  it("honours the binding link of the two, not the first one", () => {
    // SS+4 alone would let B start on day 4 and finish on day 9; FF+4
    // requires B to finish no earlier than day 24. The later governs.
    const r = solve(pair("SS"));
    const b = r.nodes.find((n) => n.taskId === "B")!;
    expect(b.ef).toBe(24);
  });
});
