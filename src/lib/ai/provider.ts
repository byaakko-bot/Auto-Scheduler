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

export class MissingApiKeyError extends Error {
  constructor() {
    super(
      "No AI key is configured on the server. Set ANTHROPIC_API_KEY in the server environment, or fill the form in by hand."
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
      output_config: {
        effort: DEFAULT_EFFORT,
        format: {
          type: "json_schema",
          schema: request.jsonSchema as Record<string, unknown>,
          name: request.schemaName,
        },
      },
      system: request.system,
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
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

export function aiProvider(): AiProvider {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new MissingApiKeyError();
  return new AnthropicProvider(key, process.env.AI_MODEL || DEFAULT_MODEL);
}
