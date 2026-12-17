/**
 * What the AI is allowed to say about progress, and what it must show for it.
 *
 * The same division as extraction, and for the same reason: the model reads a
 * site report into observations about activities, and the engine decides what
 * those observations do to the programme. A wrong value here is a wrong
 * input, which the user sees and corrects before anything moves. A model
 * allowed to set dates directly would be a wrong rule, which nobody sees.
 *
 * Nothing in this schema can move a date. There is no field for a planned
 * start or finish, so the worst a bad reading can do is misreport what
 * happened - and every reading is shown with the words it came from, for a
 * person to accept or reject one at a time.
 */

import { z } from "zod";
import { CONFIDENCE_VALUES } from "./schema";

/** Why an activity is behind. Reported, never inferred into a date. */
export const CAUSE_VALUES = [
  "WEATHER",
  "SUBCONTRACTOR",
  "MATERIALS",
  "EQUIPMENT",
  "DESIGN",
  "ACCESS",
  "LABOUR",
  "OTHER",
] as const;
export type DelayCause = (typeof CAUSE_VALUES)[number];

export const CAUSE_LABELS: Record<DelayCause, string> = {
  WEATHER: "Weather",
  SUBCONTRACTOR: "Subcontractor",
  MATERIALS: "Materials",
  EQUIPMENT: "Plant or equipment",
  DESIGN: "Design or information",
  ACCESS: "Access",
  LABOUR: "Labour",
  OTHER: "Other",
};

export const STATUS_VALUES = [
  "NOT_STARTED",
  "IN_PROGRESS",
  "COMPLETED",
  "DELAYED",
  "ON_HOLD",
  "CANCELLED",
] as const;

/**
 * Enums say "not stated" with an empty string rather than null.
 *
 * A nullable enum has to be written as an anyOf, which is outside the
 * documented schema subset - schema.ts records the API error that results.
 * The empty string keeps the allowed values enforced instead of loosening the
 * field to free text.
 */
export const reportedUpdateSchema = z.object({
  /** Must be one of the activity codes supplied. Enforced again server-side. */
  code: z.string(),
  /** The activity as the model matched it, so the user can check the match. */
  activityName: z.string(),
  status: z.enum(["", ...STATUS_VALUES]),
  progressPct: z.number().nullable(),
  remainingDurationDays: z.number().int().nullable(),
  /**
   * Working days lost, when the report says so in those terms. Kept separate
   * from remaining duration: "we lost two days" is an observation, and
   * turning it into a remaining duration is arithmetic that belongs in code.
   */
  delayDays: z.number().int().nullable(),
  actualStartDate: z.string(),
  actualEndDate: z.string(),
  cause: z.enum(["", ...CAUSE_VALUES]),
  confidence: z.enum(CONFIDENCE_VALUES),
  /** The words from the report this was read from, quoted. */
  source: z.string(),
  reasoning: z.string().optional(),
});

export type ReportedUpdate = z.infer<typeof reportedUpdateSchema>;

export const progressReportSchema = z.object({
  /** One sentence on what the report appears to say. */
  summary: z.string(),
  updates: z.array(reportedUpdateSchema),
  /** Things the report said that match no activity on this project. */
  unmatched: z.array(z.object({ text: z.string(), why: z.string() })),
  openQuestions: z.array(z.string()),
});

export type ProgressReport = z.infer<typeof progressReportSchema>;

/** The activity list the model is allowed to report against. */
export interface ReportableActivity {
  code: string;
  name: string;
  phase: string;
  plannedStartDate: string;
  plannedEndDate: string;
  durationDays: number;
  status: string;
  progressPct: number;
  remainingDurationDays: number | null;
}

export function progressReportJsonSchema() {
  const confidence = {
    type: "string",
    enum: [...CONFIDENCE_VALUES],
    description:
      "HIGH when the report states it outright. MEDIUM when it follows directly from what the report says. LOW when you are reading between the lines.",
  };

  return {
    type: "object",
    additionalProperties: false,
    required: ["summary", "updates", "unmatched", "openQuestions"],
    properties: {
      summary: {
        type: "string",
        description: "One sentence on what this report says happened.",
      },
      updates: {
        type: "array",
        description:
          "One entry per activity the report says something about. No entry for an activity it does not mention.",
        items: {
          type: "object",
          additionalProperties: false,
          required: [
            "code",
            "activityName",
            "status",
            "progressPct",
            "remainingDurationDays",
            "delayDays",
            "actualStartDate",
            "actualEndDate",
            "cause",
            "confidence",
            "source",
          ],
          properties: {
            code: {
              type: "string",
              description:
                "The activity code, copied exactly from the list you were given. Never invent one.",
            },
            activityName: {
              type: "string",
              description:
                "The name of that activity as it appears in the list, so the user can check you matched the right one.",
            },
            status: {
              type: "string",
              enum: ["", ...STATUS_VALUES],
              description:
                "An empty string if the report does not say what state the activity is in.",
            },
            progressPct: {
              type: ["number", "null"],
              description:
                "Percent complete, 0 to 100, only if the report gives one. Null otherwise. Never convert days into a percentage.",
            },
            remainingDurationDays: {
              type: ["integer", "null"],
              description:
                "Working days still to go, only if the report says so. Null otherwise.",
            },
            delayDays: {
              type: ["integer", "null"],
              description:
                "Working days lost, when the report counts them that way - 'lost two days', 'a week behind'. Null otherwise. Do not also put this in remainingDurationDays.",
            },
            actualStartDate: {
              type: "string",
              description:
                "yyyy-mm-dd, the day work actually started, if the report says. An empty string otherwise.",
            },
            actualEndDate: {
              type: "string",
              description:
                "yyyy-mm-dd, the day work actually finished, if the report says. An empty string otherwise.",
            },
            cause: {
              type: "string",
              enum: ["", ...CAUSE_VALUES],
              description:
                "Why it is behind, if the report says. An empty string if it does not, or if the activity is not behind.",
            },
            confidence,
            source: {
              type: "string",
              description:
                "The words from the report you read this from, quoted exactly.",
            },
            reasoning: {
              type: "string",
              description:
                "Only when you are reading between the lines: one short clause on what you inferred it from.",
            },
          },
        },
      },
      unmatched: {
        type: "array",
        description:
          "Anything the report says about work that is not in the activity list. Say so rather than forcing it onto the nearest activity.",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["text", "why"],
          properties: {
            text: { type: "string", description: "What the report said." },
            why: {
              type: "string",
              description: "Why no activity matches it.",
            },
          },
        },
      },
      openQuestions: {
        type: "array",
        description:
          "What a planner needs to resolve: contradictions in the report, dates that do not line up, anything you were unsure of.",
        items: { type: "string" },
      },
    },
  } as const;
}
