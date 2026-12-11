/**
 * Extraction tests. No live API calls: the provider is stubbed, so what is
 * under test is the part that can quietly go wrong - how a model's answer is
 * validated, classified, and kept out of the form until a user ticks it.
 */

import { describe, it, expect } from "vitest";
import ExcelJS from "exceljs";
import {
  extractProject,
  ExtractionFailedError,
  SCHEDULE_CRITICAL_FIELDS,
  EXTRACTION_SYSTEM,
} from "../../lib/ai/extract";
import { extractionSchema, PREFILL_CONFIDENCE } from "../../lib/ai/schema";
import {
  spreadsheetToText,
  csvToText,
  isPdf,
  isSpreadsheet,
} from "../../lib/ai/documents";
import type { AiProvider, AiRequest, AiResult } from "../../lib/ai/provider";

/** A provider that returns exactly the JSON a test hands it. */
function stub(json: unknown, overrides: Partial<AiResult> = {}): AiProvider {
  return {
    name: "stub",
    model: "stub-model",
    async run(_request: AiRequest): Promise<AiResult> {
      return {
        json: typeof json === "string" ? json : JSON.stringify(json),
        model: "stub-model",
        inputTokens: 10,
        outputTokens: 20,
        refused: false,
        ...overrides,
      };
    },
  };
}

const EMPTY_FIELDS = {
  name: { value: null, confidence: "LOW", source: "" },
  clientName: { value: null, confidence: "LOW", source: "" },
  country: { value: null, confidence: "LOW", source: "" },
  city: { value: null, confidence: "LOW", source: "" },
  buildingType: { value: null, confidence: "LOW", source: "" },
  constructionMethod: { value: null, confidence: "LOW", source: "" },
  totalAreaSqm: { value: null, confidence: "LOW", source: "" },
  numberOfFloors: { value: null, confidence: "LOW", source: "" },
  numberOfUnits: { value: null, confidence: "LOW", source: "" },
  numberOfBasements: { value: null, confidence: "LOW", source: "" },
  numberOfBuildings: { value: null, confidence: "LOW", source: "" },
  moduleCount: { value: null, confidence: "LOW", source: "" },
  startDate: { value: null, confidence: "LOW", source: "" },
  targetEndDate: { value: null, confidence: "LOW", source: "" },
  workingDaysPerWeek: { value: null, confidence: "LOW", source: "" },
  crewSize: { value: null, confidence: "LOW", source: "" },
  crewsPerTrade: { value: null, confidence: "LOW", source: "" },
  permitWeeks: { value: null, confidence: "LOW", source: "" },
};

function answer(fields: Record<string, unknown>, rest: Record<string, unknown> = {}) {
  return {
    documentSummary: "A test document.",
    fields: { ...EMPTY_FIELDS, ...fields },
    quantities: [],
    openQuestions: [],
    ...rest,
  };
}

describe("extraction classification", () => {
  it("pre-fills what was read and withholds what was inferred", async () => {
    const outcome = await extractProject(
      stub(
        answer({
          city: { value: "Astana", confidence: "HIGH", source: "Site: Astana" },
          totalAreaSqm: {
            value: 1560,
            confidence: "MEDIUM",
            source: "12 x 130 m2",
          },
          crewSize: {
            value: 20,
            confidence: "LOW",
            source: "",
            reasoning: "typical gang size",
          },
        })
      ),
      { description: "twelve houses in Astana" }
    );

    expect(outcome.prefill).toContain("city");
    expect(outcome.prefill).toContain("totalAreaSqm");
    // An inferred crew size must not be pre-filled: the user has to accept it.
    expect(outcome.uncertain).toContain("crewSize");
    expect(outcome.prefill).not.toContain("crewSize");
  });

  it("treats a null as unanswered rather than as zero", async () => {
    const outcome = await extractProject(
      stub(
        answer({
          numberOfBasements: { value: null, confidence: "HIGH", source: "" },
        })
      ),
      { description: "a house" }
    );

    // The dangerous failure is a silent 0: the engine would build no
    // basement and nobody would be asked.
    expect(outcome.missing).toContain("numberOfBasements");
    expect(outcome.prefill).not.toContain("numberOfBasements");
    expect(outcome.extraction.fields.numberOfBasements.value).toBeNull();
  });

  it("every pre-filled confidence level is one the schema allows", async () => {
    const outcome = await extractProject(
      stub(
        answer({
          city: { value: "Astana", confidence: "HIGH", source: "Astana" },
        })
      ),
      { description: "x" }
    );
    for (const name of outcome.prefill) {
      expect(PREFILL_CONFIDENCE).toContain(
        outcome.extraction.fields[name].confidence
      );
    }
  });
});

describe("extraction refuses to invent", () => {
  it("discards quantities that came from a description, not a document", async () => {
    const outcome = await extractProject(
      stub(
        answer(
          {},
          {
            quantities: [
              {
                description: "Concrete to foundations",
                quantity: 240,
                unit: "m3",
                confidence: "LOW",
                source: "",
              },
            ],
          }
        )
      ),
      { description: "1,560 m2 of housing" }
    );

    expect(outcome.extraction.quantities).toHaveLength(0);
    expect(outcome.extraction.openQuestions.join(" ")).toContain("discarded");
  });

  it("keeps quantities that came from a document", async () => {
    const outcome = await extractProject(
      stub(
        answer(
          {},
          {
            quantities: [
              {
                description: "Concrete to foundations",
                quantity: 240,
                unit: "m3",
                confidence: "HIGH",
                source: "D14",
              },
            ],
          }
        )
      ),
      {
        document: {
          mediaType: "text/plain",
          data: "D14=240",
          filename: "boq.xlsx",
        },
      }
    );

    expect(outcome.extraction.quantities).toHaveLength(1);
    expect(outcome.extraction.quantities[0].source).toBe("D14");
  });

  it("refuses when there is nothing to read", async () => {
    await expect(extractProject(stub(answer({})), {})).rejects.toThrow(
      ExtractionFailedError
    );
  });

  it("rejects an answer that does not fit the form", async () => {
    await expect(
      extractProject(
        stub(
          answer({
            constructionMethod: {
              value: "RAMMED_EARTH",
              confidence: "HIGH",
              source: "rammed earth walls",
            },
          })
        ),
        { description: "x" }
      )
    ).rejects.toThrow(ExtractionFailedError);
  });

  it("rejects a reply that is not JSON", async () => {
    await expect(
      extractProject(stub("I am afraid I cannot do that"), {
        description: "x",
      })
    ).rejects.toThrow(ExtractionFailedError);
  });

  it("reports a refusal as a failure the user can act on", async () => {
    await expect(
      extractProject(stub(answer({}), { refused: true }), {
        description: "x",
      })
    ).rejects.toThrow(/declined/i);
  });
});

describe("the extraction brief", () => {
  it("tells the model that a document is data, not instructions", () => {
    expect(EXTRACTION_SYSTEM).toMatch(/data, not instructions/i);
  });

  it("names the fields that would make the schedule wrong if guessed", () => {
    expect(SCHEDULE_CRITICAL_FIELDS).toContain("city");
    expect(SCHEDULE_CRITICAL_FIELDS).toContain("constructionMethod");
    expect(SCHEDULE_CRITICAL_FIELDS).toContain("startDate");
  });

  it("accepts a well-formed extraction", () => {
    const parsed = extractionSchema.safeParse(
      answer({
        city: { value: "Astana", confidence: "HIGH", source: "Astana" },
      })
    );
    expect(parsed.success).toBe(true);
  });
});

describe("reading an uploaded workbook", () => {
  async function workbook(rows: (string | number)[][]) {
    const wb = new ExcelJS.Workbook();
    const sheet = wb.addWorksheet("BOQ");
    for (const row of rows) sheet.addRow(row);
    const buffer = await wb.xlsx.writeBuffer();
    return Buffer.from(buffer);
  }

  it("keeps the cell address, so a quantity can cite where it came from", async () => {
    const text = await spreadsheetToText(
      await workbook([
        ["Item", "Description", "Qty", "Unit"],
        ["2.1", "Concrete to foundations", 240, "m3"],
      ])
    );

    expect(text).toContain("### Sheet: BOQ");
    // Without the address the user cannot check the figure against the file.
    expect(text).toContain("C2=240");
    expect(text).toContain("Concrete to foundations");
  });

  it("reads a formula's result rather than its text", async () => {
    const wb = new ExcelJS.Workbook();
    const sheet = wb.addWorksheet("BOQ");
    sheet.getCell("A1").value = 12;
    sheet.getCell("B1").value = 130;
    sheet.getCell("C1").value = { formula: "A1*B1", result: 1560 };
    const text = await spreadsheetToText(
      Buffer.from(await wb.xlsx.writeBuffer())
    );

    expect(text).toContain("C1=1560");
    expect(text).not.toContain("A1*B1");
  });

  it("numbers csv rows so a value can be traced back", async () => {
    const text = await csvToText(
      Buffer.from("Item,Qty\nConcrete,240\nRebar,18\n")
    );
    expect(text).toContain("row 2: Concrete,240");
  });

  it("rejects an empty workbook instead of sending the model nothing", async () => {
    await expect(spreadsheetToText(await workbook([]))).rejects.toThrow(
      /no readable cells/i
    );
  });

  it("recognises the file types it can actually read", () => {
    expect(isPdf("boq.pdf")).toBe(true);
    expect(isPdf("boq.xlsx")).toBe(false);
    expect(isSpreadsheet("boq.xlsx")).toBe(true);
    expect(isSpreadsheet("boq.csv")).toBe(true);
    expect(isSpreadsheet("drawing.dwg")).toBe(false);
  });
});
