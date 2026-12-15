import type { ProjectInputs, TaskTemplate } from "./types";

/**
 * House-by-house scheduling.
 *
 * Phase 1 made twelve houses take twelve structural cycles by multiplying one
 * activity's duration. That gets the arithmetic right and the schedule wrong:
 * it says "foundations, 120 days" where the truth is twelve ten-day pours a
 * gang works through one house at a time. Nobody can sequence, resource or
 * progress that, and it cannot show two trades working on different houses at
 * once, which is how the job is actually run.
 *
 * So the work is generated per location instead, and the sequencing comes from
 * real dependencies: a trade cannot start house N until it has finished house
 * N minus however many crews it has. The CPM then does the levelling itself,
 * which keeps float and the critical path meaningful - a post-hoc shuffle of
 * dates would destroy both.
 */

export type LocationKind = "BUILDING" | "FLOOR";

export interface Location {
  /** Short code suffix, unique within the project. */
  id: string;
  label: string;
  /** Zero-based position in the construction sequence. */
  index: number;
  kind: LocationKind;
}

/**
 * Phases that belong to the whole job and are not repeated per location.
 *
 * Design, permits and procurement are bought once for the scheme. Site setup
 * is the hoarding, access and site office, which serve every house. External
 * works are the estate roads and landscaping. Inspections, commissioning and
 * handover are the completion of the scheme - the brief asks for these at
 * project level, and a single practical-completion date is what a client
 * signs.
 */
export const PROJECT_LEVEL_PHASES = new Set([
  "DESIGN",
  "PERMITS",
  "PROCUREMENT",
  "SITE_PREP",
  "EXTERNAL_WORKS",
  "INSPECTIONS",
  "COMMISSIONING",
  "HANDOVER",
]);

/** Building types scheduled floor by floor rather than building by building. */
const STACKED_TYPES = new Set([
  "RESIDENTIAL_APARTMENT",
  "COMMERCIAL_OFFICE",
  "HOSPITALITY",
  "HEALTHCARE",
  "MIXED_USE",
]);

/** Above this many locations, the network is too big to be useful. */
export const MAX_LOCATIONS = 40;

export interface LocationPlan {
  locations: Location[];
  kind: LocationKind | null;
  /** Why the work was split this way, for the user to read. */
  rationale: string;
  /** Locations asked for before the cap was applied. */
  requested: number;
}

/**
 * How this project's work divides into locations.
 *
 * Separate buildings win over floors: twelve houses are twelve sites a gang
 * drives between, and splitting each into floors as well would produce a
 * network nobody can read for no extra truth.
 */
export function deriveLocations(inputs: ProjectInputs): LocationPlan {
  const buildings = Math.max(inputs.numberOfBuildings ?? 1, 1);
  const floors = Math.max(inputs.numberOfFloors ?? 1, 1);

  if (buildings > 1) {
    const requested = buildings;
    const count = Math.min(buildings, MAX_LOCATIONS);
    return {
      kind: "BUILDING",
      requested,
      locations: Array.from({ length: count }, (_, i) => ({
        id: `B${String(i + 1).padStart(2, "0")}`,
        label: `Building ${i + 1}`,
        index: i,
        kind: "BUILDING" as const,
      })),
      rationale:
        count < requested
          ? `${requested} buildings capped at ${MAX_LOCATIONS} locations`
          : `${count} separate buildings, each built in turn`,
    };
  }

  if (STACKED_TYPES.has(inputs.buildingType) && floors > 1) {
    const requested = floors;
    const count = Math.min(floors, MAX_LOCATIONS);
    return {
      kind: "FLOOR",
      requested,
      locations: Array.from({ length: count }, (_, i) => ({
        id: `L${String(i + 1).padStart(2, "0")}`,
        label: `Level ${i + 1}`,
        index: i,
        kind: "FLOOR" as const,
      })),
      rationale:
        count < requested
          ? `${requested} floors capped at ${MAX_LOCATIONS} locations`
          : `${count} floors, each a work zone the trades pass through`,
    };
  }

  return {
    kind: null,
    requested: 1,
    locations: [],
    rationale: "a single building, so there is nothing to divide",
  };
}

/**
 * Inputs describing ONE location rather than the whole project.
 *
 * Without this every house would be sized from the whole scheme's floor area.
 * The per-building cycle multiplier from Phase 1 is also switched off here:
 * repetition is expressed as separate activities now, and leaving both in
 * would charge for it twice.
 */
export function inputsForOneLocation(
  inputs: ProjectInputs,
  plan: LocationPlan
): ProjectInputs {
  const n = plan.locations.length;
  if (n <= 1) return inputs;

  if (plan.kind === "BUILDING") {
    return {
      ...inputs,
      totalAreaSqm: inputs.totalAreaSqm / n,
      numberOfUnits: Math.max(Math.round((inputs.numberOfUnits ?? n) / n), 1),
      numberOfBuildings: 1,
      normStoreys: inputs.normStoreys ?? inputs.numberOfFloors,
      moduleCount:
        inputs.moduleCount === undefined
          ? undefined
          : Math.max(Math.round(inputs.moduleCount / n), 1),
    };
  }

  // A floor's worth of a stack. Basements stay with the bottom location only,
  // which is handled by the caller, because a per-floor copy of the basement
  // would build it once per storey.
  return {
    ...inputs,
    totalAreaSqm: inputs.totalAreaSqm / n,
    numberOfFloors: 1,
    // The building is still as tall as it was. Without this the norm's
    // low-rise test reads 1 storey off a per-floor copy and discounts a
    // tower as though it were a bungalow.
    normStoreys: inputs.normStoreys ?? inputs.numberOfFloors,
    numberOfUnits: Math.max(Math.round((inputs.numberOfUnits ?? n) / n), 1),
    numberOfBuildings: 1,
  };
}

const codeFor = (code: string, loc: Location) => `${code}-${loc.id}`;

/**
 * Splits the per-location activities across locations and links them up.
 *
 * Three kinds of edge come out of this:
 *  - within a location, the template's own logic, pointed at that location;
 *  - from a project activity into every location that needs it;
 *  - from a location back to the project, where a milestone or a closeout
 *    activity cannot happen until every location has got there.
 *
 * Plus the crew-return edges, which are what stop a gang being in two houses
 * at once.
 */
export function expandForLocations(
  template: TaskTemplate[],
  plan: LocationPlan,
  crewsPerTrade: number
): TaskTemplate[] {
  const locations = plan.locations;
  if (locations.length <= 1) return template;

  const isProjectLevel = (t: TaskTemplate) => PROJECT_LEVEL_PHASES.has(t.phase);
  const levelByCode = new Map(template.map((t) => [t.code, isProjectLevel(t)]));

  const out: TaskTemplate[] = [];

  for (const task of template) {
    if (levelByCode.get(task.code)) {
      // Stays single. Anything it waited on that is now per-location has to
      // wait for all of them - "Practical Completion" means every house.
      out.push({
        ...task,
        predecessors: task.predecessors.flatMap((p) =>
          levelByCode.get(p.code) === false
            ? locations.map((loc) => ({ ...p, code: codeFor(p.code, loc) }))
            : [p]
        ),
      });
      continue;
    }

    for (const loc of locations) {
      const predecessors = task.predecessors.map((p) =>
        levelByCode.get(p.code) === false
          ? { ...p, code: codeFor(p.code, loc) }
          : p
      );

      // The crew-return edge. With one crew this gang works house 1, then 2,
      // then 3; with three crews, houses 1, 2 and 3 run together and house 4
      // waits for house 1's gang to come free. Expressed as a dependency so
      // the CPM levels it and the float stays honest.
      const crews = Math.max(crewsPerTrade, 1);
      const previous = locations[loc.index - crews];
      if (previous) {
        predecessors.push({
          code: codeFor(task.code, previous),
          type: "FS",
          lag: 0,
        });
      }

      // A fixed duration is the one thing that does not survive being
      // copied. "Sanitaryware, 14 days" was written for the whole scheme;
      // repeating it per house charged 168 days for twelve small houses and
      // put every copy on the critical path. Apportioning conserves the work
      // content instead. Only split activities are touched, so a genuine
      // lead time - which is always project level - is never divided.
      const apportion =
        task.defaultDays !== undefined && task.defaultDays > 0
          ? {
              defaultDays: Math.max(
                1,
                Math.round(task.defaultDays / locations.length)
              ),
              apportioned: {
                whole: task.defaultDays,
                locations: locations.length,
              },
            }
          : {};

      out.push({
        ...task,
        ...apportion,
        code: codeFor(task.code, loc),
        name: `${task.name} — ${loc.label}`,
        predecessors,
        locationId: loc.id,
        locationLabel: loc.label,
        baseCode: task.code,
      });
    }
  }

  return out;
}
