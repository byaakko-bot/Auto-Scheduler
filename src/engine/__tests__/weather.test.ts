import { describe, expect, it } from "vitest";
import { ScheduleEngine } from "../index";
import { DEFAULT_PRODUCTIVITY } from "../constants";
import {
  ASTANA,
  blockedMonths,
  PHASE_COLD_RESPONSE,
  holidaysForCountry,
  kazakhstanHolidays,
  minTempFor,
} from "../weather";
import type {
  BuildingType,
  ConstructionMethod,
  GeneratedSchedule,
  ProjectInputs,
} from "../types";

/**
 * Phase 1, item 6 — seasons and statutory holidays.
 *
 * Before this, a project starting in January and one starting in May came out
 * the same length, in a city where the ground is frozen for five months and
 * concrete cannot be poured. PublicHoliday rows were read in two places and
 * written by nothing.
 */
const base = (over: Partial<ProjectInputs> = {}): ProjectInputs =>
  ({
    totalAreaSqm: 1560,
    numberOfFloors: 2,
    numberOfUnits: 12,
    numberOfBasements: 0,
    numberOfBuildings: 12,
    crewSize: 20,
    crews: 1,
    productivityRates: DEFAULT_PRODUCTIVITY,
    constructionMethod: "REINFORCED_CONCRETE" as ConstructionMethod,
    buildingType: "RESIDENTIAL_HOUSE" as BuildingType,
    startDate: new Date("2027-03-01"),
    workingDaysPerWeek: 5,
    workingHoursPerDay: 8,
    holidays: [],
    ...over,
  }) as ProjectInputs;

const gen = (over: Partial<ProjectInputs> = {}): GeneratedSchedule =>
  new ScheduleEngine(base(over)).generate();

const task = (s: GeneratedSchedule, code: string) =>
  s.tasks.find((t) => t.code === code);

describe("weather is opt-in", () => {
  // The guard: a project that states no climate must schedule exactly as it
  // did before item 6 existed. Every other test in the suite relies on this.
  it("changes nothing when no climate is stated", () => {
    const plain = gen();
    const same = gen({ climate: undefined });
    expect(same.projectDurationWorkingDays).toBe(plain.projectDurationWorkingDays);
    expect(same.tasks.map((t) => `${t.code}:${t.durationDays}`)).toEqual(
      plain.tasks.map((t) => `${t.code}:${t.durationDays}`)
    );
  });

  it("lengthens the programme once Astana's winter is modelled", () => {
    expect(gen({ climate: ASTANA }).projectDurationWorkingDays).toBeGreaterThan(
      gen().projectDurationWorkingDays
    );
  });
});

describe("Astana's working season", () => {
  it("shuts concrete and mortar out of November to March", () => {
    expect(blockedMonths(5, ASTANA)).toEqual([0, 1, 2, 10, 11]);
  });

  it("shuts earthworks out of the hard-frozen months only", () => {
    // Frozen ground, not curing: a lower threshold and a shorter stoppage.
    // November joined this list when the climate array was replaced with the
    // verified station figures: the mean is -5.2 °C, not the -5.0 that was
    // typed in before, and the threshold is a strict <. A month decided by a
    // rounding choice is exactly what sourcing the array was meant to stop.
    expect(blockedMonths(-5, ASTANA)).toEqual([0, 1, 2, 10, 11]);
  });

  it("lets a dry frame carry on through the winter", () => {
    expect(blockedMonths(-20, ASTANA)).toEqual([]);
  });

  it("costs a concrete frame more winter than a panel one", () => {
    const concrete = gen({
      climate: ASTANA,
      constructionMethod: "REINFORCED_CONCRETE" as ConstructionMethod,
    });
    const panels = gen({
      climate: ASTANA,
      constructionMethod: "AAC_PANELS" as ConstructionMethod,
    });
    const winterOn = (s: GeneratedSchedule, code: string) =>
      (task(s, code)?.weatherDelayDays ?? 0) > 0;

    expect(winterOn(concrete, "ST1")).toBe(true);
    expect(winterOn(panels, "ST1")).toBe(false);
  });

  it("leaves internal trades alone, because they are under cover", () => {
    const withWeather = gen({ climate: ASTANA });
    const without = gen();
    for (const code of ["PA1", "PL1", "SC1", "FN2", "FN5"]) {
      const a = task(withWeather, code);
      const b = task(without, code);
      if (a && b) expect(a.durationDays, code).toBe(b.durationDays);
    }
  });

  it("explains the allowance instead of just adding days", () => {
    // Which activity catches the winter depends on the dates, so this asks
    // the schedule rather than guessing a code.
    const affected = gen({ climate: ASTANA }).tasks.filter(
      (t) => (t.weatherDelayDays ?? 0) > 0
    );
    expect(affected.length).toBeGreaterThan(0);

    for (const t of affected) {
      expect(t.durationBasis, t.code).toMatch(/spans a further \d+ working day\(s\)/);
      expect(t.durationBasis, t.code).toMatch(/Astana/);
      expect(t.durationBasis, t.code).toMatch(/°C/);
      // The rate or formula reasoning survives, and so does the work content.
      expect(t.durationBasis, t.code).toMatch(/Work content is unchanged/);
    }
  });

  // The point of keeping the two apart. A frame interrupted by winter is
  // still twenty days of pouring, and the recovery route sizes a crew by
  // dividing quantity by duration — fold the shutdown in and it derives a
  // gang of nearly nobody.
  it("keeps the work content out of the weather delay", () => {
    const withWeather = gen({ climate: ASTANA });
    const without = gen();
    for (const t of withWeather.tasks) {
      const plain = task(without, t.code);
      if (plain) expect(t.durationDays, t.code).toBe(plain.durationDays);
    }
    const delayed = withWeather.tasks.filter((t) => (t.weatherDelayDays ?? 0) > 0);
    expect(delayed.length).toBeGreaterThan(0);
  });

  it("straddles the shutdown when an activity is too long to fit a season", () => {
    // Deferral handles anything that can wait for a clear window, so what is
    // left is the case it cannot fix: an activity whose own work content is
    // longer than the season it starts in. A 60-day frame begun in September
    // genuinely stops in November and resumes in May.
    // Twelve houses give the structure 240 days of work content, which no
    // seven-month season can hold however well it is timed - so this is the
    // residue deferral cannot remove, rather than a badly chosen start.
    const worst = gen({
      climate: ASTANA,
      startDate: new Date("2027-04-01"),
    }).tasks
      .filter((t) => (t.weatherDelayDays ?? 0) > 20)
      .sort((a, b) => (b.weatherDelayDays ?? 0) - (a.weatherDelayDays ?? 0))[0];

    expect(worst).toBeDefined();
    // The dates straddle the shutdown even though the work content does not.
    const spanDays =
      (worst!.plannedEndDate.getTime() - worst!.plannedStartDate.getTime()) /
      86_400_000;
    expect(spanDays).toBeGreaterThan(worst!.durationDays);
  });

  it("charges a winter start more than a spring one - on the finish date", () => {
    const spring = gen({ climate: ASTANA, startDate: new Date("2027-04-01") });
    const autumn = gen({ climate: ASTANA, startDate: new Date("2027-09-01") });

    // The finish date is the figure a planner is held to, and a September
    // start finishes later. Working days do NOT show this, and asserting on
    // them is how this test came to say the opposite: duration is elapsed
    // working days from each project's own start, so the September job counts
    // none of the autumn it spends waiting and reports the shorter programme
    // while handing over three months later.
    expect(autumn.projectEndDate.getTime()).toBeGreaterThan(
      spring.projectEndDate.getTime()
    );
    // There is deliberately NO assertion ordering the two working-day totals,
    // and that is a correction of this test rather than a gap in it.
    //
    // The assertion was "<" under the old deferral model, was flipped to ">"
    // when the model started stretching instead, and would have to flip back
    // now that the cure applies from +15 °C rather than +5 °C. A number that
    // has to be re-flipped every time the model changes was never testing a
    // property; it was recording whichever way the code happened to run.
    //
    // Under a stretch model the working-day total is not monotonic in the
    // start date: it depends on which activities land in which months, and a
    // spring start can easily spend more of its structural work in the cold
    // than an autumn one. The finish date asserted above IS monotonic, is
    // what a planner is held to, and is the claim this test makes.
    //
    // What is still worth pinning is that neither start is absurd.
    for (const s of [spring, autumn]) {
      expect(s.projectDurationWorkingDays).toBeGreaterThan(0);
      expect(s.projectDurationWorkingDays).toBeLessThan(
        Math.min(spring.projectDurationWorkingDays, autumn.projectDurationWorkingDays) * 1.5
      );
    }
  });

  it("reports how much of the programme is weather", () => {
    const s = gen({ climate: ASTANA, startDate: new Date("2027-04-01") });
    expect(s.weather).toBeDefined();
    expect(s.weather!.deferredTasks).toBeGreaterThan(0);
    // A figure nobody can see is a figure nobody can check.
    expect(s.weather!.lostWorkingDays).toBeGreaterThan(0);
    expect(s.weather!.worstTaskCode).toBeTruthy();
  });

  it("reports no weather cost when no climate is given", () => {
    const s = gen({ climate: undefined });
    expect(s.weather?.deferredTasks ?? 0).toBe(0);
    expect(s.weather?.lostWorkingDays ?? 0).toBe(0);
  });

  it("settles rather than growing without limit", () => {
    // Allowances feed back into the dates, so this has to converge.
    const s = gen({ climate: ASTANA });
    expect(Number.isFinite(s.projectDurationWorkingDays)).toBe(true);
    expect(s.projectDurationWorkingDays).toBeLessThan(5000);
  });
});

describe("thresholds by trade", () => {
  // `minTempFor` now reports the temperature at which a trade STOPS, not the
  // one at which winter measures begin. Most trades have no such temperature,
  // and that absence is the correction: three independent systems - VDZ B 21,
  // ACI 306R-16 and МДС 12-48.2009 - describe +5 °C as the point where
  // heating and enclosure start, not where work ends.
  it.each([
    // The only genuine numeric floor in the whole body of evidence: masonry
    // units are not laid below 20 °F. TMS 602 via IMI Table 1.
    ["ENVELOPE", -6.7],
    // Bitumen thick coatings state a minimum application temperature, and
    // some products go to +1 °C. The one trade whose stop is real.
    ["ROOF", 1],
    // Both still assumptions, and both deliberately left at the value they
    // always had rather than loosened on an absence of evidence.
    ["FACADE", 5],
    ["EXTERNAL_WORKS", 5],
    ["EARTHWORKS", -5],
  ])("stops %s below %s °C", (phase, expected) => {
    expect(minTempFor("X1", phase as string, false)).toBe(expected);
  });

  it.each(["FOUNDATIONS", "STRUCTURE"])(
    "does not stop %s at any temperature - concrete works under measures",
    (phase) => {
      expect(minTempFor("X1", phase, false)).toBeNull();
      expect(PHASE_COLD_RESPONSE[phase].measuresBelowC).toBe(5);
      expect(PHASE_COLD_RESPONSE[phase].measuresFactor).toBeGreaterThan(1);
    }
  );

  it.each(["PARTITIONS", "PLASTERING", "FINISHING", "MEP_ROUGH", "HANDOVER"])(
    "does not stop %s at all",
    (phase) => {
      expect(minTempFor("X1", phase, false)).toBeNull();
    }
  );

  it("treats a cast basement wall as wet even in a dry network", () => {
    // F2 is in-situ reinforced concrete whatever the frame above it is, so it
    // takes its phase's regime - which, like all concrete now, has no stop
    // temperature at all. It used to return +5 here, and that +5 was being
    // read as a hard STOP once thresholds became regimes, so basement walls
    // in a precast or modular job silently lost their whole winter.
    expect(minTempFor("F2", "FOUNDATIONS", true)).toBe(
      minTempFor("F2", "FOUNDATIONS", false)
    );
    expect(minTempFor("F2", "FOUNDATIONS", true)).toBeNull();
    expect(minTempFor("ST1", "STRUCTURE", true)).toBe(-20);
  });
});

describe("Kazakhstan public holidays", () => {
  it("covers the fixed dates for a year", () => {
    const days = kazakhstanHolidays(2027, 2027);
    const iso = days.map((d) => d.date.toISOString().slice(0, 10));
    for (const d of [
      "2027-01-01",
      "2027-01-07",
      "2027-03-21",
      "2027-03-22",
      "2027-03-23",
      "2027-05-09",
      "2027-07-06",
      "2027-10-25",
      "2027-12-16",
    ]) {
      expect(iso, d).toContain(d);
    }
  });

  it("spans every year a long project touches", () => {
    const days = kazakhstanHolidays(2027, 2029);
    expect(new Set(days.map((d) => d.date.getUTCFullYear()))).toEqual(
      new Set([2027, 2028, 2029])
    );
  });

  it("supplies nothing for a country it does not know", () => {
    expect(holidaysForCountry("Kazakhstan", 2027, 2027).length).toBeGreaterThan(0);
    expect(holidaysForCountry("Germany", 2027, 2027)).toEqual([]);
  });

  it("pushes the finish out, because holidays are not working days", () => {
    const withHolidays = gen({
      holidays: kazakhstanHolidays(2027, 2031).map((h) => h.date),
    });
    expect(withHolidays.projectEndDate.getTime()).toBeGreaterThan(
      gen().projectEndDate.getTime()
    );
  });
});
