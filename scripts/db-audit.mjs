/**
 * TEMPORARY, READ-ONLY. Prints what `_prisma_migrations` holds, from inside
 * the Vercel build, where the credentials already live. Writes nothing and
 * never fails the build: `migrate status` exits non-zero whenever anything
 * is pending, which is the normal case here and not an error.
 *
 * Delete this and its branch once the history is understood.
 */

import { spawnSync } from "node:child_process";

const chosen = process.env.DIRECT_URL?.trim() || process.env.DATABASE_URL?.trim();
const source = process.env.DIRECT_URL?.trim() ? "DIRECT_URL" : "DATABASE_URL";

if (!chosen) {
  console.log("[audit] no database URL available; skipping.");
  process.exit(0);
}

console.log(`[audit] reading migration history via ${source}`);
console.log(`[audit] pooled endpoint: ${/-pooler\./.test(chosen)}`);
console.log("[audit] ---------- prisma migrate status ----------");

spawnSync("npx", ["prisma", "migrate", "status"], {
  stdio: "inherit",
  env: { ...process.env, DIRECT_URL: chosen },
});

console.log("[audit] ---------- end ----------");
// Always succeed: this is a report, not a gate.
process.exit(0);
