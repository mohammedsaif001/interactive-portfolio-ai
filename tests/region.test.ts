import { describe, expect, it } from "vitest";
import { isRegionBlocked } from "@/lib/assistant/region";

const free = { paid: false, production: true };

describe("isRegionBlocked", () => {
  it("blocks all 30 EEA countries, Switzerland and the UK on the free tier", () => {
    const eu = "AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE".split(" ");
    expect(eu).toHaveLength(27);

    for (const country of [...eu, "IS", "LI", "NO", "CH", "GB"]) expect(isRegionBlocked(country, free), country).toBe(true);
  });

  it("blocks EU regions that have their own country code", () => {
    for (const country of ["AX", "GF", "GP", "MF", "MQ", "RE", "YT"]) expect(isRegionBlocked(country, free), country).toBe(true);
  });

  it("allows other countries, in any letter case", () => {
    for (const country of ["IN", "US", "AE", "SG", "CA", "AU", "in"]) expect(isRegionBlocked(country, free), country).toBe(false);
    expect(isRegionBlocked("de", free)).toBe(true);
  });

  it("treats a missing or unknown country as restricted in production only", () => {
    for (const country of [null, "", "XX", "unknown"]) {
      expect(isRegionBlocked(country, free), String(country)).toBe(true);
      expect(isRegionBlocked(country, { paid: false, production: false }), String(country)).toBe(false);
    }
  });

  it("blocks nothing with paid access", () => {
    for (const country of ["DE", "GB", null]) expect(isRegionBlocked(country, { paid: true, production: true })).toBe(false);
  });
});
