/**
 * The AI provider. Server-only: this module reads the API key, so importing
 * it from a client component is a bug, and the "server-only" import below
 * turns that bug into a build error rather than a leaked key.
 *
 * Anthropic (Claude) is the default. The brief asked which provider to use;
 * the instruction since then was to decide and proceed, so this is a choice
 * made behind an interface - a second provider means another `AiProvider`
 * here and a different AI_PROVIDER value, not changes to the callers.
 */

import "server-only";
import Anthropic from "@anthropic-ai/sdk";

/** Claude Opus 5.5 - the current Opus, and the model this was tuned against. */
export const DEFAULT_MODEL = "claude-opus-5-5";

/**
 * Extraction is a reading task, not a reasoning marathon, so medium effort.
 * Raise it if measurement shows the model missing values a planner catches.
 * ASSUMPTION - to be validated.
 */
export const DEFAULT_EFFORT = "medium" as const;

export interface AiDocument {
  /** application/pdf, or text/plain for a spreadsheet rendered to text. */
  mediaType: string;
  /** Base64 for a PDF; plain text otherwise. */
  data: string;
  filename: string;
}

export interface AiRequest {
  system: string;
  prompt: string;
  document?: AiDocument;
  /** JSON Schema the response must satisfy. */
  jsonSchema: unknown;
  schemaName: string;
}

export interface AiResult {
  /** The raw JSON text of the response. */
  json: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  /** True when a safety classifier declined the request outright. */
  refused: boolean;
}

export interface AiProvider {
  readonly name: string;
  readonly model: string;
  run(request: AiRequest): Promise<AiResult>;
}


/**
 * Ask for the schema in words, because the API will not compile it.
 *
 * This extraction reads eighteen fields, each carrying a value, a confidence
 * and the words it was read from: 21 objects and 100 properties, which the
 * API refuses to turn into a grammar - "The compiled grammar is too large".
 * Shrinking it enough to fit would mean giving up either the per-field
 * provenance or the distinction between a number that is absent and one that
 * is zero, and those two are the feature.
 *
 * So the shape is stated in the prompt and enforced after the fact by the Zod
 * validator in schema.ts, which already checked every reply - types, enums,
 * nullability - when the grammar was also doing it. What is lost is that the
 * tokens are no longer constrained as they are generated, so a reply can now
 * arrive malformed; that is caught, reported and never repaired into a
 * half-filled form.
 */
export function schemaInstruction(schema: unknown): string {
  return [
    "Reply with one JSON object and nothing else: no prose before or after it, no code fence.",
    "It must match this JSON Schema exactly, including every required property:",
    JSON.stringify(schema),
  ].join("\n");
}

/**
 * Effort only. A `format` here is what the API could not compile, and a
 * `name` beside it is rejected outright as an unrecognised field.
 */
export function outputConfigFor() {
  return { effort: DEFAULT_EFFORT };
}

export class MissingApiKeyError extends Error {
  constructor(reason: "unset" | "malformed" = "unset") {
    super(
      reason === "malformed"
        ? 'The server\'s ANTHROPIC_API_KEY does not look like an Anthropic key (they begin "sk-ant-"). Correct it, or fill the form in by hand.'
        : "No AI key is configured on the server. Set ANTHROPIC_API_KEY in the server environment, or fill the form in by hand."
    );
    this.name = "MissingApiKeyError";
  }
}

export class AiRefusedError extends Error {
  constructor(detail: string) {
    super(detail);
    this.name = "AiRefusedError";
  }
}

class AnthropicProvider implements AiProvider {
  readonly name = "anthropic";
  readonly model: string;
  private client: Anthropic;

  constructor(apiKey: string, model = DEFAULT_MODEL) {
    this.client = new Anthropic({ apiKey });
    this.model = model;
  }

  async run(request: AiRequest): Promise<AiResult> {
    const content: Anthropic.Beta.BetaContentBlockParam[] = [];

    if (request.document) {
      // A PDF goes to the model as a document; a spreadsheet has already been
      // rendered to text, because the model reads a sheet's own grid far more
      // reliably as text than as a picture of a page.
      if (request.document.mediaType === "application/pdf") {
        content.push({
          type: "document",
          source: {
            type: "base64",
            media_type: "application/pdf",
            data: request.document.data,
          },
        });
      } else {
        content.push({
          type: "text",
          text: `--- ${request.document.filename} ---\n${request.document.data}`,
        });
      }
    }
    content.push({ type: "text", text: request.prompt });

    // Streaming because a long BOQ plus a large max_tokens is exactly the
    // shape that hits an HTTP timeout on a single blocking request.
    const stream = this.client.beta.messages.stream({
      model: this.model,
      max_tokens: 32000,
      betas: ["server-side-fallback-2026-07-01"],
      // A refused extraction should fall back rather than simply fail: the
      // user is waiting on a form, not on this model in particular.
      fallbacks: "default",
      output_config: outputConfigFor(),
      system: `${request.system}\n\n${schemaInstruction(request.jsonSchema)}`,
      messages: [{ role: "user", content }],
    });

    const message = await stream.finalMessage();

    if (message.stop_reason === "refusal") {
      const detail =
        message.stop_details?.explanation ??
        "The model declined to read this document.";
      return {
        json: "",
        model: message.model,
        inputTokens: message.usage.input_tokens,
        outputTokens: message.usage.output_tokens,
        refused: true,
      };
    }

    const text = message.content
      .filter(
        (block): block is Anthropic.Beta.BetaTextBlock =>
          block.type === "text"
      )
      .map((block) => block.text)
      .join("");

    return {
      json: text,
      model: message.model,
      inputTokens: message.usage.input_tokens,
      outputTokens: message.usage.output_tokens,
      refused: false,
    };
  }
}

/**
 * Whether the server can do AI extraction at all. The UI asks this before
 * offering the feature, so that a deployment without a key shows a plain
 * explanation instead of a button that always fails.
 */
export function aiConfigured(): boolean {
  return usableKey() !== null;
}

export function aiProvider(): AiProvider {
  const key = usableKey();
  if (!key) {
    // Distinguish the two, because "set the key" is useless advice to someone
    // who has already set it and stored the wrong string.
    throw new MissingApiKeyError(
      process.env.ANTHROPIC_API_KEY ? "malformed" : "unset"
    );
  }
  return new AnthropicProvider(key, process.env.AI_MODEL || DEFAULT_MODEL);
}

/** Every Anthropic credential begins this way, API keys and OAuth tokens alike. */
const KEY_PREFIX = "sk-ant-";

/**
 * The shortest value we will treat as a credential. Real ones run to about a
 * hundred characters; this is a floor that catches a truncated paste or a
 * placeholder, not an assertion about the format - that is Anthropic's to
 * change, so the check stays deliberately loose.
 */
const MIN_KEY_LENGTH = 40;

let warnedAboutShape = false;

/**
 * The key as the server can actually use it, or null if there is none.
 *
 * Trimmed, because a value pasted into a hosting dashboard or written by a
 * shell heredoc often carries a newline, and an invisible character is no
 * reason to refuse a working key.
 *
 * Shape-checked, because a variable holding the wrong string is worse than one
 * holding nothing. Asking only whether the variable existed is what put a
 * deployment into its worst state: the UI saw a configured server, offered to
 * read a BOQ, and every upload died at the provider with a 401 - which reads
 * to a user as a broken feature rather than an unconfigured one.
 */
function usableKey(): string | null {
  const raw = process.env.ANTHROPIC_API_KEY;
  if (!raw) return null;
  const key = raw.trim();
  if (!key.startsWith(KEY_PREFIX) || key.length < MIN_KEY_LENGTH) {
    if (!warnedAboutShape) {
      warnedAboutShape = true;
      // Whoever set it believes this deployment is configured. Say otherwise
      // in the server log rather than leaving the feature quietly off.
      console.warn(
        "[ai] ANTHROPIC_API_KEY is set but does not look like an Anthropic key; AI extraction stays switched off."
      );
    }
    return null;
  }
  return key;
}
