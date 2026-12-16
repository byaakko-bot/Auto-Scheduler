/**
 * Migrate the database a Vercel *preview* build is pointed at, and only that.
 *
 * A preview deployment gets its own Neon branch from the Vercel integration,
 * and a fresh branch has no tables. Without this the preview connects, every
 * query fails on a missing relation, and the app reports an unreadable
 * database - which is honest but useless for checking a change.
 *
 * Production is deliberately untouched: its migrations stay a deliberate act,
 * not a side effect of deploying. The guard is VERCEL_ENV, which Vercel sets
 * to "preview", "production" or "development"; anything but "preview" exits.
 */
import { execSync } from "node:child_process";

const env = { ...process.env };

if (env.VERCEL_ENV !== "preview") {
  console.log(
    `[preview-migrate] VERCEL_ENV is ${env.VERCEL_ENV ?? "unset"}, not "preview" - skipping`
  );
  process.exit(0);
}

if (!env.DATABASE_URL) {
  console.log("[preview-migrate] no DATABASE_URL on this preview - skipping");
  process.exit(0);
}

/*
 * schema.prisma declares directUrl = env("DIRECT_URL"). Migrations need a
 * direct, unpooled connection, and the Neon integration injects that under the
 * name DATABASE_URL_UNPOOLED rather than DIRECT_URL. Map it across when it is
 * absent so the migration does not run through the pooler.
 */
if (!env.DIRECT_URL) {
  env.DIRECT_URL = env.DATABASE_URL_UNPOOLED ?? env.DATABASE_URL;
}

/*
 * `prisma migrate deploy` cannot build this database. The migration history
 * has no migration that creates the base tables - the earliest one alters
 * Project, which a fresh database does not have - so a from-scratch apply dies
 * on the first migration with "relation \"Project\" does not exist". The
 * original schema was applied without being captured as a migration.
 *
 * A preview database is thrown away with its deployment and has no history
 * worth keeping, so push the schema straight from schema.prisma instead. That
 * leaves the real gap untouched and visible: production still cannot be
 * rebuilt from prisma/migrations, which is a separate thing to fix.
 */
console.log("[preview-migrate] pushing the schema to this preview's database");
try {
  execSync("npx prisma db push --skip-generate --accept-data-loss", {
    stdio: "inherit",
    env,
  });
  console.log("[preview-migrate] done");
} catch {
  // A preview that cannot migrate should still build. It will render the
  // "can't reach the database" state rather than failing the deployment and
  // leaving no preview to look at.
  console.error(
    "[preview-migrate] migration failed - the preview will build, but its database is not ready"
  );
}
