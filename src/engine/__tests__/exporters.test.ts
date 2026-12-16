import { describe, expect, it } from "vitest";
import { ScheduleEngine } from "../index";
import { DEFAULT_PRODUCTIVITY } from "../constants";
import { toMsProjectXml } from "../exporters/msproject";
import { toExcel } from "../exporters/excel";
import type {
  ExportLink,
  ExportProject,
  ExportTask,
} from "../exporters/msproject";
import type {
  BuildingType,
  ConstructionMethod,
  GeneratedSchedule,
  ProjectInputs,
} from "../types";

/**
 * Phase 3 — export.
 *
 * The brief asks for one thing above all: that the exported dates and links
 * match the app. An export that quietly disagrees with the screen is worse
 * than no export, because the disagreement is only found in a meeting.
 */
const inputs = (over: Partial<ProjectInputs> = {}): ProjectInputs =>
  ({
    totalAreaSqm: 1560,
    numberOfFloors: 2,
    numberOfUnits: 12,
    numberOfBasements: 1,
    numberOfBuildings: 12,
    crewSize: 20,
    crews: 2,
    productivityRates: DEFAULT_PRODUCTIVITY,
    constructionMethod: "AAC_PANELS" as ConstructionMethod,
    buildingType: "RESIDENTIAL_HOUSE" as BuildingType,
    startDate: new Date("2027-03-01"),
    workingDaysPerWeek: 5,
    workingHoursPerDay: 8,
    holidays: [new Date("2027-03-22"), new Date("2027-05-09")],
    ...over,
  }) as ProjectInputs;

const PROJECT: ExportProject = {
  name: "Reference Estate",
  code: "REF-01",
  startDate: new Date("2027-03-01"),
  workingDaysPerWeek: 5,
  workingHoursPerDay: 8,
  holidays: [new Date("2027-03-22"), new Date("2027-05-09")],
};

/** The same conversion the export route does, so the tests exercise it. */
function asExport(schedule: GeneratedSchedule): {
  tasks: ExportTask[];
  links: ExportLink[];
} {
  const tasks: ExportTask[] = schedule.tasks.map((t) => ({
    code: t.code,
    name: t.name,
    phase: t.phase,
    plannedStartDate: t.plannedStartDate,
    plannedEndDate: t.plannedEndDate,
    durationDays: t.durationDays,
    isMilestone: t.isMilestone,
    isCritical: t.isCritical,
    floatDays: t.floatDays,
    freeFloatDays: t.freeFloatDays,
    progressPct: 0,
    quantity: t.quantity,
    quantityUnit: t.quantityUnit,
    durationBasis: t.durationBasis,
    weatherDelayDays: t.weatherDelayDays,
    locationId: t.locationId,
    locationLabel: t.locationLabel,
  }));
  const links: ExportLink[] = schedule.tasks.flatMap((t) =>
    (t.predecessors ?? []).map((p) => ({
      predecessorCode: p.code,
      successorCode: t.code,
      type: p.type,
      lagDays: p.lag,
    }))
  );
  return { tasks, links };
}

const iso = (d: Date) => d.toISOString().slice(0, 10);

describe("MS Project XML", () => {
  const schedule = new ScheduleEngine(inputs()).generate();
  const { tasks, links } = asExport(schedule);
  const xml = toMsProjectXml(PROJECT, tasks, links);

  it("is well-formed and declares the Project namespace", () => {
    expect(xml.startsWith('<?xml version="1.0"')).toBe(true);
    expect(xml).toContain('xmlns="http://schemas.microsoft.com/project"');
    // Every opened tag closes. A crude check, but it catches the mistakes
    // that actually happen when XML is assembled by hand.
    for (const tag of ["Task", "Tasks", "Calendars", "Calendar", "WeekDay"]) {
      expect(
        (xml.match(new RegExp(`<${tag}>`, "g")) ?? []).length,
        tag
      ).toBe((xml.match(new RegExp(`</${tag}>`, "g")) ?? []).length);
    }
    // The root carries the namespace attribute, so it is matched separately.
    expect((xml.match(/<Project [^>]*>/g) ?? []).length).toBe(1);
    expect((xml.match(/<\/Project>/g) ?? []).length).toBe(1);
  });

  it("exports every activity the app shows", () => {
    const exported = (xml.match(/<Summary>0<\/Summary>/g) ?? []).length;
    expect(exported).toBe(schedule.tasks.length);
  });

  it("gives every activity the dates the app gives it", () => {
    for (const t of tasks) {
      const block = blockFor(xml, t.name);
      expect(block, t.code).toBeTruthy();
      expect(block, t.code).toContain(`<Start>${iso(t.plannedStartDate)}T`);
      expect(block, t.code).toContain(`<Finish>${iso(t.plannedEndDate)}T`);
    }
  });

  it("keeps every link, with its type and lag", () => {
    // The thing most likely to be quietly dropped, and the thing that makes
    // the file worth opening at all.
    const linkCount = (xml.match(/<PredecessorLink>/g) ?? []).length;
    expect(linkCount).toBe(links.length);
  });

  it("maps link types to Microsoft's numbering", () => {
    const lagged: ExportLink[] = [
      { predecessorCode: "D1", successorCode: "D2", type: "SS", lagDays: 3 },
    ];
    const two = tasks.slice(0, 2).map((t, i) => ({
      ...t,
      code: i === 0 ? "D1" : "D2",
      name: i === 0 ? "First" : "Second",
    }));
    const out = toMsProjectXml(PROJECT, two, lagged);
    expect(out).toContain("<Type>3</Type>"); // SS
    // Three days at eight hours, in tenths of a minute.
    expect(out).toContain(`<LinkLag>${3 * 8 * 60 * 10}</LinkLag>`);
  });

  it("marks milestones and critical activities", () => {
    const milestone = tasks.find((t) => t.isMilestone)!;
    expect(blockFor(xml, milestone.name)).toContain("<Milestone>1</Milestone>");
    const critical = tasks.find((t) => t.isCritical && !t.isMilestone)!;
    expect(blockFor(xml, critical.name)).toContain("<Critical>1</Critical>");
  });

  it("writes a calendar that matches the working week", () => {
    expect((xml.match(/<DayWorking>1<\/DayWorking>/g) ?? []).length).toBe(5);
    // Holidays become exceptions, or Project schedules straight through them.
    expect((xml.match(/<Exception>/g) ?? []).length).toBe(
      PROJECT.holidays.length
    );
  });

  it("carries the calculation basis into the notes", () => {
    const withBasis = tasks.find((t) => t.durationBasis?.includes("÷"))!;
    expect(blockFor(xml, withBasis.name)).toContain("<Notes>");
  });

  it("builds an outline rather than a flat list", () => {
    expect(xml).toContain("<Summary>1</Summary>");
    expect(xml).toContain("<OutlineLevel>2</OutlineLevel>");
  });

  it("escapes characters that would break the file", () => {
    const nasty = [
      {
        ...tasks[0],
        code: "X1",
        name: 'Steel & "Glass" <panels>',
        durationBasis: "a \u0007 control character",
      },
    ];
    const out = toMsProjectXml(PROJECT, nasty, []);
    expect(out).toContain("Steel &amp; &quot;Glass&quot; &lt;panels&gt;");
    expect(out).not.toContain("\u0007");
  });

  it("groups a house-by-house schedule by location", () => {
    const perLoc = new ScheduleEngine(inputs({ perLocation: true })).generate();
    const e = asExport(perLoc);
    const out = toMsProjectXml(PROJECT, e.tasks, e.links);
    expect(out).toContain("<Name>Building 1</Name>");
    // Shared work gathered under one heading rather than scattered.
    expect(out).toContain("<Name>Project-wide</Name>");
    expect(out).toContain("<OutlineLevel>3</OutlineLevel>");
  });
});

describe("Excel", () => {
  it("writes a real workbook with the sheets the brief asks for", async () => {
    const schedule = new ScheduleEngine(inputs()).generate();
    const { tasks, links } = asExport(schedule);
    const buffer = await toExcel(PROJECT, tasks, links);

    // A .xlsx is a zip; the magic bytes catch a buffer that is not one.
    expect(buffer.subarray(0, 2).toString("binary")).toBe("PK");
    expect(buffer.length).toBeGreaterThan(5000);

    const ExcelJS = (await import("exceljs")).default;
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer as never);

    expect(wb.worksheets.map((w) => w.name)).toEqual([
      "Schedule",
      "Links",
      "Assumptions",
      // Sourced figures get their own sheet rather than being mixed into
      // Assumptions: one is somebody's judgement awaiting a planner, the
      // other is a document that planner can look up and argue with.
      "Sources",
      "Project",
    ]);

    const sheet = wb.getWorksheet("Schedule")!;
    // Header plus one row per activity.
    expect(sheet.rowCount).toBe(tasks.length + 1);

    const headers = (sheet.getRow(1).values as string[]).filter(Boolean);
    for (const column of [
      "Code",
      "Start",
      "Finish",
      "Days",
      "Float",
      "Critical",
      "Quantity",
      "Predecessors",
      "How the duration was calculated",
    ]) {
      expect(headers, column).toContain(column);
    }
  });

  it("writes the dates the app shows, as real dates", async () => {
    const schedule = new ScheduleEngine(inputs()).generate();
    const { tasks, links } = asExport(schedule);
    const buffer = await toExcel(PROJECT, tasks, links);

    const ExcelJS = (await import("exceljs")).default;
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer as never);
    const sheet = wb.getWorksheet("Schedule")!;

    const codeCol = 1;
    const startCol = 4;
    const finishCol = 5;
    for (let r = 2; r <= sheet.rowCount; r++) {
      const row = sheet.getRow(r);
      const code = String(row.getCell(codeCol).value);
      const task = tasks.find((t) => t.code === code)!;
      const start = row.getCell(startCol).value as Date;
      const finish = row.getCell(finishCol).value as Date;
      expect(start, code).toBeInstanceOf(Date);
      expect(iso(start), code).toBe(iso(task.plannedStartDate));
      expect(iso(finish), code).toBe(iso(task.plannedEndDate));
    }
  });

  it("writes every link on its own sheet", async () => {
    const schedule = new ScheduleEngine(inputs()).generate();
    const { tasks, links } = asExport(schedule);
    const buffer = await toExcel(PROJECT, tasks, links);

    const ExcelJS = (await import("exceljs")).default;
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer as never);
    expect(wb.getWorksheet("Links")!.rowCount).toBe(links.length + 1);
  });

  it("ships the assumptions with the numbers they underpin", async () => {
    // A spreadsheet gets forwarded to people who never saw the app.
    const schedule = new ScheduleEngine(inputs()).generate();
    const { tasks, links } = asExport(schedule);
    const buffer = await toExcel(PROJECT, tasks, links);

    const ExcelJS = (await import("exceljs")).default;
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer as never);
    const sheet = wb.getWorksheet("Assumptions")!;
    expect(sheet.rowCount).toBeGreaterThan(20);
    const statuses = [];
    for (let r = 2; r <= sheet.rowCount; r++) {
      statuses.push(String(sheet.getRow(r).getCell(5).value));
    }
    expect(statuses.every((s) => s.includes("to be validated"))).toBe(true);
  });

  it("adds a location column only when there are locations", async () => {
    const flat = new ScheduleEngine(inputs()).generate();
    const perLoc = new ScheduleEngine(inputs({ perLocation: true })).generate();
    const ExcelJS = (await import("exceljs")).default;

    const headersOf = async (s: GeneratedSchedule) => {
      const e = asExport(s);
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load((await toExcel(PROJECT, e.tasks, e.links)) as never);
      return (wb.getWorksheet("Schedule")!.getRow(1).values as string[]).filter(
        Boolean
      );
    };

    expect(await headersOf(flat)).not.toContain("Location");
    expect(await headersOf(perLoc)).toContain("Location");
  });
});

/** The <Task> block whose Name is exactly this, for assertions. */
function blockFor(xml: string, name: string): string {
  const escaped = name
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
  for (const block of xml.split("<Task>").slice(1)) {
    if (block.includes(`<Name>${escaped}</Name>`)) return block;
  }
  return "";
}
