import { describe, it, expect } from "vitest";
import { METHOD_MODIFIERS, STRUCTURE_CYCLE_DAYS_PER_FLOOR } from "../constants";
import { ASTANA, PHASE_COLD_RESPONSE, coldMonthFactor } from "../weather";
import { DEFAULT_PRODUCTIVITY } from "../constants";
import { BASEMENT_WALL_CYCLE_DAYS_PER_LEVEL } from "../assumptions";
import { applyNormCoefficient, normCoefficient } from "../durationCalculator";
import { generateSchedule as generate } from "../index";
import { ENCLOSURE_TEMP_C, LOW_RISE_COEFFICIENT } from "../normative";
import type { ProjectInputs, ScheduleNode } from "../types";
import { analyseScheduleHealth } from "../scheduleHealth";
import { ENGINE_ASSUMPTIONS } from "../assumptions";
import {
  NORM_METHOD_FACTOR,
  NORMATIVE_VALUES,
  coldCureFactor,
  consentWorkingDays,
  consentProfileFor,
  preparatoryWorkingDays,
  siteCoefficient,
  SITE_COEFFICIENT,
} from "../normative";

describe("method factors agree with the norm", () => {
  // The headline defect. The engine booked load-bearing masonry at 0.85 -
  // FASTER than in-situ concrete. Табл. Б.5.1.1 puts brick and small blocks
  // at 1.125 (9-storey, 4,000 m²) and 1.10 (5-storey, 7,000 m²), and the
  // Soviet parent table at 1.00. Nothing anywhere supports 0.85.
  it("does not claim masonry is faster than reinforced concrete", () => {
    expect(
      METHOD_MODIFIERS.MASONRY_BLOCKWORK.structureDurationFactor
    ).toBeGreaterThanOrEqual(
      METHOD_MODIFIERS.REINFORCED_CONCRETE.structureDurationFactor
    );
    expect(METHOD_MODIFIERS.MASONRY_BLOCKWORK.structureDurationFactor).toBe(
      NORM_METHOD_FACTOR.MASONRY
    );
  });

  // AAC blocks in this engine mean an RC frame with AAC infill - the comment
  // on STRUCTURE_CYCLE_DAYS_PER_FLOOR says so. The frame is monolithic, so
  // the structural leg is the monolithic one; the infill is ENVELOPE.
  // Asserting that AAC_BLOCKS.structureDurationFactor === NORM_METHOD_FACTOR
  // .MONOLITHIC proves nothing: constants.ts assigns that symbol literally, so
  // the test compared a constant with itself through two imports. What is
  // worth pinning is the behaviour - an RC frame with AAC infill schedules its
  // frame like the RC frame it is, and not like masonry.
  it("treats an RC frame with AAC infill as an RC frame", () => {
    expect(METHOD_MODIFIERS.AAC_BLOCKS.structureDurationFactor).toBe(
      METHOD_MODIFIERS.REINFORCED_CONCRETE.structureDurationFactor
    );
    expect(METHOD_MODIFIERS.AAC_BLOCKS.structureDurationFactor).toBeLessThan(
      METHOD_MODIFIERS.MASONRY_BLOCKWORK.structureDurationFactor
    );
    expect(NORM_METHOD_FACTOR.MONOLITHIC).toBe(1);
  });

  // Corroborated twice over, so deliberately left alone: volumetric-block is
  // 0.40 on the norm's above-ground leg, and German EFH prefab-to-
  // conventional runs 0.64-0.77, which brackets precast at 0.65.
  it("leaves the corroborated factors where they are", () => {
    expect(METHOD_MODIFIERS.MODULAR.structureDurationFactor).toBe(0.5);
    expect(METHOD_MODIFIERS.PRECAST_CONCRETE.structureDurationFactor).toBe(0.65);
  });
});

describe("the engine keeps its own promise about traceable origins", () => {
  const codes = new Set([
    ...ENGINE_ASSUMPTIONS.map((a) => a.code),
    ...NORMATIVE_VALUES.map((n) => n.code),
  ]);

  // These two drive every structural duration in the product and lived in
  // constants.ts, registered nowhere. The file header promises that "no
  // duration may appear in a schedule without a traceable origin"; for the
  // method factors that promise was not being kept.
  it.each(["METHOD_MODIFIERS", "STRUCTURE_CYCLE_DAYS_PER_FLOOR"])(
    "registers %s",
    (code) => {
      expect(codes.has(code)).toBe(true);
    }
  );

  it("registers every method and every cycle, so none can be added silently", () => {
    const methods = Object.keys(METHOD_MODIFIERS).sort();
    expect(Object.keys(STRUCTURE_CYCLE_DAYS_PER_FLOOR).sort()).toEqual(methods);
  });
});

describe("cure time lengthens in the cold", () => {
  it("is flat in summer and roughly triples at +5 °C", () => {
    expect(coldCureFactor(20)).toBe(1);
    expect(coldCureFactor(0)).toBeGreaterThanOrEqual(2.5);
    expect(coldCureFactor(-14.5)).toBe(3);
  });
});

describe("consent is country-specific and keeps its units", () => {
  // The engine carried one global 63-calendar-day consent for Astana, Tbilisi
  // and Berlin alike - which its own comment admitted differ by months.
  it("gives the three countries three different answers", () => {
    const kz = consentWorkingDays(consentProfileFor("Kazakhstan")!, 5);
    const ge = consentWorkingDays(consentProfileFor("Georgia")!, 5);
    const de = consentWorkingDays(consentProfileFor("Germany")!, 5);
    expect(new Set([kz, ge, de]).size).toBe(3);
    expect(de).toBeGreaterThan(kz);
  });

  // Kazakh and Georgian statutory periods are quoted in WORKING days. Putting
  // them through the calendar conversion shortens them: 10 wd becomes 8.
  it("does not shrink a working-day period by converting it", () => {
    const profile = consentProfileFor("Georgia")!;
    const working = profile.legs.filter((l) => l.unit === "working");
    expect(working.length).toBe(profile.legs.length);
    // Sequential legs, so the total is their sum, unchanged by the week.
    const sum = working.reduce((n, l) => n + l.days, 0);
    expect(consentWorkingDays(profile, 5)).toBe(sum);
    expect(consentWorkingDays(profile, 6)).toBe(sum);
  });

  it("does not sum legs that run alongside each other", () => {
    const kz = consentProfileFor("Kazakhstan")!;
    const naive = kz.legs.reduce((n, l) => n + l.days, 0);
    expect(consentWorkingDays(kz, 5)).toBeLessThan(naive);
  });

  it("keeps Germany's observed figures as a bracket, never an average", () => {
    const de = consentProfileFor("Germany")!;
    expect(de.observedBracketDays).toBeDefined();
    expect(de.observedBracketDays!.low).toBe(45);
    expect(de.observedBracketDays!.high).toBe(233);
  });
});

describe("Kazakh duration coefficients", () => {
  // cl. 4.13: where several apply, only ONE may be used. Multiplying them is
  // exactly what an engine does by default.
  it("never multiplies site coefficients together", () => {
    const all = siteCoefficient({
      constrained: true,
      mountain: true,
      desert: true,
      seismic: true,
    });
    expect(all).toBe(SITE_COEFFICIENT.MOUNTAIN_MAX);
    expect(all).toBeLessThan(
      SITE_COEFFICIENT.CONSTRAINED *
        SITE_COEFFICIENT.MOUNTAIN_MAX *
        SITE_COEFFICIENT.DESERT *
        SITE_COEFFICIENT.SEISMIC
    );
  });

  it("applies the seismic coefficient Almaty actually attracts", () => {
    expect(siteCoefficient({ seismic: true })).toBe(1.05);
    expect(siteCoefficient({})).toBe(1);
  });
});

describe("the preparatory period scales with the object", () => {
  // A flat 7 working days is roughly right for a small block and wrong by a
  // factor of nine for a school: the norm gives 3 months of prep for 900
  // pupils against half a month for a 9-storey block.
  it("is far longer for a school than for a block of flats", () => {
    expect(preparatoryWorkingDays(4000, false)).toBeLessThan(
      preparatoryWorkingDays(13000, true)
    );
    // 13,000 m² is about 51.4 thousand m³ at a 4 m storey height, which is
    // the norm's 900-pupil row: 3 months of preparatory works.
    expect(preparatoryWorkingDays(13000, true)).toBeGreaterThanOrEqual(60);
  });

  // The middle band exists. An earlier version of this table collapsed the
  // 50-pupil and 300-pupil rows into one 1-month band and lost the fact that
  // 300 pupils is TWO months.
  it("has three institutional bands, not two", () => {
    const bands = new Set(
      [1000, 5000, 13000].map((a) => preparatoryWorkingDays(a, true))
    );
    expect(bands.size).toBe(3);
  });
});

describe("the winter penalty is a cure, not a surcharge", () => {
  it("stretches a concrete frame by the cure table, not a flat factor", () => {
    const frame = PHASE_COLD_RESPONSE.STRUCTURE;
    // Summer: untouched.
    expect(coldMonthFactor(20, frame)).toBe(1);
    // At +5 °C seven tenths of the cycle is cure and the cure roughly
    // triples, so the month runs at about twice its summer length - not the
    // 1.25 a flat surcharge would have charged, and not a standstill either.
    expect(coldMonthFactor(0, frame)).toBeGreaterThan(1.9);
    // Cure share pays the cure; the rest of the work pays the protection
    // factor. This asserted 0.3 + 0.7 x 3 - the non-cure 30% paying nothing -
    // which was the dead-code bug: measuresFactor was unreachable for any
    // trade with a cureShare, so a frame was charged for its slower cure and
    // nothing for the hoarding, heating and monitoring around it.
    expect(coldMonthFactor(-14.5, frame)).toBeCloseTo(
      0.7 * 3 + 0.3 * frame.measuresFactor,
      5
    );
  });

  it("lets a heated enclosure buy the cure back, but not the protection", () => {
    const frame = PHASE_COLD_RESPONSE.STRUCTURE;
    const unheated = coldMonthFactor(-14.5, frame);
    const heated = coldMonthFactor(-14.5, frame, ENCLOSURE_TEMP_C);
    // The cure is bought back in full: concrete held at the table's own
    // baseline row gains strength at the rate the cure periods assume.
    expect(heated).toBeLessThan(unheated);
    expect(heated).toBeCloseTo(0.7 * 1 + 0.3 * frame.measuresFactor, 5);
    // But the protection work is still charged - heating a frame through an
    // Astana winter is not free, it is just not a cure.
    expect(heated).toBeGreaterThan(1);
  });

  it("charges masonry a flat protection surcharge instead", () => {
    // No cure share: protection costs a surcharge, not a cure.
    const masonry = PHASE_COLD_RESPONSE.ENVELOPE;
    expect(masonry.cureShare).toBeUndefined();
    expect(coldMonthFactor(0, masonry)).toBe(masonry.measuresFactor);
  });

  // Asserting STRUCTURE_CYCLE_DAYS_PER_FLOOR.REINFORCED_CONCRETE === 10 said
  // nothing about WHERE the cure stretch is applied, which is what the test
  // was named for. The double-count it warns against - the cure charged
  // inside the floor cycle as well as in coldMonthFactor - would leave that
  // constant at 10 and still pay for the winter twice.
  //
  // The property that actually holds the line: the per-floor cycle is
  // climate-blind. The same project in Astana and with no city at all must
  // produce the same structural WORK CONTENT, with every day of difference
  // arriving through the weather allowance and none of it baked into the
  // cycle.
  it("charges the winter once, not twice", () => {
    const base = {
      totalAreaSqm: 8000,
      numberOfFloors: 9,
      numberOfUnits: 96,
      numberOfBasements: 0,
      crewSize: 4,
      crews: 4,
      productivityRates: DEFAULT_PRODUCTIVITY,
      constructionMethod: "REINFORCED_CONCRETE" as const,
      buildingType: "RESIDENTIAL_APARTMENT" as const,
      startDate: new Date("2027-04-01"),
      workingDaysPerWeek: 5,
    };

    const structureOf = (s: ReturnType<typeof generate>) =>
      s.tasks.filter((t) => t.phase === "STRUCTURE");

    const noClimate = structureOf(generate(base));
    const astana = structureOf(generate({ ...base, climate: ASTANA }));

    expect(noClimate.length).toBeGreaterThan(0);
    expect(noClimate.length).toBe(astana.length);

    // Guard against the test passing vacuously. The first version of this
    // test set a `city` field the engine does not read, so both runs were
    // climate-free and every assertion below held for nothing.
    const charged = astana.filter((t) => (t.weatherDelayDays ?? 0) > 0);
    expect(charged.length).toBeGreaterThan(0);

    // The work content is IDENTICAL. The engine deliberately keeps the
    // allowance out of durationDays so a planner sizing a gang reads the work
    // and not the waiting - which means the cycle is climate-blind, and every
    // day the winter costs has to arrive through weatherDelayDays. If the
    // cure were also applied inside the floor cycle, these would diverge.
    for (const [i, warm] of noClimate.entries()) {
      expect(astana[i].durationDays, astana[i].code).toBe(warm.durationDays);
      expect(warm.weatherDelayDays ?? 0, warm.code).toBe(0);
    }

    // And the winter announces itself in the basis, in °C, wherever charged.
    for (const t of charged) {
      expect(t.durationBasis ?? "", t.code).toMatch(/°C/);
    }
  });
});

describe("coefficients cannot overrule physics or scope", () => {
  const base: ProjectInputs = {
    totalAreaSqm: 1560,
    numberOfFloors: 2,
    numberOfUnits: 12,
    numberOfBasements: 1,
    crewSize: 4,
    crews: 1,
    productivityRates: DEFAULT_PRODUCTIVITY,
    constructionMethod: "REINFORCED_CONCRETE",
    buildingType: "RESIDENTIAL_HOUSE",
    startDate: new Date("2027-04-01"),
    workingDaysPerWeek: 5,
  };

  // Curing is chemistry. No coefficient for low-rise construction, shift
  // working or terrain makes concrete reach striking strength sooner, so the
  // coefficient scales the labour-driven duration and the cycle floor is
  // re-imposed after it. Applied the other way round it turned a 10-day
  // basement-wall cure into 7 - caught by phase1's regression test.
  it("never cuts through a curing floor", () => {
    const withCoefficients = applyNormCoefficient("FOUNDATIONS", 10, base);
    expect(withCoefficients.days).toBeLessThan(10);
    const schedule = generate({ ...base, numberOfBasements: 1 });
    const f2 = schedule.tasks.find((t) => t.code === "F2");
    expect(f2!.durationDays).toBe(BASEMENT_WALL_CYCLE_DAYS_PER_LEVEL);
  });

  // СП РК 1.03-102-2014 is Part II of the norms - non-industrial objects -
  // and cl. 9.1 sits in its housing section. A single-storey factory reads as
  // "up to four storeys" but is not what the clause governs.
  it("withholds the low-rise coefficient from an industrial building", () => {
    const house = normCoefficient(base);
    const factory = normCoefficient({
      ...base,
      buildingType: "INDUSTRIAL_WAREHOUSE",
    });
    expect(house).toBe(LOW_RISE_COEFFICIENT);
    expect(factory).toBe(1);
  });

  it("withholds it from a tower, which is what the storey test is for", () => {
    expect(normCoefficient({ ...base, numberOfFloors: 9 })).toBe(1);
  });

  // An authority's review clock does not shorten because the site went to
  // three shifts, and a window supplier's order book does not lengthen
  // because the site is in a seismic zone.
  it("leaves consent and procurement out of the coefficients", () => {
    for (const phase of ["PERMITS", "PROCUREMENT", "DESIGN"]) {
      expect(applyNormCoefficient(phase, 40, base).days).toBe(40);
    }
  });

  it("explains itself in the duration basis rather than just shortening", () => {
    const note = applyNormCoefficient("STRUCTURE", 100, {
      ...base,
      siteConditions: { seismic: true },
      shiftPattern: "THREE_SHIFT",
    }).note;
    expect(note).toMatch(/9\.1\.3/);
    expect(note).toMatch(/4\.8-4\.11/);
    expect(note).toMatch(/5\.3/);
    expect(note).toMatch(/only one such coefficient may apply/);
  });
});

describe("consent and site setup reach the schedule", () => {
  const base: ProjectInputs = {
    totalAreaSqm: 8000,
    numberOfFloors: 9,
    numberOfUnits: 96,
    numberOfBasements: 0,
    crewSize: 4,
    crews: 2,
    productivityRates: DEFAULT_PRODUCTIVITY,
    constructionMethod: "REINFORCED_CONCRETE",
    buildingType: "RESIDENTIAL_APARTMENT",
    startDate: new Date("2027-04-01"),
    workingDaysPerWeek: 5,
  };

  const permitDays = (inputs: ProjectInputs) =>
    generate(inputs).tasks.find((t) => t.code === "P1")!.durationDays;

  it("gives a Kazakh and a German project different consent periods", () => {
    const kz = permitDays({ ...base, country: "Kazakhstan" });
    const de = permitDays({ ...base, country: "Germany" });
    expect(de).toBeGreaterThan(kz);
  });

  it("still lets a stated consent period win over the country default", () => {
    expect(permitDays({ ...base, country: "Germany", permitWeeks: 2 })).toBe(10);
  });

  it("gives a school far more site setup than a block of flats", () => {
    const flats = generate(base).tasks.find((t) => t.code === "S1")!;
    const school = generate({
      ...base,
      totalAreaSqm: 13000,
      buildingType: "EDUCATION",
    }).tasks.find((t) => t.code === "S1")!;
    expect(flats.durationDays).toBeLessThan(school.durationDays);
    expect(school.durationDays).toBeGreaterThanOrEqual(60);
  });
});

describe("the sourced figures reach the reader", () => {
  // A figure nobody can see is a figure nobody can check, and a spreadsheet
  // gets forwarded to people who never opened the app.
  it("carries every sourced value with its document", () => {
    for (const n of NORMATIVE_VALUES) {
      expect(n.source.length, n.code).toBeGreaterThan(10);
      expect(n.status).toBe("SOURCED – published figure");
        expect(["NORMATIVE", "OBSERVED", "DERIVED", "PRACTICE"]).toContain(
        n.kind
      );
    }
  });

  // The distinction the whole exercise rests on. A norm says how long a
  // building should take; a statistic says how long one did. Pooling them
  // would reintroduce exactly the error that makes Destatis' 27 months
  // useless as a target.
  it("keeps normative, observed and derived apart", () => {
    const kinds = new Set(NORMATIVE_VALUES.map((n) => n.kind));
    expect(kinds.has("OBSERVED")).toBe(true);
    expect(kinds.has("NORMATIVE")).toBe(true);
    // The distinction that gets lost when everything is filed as "sourced": a
    // derived figure carries a real citation and is still not a published
    // number. The method factors and the preparatory periods are both ratios
    // and conversions this engine computed, not rows anyone printed.
    expect(kinds.has("DERIVED")).toBe(true);
    for (const n of NORMATIVE_VALUES.filter((v) => v.kind === "DERIVED")) {
      expect(n.what, n.code).toMatch(/DERIVED/);
    }
  });

  it("does not quietly relabel an assumption as a source", () => {
    const sourced = new Set(NORMATIVE_VALUES.map((n) => n.code));
    for (const a of ENGINE_ASSUMPTIONS) {
      expect(sourced.has(a.code), a.code).toBe(false);
    }
  });
});

describe("the norm's maximum technological break", () => {
  // The CPM solver has no maximum lag, so procurement or a weather deferral
  // can open a gap the norm would not accept - and an open excavation left
  // through a Kazakh winter is a real cost, not a paperwork problem.
  const node = (
    taskId: string,
    es: number,
    durationDays: number
  ): ScheduleNode => ({
    taskId,
    durationDays,
    predecessors: [],
    es,
    ef: es + durationDays,
    ls: es,
    lf: es + durationDays,
    float: 0,
    freeFloat: 0,
    isCritical: true,
    band: "CRITICAL",
  });

  const phases = new Map([
    ["F1", "FOUNDATIONS"],
    ["ST1", "STRUCTURE"],
  ]);

  const findingFor = (structureStart: number) =>
    analyseScheduleHealth({
      nodes: [node("F1", 0, 20), node("ST1", structureStart, 50)],
      phaseByCode: phases,
      workingDaysPerWeek: 5,
    }).findings.find((f) => f.check === "technological-break");

  it("says nothing about a normal handover between the two", () => {
    expect(findingFor(22)).toBeUndefined();
  });

  it("flags a gap beyond three months, and cites the clause", () => {
    // 20 + 80 working days is about 4.6 months on a five-day week.
    const finding = findingFor(100);
    expect(finding).toBeDefined();
    expect(finding!.message).toMatch(/9\.1\.5/);
    expect(finding!.taskCodes).toContain("ST1");
  });
});
