"use client";

import { useEffect, useState } from "react";

interface Option {
  crews: number;
  workingDays: number;
  finishDate: string;
  taskCount: number;
  conflicts: number;
  daysSaved: number;
  savedPerExtraCrew: number | null;
}

interface Payload {
  perLocation: boolean;
  locationCount: number;
  locationKind: "BUILDING" | "FLOOR" | null;
  rationale: string;
  cappedFrom: number | null;
  options: Option[];
}

export default function CrewOptions({ projectId }: { projectId: string }) {
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const res = await fetch(
          `/api/projects/${projectId}/crew-options`,
          { cache: "no-store" }
        );
        const body = await res.json();
        if (!res.ok) throw new Error(body?.error ?? "Could not work that out");
        if (live) setData(body);
      } catch (e) {
        if (live) setError(e instanceof Error ? e.message : "Could not work that out");
      }
    })();
    return () => {
      live = false;
    };
  }, [projectId]);

  if (error) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
        {error}
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-500">
        Working out the crew options…
      </div>
    );
  }

  const best = data.options[data.options.length - 1];
  const worst = data.options[0];

  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-600">
        {data.locationCount > 1 ? (
          <>
            Scheduled as {data.locationCount}{" "}
            {data.locationKind === "FLOOR" ? "levels" : "buildings"} —{" "}
            {data.rationale}. A crew finishes one before starting the next, so
            a second gang genuinely means two at once.
          </>
        ) : (
          <>
            This project is {data.rationale}, so extra crews only compress the
            work that is not governed by curing. The spread below is narrower
            than it would be on a repeating scheme.
          </>
        )}
      </p>

      {data.cappedFrom && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-900">
          This project has {data.cappedFrom} buildings but is scheduled on the
          first {data.locationCount}. Every finish date below is optimistic. A
          scheme this size needs phasing, which is a planning decision rather
          than something to generate automatically.
        </p>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-2 text-left font-medium">Crews / trade</th>
              <th className="px-4 py-2 text-right font-medium">Working days</th>
              <th className="px-4 py-2 text-right font-medium">Finish</th>
              <th className="px-4 py-2 text-right font-medium">Saved</th>
              <th className="px-4 py-2 text-right font-medium">Per extra crew</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.options.map((o) => (
              <tr key={o.crews} className={o.conflicts > 0 ? "bg-rose-50" : undefined}>
                <td className="px-4 py-2 font-medium text-slate-900">
                  {o.crews}
                  {o.conflicts > 0 && (
                    <span
                      className="ml-2 text-xs font-normal text-rose-700"
                      title="A crew is double-booked in this option — the levelling and the capacity model disagree."
                    >
                      {o.conflicts} conflict(s)
                    </span>
                  )}
                </td>
                <td className="px-4 py-2 text-right tabular-nums text-slate-700">
                  {o.workingDays}
                </td>
                <td className="px-4 py-2 text-right tabular-nums text-slate-700">
                  {o.finishDate}
                </td>
                <td className="px-4 py-2 text-right tabular-nums text-slate-500">
                  {o.daysSaved > 0 ? `−${o.daysSaved} d` : "—"}
                </td>
                <td className="px-4 py-2 text-right tabular-nums text-slate-500">
                  {o.savedPerExtraCrew === null ? "—" : `${o.savedPerExtraCrew} d`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-xs leading-relaxed text-slate-500">
        Going from {worst.crews} to {best.crews} crews per trade takes{" "}
        {worst.workingDays} working days down to {best.workingDays}. The last
        column falls away down the table: design, permits, procurement and
        handover do not go faster with more gangs, so each extra crew buys less
        than the one before. These figures change nothing on their own — set
        crews per trade in Resourcing and regenerate.
      </p>
    </div>
  );
}
