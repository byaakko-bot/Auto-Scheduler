"use client";

/**
 * Plain links, not fetch calls: the browser's own download handling is more
 * reliable than anything built on top of it, and a GET that returns a file
 * is exactly what these routes are.
 */
export default function ExportButtons({ projectId }: { projectId: string }) {
  const cls =
    "rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-slate-900 hover:text-slate-900";

  return (
    <div className="flex items-center gap-2">
      <a
        href={`/api/projects/${projectId}/export/xlsx`}
        className={cls}
        title="Tasks, dates, links, float, quantities and the calculation basis"
      >
        Export Excel
      </a>
      <a
        href={`/api/projects/${projectId}/export/mspdi`}
        className={cls}
        title="MS Project XML — hierarchy, calendar, milestones and every link type with lags"
      >
        Export MS Project
      </a>
    </div>
  );
}
