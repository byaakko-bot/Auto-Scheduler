/**
 * What the AI is allowed to fill in, and what it must say about each value.
 *
 * The engine still calculates the schedule. Extraction only populates the
 * form, which means a wrong value here is a wrong input, not a wrong rule -
 * and a wrong input the user can see and correct before anything is
 * generated. That is the whole point of requiring confirmation.
 */

import { z } from "zod";
import {
  BUILDING_TYPE_VALUES,
  CONSTRUCTION_METHOD_VALUES,
} from "@/lib/validation";

/** A value the model is confident enough in to pre-fill, or not. */
export const CONFIDENCE_VALUES = ["HIGH", "MEDIUM", "LOW"] as const;
export type Confidence = (typeof CONFIDENCE_VALUES)[number];

/**
 * Below this, the field is shown but not pre-filled into the form: the user
 * has to accept it deliberately. ASSUMPTION - to be validated.
 */
export const PREFILL_CONFIDENCE: Confidence[] = ["HIGH", "MEDIUM"];

/** One extracted value, with where it came from. */
const field = <T extends z.ZodTypeAny>(value: T) =>
  z.object({
    value: value.nullable(),
    confidence: z.enum(CONFIDENCE_VALUES),
    /**
     * The words or cell the value was read from, quoted. Empty when the model
     * inferred rather than read it - which is exactly what the user needs to
     * know.
     */
    source: z.string(),
    /** Why, when the value was inferred rather than quoted. */
    reasoning: z.string().optional(),
  });

const num = () => field(z.number());
const int = () => field(z.number().int());

/**
 * Quantities the model read off a bill of quantities, which the engine can
 * use in place of its own parametric take-off.
 */
export const extractedQuantitySchema = z.object({
  /** Free text as written in the document - mapped to engine items later. */
  description: z.string(),
  quantity: z.number(),
  unit: z.string(),
  confidence: z.enum(CONFIDENCE_VALUES),
  source: z.string(),
  /** The engine take-off item this maps to, when the model recognised one. */
  mapsTo: z.string().nullable().optional(),
});

export const extractionSchema = z.object({
  /** One sentence on what the document or description appears to be. */
  documentSummary: z.string(),
  fields: z.object({
    name: field(z.string()),
    clientName: field(z.string()),
    country: field(z.string()),
    city: field(z.string()),
    buildingType: field(z.enum(BUILDING_TYPE_VALUES)),
    constructionMethod: field(z.enum(CONSTRUCTION_METHOD_VALUES)),
    totalAreaSqm: num(),
    numberOfFloors: int(),
    numberOfUnits: int(),
    numberOfBasements: int(),
    numberOfBuildings: int(),
    moduleCount: int(),
    startDate: field(z.string()),
    targetEndDate: field(z.string()),
    workingDaysPerWeek: int(),
    crewSize: int(),
    crewsPerTrade: int(),
    permitWeeks: int(),
  }),
  quantities: z.array(extractedQuantitySchema),
  /** Anything the model could not resolve and a planner should look at. */
  openQuestions: z.array(z.string()),
});

export type Extraction = z.infer<typeof extractionSchema>;
export type ExtractedField = {
  value: unknown;
  confidence: Confidence;
  source: string;
  reasoning?: string;
};
export type ExtractionFieldName = keyof Extraction["fields"];

/**
 * The JSON Schema sent to the API. Written by hand rather than generated so
 * that the descriptions - which are what actually steer the extraction - are
 * visible and editable here, next to the validator.
 */
export function extractionJsonSchema() {
  const confidence = {
    type: "string",
    enum: [...CONFIDENCE_VALUES],
    description:
      "HIGH only when the value is stated in the document. MEDIUM when it follows directly from what is stated. LOW when you are inferring from convention or from the building type.",
  };

  const valued = (
    value: Record<string, unknown>,
    description: string
  ) => ({
    type: "object",
    additionalProperties: false,
    required: ["value", "confidence", "source"],
    properties: {
      value: { ...value, description },
      confidence,
      source: {
        type: "string",
        description:
          "The exact words, cell reference or line you read this from, quoted. An empty string if you inferred it rather than reading it.",
      },
      reasoning: {
        type: "string",
        description:
          "Only when source is empty: one short clause on what you inferred it from.",
      },
    },
  });

  const n = (description: string) =>
    valued({ type: ["number", "null"] }, description);
  const i = (description: string) =>
    valued({ type: ["integer", "null"] }, description);
  // Text spends no union: an empty string says "not stated" without ambiguity,
  // because "" is not a rival reading of a name or a city the way 0 is a rival
  // reading of a basement count.
  const s = (description: string) =>
    valued(
      { type: "string" },
      `${description} An empty string if the document does not say.`
    );
  // A nullable enum is a union, not a multi-typed enum. Written as
  // `{type: ["string","null"], enum: [...values, null]}` the API's schema
  // compiler rejects the whole request before the model reads anything:
  // "Enum value 'RESIDENTIAL_APARTMENT' does not match declared type
  // '['string','null']'". anyOf is in the documented subset; this is not.
  // An enum says "not stated" with the empty string for the same reason, which
  // also keeps the allowed values enforced rather than loosening to free text.
  const e = (values: readonly string[], description: string) =>
    valued(
      { type: "string", enum: [...values, ""] },
      `${description} An empty string if the document does not say - never the closest guess.`
    );

  return {
    type: "object",
    additionalProperties: false,
    required: ["documentSummary", "fields", "quantities", "openQuestions"],
    properties: {
      documentSummary: {
        type: "string",
        description: "One sentence on what this document or description is.",
      },
      fields: {
        type: "object",
        additionalProperties: false,
        required: [
          "name",
          "clientName",
          "country",
          "city",
          "buildingType",
          "constructionMethod",
          "totalAreaSqm",
          "numberOfFloors",
          "numberOfUnits",
          "numberOfBasements",
          "numberOfBuildings",
          "moduleCount",
          "startDate",
          "targetEndDate",
          "workingDaysPerWeek",
          "crewSize",
          "crewsPerTrade",
          "permitWeeks",
        ],
        properties: {
          name: s("The project's name."),
          clientName: s("The client or employer."),
          country: s("The country, in English."),
          city: s(
            "The city or town. The schedule's weather windows depend on this, so do not guess it."
          ),
          buildingType: e(BUILDING_TYPE_VALUES, "What is being built."),
          constructionMethod: e(
            CONSTRUCTION_METHOD_VALUES,
            "The primary structural method. AAC_PANELS means load-bearing autoclaved aerated concrete panels; AAC_BLOCKS means AAC infill to a frame. MODULAR means volumetric units built in a factory."
          ),
          totalAreaSqm: n(
            "Gross floor area in square metres, for the whole scheme including every building."
          ),
          numberOfFloors: i(
            "Storeys above ground, per building. Not the total across buildings."
          ),
          numberOfUnits: i("Dwellings, keys or lettable units in total."),
          numberOfBasements: i(
            "Basement levels. 0 when the document says there are none. Null when it does not say - do not read silence as zero."
          ),
          numberOfBuildings: i(
            "Separate structures. 12 semi-detached houses is 12 buildings."
          ),
          moduleCount: i(
            "Only for MODULAR: how many volumetric units are being set."
          ),
          startDate: s("Site start, as yyyy-mm-dd."),
          targetEndDate: s("Contract completion, as yyyy-mm-dd."),
          workingDaysPerWeek: i("Working days per week, 1 to 7."),
          crewSize: i("Workers in a typical trade gang."),
          crewsPerTrade: i(
            "How many gangs of each trade are available at once."
          ),
          permitWeeks: i(
            "Calendar weeks allowed for permits and approvals."
          ),
        },
      },
      quantities: {
        type: "array",
        description:
          "Measured quantities from a bill of quantities. Leave empty for a plain-language description - do not invent quantities from an area figure.",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["description", "quantity", "unit", "confidence", "source"],
          properties: {
            description: {
              type: "string",
              description: "The item as the document describes it.",
            },
            quantity: { type: "number" },
            unit: {
              type: "string",
              description: "As written: m2, m3, m, nr, kg, t, item.",
            },
            confidence,
            source: {
              type: "string",
              description: "The item code, row or cell you read it from.",
            },
            mapsTo: {
              type: ["string", "null"],
              description:
                "Null unless you are confident which schedule item this measures.",
            },
          },
        },
      },
      openQuestions: {
        type: "array",
        description:
          "What a planner needs to resolve: contradictions, missing figures a schedule needs, and anything you inferred that would change the programme if wrong.",
        items: { type: "string" },
      },
    },
  } as const;
}
