// Productivity library (§12) and the crew/duration formula (§11).
//
// The critical modelling decision here is `basis`. A published productivity
// figure is ambiguous — "80 m²/day" may describe one worker or a whole gang —
// and conflating the two is how schedules end up an order of magnitude wrong.
// Every rate therefore states which it is, and the duration formula multiplies
// by crew size EXACTLY ONCE, and only when the rate is per-person.

import {
  AAC_FLOOR_PANEL_M2_PER_DAY,
  AAC_SKIM_M2_PER_DAY,
  BASEMENT_WALL_M2_PER_DAY,
  MODULE_CONNECT_PER_DAY,
  MODULE_FITOUT_PER_DAY,
  MODULE_MANUFACTURE_PER_DAY,
  MODULE_SEAL_M_PER_DAY,
  MODULE_SET_PER_DAY,
  PRECAST_CAST_M2_PER_DAY,
  PRECAST_JOINT_M_PER_DAY,
  PRECAST_TOPPING_M2_PER_DAY,
} from "./assumptions";
import type { QuantityUnit } from "./quantities";

export type ProductivityBasis = "CREW" | "PERSON";

export type RateGroup =
  | "SUBSTRUCTURE"
  | "STRUCTURE"
  | "ENVELOPE"
  | "MEP"
  | "FINISHES";

/** Order the groups are shown in, roughly the order they are built in. */
export const RATE_GROUP_ORDER: RateGroup[] = [
  "SUBSTRUCTURE",
  "STRUCTURE",
  "ENVELOPE",
  "MEP",
  "FINISHES",
];

export const RATE_GROUP_LABELS: Record<RateGroup, string> = {
  SUBSTRUCTURE: "Substructure",
  STRUCTURE: "Structure & frame",
  ENVELOPE: "Envelope",
  MEP: "Mechanical & electrical",
  FINISHES: "Finishes & externals",
};

export interface ProductivityRate {
  /** Stable identifier, referenced by activity templates. */
  code: string;
  name: string;
  unit: QuantityUnit;
  /** Size of the reference crew the rate was measured against. */
  crewSize: number;
  /**
   * Output per working day. When basis is CREW this is the output of the whole
   * reference crew; when PERSON it is the output of a single worker.
   */
  outputPerDay: number;
  basis: ProductivityBasis;
  /** Trade grouping, for presenting the library to a planner. */
  group?: RateGroup;
  /** Where the figure came from, so an estimator can audit it. */
  source?: string;
}

export interface CrewAssignment {
  /** How many crews of the reference size are assigned. */
  crews: number;
  /** Optional override of the reference crew size. */
  crewSize?: number;
}

export interface DurationBreakdown {
  durationDays: number;
  quantity: number;
  unit: QuantityUnit;
  rateCode: string;
  effectiveOutputPerDay: number;
  crews: number;
  crewSize: number;
  basis: ProductivityBasis;
  /** Human-readable derivation, surfaced in the UI so a date is explainable. */
  explanation: string;
}

/**
 * Effective daily output for an assignment.
 *
 * CREW basis   → outputPerDay is already a full-crew figure, so it scales by
 *                the NUMBER OF CREWS only. Scaling by headcount as well is the
 *                double-count §11 warns about.
 * PERSON basis → outputPerDay is per worker, so it scales by total headcount.
 */
export function effectiveOutputPerDay(
  rate: ProductivityRate,
  assignment: CrewAssignment
): number {
  const crews = Math.max(assignment.crews, 1);
  if (rate.basis === "CREW") return rate.outputPerDay * crews;
  const crewSize = assignment.crewSize ?? rate.crewSize;
  return rate.outputPerDay * crewSize * crews;
}

/**
 * Duration for a quantity of work. Returns the full derivation rather than a
 * bare number so the UI can explain where a date came from (§"every schedule
 * date must be explainable").
 */
export function durationFor(
  quantity: number,
  rate: ProductivityRate,
  assignment: CrewAssignment
): DurationBreakdown {
  const output = effectiveOutputPerDay(rate, assignment);
  const crews = Math.max(assignment.crews, 1);
  const crewSize = assignment.crewSize ?? rate.crewSize;
  const durationDays = output > 0 ? Math.max(1, Math.ceil(quantity / output)) : 1;

  const basisNote =
    rate.basis === "CREW"
      ? `${rate.outputPerDay} ${rate.unit}/day per crew of ${rate.crewSize} × ${crews} crew(s)`
      : `${rate.outputPerDay} ${rate.unit}/day per person × ${crewSize} × ${crews} crew(s)`;

  return {
    durationDays,
    quantity,
    unit: rate.unit,
    rateCode: rate.code,
    effectiveOutputPerDay: output,
    crews,
    crewSize,
    basis: rate.basis,
    explanation:
      `${Math.round(quantity)} ${rate.unit} ÷ ${output} ${rate.unit}/day ` +
      `= ${durationDays} working days (${basisNote})`,
  };
}

// ─── Default library ──────────────────────────────────────────────
//
// Whole-crew daily outputs for typical European residential work. These are
// starting points a planner is expected to override per project — they are
// stated on a CREW basis because that is how site output is actually measured.

export const DEFAULT_RATES: ProductivityRate[] = [
  { code: "EXCAVATION", name: "Bulk excavation", unit: "m3", crewSize: 3, outputPerDay: 150, basis: "CREW", group: "SUBSTRUCTURE", source: "Machine + banksman" },
  { code: "BLINDING", name: "Blinding concrete", unit: "m3", crewSize: 4, outputPerDay: 60, basis: "CREW", group: "SUBSTRUCTURE" },
  { code: "REBAR", name: "Reinforcement fixing", unit: "ton", crewSize: 5, outputPerDay: 1.5, basis: "CREW", group: "SUBSTRUCTURE" },
  { code: "FORMWORK", name: "Formwork erect/strike", unit: "m2", crewSize: 6, outputPerDay: 60, basis: "CREW", group: "SUBSTRUCTURE" },
  { code: "CONCRETE_FOUND", name: "Foundation concrete", unit: "m3", crewSize: 6, outputPerDay: 30, basis: "CREW", group: "SUBSTRUCTURE" },
  { code: "CONCRETE_SLAB", name: "Suspended slab concrete", unit: "m3", crewSize: 8, outputPerDay: 80, basis: "CREW", group: "SUBSTRUCTURE" },
  { code: "CONCRETE_WALL", name: "RC retaining wall", unit: "m2", crewSize: 6, outputPerDay: BASEMENT_WALL_M2_PER_DAY, basis: "CREW", group: "SUBSTRUCTURE", source: "ASSUMPTION – to be validated; formwork, rebar, pour and strike on the wall face" },
  { code: "WATERPROOFING", name: "Tanking / waterproofing", unit: "m2", crewSize: 3, outputPerDay: 120, basis: "CREW", group: "SUBSTRUCTURE", source: "Applied tanking to retaining walls" },
  { code: "SLAB_MEMBRANE", name: "Under-slab damp-proof membrane", unit: "m2", crewSize: 3, outputPerDay: 800, basis: "CREW", group: "SUBSTRUCTURE", source: "Sheet DPM laid over blinding" },

  { code: "MASONRY_BLOCK", name: "Blockwork masonry", unit: "m2", crewSize: 4, outputPerDay: 25, basis: "CREW", group: "STRUCTURE" },
  { code: "AAC_BLOCK", name: "AAC block walling", unit: "m2", crewSize: 4, outputPerDay: 40, basis: "CREW", group: "STRUCTURE" },
  { code: "AAC_PANEL", name: "AAC panel installation", unit: "m2", crewSize: 4, outputPerDay: 80, basis: "CREW", group: "STRUCTURE" },
  { code: "PRECAST_ERECT", name: "Precast panel erection", unit: "m2", crewSize: 5, outputPerDay: 120, basis: "CREW", group: "STRUCTURE" },
  { code: "AAC_FLOOR_PANEL", name: "AAC floor & roof panels", unit: "m2", crewSize: 4, outputPerDay: AAC_FLOOR_PANEL_M2_PER_DAY, basis: "CREW", group: "STRUCTURE", source: "ASSUMPTION – to be validated; placed by crane onto load-bearing walls" },
  { code: "PRECAST_CAST", name: "Precast casting (factory)", unit: "m2", crewSize: 8, outputPerDay: PRECAST_CAST_M2_PER_DAY, basis: "CREW", group: "STRUCTURE", source: "ASSUMPTION – to be validated; factory capacity, not a site rate" },
  { code: "PRECAST_TOPPING", name: "Grouting & structural topping", unit: "m2", crewSize: 5, outputPerDay: PRECAST_TOPPING_M2_PER_DAY, basis: "CREW", group: "STRUCTURE", source: "ASSUMPTION – to be validated" },
  { code: "MODULE_MANUFACTURE", name: "Module manufacture (factory)", unit: "ea", crewSize: 12, outputPerDay: MODULE_MANUFACTURE_PER_DAY, basis: "CREW", group: "STRUCTURE", source: "ASSUMPTION – to be validated; depends entirely on the supplier" },
  { code: "MODULE_FITOUT", name: "Module fit-out (factory)", unit: "ea", crewSize: 10, outputPerDay: MODULE_FITOUT_PER_DAY, basis: "CREW", group: "STRUCTURE", source: "ASSUMPTION – to be validated; depends entirely on the supplier" },
  { code: "MODULE_SET", name: "Module setting (crane)", unit: "ea", crewSize: 6, outputPerDay: MODULE_SET_PER_DAY, basis: "CREW", group: "STRUCTURE", source: "ASSUMPTION – to be validated; crane-limited, not labour-limited" },
  { code: "MODULE_CONNECT", name: "Inter-module connections", unit: "ea", crewSize: 4, outputPerDay: MODULE_CONNECT_PER_DAY, basis: "CREW", group: "STRUCTURE", source: "ASSUMPTION – to be validated" },
  { code: "CLADDING", name: "Insulated panel cladding", unit: "m2", crewSize: 4, outputPerDay: 150, basis: "CREW", group: "STRUCTURE", source: "Composite panels to steel rails" },
  { code: "ROOF_SHEETING", name: "Profiled roof sheeting", unit: "m2", crewSize: 4, outputPerDay: 300, basis: "CREW", group: "STRUCTURE", source: "Large-span industrial roof" },
  { code: "STEEL_ERECT", name: "Structural steel erection", unit: "ton", crewSize: 5, outputPerDay: 8, basis: "CREW", group: "STRUCTURE" },

  { code: "ROOFING", name: "Roof covering", unit: "m2", crewSize: 4, outputPerDay: 80, basis: "CREW", group: "ENVELOPE" },
  { code: "FACADE", name: "Facade / render", unit: "m2", crewSize: 4, outputPerDay: 45, basis: "CREW", group: "ENVELOPE" },
  { code: "WINDOWS", name: "Window installation", unit: "ea", crewSize: 3, outputPerDay: 12, basis: "CREW", group: "ENVELOPE" },
  { code: "PRECAST_JOINT", name: "Panel joint sealing", unit: "m", crewSize: 3, outputPerDay: PRECAST_JOINT_M_PER_DAY, basis: "CREW", group: "ENVELOPE", source: "ASSUMPTION – to be validated" },
  { code: "MODULE_SEAL", name: "Inter-module seals & weatherproofing", unit: "m", crewSize: 4, outputPerDay: MODULE_SEAL_M_PER_DAY, basis: "CREW", group: "ENVELOPE", source: "ASSUMPTION – to be validated" },

  { code: "MEP_ROUGH", name: "MEP first fix", unit: "m2", crewSize: 6, outputPerDay: 200, basis: "CREW", group: "MEP" },
  { code: "MEP_FINAL", name: "MEP second fix", unit: "m2", crewSize: 6, outputPerDay: 250, basis: "CREW", group: "MEP" },

  { code: "PARTITIONS", name: "Internal partitions", unit: "m2", crewSize: 4, outputPerDay: 45, basis: "CREW", group: "FINISHES" },
  { code: "PLASTER", name: "Plastering", unit: "m2", crewSize: 4, outputPerDay: 60, basis: "CREW", group: "FINISHES" },
  { code: "AAC_SKIM", name: "Thin-coat skim & joint filling", unit: "m2", crewSize: 4, outputPerDay: AAC_SKIM_M2_PER_DAY, basis: "CREW", group: "FINISHES", source: "ASSUMPTION – to be validated; 3-5 mm skim on AAC, not 15-20 mm render" },
  { code: "SCREED", name: "Floor screed", unit: "m2", crewSize: 4, outputPerDay: 120, basis: "CREW", group: "FINISHES" },
  { code: "INDUSTRIAL_SLAB", name: "Power-floated industrial slab", unit: "m2", crewSize: 8, outputPerDay: 700, basis: "CREW", group: "FINISHES", source: "Laser screed, large-bay pour" },
  { code: "TILING", name: "Tiling", unit: "m2", crewSize: 4, outputPerDay: 35, basis: "CREW", group: "FINISHES" },
  { code: "PAINTING", name: "Painting", unit: "m2", crewSize: 3, outputPerDay: 150, basis: "CREW", group: "FINISHES" },
  { code: "JOINERY", name: "Joinery / fit-out", unit: "m2", crewSize: 4, outputPerDay: 40, basis: "CREW", group: "FINISHES" },
  { code: "EXTERNAL_WORKS", name: "External works", unit: "m2", crewSize: 5, outputPerDay: 100, basis: "CREW", group: "FINISHES" },
];

const BY_CODE = new Map(DEFAULT_RATES.map((r) => [r.code, r]));

export function rateFor(code: string): ProductivityRate | undefined {
  return BY_CODE.get(code);
}

/**
 * Builds a lookup that prefers project-specific overrides and falls back to the
 * default library. Returns undefined for unknown codes rather than inventing a
 * rate — §42 requires "not configured" over a fabricated number.
 */
/**
 * A project's stated productivity: library rate code to output per working
 * day. Everything else about the rate — what it measures, in what unit, on
 * what basis, against what reference crew — stays the library's.
 */
export type RateOverrideMap = Record<string, number>;

/**
 * Turns a project's stated outputs into rates the engine can use.
 *
 * Deliberately narrow. A project may restate how fast a gang works; it may
 * not restate what the rate measures. Letting a caller supply a whole rate
 * would let it change `basis` from CREW to PERSON, which silently multiplies
 * every duration by the headcount, or change `unit` so the quantity being
 * divided no longer matches.
 *
 * An unknown code is dropped rather than guessed at. Use unknownRateCodes to
 * reject it at the edge, where there is someone to tell.
 */
export function overridesFrom(
  stated: RateOverrideMap | null | undefined
): ProductivityRate[] {
  if (!stated) return [];
  const out: ProductivityRate[] = [];
  for (const [code, outputPerDay] of Object.entries(stated)) {
    const library = BY_CODE.get(code);
    if (!library) continue;
    if (!Number.isFinite(outputPerDay) || outputPerDay <= 0) continue;
    out.push({ ...library, outputPerDay, source: "Stated on the project" });
  }
  return out;
}

/** Codes in a stated map that the library does not define. */
export function unknownRateCodes(
  stated: RateOverrideMap | null | undefined
): string[] {
  if (!stated) return [];
  return Object.keys(stated).filter((code) => !BY_CODE.has(code));
}

export function buildRateLookup(
  overrides: ProductivityRate[] = []
): (code: string) => ProductivityRate | undefined {
  const merged = new Map(BY_CODE);
  for (const r of overrides) merged.set(r.code, r);
  return (code: string) => merged.get(code);
}
