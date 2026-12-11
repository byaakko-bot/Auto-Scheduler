/**
 * Turning an uploaded file into something the model can read.
 *
 * A spreadsheet is rendered to text here rather than passed through as a
 * file, for two reasons: a BOQ's meaning is in its grid, and a cell
 * reference the user can check ("D14") only exists if we keep the
 * coordinates. A PDF goes through as a document, because its layout is the
 * only thing holding the columns together.
 */

import ExcelJS from "exceljs";

export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
/** Enough rows for a real BOQ without sending an entire cost plan. */
export const MAX_SHEET_ROWS = 4000;

export class UnsupportedUploadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnsupportedUploadError";
  }
}

export function isPdf(filename: string, mediaType?: string | null): boolean {
  return (
    mediaType === "application/pdf" || filename.toLowerCase().endsWith(".pdf")
  );
}

export function isSpreadsheet(
  filename: string,
  mediaType?: string | null
): boolean {
  const name = filename.toLowerCase();
  return (
    name.endsWith(".xlsx") ||
    name.endsWith(".xlsm") ||
    name.endsWith(".csv") ||
    mediaType ===
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
    mediaType === "text/csv"
  );
}

function cellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "object") {
    // A formula cell carries its computed result; the result is what a
    // quantity actually is, so prefer it over the formula text.
    if ("result" in value && value.result !== undefined) {
      return cellText(value.result as ExcelJS.CellValue);
    }
    if ("text" in value && typeof value.text === "string") return value.text;
    if ("richText" in value && Array.isArray(value.richText)) {
      return value.richText.map((r) => r.text).join("");
    }
    if ("error" in value) return "";
    return "";
  }
  return String(value);
}

/**
 * Renders a workbook as text, keeping the cell addresses so that every
 * extracted quantity can cite the cell it came from.
 */
export async function spreadsheetToText(buffer: Buffer): Promise<string> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ArrayBuffer);

  const out: string[] = [];
  let rowsWritten = 0;

  for (const sheet of workbook.worksheets) {
    if (rowsWritten >= MAX_SHEET_ROWS) {
      out.push(`[remaining sheets omitted after ${MAX_SHEET_ROWS} rows]`);
      break;
    }
    out.push(`### Sheet: ${sheet.name}`);
    sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowsWritten >= MAX_SHEET_ROWS) return;
      const cells: string[] = [];
      row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
        const text = cellText(cell.value).trim();
        if (!text) return;
        const column = sheet.getColumn(colNumber).letter ?? String(colNumber);
        cells.push(`${column}${rowNumber}=${text}`);
      });
      if (cells.length) {
        out.push(cells.join(" | "));
        rowsWritten += 1;
      }
    });
  }

  if (!rowsWritten) {
    throw new UnsupportedUploadError(
      "That workbook has no readable cells. Check it opens in Excel, or paste the quantities as text."
    );
  }
  return out.join("\n");
}

export async function csvToText(buffer: Buffer): Promise<string> {
  const raw = buffer.toString("utf8");
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (!lines.length) {
    throw new UnsupportedUploadError("That file is empty.");
  }
  return lines
    .slice(0, MAX_SHEET_ROWS)
    .map((line, i) => `row ${i + 1}: ${line}`)
    .join("\n");
}
