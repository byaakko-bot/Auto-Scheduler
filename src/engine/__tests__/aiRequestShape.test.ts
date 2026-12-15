/**
 * The request body the API will accept.
 *
 * `output_config.format` carried a `name`, and the API answers
 * "output_config.format.name: Extra inputs are not permitted" - a 400 before
 * the model reads anything. The documented format object holds a type and a
 * schema, nothing else.
 *
 * This is the second request-shape defect found only by a live call, after the
 * nullable enum. Both were invisible to the existing tests because the provider
 * is stubbed there, so the body was never built, let alone validated. Hence a
 * builder that can be asserted on without a network call or a key.
 */

import { describe, expect, it } from "vitest";
import { jsonSchemaFormat, DEFAULT_EFFORT, outputConfigFor } from "@/lib/ai/provider";

describe("the output_config sent with an extraction", () => {
  const schema = { type: "object", additionalProperties: false, properties: {} };

  it("names only the two fields the format object accepts", () => {
    expect(Object.keys(jsonSchemaFormat(schema)).sort()).toEqual(["schema", "type"]);
  });

  it("does not carry a name, which the API rejects outright", () => {
    expect(jsonSchemaFormat(schema)).not.toHaveProperty("name");
  });

  it("declares json_schema and passes the schema through untouched", () => {
    const format = jsonSchemaFormat(schema);
    expect(format.type).toBe("json_schema");
    expect(format.schema).toBe(schema);
  });

  it("sets effort alongside the format, not inside it", () => {
    const config = outputConfigFor(schema);
    expect(Object.keys(config).sort()).toEqual(["effort", "format"]);
    expect(config.effort).toBe(DEFAULT_EFFORT);
    expect(config.format).not.toHaveProperty("effort");
  });
});
