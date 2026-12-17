-- Why an activity lost time, as a value that can be grouped and counted.
--
-- Until now a delay cause survived only inside AuditLog.reason, as free text
-- alongside the planner's own wording. That answers "why is this activity
-- late" when you are already looking at it, but it cannot answer "how many
-- days did materials cost us this quarter" - which needs a column, not a
-- string to read through.
--
-- The list mirrors CAUSE_VALUES in src/lib/ai/progressSchema.ts, the values
-- the report reader returns and the drawer offers. A test pins the two
-- together so neither can gain a value the other lacks.
CREATE TYPE "DelayCause" AS ENUM (
  'WEATHER',
  'SUBCONTRACTOR',
  'MATERIALS',
  'EQUIPMENT',
  'DESIGN',
  'ACCESS',
  'LABOUR',
  'OTHER'
);

-- Nullable, with no default and no backfill: an ordinary progress report has
-- no cause because nothing went wrong, and a default would claim one. Safe to
-- apply at any time - ProgressUpdate has never been written to, so this
-- touches no rows.
ALTER TABLE "ProgressUpdate" ADD COLUMN "cause" "DelayCause";
