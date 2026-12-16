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

/**
 * Phases that belong to a stack as a whole and must not be divided by floor.
 *
 * A nine-storey block has ONE excavation, ONE foundation and ONE roof. Copying
 * them per storey produced nine excavations, nine foundations and nine roofs -
 * and, because below-ground quantities are figured from the building
 * FOOTPRINT rather than from the floor area handed to a location, every copy
 * dug the whole building's basement rather than a ninth of it. Thirty-six
 * below-ground tasks and 153 working days stood where four tasks and 17 days
 * are real.
 *
 * Only for a FLOOR split. Twelve houses genuinely have twelve foundations, so
 * a BUILDING split divides them correctly and this set does not apply.
 */
export const STACK_WIDE_PHASES = new Set(["EARTHWORKS", "FOUNDATIONS", "ROOF"]);

/**
 * Storeys a building needs before it is scheduled floor by floor by default.
 *
 * ASSUMPTION - to be validated. A trade flow needs at least three zones to
 * exist at all: one the leading trade is working, one the following trade is
 * working, and one already finished behind it. With two storeys there is
 * almost nothing to flow, and the measurement bears that out - against СП РК
 * 1.03-102-2014* Табл. Б.5.1.1, splitting a 2-storey block by floor moves it
 * from 1.26x the norm to 1.20x while raising the task count from 29 to 45,
 * where a 3-storey block moves 1.55x -> 1.31x and a 9-storey one 2.04x ->
 * 1.32x. The benefit grows with height; three is where it starts to pay for
 * the network it costs.
 */
export const MIN_FLOORS_FOR_FLOW = 3;

/**
 * Whether to schedule this project floor by floor when nobody has said.
 *
 * Scheduling a stack as a single set of building-wide activities makes every
 * trade wait for the WHOLE building to reach its predecessor stage, so
 * internal finishing cannot begin until the frame has topped out. Measured
 * against the Kazakh duration norm that puts the finishing leg at 7.8-12.7x
 * the published figure while the frame itself sits at 0.6-1.2x - the gap is
 * almost entirely this one modelling choice. Floor-by-floor scheduling lets
 * each trade follow the one before it up the building, which is how a
 * multi-storey block is actually built, and brings the whole programme from
 * 1.70-2.12x of the norm to 1.11-1.43x.
 *
 * A BUILDING split is deliberately NOT defaulted on. Twelve houses are twelve
 * sites a gang drives between rather than a flow, the planner's crew count is
 * what decides how many run at once, and the user asked for this default for
 * multi-storey buildings.
 */
export function defaultPerLocation(plan: LocationPlan): boolean {
  return plan.kind === "FLOOR" && plan.requested >= MIN_FLOORS_FOR_FLOW;
}

/**
 * The same answer from a project's own inputs, for callers that have not
 * built a location plan - the create-project route and the new-project form,
 * which need to store a boolean before any schedule exists.
 */
export function defaultPerLocationFor(
  inputs: Pick<ProjectInputs, "buildingType" | "numberOfFloors"> &
    Partial<ProjectInputs>
): boolean {
  return defaultPerLocation(
    deriveLocations({
      totalAreaSqm: 0,
      numberOfUnits: 0,
      crewSize: 1,
      crews: 1,
      productivityRates: {},
      constructionMethod: "REINFORCED_CONCRETE",
      startDate: new Date(0),
      workingDaysPerWeek: 5,
      ...inputs,
    } as ProjectInputs)
  );
}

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
    // A storey is not a basement. The substructure is scheduled once for the
    // whole stack (STACK_WIDE_PHASES), from the project's own inputs, so a
    // per-floor copy must not carry basement levels of its own.
    numberOfBasements: 0,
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

  const isProjectLevel = (t: TaskTemplate) =>
    PROJECT_LEVEL_PHASES.has(t.phase) ||
    (plan.kind === "FLOOR" &&
      (STACK_WIDE_PHASES.has(t.phase) || t.stackWide === true));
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

      // What the next copy of this activity has to wait for.
      //
      // For separate buildings it is crew availability: with one crew this
      // gang works house 1, then 2, then 3; with three crews, houses 1, 2 and
      // 3 run together and house 4 waits for house 1's gang to come free.
      //
      // For a STACK it is gravity, and that is a stricter rule. The crew
      // edge alone let four storeys of a nine-storey building be cast at the
      // same time on four crews, with nothing at all requiring storey 2 to
      // follow storey 1 - at nine crews the engine erected nine storeys in a
      // day. The schedules that came out of it matched the Kazakh norm
      // closely, which was flattering and meaningless: they matched because
      // they were building the tower out of order.
      //
      // One edge, not both. Floor-below-first is already stricter than any
      // crew edge, and emitting the two of them would join the same pair of
      // activities twice - which the Dependency table cannot store, because
      // its unique key is (predecessor, successor) with no link type.
      const crews = Math.max(crewsPerTrade, 1);
      const previous =
        plan.kind === "FLOOR"
          ? locations[loc.index - 1]
          : locations[loc.index - crews];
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
