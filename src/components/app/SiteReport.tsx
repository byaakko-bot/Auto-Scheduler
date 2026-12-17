"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/Button";

/**
 * Reporting progress in words.
 *
 * The model reads the report against this project's own activity list and
 * proposes changes; it never writes one. Every proposal is shown with the
 * words it was read from and has to be ticked before it is applied, and
 * applying goes through the ordinary task endpoint - so what finally reaches
 * the schedule is what a person agreed to, and the engine does the dates.
 */

interface Proposal {
  taskId: string;
  code: string;
  activityName: string;
  phase: string;
  confidence: "HIGH" | "MEDIUM" | "LOW";
  source: string;
  reasoning: string | null;
  cause: string | null;
  changes: string[];
  body: Record<string, unknown>;
}

interface ReadResult {
  summary: string;
  proposals: Proposal[];
  unmatched: { text: string; why: string }[];
  openQuestions: string[];
  discarded: string[];
}

const CONFIDENCE_STYLE: Record<string, string> = {
  HIGH: "bg-emerald-100 text-emerald-700",
  MEDIUM: "bg-amber-100 text-amber-700",
  LOW: "bg-slate-200 text-slate-600",
};

/**
 * Low-confidence readings are shown but not ticked: the user has to accept
 * one deliberately. Mirrors PREFILL_CONFIDENCE in the extraction schema.
 * ASSUMPTION - to be validated.
 */
const PRETICKED = ["HIGH", "MEDIUM"];

export default function SiteReport({ projectId }: { projectId: string }) {
  const router = useRouter();
  const [available, setAvailable] = useState<boolean | null>(null);
  const [open, setOpen] = useState(false);
  const [narrative, setNarrative] = useState("");
  const [reading, setReading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ReadResult | null>(null);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [applied, setApplied] = useState<number | null>(null);

  useEffect(() => {
    let live = true;
    fetch(`/api/projects/${projectId}/ai/progress`)
      .then((r) => r.json())
      .then((d) => live && setAvailable(Boolean(d?.available)))
      .catch(() => live && setAvailable(false));
    return () => {
      live = false;
    };
  }, [projectId]);

  // A deployment with no key says nothing rather than offering a button that
  // cannot work.
  if (available !== true) return null;

  async function read() {
    setReading(true);
    setError(null);
    setResult(null);
    setApplied(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/ai/progress`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ narrative }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error ?? "Could not read the report");
      const data = body as ReadResult;
      setResult(data);
      setChosen(
        new Set(
          data.proposals
            .filter((p) => PRETICKED.includes(p.confidence))
            .map((p) => p.taskId)
        )
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read the report");
    } finally {
      setReading(false);
    }
  }

  async function apply() {
    if (!result) return;
    const picked = result.proposals.filter((p) => chosen.has(p.taskId));
    if (picked.length === 0) return;

    setApplying(true);
    setError(null);
    try {
      let done = 0;
      for (const p of picked) {
        const res = await fetch(`/api/projects/${projectId}/tasks/${p.taskId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(p.body),
        });
        if (!res.ok) {
          const b = await res.json().catch(() => ({}));
          throw new Error(
            `${p.code}: ${b?.error ?? "could not be updated"}${
              done > 0 ? ` (${done} applied before this)` : ""
            }`
          );
        }
        done++;
      }
      setApplied(done);
      setResult(null);
      setNarrative("");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not apply the updates");
    } finally {
      setApplying(false);
    }
  }

  const toggle = (id: string) =>
    setChosen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  if (!open) {
    return (
      <div className="px-8 pt-4">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="text-xs font-medium text-blue-700 underline"
        >
          Report progress in words
        </button>
        {applied !== null && (
          <span className="ml-2 text-xs text-emerald-700">
            {applied} {applied === 1 ? "activity" : "activities"} updated.
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="px-8 pt-4">
      <div className="rounded-xl border border-border bg-white p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-slate-900">
              Report progress in words
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              Write what happened on site. Every change is shown with the words
              it came from, and nothing is applied until you say so.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="shrink-0 text-xs font-medium text-slate-500 underline"
          >
            Close
          </button>
        </div>

        <textarea
          value={narrative}
          onChange={(e) => setNarrative(e.target.value)}
          rows={4}
          placeholder="Rebar crew didn't show Tuesday, lost two days on the core walls. Slab pour finished Friday."
          className="mt-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />

        <div className="mt-2 flex items-center gap-3">
          <Button
            onClick={read}
            disabled={reading || applying || !narrative.trim()}
            size="sm"
          >
            {reading ? (
              <span className="flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" /> Reading…
              </span>
            ) : (
              "Read this report"
            )}
          </Button>
          {result && (
            <span className="text-xs text-slate-500">{result.summary}</span>
          )}
        </div>

        {error && (
          <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </p>
        )}

        {result && (
          <div className="mt-4 space-y-3">
            {result.proposals.length === 0 ? (
              <p className="text-sm text-slate-600">
                Nothing in that report mapped to an activity on this project.
              </p>
            ) : (
              <>
                <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {result.proposals.map((p) => (
                    <li key={p.taskId} className="flex gap-3 p-3">
                      <input
                        type="checkbox"
                        checked={chosen.has(p.taskId)}
                        onChange={() => toggle(p.taskId)}
                        aria-label={`Apply the update to ${p.activityName}`}
                        className="mt-0.5 h-4 w-4 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-slate-900">
                            {p.activityName}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {p.code}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-medium uppercase ${
                              CONFIDENCE_STYLE[p.confidence] ?? ""
                            }`}
                          >
                            {p.confidence}
                          </span>
                          {p.cause && (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium uppercase text-slate-600">
                              {p.cause}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-slate-700">
                          {p.changes.join(" · ")}
                        </p>
                        {p.source && (
                          <p className="mt-1 text-[11px] italic text-slate-500">
                            &ldquo;{p.source}&rdquo;
                          </p>
                        )}
                        {p.reasoning && (
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            Inferred: {p.reasoning}
                          </p>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>

                <Button onClick={apply} disabled={applying || chosen.size === 0} size="sm">
                  {applying ? (
                    <span className="flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" /> Applying…
                    </span>
                  ) : (
                    `Apply ${chosen.size} ${chosen.size === 1 ? "update" : "updates"}`
                  )}
                </Button>
              </>
            )}

            {result.unmatched.length > 0 && (
              <Note title="Not on this project">
                {result.unmatched.map((u, i) => (
                  <li key={i}>
                    &ldquo;{u.text}&rdquo; — {u.why}
                  </li>
                ))}
              </Note>
            )}
            {result.openQuestions.length > 0 && (
              <Note title="Worth checking">
                {result.openQuestions.map((q, i) => (
                  <li key={i}>{q}</li>
                ))}
              </Note>
            )}
            {result.discarded.length > 0 && (
              <Note title="Dropped">
                {result.discarded.map((d, i) => (
                  <li key={i}>{d}</li>
                ))}
              </Note>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Note({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-lg bg-slate-50 p-3">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
        {title}
      </p>
      <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-slate-600">
        {children}
      </ul>
    </div>
  );
}
