"use client";

/**
 * Reading a BOQ or a description into the form.
 *
 * The AI fills in values; it never generates a schedule. Every value arrives
 * with what it was read from, and nothing reaches the form until the user
 * ticks it - which is why the low-confidence rows start unticked rather than
 * hidden. A guess you can see is useful; a guess that quietly becomes an
 * input is not.
 */

import { useEffect, useRef, useState } from "react";

const CONFIDENCE_LABEL: Record<string, string> = {
  HIGH: "read",
  MEDIUM: "derived",
  LOW: "inferred",
};

const CONFIDENCE_CLASS: Record<string, string> = {
  HIGH: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  MEDIUM: "bg-sky-50 text-sky-700 ring-sky-200",
  LOW: "bg-amber-50 text-amber-800 ring-amber-200",
};

const FIELD_LABEL: Record<string, string> = {
  name: "Project name",
  clientName: "Client",
  country: "Country",
  city: "City",
  buildingType: "Building type",
  constructionMethod: "Construction method",
  totalAreaSqm: "Total area (m²)",
  numberOfFloors: "Floors",
  numberOfUnits: "Units",
  numberOfBasements: "Basements",
  numberOfBuildings: "Buildings",
  moduleCount: "Modules",
  startDate: "Start date",
  targetEndDate: "Target finish",
  workingDaysPerWeek: "Working days / week",
  crewSize: "Crew size",
  crewsPerTrade: "Crews per trade",
  permitWeeks: "Permit weeks",
};

interface Field {
  value: string | number | null;
  confidence: "HIGH" | "MEDIUM" | "LOW";
  source: string;
  reasoning?: string;
}

interface Quantity {
  description: string;
  quantity: number;
  unit: string;
  confidence: string;
  source: string;
  mapsTo?: string | null;
}

interface Outcome {
  extraction: {
    documentSummary: string;
    fields: Record<string, Field>;
    quantities: Quantity[];
    openQuestions: string[];
  };
  prefill: string[];
  uncertain: string[];
  missing: string[];
  model: string;
  inputTokens: number;
  outputTokens: number;
}

export interface AppliedValues {
  [key: string]: string | number;
}

export default function AiIntake({
  onApply,
}: {
  /**
   * `missing` travels with the values so the form can mark the fields the
   * document never answered - otherwise a default sits in the box looking
   * exactly like something that was read.
   */
  onApply: (values: AppliedValues, missing: string[]) => void;
}) {
  const [available, setAvailable] = useState<boolean | null>(null);
  const [open, setOpen] = useState(false);
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [accepted, setAccepted] = useState<Record<string, boolean>>({});
  const [appliedCount, setAppliedCount] = useState(0);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let live = true;
    fetch("/api/ai/extract")
      .then((r) => r.json())
      .then((d) => live && setAvailable(Boolean(d?.available)))
      .catch(() => live && setAvailable(false));
    return () => {
      live = false;
    };
  }, []);

  async function run() {
    setBusy(true);
    setError("");
    setOutcome(null);
    setAppliedCount(0);
    try {
      let res: Response;
      if (file) {
        const body = new FormData();
        body.append("file", file);
        if (description.trim()) body.append("description", description);
        res = await fetch("/api/ai/extract", { method: "POST", body });
      } else {
        res = await fetch("/api/ai/extract", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ description }),
        });
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Extraction failed.");
      setOutcome(data as Outcome);
      const ticks: Record<string, boolean> = {};
      for (const name of (data as Outcome).prefill) ticks[name] = true;
      for (const name of (data as Outcome).uncertain) ticks[name] = false;
      setAccepted(ticks);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Extraction failed.");
    } finally {
      setBusy(false);
    }
  }

  function apply() {
    if (!outcome) return;
    const values: AppliedValues = {};
    for (const [name, field] of Object.entries(outcome.extraction.fields)) {
      if (!accepted[name]) continue;
      if (field.value === null || field.value === "") continue;
      values[name] = field.value;
    }
    const untouched = Object.entries(outcome.extraction.fields)
      .filter(([name]) => !(name in values))
      .map(([name]) => name);
    onApply(values, untouched);
    setAppliedCount(Object.keys(values).length);
  }

  // Nothing while the server is still being asked, and nothing when it has no
  // key. The off-state used to explain itself here, which made sense only on
  // the assumption that someone had noticed an absence - but the upload panel
  // never renders without a key, so there is no gap on the page to explain,
  // and the note sat at the top of every new-project form describing a feature
  // the reader may never have heard of. The operator who set the key is a
  // different audience and is told in the server log instead, by provider.ts.
  if (!available) return null;

  const rows = outcome
    ? [...outcome.prefill, ...outcome.uncertain].map((name) => ({
        name,
        field: outcome.extraction.fields[name],
      }))
    : [];
  const tickedCount = Object.values(accepted).filter(Boolean).length;

  return (
    <div className="mb-6 rounded-lg border border-slate-200 bg-white">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between px-4 py-3 text-left"
      >
        <span>
          <span className="text-sm font-medium text-slate-900">
            Start from a BOQ or a description
          </span>
          <span className="mt-0.5 block text-xs text-slate-500">
            Upload a bill of quantities or describe the project. The AI fills in
            the form; the rules engine still works out the schedule.
          </span>
        </span>
        <span className="ml-4 shrink-0 text-xs font-medium text-sky-700">
          {open ? "Hide" : "Open"}
        </span>
      </button>

      {open && (
        <div className="border-t border-slate-200 px-4 py-4">
          <label className="block text-xs font-medium text-slate-700">
            Describe the project
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            placeholder="Twelve two-storey houses in Astana, AAC panels, 1,560 m² in total, starting March 2027."
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />

          <div className="mt-3 flex flex-wrap items-center gap-3">
            <input
              ref={fileInput}
              type="file"
              accept=".pdf,.xlsx,.xlsm,.csv"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="text-xs text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-slate-700"
            />
            {file && (
              <button
                type="button"
                onClick={() => {
                  setFile(null);
                  if (fileInput.current) fileInput.current.value = "";
                }}
                className="text-xs text-slate-500 underline"
              >
                remove
              </button>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-400">
            PDF, .xlsx or .csv, up to 20 MB. Quantities are only taken from a
            bill of quantities, never from a description.
          </p>

          <button
            type="button"
            onClick={run}
            disabled={busy || (!description.trim() && !file)}
            className="mt-3 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
          >
            {busy ? "Reading…" : "Read it"}
          </button>

          {busy && (
            <p className="mt-2 text-xs text-slate-500">
              A long bill of quantities can take a minute or two.
            </p>
          )}

          {error && (
            <div className="mt-3 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
              {error}
            </div>
          )}

          {outcome && (
            <div className="mt-4 space-y-4">
              <p className="text-sm text-slate-700">
                {outcome.extraction.documentSummary}
              </p>

              {rows.length === 0 ? (
                <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  Nothing usable came out of that. Every field would have been a
                  guess, so none were filled in.
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-400">
                        <tr>
                          <th className="py-2 pr-2 font-medium">Use</th>
                          <th className="py-2 pr-3 font-medium">Field</th>
                          <th className="py-2 pr-3 font-medium">Value</th>
                          <th className="py-2 pr-3 font-medium">Where from</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {rows.map(({ name, field }) => (
                          <tr
                            key={name}
                            className={
                              field.confidence === "LOW"
                                ? "bg-amber-50/40"
                                : undefined
                            }
                          >
                            <td className="py-2 pr-2 align-top">
                              <input
                                type="checkbox"
                                checked={Boolean(accepted[name])}
                                onChange={(e) =>
                                  setAccepted((a) => ({
                                    ...a,
                                    [name]: e.target.checked,
                                  }))
                                }
                                className="mt-0.5 h-4 w-4"
                              />
                            </td>
                            <td className="py-2 pr-3 align-top text-slate-700">
                              {FIELD_LABEL[name] ?? name}
                            </td>
                            <td className="py-2 pr-3 align-top font-medium text-slate-900">
                              {String(field.value)}
                            </td>
                            <td className="py-2 pr-3 align-top">
                              <span
                                className={`inline-block rounded px-1.5 py-0.5 text-[11px] font-medium ring-1 ${
                                  CONFIDENCE_CLASS[field.confidence]
                                }`}
                              >
                                {CONFIDENCE_LABEL[field.confidence]}
                              </span>
                              <span className="ml-2 text-xs text-slate-500">
                                {field.source
                                  ? `“${field.source}”`
                                  : field.reasoning ||
                                    "not in the document — the model supplied it"}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {outcome.uncertain.length > 0 && (
                    <p className="text-xs text-amber-800">
                      {outcome.uncertain.length} value
                      {outcome.uncertain.length === 1 ? " was" : "s were"} not in
                      the document. Those rows start unticked — tick one only if
                      you know it is right.
                    </p>
                  )}

                  {outcome.missing.length > 0 && (
                    <p className="text-xs text-slate-500">
                      No answer for:{" "}
                      {outcome.missing
                        .map((m) => FIELD_LABEL[m] ?? m)
                        .join(", ")}
                      . Fill those in below.
                    </p>
                  )}

                  {outcome.extraction.quantities.length > 0 && (
                    <details className="rounded-md border border-slate-200 px-3 py-2">
                      <summary className="cursor-pointer text-sm font-medium text-slate-800">
                        {outcome.extraction.quantities.length} measured
                        quantities
                      </summary>
                      <table className="mt-2 w-full text-left text-xs">
                        <tbody className="divide-y divide-slate-100">
                          {outcome.extraction.quantities.map((q, i) => (
                            <tr key={`${q.description}-${i}`}>
                              <td className="py-1 pr-3 text-slate-700">
                                {q.description}
                              </td>
                              <td className="py-1 pr-3 text-right font-medium text-slate-900">
                                {q.quantity.toLocaleString()} {q.unit}
                              </td>
                              <td className="py-1 text-slate-400">
                                {q.source}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <p className="mt-2 text-xs text-slate-500">
                        These are recorded for reference. The engine still runs
                        its own take-off, so a quantity here does not silently
                        become a duration.
                      </p>
                    </details>
                  )}

                  {outcome.extraction.openQuestions.length > 0 && (
                    <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2">
                      <p className="text-xs font-medium text-slate-700">
                        For a planner to resolve
                      </p>
                      <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-slate-600">
                        {outcome.extraction.openQuestions.map((q, i) => (
                          <li key={i}>{q}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={apply}
                      disabled={tickedCount === 0}
                      className="rounded-md bg-sky-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
                    >
                      Fill the form with {tickedCount} value
                      {tickedCount === 1 ? "" : "s"}
                    </button>
                    {appliedCount > 0 && (
                      <span className="text-sm text-emerald-700">
                        {appliedCount} filled in — check them below before
                        generating.
                      </span>
                    )}
                  </div>
                </>
              )}

              <p className="text-xs text-slate-400">
                Read by {outcome.model} · {outcome.inputTokens.toLocaleString()}{" "}
                tokens in, {outcome.outputTokens.toLocaleString()} out
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
