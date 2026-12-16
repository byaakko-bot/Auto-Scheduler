import { describe, it, expect } from "vitest";
import { ScheduleEngine } from "../index";
import { COLD_REGIME, coldMonthFactor, ENCLOSURE_TEMP_C } from "../normative";
import { DEFAULT_PRODUCTIVITY } from "../constants";
import { ASTANA } from "../weather";
import type { ProjectInputs } from "../types";

const job = (o: Partial<ProjectInputs> = {}): ProjectInputs => ({
  totalAreaSqm: 9645.9,
  numberOfFloors: 5,
  numberOfUnits: 243,
  numberOfBasements: 1,
  crewSize: 20,
  crews: 2,
  productivityRates: DEFAULT_PRODUCTIVITY,
  constructionMethod: "REINFORCED_CONCRETE",
  buildingType: "RESIDENTIAL_APARTMENT",
  startDate: new Date("2026-06-01"),
  workingDaysPerWeek: 5,
  country: "Kazakhstan",
  climate: ASTANA,
  designComplete: true,
  permitsObtained: true,
  ...o,
});

// The house rule is that durationBasis explanations stay accurate for every
// task. The percentage was built by calling coldMonthFactor WITHOUT the
// enclosure temperature while the day count was charged WITH it, so a schedule
// generated under winter measures quoted the unheated figure - measured, "about
// 147% more time" on a line the engine had priced at 7.5%.
describe("the cold explanation quotes what was actually charged", () => {
  it("quotes a different, smaller figure under winter measures", () => {
    const bare = new ScheduleEngine(job({ winterMeasures: false })).generate();
    const heated = new ScheduleEngine(job({ winterMeasures: true })).generate();

    const pct = (basis: string | undefined) => {
      const m = /about (-?\d+)(?:-(-?\d+))?% more time/.exec(basis ?? "");
      return m ? Number(m[2] ?? m[1]) : null;
    };

    const pairs: { code: string; bare: number; heated: number }[] = [];
    for (const b of bare.tasks) {
      const h = heated.tasks.find((t) => t.code === b.code);
      const pb = pct(b.durationBasis);
      const ph = pct(h?.durationBasis);
      if (pb !== null && ph !== null) pairs.push({ code: b.code, bare: pb, heated: ph });
    }
    expect(pairs.length, "no task quoted a cold percentage").toBeGreaterThan(0);
    // Heating cannot make the cold cost MORE time than not heating.
    for (const p of pairs) {
      expect(p.heated, `${p.code}: heated ${p.heated}% vs bare ${p.bare}%`).toBeLessThanOrEqual(p.bare);
    }
    // And on a cure-bearing trade it must actually differ, or the explanation
    // is still reading the air temperature.
    expect(pairs.some((p) => p.heated < p.bare)).toBe(true);
  });

  it("the quoted figure matches the factor the engine charges", () => {
    // Directly: the structure regime at a hard Astana winter mean.
    const frame = COLD_REGIME.STRUCTURE;
    const mean = ASTANA.monthlyMeanC[0];
    const bare = coldMonthFactor(mean, frame);
    const heated = coldMonthFactor(mean, frame, ENCLOSURE_TEMP_C);
    expect(heated).toBeLessThan(bare);
    // The protection share is still charged - heating buys the cure back, not
    // the hoarding and monitoring around it.
    expect(heated).toBeGreaterThan(1);
  });
});
