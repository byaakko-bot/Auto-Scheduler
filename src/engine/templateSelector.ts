import type { BuildingType, ConstructionMethod, TaskTemplate } from "./types";
import { RC_RESIDENTIAL, rcResidentialFor } from "./templates/rc_residential";
import { INDUSTRIAL_STEEL } from "./templates/industrial_steel";
import { aacPanelsFor } from "./templates/aac_panels";
import { precastFor } from "./templates/precast_concrete";
import { modularFor } from "./templates/modular";

/**
 * Project facts that change which activities exist, not just how long they
 * take.
 *
 * Deliberately not optional. Defaulting a missing basement count to zero is
 * how a basement project would silently lose its retaining walls, which is the
 * mirror image of the defect this replaced.
 */
export interface TemplateContext {
  numberOfBasements: number;
  /** Decides whether a modular scheme has an in-situ core at all. */
  numberOfFloors: number;
}

// Building type decides the activity network; construction method then tunes
// the rates and the envelope trade within it.
//
// Selecting on method alone was the source of a real defect: a 13,000 m²
// steel-frame warehouse was scheduled with the residential network, which
// invented 36,000 m² of internal plaster and pushed completion out by years.
const BY_BUILDING_TYPE: Partial<Record<BuildingType, TaskTemplate[]>> = {
  INDUSTRIAL_WAREHOUSE: INDUSTRIAL_STEEL,
  INFRASTRUCTURE: INDUSTRIAL_STEEL,
  RESIDENTIAL_APARTMENT: RC_RESIDENTIAL,
  RESIDENTIAL_HOUSE: RC_RESIDENTIAL,
  COMMERCIAL_OFFICE: RC_RESIDENTIAL,
  COMMERCIAL_RETAIL: RC_RESIDENTIAL,
  MIXED_USE: RC_RESIDENTIAL,
  HOSPITALITY: RC_RESIDENTIAL,
  HEALTHCARE: RC_RESIDENTIAL,
  EDUCATION: RC_RESIDENTIAL,
};

// A steel or precast frame implies the industrial erection sequence even when
// the building type is not itself industrial.
const FRAME_METHODS: ConstructionMethod[] = ["STEEL_FRAME"];

export type TemplateName =
  | "INDUSTRIAL_STEEL"
  | "RC_RESIDENTIAL"
  | "AAC_PANELS"
  | "PRECAST_CONCRETE"
  | "MODULAR";

/**
 * Methods that change the activity network, not only its rates.
 *
 * Building type still decides whether a project is industrial or not. Within
 * the non-industrial networks, these three methods build a different sequence
 * rather than the same sequence at a different speed: load-bearing panels
 * remove the envelope trade, architectural precast moves casting off site,
 * and volumetric modular moves six trades into a factory.
 */
const NETWORK_METHODS: Partial<Record<ConstructionMethod, TemplateName>> = {
  AAC_PANELS: "AAC_PANELS",
  PRECAST_CONCRETE: "PRECAST_CONCRETE",
  MODULAR: "MODULAR",
};

export function templateNameFor(
  buildingType: BuildingType,
  method: ConstructionMethod
): TemplateName {
  const base = BY_BUILDING_TYPE[buildingType] ?? RC_RESIDENTIAL;
  if (base === INDUSTRIAL_STEEL) return "INDUSTRIAL_STEEL";

  // A steel frame implies the industrial erection sequence even for a
  // commercial shell.
  if (
    FRAME_METHODS.includes(method) &&
    (buildingType === "COMMERCIAL_RETAIL" || buildingType === "COMMERCIAL_OFFICE")
  ) {
    return "INDUSTRIAL_STEEL";
  }
  return NETWORK_METHODS[method] ?? "RC_RESIDENTIAL";
}

export function selectTemplate(
  buildingType: BuildingType,
  method: ConstructionMethod,
  context: TemplateContext
): TaskTemplate[] {
  // F2 means different things in the two templates: basement walls in the
  // residential network, holding-down bolts for the steel frame in the
  // industrial one. Only the residential network varies with basement count.
  const name = templateNameFor(buildingType, method);
  if (name === "INDUSTRIAL_STEEL") {
    return INDUSTRIAL_STEEL.map((t) => ({
      ...t,
      predecessors: t.predecessors.map((p) => ({ ...p })),
    }));
  }

  // Each builder returns fresh objects, so the engine never mutates a source
  // template, and each derives from the residential spine so the basement
  // handling stays in one place.
  switch (name) {
    case "AAC_PANELS":
      return aacPanelsFor(context.numberOfBasements);
    case "PRECAST_CONCRETE":
      return precastFor(context.numberOfBasements);
    case "MODULAR":
      return modularFor(context.numberOfBasements, context.numberOfFloors);
    default:
      return rcResidentialFor(context.numberOfBasements);
  }
}
