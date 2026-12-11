/**
 * POST /api/ai/extract - read a BOQ or a description into form values.
 *
 * The key lives here and only here. The browser sends a file or some text and
 * gets back values with their provenance; it never sees a provider, a model
 * name it could change, or a key.
 */

import {
  aiConfigured,
  aiProvider,
  MissingApiKeyError,
  type AiDocument,
} from "@/lib/ai/provider";
import { extractProject, ExtractionFailedError } from "@/lib/ai/extract";
import {
  csvToText,
  isPdf,
  isSpreadsheet,
  spreadsheetToText,
  MAX_UPLOAD_BYTES,
  UnsupportedUploadError,
} from "@/lib/ai/documents";

export const runtime = "nodejs";
/** A long BOQ takes a while to read; the default would cut it off. */
export const maxDuration = 300;

function fail(error: string, status: number) {
  return Response.json({ error }, { status });
}

export async function GET() {
  // The form asks before offering the feature, so a deployment with no key
  // explains itself instead of showing a button that cannot work.
  return Response.json({ available: aiConfigured() });
}

export async function POST(req: Request) {
  if (!aiConfigured()) {
    return fail(
      "AI extraction is not configured on this server. Fill the form in by hand.",
      503
    );
  }

  let description: string | undefined;
  let document: AiDocument | undefined;

  try {
    const contentType = req.headers.get("content-type") ?? "";

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const raw = form.get("description");
      description = typeof raw === "string" ? raw : undefined;

      const file = form.get("file");
      if (file && typeof file !== "string") {
        if (file.size > MAX_UPLOAD_BYTES) {
          return fail(
            `That file is ${(file.size / 1024 / 1024).toFixed(1)} MB. The limit is ${MAX_UPLOAD_BYTES / 1024 / 1024} MB.`,
            413
          );
        }
        const buffer = Buffer.from(await file.arrayBuffer());
        const name = file.name || "upload";

        if (isPdf(name, file.type)) {
          document = {
            mediaType: "application/pdf",
            data: buffer.toString("base64"),
            filename: name,
          };
        } else if (isSpreadsheet(name, file.type)) {
          const text = name.toLowerCase().endsWith(".csv")
            ? await csvToText(buffer)
            : await spreadsheetToText(buffer);
          document = {
            mediaType: "text/plain",
            data: text,
            filename: name,
          };
        } else {
          return fail(
            "Upload a PDF, an .xlsx workbook or a .csv. Anything else has to be pasted as text.",
            415
          );
        }
      }
    } else {
      const body = await req.json().catch(() => ({}));
      description =
        typeof body?.description === "string" ? body.description : undefined;
    }

    const outcome = await extractProject(aiProvider(), {
      description,
      document,
    });

    return Response.json(outcome);
  } catch (err) {
    if (err instanceof UnsupportedUploadError) return fail(err.message, 415);
    if (err instanceof ExtractionFailedError) return fail(err.message, 422);
    if (err instanceof MissingApiKeyError) return fail(err.message, 503);
    console.error("[ai/extract]", err);
    return fail(
      err instanceof Error && err.message
        ? `Extraction failed: ${err.message}`
        : "Extraction failed.",
      500
    );
  }
}
