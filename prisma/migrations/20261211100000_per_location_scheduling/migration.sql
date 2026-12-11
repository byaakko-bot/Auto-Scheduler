-- House-by-house scheduling. Approved beforehand; all three columns are
-- additive and none changes an existing row's behaviour.

-- Off by default, so every current project keeps the single set of
-- activities it has today until a planner turns this on.
ALTER TABLE "Project" ADD COLUMN "perLocation" BOOLEAN NOT NULL DEFAULT false;

-- Nullable: null means "project level, or generated before locations
-- existed", which is the honest reading for all 120 existing tasks.
ALTER TABLE "Task" ADD COLUMN "locationId" TEXT;
ALTER TABLE "Task" ADD COLUMN "locationLabel" TEXT;

-- Grouping a schedule by house is the main thing this is for.
CREATE INDEX "Task_projectId_locationId_idx" ON "Task"("projectId", "locationId");
