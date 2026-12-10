-- Volumetric module count, for the modular activity network.
--
-- Nullable with no default: a null means "not stated", which the engine
-- reports explicitly in the quantity derivation rather than hiding behind a
-- number nobody chose. Only modular projects read it, and none of the
-- existing projects is modular, so nothing changes for them.
ALTER TABLE "Project" ADD COLUMN "moduleCount" INTEGER;
