import { describe, expect, it } from "vitest";
import { ScheduleEngine } from "../index";
import { DEFAULT_PRODUCTIVITY } from "../constants";
import { selectTemplate, templateNameFor } from "../templateSelector";
import type {
  BuildingType,
  ConstructionMethod,
  GeneratedSchedule,
  ProjectInputs,
  TaskTemplate,
} from "../types";

/**
 * Phase 1, item 3 — the three method networks.
 *
 * Before this, all seven construction methods resolved to RC_RESIDENTIAL and
 * differed only by a structureDurationFactor multiplier. Precast measured the
 * same panels as both frame and envelope, modular laid blockwork by hand, and
 * every method spent 101 days on wet plaster.
 */
const reference = (over: Partial<ProjectInputs> = {}): ProjectInputs =>
  ({
    totalAreaSqm: 1560,
    numberOfFloors: 2,
    numberOfUnits: 12,
    numberOfBasements: 0,
    numberOfBuildings: 12,
    crewSize: 20,
    crews: 1,
    productivityRates: DEFAULT_PRODUCTIVITY,
    constructionMethod: "AAC_PANELS" as ConstructionMethod,
    buildingType: "RESIDENTIAL_HOUSE" as BuildingType,
    startDate: new Date("2027-03-01"),
    workingDaysPerWeek: 5,
    workingHoursPerDay: 8,
    holidays: [],
    nearCriticalThreshold: 5,
    watchThreshold: 10,
    ...over,
  }) as ProjectInputs;

const gen = (over: Partial<ProjectInputs> = {}): GeneratedSchedule =>
  new ScheduleEngine(reference(over)).generate();

const task = (s: GeneratedSchedule, code: string) =>
  s.tasks.find((t) => t.code === code);

const codes = (s: GeneratedSchedule) => s.tasks.map((t) => t.code);

const templateFor = (method: ConstructionMethod, basements = 0): TaskTemplate[] =>
  selectTemplate("RESIDENTIAL_HOUSE" as BuildingType, method, {
    numberOfBasements: basements,
    numberOfFloors: 2,
  });

// ─────────────────────────────────────────────────────────────────────
// Every network has to be internally sound
// ─────────────────────────────────────────────────────────────────────

const METHODS: ConstructionMethod[] = [
  "REINFORCED_CONCRETE",
  "AAC_PANELS",
  "PRECAST_CONCRETE",
  "MODULAR",
];

describe("every method network is wired", () => {
  // buildScheduleNodes silently drops a link whose target is absent, so a
  // mis-edited template loses logic without raising anything.
  it.each(METHODS)("%s leaves no link pointing at a missing activity", (method) => {
    for (const basements of [0, 1, 2]) {
      const tpl = templateFor(method, basements);
      const present = new Set(tpl.map((t) => t.code));
      const dangling = tpl.flatMap((t) =>
        t.predecessors
          .filter((p) => !present.has(p.code))
          .map((p) => `${p.code} -> ${t.code}`)
      );
      expect(dangling, `${method} @ ${basements} basement(s)`).toEqual([]);
    }
  });

  it.each(METHODS)("%s has no duplicate activity codes", (method) => {
    const tpl = templateFor(method);
    expect(new Set(tpl.map((t) => t.code)).size).toBe(tpl.length);
  });

  it.each(METHODS)("%s reaches practical completion", (method) => {
    const s = gen({ constructionMethod: method });
    expect(task(s, "M_COMPLETE")).toBeDefined();
    expect(s.projectDurationWorkingDays).toBeGreaterThan(0);
  });

  it.each(METHODS)("%s names its own template", (method) => {
    expect(templateNameFor("RESIDENTIAL_HOUSE" as BuildingType, method)).toBe(
      method === "REINFORCED_CONCRETE" ? "RC_RESIDENTIAL" : method
    );
  });

  // The basement fix from item 1 must survive into every derived network.
  it.each(METHODS)("%s drops basement walls when there is no basement", (method) => {
    expect(codes(gen({ constructionMethod: method }))).not.toContain("F2");
    expect(
      codes(gen({ constructionMethod: method, numberOfBasements: 1 }))
    ).toContain("F2");
  });
});

// ─────────────────────────────────────────────────────────────────────
// The three defects the networks exist to fix
// ─────────────────────────────────────────────────────────────────────

describe("the defects the method networks fix", () => {
  it("stops precast measuring the same panels as frame and envelope", () => {
    const s = gen({ constructionMethod: "PRECAST_CONCRETE" });
    expect(task(s, "EN1")).toBeUndefined();
    const st1 = task(s, "ST1")!;
    expect(st1.name).toMatch(/precast frame/i);
    // Frame area is its own quantity, not the external wall area reused.
    expect(st1.productivityCode).toBe("PRECAST_ERECT");
  });

  it("stops modular laying blockwork by hand", () => {
    const s = gen({ constructionMethod: "MODULAR", moduleCount: 48 });
    expect(task(s, "EN1")).toBeUndefined();
    for (const t of s.tasks) {
      expect(t.productivityCode, `${t.code} ${t.name}`).not.toBe("MASONRY_BLOCK");
    }
  });

  it("stops charging every method for the same wet plaster", () => {
    const rc = task(gen({ constructionMethod: "REINFORCED_CONCRETE" }), "PL1")!;
    const aac = task(gen({ constructionMethod: "AAC_PANELS" }), "PL1")!;
    const modular = task(gen({ constructionMethod: "MODULAR", moduleCount: 48 }), "PL1");

    // This anchor dropped from 90 to 60 when the Kazakh low-rise coefficient
    // landed: the fixture is a 2-storey residential house, so cl. 9.1.3's
    // x0.7 for buildings of four storeys or fewer applies to it, and 101 days
    // of render became 71. The claim this test actually makes is the ratio
    // below, which both methods carry equally and which is untouched.
    expect(rc.durationDays).toBeGreaterThan(60);
    // AAC takes a 3-5 mm skim, not 15-20 mm render.
    expect(aac.durationDays).toBeLessThan(rc.durationDays / 2);
    // Modular interiors are finished in the factory.
    expect(modular).toBeUndefined();
  });
});

// ─────────────────────────────────────────────────────────────────────
// AAC panels — load-bearing
// ─────────────────────────────────────────────────────────────────────

describe("AAC panel network", () => {
  const aac = (over: Partial<ProjectInputs> = {}) =>
    gen({ constructionMethod: "AAC_PANELS", ...over });

  it("builds walls out of panels instead of pouring a frame", () => {
    const st1 = task(aac(), "ST1")!;
    expect(st1.name).toMatch(/panel/i);
    expect(st1.productivityCode).toBe("AAC_PANEL");
    expect(st1.quantityUnit).toBe("m2");
  });

  it("has no external blockwork, because the walls are the structure", () => {
    expect(codes(aac())).not.toContain("EN1");
  });

  it("places floor panels and casts a ring beam", () => {
    const st3 = task(aac(), "ST3")!;
    expect(st3.name).toMatch(/ring beam/i);
  });

  // Panel erection is dry. The in-situ ring beam is the only wet element, so
  // the cycle is far shorter than a concrete frame's.
  it("cures only the ring beam, not every wall", () => {
    const aacCycle = task(aac({ numberOfBuildings: 1 }), "ST3")!.durationDays;
    const rcCycle = task(
      gen({ constructionMethod: "REINFORCED_CONCRETE", numberOfBuildings: 1 }),
      "ST1"
    )!.durationDays;
    expect(aacCycle).toBeLessThan(rcCycle);
  });

  it("supplies panels rather than steel and rebar", () => {
    expect(task(aac(), "PR1")!.name).toMatch(/panel/i);
  });
});

// ─────────────────────────────────────────────────────────────────────
// Precast — architectural
// ─────────────────────────────────────────────────────────────────────

describe("precast network", () => {
  const pc = (over: Partial<ProjectInputs> = {}) =>
    gen({ constructionMethod: "PRECAST_CONCRETE", ...over });

  it("approves drawings and makes moulds before anything is cast", () => {
    const s = pc();
    expect(task(s, "PR1")!.name).toMatch(/shop drawing/i);
    expect(task(s, "PR1b")!.name).toMatch(/mould/i);
    expect(task(s, "PR1c")!.name).toMatch(/casting/i);
  });

  // The whole point of precast: the off-site chain runs alongside the site
  // works rather than after them, and it is what paces the build.
  it("starts the off-site chain while the site is still working", () => {
    const s = pc();
    expect(task(s, "PR1")!.plannedStartDate.getTime()).toBeLessThan(
      task(s, "F1")!.plannedEndDate.getTime()
    );
  });

  it("puts the casting chain on the critical path", () => {
    const s = pc();
    expect(s.criticalPathCodes).toContain("PR1c");
  });

  it("cannot erect before the elements have been cast and delivered", () => {
    const s = pc();
    expect(task(s, "ST1")!.plannedStartDate.getTime()).toBeGreaterThanOrEqual(
      task(s, "PR1c")!.plannedEndDate.getTime()
    );
  });

  it("grouts and tops the frame, and that is what cures", () => {
    expect(task(pc(), "ST3")!.name).toMatch(/grout|topping/i);
  });

  it("seals joints instead of rendering a whole facade", () => {
    const fa1 = task(pc(), "FA1")!;
    const rcFa1 = task(gen({ constructionMethod: "REINFORCED_CONCRETE" }), "FA1")!;
    expect(fa1.name).toMatch(/joint|sealing/i);
    expect(fa1.durationDays).toBeLessThan(rcFa1.durationDays);
  });
});

// ─────────────────────────────────────────────────────────────────────
// Modular — in-situ cores, module count stated
// ─────────────────────────────────────────────────────────────────────

describe("modular network", () => {
  const mod = (over: Partial<ProjectInputs> = {}) =>
    gen({ constructionMethod: "MODULAR", moduleCount: 48, ...over });

  it("runs a factory stream alongside the site", () => {
    const s = mod();
    for (const c of ["MF1", "MF2", "MF3", "MF4", "MF5", "MF6"]) {
      expect(task(s, c), c).toBeDefined();
    }
  });

  it("starts the factory stream while the site is still working", () => {
    const s = mod();
    expect(task(s, "MF1")!.plannedStartDate.getTime()).toBeLessThan(
      task(s, "F1")!.plannedEndDate.getTime()
    );
  });

  // The honest answer for modular: the factory paces the job, not the site.
  it("puts the factory on the critical path", () => {
    const s = mod();
    expect(s.criticalPathCodes).toContain("MF3");
  });

  it("finishes module interiors in the factory, not on site", () => {
    const s = mod();
    for (const c of ["PA1", "PL1", "SC1", "FN1", "FN2", "FN4"]) {
      expect(task(s, c), `${c} should be factory work`).toBeUndefined();
    }
    expect(task(s, "MF4")!.name).toMatch(/fit-out/i);
  });

  it("sets modules by crane, driven by how many there are", () => {
    const few = task(mod({ moduleCount: 12 }), "ST1")!;
    const many = task(mod({ moduleCount: 48 }), "ST1")!;
    expect(few.name).toMatch(/module setting/i);
    expect(many.durationDays).toBeGreaterThan(few.durationDays);
  });

  // The point most modular programmes get wrong: the cores are in-situ RC and
  // modular does not remove their curing cycle.
  it("waits for in-situ cores before setting modules", () => {
    const s = mod({ numberOfFloors: 8 });
    const core = task(s, "CORE1")!;
    expect(core.name).toMatch(/core/i);
    expect(task(s, "ST1")!.plannedStartDate.getTime()).toBeGreaterThanOrEqual(
      core.plannedEndDate.getTime()
    );
  });

  // A two-storey modular house has its stair inside a module. Charging it for
  // a cast lift core invented 240 days of structure that does not exist.
  it("has no in-situ core on low-rise housing", () => {
    expect(task(mod({ numberOfFloors: 2 }), "CORE1")).toBeUndefined();
    expect(task(mod({ numberOfFloors: 8 }), "CORE1")).toBeDefined();
  });

  it("keeps the core curing cycle when there is a core", () => {
    // Cast in place, so modular does not remove the reinforced-concrete cycle.
    const core = task(mod({ numberOfFloors: 8, numberOfBuildings: 1 }), "CORE1")!;
    expect(core.durationDays).toBe(80); // 8 floors x 10 day RC cycle
    expect(core.durationBasis).toMatch(/core cycle/i);
  });

  it("connects and seals between modules to become watertight", () => {
    const s = mod();
    expect(task(s, "ST3")!.name).toMatch(/connection/i);
    expect(task(s, "ST4")!.name).toMatch(/seal|weatherproof/i);
  });

  it("falls back to one module per unit when none is stated", () => {
    const s = gen({ constructionMethod: "MODULAR" });
    expect(task(s, "ST1")!.quantity).toBe(12);
  });
});

describe("precast finishes", () => {
  // The third defect, for precast: the frame arrives with a flat finished
  // face, so only the partitions built on site take wet plaster.
  it("plasters the partitions and skims the precast", () => {
    const s = gen({ constructionMethod: "PRECAST_CONCRETE" });
    const pl1 = task(s, "PL1")!;
    const pl2 = task(s, "PL2")!;
    expect(pl1.name).toMatch(/partition/i);
    expect(pl2.name).toMatch(/skim/i);
    expect(pl1.productivityCode).toBe("PLASTER");
    expect(pl2.productivityCode).toBe("AAC_SKIM");

    const rcPlaster = task(gen({ constructionMethod: "REINFORCED_CONCRETE" }), "PL1")!;
    expect(pl1.durationDays + pl2.durationDays).toBeLessThan(rcPlaster.durationDays);
  });

  it("measures each surface once", () => {
    const s = gen({ constructionMethod: "PRECAST_CONCRETE" });
    const rc = task(gen({ constructionMethod: "REINFORCED_CONCRETE" }), "PL1")!;
    const split = task(s, "PL1")!.quantity! + task(s, "PL2")!.quantity!;
    expect(split).toBe(rc.quantity);
  });
});
