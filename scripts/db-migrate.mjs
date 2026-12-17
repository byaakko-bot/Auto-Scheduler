/**
 * Apply pending migrations before the build.
 *
 * Prisma reads `directUrl = env("DIRECT_URL")` for migrations and `url` for
 * everything else. DIRECT_URL has never been set anywhere, which did not
 * matter while only the runtime connected - the client ignores directUrl
 * entirely - but `prisma migrate deploy` stops at P1012 without it.
 *
 * So: use DIRECT_URL when it exists, and otherwise fall back to DATABASE_URL,
 * which is already set for both environments. That means no second copy of a
 * credential has to exist for migrations to run.
 *
 * The fallback is not always sufficient. Neon offers a pooled and an unpooled
 * endpoint, and migrations need the unpooled one - the pooler does not hold
 * the session-level advisory lock Prisma takes while migrating. If the URL we
 * end up with is the pooled endpoint, this says so before running, so a
 * failure reads as "set DIRECT_URL to the unpooled string" rather than as an
 * unexplained lock timeout.
 *
 * Nothing here prints a connection string: only which variable was chosen and
 * whether its host is the pooled one.
 */

import { spawnSync } from "node:child_process";

const direct = process.env.DIRECT_URL?.trim();
const pooled = process.env.DATABASE_URL?.trim();
const chosen = direct || pooled;
const source = direct ? "DIRECT_URL" : "DATABASE_URL";

if (!chosen) {
  console.error(
    "[migrate] Neither DIRECT_URL nor DATABASE_URL is set. Cannot migrate."
  );
  process.exit(1);
}

console.log(`[migrate] using ${source}`);

// Hostname only - never the credential itself.
const isPooled = /-pooler\./.test(chosen);
if (isPooled) {
  console.warn(
    `[migrate] ${source} points at a pooled endpoint. Migrations need the\n` +
      "[migrate] unpooled one: the pooler cannot hold the advisory lock Prisma\n" +
      "[migrate] takes while migrating. If this fails, set DIRECT_URL to the\n" +
      "[migrate] same host without '-pooler'."
  );
}

const result = spawnSync(
  "npx",
  ["prisma", "migrate", "deploy"],
  { stdio: "inherit", env: { ...process.env, DIRECT_URL: chosen } }
);

process.exit(result.status ?? 1);
