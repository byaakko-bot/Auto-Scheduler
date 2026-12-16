-- Working the cold rather than waiting it out, and a durable record of what
-- holding the date actually took.
--
-- Both columns are additive and nullable, so no existing row changes meaning.
--
-- winterMeasures is tri-state like perLocation: null means nobody has said and
-- the fit search decides, true/false are a planner's explicit choice. Concrete
-- under heating and hoarding cures at +15 °C instead of the month's mean air
-- temperature, which is the difference between a programme that works through
-- February and one that waits for spring. Measured on the live five-storey
-- Astana projects: 90 working days of weather on the critical path, or none.
ALTER TABLE "Project" ADD COLUMN "winterMeasures" BOOLEAN;

-- What the fit search concluded, written in the same transaction as the tasks
-- it describes. Without it the fit was computed richly and thrown away: the
-- settings form showed "Crews per trade: 1" over an eight-crew schedule, and
-- nothing anywhere said whether the target was met or by how much it was
-- missed.
--
-- Deliberately NOT written back onto crewsPerTrade, winterMeasures and
-- workingDaysPerWeek. Those are the planner's stated intent - the floor the
-- search starts from - and overwriting them with the search's answer would
-- destroy the input and make the next regenerate start somewhere else. This
-- column records the answer beside the question instead.
ALTER TABLE "Project" ADD COLUMN "fitSummary" JSONB;
