-- perLocation becomes tri-state: null means "nobody has said", and the engine
-- decides from the building's own shape (defaultPerLocation in
-- src/engine/locations.ts - floor by floor for a stack of three storeys or
-- more). true and false remain a planner's explicit choice and still win.
--
-- Why: scheduling a stack as building-wide activities makes every trade wait
-- for the whole building to reach its predecessor stage, so internal
-- finishing cannot start until the frame has topped out. Measured against
-- СП РК 1.03-102-2014* Табл. Б.5.1.1 that is 1.70-2.12x the normative
-- duration, against 1.11-1.43x when the floors are scheduled as a flow. A
-- column that cannot represent "unset" cannot carry that default.

ALTER TABLE "Project" ALTER COLUMN "perLocation" DROP DEFAULT;
ALTER TABLE "Project" ALTER COLUMN "perLocation" DROP NOT NULL;

-- Recover the "nobody chose" state for rows the old default wrote.
--
-- Safe here, and checked rather than assumed before it was written: all three
-- existing projects hold false, and none of them holds it by choice - the old
-- column defaulted to false and the new-project form had no control for it at
-- all, so every false in this table means "not asked". Of the three, the two
-- five-storey residential projects carry no baseline to invalidate, and the
-- only approved baseline belongs to a single-storey warehouse, for which the
-- engine's own answer is false regardless. So no stored schedule changes and
-- no approved baseline is touched.
--
-- Deliberately NOT a blanket reset: a true stays true. If a later deployment
-- has projects where a planner genuinely turned this off, those rows would be
-- false by choice, and this statement would erase that choice - which is why
-- it is written once, now, against a table whose three rows were read first.
UPDATE "Project" SET "perLocation" = NULL WHERE "perLocation" = false;
