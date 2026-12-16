import { AlertTriangle } from "lucide-react";

/**
 * Shown in place of an empty state when the server could not read the
 * database. The distinction matters: "no projects" is a statement about the
 * workspace, and getting it wrong tells a planner their work is gone when it
 * is sitting safely in a database this deployment simply cannot see.
 *
 * The underlying Prisma message names the database host, so it stays in the
 * server log rather than on the page.
 */
export function DatabaseUnreachable() {
  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-6">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
        <div>
          <h2 className="text-base font-semibold text-amber-900">
            Can&apos;t reach the database
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-amber-800">
            This is not an empty workspace — nothing can be listed because the
            server could not read the database. Any projects you have created
            are untouched. The usual cause is a deployment whose environment
            has no <code className="rounded bg-amber-100 px-1">DATABASE_URL</code>{" "}
            set, such as a preview build. The server log has the detail.
          </p>
        </div>
      </div>
    </div>
  );
}
