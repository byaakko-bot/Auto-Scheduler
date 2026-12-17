import { describe, expect, it } from "vitest";
import {
  activityLines,
  readProgressReport,
  ProgressReadFailedError,
  PROGRESS_SYSTEM,
} from "../../lib/ai/progressReport";
import type { ReportableActivity } from "../../lib/ai/progressSchema";
import type { AiProvider, AiRequest, AiResult } from "../../lib/ai/provider";

function stub(
  json: unknown,
  overrides: Partial<AiResult> = {}
): AiProvider & { lastRequest?: AiRequest } {
  const p: AiProvider & { lastRequest?: AiRequest } = {
    name: "stub",
    model: "stub-model",
    async run(request: AiRequest): Promise<AiResult> {
      p.lastRequest = request;
      return {
        json: typeof json === "string" ? json : JSON.stringify(json),
        model: "stub-model",
        inputTokens: 10,
        outputTokens: 20,
        refused: false,
        ...overrides,
      };
    },
  };
  return p;
}

const ACTIVITIES: ReportableActivity[] = [
  {
    code: "C3",
    name: "Core walls",
    phase: "STRUCTURE",
    plannedStartDate: "2027-01-04",
    plannedEndDate: "2027-02-12",
    durationDays: 30,
    status: "IN_PROGRESS",
    progressPct: 20,
    remainingDurationDays: null,
  },
  {
    code: "C4",
    name: "Slab pour",
    phase: "STRUCTURE",
    plannedStartDate: "2027-02-15",
    plannedEndDate: "2027-03-05",
    durationDays: 15,
    status: "NOT_STARTED",
    progressPct: 0,
    remainingDurationDays: null,
  },
];

const reading = (over: Record<string, unknown> = {}) => ({
  code: "C3",
  activityName: "Core walls",
  status: "",
  progressPct: null,
  remainingDurationDays: null,
  delayDays: null,
  actualStartDate: "",
  actualEndDate: "",
  cause: "",
  confidence: "HIGH",
  source: "the rebar crew did not turn up",
  ...over,
});

const report = (updates: unknown[], over: Record<string, unknown> = {}) => ({
  summary: "Two days lost on the core.",
  updates,
  unmatched: [],
  openQuestions: [],
  ...over,
});

const run = (json: unknown, provider = stub(json)) =>
  readProgressReport(provider, {
    narrative: "Rebar crew did not show Tuesday, lost two days on the core.",
    activities: ACTIVITIES,
    reportDate: "2027-01-20",
  });

describe("reading a site report", () => {
  it("returns the readings that name a real activity", async () => {
    const out = await run(report([reading({ delayDays: 2 })]));
    expect(out.updates).toHaveLength(1);
    expect(out.updates[0].code).toBe("C3");
    expect(out.discarded).toHaveLength(0);
  });

  it("discards a code this project does not have", async () => {
    // The prompt says to use only the codes supplied. This is what happens
    // when the model does it anyway.
    const out = await run(report([reading({ code: "X9" })]));
    expect(out.updates).toHaveLength(0);
    expect(out.discarded[0]).toContain("X9");
  });

  it("gives the model the activity list and the report date", async () => {
    const provider = stub(report([]));
    await run(report([]), provider);
    expect(provider.lastRequest?.prompt).toContain("C3 | Core walls");
    expect(provider.lastRequest?.prompt).toContain("2027-01-20");
    expect(provider.lastRequest?.system).toBe(PROGRESS_SYSTEM);
  });

  describe("refusing to half-read", () => {
    it("fails rather than returning part of a malformed reply", async () => {
      await expect(run("{ not json at all")).rejects.toBeInstanceOf(
        ProgressReadFailedError
      );
    });

    it("fails when the reply does not fit the schema", async () => {
      await expect(
        run(report([reading({ confidence: "PROBABLY" })]))
      ).rejects.toBeInstanceOf(ProgressReadFailedError);
    });

    it("reports a refusal as a refusal", async () => {
      const provider = stub(report([]), { refused: true });
      await expect(run(report([]), provider)).rejects.toThrow(/declined/i);
    });
  });

  describe("nothing to read", () => {
    it("will not call the model with an empty report", async () => {
      await expect(
        readProgressReport(stub(report([])), {
          narrative: "   ",
          activities: ACTIVITIES,
          reportDate: "2027-01-20",
        })
      ).rejects.toThrow(/nothing to read/i);
    });

    it("will not report against a project with no schedule", async () => {
      await expect(
        readProgressReport(stub(report([])), {
          narrative: "Lost two days.",
          activities: [],
          reportDate: "2027-01-20",
        })
      ).rejects.toThrow(/no activities/i);
    });
  });

  it("keeps what the report said about work that is not on the project", async () => {
    const out = await run(
      report([], {
        unmatched: [{ text: "Crane off hire", why: "No crane activity" }],
      })
    );
    expect(out.report.unmatched[0].text).toBe("Crane off hire");
  });
});

describe("the activity list the model is shown", () => {
  it("carries the code, name and planned dates of each activity", () => {
    const lines = activityLines(ACTIVITIES).split("\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain("C3");
    expect(lines[0]).toContain("Core walls");
    expect(lines[0]).toContain("2027-01-04");
  });
});
