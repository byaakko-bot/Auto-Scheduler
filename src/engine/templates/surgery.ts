import type { TaskTemplate, TemplatePredecessor } from "../types";

/**
 * Editing operations for deriving one activity network from another.
 *
 * The three method networks are the residential spine with documented
 * differences, rather than four hand-maintained copies of forty activities.
 * That keeps fixes to the shared part — the basement work from item 1, say —
 * in one place, and makes each method's deltas reviewable on their own.
 *
 * The hazard these exist to remove: buildScheduleNodes silently drops a
 * predecessor whose target is absent. Deleting an activity without bridging
 * its logic therefore does not fail, it quietly frees everything downstream
 * to start on day one. Every removal here re-points dependents at what the
 * removed activity waited on.
 */

export function clone(tasks: TaskTemplate[]): TaskTemplate[] {
  return tasks.map((t) => ({
    ...t,
    predecessors: t.predecessors.map((p) => ({ ...p })),
  }));
}

/** Keeps the longest lag when a bridge produces the same link twice. */
function dedupe(links: TemplatePredecessor[]): TemplatePredecessor[] {
  const byKey = new Map<string, TemplatePredecessor>();
  for (const link of links) {
    const key = `${link.code}:${link.type}`;
    const existing = byKey.get(key);
    if (!existing || link.lag > existing.lag) byKey.set(key, link);
  }
  return [...byKey.values()];
}

/**
 * Removes activities, bridging their logic rather than severing it.
 *
 * Anything that waited on a removed activity now waits on whatever that
 * activity waited on, so the chain shortens instead of breaking.
 */
export function remove(
  tasks: TaskTemplate[],
  codes: string[]
): TaskTemplate[] {
  const doomed = new Set(codes);
  const predecessorsOf = new Map<string, TemplatePredecessor[]>();
  for (const t of tasks) predecessorsOf.set(t.code, t.predecessors);

  // A removed activity may itself depend on another removed activity, so
  // resolve transitively before re-pointing.
  const survivingPredecessors = (
    code: string,
    seen = new Set<string>()
  ): TemplatePredecessor[] => {
    if (seen.has(code)) return [];
    seen.add(code);
    const out: TemplatePredecessor[] = [];
    for (const link of predecessorsOf.get(code) ?? []) {
      if (doomed.has(link.code)) {
        out.push(...survivingPredecessors(link.code, seen));
      } else {
        out.push(link);
      }
    }
    return out;
  };

  return clone(tasks)
    .filter((t) => !doomed.has(t.code))
    .map((t) => {
      if (!t.predecessors.some((p) => doomed.has(p.code))) return t;
      const bridged: TemplatePredecessor[] = [];
      for (const link of t.predecessors) {
        if (!doomed.has(link.code)) {
          bridged.push(link);
          continue;
        }
        // Inherit the removed activity's own logic, as a plain
        // finish-to-start: the lag belonged to the activity that has gone.
        for (const inherited of survivingPredecessors(link.code)) {
          bridged.push({ code: inherited.code, type: "FS", lag: 0 });
        }
      }
      t.predecessors = dedupe(bridged);
      return t;
    });
}

/** Replaces fields on an existing activity, keeping its place in the list. */
export function amend(
  tasks: TaskTemplate[],
  code: string,
  patch: Partial<TaskTemplate>
): TaskTemplate[] {
  let found = false;
  const out = clone(tasks).map((t) => {
    if (t.code !== code) return t;
    found = true;
    return { ...t, ...patch, code: t.code };
  });
  if (!found) throw new Error(`amend: no activity ${code} to amend`);
  return out;
}

/** Inserts an activity directly after another, so the list stays readable. */
export function insertAfter(
  tasks: TaskTemplate[],
  afterCode: string,
  ...added: TaskTemplate[]
): TaskTemplate[] {
  const out = clone(tasks);
  const at = out.findIndex((t) => t.code === afterCode);
  if (at < 0) throw new Error(`insertAfter: no activity ${afterCode}`);
  for (const t of added) {
    if (out.some((x) => x.code === t.code)) {
      throw new Error(`insertAfter: ${t.code} already exists`);
    }
  }
  out.splice(at + 1, 0, ...added.map((t) => ({ ...t, predecessors: [...t.predecessors] })));
  return out;
}

/** Re-points every link that targets `from` at `to`. */
export function relink(
  tasks: TaskTemplate[],
  from: string,
  to: string
): TaskTemplate[] {
  return clone(tasks).map((t) => {
    if (t.code === to) return t;
    t.predecessors = dedupe(
      t.predecessors.map((p) => (p.code === from ? { ...p, code: to } : p))
    );
    return t;
  });
}

/** Every link whose target is not in the network. Empty is the only valid answer. */
export function danglingLinks(tasks: TaskTemplate[]): string[] {
  const present = new Set(tasks.map((t) => t.code));
  return tasks.flatMap((t) =>
    t.predecessors
      .filter((p) => !present.has(p.code))
      .map((p) => `${p.code} -> ${t.code}`)
  );
}
