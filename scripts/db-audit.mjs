/**
 * TEMPORARY. Applies pending migrations and reports the history, from inside
 * the build where the credentials already are.
 *
 * Always exits 0. A failure here must not fail the build on this branch: the
 * point is to find out what happens, and a blocked build hides the answer.
 * That is only acceptable because this branch is never merged - on main a
 * migration failure SHOULD stop the deploy.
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

const env = { ...process.env, DIRECT_URL: chosen };
const run = (label, args) => {
  console.log(`[audit] ---------- ${label} ----------`);
  const r = spawnSync("npx", ["prisma", ...args], { stdio: "inherit", env });
  console.log(`[audit] ${label} exit code: ${r.status}`);
};

console.log(`[audit] via ${source}, pooled=${/-pooler\./.test(chosen)}`);
run("before", ["migrate", "status"]);
run("deploy", ["migrate", "deploy"]);
run("after", ["migrate", "status"]);
console.log("[audit] ---------- end ----------");
process.exit(0);
