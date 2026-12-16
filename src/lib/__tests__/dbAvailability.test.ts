import { describe, expect, it, vi, afterEach } from "vitest";
import { Prisma } from "@prisma/client";
import { isDatabaseUnavailable, safeDb } from "../data";

/**
 * A portfolio of four projects rendered as "No projects yet" because the
 * server could not reach the database. The page was not wrong about the rows
 * it had - it had none - it was wrong to present that as an answer about the
 * projects rather than about the connection.
 */
describe("telling an unreachable database apart from an empty one", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("isDatabaseUnavailable", () => {
    it("recognises a connection the client could never open", () => {
      const err = new Prisma.PrismaClientInitializationError(
        "Can't reach database server at `ep-floral-water.eu-central-1.aws.neon.tech`:`5432`",
        "5.0.0",
        "P1001"
      );
      expect(isDatabaseUnavailable(err)).toBe(true);
    });

    it("recognises a DATABASE_URL that was never set", () => {
      const err = new Prisma.PrismaClientInitializationError(
        "error: Environment variable not found: DATABASE_URL.",
        "5.0.0"
      );
      expect(isDatabaseUnavailable(err)).toBe(true);
    });

    it("recognises a schema the database has not migrated to", () => {
      const err = new Prisma.PrismaClientKnownRequestError(
        "The column `Project.winterMeasures` does not exist in the current database.",
        { code: "P2022", clientVersion: "5.0.0" }
      );
      expect(isDatabaseUnavailable(err)).toBe(true);
    });

    it("does not blame the connection for an ordinary query fault", () => {
      const err = new Prisma.PrismaClientKnownRequestError(
        "Unique constraint failed on the fields: (`code`)",
        { code: "P2002", clientVersion: "5.0.0" }
      );
      expect(isDatabaseUnavailable(err)).toBe(false);
    });

    it("does not blame the connection for something that is not an error", () => {
      expect(isDatabaseUnavailable(undefined)).toBe(false);
      expect(isDatabaseUnavailable("down")).toBe(false);
    });
  });

  describe("safeDb", () => {
    it("returns what the query returned when it works", async () => {
      const got = await safeDb(async () => [1, 2, 3], []);
      expect(got).toEqual([1, 2, 3]);
    });

    it("still falls back rather than crashing the page", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      const got = await safeDb<number[]>(async () => {
        throw new Error("boom");
      }, []);
      expect(got).toEqual([]);
    });

    it("reports the failure outside development, where it used to go silent", async () => {
      const spy = vi.spyOn(console, "error").mockImplementation(() => {});
      const previous = process.env.NODE_ENV;
      // NODE_ENV is readonly in the Next types; the test needs to set it.
      (process.env as Record<string, string>).NODE_ENV = "production";
      try {
        await safeDb<number[]>(async () => {
          throw new Error("boom");
        }, []);
      } finally {
        (process.env as Record<string, string>).NODE_ENV = previous as string;
      }
      expect(spy).toHaveBeenCalled();
    });
  });
});
