// Every number this engine assumes rather than derives, in one place.
//
// The rule is that no duration may appear in a schedule without a traceable
// origin. Quantities come from the takeoff, rates come from the productivity
// library, and durations follow from the two. What is left over — default
// consent periods, conversions between calendar and working time — lives here,
// labelled, so a planner can see exactly which figures still need a human to
// confirm them.
//
// Nothing here is a measured value. Every entry is marked
// "ASSUMPTION – to be validated" and is listed back to the user.

import { MAX_LOCATIONS, PROJECT_LEVEL_PHASES } from "./locations";
import {
  ASTANA_MONTHLY_MEAN_C,
  KAZAKHSTAN_FIXED_HOLIDAYS,
} from "./weather";

export const ASSUMPTION_STATUS = "ASSUMPTION – to be validated" as const;

export interface EngineAssumption {
  code: string;
  value: string;
  what: string;
  why: string;
  status: typeof ASSUMPTION_STATUS;
}

// ─── Values ────────────────────────────────────────────────────────

/**
 * Consent period used when a project does not state one.
 *
 * Previously an unset `permitWeeks` meant a bare 42 working days, which is a
 * different thing in every working week. Expressing the default in calendar
 * weeks means it converts the same way an explicit value does.
 */
export const DEFAULT_PERMIT_WEEKS = 6;

/**
 * Periods the client has confirmed run on calendar time: statutory review and
 * supplier lead times. A factory does not add a week to its lead time because
 * the site has started working Saturdays.
 *
 * Keyed by duration formula so the calculator cannot convert one and miss
 * another.
 */
export const CALENDAR_DAY_PERIODS: Record<string, number> = {
  BUILDING_PERMIT: 21,
  PROCUREMENT_STRUCTURE: 28,
  PROCUREMENT_MEP: 45,
  PROCUREMENT_WINDOWS: 56,
};

/** Plain-language label for each, used in the duration explanation. */
export const CALENDAR_PERIOD_LABELS: Record<string, string> = {
  BUILDING_PERMIT: "statutory review",
  PROCUREMENT_STRUCTURE: "supplier lead time for the frame",
  PROCUREMENT_MEP: "supplier lead time for MEP plant",
  PROCUREMENT_WINDOWS: "supplier lead time for windows and facade",
};

/**
 * Method-specific outputs and cycles, all invented for the method networks.
 *
 * The two factory rates are the weakest figures in the engine. A precast
 * yard's or module factory's output is a commercial fact about one supplier
 * and its order book, not a construction norm, and it almost certainly
 * belongs on the project rather than in a shared library.
 */
export const AAC_FLOOR_PANEL_M2_PER_DAY = 120;
export const AAC_SKIM_M2_PER_DAY = 200;
export const PRECAST_CAST_M2_PER_DAY = 150;
export const PRECAST_TOPPING_M2_PER_DAY = 250;
export const PRECAST_JOINT_M_PER_DAY = 80;
export const MODULE_MANUFACTURE_PER_DAY = 2;
export const MODULE_FITOUT_PER_DAY = 1.5;
export const MODULE_SET_PER_DAY = 6;
export const MODULE_CONNECT_PER_DAY = 4;
export const MODULE_SEAL_M_PER_DAY = 60;

/**
 * Curing cycles per floor, by method.
 *
 * Each is the irreducible wet element of an otherwise dry system: AAC erects
 * dry but ties each floor with an in-situ ring beam, precast erects dry but
 * needs an in-situ structural topping, and modular removes neither because
 * its cores are cast in place.
 */
export const AAC_RING_BEAM_CYCLE_DAYS_PER_FLOOR = 3;
export const PRECAST_TOPPING_CYCLE_DAYS_PER_FLOOR = 4;

/**
 * Storeys at or above which a modular building has an in-situ core.
 *
 * A block tall enough to need a lift has a cast stair and lift core that the
 * modules stack around. Two-storey modular housing does not: its stair is
 * inside a module and arrives with it. Without this, twelve two-storey houses
 * are charged 240 days for cores that do not exist.
 */
export const CORE_MIN_FLOORS = 4;

/** Modules per residential unit when a project does not state a count. */
export const DEFAULT_MODULES_PER_UNIT = 1;

/** Excavation depth per basement level, floor to floor. */
export const BASEMENT_DEPTH_M = 3.5;

/**
 * Whole-crew output for reinforced-concrete retaining wall, measured on the
 * wall face: formwork, reinforcement, pour and strike as one cycle.
 *
 * The library had no RC walling rate at all, which is why basement walls were
 * a flat 21 days times a method factor and took the same time at two levels as
 * at one.
 */
export const BASEMENT_WALL_M2_PER_DAY = 30;

/**
 * Irreducible time per basement level, in working days.
 *
 * A retaining wall is cast in lifts, and each lift has to cure before the
 * formwork is struck and the next is set. Labour does not compress curing, so
 * no crew count takes a level below this — the same reasoning as the
 * superstructure cycle, applied downwards.
 *
 * Deliberately NOT taken from the superstructure method: a basement is
 * reinforced concrete whether the frame above it is timber, steel or modular.
 */
export const BASEMENT_WALL_CYCLE_DAYS_PER_LEVEL = 10;

// ─── Calendar / working-time conversions ───────────────────────────

/**
 * Working days available per calendar week.
 *
 * An explicit seven-slot `workingWeek` mask wins over the days-per-week count,
 * because a project may work Monday to Thursday and still report 4.
 */
export function workingDaysInWeek(inputs: {
  workingDaysPerWeek: number;
  workingWeek?: boolean[];
}): number {
  const mask = inputs.workingWeek;
  if (mask && mask.length === 7) {
    const open = mask.filter(Boolean).length;
    if (open > 0) return open;
  }
  return Math.min(Math.max(inputs.workingDaysPerWeek, 1), 7);
}

/**
 * Converts a period that elapses in calendar time into the working-day
 * duration the CPM solver needs.
 *
 * An authority reviewing an application, a factory running a production slot
 * and concrete curing all consume calendar time: they do not pause because the
 * site does. The solver works in working days, so the elapsed period has to be
 * expressed as the number of site days it covers — six calendar weeks is 30
 * working days on a five-day week and 42 on a seven-day week, and both describe
 * the same six weeks on the wall.
 *
 * This deliberately ignores public holidays: including them would make the
 * duration depend on when the activity happens to land, which is not known
 * until the network is solved.
 */
export function calendarWeeksToWorkingDays(
  weeks: number,
  workingDaysPerWeek: number
): number {
  return Math.max(1, Math.round(weeks * workingDaysPerWeek));
}

/** As above, for a period quoted in calendar days. */
export function calendarDaysToWorkingDays(
  days: number,
  workingDaysPerWeek: number
): number {
  return Math.max(1, Math.ceil((days * workingDaysPerWeek) / 7));
}

// ─── Registry, surfaced to the user ────────────────────────────────

export const ENGINE_ASSUMPTIONS: EngineAssumption[] = [
  {
    code: "DEFAULT_PERMIT_WEEKS",
    value: `${DEFAULT_PERMIT_WEEKS} calendar weeks`,
    what: "Planning consent period when the project does not state one.",
    why: "Placeholder for a jurisdiction-specific statutory period. Astana, Dubai and Berlin differ by months.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "METHOD_MODIFIERS",
    value:
      "steel 0.70, AAC panels 0.75, hybrid 0.72 unsourced; float buffers 8-20% all unsourced",
    what: "Structure duration and float buffer by construction method.",
    why: "Lived in constants.ts and was registered nowhere, so the engine's promise that no duration appears without a traceable origin was not kept for the figures driving every structural activity. Masonry and AAC blocks are now sourced to СП РК 1.03-102-2014* Табл. Б.5.1.1 (see NORMATIVE_VALUES); precast, modular and timber are corroborated; these three are not, and no float buffer is.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "STRUCTURE_CYCLE_DAYS_PER_FLOOR",
    value: "RC 10 days per floor, down to modular 3",
    what: "Irreducible formwork-rebar-pour-cure-strike cycle per storey.",
    why: "Entirely unsourced, and registered nowhere until now. The cure component is the part that matters and it is no longer flat: COLD_CURE_FACTOR lengthens it in winter from the DIN minimum-curing table and Astana distripping practice. The base cycle itself still needs a planner.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "PERMIT_HOLIDAYS_IGNORED",
    value: "public holidays excluded",
    what: "Calendar-to-working-day conversion counts only the working week, not public holidays.",
    why: "Including them would make a duration depend on the dates the solver has not yet chosen. Overstates site days available during a holiday-heavy period.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "NO_BASEMENT_SLAB_DPM",
    value: "sheet DPM at 800 m²/day",
    what: "With no basement, the waterproofing activity is a sheet damp-proof membrane over the footprint rather than applied tanking to retaining walls.",
    why: "Rate is taken from the existing SLAB_MEMBRANE library entry, itself unvalidated. The 1.05 lap-and-upstand allowance on footprint area is also an assumption.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "DPM_PRECEDES_SLAB",
    value: "E1 -> F3 -> F1",
    what: "With no basement the membrane is laid after excavation and before the slab pour.",
    why: "Correct sequence on site, but the blinding layer the DPM is laid on is not modelled as its own activity — its time is absorbed into excavation.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "CALENDAR_DAY_PERIODS",
    value: "building permit 21, frame 28, MEP 45, windows 56 calendar days",
    what: "Statutory review and supplier lead times, converted to working days through the project's working week.",
    why: "Confirmed as calendar periods by the client, but the figures themselves are the engine's originals and were never sourced. Lead times in particular are market- and order-book-dependent: they belong on a procurement register per supplier, not in a constant.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "METHOD_RATES",
    value: `AAC floor panel ${AAC_FLOOR_PANEL_M2_PER_DAY}, AAC skim ${AAC_SKIM_M2_PER_DAY}, precast topping ${PRECAST_TOPPING_M2_PER_DAY}, precast joint ${PRECAST_JOINT_M_PER_DAY} m/day, module set ${MODULE_SET_PER_DAY}/day, module connect ${MODULE_CONNECT_PER_DAY}/day, module seal ${MODULE_SEAL_M_PER_DAY} m/day`,
    what: "Site outputs for the AAC, precast and modular networks.",
    why: "Invented for Phase 1 item 3; none is sourced. Module setting is the most defensible (crane-limited, 6 a day is a common figure) and the AAC skim rate the least — it depends on whether the finish is a 3 mm skim or a 5 mm levelling coat.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "FACTORY_RATES",
    value: `precast casting ${PRECAST_CAST_M2_PER_DAY} m²/day, module manufacture ${MODULE_MANUFACTURE_PER_DAY}/day, module fit-out ${MODULE_FITOUT_PER_DAY}/day`,
    what: "Off-site production output, which drives when elements and modules reach the site.",
    why: "The weakest figures in the engine, and they sit on the critical path for both methods. A factory's output is a commercial fact about one supplier and its order book, not a construction norm. These should move onto the project — or onto a supplier record — rather than stay in a shared library.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "METHOD_CYCLES",
    value: `AAC ring beam ${AAC_RING_BEAM_CYCLE_DAYS_PER_FLOOR} d/floor, precast topping ${PRECAST_TOPPING_CYCLE_DAYS_PER_FLOOR} d/floor, modular cores at the reinforced-concrete cycle`,
    what: "The irreducible wet element of each otherwise dry system.",
    why: "Assumes one ring beam pour and one topping pour per floor. Modular keeps the full RC cycle on its cores, which is right for an apartment block with a lift core and overstated for two-storey modular housing, where the 'core' is a staircase — that case probably wants CORE1 removed rather than shortened.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "CRANEAGE_NOT_MODELLED",
    value: "precast erection and module setting scale with crews",
    what: "Both are governed on site by crane hours and lift sequence, not by how many fixers are available.",
    why: "Adding crews shortens them in this model when it would not on site. A second crane is a procurement decision, not a labour one. Needs a crane constraint, which is Phase 2 work.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "CORE_MIN_FLOORS",
    value: `${CORE_MIN_FLOORS} storeys`,
    what: "Modular buildings at or above this height get an in-situ reinforced-concrete stair and lift core; below it the stair arrives inside a module.",
    why: "A threshold standing in for a design decision. The real question is whether the scheme has a lift, which depends on the building and the local code, not on storey count alone.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "DEFAULT_MODULES_PER_UNIT",
    value: `${DEFAULT_MODULES_PER_UNIT} module per unit`,
    what: "Used only when a modular project does not state a module count.",
    why: "A one-bedroom flat is often one module and a three-bedroom house three or four, so this is a floor, not an estimate. The form asks for the real figure.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "BASEMENT_DEPTH_M",
    value: `${BASEMENT_DEPTH_M} m per level`,
    what: "Floor-to-floor depth of a basement level. Drives excavation volume, tanking area and now basement wall area.",
    why: "A single figure for every building type. A car park level and a plant room are not the same height.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "BASEMENT_WALL_M2_PER_DAY",
    value: `${BASEMENT_WALL_M2_PER_DAY} m²/day per crew`,
    what: "Reinforced-concrete retaining wall output, measured on the wall face, covering formwork, reinforcement, pour and strike.",
    why: "Invented for this fix — the library had no RC walling rate. Needs a planner's figure, and it should probably vary with wall thickness and whether the formwork is proprietary panel or traditional.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "BASEMENT_WALL_CYCLE_DAYS_PER_LEVEL",
    value: `${BASEMENT_WALL_CYCLE_DAYS_PER_LEVEL} working days per level`,
    what: "Irreducible lift cycle per basement level: no crew count goes below it.",
    why: "Taken by analogy from the reinforced-concrete superstructure cycle. Assumes one lift sequence per level, which is optimistic for a deep level cast in two or three lifts.",
    status: ASSUMPTION_STATUS,
  },
  // ── Item 6: seasons and statutory holidays ──

  {
    code: "CLIMATE_COVERS_TWO_CITIES",
    value: "Astana and Almaty only",
    what: "Which locations the engine holds climate data for.",
    why: "The arrays themselves are now verified station figures and have moved to NORMATIVE_VALUES. What remains an assumption is the coverage: every city other than these two is still scheduled with no weather at all, which is deliberate - guessing Astana's winter for a job in Tbilisi would be far worse than modelling none - but it means a Georgian or German programme carries no seasonal allowance whatever.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "WEATHER_THRESHOLDS",
    value: "earthworks -5 °C, facade and external works +5 °C",
    what: "The temperature thresholds that are still invented rather than sourced.",
    why: "Concrete, masonry and membranes now carry sourced regimes and have moved to NORMATIVE_VALUES. These three have not. No source anywhere gives a temperature limit for excavating frozen ground, for paving or for planting. Facade is worse than unsourced: the German '+5 °C for render and paint' figures were checked and did not verify against any ATV text, and the defensible replacement is a dew-point rule - surface at least 3 °C above the ambient dew point - which needs data this engine does not hold. All three keep the value they always had rather than being loosened on an absence of evidence.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "WEATHER_ON_MONTHLY_MEANS",
    value: "one factor per calendar month",
    what: "Cold is applied a month at a time, from the month's mean temperature.",
    why: "The curing table this now drives is keyed on the concrete's SURFACE temperature and is being fed the month's mean AIR temperature, which overstates the penalty - concrete is placed in daylight and generates its own heat. Astana is below +15 °C for nine months, so only June to August escape, which comes to roughly +12% on a 9-storey Astana frame. The direction is right and the bands are published; the magnitude is probably high, and is left high rather than tuned because no source gives an air-to-surface offset. No published rule works this way either. МДС 12-48.2009's test is explicitly a two-condition DAILY one - mean below +5 °C and minimum below 0 °C - and BUAK, the only fully numeric legally operative ruleset found, works on hourly measured quantities at a named station. A monthly mean also cannot tell Astana from Almaty as sharply as it should: both show five months under +5 °C despite a 9.9 °C gap in January. The fix is to run daily or hourly criteria over real series rather than to refine the array.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "KZ_HOLIDAYS_FIXED_ONLY",
    value: `${KAZAKHSTAN_FIXED_HOLIDAYS.length} fixed dates`,
    what: "Kazakhstan's fixed-date public holidays are applied as non-working days.",
    why: "Kurban Ait follows the Hajj and moves each year, so it is missing entirely — roughly one working day a year unaccounted for. Constitution Day on 30 August is included, though sources disagree on whether it is still a non-working day. Neither the weekend-substitution rule nor bridging days is modelled.",
    status: ASSUMPTION_STATUS,
  },
  // ── Phase 2: house-by-house scheduling ──

  {
    code: "LOCATION_SPLIT_RULE",
    value: "separate buildings first, then floors for stacked types",
    what: "How a project's work is divided into locations.",
    why: "Separate buildings win over floors, and the two are never combined, so twelve eight-storey blocks are scheduled as twelve locations and not ninety-six. A real programme would often zone a large floor plate as well, which this does not do.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "CREW_POOL_IS_ACTIVITY_CODE",
    value: "one gang per activity code",
    what: "The same activity in two locations is taken to need the same gang, and different activities never compete for one.",
    why: "A stand-in for a real trade register. It is right that one groundworks gang moves between houses, but it also treats carpentry second fix and painting as separate pools when a small contractor may run one squad across both - and conversely never lets a plastering gang help with screeds.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "PROJECT_LEVEL_PHASES",
    value: [...PROJECT_LEVEL_PHASES].join(", "),
    what: "Phases kept once for the whole job rather than repeated per location.",
    why: "Design, permits, procurement, shared site works and closeout are project-wide, as the brief asks. Inspections and commissioning are the arguable ones: on a twelve-house estate each house is usually signed off and handed over on its own, so a phased-handover scheme would want these per location.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "EARTHWORKS_PER_LOCATION",
    value: "per house, but once per stack",
    what: "Excavation is generated per house on a BUILDING split, and once for the whole building on a FLOOR split.",
    why: "Each house has its own dig and pad, so a gang moving between them is right. But bulk cut and fill across a sloping site is one shared operation, and this model cannot express the mix of the two. A nine-storey block has one dig, not nine - see STACK_WIDE_PHASES, which was added after per-floor copies were found carrying the whole building's quantity each.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "STACK_WIDE_PHASES",
    value: "earthworks, foundations and roof are not divided by floor",
    what: "Which phases stay single when a building is scheduled floor by floor.",
    why: "A nine-storey block has one excavation, one foundation and one roof; splitting them by storey produced nine of each, and because below-ground quantities come from the building footprint rather than a location's floor area, every copy dug the whole basement. The judgement to draw the line at exactly these three is a modelling decision rather than a published rule - a planner building a stepped or terraced block with foundations at several levels would need it drawn differently.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "MIN_FLOORS_FOR_FLOW",
    value: "3 storeys",
    what: "How tall a stack must be before it is scheduled floor by floor by default.",
    why: "A trade flow needs three zones to exist: one being worked by the leading trade, one by the trade behind it, one already finished. Measured against the Kazakh norm, splitting a 2-storey block moves it 1.26x -> 1.20x while raising the task count from 29 to 45; a 3-storey block moves 1.55x -> 1.31x and a 9-storey one 2.04x -> 1.32x. Three is where the accuracy starts to pay for the network it costs, which is a judgement about that trade-off and not a figure anybody publishes.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "STACK_FLOWS_UPWARD",
    value: "every trade follows itself up the building, floor by floor",
    what: "A per-floor copy of any activity waits for the same activity on the floor below.",
    why: "For structure, envelope and roof this is gravity and not an assumption. For internal finishes it is a planning convention: a gang could legitimately work downwards from the top, or start in the middle, and some programmes do exactly that to get a show flat finished early. The engine applies one rule to all trades because it has no way to express the exception, and the conservative rule is the one that cannot produce a physically impossible programme.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "FIXED_DURATION_APPORTIONED",
    value: "divided by the number of locations, minimum one day",
    what: "A fixed duration written for the whole scheme is divided between locations when the activity is split per house.",
    why: "It conserves the work content, which is better than charging a 14-day scheme allowance twelve times over - that put every copy of Sanitaryware on the critical path. But dividing is itself a guess: a trade has a minimum sensible visit, and the one-day floor means twelve houses can total more than the original allowance.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "MAX_LOCATIONS",
    value: `${MAX_LOCATIONS} locations`,
    what: "Projects larger than this are scheduled with the first 40 locations only.",
    why: "A guard against a network too large to read or solve usefully. A genuine 200-house scheme needs phasing and release blocks, which is a planning decision rather than something to generate automatically - but the cap silently under-reports such a project, so it is surfaced to the user.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "WEATHER_STRETCHES_AND_DEFERS",
    value: "stretch under measures; defer only where the work genuinely stops",
    what: "Cold lengthens an activity rather than postponing it, except for the few trades with a real stop temperature.",
    why: "This replaced a model that deferred everything past the whole closed season, which deleted five months a year from an Astana programme and could not reproduce a project that exists. Two things a planner should still check: the stretch is derived from the cure table applied to the engine's own cycle composition, not published as a factor by anyone; and the model still will not pull a start EARLIER to fit an activity inside a warm window, so a long activity beginning in September works through the winter slowly rather than waiting for spring.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "WEATHER_DEFER_CAP",
    value: "500 working days",
    what: "How far an activity may be pushed while looking for a workable month.",
    why: "A guard, not a planning figure: a trade blocked in every month of the year would otherwise be searched for forever. Reaching this cap means the climate and the threshold disagree about whether the work is possible at all, which is a question for a planner rather than a date.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "AI_PREFILL_CONFIDENCE",
    value: "HIGH and MEDIUM pre-filled; LOW withheld",
    what: "A value the AI read from a document, or derived directly from one, is pre-filled into the new-project form. A value it inferred from convention is shown but left unticked.",
    why: "The line has to fall somewhere, and this is the conservative side of it: an inferred crew size that quietly becomes an input produces a schedule nobody chose. A planner should check whether 'derived' is also too generous for their documents - a unit count worked out from a schedule of accommodation is a different kind of claim from an area read off a drawing.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "AI_EFFORT",
    value: "medium effort, claude-opus-5-5",
    what: "How much the extraction model is allowed to think about a document before answering.",
    why: "Extraction is reading rather than reasoning, so medium is the starting point. If planners find it missing figures they would have caught, this is the first thing to raise - and the cost of raising it is tokens, not correctness.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "WINTER_MEASURES_FACTOR",
    value: "foundations and frame 1.25, masonry 1.30, roof 1.20",
    what: "The time surcharge for working under winter measures, used only for trades that have no cure to lengthen.",
    why: "No source in the whole body of research gives a winter-measures surcharge for any trade. The evidence quantifies cold in exactly two ways - the cure extension, which is sourced and is what the concrete trades actually use, and the hard floors on masonry and membranes. These four numbers have the right sign and a plausible magnitude and are otherwise mine. They matter most for masonry, which has no cure share and so is driven entirely by this figure. The first way to validate them is a contractor's own winter productivity records.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "KZ_RESPONSIBILITY_LEVEL",
    value: "3rd responsibility level assumed for every Kazakh project",
    what: "Which expertise period applies to a project: 15, 30, 45 or 60 working days.",
    why: "The periods themselves are sourced and differ by responsibility level, but nothing in the research states the criteria that put a given building in a given level - so the engine cannot derive it, and picking 3rd rather than the 45-day 1st/2nd class is a choice, not a finding. It understates consent for any object above the smallest class. A planner who knows their object's level should set permitWeeks directly, which overrides the whole stack.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "INSTITUTIONAL_PREP_BY_AREA",
    value: "building volume converted to floor area at a 4 m storey height",
    what: "Which preparatory-period band a school or hospital falls in.",
    why: "The norm keys institutional objects on capacity and building VOLUME in thousands of cubic metres. This engine holds only floor area, so the published volumes are divided by an assumed 4 m storey height to get area thresholds. The three bands and their month counts are sourced; the storey height is not, and a single-storey sports hall or a lab with deep services would sit in the wrong band.",
    status: ASSUMPTION_STATUS,
  },

  {
    code: "PARTITIONS_FOLLOW_THEIR_OWN_FLOOR",
    value: "PA1 follows ST1 of its own floor, not the roof slab",
    what: "What internal partitions wait for when a stack is scheduled floor by floor.",
    why: "The template had PA1 <- ST2, so every floor's partitions waited for the single roof slab - the building-wide wait that per-location scheduling exists to remove. It survived that change only because ST2 was itself being replicated per floor, so the two errors cancelled and neither showed. Partitions now follow their own floor's frame, as EN1 and MEP1 already did. ASSUMPTION - to be validated: partitions on floor N arguably need the slab ABOVE them, which is cast with floor N+1's frame, so this is one floor optimistic; no source was found for a partitions lag, and EN1 and MEP1 carry SS lags of 10 and 15 days with no source either.",
    status: ASSUMPTION_STATUS,
  },

  {
    code: "ENCLOSURE_TEMP_C",
    value: "+15 °C, the cure table's own baseline row",
    what: "The temperature winter measures are taken to hold concrete at.",
    why: "COLD_CURE_FACTOR's top row is 'at or above 15 °C, factor 1.0' - the temperature at which concrete gains strength at the rate the published cure periods assume - so heating to it removes the cure stretch rather than discounting it by an invented amount. Holding it inside a hoarded, heated frame is ordinary Kazakh winter practice and the standards prescribe the method rather than forbidding the season. Winter measures also LIFT the hard stops: a trade whose regime says it stops below a temperature is worked through that month inside the enclosure and charged the protection factor instead of losing the day, because the standards prescribe a method for the season rather than forbidding it. ASSUMPTION - to be validated: that site heating actually achieves and holds +15 °C, and that every stopped trade can in fact be enclosed. The engine cannot check either, so a site that hoards badly gets the schedule of a site that hoards well, and a trade that cannot practically be enclosed gets the schedule of one that can.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "WINTER_MEASURES_COST_NOT_MODELLED",
    value: "no figure at all",
    what: "What working the winter under heating and hoarding costs in money.",
    why: "Winter measures are now a lever the fit search can pull to hold a date, and on an Astana job they are often the lever that holds it. The TIME is modelled: the cure stops stretching and the protection work is charged through measuresFactor. The MONEY is not - fuel, heaters, hoarding, the extra gang and the plant hire are absent, so the schedule shows a date held and says nothing about the bill for holding it. No source in this engine's research gives a rate, and inventing one would be exactly the thing the standing rule forbids. A planner reading 'target met with winter measures' must price them separately.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "LABOUR_CROWDING_NOT_MODELLED",
    value: "crews divide work linearly and without limit",
    what: "Whether putting more gangs on one workface stops helping.",
    why: "effectiveOutputPerDay multiplies published crew output by the crew count with no congestion, workface-density or access penalty of any kind, and nothing caps the count: measured, 32 crews plaster 5,650 m2 inside a single 1,929 m2 floor plate in 3 days using 128 plasterers at full output, with no warning. The fit search therefore keeps its crew ceiling deliberately low - the recovery planner's own maxCrewsPerActivity of 6 is the nearest precedent in the repo - because a high crew count here is arithmetic rather than a plan. CRANEAGE_NOT_MODELLED records the narrower version of the same gap for precast and modules.",
    status: ASSUMPTION_STATUS,
  },

  {
    code: "FIT_SEARCH_SOLVE_BUDGET",
    value: "32 CPM solves per fit search",
    what: "How much work the search for a date-holding configuration may do.",
    why: "Each attempt is a full schedule generation including the weather convergence loop. On a small five-storey block that is about 37 ms, but it scales with the network and the worst case - an unreachable target, which is the case this feature exists to report on - sweeps every stage to the crew ceiling. Measured at 32.6 s on a large project, past the hosting platform's function limit, which returns a 504 and no schedule at all. This is a TIME budget, not a modelling claim: it does not assert that 32 configurations are enough to find the best programme, only that they are as many as a request may spend. When the crew range is wider than the budget the step widens so the range is still swept, and the ceiling is always tried.",
    status: ASSUMPTION_STATUS,
  },
  {
    code: "WEATHER_DEFERRAL_RECOVERED_FROM_STORED_START",
    value: "the deferral is wherever the stored early start put it",
    what: "Where a winter-deferred activity may restart when the network is re-solved against live data.",
    why: "The generator defers a cold-blocked trade with an SNET constraint, but only the span allowance reaches the database - weatherDelayDays. The deferral itself is never stored in constraintType/constraintDate, so a re-solve had nothing to rebuild it from and every deferred trade slid back into the months it cannot work in. The deferral is now recovered by reading the start the plan gave the activity (earlyStartOffset) whenever its durationBasis says it waited for a workable month. That is an inference, not a record: it is exact for a plan that has not been edited since it was generated, and it will be one re-solve stale if a planner has since moved the activity by hand. Storing the constraint at generation time would make it a fact rather than an inference, and is the proper fix.",
    status: ASSUMPTION_STATUS,
  },
];
