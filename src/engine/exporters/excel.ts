import ExcelJS from "exceljs";
import { ENGINE_ASSUMPTIONS } from "../assumptions";
import { NORMATIVE_VALUES } from "../normative";
import type { ExportLink, ExportProject, ExportTask } from "./msproject";

/**
 * Excel export.
 *
 * The brief asks for the calculation basis alongside the dates, which is the
 * part that makes this worth having: a planner can see that a duration came
 * from a quantity and a rate, and argue with the rate. A spreadsheet of dates
 * with no reasoning is something they have to take on trust.
 */

const HEADER_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FF0F172A" },
};

function header(sheet: ExcelJS.Worksheet, widths: [string, number][]) {
  sheet.columns = widths.map(([headerText, width]) => ({
    header: headerText,
    width,
  }));
  const row = sheet.getRow(1);
  row.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
  row.fill = HEADER_FILL;
  row.alignment = { vertical: "middle" };
  row.height = 22;
  sheet.views = [{ state: "frozen", ySplit: 1 }];
}

export async function toExcel(
  project: ExportProject,
  tasks: ExportTask[],
  links: ExportLink[]
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Buildora";
  wb.created = new Date();

  // ── Schedule ──────────────────────────────────────────────────────
  const hasLocations = tasks.some((t) => t.locationId);
  const sheet = wb.addWorksheet("Schedule", {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  const columns: [string, number][] = [
    ["Code", 14],
    ["Activity", 42],
    ["Phase", 16],
    ...((hasLocations ? [["Location", 16]] : []) as [string, number][]),
    ["Start", 12],
    ["Finish", 12],
    ["Days", 7],
    ["Cannot work", 12],
    ["Float", 8],
    ["Free float", 10],
    ["Critical", 9],
    ["Milestone", 10],
    ["Progress %", 11],
    ["Quantity", 12],
    ["Unit", 8],
    ["Predecessors", 34],
    ["How the duration was calculated", 70],
  ];
  header(sheet, columns);

  const predsByCode = new Map<string, string[]>();
  for (const l of links) {
    const label =
      l.type === "FS" && l.lagDays === 0
        ? l.predecessorCode
        : `${l.predecessorCode} ${l.type}${
            l.lagDays ? (l.lagDays > 0 ? `+${l.lagDays}` : `${l.lagDays}`) : ""
          }`;
    predsByCode.set(l.successorCode, [
      ...(predsByCode.get(l.successorCode) ?? []),
      label,
    ]);
  }

  for (const t of tasks) {
    const row = sheet.addRow([
      t.code,
      t.name,
      t.phase,
      ...(hasLocations ? [t.locationLabel ?? "Project-wide"] : []),
      t.plannedStartDate,
      t.plannedEndDate,
      t.isMilestone ? 0 : t.durationDays,
      t.weatherDelayDays ?? null,
      t.floatDays,
      t.freeFloatDays ?? null,
      t.isCritical ? "Yes" : "",
      t.isMilestone ? "Yes" : "",
      Math.round(t.progressPct ?? 0),
      t.quantity != null ? Math.round(t.quantity) : null,
      t.quantityUnit ?? null,
      (predsByCode.get(t.code) ?? []).join(", "),
      t.durationBasis ?? null,
    ]);

    const dateCols = hasLocations ? [5, 6] : [4, 5];
    for (const c of dateCols) {
      row.getCell(c).numFmt = "yyyy-mm-dd";
    }
    row.getCell(columns.length).alignment = { wrapText: true, vertical: "top" };
    if (t.isCritical) {
      row.font = { color: { argb: "FFB91C1C" } };
    }
    if (t.isMilestone) {
      row.font = { bold: true, ...(row.font ?? {}) };
    }
  }

  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: columns.length },
  };

  // ── Links ─────────────────────────────────────────────────────────
  // A separate sheet because the logic is what someone checking the
  // programme argues with, and it does not fit in one cell per row.
  const linkSheet = wb.addWorksheet("Links");
  header(linkSheet, [
    ["Predecessor", 16],
    ["Successor", 16],
    ["Type", 8],
    ["Lag (days)", 11],
    ["Predecessor activity", 40],
    ["Successor activity", 40],
  ]);
  const nameByCode = new Map(tasks.map((t) => [t.code, t.name]));
  for (const l of links) {
    linkSheet.addRow([
      l.predecessorCode,
      l.successorCode,
      l.type,
      l.lagDays,
      nameByCode.get(l.predecessorCode) ?? "",
      nameByCode.get(l.successorCode) ?? "",
    ]);
  }

  // ── Assumptions ───────────────────────────────────────────────────
  // Every figure in this workbook rests on these, and a spreadsheet gets
  // forwarded to people who never saw the app.
  const aSheet = wb.addWorksheet("Assumptions");
  header(aSheet, [
    ["Code", 28],
    ["Value", 30],
    ["What it means", 60],
    ["Why it needs checking", 80],
    ["Status", 26],
  ]);
  for (const a of ENGINE_ASSUMPTIONS) {
    const row = aSheet.addRow([a.code, String(a.value), a.what, a.why, a.status]);
    row.getCell(3).alignment = { wrapText: true, vertical: "top" };
    row.getCell(4).alignment = { wrapText: true, vertical: "top" };
  }

  // ── Sources ───────────────────────────────────────────────────────
  // Kept as its own sheet rather than mixed into Assumptions, because the two
  // say opposite things. An assumption is somebody's judgement awaiting a
  // planner; a source is a document that planner can look up and argue with.
  // Flattening them together would hide which is which, which is the whole
  // point of having sourced the figures.
  const sSheet = wb.addWorksheet("Sources");
  header(sSheet, [
    ["Code", 30],
    ["Value", 44],
    ["What it governs", 56],
    ["Source", 72],
    ["Country", 18],
    ["Normative or observed", 22],
  ]);
  for (const n of NORMATIVE_VALUES) {
    const row = sSheet.addRow([
      n.code,
      n.value,
      n.what,
      n.source,
      n.country,
      n.kind,
    ]);
    for (const cell of [2, 3, 4]) {
      row.getCell(cell).alignment = { wrapText: true, vertical: "top" };
    }
  }

  // ── Project ───────────────────────────────────────────────────────
  const pSheet = wb.addWorksheet("Project");
  header(pSheet, [
    ["Field", 30],
    ["Value", 40],
  ]);
  const finish = tasks.reduce<Date | null>(
    (latest, t) =>
      latest === null || t.plannedEndDate > latest ? t.plannedEndDate : latest,
    null
  );
  for (const [field, value] of [
    ["Project", project.name],
    ["Code", project.code],
    ["Start", project.startDate.toISOString().slice(0, 10)],
    ["Finish", finish ? finish.toISOString().slice(0, 10) : ""],
    ["Working days per week", String(project.workingDaysPerWeek)],
    ["Working hours per day", String(project.workingHoursPerDay)],
    ["Public holidays applied", String(project.holidays.length)],
    [
      "Working days lost to weather",
      String(
        tasks.reduce((sum, t) => sum + (t.weatherDelayDays ?? 0), 0)
      ),
    ],
    ["Activities", String(tasks.length)],
    ["Dependencies", String(links.length)],
    ["Critical activities", String(tasks.filter((t) => t.isCritical).length)],
    ["Exported", new Date().toISOString().slice(0, 16).replace("T", " ")],
  ] as [string, string][]) {
    pSheet.addRow([field, value]);
  }

  const out = await wb.xlsx.writeBuffer();
  return Buffer.from(out);
}
