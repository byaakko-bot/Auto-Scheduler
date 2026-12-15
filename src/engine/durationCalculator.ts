import { bindingFor } from "./activityRates";
import {
  BASEMENT_WALL_CYCLE_DAYS_PER_LEVEL,
  CALENDAR_DAY_PERIODS,
  CALENDAR_PERIOD_LABELS,
  DEFAULT_PERMIT_WEEKS,
  calendarDaysToWorkingDays,
  calendarWeeksToWorkingDays,
  workingDaysInWeek,
} from "./assumptions";
import {
  CYCLE_RULES,
  METHOD_MODIFIERS,
  STRUCTURE_CYCLE_DAYS_PER_FLOOR,
  cycleFloorDays,
  cycleSequences,
  type CycleGeometry,
} from "./constants";
import {
  LOW_RISE_COEFFICIENT,
  LOW_RISE_MAX_FLOORS,
  SHIFT_COEFFICIENT,
  consentProfileFor,
  consentWorkingDays,
  preparatoryWorkingDays,
  siteCoefficient,
} from "./normative";
import { buildRateLookup, durationFor } from "./productivity";
import type { TemplateName } from "./templateSelector";
import { takeoff } from "./quantities";
import type {
  DurationFormula,
  ProjectInputs,
  TaskTemplate,
  TaskWithDuration,
} from "./types";

// Crew size factor: more crew = faster, with diminishing returns (capped at 2x).
function crewSizeFactor(crewSize: number, discipline: string): number {
  const baseCrews: Record<string, number> = {
    EARTH: 2,
    STRUCTURE: 3,
    MEP: 4,
    FINISH: 6,
  };
  const base = baseCrews[discipline] ?? 4;
  return Math.min(1 + (crewSize - base) * 0.12, 2.0);
}

// Rough perimeter estimate from a single floor's area (assumes square footprint).
function perimeter(totalAreaSqm: number, numberOfFloors: number): number {
  const floorArea = totalAreaSqm / Math.max(numberOfFloors, 1);
  const side = Math.sqrt(Math.max(floorArea, 1));
  return side * 4;
}

/**
 * Which phases the Kazakh duration coefficients act on.
 *
 * The norm applies its coefficients to a whole tabulated duration. This
 * engine derives duration from quantities instead, so the coefficients are
 * applied to the physical site work they describe and withheld from the legs
 * they say nothing about: an authority's review clock does not shorten
 * because the site went to three shifts, and a window supplier's order book
 * does not lengthen because the site is in a seismic zone.
 */
const NORM_COEFFICIENT_PHASES = new Set([
  "SITE_PREP",
  "EARTHWORKS",
  "FOUNDATIONS",
  "STRUCTURE",
  "ENVELOPE",
  "ROOF",
  "FACADE",
  "WINDOWS_DOORS",
  "MEP_ROUGH",
  "PARTITIONS",
  "PLASTERING",
  "SCREED_FLOORS",
  "FINISHING",
  "EXTERNAL_WORKS",
]);

/**
 * The norm's duration coefficients for this project, as one multiplier.
 *
 * Low-rise and shift are independent levers. The site, terrain and seismic
 * group is NOT a product: cl. 4.13 permits exactly one of them, which
 * `siteCoefficient` enforces by taking the largest that applies.
 */
export function normCoefficient(inputs: ProjectInputs): number {
  const lowRise = qualifiesForLowRise(inputs) ? LOW_RISE_COEFFICIENT : 1;
  const site = siteCoefficient(inputs.siteConditions ?? {});
  const shift = SHIFT_COEFFICIENT[inputs.shiftPattern ?? "BASELINE"];
  return lowRise * site * shift;
}

/**
 * Whether the low-rise coefficient applies: residential, four storeys or
 * fewer. The building-type test is not optional - see LOW_RISE_COEFFICIENT.
 */
function qualifiesForLowRise(inputs: ProjectInputs): boolean {
  const residential =
    inputs.buildingType === "RESIDENTIAL_APARTMENT" ||
    inputs.buildingType === "RESIDENTIAL_HOUSE";
  // normStoreys, not numberOfFloors: per-location scheduling sets the latter
  // to 1 on every per-floor copy of a stack.
  const storeys = inputs.normStoreys ?? inputs.numberOfFloors;
  return residential && storeys <= LOW_RISE_MAX_FLOORS;
}

/**
 * Applies the norm's duration coefficients to an on-site activity.
 *
 * Returns the adjusted duration and a sentence explaining it, or the duration
 * untouched where no coefficient applies. The explanation matters as much as
 * the number: a planner handed a programme 30% shorter than they expected
 * needs to see that it is the low-rise coefficient and not a guess.
 */
export function applyNormCoefficient(
  phase: string,
  days: number,
  inputs: ProjectInputs
): { days: number; note: string } {
  if (!NORM_COEFFICIENT_PHASES.has(phase)) return { days, note: "" };
  const factor = normCoefficient(inputs);
  if (factor === 1) return { days, note: "" };

  const parts: string[] = [];
  if (qualifiesForLowRise(inputs)) {
    parts.push(
      `x${LOW_RISE_COEFFICIENT} for a building of ${
        inputs.normStoreys ?? inputs.numberOfFloors
      } ` +
        `storeys (СП РК 1.03-102-2014* cl. 9.1.3)`
    );
  }
  const site = siteCoefficient(inputs.siteConditions ?? {});
  if (site !== 1) {
    parts.push(
      `x${site} for site and terrain conditions (СП РК 1.03-101-2013* ` +
        `cl. 4.8-4.11; only one such coefficient may apply)`
    );
  }
  const shift = SHIFT_COEFFICIENT[inputs.shiftPattern ?? "BASELINE"];
  if (shift !== 1) {
    parts.push(
      `x${shift} for ${
        inputs.shiftPattern === "THREE_SHIFT" ? "three" : "two"
      }-shift working (СН РК 1.03-01-2023 cl. 5.3; the baseline already ` +
        `assumes two shifts on main machines)`
    );
  }

  return {
    days: Math.max(1, Math.round(days * factor)),
    note: ` Normative coefficients: ${parts.join(", ")}.`,
  };
}

/** Whether this building type is an institutional object for the norm. */
function isInstitutional(inputs: ProjectInputs): boolean {
  return (
    inputs.buildingType === "EDUCATION" || inputs.buildingType === "HEALTHCARE"
  );
}

function computeDuration(
  formula: DurationFormula,
  inputs: ProjectInputs,
  template: TaskTemplate
): number {
  const { totalAreaSqm, numberOfFloors, numberOfUnits, crewSize } = inputs;
  const pr = inputs.productivityRates;
  const structureFactor =
    METHOD_MODIFIERS[inputs.constructionMethod]?.structureDurationFactor ?? 1;

  switch (formula) {
    case "SCHEMATIC_DESIGN":
      return numberOfFloors <= 4 ? 30 : numberOfFloors <= 10 ? 45 : 60;

    case "DETAILED_DESIGN":
      return Math.round(totalAreaSqm / 500) + 30;

    case "MEP_DESIGN":
      return Math.round(totalAreaSqm / 600) + 20;

    case "INTERIOR_DESIGN":
      return Math.round(totalAreaSqm / 500) + 20;

    // An authority's review clock runs on calendar time: it does not stop
    // because the site is closed at the weekend. Multiplying weeks by seven
    // and handing that to the solver as a working-day count turned a six-week
    // consent into eight and a half calendar weeks on a five-day week.
    // A stated consent period always wins. Otherwise the country's own
    // statutory stack is used where one is known, and only then the global
    // placeholder. Kazakh and Georgian periods are quoted in WORKING days and
    // are taken as such; putting them through the calendar conversion would
    // shorten them, which is the wrong direction for a statutory minimum.
    case "PERMIT_APPROVAL": {
      if (inputs.permitWeeks !== undefined) {
        return calendarWeeksToWorkingDays(
          inputs.permitWeeks,
          workingDaysInWeek(inputs)
        );
      }
      const profile = consentProfileFor(inputs.country);
      if (profile) {
        return consentWorkingDays(profile, workingDaysInWeek(inputs));
      }
      return calendarWeeksToWorkingDays(
        DEFAULT_PERMIT_WEEKS,
        workingDaysInWeek(inputs)
      );
    }

    // Same reasoning as the planning consent above: a review clock and a
    // supplier's order book both run on calendar days, so the stated period is
    // converted through the working week rather than taken as site days.
    case "BUILDING_PERMIT":
    case "PROCUREMENT_STRUCTURE":
    case "PROCUREMENT_MEP":
    case "PROCUREMENT_WINDOWS":
      return calendarDaysToWorkingDays(
        CALENDAR_DAY_PERIODS[formula],
        workingDaysInWeek(inputs)
      );

    // Scaled by the object instead of a flat week. The norm's tabulated
    // preparatory periods run from half a month for a 9-storey block to three
    // months for a 900-pupil school: a flat 7 days was roughly right for the
    // former and wrong by a factor of nine for the latter.
    case "SITE_SETUP":
      return preparatoryWorkingDays(totalAreaSqm, isInstitutional(inputs));

    case "EARTHWORKS": {
      const excavationVol =
        totalAreaSqm * 1.5 * Math.max(inputs.numberOfBasements, 1);
      return Math.ceil(excavationVol / (150 * crewSizeFactor(crewSize, "EARTH")));
    }

    case "FOUNDATIONS": {
      const foundationConcreteM3 = totalAreaSqm * 0.35;
      return Math.ceil(foundationConcreteM3 / pr.foundationM3PerDay);
    }

    // Only reached if the RC walling rate is missing from the library, in
    // which case the activity is flagged "productivity not configured". Still
    // scaled by level, so the fallback is at least not flat.
    case "BASEMENT_WALLS":
      return (
        Math.max(14, Math.round(21 * structureFactor)) *
        Math.max(inputs.numberOfBasements, 1)
      );

    case "WATERPROOFING":
      return 10;

    case "STRUCTURE_PER_FLOOR":
      return Math.ceil(
        (pr.structureFloorDays * structureFactor) /
          crewSizeFactor(crewSize, "STRUCTURE")
      );

    case "TOTAL_STRUCTURE": {
      const perFloor = Math.ceil(
        (pr.structureFloorDays * structureFactor) /
          crewSizeFactor(crewSize, "STRUCTURE")
      );
      return numberOfFloors * perFloor;
    }

    case "ROOF_SLAB":
      return 10;

    case "EXTERNAL_WALLS": {
      const extWallArea =
        perimeter(totalAreaSqm, numberOfFloors) * numberOfFloors * 2.8;
      return Math.ceil(
        extWallArea / (pr.masonryM2PerDay * Math.max(crewSize / 4, 1))
      );
    }

    case "ROOF": {
      const roofArea = (totalAreaSqm / Math.max(numberOfFloors, 1)) * 1.15;
      return Math.ceil(roofArea / 80);
    }

    case "FACADE": {
      const facadeArea =
        perimeter(totalAreaSqm, numberOfFloors) * numberOfFloors * 2.8;
      return Math.ceil(facadeArea / 50);
    }

    case "WINDOWS_DOORS":
      return Math.max(14, Math.round(numberOfFloors * 3.5));

    case "MEP_ROUGH_IN":
      return numberOfFloors * pr.mepRoughInDaysPerFloor;

    case "INTERNAL_PARTITIONS": {
      const partitionArea = totalAreaSqm * 0.6;
      return Math.ceil(
        partitionArea / (pr.masonryM2PerDay * Math.max(crewSize / 3, 1))
      );
    }

    case "PLASTERING": {
      const plasterArea = totalAreaSqm * 2.5;
      return Math.ceil(
        plasterArea / (pr.plasteringM2PerDay * Math.max(crewSize / 4, 1))
      );
    }

    case "SCREED_FLOORS":
      return Math.ceil(
        totalAreaSqm / (pr.flooringM2PerDay * Math.max(crewSize / 4, 1))
      );

    case "FINISHING":
      return Math.ceil(totalAreaSqm / 15) + Math.max(numberOfUnits, 1) * 3;

    case "PAINTING": {
      const paintArea = totalAreaSqm * 2.5;
      return Math.ceil(
        paintArea / (pr.paintingM2PerDay * Math.max(crewSize / 4, 1))
      );
    }

    case "EXTERNAL_WORKS":
      return Math.max(14, Math.round(totalAreaSqm / 200));

    case "INSPECTION":
      return 5;

    case "COMMISSIONING":
      return Math.max(14, numberOfFloors * 2);

    case "HANDOVER":
      return 7;

    case "FIXED":
    default:
      return template.defaultDays ?? 14;
  }
}

// Quantity associated with a task (for display / productivity context).
function computeQuantity(
  template: TaskTemplate,
  inputs: ProjectInputs
): number | undefined {
  const { totalAreaSqm, numberOfFloors } = inputs;
  switch (template.durationFormula) {
    case "EARTHWORKS":
      return Math.round(totalAreaSqm * 1.5 * Math.max(inputs.numberOfBasements, 1));
    case "BASEMENT_WALLS":
      return Math.round(
        perimeter(totalAreaSqm, numberOfFloors) * 3.5 * inputs.numberOfBasements
      );
    case "FOUNDATIONS":
      return Math.round(totalAreaSqm * 0.35);
    case "EXTERNAL_WALLS":
    case "FACADE":
      return Math.round(perimeter(totalAreaSqm, numberOfFloors) * numberOfFloors * 2.8);
    case "ROOF":
      return Math.round((totalAreaSqm / Math.max(numberOfFloors, 1)) * 1.15);
    case "INTERNAL_PARTITIONS":
      return Math.round(totalAreaSqm * 0.6);
    case "PLASTERING":
    case "PAINTING":
      return Math.round(totalAreaSqm * 2.5);
    case "SCREED_FLOORS":
      return Math.round(totalAreaSqm);
    case "TOTAL_STRUCTURE":
      return numberOfFloors;
    default:
      return undefined;
  }
}



/**
 * Phases the project declares finished before day one. Their activities stay
 * in the WBS as a record and keep their logic, but consume no time — so the
 * programme starts with the first activity that has not already happened.
 */
function isAlreadyComplete(phase: string, inputs: ProjectInputs): boolean {
  if (phase === "DESIGN") return inputs.designComplete === true;
  if (phase === "PERMITS") return inputs.permitsObtained === true;
  if (phase === "PROCUREMENT") return inputs.procurementPlaced === true;
  return false;
}

function titleCasePhase(phase: string): string {
  return phase.charAt(0) + phase.slice(1).toLowerCase().replace(/_/g, " ");
}

/** Which activity network the durations are being resolved for. */
export interface DurationContext {
  templateName: TemplateName;
}

/**
 * Explains a duration that a curing cycle governs rather than labour.
 *
 * The two cycles are not the same thing and must not claim to be: the frame
 * goes up floor by floor on the superstructure method's cycle, the basement
 * goes down level by level on a reinforced-concrete lift cycle regardless of
 * what the frame above is made of.
 */
/**
 * Names the cycle that governs a duration, in the terms of the network it
 * belongs to.
 *
 * The cycles are not interchangeable and must not claim to be: a concrete
 * frame cures floor by floor, an AAC wall is dry and only its ring beam
 * cures, a precast element arrives cured and only its topping does not, and a
 * modular core keeps the full reinforced-concrete cycle whatever the modules
 * above it are made of.
 */
const CYCLE_WORDING: Record<string, { what: string; why: string }> = {
  BASEMENT: {
    what: "reinforced-concrete lift cycle",
    why: "each lift must cure before the formwork is struck and the next is set",
  },
  RING_BEAM: {
    what: "in-situ ring beam cycle",
    why: "panels erect dry, but the ring beam tying each floor must cure before the floor above is loaded",
  },
  TOPPING: {
    what: "structural topping cycle",
    why: "the elements arrive cured, but the in-situ topping that makes them act as a structure does not",
  },
  CORE: {
    what: "in-situ core cycle",
    why: "the cores are cast in place, and modular construction does not remove their curing time",
  },
  FRAME: {
    what: "structural cycle",
    why: "each floor must cure before the next can start",
  },
};

function cycleWordingFor(
  activityCode: string,
  templateName: TemplateName
): { what: string; why: string } {
  if (activityCode === "F2") return CYCLE_WORDING.BASEMENT;
  if (activityCode === "CORE1") return CYCLE_WORDING.CORE;
  if (activityCode === "ST3") {
    return templateName === "AAC_PANELS"
      ? CYCLE_WORDING.RING_BEAM
      : CYCLE_WORDING.TOPPING;
  }
  return CYCLE_WORDING.FRAME;
}

function cycleBasis(
  activityCode: string,
  inputs: ProjectInputs,
  cycleFloor: number,
  rateDrivenDays: number,
  templateName: TemplateName
): string {
  const geometry = cycleGeometryOf(inputs);
  const sequences = cycleSequences(geometry);
  const buildings = Math.max(geometry.numberOfBuildings, 1);
  const rule = CYCLE_RULES[templateName]?.[activityCode];

  const levels =
    rule?.driver === "BASEMENTS" ? inputs.numberOfBasements : inputs.numberOfFloors;
  const unit = rule?.driver === "BASEMENTS" ? "basement level" : "floor";
  const daysPer =
    rule?.daysPer ?? STRUCTURE_CYCLE_DAYS_PER_FLOOR[inputs.constructionMethod] ?? 0;
  const { what, why } = cycleWordingFor(activityCode, templateName);

  // Only worth saying when there is more than one building: "x 1 building in
  // sequence" is noise on a single block.
  const inSequence =
    buildings > 1
      ? ` x ${sequences} of ${buildings} building(s) in sequence ` +
        `(${Math.min(buildings, geometry.crews)} at a time on ${geometry.crews} crew(s))`
      : "";

  return (
    `${levels} ${unit}(s) x ${daysPer} day ${what}${inSequence} = ` +
    `${cycleFloor} working days. Cycle-governed: the rate alone would give ` +
    `${rateDrivenDays} days, but ${why}, and crews cannot compress curing.`
  );
}

function cycleConstrainedDays(
  activityCode: string,
  inputs: ProjectInputs,
  templateName: TemplateName
): number {
  return cycleFloorDays(
    activityCode,
    inputs.constructionMethod,
    cycleGeometryOf(inputs),
    templateName
  );
}

function cycleGeometryOf(inputs: ProjectInputs): CycleGeometry {
  return {
    numberOfFloors: inputs.numberOfFloors,
    numberOfBasements: inputs.numberOfBasements,
    numberOfBuildings: inputs.numberOfBuildings ?? 1,
    crews: Math.max(inputs.crews ?? 1, 1),
  };
}

/**
 * Resolves durations for every activity.
 *
 * Physical trades are driven by quantity ÷ productivity (§13), so changing a
 * quantity or crew count re-drives the date. Activities that are genuinely
 * lead-time or approval driven — design, permits, procurement, inspections —
 * keep their formula, because no quantity governs them.
 */
export function calculateTaskDurations(
  template: TaskTemplate[],
  inputs: ProjectInputs,
  context: DurationContext
): TaskWithDuration[] {
  const quantities = takeoff({
    grossFloorAreaSqm: inputs.totalAreaSqm,
    numberOfFloors: inputs.numberOfFloors,
    numberOfBuildings: inputs.numberOfBuildings ?? 1,
    numberOfUnits: inputs.numberOfUnits,
    numberOfBasements: inputs.numberOfBasements,
    buildingType: inputs.buildingType,
    moduleCount: inputs.moduleCount,
  });
  const lookup = buildRateLookup(inputs.productivityOverrides);
  const crews = Math.max(inputs.crews ?? 1, 1);

  return template.map((task) => {
    if (task.isMilestone) {
      return { ...task, durationDays: 0, quantity: undefined };
    }

    if (isAlreadyComplete(task.phase, inputs)) {
      return {
        ...task,
        durationDays: 0,
        quantity: undefined,
        durationBasis:
          `${titleCasePhase(task.phase)} completed before the programme starts; ` +
          `carried at zero duration.`,
      };
    }

    // Rates, cycles and seasonal rules are keyed on the template's own code.
    // A per-location copy is called F1-B07, so every one of those lookups
    // has to go through the code it was expanded from - otherwise each house
    // silently falls back to a parametric guess and the whole rate library
    // stops applying the moment a job is scheduled house by house.
    const lookupCode = task.baseCode ?? task.code;

    const binding = bindingFor(
      lookupCode,
      inputs.constructionMethod,
      inputs.buildingType,
      {
        numberOfBasements: inputs.numberOfBasements,
        templateName: context.templateName,
      }
    );
    if (binding) {
      const rate = lookup(binding.rateCode);
      const item = quantities.items.get(binding.quantityCode ?? binding.rateCode);

      if (rate && item) {
        const result = durationFor(item.quantity, rate, { crews });

        // Some activities are governed by a cycle, not by capacity. The
        // superstructure is built floor by floor and each floor must cure
        // before the next is started, so no crew count takes it below
        // floors x cycle time. Without this a five-storey frame is "built"
        // in a week because the pour rate says so.
        const cycleFloor = cycleConstrainedDays(lookupCode, inputs, context.templateName);
        // The coefficient scales the labour-driven duration only. Curing is
        // chemistry: no coefficient for low-rise construction, shift working
        // or terrain makes concrete reach striking strength sooner, so the
        // cycle floor is re-imposed AFTER it rather than before. Applying it
        // the other way round turned a 10-day basement-wall cure into 7.
        const adjusted = applyNormCoefficient(
          task.phase,
          result.durationDays,
          inputs
        );
        const durationDays = Math.max(
          adjusted.days,
          cycleFloor,
          task.minDays ?? 1
        );
        const cycleGoverned = cycleFloor > adjusted.days;
        // Where the cure floor wins, the coefficient changed nothing, so
        // claiming it in the explanation would assert a discount that is not
        // in the number printed beside it.
        const note = cycleGoverned ? "" : adjusted.note;

        return {
          ...task,
          durationDays,
          quantity: Math.round(item.quantity),
          quantityUnit: item.unit,
          durationBasis:
            (cycleGoverned
              ? cycleBasis(lookupCode, inputs, cycleFloor, result.durationDays, context.templateName)
              : result.explanation) + note,
          quantityDerivation: item.derivation,
          productivityCode: rate.code,
        };
      }

      // §42 — never invent a rate. Fall through to the formula and mark the
      // activity so the UI can show "productivity not configured".
      const raw = computeDuration(task.durationFormula, inputs, task);
      const fallback = applyNormCoefficient(
        task.phase,
        Math.max(raw, task.minDays ?? 1),
        inputs
      );
      return {
        ...task,
        durationDays: fallback.days,
        quantity: computeQuantity(task, inputs),
        durationBasis:
          `Productivity not configured for ${binding.rateCode} — fell back to a parametric estimate` +
          fallback.note,
        productivityCode: undefined,
      };
    }

    // A curing cycle is a physical constraint, not a consequence of having a
    // rate. It has to apply here too, or an activity governed by curing and
    // not by a quantity — in-situ cores on a modular job — silently falls
    // back to a parametric guess and loses the cure entirely.
    const raw = computeDuration(task.durationFormula, inputs, task);
    const cycleFloor = cycleConstrainedDays(lookupCode, inputs, context.templateName);
    const adjusted = applyNormCoefficient(task.phase, raw, inputs);
    const durationDays = Math.max(adjusted.days, cycleFloor, task.minDays ?? 1);
    return {
      ...task,
      durationDays,
      quantity: computeQuantity(task, inputs),
      durationBasis:
        (cycleFloor > adjusted.days
          ? cycleBasis(lookupCode, inputs, cycleFloor, raw, context.templateName)
          : basisFor(task, inputs, adjusted.days)) + adjusted.note,
    };
  });
}

/**
 * Explanation for a duration that no quantity drives.
 *
 * A date a planner cannot account for is a date they will not defend, so an
 * activity measured in calendar time says so, and says what it became in
 * working days.
 */
function basisFor(
  task: TaskTemplate,
  inputs: ProjectInputs,
  durationDays: number
): string {
  // Say so when a whole-scheme allowance was divided between locations,
  // rather than reporting a number smaller than the template holds and
  // leaving the reader to wonder where it came from.
  if (task.apportioned) {
    return (
      `${task.apportioned.whole}-day allowance for the whole scheme, ` +
      `divided between ${task.apportioned.locations} locations ` +
      `= ${durationDays} working day(s) here`
    );
  }
  if (task.durationFormula === "PERMIT_APPROVAL") {
    const perWeek = workingDaysInWeek(inputs);
    const tail =
      " The authority's clock runs on calendar time, so adding crews cannot" +
      " shorten it.";

    if (inputs.permitWeeks !== undefined) {
      return (
        `${inputs.permitWeeks} calendar weeks of statutory review as stated ` +
        `on the project = ${durationDays} working days on a ${perWeek}-day ` +
        `week.${tail}`
      );
    }

    // This branch used to report permitWeeks regardless, so a Kazakh project
    // was told "6 weeks assumed" while the duration beside it came from the
    // country's statutory stack. The explanation now names the legs.
    const profile = consentProfileFor(inputs.country);
    if (profile) {
      const legs = profile.legs
        .map(
          (l) =>
            `${l.days} ${l.unit} day(s) for ${l.name}${
              l.concurrent ? " (alongside the previous leg)" : ""
            }`
        )
        .join(", then ");
      const bracket = profile.observedBracketDays
        ? ` Observed practice runs from ${profile.observedBracketDays.low} to ` +
          `${profile.observedBracketDays.high} days, which is a bracket and ` +
          `not an average - the two figures start their clocks at different ` +
          `events.`
        : "";
      return (
        `${profile.country}'s statutory consent: ${legs} = ${durationDays} ` +
        `working days.${tail}${bracket}`
      );
    }

    return (
      `${DEFAULT_PERMIT_WEEKS} calendar weeks = ${durationDays} working days ` +
      `on a ${perWeek}-day week. The project states no consent period and no ` +
      `statutory stack is known for its country, so this is a placeholder.` +
      tail
    );
  }

  const calendarDays = CALENDAR_DAY_PERIODS[task.durationFormula];
  if (calendarDays !== undefined) {
    const label = CALENDAR_PERIOD_LABELS[task.durationFormula] ?? "lead time";
    return (
      `${calendarDays} calendar days of ${label} = ${durationDays} working ` +
      `days on a ${workingDaysInWeek(inputs)}-day week. Measured in calendar ` +
      `time, so neither crews nor a longer working week shorten the wait.`
    );
  }

  return "Lead-time / approval driven; not quantity based";
}
