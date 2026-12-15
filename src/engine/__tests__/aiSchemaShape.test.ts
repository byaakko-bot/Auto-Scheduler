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

  it("still lets an enum field be null, via anyOf", () => {
    const schema = extractionJsonSchema() as Node;
    const fields = (
      ((schema.properties as Node).fields as Node).properties as Node
    );
    for (const name of ["buildingType", "constructionMethod"]) {
      const value = ((fields[name] as Node).properties as Node).value as Node;
      const branches = value.anyOf as Node[] | undefined;
      expect(branches, `${name} should offer a null branch`).toBeDefined();
      expect(branches!.some((b) => b.type === "null")).toBe(true);
      const enumBranch = branches!.find((b) => Array.isArray(b.enum));
      expect(enumBranch?.type).toBe("string");
      expect((enumBranch!.enum as string[]).length).toBeGreaterThan(1);
      expect((enumBranch!.enum as unknown[]).includes(null)).toBe(false);
    }
  });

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
