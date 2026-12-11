-- Project scale and resourcing.
--
-- Additive only: every column has a default or is nullable, so existing rows
-- keep working without a backfill and the previous behaviour is preserved
-- (one building, one crew per trade, no stated consent period).
--
-- numberOfBuildings was previously inferred from a count of Building rows,
-- and nothing ever created those rows, so every project read as 1.
--
-- crewSize and crewsPerTrade are separate on purpose. crewSize is the
-- headcount that defines a gang; the productivity library quotes gang
-- outputs, so changing it does not change output by itself. crewsPerTrade is
-- how many gangs are on site, and is the figure that divides the work.
ALTER TABLE "Project" ADD COLUMN "numberOfBuildings" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "Project" ADD COLUMN "crewSize" INTEGER NOT NULL DEFAULT 20;
ALTER TABLE "Project" ADD COLUMN "crewsPerTrade" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "Project" ADD COLUMN "permitWeeks" INTEGER;
ALTER TABLE "Project" ADD COLUMN "productivityOverrides" JSONB;
