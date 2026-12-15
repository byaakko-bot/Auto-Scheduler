/**
 * The request body the API will accept.
 *
 * Three defects in a row lived here, each found only by a live call because
 * the provider is stubbed in every other test: a schema name the API rejects
 * as an unrecognised field, a nullable enum written as a multi-typed enum, and
 * finally a schema too large to compile into a grammar at all. The body is
 * built by exported functions so its shape can be asserted without a key.
 */

import { describe, expect, it } from "vitest";
import { outputConfigFor, schemaInstruction, DEFAULT_EFFORT } from "@/lib/ai/provider";

describe("the output_config sent with an extraction", () => {
  it("carries effort and nothing else", () => {
    expect(Object.keys(outputConfigFor())).toEqual(["effort"]);
    expect(outputConfigFor().effort).toBe(DEFAULT_EFFORT);
  });

  it("sends no format, which is what could not be compiled", () => {
    expect(outputConfigFor()).not.toHaveProperty("format");
  });

  it("sends no name, which the API rejects outright", () => {
    expect(outputConfigFor()).not.toHaveProperty("name");
  });
});

describe("asking for the shape in the prompt instead", () => {
  const schema = { type: "object", properties: { a: { type: "string" } } };

  it("includes the schema itself, so the model has the field names", () => {
    expect(schemaInstruction(schema)).toContain(JSON.stringify(schema));
  });

  it("asks for one object and no fence", () => {
    const text = schemaInstruction(schema).toLowerCase();
    expect(text).toContain("one json object");
    expect(text).toContain("no code fence");
  });

  it("insists every required property is honoured", () => {
    expect(schemaInstruction(schema).toLowerCase()).toContain("required");
  });
});
