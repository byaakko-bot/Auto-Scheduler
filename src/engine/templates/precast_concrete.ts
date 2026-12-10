import type { TaskTemplate } from "../types";
import { rcResidentialFor } from "./rc_residential";
import { amend, insertAfter, remove } from "./surgery";

/**
 * Architectural precast concrete.
 *
 * Confirmed with the client as architectural — the panels arrive with a
 * finished face — so the frame IS the envelope and there is no separate
 * cladding trade. That is what stops the network measuring the same panels
 * twice, once as ST1 and again as EN1, both at the same erection rate over
 * the identical 1,792 m².
 *
 * The real story of precast is the off-site front end. Shop drawings have to
 * be approved and moulds made before a single element is cast, and then
 * casting runs in parallel with the site building its foundations. The
 * previous network could not express that overlap at all: it had one
 * procurement activity and a frame that waited for it.
 */
export function precastFor(numberOfBasements: number): TaskTemplate[] {
  let tasks = rcResidentialFor(numberOfBasements);

  // Nothing is cast until the drawings are approved and the moulds exist.
  tasks = amend(tasks, "PR1", {
    name: "Precast Shop Drawings & Approval",
    phase: "PROCUREMENT",
    durationFormula: "PROCUREMENT_STRUCTURE",
  });

  tasks = insertAfter(
    tasks,
    "PR1",
    {
      code: "PR1b",
      name: "Mould Fabrication & First-Off Approval",
      phase: "PROCUREMENT",
      durationFormula: "PROCUREMENT_WINDOWS",
      predecessors: [{ code: "PR1", type: "FS", lag: 0 }],
    },
    {
      // The overlap that makes precast worth doing: the yard casts while the
      // site digs and pours foundations.
      code: "PR1c",
      name: "Precast Element Casting (factory)",
      phase: "PROCUREMENT",
      durationFormula: "STRUCTURE_PER_FLOOR",
      predecessors: [{ code: "PR1b", type: "FS", lag: 0 }],
    },
    {
      // Just-in-time: elements are delivered in erection sequence, not
      // stockpiled, because a precast element is awkward to store twice.
      code: "PR1d",
      name: "Delivery Sequencing & Transport",
      phase: "PROCUREMENT",
      durationFormula: "FIXED",
      defaultDays: 5,
      predecessors: [{ code: "PR1c", type: "FS", lag: 0 }],
    }
  );

  tasks = amend(tasks, "ST1", {
    name: "Precast Frame Erection",
    predecessors: [
      { code: "F1", type: "FS", lag: 0 },
      { code: "PR1d", type: "FS", lag: 0 },
    ],
  });

  // The in-situ topping is the only thing that cures, and it is what makes
  // the frame act as a structure rather than a stack of elements.
  tasks = insertAfter(tasks, "ST1", {
    code: "ST3",
    name: "Jointing, Grouting & Structural Topping",
    phase: "STRUCTURE",
    durationFormula: "STRUCTURE_PER_FLOOR",
    predecessors: [{ code: "ST1", type: "FS", lag: 0 }],
  });

  tasks = amend(tasks, "ST2", {
    name: "Precast Roof Units & Topping",
    predecessors: [{ code: "ST3", type: "FS", lag: 0 }],
  });

  // Architectural precast arrives finished, so there is no cladding trade.
  tasks = remove(tasks, ["EN1"]);

  // Sealing the joints between panels, not rendering a whole elevation.
  tasks = amend(tasks, "FA1", {
    name: "Panel Joint Sealing & Making Good",
    phase: "FACADE",
  });

  // The frame arrives with a flat, finished face. Only the partitions built
  // on site take wet plaster; the precast itself takes a skim.
  tasks = amend(tasks, "PL1", { name: "Plastering to Partitions" });
  tasks = insertAfter(tasks, "PL1", {
    code: "PL2",
    name: "Skim to Precast Soffits & Walls",
    phase: "PLASTERING",
    durationFormula: "PLASTERING",
    predecessors: [{ code: "PL1", type: "SS", lag: 3 }],
  });
  tasks = amend(tasks, "SC1", {
    predecessors: [{ code: "PL2", type: "FS", lag: 0 }],
  });

  return tasks;
}
