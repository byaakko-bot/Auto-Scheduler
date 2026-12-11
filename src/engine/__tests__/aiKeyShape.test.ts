/**
 * A key that is present but not a key.
 *
 * aiConfigured() used to ask only whether ANTHROPIC_API_KEY existed. A
 * deployment that stored the wrong string - a truncated paste, a stray value,
 * a key from another service - therefore advertised the feature in the UI and
 * then failed with a 500 on the first upload, which reads to a user as a
 * broken app rather than an unconfigured one. The honest answer in that case
 * is the same one given when no key is set at all.
 */

import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { aiConfigured, aiProvider, MissingApiKeyError } from "@/lib/ai/provider";

const ORIGINAL = process.env.ANTHROPIC_API_KEY;

/** Shaped like a real key, but not one. Never a live credential in a test. */
const PLAUSIBLE = `sk-ant-api03-${"x".repeat(95)}`;

describe("recognising a usable API key", () => {
  beforeEach(() => {
    delete process.env.ANTHROPIC_API_KEY;
  });

  afterEach(() => {
    if (ORIGINAL === undefined) delete process.env.ANTHROPIC_API_KEY;
    else process.env.ANTHROPIC_API_KEY = ORIGINAL;
  });

  it("reports unconfigured when nothing is set", () => {
    expect(aiConfigured()).toBe(false);
    expect(() => aiProvider()).toThrow(MissingApiKeyError);
  });

  it("accepts a key of the documented shape", () => {
    process.env.ANTHROPIC_API_KEY = PLAUSIBLE;
    expect(aiConfigured()).toBe(true);
    expect(() => aiProvider()).not.toThrow();
  });

  it("accepts an OAuth access token, which the API also honours", () => {
    process.env.ANTHROPIC_API_KEY = `sk-ant-oat01-${"y".repeat(80)}`;
    expect(aiConfigured()).toBe(true);
  });

  // The case that reached production: a value was stored, so the feature
  // offered itself, and every call came back 401 "Invalid bearer token".
  it.each([
    ["an unrelated string", "paste-your-key-here"],
    ["a key from another service", `sk-proj-${"z".repeat(40)}`],
    ["an empty value", ""],
    ["whitespace only", "   \n"],
    ["the prefix alone", "sk-ant-"],
    ["far too short to be a key", "sk-ant-api03-abc"],
  ])("reports unconfigured for %s", (_label, value) => {
    process.env.ANTHROPIC_API_KEY = value;
    expect(aiConfigured()).toBe(false);
    expect(() => aiProvider()).toThrow(MissingApiKeyError);
  });

  it("tolerates a key that picked up surrounding whitespace", () => {
    // A dashboard paste or a shell heredoc can leave a trailing newline. The
    // key is still the key; it should not be rejected over an invisible char.
    process.env.ANTHROPIC_API_KEY = `  ${PLAUSIBLE}\n`;
    expect(aiConfigured()).toBe(true);
    expect(() => aiProvider()).not.toThrow();
  });

  it("says which of the two problems it is", () => {
    process.env.ANTHROPIC_API_KEY = "not-a-key";
    // The operator needs to know the value is wrong, not merely absent -
    // "set it" is unhelpful advice when it is already set.
    expect(() => aiProvider()).toThrow(/does not look like/i);
  });
});
