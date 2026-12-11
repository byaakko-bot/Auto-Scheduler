"use client";

import { useCallback, useEffect, useState } from "react";

interface Holiday {
  id: string;
  date: string;
  name: string;
  source: string;
}

interface Payload {
  holidays: Holiday[];
  availableFromCountry: number;
  country: string;
}

const inputCls =
  "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none";

const yearOf = (iso: string) => iso.slice(0, 4);

export default function HolidaysEditor({ projectId }: { projectId: string }) {
  const [data, setData] = useState<Payload | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [date, setDate] = useState("");
  const [name, setName] = useState("");

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/holidays`, {
        cache: "no-store",
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body?.error ?? "Could not load holidays");
      setData(body.data ?? body);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load holidays");
    }
  }, [projectId]);

  useEffect(() => {
    void load();
  }, [load]);

  const send = async (init: RequestInit, url?: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(url ?? `/api/projects/${projectId}/holidays`, init);
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error ?? "That did not work");
      await load();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not work");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const add = async () => {
    if (!date || !name.trim()) return;
    const okay = await send({
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date, name: name.trim() }),
    });
    if (okay) {
      setDate("");
      setName("");
    }
  };

  if (error && !data) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
        {error}
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-500">
        Loading holidays…
      </div>
    );
  }

  const byYear = new Map<string, Holiday[]>();
  for (const h of data.holidays) {
    const list = byYear.get(yearOf(h.date)) ?? [];
    list.push(h);
    byYear.set(yearOf(h.date), list);
  }
  const generatedCount = data.holidays.filter(
    (h) => h.source === "GENERATED"
  ).length;

  return (
    <div className="space-y-4">
      {/*
        The important message on this screen. The engine falls back to the
        country calendar when there are no rows, which keeps the dates right
        but leaves the planner unable to see or correct them.
      */}
      {data.holidays.length === 0 && data.availableFromCountry > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-sm font-medium text-amber-900">
            This project has no holidays of its own.
          </p>
          <p className="mt-1 text-xs leading-relaxed text-amber-800">
            The scheduler is applying {data.availableFromCountry} fixed-date{" "}
            {data.country} holidays it supplies itself. Import them to see
            exactly which dates are being used and to change them.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              send({
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "importCountry" }),
              })
            }
            className="mt-3 rounded-lg bg-amber-900 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
          >
            Import {data.country} holidays
          </button>
        </div>
      )}

      {error && (
        <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800">
          {error}
        </p>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[150px]">
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Date
            </label>
            <input
              type="date"
              className={inputCls}
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
          <div className="min-w-[200px] flex-1">
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Name
            </label>
            <input
              type="text"
              className={inputCls}
              placeholder="Kurban Ait"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <button
            type="button"
            disabled={busy || !date || !name.trim()}
            onClick={add}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
          >
            Add
          </button>
        </div>
        <p className="mt-2 text-xs leading-snug text-slate-500">
          Moveable dates have to be entered by hand. Kurban Ait follows the
          Hajj and shifts about eleven days a year, so no fixed calendar can
          supply it.
        </p>
      </div>

      {data.holidays.length > 0 && (
        <>
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500">
              {data.holidays.length} date(s)
              {generatedCount > 0 && ` · ${generatedCount} from the ${data.country} calendar`}
            </p>
            {generatedCount > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  send(
                    { method: "DELETE" },
                    `/api/projects/${projectId}/holidays?all=generated`
                  )
                }
                className="text-xs font-medium text-slate-500 underline hover:text-slate-900 disabled:opacity-50"
              >
                Remove the {generatedCount} imported dates
              </button>
            )}
          </div>

          <div className="space-y-4">
            {[...byYear.entries()]
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([year, list]) => (
                <div
                  key={year}
                  className="overflow-hidden rounded-xl border border-slate-200 bg-white"
                >
                  <div className="border-b border-slate-100 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700">
                    {year} · {list.length} date(s)
                  </div>
                  <ul className="divide-y divide-slate-100">
                    {list.map((h) => (
                      <li
                        key={h.id}
                        className="flex items-center justify-between gap-3 px-4 py-2"
                      >
                        <div className="min-w-0">
                          <span className="font-mono text-xs text-slate-500">
                            {h.date}
                          </span>
                          <span className="ml-3 text-sm text-slate-900">
                            {h.name}
                          </span>
                          {h.source === "ENTERED" && (
                            <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium uppercase text-slate-600">
                              yours
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            send(
                              { method: "DELETE" },
                              `/api/projects/${projectId}/holidays?holidayId=${h.id}`
                            )
                          }
                          className="shrink-0 text-xs text-slate-400 underline hover:text-rose-700 disabled:opacity-50"
                        >
                          remove
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
          </div>
        </>
      )}

      <p className="text-xs leading-relaxed text-slate-500">
        Holidays are non-working days. Changing them moves dates, so the
        schedule has to be regenerated before the change shows up.
      </p>
    </div>
  );
}
