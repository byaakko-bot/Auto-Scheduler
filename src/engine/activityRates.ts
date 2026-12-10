import type { TemplateName } from "./templateSelector";
// Binds template activities to productivity rates and quantity codes.
//
// Kept separate from the activity template so the same network can be priced
// against different construction methods: the envelope activity draws on a
// different rate (and therefore a different duration) for AAC panels than for
// blockwork, which is the first concrete piece of the §5 method rule engine.

import type { ConstructionMethod } from "./types";

export interface ActivityRateBinding {
  /** Productivity rate code, also used to look up the quantity. */
  rateCode: string;
  /** Quantity code, when it differs from the rate code. */
  quantityCode?: string;
}

// Activities whose duration is genuinely quantity-driven.
const BASE_BINDINGS: Record<string, ActivityRateBinding> = {
  E1: { rateCode: "EXCAVATION" },
  F1: { rateCode: "CONCRETE_FOUND" },
  F3: { rateCode: "WATERPROOFING" },
  ST1: { rateCode: "CONCRETE_SLAB" },
  EN1: { rateCode: "MASONRY_BLOCK", quantityCode: "EXTERNAL_WALLS" },
  R1: { rateCode: "ROOFING" },
  FA1: { rateCode: "FACADE" },
  W1: { rateCode: "WINDOWS" },
  MEP1: { rateCode: "MEP_ROUGH" },
  PA1: { rateCode: "PARTITIONS" },
  PL1: { rateCode: "PLASTER" },
  SC1: { rateCode: "SCREED" },
  FN1: { rateCode: "TILING" },
  FN2: { rateCode: "JOINERY" },
  FN3: { rateCode: "PAINTING" },
  FN5: { rateCode: "MEP_FINAL" },
  EX1: { rateCode: "EXTERNAL_WORKS" },
};

// The envelope trade changes with the construction system. Everything else in
// the network is method-agnostic for now; as method-specific templates are
// authored (precast erection sequences, panel production and shipping) they
// register here alongside their own activities.
const ENVELOPE_BY_METHOD: Partial<Record<ConstructionMethod, ActivityRateBinding>> = {
  AAC_PANELS: { rateCode: "AAC_PANEL", quantityCode: "EXTERNAL_WALLS" },
  AAC_BLOCKS: { rateCode: "AAC_BLOCK", quantityCode: "EXTERNAL_WALLS" },
  MASONRY_BLOCKWORK: { rateCode: "MASONRY_BLOCK", quantityCode: "EXTERNAL_WALLS" },
  PRECAST_CONCRETE: { rateCode: "PRECAST_ERECT", quantityCode: "EXTERNAL_WALLS" },
  REINFORCED_CONCRETE: { rateCode: "MASONRY_BLOCK", quantityCode: "EXTERNAL_WALLS" },
};

const STRUCTURE_BY_METHOD: Partial<Record<ConstructionMethod, ActivityRateBinding>> = {
  STEEL_FRAME: { rateCode: "STEEL_ERECT" },
  PRECAST_CONCRETE: { rateCode: "PRECAST_ERECT", quantityCode: "EXTERNAL_WALLS" },
};

/**
 * Per-network bindings, applied before the generic ones.
 *
 * These are what stop a method from being a multiplier on the same work.
 * Precast in particular: ST1 and EN1 were both PRECAST_ERECT over the
 * identical EXTERNAL_WALLS quantity, so the frame and the envelope were the
 * same panels erected twice. The frame now measures FRAME_AREA, and there is
 * no EN1 in that network at all.
 */
const NETWORK_BINDINGS: Partial<
  Record<TemplateName, Record<string, ActivityRateBinding>>
> = {
  AAC_PANELS: {
    ST1: { rateCode: "AAC_PANEL", quantityCode: "WALL_PANELS" },
    ST3: { rateCode: "AAC_FLOOR_PANEL", quantityCode: "FLOOR_PANELS" },
    ST2: { rateCode: "AAC_FLOOR_PANEL", quantityCode: "ROOFING" },
    PL1: { rateCode: "AAC_SKIM", quantityCode: "PLASTER" },
  },
  PRECAST_CONCRETE: {
    PR1c: { rateCode: "PRECAST_CAST", quantityCode: "FRAME_AREA" },
    ST1: { rateCode: "PRECAST_ERECT", quantityCode: "FRAME_AREA" },
    ST3: { rateCode: "PRECAST_TOPPING", quantityCode: "TOPPING_AREA" },
    ST2: { rateCode: "PRECAST_ERECT", quantityCode: "ROOFING" },
    FA1: { rateCode: "PRECAST_JOINT", quantityCode: "JOINT_LENGTH" },
    // Partitions still take wet plaster; the precast itself arrives flat and
    // takes a skim, which is why PL1 no longer covers the whole building.
    PL1: { rateCode: "PLASTER", quantityCode: "PARTITION_PLASTER" },
    PL2: { rateCode: "AAC_SKIM", quantityCode: "SOFFIT_SKIM" },
  },
  MODULAR: {
    MF3: { rateCode: "MODULE_MANUFACTURE", quantityCode: "MODULE_COUNT" },
    MF4: { rateCode: "MODULE_FITOUT", quantityCode: "MODULE_COUNT" },
    ST1: { rateCode: "MODULE_SET", quantityCode: "MODULE_COUNT" },
    ST3: { rateCode: "MODULE_CONNECT", quantityCode: "MODULE_COUNT" },
    ST4: { rateCode: "MODULE_SEAL", quantityCode: "JOINT_LENGTH" },
    FA1: { rateCode: "PRECAST_JOINT", quantityCode: "JOINT_LENGTH" },
  },
};

const INDUSTRIAL_TYPES = new Set(["INDUSTRIAL_WAREHOUSE", "INFRASTRUCTURE"]);

export interface BindingContext {
  /** Below slab level there is nothing to tank, so F3 changes trade. */
  numberOfBasements?: number;
  /**
   * Which activity network is in play.
   *
   * Required for F2, because the code means different things in the two
   * templates: basement walls in the residential network, holding-down bolts
   * for the steel frame in the industrial one. Binding on the code alone would
   * price a shed's anchor bolts as retaining wall. Building type is not enough
   * to tell them apart — a steel-framed office also uses the industrial
   * network.
   */
  templateName?: TemplateName;
}

export function bindingFor(
  activityCode: string,
  method: ConstructionMethod,
  buildingType?: string,
  context: BindingContext = {}
): ActivityRateBinding | undefined {
  const industrial = INDUSTRIAL_TYPES.has(buildingType ?? "");

  // A clad shed is sheeted, not walled: composite panels fixed to steel rails
  // run roughly six times faster than blockwork.
  if (activityCode === "EN1" && industrial) {
    return { rateCode: "CLADDING", quantityCode: "EXTERNAL_WALLS" };
  }
  if (activityCode === "R1" && industrial) {
    return { rateCode: "ROOF_SHEETING", quantityCode: "ROOFING" };
  }
  if (activityCode === "EN1") {
    return ENVELOPE_BY_METHOD[method] ?? BASE_BINDINGS.EN1;
  }
  if (activityCode === "ST1" && STRUCTURE_BY_METHOD[method]) {
    return STRUCTURE_BY_METHOD[method];
  }
  // A warehouse floor is a large-bay laser-screed pour, not a screed gang
  // working room by room — roughly six times the daily output.
  if (activityCode === "SC1" && industrial) {
    return { rateCode: "INDUSTRIAL_SLAB", quantityCode: "SCREED" };
  }
  // ── Method networks ────────────────────────────────────────────────
  //
  // Keyed on the template, not the method, because the same activity code
  // means different work in different networks: ST3 is a ring beam in the
  // AAC network, a structural topping in precast and inter-module
  // connections in modular.
  const network = NETWORK_BINDINGS[context.templateName ?? "RC_RESIDENTIAL"];
  if (network?.[activityCode]) return network[activityCode];

  // Basement walls, in every residential network: a basement is cast in
  // reinforced concrete whether the building above is a concrete frame, AAC
  // panels, precast or modules. Excluded only from the industrial network,
  // where F2 is holding-down bolts for a steel frame.
  if (activityCode === "F2") {
    return context.templateName === "INDUSTRIAL_STEEL"
      ? undefined
      : { rateCode: "CONCRETE_WALL", quantityCode: "BASEMENT_WALLS" };
  }

  // Sheet membrane rolled out over a slab, not applied tanking on walls.
  // True of a shed by default, and true of any building with no basement:
  // tanking at 120 m²/day is a brush-applied system for retaining walls, and
  // charging a house's ground-bearing slab at that rate is six times too slow.
  if (
    activityCode === "F3" &&
    (industrial || (context.numberOfBasements ?? 0) === 0)
  ) {
    return { rateCode: "SLAB_MEMBRANE", quantityCode: "WATERPROOFING" };
  }
  return BASE_BINDINGS[activityCode];
}

export function isQuantityDriven(activityCode: string): boolean {
  return activityCode in BASE_BINDINGS;
}
