/**
 * The schema the API will actually accept.
 *
 * A nullable enum was written as `{type: ["string","null"], enum: [...values, null]}`.
 * That is legal JSON Schema and it is what the validator on the other end
 * rejects: `Invalid schema: Enum value 'RESIDENTIAL_APARTMENT' does not match
 * declared type '['string','null']'`. Every extraction failed with a 400 before
 * the model read a single line - and no stubbed test could see it, because the
 * stub never sent the schema anywhere.
 *
 * The documented subset supports `anyOf`, so a nullable enum is expressed as a
 * union of a string enum and null.
 */

import { describe, expect, it } from "vitest";
import { extractionJsonSchema } from "@/lib/ai/schema";

type Node = Record<string, unknown>;

/** Every schema node, depth-first, so a rule can be asserted over all of them. */
function walk(node: unknown, out: Node[] = []): Node[] {
  if (!node || typeof node !== "object") return out;
  if (Array.isArray(node)) {
    node.forEach((child) => walk(child, out));
    return out;
  }
  out.push(node as Node);
  Object.values(node as Node).forEach((child) => walk(child, out));
  return out;
}

const nodes = walk(extractionJsonSchema());

describe("the JSON schema the API is asked to compile", () => {
  it("never pairs an enum with a multi-type declaration", () => {
    // The exact shape the API rejected.
    const offenders = nodes.filter(
      (n) => Array.isArray(n.type) && n.enum !== undefined
    );
    expect(offenders).toEqual([]);
  });

  it("keeps null out of enum value lists", () => {
    // An enum beside a single "string" type must hold strings only.
    const offenders = nodes.filter(
      (n) => Array.isArray(n.enum) && (n.enum as unknown[]).includes(null)
    );
    expect(offenders).toEqual([]);
  });

  // An enum's "not stated" was an anyOf with a null branch until the union
  // budget made that too expensive to spend on text; it is now the empty
  // string, asserted under "the schema's union budget" below.

  it("uses only types the documented subset allows", () => {
    const allowed = new Set([
      "object", "array", "string", "integer", "number", "boolean", "null",
    ]);
    for (const n of nodes) {
      const t = n.type;
      if (typeof t === "string") expect(allowed.has(t)).toBe(true);
      else if (Array.isArray(t)) t.forEach((x) => expect(allowed.has(x as string)).toBe(true));
    }
  });

  it("closes every object, which the API requires", () => {
    for (const n of nodes) {
      if (n.type === "object") expect(n.additionalProperties).toBe(false);
    }
  });
});

/**
 * The API compiles the schema before the model runs, and refuses one with too
 * many union-typed parameters:
 *
 *   Schemas contains too many parameters with union types (19 parameters with
 *   type arrays or anyOf). This causes exponential compilation cost. Reduce the
 *   number of nullable or union-typed parameters (limit: 16 parameters).
 *
 * Eighteen nullable fields plus a nullable mapsTo came to nineteen. The budget
 * is spent where null carries meaning the alternative cannot: a number. For a
 * number, absent and zero are different facts and conflating them is the exact
 * error this whole feature was written to avoid - a basement level that was
 * never mentioned must not become zero basements by default. For text there is
 * no such trap, because an empty string is not a different reading of a name.
 */
describe("the schema's union budget", () => {
  const LIMIT = 16;

  function unionNodes(node: unknown, out: Node[] = []): Node[] {
    if (!node || typeof node !== "object") return out;
    if (Array.isArray(node)) {
      node.forEach((c) => unionNodes(c, out));
      return out;
    }
    const n = node as Node;
    if (Array.isArray(n.type) || Array.isArray(n.anyOf)) out.push(n);
    Object.values(n).forEach((c) => unionNodes(c, out));
    return out;
  }

  it("stays inside the limit the API enforces", () => {
    const count = unionNodes(extractionJsonSchema()).length;
    expect(count).toBeLessThanOrEqual(LIMIT);
  });

  it("keeps real nullability on numbers, where absent is not zero", () => {
    const schema = extractionJsonSchema() as Node;
    const fields = ((schema.properties as Node).fields as Node).properties as Node;
    for (const name of ["numberOfBasements", "numberOfUnits", "totalAreaSqm"]) {
      const value = ((fields[name] as Node).properties as Node).value as Node;
      expect(value.type, `${name} must still admit null`).toContain("null");
    }
  });

  it("spends no union on text, which says absent with an empty string", () => {
    const schema = extractionJsonSchema() as Node;
    const fields = ((schema.properties as Node).fields as Node).properties as Node;
    for (const name of ["name", "clientName", "country", "city", "startDate"]) {
      const value = ((fields[name] as Node).properties as Node).value as Node;
      expect(value.type, `${name} should be a plain string`).toBe("string");
      expect(value.anyOf).toBeUndefined();
    }
  });

  it("lets an enum say nothing without becoming a union", () => {
    const schema = extractionJsonSchema() as Node;
    const fields = ((schema.properties as Node).fields as Node).properties as Node;
    for (const name of ["buildingType", "constructionMethod"]) {
      const value = ((fields[name] as Node).properties as Node).value as Node;
      expect(value.type).toBe("string");
      expect(value.anyOf).toBeUndefined();
      expect(value.enum as string[]).toContain("");
    }
  });
});
