// Pure-TypeScript engine types. No DB or framework imports allowed here.

export type ConstructionMethod =
  | "REINFORCED_CONCRETE"
  | "MASONRY_BLOCKWORK"
  | "STEEL_FRAME"
  | "TIMBER_FRAME"
  | "PRECAST_CONCRETE"
  | "MODULAR"
  | "AAC_PANELS"
  | "AAC_BLOCKS"
  | "HYBRID";

export type BuildingType =
  | "RESIDENTIAL_APARTMENT"
  | "RESIDENTIAL_HOUSE"
  | "COMMERCIAL_OFFICE"
  | "COMMERCIAL_RETAIL"
  | "INDUSTRIAL_WAREHOUSE"
  | "MIXED_USE"
  | "HOSPITALITY"
  | "HEALTHCARE"
  | "EDUCATION"
  | "INFRASTRUCTURE";

export type DependencyType = "FS" | "FF" | "SS" | "SF";

export type DurationFormula =
  | "SCHEMATIC_DESIGN"
  | "DETAILED_DESIGN"
  | "MEP_DESIGN"
  | "INTERIOR_DESIGN"
  | "PERMIT_APPROVAL"
  | "BUILDING_PERMIT"
  | "PROCUREMENT_STRUCTURE"
  | "PROCUREMENT_MEP"
  | "PROCUREMENT_WINDOWS"
  | "SITE_SETUP"
  | "EARTHWORKS"
  | "FOUNDATIONS"
  | "BASEMENT_WALLS"
  | "WATERPROOFING"
  | "STRUCTURE_PER_FLOOR"
  | "TOTAL_STRUCTURE"
  | "ROOF_SLAB"
  | "EXTERNAL_WALLS"
  | "ROOF"
  | "FACADE"
  | "WINDOWS_DOORS"
  | "MEP_ROUGH_IN"
  | "INTERNAL_PARTITIONS"
  | "PLASTERING"
  | "SCREED_FLOORS"
  | "FINISHING"
  | "PAINTING"
  | "EXTERNAL_WORKS"
  | "INSPECTION"
  | "COMMISSIONING"
  | "HANDOVER"
  | "FIXED";

export interface TemplatePredecessor {
  code: string;
  type: DependencyType;
  lag: number; // in working days
}

export interface TaskTemplate {
  /** Set when the activity belongs to one location of a multi-location job. */
  locationId?: string;
  locationLabel?: string;
  /** The template code this was expanded from, shared by every location's copy. */
  baseCode?: string;
  /**
   * Set when a fixed duration written for the whole scheme was divided
   * between locations, so the basis can say so instead of quietly reporting
   * a smaller number than the template holds.
   */
  apportioned?: { whole: number; locations: number };
  code: string;
  name: string;
  phase: string;
  /**
   * One per building, never one per storey, when the stack is scheduled floor
   * by floor. STACK_WIDE_PHASES covers whole phases; this covers the
   * activities inside a per-floor phase that a building only has once - the
   * roof slab sits in STRUCTURE, and a building tops out and becomes
   * watertight once however many storeys it has.
   *
   * Declared per template on purpose: the same code means different things in
   * different networks. ST2 is the single roof slab in the concrete networks
   * and per-floor "Secondary Steel & Bracing" in the steel one, so inferring
   * this from the code would be wrong in one of them.
   */
  stackWide?: boolean;
  durationFormula: DurationFormula;
  defaultDays?: number;
  minDays?: number;
  isMilestone?: boolean;
  quantityUnit?: string;
  predecessors: TemplatePredecessor[];
}

export interface ProductivityRates {
  foundationM3PerDay: number;
  structureFloorDays: number;
  masonryM2PerDay: number;
  plasteringM2PerDay: number;
  flooringM2PerDay: number;
  mepRoughInDaysPerFloor: number;
  paintingM2PerDay: number;
}

export interface ProjectInputs {
  totalAreaSqm: number;
  numberOfFloors: number;
  numberOfUnits: number;
  numberOfBasements: number;
  /** Separate blocks on the site. Drives per-building facade and perimeter. */
  numberOfBuildings?: number;
  crewSize: number;
  /** Number of crews assigned to quantity-driven trades (§11/§15). */
  crews?: number;
  /**
   * Volumetric modules, for the modular network.
   *
   * Stated rather than derived: a one-bedroom flat is often one module and a
   * three-bedroom house three or four, so floor area alone cannot say.
   */
  moduleCount?: number;
  /**
   * Schedule each building (or floor) as its own set of activities, so trades
   * can work different locations at once and a gang moves between them.
   * Absent means one set of activities for the whole project, as before.
   */
  perLocation?: boolean;
  /**
   * Seasonal working windows. Absent means weather is not modelled at all,
   * which is what every project did before and what any location other than
   * the one hard-coded climate still does.
   */
  climate?: import("./weather").Climate;
  /** Project-specific productivity rates overriding the default library. */
  productivityOverrides?: import("./productivity").ProductivityRate[];
  productivityRates: ProductivityRates;
  constructionMethod: ConstructionMethod;
  buildingType: BuildingType;
  startDate: Date;
  /** Contractual completion date. Drives the CPM deadline and §35 feasibility. */
  targetEndDate?: Date;
  workingDaysPerWeek: number; // 5 | 6 | 7
  /** Explicit week mask (index 0 = Sunday). Overrides workingDaysPerWeek. */
  workingWeek?: boolean[];
  workingHoursPerDay?: number;
  holidays?: Date[];
  permitWeeks?: number;
  /**
   * Country, for the statutory consent profile and the holiday calendar.
   *
   * Consent is not a global constant. The engine used to apply 63 calendar
   * days to Astana, Tbilisi and Berlin alike; Germany's observed
   * receipt-to-permit in a large city is 233 days.
   */
  country?: string;
  /**
   * Site and terrain conditions, per СП РК 1.03-101-2013* cl. 4.8-4.11. Only
   * one of these may raise the duration - see `siteCoefficient`.
   */
  siteConditions?: {
    /** Constrained or dense urban site, or a heritage setting. */
    constrained?: boolean;
    /** At or above 1,500 m. */
    mountain?: boolean;
    desert?: boolean;
    /** Seismicity 7 or above. True for Almaty. */
    seismic?: boolean;
  };
  /**
   * Shift working. The norm's tabulated durations already assume main
   * machines on two shifts, so this is not a 1x/2x/3x lever: moving
   * everything to two shifts earns 10% and to three shifts 20%.
   */
  shiftPattern?: "BASELINE" | "TWO_SHIFT" | "THREE_SHIFT";
  /**
   * The job is worked through the cold with heating and hoarding rather than
   * at the mercy of the air temperature.
   *
   * Concrete is then taken to cure at ENCLOSURE_TEMP_C instead of the month's
   * mean, which removes the cure stretch; the protection work itself is still
   * charged, because enclosing, heating and monitoring is real labour. This is
   * ordinary winter practice wherever winter is real - the standards prescribe
   * the method rather than forbidding the season - and it is the difference
   * between a programme that works through February and one that waits for
   * spring.
   *
   * The money it costs - fuel, plant, enclosure, the extra gang - is NOT
   * modelled. See WINTER_MEASURES_COST_NOT_MODELLED.
   */
  winterMeasures?: boolean;
  /**
   * Storeys in the whole building, for the norm's low-rise test.
   *
   * Distinct from `numberOfFloors` because per-location scheduling splits a
   * stack into one set of activities per floor and sets `numberOfFloors` to 1
   * on each. Reading the storey test off that made every activity of a
   * nine-storey tower look like a bungalow and earned it the x0.7 low-rise
   * coefficient - a 30% discount on the whole programme, applied silently and
   * only when a planner turned per-location scheduling on.
   */
  normStoreys?: number;
  nearCriticalThreshold?: number;
  watchThreshold?: number;
  /**
   * Work already finished before the programme starts. Design and consent are
   * routinely complete before a contractor is appointed; carrying them at full
   * duration pushes every site date out by months.
   */
  designComplete?: boolean;
  permitsObtained?: boolean;
  procurementPlaced?: boolean;
}

export interface TaskWithDuration extends TaskTemplate {
  /** Working days spanned but not worked, because the season shuts the trade out. */
  weatherDelayDays?: number;
  durationDays: number;
  quantity?: number;
  /** How the duration was derived — shown to the user so a date is defensible. */
  durationBasis?: string;
  /** How the quantity was measured. */
  quantityDerivation?: string;
  /** Productivity rate used, or undefined when none is configured. */
  productivityCode?: string;
}

// Date constraints, using Primavera/MS-Project semantics.
//   SNET — Start No Earlier Than    FNLT — Finish No Later Than
//   MSO  — Must Start On            MFO  — Must Finish On
export type ConstraintType = "SNET" | "FNLT" | "MSO" | "MFO";

export interface ScheduleConstraint {
  type: ConstraintType;
  offset: number; // working-day offset from project start
}

// How close to critical an activity sits. §9 requires more than a binary flag.
export type CriticalityBand =
  | "CRITICAL"
  | "NEAR_CRITICAL"
  | "WATCH"
  | "NORMAL";

export interface ScheduleNode {
  taskId: string; // template code
  durationDays: number;
  predecessors: { taskId: string; type: DependencyType; lag: number }[];
  constraint?: ScheduleConstraint;
  es: number; // early start (working-day offset)
  ef: number; // early finish
  ls: number; // late start
  lf: number; // late finish
  float: number; // total float
  freeFloat: number; // slip available without moving any successor
  isCritical: boolean;
  band: CriticalityBand;
}

export interface CpmOptions {
  // Required project finish, as a working-day offset. When the network cannot
  // meet it, total float goes negative rather than being clamped to zero.
  deadline?: number;
  nearCriticalThreshold?: number; // default 5 working days
  watchThreshold?: number; // default 10 working days
}

export interface CpmResult {
  nodes: ScheduleNode[];
  projectDuration: number; // earliest achievable finish, in working days
  deadline?: number;
  isFeasible: boolean;
  criticalPaths: string[][];
}

export interface GeneratedTask {
  /** Set when the activity belongs to one location of a multi-location job. */
  locationId?: string;
  locationLabel?: string;
  /** The template code this was expanded from; the trade's crew pool. */
  baseCode?: string;
  /**
   * Working days the activity spans but cannot work, because its trade is
   * shut out by the season. Separate from durationDays on purpose: the work
   * content does not change when winter interrupts it, and anything sizing a
   * crew from quantity over duration needs the work content, not the span.
   */
  weatherDelayDays?: number;
  code: string;
  name: string;
  phase: string;
  description?: string;
  durationDays: number;
  plannedStartDate: Date;
  plannedEndDate: Date;
  isCritical: boolean;
  isMilestone: boolean;
  floatDays: number;
  freeFloatDays: number;
  band: CriticalityBand;
  earlyStartOffset: number;
  earlyFinishOffset: number;
  lateStartOffset: number;
  lateFinishOffset: number;
  sortOrder: number;
  color: string;
  quantity?: number;
  quantityUnit?: string;
  durationBasis?: string;
  quantityDerivation?: string;
  productivityCode?: string;
  predecessors: TemplatePredecessor[];
}

/** §35 — is the requested completion date reachable, and if not, by how much? */
export interface FeasibilityReport {
  targetEndDate?: Date;
  requiredWorkingDays: number;
  availableWorkingDays?: number;
  gapWorkingDays: number; // >0 means the target cannot be met
  isFeasible: boolean;
}

import type { ResourceConflict } from "./resources";

export interface GeneratedSchedule {
  tasks: GeneratedTask[];
  projectDurationWorkingDays: number;
  projectEndDate: Date;
  criticalPathCodes: string[];
  criticalPaths: string[][];
  feasibility: FeasibilityReport;
  /** How the work was divided, when it was scheduled location by location. */
  locations?: { id: string; label: string }[];
  /**
   * Crews asked to be in two places at once. Should always be empty: the
   * levelling is done with real dependencies, so a conflict here means the
   * expansion and the capacity model disagree.
   */
  resourceConflicts?: ResourceConflict[];
  /**
   * What the climate cost this programme.
   *
   * Reported because projectDurationWorkingDays alone misleads here: it is
   * elapsed working days from this project's own start, so a job that begins
   * in December shows a shorter programme than one beginning in April while
   * finishing three months later - the December start simply does not count
   * the autumn it never used. The finish date is the figure to compare; these
   * numbers say how much of the programme is weather.
   */
  weather?: {
    /** Activities held back until a month their trade can work in. */
    deferredTasks: number;
    /** Working days inside activity spans that cannot be worked. */
    /** Gang-days lost across every activity. Not all different days. */
    lostWorkingDays: number;
    /** Of those, the ones that moved the handover date. */
    lostOnCriticalPath: number;
    /** The activity that loses the most, for the headline. */
    worstTaskCode?: string;
  };
}
