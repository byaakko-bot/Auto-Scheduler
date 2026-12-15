import {
  AAC_RING_BEAM_CYCLE_DAYS_PER_FLOOR,
  BASEMENT_WALL_CYCLE_DAYS_PER_LEVEL,
  PRECAST_TOPPING_CYCLE_DAYS_PER_FLOOR,
} from "./assumptions";
import { NORM_METHOD_FACTOR } from "./normative";
import type { ConstructionMethod, ProductivityRates } from "./types";

// Appendix B — phase colour coding (hex).
export const PHASE_COLORS: Record<string, string> = {
  DESIGN: "#6366F1",
  PERMITS: "#8B5CF6",
  PROCUREMENT: "#F59E0B",
  SITE_PREP: "#6B7280",
  EARTHWORKS: "#92400E",
  FOUNDATIONS: "#B45309",
  STRUCTURE: "#DC2626",
  ENVELOPE: "#D97706",
  ROOF: "#059669",
  FACADE: "#0891B2",
  WINDOWS_DOORS: "#0284C7",
  MEP_ROUGH: "#7C3AED",
  PARTITIONS: "#CA8A04",
  PLASTERING: "#16A34A",
  SCREED_FLOORS: "#15803D",
  FINISHING: "#2563EB",
  EXTERNAL_WORKS: "#4B5563",
  INSPECTIONS: "#EF4444",
  COMMISSIONING: "#F97316",
  HANDOVER: "#10B981",
};

export function phaseColor(phase: string): string {
  return PHASE_COLORS[phase] ?? "#64748B";
}

/**
 * Appendix A — construction method modifiers.
 *
 * `structureDurationFactor` is calibrated against СП РК 1.03-102-2014*
 * Табл. Б.5.1.1, taking the above-ground leg with in-situ monolithic as 1.00.
 * Three entries are sourced, three are corroborated, three are still guesses,
 * and the comments say which is which - see NORM_METHOD_FACTOR.
 *
 * `floatBufferPct` is sourced from nothing at all and remains an assumption.
 */
export interface MethodModifier {
  structureDurationFactor: number;
  floatBufferPct: number;
}

export const METHOD_MODIFIERS: Record<ConstructionMethod, MethodModifier> = {
  // The norm's own baseline.
  REINFORCED_CONCRETE: {
    structureDurationFactor: NORM_METHOD_FACTOR.MONOLITHIC,
    floatBufferPct: 0.1,
  },
  // Was 0.85 — faster than in-situ concrete, which no source supports. The
  // Kazakh table puts brick and small blocks at 1.125 and 1.10, and the
  // Soviet parent at 1.00. Load-bearing masonry is slower, not quicker.
  MASONRY_BLOCKWORK: {
    structureDurationFactor: NORM_METHOD_FACTOR.MASONRY,
    floatBufferPct: 0.08,
  },
  // ASSUMPTION: nothing in the sourced material covers steel frame duration.
  STEEL_FRAME: { structureDurationFactor: 0.7, floatBufferPct: 0.12 },
  // Thüringen prefab-to-conventional for detached houses runs 0.64–0.77 over
  // two years on a sample worth something (552 and 998 buildings), which sits
  // just above this. Left as it is, with the bracket on the record.
  TIMBER_FRAME: { structureDurationFactor: 0.6, floatBufferPct: 0.08 },
  // Corroborated twice: conservative against large-panel at 0.444, and inside
  // the German prefab band above.
  PRECAST_CONCRETE: { structureDurationFactor: 0.65, floatBufferPct: 0.15 },
  // Volumetric-block comes out at 0.40 on the above-ground leg and 0.333 in
  // the Soviet table, so this is the conservative end of a well-attested range.
  MODULAR: { structureDurationFactor: 0.5, floatBufferPct: 0.2 },
  // ASSUMPTION: no source for panel erection rates.
  AAC_PANELS: { structureDurationFactor: 0.75, floatBufferPct: 0.1 },
  // AAC blocks here mean an RC frame with AAC infill — see the cycle table
  // below, which notes the frame "still cures". The structural leg is
  // therefore the monolithic one; the blockwork is ENVELOPE, not STRUCTURE.
  AAC_BLOCKS: {
    structureDurationFactor: NORM_METHOD_FACTOR.MONOLITHIC,
    floatBufferPct: 0.08,
  },
  // ASSUMPTION: a blend, and sourced from nothing.
  HYBRID: { structureDurationFactor: 0.72, floatBufferPct: 0.12 },
};

/**
 * Irreducible structural cycle time per floor, in working days.
 *
 * A multi-storey frame is built floor by floor: formwork, reinforcement,
 * pour, CURE, strike. Curing is a chemical process — no number of crews
 * shortens it, and the floor above cannot start until the floor below is
 * struck. Sizing the structure from pour capacity alone produces a 5-storey
 * frame in a week, which is why this floor exists.
 *
 * Methods that avoid wet concrete on site are correspondingly faster.
 */
export const STRUCTURE_CYCLE_DAYS_PER_FLOOR: Record<ConstructionMethod, number> = {
  REINFORCED_CONCRETE: 10, // formwork + rebar + pour + 7-day cure + strike
  // Was 8 - faster than the concrete frame, which inverted the norm's own
  // ordering and survived the METHOD_MODIFIERS correction because the
  // structure factor only reaches the fallback formulas; the cycle table is
  // what actually drives a rate-driven schedule. Derived from the norm's
  // above-ground leg: brick 4.5 months against monolithic 4 over 9 storeys is
  // 1.125, so 10 x 1.125 = 11.
  MASONRY_BLOCKWORK: 11,
  AAC_BLOCKS: 10, // an RC frame with AAC infill cycles as the RC frame it is
  AAC_PANELS: 7,
  HYBRID: 7,
  PRECAST_CONCRETE: 5, // cured off site; erection and stitching only
  TIMBER_FRAME: 4,
  STEEL_FRAME: 4, // erection and bolting, no cure
  MODULAR: 3,
};

/**
 * Which activity carries the curing cycle, per network, and how long it is.
 *
 * Keyed on the template because the same code means different work in each:
 * ST3 is an AAC ring beam, a precast structural topping, or inter-module
 * connections that cure nothing at all. `daysPer` omitted means the
 * superstructure method's own cycle.
 */
export interface CycleRule {
  driver: "FLOORS" | "BASEMENTS";
  daysPer?: number;
}

const BASEMENT_RULE: CycleRule = {
  driver: "BASEMENTS",
  daysPer: BASEMENT_WALL_CYCLE_DAYS_PER_LEVEL,
};

export const CYCLE_RULES: Record<string, Record<string, CycleRule>> = {
  // A concrete frame cures floor by floor.
  RC_RESIDENTIAL: { ST1: { driver: "FLOORS" }, F2: BASEMENT_RULE },
  INDUSTRIAL_STEEL: { ST1: { driver: "FLOORS" } },
  // Panels go up dry; only the ring beam tying each floor cures.
  AAC_PANELS: {
    ST3: { driver: "FLOORS", daysPer: AAC_RING_BEAM_CYCLE_DAYS_PER_FLOOR },
    F2: BASEMENT_RULE,
  },
  // Elements arrive cured; the in-situ topping does not.
  PRECAST_CONCRETE: {
    ST3: { driver: "FLOORS", daysPer: PRECAST_TOPPING_CYCLE_DAYS_PER_FLOOR },
    F2: BASEMENT_RULE,
  },
  // Modular removes the wet trades from the modules, not from the cores that
  // hold them together — those are cast in place at the full RC cycle.
  MODULAR: {
    CORE1: {
      driver: "FLOORS",
      daysPer: STRUCTURE_CYCLE_DAYS_PER_FLOOR.REINFORCED_CONCRETE,
    },
    F2: BASEMENT_RULE,
  },
};

/** Geometry a cycle depends on. Every field is required: see below. */
export interface CycleGeometry {
  numberOfFloors: number;
  numberOfBasements: number;
  numberOfBuildings: number;
  /** Crews available to the trade: how many buildings can run at once. */
  crews: number;
}

/**
 * Irreducible duration for a cycle-governed activity, in working days.
 *
 * Shared by the duration calculator and the recovery planner so recovery can
 * never promise a saving the generator would refuse to deliver.
 *
 * `numberOfBasements` is not optional. Defaulting it would silently return a
 * floor of zero for basement walls, and a zero floor is exactly how recovery
 * comes to offer compression that curing makes impossible.
 */
export function cycleFloorDays(
  activityCode: string,
  method: ConstructionMethod,
  geometry: CycleGeometry,
  templateName = "RC_RESIDENTIAL"
): number {
  const rule = CYCLE_RULES[templateName]?.[activityCode];
  if (!rule) return 0;

  // A basement is cast in reinforced concrete whatever the frame above it is,
  // so it does not inherit the superstructure method's cycle.
  const daysPer = rule.daysPer ?? STRUCTURE_CYCLE_DAYS_PER_FLOOR[method] ?? 0;
  const levels =
    rule.driver === "BASEMENTS"
      ? Math.max(geometry.numberOfBasements, 0)
      : Math.max(geometry.numberOfFloors, 1);

  return levels * daysPer * cycleSequences(geometry);
}

/**
 * How many times the cycle has to be repeated end to end.
 *
 * A gang pours one building at a time, so twelve houses with one gang is
 * twelve cycles in sequence, not one. Crews run buildings in parallel, but
 * only as many as there are buildings to put them in — a thirteenth crew on
 * twelve houses is a crew standing idle, not a shorter programme.
 */
export function cycleSequences(geometry: CycleGeometry): number {
  const buildings = Math.max(geometry.numberOfBuildings, 1);
  const inParallel = Math.min(buildings, Math.max(geometry.crews, 1));
  return Math.ceil(buildings / inParallel);
}

export const DEFAULT_PRODUCTIVITY: ProductivityRates = {
  foundationM3PerDay: 15,
  structureFloorDays: 21,
  masonryM2PerDay: 8,
  plasteringM2PerDay: 40,
  flooringM2PerDay: 35,
  mepRoughInDaysPerFloor: 10,
  paintingM2PerDay: 60,
};

// Phase ordering used for stable sort order in the WBS.
export const PHASE_ORDER: string[] = [
  "DESIGN",
  "PERMITS",
  "PROCUREMENT",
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
  "INSPECTIONS",
  "COMMISSIONING",
  "HANDOVER",
];
