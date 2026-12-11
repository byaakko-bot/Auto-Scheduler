-- The engine has always explained its durations; nothing ever stored the
-- explanation, so it was lost on save and could not be exported.
--
-- All nullable: every existing task predates this and genuinely has no
-- stored reasoning. Backfilling would mean regenerating, which would
-- overwrite a planner's manual edits.
ALTER TABLE "Task" ADD COLUMN "durationBasis" TEXT;
ALTER TABLE "Task" ADD COLUMN "quantityDerivation" TEXT;
ALTER TABLE "Task" ADD COLUMN "productivityCode" TEXT;
