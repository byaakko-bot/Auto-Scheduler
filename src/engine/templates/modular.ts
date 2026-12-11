import type { TaskTemplate } from "../types";
import { rcResidentialFor } from "./rc_residential";
import { CORE_MIN_FLOORS } from "../assumptions";
import { amend, insertAfter, remove } from "./surgery";

/**
 * Volumetric modular.
 *
 * The method that changes the shape of a programme rather than its numbers.
 * Two streams run in parallel: a factory one that manufactures and fits out
 * the modules, and a site one that prepares foundations and cores. They meet
 * when the crane sets the first module.
 *
 * Six site activities move into the factory — partitions, plastering, screed,
 * tiling, joinery and sanitaryware are all done before a module leaves the
 * works — which is why the previous network was wrong twice over: it laid 72
 * days of blockwork by hand on a building whose walls arrive finished, and
 * charged 101 days of wet plaster for interiors that are already decorated.
 *
 * The cores are in-situ reinforced concrete, confirmed with the client, and
 * modular does not remove their curing cycle. On a real job the cores, not
 * the modules, are frequently the critical path, so module setting waits on
 * them deliberately.
 */
export function modularFor(
  numberOfBasements: number,
  numberOfFloors: number
): TaskTemplate[] {
  let tasks = rcResidentialFor(numberOfBasements);

  // ── Factory stream ──────────────────────────────────────────────────
  //
  // The factory stream replaces structural procurement outright: there is no
  // steel or rebar package on a volumetric job. PR1 is removed below, once
  // MF1..MF6 exist to anchor the insert.
  tasks = insertAfter(
    tasks,
    "PR1",
    {
      code: "MF1",
      name: "Module Design Freeze & Shop Drawings",
      phase: "PROCUREMENT",
      durationFormula: "PROCUREMENT_STRUCTURE",
      predecessors: [
        { code: "D2", type: "FS", lag: 0 },
        { code: "D4", type: "FS", lag: 0 },
      ],
    },
    {
      // A factory slot is booked, not bought off the shelf. This is the lead
      // item that decides when anything can start.
      code: "MF2",
      name: "Factory Slot Booking",
      phase: "PROCUREMENT",
      durationFormula: "PROCUREMENT_WINDOWS",
      predecessors: [{ code: "MF1", type: "FS", lag: 0 }],
    },
    {
      code: "MF3",
      name: "Module Manufacture",
      phase: "PROCUREMENT",
      durationFormula: "STRUCTURE_PER_FLOOR",
      predecessors: [{ code: "MF2", type: "FS", lag: 0 }],
    },
    {
      // Where the six removed site trades actually happen. Fit-out chases
      // manufacture down the line rather than waiting for all of it.
      code: "MF4",
      name: "Factory Fit-out (MEP, finishes, FF&E)",
      phase: "PROCUREMENT",
      durationFormula: "STRUCTURE_PER_FLOOR",
      predecessors: [{ code: "MF3", type: "SS", lag: 5 }],
    },
    {
      code: "MF5",
      name: "Factory QA & Sign-off",
      phase: "PROCUREMENT",
      durationFormula: "FIXED",
      defaultDays: 7,
      predecessors: [{ code: "MF4", type: "FS", lag: 0 }],
    },
    {
      code: "MF6",
      name: "Transport & Site Delivery",
      phase: "PROCUREMENT",
      durationFormula: "FIXED",
      defaultDays: 5,
      predecessors: [{ code: "MF5", type: "FS", lag: 0 }],
    }
  );

  tasks = remove(tasks, ["PR1"]);

  // ── Site stream ─────────────────────────────────────────────────────
  //
  // In-situ RC cores, but only where the building is tall enough to have
  // one. A block that needs a lift has a cast core the modules stack around;
  // two-storey modular housing has its stair inside a module.
  const hasCore = numberOfFloors >= CORE_MIN_FLOORS;
  if (hasCore) {
    tasks = insertAfter(tasks, "F1", {
      code: "CORE1",
      name: "Stair & Lift Cores (in-situ)",
      phase: "STRUCTURE",
      durationFormula: "STRUCTURE_PER_FLOOR",
      predecessors: [{ code: "F1", type: "FS", lag: 0 }],
    });
  }

  tasks = amend(tasks, "ST1", {
    name: "Module Setting (craneage)",
    predecessors: [
      { code: hasCore ? "CORE1" : "F1", type: "FS", lag: 0 },
      { code: "MF6", type: "FS", lag: 0 },
    ],
  });

  tasks = insertAfter(
    tasks,
    "ST1",
    {
      code: "ST3",
      name: "Inter-Module Structural Connections",
      phase: "STRUCTURE",
      durationFormula: "STRUCTURE_PER_FLOOR",
      predecessors: [{ code: "ST1", type: "FS", lag: 0 }],
    },
    {
      // What actually makes a stack of boxes a weathertight building.
      code: "ST4",
      name: "Inter-Module Seals & Weatherproofing",
      phase: "ENVELOPE",
      durationFormula: "STRUCTURE_PER_FLOOR",
      predecessors: [{ code: "ST3", type: "FS", lag: 0 }],
    }
  );

  tasks = amend(tasks, "ST2", {
    name: "Roof Cap & Parapet",
    predecessors: [{ code: "ST3", type: "FS", lag: 0 }],
  });

  // Modules are clad in the factory; only the junctions are made good here.
  tasks = remove(tasks, ["EN1"]);
  tasks = amend(tasks, "FA1", {
    name: "Facade Making Good at Module Junctions",
  });

  // Only the connections between modules are run on site.
  tasks = amend(tasks, "MEP1", {
    name: "Riser & Horizontal MEP Connections",
    predecessors: [{ code: "ST3", type: "FS", lag: 0 }],
  });

  // These six are done before the module leaves the factory, and are carried
  // by MF4. Removing them bridges their logic rather than cutting it.
  tasks = remove(tasks, ["PA1", "PL1", "SC1", "FN1", "FN2", "FN4"]);

  tasks = amend(tasks, "FN3", { name: "Site Touch-up & Making Good" });

  // The building is watertight once the module joints are sealed, not once
  // windows go into walls that arrived glazed.
  tasks = amend(tasks, "M_WATERTIGHT", {
    predecessors: [
      { code: "ST4", type: "FS", lag: 0 },
      { code: "R1", type: "FS", lag: 0 },
    ],
  });

  return tasks;
}
