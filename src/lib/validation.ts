import { z } from "zod";
import { unknownRateCodes } from "@/engine/productivity";

export const BUILDING_TYPE_VALUES = [
  "RESIDENTIAL_APARTMENT",
  "RESIDENTIAL_HOUSE",
  "COMMERCIAL_OFFICE",
  "COMMERCIAL_RETAIL",
  "INDUSTRIAL_WAREHOUSE",
  "MIXED_USE",
  "HOSPITALITY",
  "HEALTHCARE",
  "EDUCATION",
  "INFRASTRUCTURE",
] as const;

export const CONSTRUCTION_METHOD_VALUES = [
  "REINFORCED_CONCRETE",
  "MASONRY_BLOCKWORK",
  "STEEL_FRAME",
  "TIMBER_FRAME",
  "PRECAST_CONCRETE",
  "MODULAR",
  "AAC_PANELS",
  "AAC_BLOCKS",
  "HYBRID",
] as const;

/**
 * Productivity a project states, keyed on the library's own rate codes.
 *
 * This replaced seven generic fields (foundationM3PerDay, masonryM2PerDay and
 * so on) that did not line up with anything the engine measures: masonry was
 * quoted at 8 m²/day against an AAC panel rate of 80, so feeding the form
 * through as it stood added 107 days to a project nobody had edited. Keying
 * on the rate code means a figure is compared with the figure it replaces.
 *
 * An unknown code is rejected here rather than dropped silently, because a
 * misspelled code would otherwise look like a rate that had been set.
 */
export const productivityOverridesSchema = z
  .record(z.string(), z.number().positive())
  .refine(
    (map) => unknownRateCodes(map).length === 0,
    (map) => ({
      message: `Unknown productivity rate code(s): ${unknownRateCodes(map).join(", ")}`,
    }),
  );

/**
 * A completion date must come after the start date.
 *
 * Not a tight programme - a contradiction. The engine answers one by producing
 * a schedule that misses the target by its own entire length, and the create
 * wizard gated only on startDate being PRESENT, so the pair was never compared
 * anywhere before the work was planned.
 *
 * On update the check only applies when both halves arrive together: a planner
 * moving one of them is compared against the stored value by the route, not
 * against a field that is not in the request.
 */
function targetAfterStart(
  value: { startDate?: string | null; targetEndDate?: string | null },
  ctx: z.RefinementCtx,
) {
  if (!value.startDate || !value.targetEndDate) return;
  const start = new Date(value.startDate).getTime();
  const target = new Date(value.targetEndDate).getTime();
  if (Number.isNaN(start) || Number.isNaN(target)) return;
  if (target <= start) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["targetEndDate"],
      message: "Target completion must be after the start date.",
    });
  }
}

export const createProjectSchema = z
  .object({
    name: z.string().min(2),
    code: z.string().min(2),
    clientName: z.string().optional().nullable(),
    description: z.string().optional().nullable(),
    country: z.string().min(2),
    city: z.string().min(1),
    address: z.string().optional().nullable(),
    buildingType: z.enum(BUILDING_TYPE_VALUES),
    constructionMethod: z.enum(CONSTRUCTION_METHOD_VALUES),
    totalAreaSqm: z.number().positive(),
    numberOfFloors: z.number().int().positive(),
    numberOfUnits: z.number().int().nonnegative().optional().nullable(),
    numberOfBasements: z.number().int().nonnegative().default(0),
    numberOfBuildings: z.number().int().positive().default(1),
    // Nullable, not merely optional: null is the "Automatic" setting, meaning
    // nobody has said and the engine decides from the building's shape. With
    // .optional() alone a JSON null fails validation and the setting cannot be
    // saved at all.
    perLocation: z.boolean().optional().nullable(),
    // Tri-state like perLocation - null is "let the fit search decide".
    winterMeasures: z.boolean().optional().nullable(),
    moduleCount: z.number().int().positive().optional().nullable(),
    startDate: z.string(),
    targetEndDate: z.string().optional().nullable(),
    workingDaysPerWeek: z.number().int().min(1).max(7).default(5),
    workingHoursPerDay: z.number().int().min(1).max(24).default(8),
    currency: z.string().default("USD"),
    crewSize: z.number().int().positive().default(20),
    crewsPerTrade: z.number().int().positive().default(1),
    permitWeeks: z.number().int().positive().optional().nullable(),
    productivityOverrides: productivityOverridesSchema.optional(),
  })
  .superRefine(targetAfterStart);

export type CreateProjectInput = z.infer<typeof createProjectSchema>;

// Everything a planner may change after creation. Deliberately includes the
// fields that drive the schedule — area, floors, method, dates, calendar —
// because those are exactly the ones that turn out to be wrong first.
export const updateProjectSchema = z
  .object({
    name: z.string().min(2).optional(),
    clientName: z.string().optional().nullable(),
    description: z.string().optional().nullable(),
    country: z.string().min(2).optional(),
    city: z.string().min(1).optional(),
    address: z.string().optional().nullable(),
    buildingType: z.enum(BUILDING_TYPE_VALUES).optional(),
    constructionMethod: z.enum(CONSTRUCTION_METHOD_VALUES).optional(),
    totalAreaSqm: z.number().positive().optional(),
    numberOfFloors: z.number().int().positive().optional(),
    numberOfUnits: z.number().int().nonnegative().optional().nullable(),
    numberOfBasements: z.number().int().nonnegative().optional(),
    numberOfBuildings: z.number().int().positive().optional(),
    // Nullable, not merely optional: null is the "Automatic" setting, meaning
    // nobody has said and the engine decides from the building's shape. With
    // .optional() alone a JSON null fails validation and the setting cannot be
    // saved at all.
    perLocation: z.boolean().optional().nullable(),
    // Tri-state like perLocation - null is "let the fit search decide".
    winterMeasures: z.boolean().optional().nullable(),
    moduleCount: z.number().int().positive().optional().nullable(),
    // Resourcing, persisted so a regenerated schedule comes back the same.
    crewSize: z.number().int().positive().optional(),
    crewsPerTrade: z.number().int().positive().optional(),
    permitWeeks: z.number().int().positive().optional().nullable(),
    productivityOverrides: productivityOverridesSchema.optional(),
    startDate: z.string().optional(),
    targetEndDate: z.string().optional().nullable(),
    workingDaysPerWeek: z.number().int().min(1).max(7).optional(),
    workingHoursPerDay: z.number().int().min(1).max(24).optional(),
    currency: z.string().optional(),
    status: z.string().optional(),
    nearCriticalThresholdDays: z.number().int().nonnegative().optional(),
    watchThresholdDays: z.number().int().nonnegative().optional(),
    // Work already finished before the programme starts.
    designComplete: z.boolean().optional(),
    permitsObtained: z.boolean().optional(),
    procurementPlaced: z.boolean().optional(),
  })
  .superRefine(targetAfterStart);

export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;

export const updateTaskSchema = z.object({
  progressPct: z.number().min(0).max(100).optional(),
  status: z
    .enum([
      "NOT_STARTED",
      "IN_PROGRESS",
      "COMPLETED",
      "DELAYED",
      "ON_HOLD",
      "CANCELLED",
    ])
    .optional(),
  plannedStartDate: z.string().optional(),
  plannedEndDate: z.string().optional(),
  actualStartDate: z.string().optional().nullable(),
  actualEndDate: z.string().optional().nullable(),
  // §25 — remaining duration is reported independently of percent complete,
  // because 50% complete does not imply 50% of the duration remains.
  remainingDurationDays: z.number().int().nonnegative().optional().nullable(),
  // §26 — quantity installed to date, for physical progress.
  actualQuantity: z.number().nonnegative().optional().nullable(),
  /**
   * Why, in words. Task has no column for it: this reaches the audit entry,
   * which is where the original wording survives and where a later "why are
   * we late" has to look.
   */
  reason: z.string().max(500).optional(),
});

export const delayTaskSchema = z.object({
  newEndDate: z.string(),
});

export const raciUpdateSchema = z.object({
  updates: z.array(
    z.object({
      taskId: z.string(),
      partyId: z.string(),
      raciRole: z
        .enum(["RESPONSIBLE", "ACCOUNTABLE", "CONSULTED", "INFORMED"])
        .nullable(),
    }),
  ),
});
