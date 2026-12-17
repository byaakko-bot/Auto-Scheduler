/**
 * READ-ONLY. Reports what a database's migration history actually contains,
 * and what it would be safe to do about it. Writes nothing, ever: there is
 * no INSERT, UPDATE, DELETE, DDL, `migrate resolve` or `migrate deploy`
 * anywhere in this file. Safe to run against production.
 *
 * It exists because `prisma migrate status` cannot be trusted here. In Prisma
 * 5.22.0 the status command handles "database is behind" by printing the
 * pending migrations and calling process.exit(1) BEFORE it reaches the branch
 * that prints failed ones. So whenever anything is pending, a failed
 * migration is invisible. This reads _prisma_migrations directly instead.
 *
 *   node scripts/check-migration-history.mjs
 *
 * It asks for the connection string with the input hidden, so nothing lands
 * in your shell history. Paste the one for the database you want to inspect.
 */

import { readdirSync } from "node:fs";
import { createInterface } from "node:readline";
import { PrismaClient } from "@prisma/client";

const RISKY = "20261215120000_per_location_nullable";

function ask(prompt) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    // Hide what is typed.
    const onData = (c) => {
      const s = c.toString();
      if (s === "\n" || s === "\r" || s === "\u0004") process.stdin.removeListener("data", onData);
      else process.stdout.write("\u001b[2K\u001b[200D" + prompt);
    };
    process.stdout.write(prompt);
    process.stdin.on("data", onData);
    rl.question("", (a) => {
      rl.close();
      process.stdout.write("\n");
      resolve(a.trim());
    });
  });
}

const url =
  process.env.CHECK_DATABASE_URL?.trim() ||
  (await ask("Paste the connection string (hidden), then press Return: "));

if (!url) {
  console.error("\nNo connection string given. Nothing done.");
  process.exit(1);
}

process.env.DATABASE_URL = url;
const db = new PrismaClient({ datasourceUrl: url });

const host = url.replace(/^.*@/, "").replace(/[/?].*$/, "");
console.log(`\nhost: ${host}`);
console.log("mode: READ ONLY — this script writes nothing.\n");

const onDisk = readdirSync("prisma/migrations", { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();

// Connect first and on its own, so that a network or credential failure is
// never mistaken for "this database has no migration history" - which would
// be the single most dangerous thing this script could tell you about
// production.
try {
  await db.$connect();
} catch (e) {
  console.error("Could not connect. Nothing was read, and nothing can be concluded.");
  console.error(String(e?.message ?? e).split("\n")[0]);
  process.exit(1);
}

let rows;
try {
  rows = await db.$queryRawUnsafe(
    `SELECT migration_name, finished_at, rolled_back_at, applied_steps_count
       FROM _prisma_migrations ORDER BY started_at, migration_name`
  );
} catch (e) {
  // 42P01 is Postgres "undefined_table". Anything else is not a missing
  // table and must not be reported as one.
  const msg = String(e?.message ?? e);
  if (!/42P01|does not exist/i.test(msg)) {
    console.error("Could not read _prisma_migrations, and the reason is not a missing table:");
    console.error(msg.split("\n")[0]);
    console.error("Draw no conclusions from this run.");
    await db.$disconnect();
    process.exit(1);
  }
  console.log("_prisma_migrations: TABLE DOES NOT EXIST — this database has no migration history at all.\n");
  console.log("  Do NOT run `prisma migrate deploy` here. With an empty history it would try to");
  console.log("  apply all 15 migrations from scratch against a schema that already exists.");
  console.log("  Every migration would need marking --applied individually first.");
  await db.$disconnect();
  process.exit(0);
}

const applied = new Set();
const failed = [];
console.log(`_prisma_migrations: ${rows.length} rows`);
for (const r of rows) {
  const state = r.rolled_back_at ? "rolled back" : r.finished_at ? "applied" : "FAILED / UNFINISHED";
  if (!r.rolled_back_at && r.finished_at) applied.add(r.migration_name);
  if (!r.rolled_back_at && !r.finished_at) failed.push(r.migration_name);
  console.log(`  ${state.padEnd(20)} ${r.migration_name}`);
}

const missing = onDisk.filter((m) => !applied.has(m));
console.log(`\non disk: ${onDisk.length} migrations`);
console.log(`applied: ${applied.size}`);
if (failed.length) console.log(`FAILED:  ${failed.join(", ")}`);
if (missing.length) console.log(`not applied: ${missing.join(", ")}`);

// The one migration in this repo that re-runs without error AND changes data.
const riskyApplied = applied.has(RISKY);
console.log(`\n${RISKY}`);
console.log(`  applied here: ${riskyApplied}`);
if (!riskyApplied) {
  const n = await db.$queryRawUnsafe(
    `SELECT count(*)::int AS n FROM "Project" WHERE "perLocation" = false`
  ).then((r) => r[0]?.n ?? 0).catch(() => "unknown");
  console.log(`  !! This migration ends in: UPDATE "Project" SET "perLocation" = NULL WHERE "perLocation" = false`);
  console.log(`  !! Its DDL re-runs without error, so deploy WOULD reach that statement.`);
  console.log(`  !! Projects that would be changed right now: ${n}`);
}

console.log("\n--- what this means ---");
if (failed.length) {
  console.log("A failed row is blocking everything (P3009). Nothing new can apply until it is cleared.");
  console.log(`Fix:  npx prisma migrate resolve --applied ${failed[0]}`);
  console.log("      (--applied alone; do NOT run --rolled-back first, it makes the migration pending again)");
} else if (applied.size === 0) {
  console.log("No migrations recorded. Do NOT deploy — mark each one applied first.");
} else if (missing.length === 0) {
  console.log("Clean and fully up to date. Nothing to do.");
} else if (missing.length === 1 && missing[0] === onDisk[onDisk.length - 1]) {
  console.log("Clean. Only the newest migration is pending, and it is additive.");
  console.log(`Safe:  npx prisma migrate deploy`);
} else {
  console.log("PARTIAL history — several migrations are unrecorded but their changes are probably already");
  console.log("in the database. Deploying would re-run them. Mark each applied individually instead:");
  for (const m of missing.slice(0, -1)) console.log(`       npx prisma migrate resolve --applied ${m}`);
  console.log(`then:  npx prisma migrate deploy   (for ${missing[missing.length - 1]})`);
}

await db.$disconnect();
