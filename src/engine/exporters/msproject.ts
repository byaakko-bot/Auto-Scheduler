import { ASSUMPTION_STATUS } from "../assumptions";

/**
 * MS Project XML (MSPDI).
 *
 * Written by hand rather than with a library: the format is verbose but
 * simple, and the alternative is a dependency that would have to be trusted
 * with the one thing that matters here - that the dates and links a planner
 * opens in Project are the dates and links the app showed them.
 */

export interface ExportTask {
  code: string;
  name: string;
  phase: string;
  plannedStartDate: Date;
  plannedEndDate: Date;
  durationDays: number;
  isMilestone: boolean;
  isCritical: boolean;
  floatDays: number;
  freeFloatDays?: number | null;
  progressPct?: number | null;
  quantity?: number | null;
  quantityUnit?: string | null;
  durationBasis?: string | null;
  weatherDelayDays?: number | null;
  locationId?: string | null;
  locationLabel?: string | null;
  sortOrder?: number | null;
}

export interface ExportLink {
  predecessorCode: string;
  successorCode: string;
  type: string;
  lagDays: number;
}

export interface ExportProject {
  name: string;
  code: string;
  startDate: Date;
  workingDaysPerWeek: number;
  workingHoursPerDay: number;
  holidays: Date[];
}

/** MSPDI link types. The numbering is Microsoft's, not ours. */
const LINK_TYPE: Record<string, number> = { FF: 0, FS: 1, SF: 2, SS: 3 };

/** MSPDI counts lag in tenths of a minute, whatever the format says. */
const TENTHS_PER_MINUTE = 10;

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
    // Project rejects a file containing control characters, and a basis
    // string assembled from several sources can pick one up.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
}

/** MSPDI wants local time with no zone marker. */
function stamp(date: Date, hour = 8, minute = 0): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return (
    `${date.getUTCFullYear()}-${p(date.getUTCMonth() + 1)}-${p(date.getUTCDate())}` +
    `T${p(hour)}:${p(minute)}:00`
  );
}

function duration(days: number, hoursPerDay: number): string {
  return `PT${Math.round(days * hoursPerDay)}H0M0S`;
}

interface Row {
  uid: number;
  name: string;
  outlineLevel: number;
  task?: ExportTask;
}

/**
 * Groups the activities for Project's outline.
 *
 * A house-by-house schedule is grouped by location first, because that is how
 * a site team reads it - everything happening at plot 7 - with the shared
 * work gathered under one heading. A single-building job is grouped by phase.
 */
function outline(tasks: ExportTask[]): Row[] {
  const rows: Row[] = [];
  let uid = 1;

  const hasLocations = tasks.some((t) => t.locationId);

  if (!hasLocations) {
    const byPhase = new Map<string, ExportTask[]>();
    for (const t of tasks) {
      byPhase.set(t.phase, [...(byPhase.get(t.phase) ?? []), t]);
    }
    for (const [phase, list] of byPhase) {
      rows.push({ uid: uid++, name: titleCase(phase), outlineLevel: 1 });
      for (const t of list) {
        rows.push({ uid: uid++, name: t.name, outlineLevel: 2, task: t });
      }
    }
    return rows;
  }

  const groups = new Map<string, ExportTask[]>();
  for (const t of tasks) {
    const key = t.locationLabel ?? "Project-wide";
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }
  // Shared work first: it is what everything else waits on.
  const ordered = [...groups.entries()].sort(([a], [b]) =>
    a === "Project-wide" ? -1 : b === "Project-wide" ? 1 : a.localeCompare(b)
  );

  for (const [label, list] of ordered) {
    rows.push({ uid: uid++, name: label, outlineLevel: 1 });
    const byPhase = new Map<string, ExportTask[]>();
    for (const t of list) {
      byPhase.set(t.phase, [...(byPhase.get(t.phase) ?? []), t]);
    }
    for (const [phase, phaseTasks] of byPhase) {
      rows.push({ uid: uid++, name: titleCase(phase), outlineLevel: 2 });
      for (const t of phaseTasks) {
        rows.push({
          uid: uid++,
          // The location is already the heading above it.
          name: t.name.split(" — ")[0],
          outlineLevel: 3,
          task: t,
        });
      }
    }
  }
  return rows;
}

function titleCase(phase: string): string {
  return phase
    .split("_")
    .map((w) => w.charAt(0) + w.slice(1).toLowerCase())
    .join(" ");
}

/** The working week as Project's seven day-of-week entries. */
function calendarXml(project: ExportProject): string {
  const hours = project.workingHoursPerDay;
  // Split around a lunch break so Project's own day length agrees with ours.
  const morning = Math.ceil(hours / 2);
  const finishHour = 8 + morning + 1 + (hours - morning);

  const days: string[] = [];
  for (let dayType = 1; dayType <= 7; dayType++) {
    // MSPDI counts Sunday as 1. Our working week starts on Monday.
    const index = dayType === 1 ? 6 : dayType - 2;
    const working = index < project.workingDaysPerWeek;
    days.push(
      `      <WeekDay>
        <DayType>${dayType}</DayType>
        <DayWorking>${working ? 1 : 0}</DayWorking>${
          working
            ? `
        <WorkingTimes>
          <WorkingTime><FromTime>08:00:00</FromTime><ToTime>${String(
            8 + morning
          ).padStart(2, "0")}:00:00</ToTime></WorkingTime>
          <WorkingTime><FromTime>${String(9 + morning).padStart(
            2,
            "0"
          )}:00:00</FromTime><ToTime>${String(finishHour).padStart(
            2,
            "0"
          )}:00:00</ToTime></WorkingTime>
        </WorkingTimes>`
            : ""
        }
      </WeekDay>`
    );
  }

  // Holidays as calendar exceptions, so Project does not quietly schedule
  // through a date the app treated as non-working.
  const exceptions = project.holidays.map(
    (h, i) => `        <Exception>
          <EnteredByOccurrences>0</EnteredByOccurrences>
          <TimePeriod><FromDate>${stamp(h, 0)}</FromDate><ToDate>${stamp(
            h,
            23,
            59
          )}</ToDate></TimePeriod>
          <Occurrences>1</Occurrences>
          <Name>Holiday ${i + 1}</Name>
          <Type>1</Type>
          <DayWorking>0</DayWorking>
        </Exception>`
  );

  return `    <Calendar>
      <UID>1</UID>
      <Name>Project Calendar</Name>
      <IsBaseCalendar>1</IsBaseCalendar>
      <WeekDays>
${days.join("\n")}
      </WeekDays>${
        exceptions.length
          ? `
      <Exceptions>
${exceptions.join("\n")}
      </Exceptions>`
          : ""
      }
    </Calendar>`;
}

export function toMsProjectXml(
  project: ExportProject,
  tasks: ExportTask[],
  links: ExportLink[]
): string {
  const rows = outline(tasks);
  const uidByCode = new Map<string, number>();
  for (const r of rows) if (r.task) uidByCode.set(r.task.code, r.uid);

  const linksBySuccessor = new Map<string, ExportLink[]>();
  for (const l of links) {
    linksBySuccessor.set(l.successorCode, [
      ...(linksBySuccessor.get(l.successorCode) ?? []),
      l,
    ]);
  }

  const taskXml = rows.map((r, i) => {
    const id = i + 1;
    if (!r.task) {
      // A summary row. Project works its dates out from what is under it.
      return `    <Task>
      <UID>${r.uid}</UID>
      <ID>${id}</ID>
      <Name>${esc(r.name)}</Name>
      <Active>1</Active>
      <Manual>0</Manual>
      <Summary>1</Summary>
      <OutlineLevel>${r.outlineLevel}</OutlineLevel>
      <Type>1</Type>
    </Task>`;
    }

    const t = r.task;
    const preds = (linksBySuccessor.get(t.code) ?? [])
      .map((l) => {
        const predUid = uidByCode.get(l.predecessorCode);
        if (predUid === undefined) return null;
        return `      <PredecessorLink>
        <PredecessorUID>${predUid}</PredecessorUID>
        <Type>${LINK_TYPE[l.type] ?? 1}</Type>
        <CrossProject>0</CrossProject>
        <LinkLag>${Math.round(
          l.lagDays * project.workingHoursPerDay * 60 * TENTHS_PER_MINUTE
        )}</LinkLag>
        <LagFormat>7</LagFormat>
      </PredecessorLink>`;
      })
      .filter(Boolean)
      .join("\n");

    // Project treats a note as the place for anything it has no field for,
    // which is where the calculation basis belongs: the whole point of this
    // export is that a planner can see why a duration is what it is.
    const notes = [
      t.durationBasis,
      t.quantity != null
        ? `Quantity: ${Math.round(t.quantity)} ${t.quantityUnit ?? ""}`.trim()
        : null,
      t.weatherDelayDays
        ? `Spans a further ${t.weatherDelayDays} working day(s) the trade cannot work.`
        : null,
    ]
      .filter(Boolean)
      .join("\n");

    return `    <Task>
      <UID>${r.uid}</UID>
      <ID>${id}</ID>
      <Name>${esc(r.name)}</Name>
      <Active>1</Active>
      <Manual>0</Manual>
      <Summary>0</Summary>
      <OutlineLevel>${r.outlineLevel}</OutlineLevel>
      <Type>1</Type>
      <Milestone>${t.isMilestone ? 1 : 0}</Milestone>
      <Critical>${t.isCritical ? 1 : 0}</Critical>
      <Start>${stamp(t.plannedStartDate)}</Start>
      <Finish>${stamp(t.plannedEndDate, 17)}</Finish>
      <Duration>${duration(
        t.isMilestone ? 0 : t.durationDays,
        project.workingHoursPerDay
      )}</Duration>
      <DurationFormat>7</DurationFormat>
      <TotalSlack>${Math.round(
        t.floatDays * project.workingHoursPerDay * 60 * TENTHS_PER_MINUTE
      )}</TotalSlack>
      <FreeSlack>${Math.round(
        (t.freeFloatDays ?? 0) * project.workingHoursPerDay * 60 * TENTHS_PER_MINUTE
      )}</FreeSlack>
      <PercentComplete>${Math.round(t.progressPct ?? 0)}</PercentComplete>
      <ConstraintType>0</ConstraintType>
      <CalendarUID>1</CalendarUID>${notes ? `\n      <Notes>${esc(notes)}</Notes>` : ""}${
        preds ? `\n${preds}` : ""
      }
    </Task>`;
  });

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Project xmlns="http://schemas.microsoft.com/project">
  <SaveVersion>14</SaveVersion>
  <Name>${esc(project.code)}.xml</Name>
  <Title>${esc(project.name)}</Title>
  <ScheduleFromStart>1</ScheduleFromStart>
  <StartDate>${stamp(project.startDate)}</StartDate>
  <CalendarUID>1</CalendarUID>
  <DefaultStartTime>08:00:00</DefaultStartTime>
  <DefaultFinishTime>17:00:00</DefaultFinishTime>
  <MinutesPerDay>${project.workingHoursPerDay * 60}</MinutesPerDay>
  <MinutesPerWeek>${
    project.workingHoursPerDay * 60 * project.workingDaysPerWeek
  }</MinutesPerWeek>
  <DaysPerMonth>20</DaysPerMonth>
  <Calendars>
${calendarXml(project)}
  </Calendars>
  <Tasks>
${taskXml.join("\n")}
  </Tasks>
</Project>
`;
}

export const EXPORT_ASSUMPTIONS = [
  {
    code: "MSPDI_WORKING_DAY",
    value: "08:00 start, one hour break, finish to suit the day length",
    what: "The clock times written into the exported MS Project calendar.",
    why: "The engine counts whole working days and has no notion of shift times, but MS Project will not open a calendar without them. The day length is right; the hours of the day are invented, so a resource-levelled plan in Project may differ from ours at the margins.",
    status: ASSUMPTION_STATUS,
  },
];
