/**
 * Reading the model's reply when the API is not policing its shape.
 *
 * The schema could not be compiled into a grammar - "The compiled grammar is
 * too large" - because eighteen fields, each an object carrying a value, a
 * confidence and a quoted source, come to 21 objects and 100 properties. So
 * the shape is now stated in the prompt and enforced by the Zod validator that
 * already ran on every reply; the API no longer constrains the tokens.
 *
 * That hands back one thing the grammar used to guarantee: the reply arrives
 * as plain text, and plain text about JSON is often fenced. Stripping a fence
 * is the price of the schema being this size, and it must be exercised,
 * because without the grammar nothing else will catch it.
 */

import { describe, expect, it } from "vitest";
import { parseJsonReply } from "@/lib/ai/extract";

describe("reading a reply that no grammar shaped", () => {
  const body = '{"documentSummary":"a bill of quantities","fields":{}}';

  it("reads bare JSON", () => {
    expect(parseJsonReply(body)).toEqual(JSON.parse(body));
  });

  it("reads JSON inside a fenced block", () => {
    expect(parseJsonReply("```json\n" + body + "\n```")).toEqual(JSON.parse(body));
  });

  it("reads a fence with no language tag", () => {
    expect(parseJsonReply("```\n" + body + "\n```")).toEqual(JSON.parse(body));
  });

  it("ignores a sentence written before the JSON", () => {
    expect(parseJsonReply("Here is what I read:\n\n" + body)).toEqual(JSON.parse(body));
  });

  it("keeps braces that belong to the content", () => {
    const nested = '{"documentSummary":"uses {curly} braces","fields":{"a":{"b":1}}}';
    expect(parseJsonReply(nested)).toEqual(JSON.parse(nested));
  });

  it("refuses a reply with no JSON object in it at all", () => {
    expect(() => parseJsonReply("I could not read this document.")).toThrow();
  });

  it("refuses a truncated object rather than guessing at it", () => {
    expect(() => parseJsonReply('{"documentSummary":"cut off"')).toThrow();
  });
});
