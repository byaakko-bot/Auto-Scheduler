import { describe, it, expect } from "vitest";
import { ASTANA, ALMATY, climateForCity } from "../weather";

// Verified against pogodaiklimat station 35188 (Astana) and 36870 (Almaty);
// Kazhydromet's own January normal for Astana (-14.5 °C) agrees.
const VERIFIED_ASTANA = [
  -14.5, -13.6, -6.0, 6.5, 14.5, 19.6, 20.6, 19.1, 12.6, 5.0, -5.2, -12.0,
];
const VERIFIED_ALMATY = [
  -4.6, -2.4, 4.5, 12.1, 17.1, 22.1, 24.4, 23.3, 18.0, 10.6, 2.9, -2.7,
];

describe("climate normals are the verified station figures", () => {
  it("Astana matches station 35188", () => {
    expect(ASTANA.monthlyMeanC).toEqual(VERIFIED_ASTANA);
  });

  it("Almaty exists at all", () => {
    expect(ALMATY.monthlyMeanC).toEqual(VERIFIED_ALMATY);
  });

  // The defect: climateForCity returned undefined for Almaty, so an Almaty
  // project was scheduled with no weather whatsoever - not a mild winter, no
  // winter. Kazakhstan's second city and the one in the seismic zone.
  it("resolves Almaty by name, in either spelling", () => {
    for (const name of ["Almaty", "almaty", " Alma-Ata "]) {
      expect(climateForCity(name)?.name).toBe("Almaty, Kazakhstan");
    }
  });

  it("still resolves Astana and still refuses an unknown city", () => {
    expect(climateForCity("Nur-Sultan")?.name).toBe("Astana, Kazakhstan");
    expect(climateForCity("Dubai")).toBeUndefined();
  });
});
