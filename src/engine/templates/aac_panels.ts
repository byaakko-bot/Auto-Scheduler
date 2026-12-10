import type { TaskTemplate } from "../types";
import { rcResidentialFor } from "./rc_residential";
import { amend, insertAfter, remove } from "./surgery";

/**
 * Load-bearing AAC panel construction.
 *
 * Confirmed with the client as load-bearing rather than infill, so there is
 * no concrete frame: the external walls carry the building and ARE the
 * envelope. That is why external blockwork goes — keeping it counted the same
 * 1,792 m² once as structure and again as envelope.
 *
 * Everything else is a conventional site sequence. The differences from
 * reinforced concrete are that erection is dry, so there is no formwork or
 * per-floor pour cycle, and that AAC takes a 3-5 mm skim rather than 15-20 mm
 * of wet render — which is where the 101 days of plastering went.
 */
export function aacPanelsFor(numberOfBasements: number): TaskTemplate[] {
  let tasks = rcResidentialFor(numberOfBasements);

  // Panels are made to order, not bought as steel and rebar.
  tasks = amend(tasks, "PR1", {
    name: "AAC Panel Supply & Delivery",
    durationFormula: "PROCUREMENT_STRUCTURE",
  });

  // The structure is the walls. Erected dry, against panel area.
  tasks = amend(tasks, "ST1", {
    name: "Load-bearing Wall Panel Erection",
    phase: "STRUCTURE",
  });

  // The only wet element: an in-situ ring beam ties the panels at each floor
  // and has to cure before the floor above is loaded.
  tasks = insertAfter(tasks, "ST1", {
    code: "ST3",
    name: "Floor Panel Placement & Ring Beam",
    phase: "STRUCTURE",
    durationFormula: "STRUCTURE_PER_FLOOR",
    predecessors: [{ code: "ST1", type: "FS", lag: 0 }],
  });

  tasks = amend(tasks, "ST2", {
    name: "Roof Panel Placement",
    predecessors: [{ code: "ST3", type: "FS", lag: 0 }],
  });

  // The walls are the structure, so there is no separate envelope trade.
  // Anything that waited on external blockwork now waits on the panels.
  tasks = remove(tasks, ["EN1"]);

  // AAC is not weatherproof bare, so it still takes an external coat — a
  // thin-coat render rather than a thick traditional one.
  tasks = amend(tasks, "FA1", { name: "Thin-coat External Render" });

  // 3-5 mm skim and joint filling, not 15-20 mm of wet plaster.
  tasks = amend(tasks, "PL1", { name: "Thin-coat Skim & Joint Filling" });

  return tasks;
}
