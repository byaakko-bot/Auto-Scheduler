/**
 * ONE-SHOT, PREVIEW ONLY. Applies the one pending migration, but only after
 * checking that the objects it creates are not already there.
 *
 * Postgres has no CREATE TYPE IF NOT EXISTS, and no migration in this repo
 * uses IF NOT EXISTS anywhere. If "DelayCause" already existed - from an old
 * `prisma db push`, which is how this schema was originally built - deploy
 * would die on the first statement and leave a second failed row, putting
 * the database back into P3009 on the very migration we are trying to land.
 *
 * Safe to deploy here specifically because the table now shows all 14 earlier
 * migrations applied, so deploy has exactly one migration left to run and it
 * is additive. In particular 20261215120000_per_location_nullable is already
 * applied and cannot re-run; its closing UPDATE is the one statement in this
 * repo that would destroy real data.
 */

import { spawnSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const url = process.env.DIRECT_URL?.trim() || process.env.DATABASE_URL?.trim();
console.log(`[deploy] host: ${url.replace(/^.*@/, "").replace(/\/.*$/, "")}`);

const one = async (sql) => (await db.$queryRawUnsafe(sql))[0]?.n ?? 0;

const typeExists = await one(
  `SELECT count(*)::int AS n FROM pg_type WHERE typname = 'DelayCause'`
);
const colExists = await one(
  `SELECT count(*)::int AS n FROM information_schema.columns
    WHERE table_name = 'ProgressUpdate' AND column_name = 'cause'`
);
const tableExists = await one(
  `SELECT count(*)::int AS n FROM information_schema.tables
    WHERE table_name = 'ProgressUpdate'`
);

console.log(`[deploy] ProgressUpdate table exists: ${tableExists === 1}`);
console.log(`[deploy] DelayCause type already exists: ${typeExists === 1}`);
console.log(`[deploy] ProgressUpdate.cause already exists: ${colExists === 1}`);

if (tableExists !== 1) {
  console.error("[deploy] ProgressUpdate is MISSING - the baseline was marked applied but its tables are not all there. Stopping.");
  await db.$disconnect();
  process.exit(1);
}

let status = 0;
if (typeExists === 1 || colExists === 1) {
  console.log("[deploy] objects already present; NOT deploying. This migration should be marked --applied instead.");
} else {
  console.log("[deploy] objects absent, as expected. Running prisma migrate deploy.");
  const r = spawnSync("npx", ["prisma", "migrate", "deploy"], {
    stdio: "inherit",
    env: { ...process.env, DIRECT_URL: url },
  });
  status = r.status ?? 1;
  console.log(`[deploy] exit code: ${status}`);
}

const rows = await db.$queryRawUnsafe(
  `SELECT migration_name, finished_at, rolled_back_at FROM _prisma_migrations
    WHERE finished_at IS NULL OR rolled_back_at IS NOT NULL ORDER BY migration_name`
);
console.log(`[deploy] rows still failed or rolled back: ${rows.length}`);
for (const r of rows) {
  console.log(`[deploy]   ${r.migration_name} finished=${r.finished_at} rolledback=${r.rolled_back_at}`);
}
const after = await one(
  `SELECT count(*)::int AS n FROM information_schema.columns
    WHERE table_name = 'ProgressUpdate' AND column_name = 'cause'`
);
console.log(`[deploy] ProgressUpdate.cause present afterwards: ${after === 1}`);

await db.$disconnect();
process.exit(status);
