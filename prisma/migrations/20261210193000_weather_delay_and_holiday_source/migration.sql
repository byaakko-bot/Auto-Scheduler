-- Two additive changes, both approved beforehand.
--
-- 1. Task.weatherDelayDays: working days an activity spans but cannot work.
--    Nullable, so every existing task reads "not assessed" rather than
--    claiming a confident zero for a schedule generated before seasons
--    existed.
ALTER TABLE "Task" ADD COLUMN "weatherDelayDays" INTEGER;

-- 2. PublicHoliday.source: whether a date came from the country calendar or
--    from a planner. Defaults to ENTERED so any row that already exists is
--    treated as a person's own entry and is never overwritten.
ALTER TABLE "PublicHoliday" ADD COLUMN "source" TEXT NOT NULL DEFAULT 'ENTERED';

-- One row per date per project. Deduplicates on the way in, so materialising
-- the country calendar twice cannot double the list. Safe to apply: no
-- project currently has any holiday rows at all.
CREATE UNIQUE INDEX "PublicHoliday_projectId_date_key"
  ON "PublicHoliday"("projectId", "date");
