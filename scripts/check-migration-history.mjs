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
import { PrismaClient } from "@prisma/client";

const RISKY = "20261215120000_per_location_nullable";

/**
 * Reads a line without echoing it. Raw mode delivers a paste as one chunk
 * rather than a character at a time, so chunks are handled, not just keys.
 */
function askHidden(prompt) {
  return new Promise((resolve) => {
    process.stdout.write(prompt + "\n> ");
    const stdin = process.stdin;
    if (!stdin.isTTY) {
      console.error("\nNot a terminal; set CHECK_DATABASE_URL instead.");
      process.exit(1);
    }
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let buf = "";
    const done = () => {
      stdin.setRawMode(false);
      stdin.pause();
      stdin.removeListener("data", onData);
      process.stdout.write("\n");
      resolve(buf.trim());
    };
    const onData = (chunk) => {
      if (chunk === "\u0003") {
        process.stdout.write("\n");
        process.exit(130);
      }
      const brk = chunk.search(/[\r\n]/);
      if (brk >= 0) {
        buf += chunk.slice(0, brk);
        return done();
      }
      if (chunk === "\u007f") {
        buf = buf.slice(0, -1);
        return;
      }
      buf += chunk;
    };
    stdin.on("data", onData);
  });
}

const url =
  process.env.CHECK_DATABASE_URL?.trim() ||
  (await askHidden("Paste the PRODUCTION connection string and press Return. Nothing is echoed."));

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
