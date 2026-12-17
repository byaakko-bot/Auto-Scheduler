/**
 * ONE-SHOT, PREVIEW ONLY. Marks the baseline migration as applied.
 *
 * Why this is safe: `migrate resolve` writes to _prisma_migrations and
 * nothing else. It runs no SQL against user tables. The dangerous command is
 * `migrate deploy`, which this script deliberately does NOT run - one of the
 * 14 migrations re-runs cleanly and ends in an UPDATE that nulls a real
 * column, so deploy must not go near a database whose history is unknown.
 *
 * Why only --applied, with no --rolled-back first: --applied marks a failed
 * instance rolled back itself. Doing --rolled-back first would make the
 * baseline *pending*, and anything running deploy in that window would
 * re-run all 562 lines and fail again. The baseline file's own header says
 * to record it as applied.
 *
 * It fails loudly. An earlier version of this idea exited 0 regardless,
 * which would have turned a failed write into a green build.
 */

import { spawnSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";

const BASELINE = "20260816000000_init_baseline";

const url = process.env.DIRECT_URL?.trim() || process.env.DATABASE_URL?.trim();
if (!url) {
  console.error("[resolve] no database URL; refusing.");
  process.exit(1);
}

const host = url.replace(/^.*@/, "").replace(/\/.*$/, "");
console.log(`[resolve] host: ${host}`);

const db = new PrismaClient();
const dump = async (label) => {
  const rows = await db.$queryRawUnsafe(
    `SELECT migration_name, finished_at, rolled_back_at, applied_steps_count
       FROM _prisma_migrations ORDER BY migration_name`
  );
  console.log(`[resolve] ---------- _prisma_migrations ${label} (${rows.length} rows) ----------`);
  for (const r of rows) {
    const state = r.rolled_back_at
      ? "ROLLED BACK"
      : r.finished_at
        ? "applied"
        : "*** FAILED / UNFINISHED ***";
    console.log(`[resolve]   ${r.migration_name}  ${state}  steps=${r.applied_steps_count}`);
  }
};

await dump("BEFORE");

console.log(`[resolve] running: prisma migrate resolve --applied ${BASELINE}`);
const r = spawnSync("npx", ["prisma", "migrate", "resolve", "--applied", BASELINE], {
  stdio: "inherit",
  env: { ...process.env, DIRECT_URL: url },
});
console.log(`[resolve] exit code: ${r.status}`);

await dump("AFTER");
await db.$disconnect();

// Deliberately NOT running migrate deploy. That is a separate decision.
process.exit(r.status ?? 1);
